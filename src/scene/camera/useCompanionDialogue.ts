"use client";

import { useEffect, useRef, useState } from "react";
import {
  drawSpeech,
  getSpeechOpportunity,
  getSpeechPool,
  parseSpeechHistories,
  planSpeech,
  SPEECH_HISTORY_KEY,
} from "./companionDialogue";
import type { CompanionContext, SpeechHistory } from "./companionDialogue";

export function useCompanionDialogue(context: CompanionContext, blocked: boolean) {
  const { scene, reality, fracture, moveRevision, showHint } = context;
  const [message, setMessage] = useState("");
  const [visible, setVisible] = useState(false);
  const lastContext = useRef<CompanionContext | null>(null);
  const lastSpoken = useRef<number | null>(null);
  const histories = useRef<Map<string, SpeechHistory> | null>(null);

  useEffect(() => {
    let reveal = 0,
      dismiss = 0;
    const frame = window.requestAnimationFrame(() => {
      setVisible(false);
      if (blocked) return;
      if (!histories.current) {
        try {
          histories.current = parseSpeechHistories(
            window.sessionStorage.getItem(SPEECH_HISTORY_KEY),
          );
        } catch {
          histories.current = new Map();
        }
      }
      const current = { scene, reality, fracture, moveRevision, showHint };
      const opportunity = getSpeechOpportunity(lastContext.current, current);
      lastContext.current = current;
      if (!opportunity) return;
      const delay = planSpeech(opportunity, Date.now(), lastSpoken.current);
      if (delay === null) return;
      reveal = window.setTimeout(() => {
        if (document.hidden) return;
        const pool = getSpeechPool(opportunity, current);
        const key = pool.join("|");
        const history = histories.current;
        if (!history) return;
        const result = drawSpeech(pool, history.get(key) ?? { used: [] });
        history.set(key, result.history);
        try {
          window.sessionStorage.setItem(SPEECH_HISTORY_KEY, JSON.stringify([...history]));
        } catch {
          // Randomization still works if storage is disabled.
        }
        lastSpoken.current = Date.now();
        setMessage(result.message);
        setVisible(true);
        const duration = Math.min(4200, Math.max(3000, result.message.length * 65));
        dismiss = window.setTimeout(() => setVisible(false), duration);
      }, delay);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(reveal);
      window.clearTimeout(dismiss);
    };
  }, [scene, reality, fracture, moveRevision, showHint, blocked]);

  return { message, visible: visible && !blocked };
}
