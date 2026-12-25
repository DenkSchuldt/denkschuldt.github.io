"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { createAgentGlyph, type AgentGlyph } from "@denkschuldt/agent-glyph";
import { useActiveReality, useRealityFracture } from "../reality";
import { useRenderingQuality } from "../rendering/quality";
import type { PortfolioNavigationEngine } from "./portfolioEngine";
import type { SceneId } from "./navigationTypes";
import { getCompanionState } from "./companionState";
import { useCompanionDialogue } from "./useCompanionDialogue";
import { getCompanionSpeechSide } from "./companionPosition";
import { useCompanionPosition } from "./useCompanionPosition";

const colors: Record<string, string> = {
  cinematic: "#d9c8ab",
  blueprint: "#72d8ff",
  anime: "#f4c393",
  grayscale: "#dadada",
  abyss: "#62eadd",
  fracture: "#d2a8ff",
};
export function AgentCompanion({
  scene,
  showHint,
  engine,
  suppressed = false,
}: {
  scene: SceneId;
  showHint: boolean;
  engine: PortfolioNavigationEngine;
  suppressed?: boolean;
}) {
  const reality = useActiveReality((item) => item.id);
  const fracture = Boolean(useRealityFracture());
  const smartTv = useRenderingQuality(({ preliminary }) => Boolean(preliminary.smartTv));
  const transitioning = useSyncExternalStore(
    engine.subscribe,
    () => engine.getState().transitionStatus === "transitioning",
    () => false,
  );
  const shellRef = useRef<HTMLDivElement>(null);
  const movement = useCompanionPosition(shellRef);
  const host = useRef<HTMLSpanElement>(null);
  const glyph = useRef<AgentGlyph | null>(null);
  const color = colors[fracture ? "fracture" : reality] ?? colors.cinematic;
  const speech = useCompanionDialogue(
    { scene, reality, fracture, moveRevision: movement.moveRevision, showHint },
    transitioning || movement.moving || suppressed,
  );
  const state = getCompanionState(scene, transitioning, speech.visible, fracture, false);
  const x = movement.position?.x ?? 1;
  const speechSide = getCompanionSpeechSide(movement.position);
  const positionStyle = movement.position
    ? {
        "--companion-x": `${movement.position.x * 100}%`,
        "--companion-view-x": `${movement.position.x * 100}vw`,
        "--companion-y": `${movement.position.y * 100}%`,
      }
    : {};
  useEffect(() => {
    if (!host.current) return;
    const instance = createAgentGlyph(host.current, {
      size: 46,
      strokeWidth: 1.15,
      glow: 0,
      transitionMs: 480,
    });
    glyph.current = instance;
    return () => {
      instance.destroy();
      glyph.current = null;
    };
  }, []);
  useEffect(() => {
    glyph.current?.configure({ color, motion: smartTv ? "off" : "auto" });
  }, [color, smartTv]);
  useEffect(() => {
    const instance = glyph.current;
    if (!instance) return;
    if (suppressed) {
      instance.pause();
      return;
    }
    if (transitioning) {
      instance.resume();
      instance.setState("thinking");
      return;
    }
    instance.resume();
    instance.setState(state);
    let idle = 0,
      pause = 0;
    idle = window.setTimeout(
      () => {
        instance.setState("idle");
        pause = window.setTimeout(() => instance.pause(), 560);
      },
      speech.visible ? 4200 : 1800 + Math.random() * 1300,
    );
    return () => {
      window.clearTimeout(idle);
      window.clearTimeout(pause);
    };
  }, [state, scene, transitioning, reality, suppressed, speech.visible]);

  return (
    <div
      className="agent-companion"
      ref={shellRef}
      style={{ color, ...positionStyle } as CSSProperties}
      data-positioned={movement.position ? "true" : undefined}
      data-dragging={movement.dragging ? "true" : undefined}
      data-speech-side={speechSide ?? undefined}
      data-near-nav={movement.position && movement.position.y > 0.86 ? "true" : undefined}
      data-suppressed={suppressed ? "true" : undefined}
      aria-hidden={suppressed || undefined}
      data-align={x < 0.3 ? "left" : x > 0.7 ? "right" : "center"}
      data-below={movement.position && movement.position.y < 0.18 ? "true" : undefined}
    >
      <span className="agent-companion-speech" aria-live="polite">
        <span
          className={`agent-companion-message${speech.visible ? "" : " is-dismissed"}`}
          aria-hidden={!speech.visible}
        >
          {speech.message}
        </span>
      </span>
      <a
        className="agent-companion-orb"
        href="https://www.npmjs.com/package/@denkschuldt/agent-glyph"
        target="_blank"
        rel="noreferrer"
        aria-label="AgentGlyph companion. Drag or use arrow keys to move. Open package in new tab."
        draggable={false}
        tabIndex={suppressed ? -1 : undefined}
        onPointerDown={movement.handlePointerDown}
        onPointerMove={movement.handlePointerMove}
        onPointerUp={movement.handlePointerEnd}
        onPointerCancel={movement.handlePointerEnd}
        onLostPointerCapture={movement.handlePointerEnd}
        onClick={movement.handleClick}
        onKeyDown={movement.handleKeyDown}
      >
        <span className="agent-companion-glyph" ref={host} aria-hidden="true" />
      </a>
    </div>
  );
}
