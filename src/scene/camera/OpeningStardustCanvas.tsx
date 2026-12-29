"use client";

import { useLayoutEffect, useRef } from "react";

import { samplePoemGlyphs } from "../components/poemGlyphSampler";
import {
  createOpeningParticles,
  glyphSweepX,
  OPENING_CREDITS_DURATION_MS,
  openingParticlePosition,
  openingStardustFrame,
} from "./openingStardust";

const FRAME_INTERVAL = 1000 / 30;
const MAX_CANVAS_PIXELS = 2_100_000;

export function OpeningStardust({ mobile }: { mobile: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const root = canvas?.parentElement;
    const identity = root?.querySelector<HTMLElement>(".opening-credit-identity");
    const thesis = root?.querySelector<HTMLElement>(".opening-credit-thesis");
    if (!canvas || !root || !identity || !thesis) return;

    const context = canvas.getContext("2d");
    if (!context) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!width || !height) return;
    const from = samplePoemGlyphs(identity, true);
    const to = samplePoemGlyphs(thesis, true);
    if (!from || !to) return;

    const budget = mobile ? 1600 : 2600;
    const particles = createOpeningParticles(from, to, budget, width, height);
    if (!particles.length) return;
    const sourceColumns = particles.map(({ fromX }) => fromX).sort((a, b) => a - b);
    const targetColumns = particles.map(({ toX }) => toX).sort((a, b) => a - b);
    const sourceBounds = identity.getBoundingClientRect();
    const targetBounds = thesis.getBoundingClientRect();

    function leftInset(columns: number[], sweep: number, bounds: DOMRect) {
      return sweep === 0 ? 0 : Math.max(0, glyphSweepX(columns, sweep) - bounds.left);
    }

    function rightInset(columns: number[], sweep: number, bounds: DOMRect) {
      return sweep === 1 ? 0 : Math.max(0, bounds.right - glyphSweepX(columns, sweep));
    }
    const scale = Math.min(
      window.devicePixelRatio || 1,
      1.5,
      Math.sqrt(MAX_CANVAS_PIXELS / (width * height)),
    );
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    root.classList.add("has-opening-stardust");
    const started = performance.now();
    let frameId = 0;
    let lastFrame = -Infinity;
    let hasDust = false;

    const animate = (now: number) => {
      const elapsed = Math.min(OPENING_CREDITS_DURATION_MS, now - started);
      if (now - lastFrame >= FRAME_INTERVAL || elapsed === OPENING_CREDITS_DURATION_MS) {
        lastFrame = now;
        const frame = openingStardustFrame(elapsed);
        identity.style.opacity = String(frame.identity);
        thesis.style.opacity = String(frame.thesis);
        // Erode and rebuild actual text at the same front as the travelling
        // glyph points, instead of replacing it with a whole-block fade.
        identity.style.clipPath = `inset(-4px -4px -4px ${leftInset(sourceColumns, frame.sourceSweep, sourceBounds)}px)`;
        thesis.style.clipPath = `inset(-4px ${rightInset(targetColumns, frame.arrivalSweep, targetBounds)}px -4px -4px)`;

        const alpha = Math.max(frame.morphAlpha, frame.dissolveAlpha);
        if (hasDust || alpha > 0) context.clearRect(0, 0, width, height);
        hasDust = alpha > 0;
        if (hasDust) {
          const dissolve = frame.dissolveAlpha > 0;
          let warm = false;
          context.fillStyle = "#f4efe5";
          for (const particle of particles) {
            if (particle.warm !== warm) {
              warm = particle.warm;
              context.fillStyle = "#ffe6bd";
            }
            const point = openingParticlePosition(particle, elapsed, dissolve);
            if (point.alpha <= 0) continue;
            const shimmer = 0.74 + 0.26 * Math.sin(elapsed * 0.009 + particle.seed * 43);
            context.globalAlpha = alpha * point.alpha * shimmer;
            const size = particle.size * point.scale;
            context.fillRect(point.x - size / 2, point.y - size / 2, size, size);
          }
          context.globalAlpha = 1;
        }
      }
      if (elapsed < OPENING_CREDITS_DURATION_MS) frameId = requestAnimationFrame(animate);
    };
    frameId = requestAnimationFrame(animate);

    // A device rotation can change wrapping; keep the animation safe rather
    // than letting the glyphs converge on stale coordinates.
    function stop() {
      cancelAnimationFrame(frameId);
      context?.clearRect(0, 0, width, height);
      if (identity) {
        identity.style.removeProperty("opacity");
        identity.style.removeProperty("clip-path");
      }
      if (thesis) {
        thesis.style.removeProperty("opacity");
        thesis.style.removeProperty("clip-path");
      }
      root?.classList.remove("has-opening-stardust");
    }
    window.addEventListener("orientationchange", stop, { once: true });
    return () => {
      window.removeEventListener("orientationchange", stop);
      stop();
      canvas.width = 1;
      canvas.height = 1;
    };
  }, [mobile]);

  return <canvas ref={canvasRef} className="opening-stardust" aria-hidden="true" />;
}
