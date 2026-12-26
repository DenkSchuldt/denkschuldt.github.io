"use client";

import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { loadPoemContent } from "../content/poems";
import { createIncursionInk } from "./poemIncursionInk";
import {
  advanceIncursions,
  chooseIncursionDonors,
  createIncursionSlots,
  getIncursionArtwork,
  getIncursionFragments,
  seedIncursions,
  selectOffscreenSlots,
} from "./poemIncursions";

import type { CSSProperties, ReactNode } from "react";
import type { PoemRecord } from "../content/poems";
import type { IncursionArtwork, IncursionSlot, PoemFragment } from "./poemIncursions";

function fragmentLanguage(language: string) {
  if (/^(en|eng|english)$/i.test(language)) return "en";
  if (/^(es|spa|spanish|español)$/i.test(language)) return "es";
  return undefined;
}

const IncursionStanza = memo(function IncursionStanza({
  slot,
  index,
  inkSeed,
}: {
  slot: IncursionSlot;
  index: number;
  inkSeed: string;
}) {
  const { id, text } = slot.current;
  const displaced = id !== slot.original.id;
  const ink = useMemo(
    () => createIncursionInk(text, `${inkSeed}/${index}/${id}`),
    [text, id, inkSeed, index],
  );
  return (
    <div
      className="poem-incursion-slot"
      data-incursion-index={index}
      data-incursion-source={displaced ? slot.current.sourceSlug : undefined}
    >
      <p
        lang={fragmentLanguage(slot.current.language)}
        className={`poem-incursion-current${displaced ? " is-displaced" : ""}`}
        style={
          {
            "--ink-transform": ink.tilt ? `rotate(${ink.tilt}deg)` : "none",
            "--ink-color": ink.color,
          } as CSSProperties
        }
      >
        {ink.lines.map((line, lineIndex) => (
          <Fragment key={lineIndex}>
            {lineIndex > 0 ? "\n" : null}
            <span
              className="poem-incursion-line"
              style={
                {
                  "--ink-transform": line.tilt ? `rotate(${line.tilt}deg)` : "none",
                } as CSSProperties
              }
            >
              {line.before}
              {line.fading && (
                <span
                  className="poem-incursion-ink"
                  style={
                    {
                      "--ink-duration": `${line.duration}s`,
                      "--ink-delay": `${line.delay}s`,
                      "--ink-floor": line.floor,
                    } as CSSProperties
                  }
                >
                  {line.fading}
                </span>
              )}
              {line.after}
            </span>
          </Fragment>
        ))}
      </p>
    </div>
  );
});

interface Props {
  paragraphs: readonly string[];
  slug: string;
  language: string;
  poems: readonly PoemRecord[];
  baseImage: string | null;
  renderArtwork: (artwork: readonly IncursionArtwork[]) => ReactNode;
}

/** Incursions follow the reader, never the clock or the stanza being read. */
export function PoemIncursionBody({
  paragraphs,
  slug,
  language,
  poems,
  baseImage,
  renderArtwork,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [inkSeed] = useState(() => Math.random().toString(36));
  const [donors] = useState(() => chooseIncursionDonors(poems, slug));
  const [slots, setSlots] = useState(() => createIncursionSlots(paragraphs, slug, language));
  const [pool, setPool] = useState<PoemFragment[]>([]);
  const [ready, setReady] = useState(false);
  const [pulse, setPulse] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setReady(true);
    }, 2500);
    const fetcher: typeof fetch = (input, init) =>
      fetch(input, { ...init, signal: controller.signal });
    void Promise.allSettled(
      donors.map((poem) => (poem.body ? Promise.resolve(poem) : loadPoemContent(poem, fetcher))),
    ).then((results) => {
      if (controller.signal.aborted) return;
      window.clearTimeout(timeout);
      const loaded = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      const fragments = getIncursionFragments(loaded);
      if (fragments.length) {
        setPool(fragments);
        setSlots((current) => seedIncursions(current, fragments));
      }
      setReady(true);
    });
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [donors]);

  useEffect(() => {
    const root = rootRef.current;
    const reader = root?.closest<HTMLElement>(".poem-reader-content");
    if (!root || !reader || !ready || !pool.length) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer = 0;
    let lastPosition = reader.scrollTop;
    let adjustmentPosition: number | null = null;

    const mutate = () => {
      if (document.hidden || motion.matches) return;
      const position = reader.scrollTop;
      if (Math.abs(position - lastPosition) < 48) return;
      const forward = position > lastPosition;
      lastPosition = position;
      const bounds = reader.getBoundingClientRect();
      const top = Math.max(0, bounds.top);
      const bottom = Math.min(window.innerHeight, bounds.bottom);
      const elements = Array.from(root.querySelectorAll<HTMLElement>("[data-incursion-index]"));
      const regions = elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          index: Number(element.dataset.incursionIndex),
          top: rect.top,
          bottom: rect.bottom,
        };
      });
      const candidates = selectOffscreenSlots(regions, top, bottom, forward);
      if (!candidates.length) return;
      // Preserve a visible element's screen position even if a stanza above grows or shrinks.
      const anchor =
        elements.find((element) => {
          const rect = element.getBoundingClientRect();
          return rect.bottom > top && rect.top < bottom;
        }) ??
        Array.from(
          reader.querySelectorAll<HTMLElement>(".poem-reader-column > :not(.poem-reader-body)"),
        ).find((element) => {
          const rect = element.getBoundingClientRect();
          return rect.bottom > top && rect.top < bottom;
        });
      if (!anchor) return;
      const anchorTop = anchor.getBoundingClientRect().top;
      flushSync(() => {
        setSlots((current) => advanceIncursions(current, pool, candidates));
        setPulse((current) => current + 1);
      });
      const shift = anchor.getBoundingClientRect().top - anchorTop;
      if (Math.abs(shift) >= 0.5) {
        reader.scrollTop += shift;
        adjustmentPosition = reader.scrollTop;
      }
      lastPosition = reader.scrollTop;
    };

    const onScroll = () => {
      if (adjustmentPosition !== null && Math.abs(reader.scrollTop - adjustmentPosition) < 1) {
        adjustmentPosition = null;
        return;
      }
      adjustmentPosition = null;
      window.clearTimeout(timer);
      // Wait until the touch/momentum scroll settles before adjusting its anchor.
      timer = window.setTimeout(mutate, 180);
    };
    reader.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      reader.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, [pool, ready]);

  return (
    <>
      <div className="poem-reader-body poem-reader-body-incursion" ref={rootRef} aria-busy={!ready}>
        {!ready ? (
          <p className="poem-reader-status poem-incursion-loading">Loading poem…</p>
        ) : (
          slots.map((slot, index) =>
            slot.original.text.trim() === "***" ? (
              <hr key={slot.original.id} className="poem-reader-section-break" />
            ) : (
              <IncursionStanza key={slot.original.id} slot={slot} index={index} inkSeed={inkSeed} />
            ),
          )
        )}
        {pulse > 0 && <span key={pulse} className="poem-incursion-pulse" aria-hidden="true" />}
      </div>
      {renderArtwork(getIncursionArtwork(slots, donors, baseImage))}
    </>
  );
}
