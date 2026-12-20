"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { trackEvent } from "../analytics";
import { useRealityFracture, useRealityStore } from "../reality/RealityProvider";
import { createFractureSound } from "../reality/fractureSound";
import { useRenderingQuality } from "../rendering/quality/QualityProvider";

import type { KeyboardEvent, PointerEvent } from "react";

const HOLD_MS = 680;
const MAX_DRIFT_PX = 12;

export function useRealityHold(visible: boolean) {
  const store = useRealityStore();
  const fracture = useRealityFracture();
  const smartTv = useRenderingQuality(({ preliminary }) => Boolean(preliminary.smartTv));
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const sound = useRef<ReturnType<typeof createFractureSound>>(null);
  const ignoreClick = useRef(false);
  const triggeredSound = useRef<ReturnType<typeof createFractureSound>>(null);

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    origin.current = null;
    sound.current?.dispose();
    sound.current = null;
  }, []);

  useEffect(() => {
    if (visible) return cancel;
    cancel();
  }, [cancel, visible]);

  const finish = () => {
    cancel();
    setHolding(false);
  };

  const begin = (input: "pointer" | "keyboard") => {
    if (!visible || store.getFracture() || timer.current !== null) return;
    ignoreClick.current = false;
    setHolding(true);
    try {
      sound.current = createFractureSound();
    } catch {
      // The fracture is still fully readable without audio.
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      origin.current = null;
      setHolding(false);
      if (!store.activateFracture(performance.now())) return;
      ignoreClick.current = true;
      const prepared = sound.current;
      sound.current = null;
      triggeredSound.current = prepared;
      try {
        prepared?.play();
      } catch {
        prepared?.dispose();
      }
      navigator.vibrate?.(26);
      trackEvent("reality_interaction", {
        action: "fracture_discovered",
        from: store.getSnapshot().id,
        source: "phone",
        input,
      });
    }, HOLD_MS);
  };

  return {
    fracture,
    holding: holding && visible,
    permitsSelector: () => !ignoreClick.current && !store.getFracture(),
    button: {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        origin.current = { x: event.clientX, y: event.clientY };
        begin("pointer");
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        if (!origin.current) return;
        if (
          Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) >
          MAX_DRIFT_PX
        ) {
          ignoreClick.current = true;
          finish();
        }
      },
      onPointerUp() {
        triggeredSound.current?.resume();
        triggeredSound.current = null;
        finish();
      },
      onPointerCancel: finish,
      onLostPointerCapture: finish,
      onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        const tvConfirm = smartTv && event.key === "Enter";
        if (tvConfirm) {
          event.preventDefault();
          event.stopPropagation();
        } else if (event.key === "Enter") ignoreClick.current = false;
        if ((!tvConfirm && event.key !== " ") || event.repeat) return;
        begin("keyboard");
      },
      onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
        const tvConfirm = smartTv && event.key === "Enter";
        if (!tvConfirm && event.key !== " ") return;
        const shortPress = tvConfirm && timer.current !== null && !store.getFracture();
        if (tvConfirm) {
          event.preventDefault();
          event.stopPropagation();
        }
        triggeredSound.current?.resume();
        triggeredSound.current = null;
        finish();
        if (shortPress) event.currentTarget.click();
      },
      onBlur: finish,
    },
  };
}
