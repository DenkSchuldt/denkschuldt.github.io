"use client";

import { useEffect, useRef, useState } from "react";

import { useRenderingQuality } from "../rendering/quality";
import { useRenderDemand } from "../runtime/render-scheduler";
import { useMediaQuery } from "../useMediaQuery";
import { canOfferRoomMotion } from "./roomMotionLook";
import { probeRoomMotionPermission } from "./roomMotionPermission";

import type { RoomMotionLook } from "./roomMotionLook";
import type { RoomMotionPermission } from "./roomMotionPermission";

type SensorPermission = {
  requestPermission?: () => Promise<PermissionState>;
};

function requestSensorPermission() {
  const orientation = window.DeviceOrientationEvent as SensorPermission | undefined;
  const motion = window.DeviceMotionEvent as SensorPermission | undefined;
  if (typeof motion?.requestPermission === "function") {
    return motion.requestPermission.bind(motion);
  }
  if (typeof orientation?.requestPermission === "function") {
    return orientation.requestPermission.bind(orientation);
  }
  return null;
}

function screenAngle() {
  return window.screen.orientation?.angle ?? window.orientation ?? 0;
}

function isRoomGesture(event: Event) {
  if (!event.isTrusted || !(event.target instanceof Element)) return false;
  return Boolean(event.target.closest(".room-motion-permission-gate"));
}

