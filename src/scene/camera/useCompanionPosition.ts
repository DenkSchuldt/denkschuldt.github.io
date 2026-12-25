"use client";
import { useRef, useState } from "react";
import type { PointerEvent, MouseEvent, KeyboardEvent } from "react";
import { clampCompanionPosition, parseCompanionPosition } from "./companionPosition";
import type { CompanionPosition } from "./companionPosition";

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

export function useCompanionPosition() {
  const [position, setPosition] = useState(readPosition);
  const [dragging, setDragging] = useState(false);
  const [moveRevision, setMoveRevision] = useState(0);
  const gesture = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    centerX: number;
    centerY: number;
    moved: boolean;
  } | null>(null);
  const current = useRef(position);
  const suppressClick = useRef(false);

  function update(x: number, y: number) {
    const next = clampCompanionPosition(x, y, window.innerWidth, window.innerHeight);
    current.current = next;
    setPosition(next);
  }
  function finish() {
    if (current.current) savePosition(current.current);
    setMoveRevision((revision) => revision + 1);
  }
  function handlePointerDown(event: PointerEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    const rect = event.currentTarget.getBoundingClientRect();
    suppressClick.current = false;
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function handlePointerMove(event: PointerEvent<HTMLAnchorElement>) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const dx = event.clientX - active.startX,
      dy = event.clientY - active.startY;
    if (!active.moved && Math.hypot(dx, dy) < 6) return;
    if (!active.moved) {
      active.moved = true;
      setDragging(true);
    }
    update(active.centerX + dx, active.centerY + dy);
  }
  function handlePointerEnd(event: PointerEvent<HTMLAnchorElement>) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    gesture.current = null;
    suppressClick.current = active.moved;
    setDragging(false);
    if (active.moved) finish();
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
    update(
      rect.left + rect.width / 2 + direction[0] * 24,
      rect.top + rect.height / 2 + direction[1] * 24,
    );
    finish();
  }
  return {
    position,
    dragging,
    moveRevision,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
    handleClick,
    handleKeyDown,
  };
}
