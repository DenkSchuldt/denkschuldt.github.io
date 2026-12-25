"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent, MouseEvent, KeyboardEvent, RefObject } from "react";
import {
  advanceCompanionPoint,
  clampCompanionPoint,
  clampCompanionPosition,
  getCompanionDropPoint,
  parseCompanionPosition,
} from "./companionPosition";
import type { CompanionPoint, CompanionPosition } from "./companionPosition";

const storageKey = "denkos-companion-position";

function readPosition() {
  try {
    return parseCompanionPosition(window.sessionStorage.getItem(storageKey));
  } catch {
    return null;
  }
}
function savePosition(position: CompanionPosition) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(position));
  } catch {
    /* Storage may be disabled. */
  }
}

type MotionPhase = "idle" | "dragging" | "settling";
interface Gesture {
  pointerId: number;
  start: CompanionPoint;
  center: CompanionPoint;
  last: CompanionPoint;
  velocity: CompanionPoint;
  lastTime: number;
  moved: boolean;
  reduced: boolean;
}

interface Motion {
  point: CompanionPoint;
  target: CompanionPoint;
  lastTime: number;
  frame: number;
  settling: boolean;
}

export function useCompanionPosition(shellRef: RefObject<HTMLDivElement | null>) {
  const [position, setPosition] = useState(readPosition);
  const [phase, setPhase] = useState<MotionPhase>("idle");
  const [moveRevision, setMoveRevision] = useState(0);
  const gesture = useRef<Gesture | null>(null);
  const motion = useRef<Motion | null>(null);
  const suppressClick = useRef(false);

  function paint(point: CompanionPoint) {
    const shell = shellRef.current;
    if (!shell) return;
    shell.style.setProperty("--drag-x", `${point.x}px`);
    shell.style.setProperty("--drag-y", `${point.y}px`);
    shell.dataset.inMotion = "true";
  }

  function cancelMotion() {
    if (motion.current) window.cancelAnimationFrame(motion.current.frame);
    motion.current = null;
  }

  function commit(point: CompanionPoint, moved: boolean) {
    const next = clampCompanionPosition(point.x, point.y, window.innerWidth, window.innerHeight);
    cancelMotion();
    setPosition(next);
    savePosition(next);
    setPhase("idle");
    if (moved) setMoveRevision((revision) => revision + 1);
  }

  // Keep the final composited coordinates until React has committed the same position.
  useLayoutEffect(() => {
    if (phase !== "idle") return;
    const shell = shellRef.current;
    if (!shell) return;
    delete shell.dataset.inMotion;
    shell.style.removeProperty("--drag-x");
    shell.style.removeProperty("--drag-y");
  }, [position, phase, shellRef]);

  useEffect(() => {
    return () => {
      if (motion.current) window.cancelAnimationFrame(motion.current.frame);
    };
  }, []);

  function animate(time: number) {
    const active = motion.current;
    if (!active) return;
    active.frame = 0;
    active.target = clampCompanionPoint(active.target, window.innerWidth, window.innerHeight);
    active.point = advanceCompanionPoint(
      active.point,
      active.target,
      active.lastTime ? time - active.lastTime : 16.7,
      active.settling,
    );
    active.lastTime = time;
    paint(active.point);
    if (active.point === active.target) {
      if (active.settling) commit(active.point, true);
      return;
    }
    active.frame = window.requestAnimationFrame(animate);
  }

  function scheduleMotion() {
    const active = motion.current;
    if (!active || active.frame) return;
    active.lastTime = 0;
    active.frame = window.requestAnimationFrame(animate);
  }

  function handlePointerDown(event: PointerEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || !event.isPrimary || gesture.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    if (motion.current) commit(center, false);
    const pointer = { x: event.clientX, y: event.clientY };
    suppressClick.current = false;
    gesture.current = {
      pointerId: event.pointerId,
      start: pointer,
      center,
      last: pointer,
      velocity: { x: 0, y: 0 },
      lastTime: event.timeStamp,
      moved: false,
      reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLAnchorElement>) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const dx = event.clientX - active.start.x;
    const dy = event.clientY - active.start.y;
    const elapsed = event.timeStamp - active.lastTime;
    if (elapsed > 0) {
      // Discard old velocity after a pause and smooth small touch-sample jitter.
      const weight = elapsed > 100 ? 1 : 0.65;
      const sampleX = (event.clientX - active.last.x) / elapsed;
      const sampleY = (event.clientY - active.last.y) / elapsed;
      active.velocity = {
        x: active.velocity.x * (1 - weight) + sampleX * weight,
        y: active.velocity.y * (1 - weight) + sampleY * weight,
      };
    }
    active.last = { x: event.clientX, y: event.clientY };
    active.lastTime = event.timeStamp;
    if (!active.moved && Math.hypot(dx, dy) < 6) return;
    if (!active.moved) {
      active.moved = true;
      const point = clampCompanionPoint(active.center, window.innerWidth, window.innerHeight);
      motion.current = { point, target: point, lastTime: 0, frame: 0, settling: false };
      paint(point);
      setPhase("dragging");
    }
    const flight = motion.current;
    if (!flight) return;
    flight.target = clampCompanionPoint(
      { x: active.center.x + dx, y: active.center.y + dy },
      window.innerWidth,
      window.innerHeight,
    );
    if (active.reduced) {
      flight.point = flight.target;
      paint(flight.point);
    } else {
      scheduleMotion();
    }
  }

  function handlePointerEnd(event: PointerEvent<HTMLAnchorElement>) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    gesture.current = null;
    suppressClick.current = active.moved;
    const flight = motion.current;
    if (!active.moved || !flight) return;
    if (event.type !== "pointerup") {
      commit(flight.point, true);
      return;
    }
    const velocity = event.timeStamp - active.lastTime < 100 ? active.velocity : { x: 0, y: 0 };
    const target = getCompanionDropPoint(
      flight.target,
      velocity,
      window.innerWidth,
      window.innerHeight,
      active.reduced,
    );
    if (active.reduced) {
      paint(target);
      commit(target, true);
      return;
    }
    flight.target = target;
    flight.settling = true;
    setPhase("settling");
    scheduleMotion();
  }

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (suppressClick.current) {
      event.preventDefault();
      suppressClick.current = false;
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLAnchorElement>) {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const direction = steps[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    commit(
      {
        x: rect.left + rect.width / 2 + direction[0] * 24,
        y: rect.top + rect.height / 2 + direction[1] * 24,
      },
      true,
    );
  }

  return {
    position,
    dragging: phase === "dragging",
    moving: phase !== "idle",
    moveRevision,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
    handleClick,
    handleKeyDown,
  };
}