export function useRoomMotion(
  look: RoomMotionLook,
  isOpening: boolean,
  cameraState: React.RefObject<{ introComplete: boolean; isTransitioning?: boolean }>,
) {
  const coarsePointer = useMediaQuery("(pointer: coarse)");
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const ios = useRenderingQuality(({ preliminary }) => preliminary.iosHint);
  const smartTv = useRenderingQuality(({ preliminary }) => Boolean(preliminary.smartTv));
  const demand = useRenderDemand("room-motion-input");
  const attempted = useRef(false);
  const [gateReady, setGateReady] = useState(false);
  const [permission, setPermission] = useState<RoomMotionPermission>("unknown");

  useEffect(() => {
    if (
      !isOpening ||
      !canOfferRoomMotion(
        coarsePointer || ios,
        navigator.maxTouchPoints,
        window.isSecureContext,
        "DeviceOrientationEvent" in window || "DeviceMotionEvent" in window,
        reducedMotion,
        smartTv,
      )
    ) {
      setGateReady(false);
      return;
    }

    let mounted = true;
    let listening = false;
    let lastOrientation = -Infinity;
    let fallbackStartsAt = 0;
    let usingMotion = false;
    let probeTimer: number | undefined;
    let probeResolved = false;
    const request = requestSensorPermission();

    function settleProbe(result: "granted" | "denied") {
      if (!mounted || attempted.current || probeResolved || permission !== "unknown") return;
      probeResolved = true;
      window.clearTimeout(probeTimer);
      setGateReady(false);
      setPermission(result);
    }

    const canSample = () =>
      !document.hidden && cameraState.current.introComplete && !cameraState.current.isTransitioning;

    const onOrientation = (event: DeviceOrientationEvent) => {
      if (![event.alpha, event.beta, event.gamma].every(Number.isFinite)) return;
      if (request && event.isTrusted) settleProbe("granted");
      if (!canSample()) return;
      const now = performance.now();
      if (usingMotion) {
        look.recenter();
        usingMotion = false;
      }
      const changed = look.sample(event, screenAngle(), now);
      if (changed === null) return;
      lastOrientation = now;
      if (changed) demand.invalidate("camera-motion");
    };

    const onMotion = (event: DeviceMotionEvent) => {
      if (!event.rotationRate) return;
      if (
        request &&
        event.isTrusted &&
        [event.rotationRate.beta, event.rotationRate.gamma].every(Number.isFinite)
      ) {
        settleProbe("granted");
      }
      if (!canSample()) return;
      const now = performance.now();
      if (now < fallbackStartsAt || now - lastOrientation < 850) return;
      if (!usingMotion) {
        look.recenter();
        usingMotion = true;
      }
      if (look.sampleRotationRate(event.rotationRate, screenAngle(), now)) {
        demand.invalidate("camera-motion");
      }
    };

    const onVisibility = () => {
      look.recenter();
      lastOrientation = -Infinity;
      fallbackStartsAt = performance.now() + 850;
      usingMotion = false;
      if (!document.hidden) demand.invalidate("camera-motion");
    };

    const listen = () => {
      if (!mounted || listening) return;
      listening = true;
      fallbackStartsAt = performance.now() + 850;
      window.addEventListener("deviceorientation", onOrientation);
      window.addEventListener("devicemotion", onMotion);
      document.addEventListener("visibilitychange", onVisibility);
    };

    let touchOrigin: { x: number; y: number } | null = null;

    function onTouchStart(event: TouchEvent) {
      if (!isRoomGesture(event) || event.touches.length !== 1) return;
      const touch = event.touches[0];
      touchOrigin = { x: touch.clientX, y: touch.clientY };
    }
    function removeGestureListeners() {
      window.removeEventListener("touchstart", onTouchStart, true);
      window.removeEventListener("touchend", onFirstGesture, true);
      window.removeEventListener("click", onFirstGesture, true);
    }

    function askPermission() {
      if (!request || permission !== "unknown" || attempted.current) return;
      attempted.current = true;
      window.clearTimeout(probeTimer);
      setPermission("pending");
      removeGestureListeners();

      try {
        void request()
          .then((result) => {
            setPermission(result === "granted" ? "granted" : "denied");
          })
          .catch(() => {
            setPermission("denied");
          });
      } catch {
        setPermission("denied");
      }
    }

    function onFirstGesture(event: Event) {
      if (!request || permission !== "unknown" || attempted.current || !isRoomGesture(event))
        return;

      // A completed touch also covers swipes. Suppress the synthetic click
      // so the permission gesture does not activate the scene below it.
      event.stopPropagation();
      if (event.type === "touchend") {
        const touch = (event as TouchEvent).changedTouches[0];
        const swiped =
          touch &&
          touchOrigin &&
          Math.hypot(touch.clientX - touchOrigin.x, touch.clientY - touchOrigin.y) > 10;
        touchOrigin = null;
        // Some WebKit versions expose activation only when a tap becomes a click.
        // A swipe has no click, so request directly from its trusted touchend.
        if (!swiped && navigator.userActivation?.isActive === false) return;
      }
      if (event.cancelable) event.preventDefault();
      askPermission();
    }

    if (!request || permission === "granted") {
      listen();
    } else if (permission === "unknown") {
      // Start observing actual sensor availability before showing the overlay.
      // A returning visitor may already be authorized in this browser session.
      listen();
      void probeRoomMotionPermission(request, navigator.userActivation?.isActive === true).then(
        (result) => {
          if (result === "granted" || result === "denied") settleProbe(result);
        },
      );
      probeTimer = window.setTimeout(() => {
        if (mounted && !probeResolved && !attempted.current) setGateReady(true);
      }, 650);
      window.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
      window.addEventListener("touchend", onFirstGesture, { capture: true, passive: false });
      window.addEventListener("click", onFirstGesture, true);
    }

    return () => {
      mounted = false;
      window.clearTimeout(probeTimer);
      removeGestureListeners();
      window.removeEventListener("deviceorientation", onOrientation);
      window.removeEventListener("devicemotion", onMotion);
      document.removeEventListener("visibilitychange", onVisibility);
      look.recenter();
      if (listening) demand.invalidate("camera-motion");
    };
  }, [
    cameraState,
    coarsePointer,
    demand,
    ios,
    isOpening,
    look,
    permission,
    reducedMotion,
    smartTv,
  ]);

  return isOpening && gateReady && permission === "unknown";
}
