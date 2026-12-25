import { getCompanionMessages, messages, chooseMessage } from "./companionState.ts";
import type { SceneId } from "./navigationTypes.ts";

export interface CompanionContext {
  scene: SceneId;
  reality: string;
  fracture: boolean;
  moveRevision: number;
  showHint: boolean;
}

export type SpeechOpportunity = "welcome" | "scene" | "reality" | "fracture" | "move";
export const SPEECH_COOLDOWN_MS = 9000;
export const SPEECH_HISTORY_KEY = "denkos-companion-dialogue-v1";

export function getSpeechOpportunity(
  previous: CompanionContext | null,
  current: CompanionContext,
): SpeechOpportunity | null {
  if (!previous) return current.scene === "opening" && current.showHint ? "welcome" : "scene";
  if (!previous.fracture && current.fracture) return "fracture";
  if (previous.scene !== current.scene) return "scene";
  if (previous.reality !== current.reality) return "reality";
  if (previous.moveRevision !== current.moveRevision) return "move";
  return null;
}

const timing: Record<SpeechOpportunity, { chance: number; min: number; max: number }> = {
  welcome: { chance: 1, min: 350, max: 750 },
  scene: { chance: 1, min: 650, max: 1100 },
  reality: { chance: 0.55, min: 1100, max: 2600 },
  fracture: { chance: 0.8, min: 800, max: 1800 },
  move: { chance: 0.25, min: 500, max: 1500 },
};

export function planSpeech(
  opportunity: SpeechOpportunity,
  now: number,
  lastSpoken: number | null,
  random = Math.random,
): number | null {
  const quietFor = lastSpoken === null ? null : now - lastSpoken;
  const arrival = opportunity === "scene" || opportunity === "welcome";
  if (!arrival && quietFor !== null && quietFor < SPEECH_COOLDOWN_MS) return null;
  const plan = timing[opportunity];
  const chance =
    quietFor !== null && quietFor > 45000 ? Math.min(1, plan.chance + 0.2) : plan.chance;
  if (random() >= chance) return null;
  return Math.round(plan.min + (plan.max - plan.min) * random());
}

export function getSpeechPool(
  opportunity: SpeechOpportunity,
  context: CompanionContext,
): readonly string[] {
  if (opportunity === "welcome") return ["Look around", ...messages.opening];
  if (opportunity === "move") return messages.moving;
  if (opportunity === "fracture") return messages.fracture;
  if (opportunity === "reality" && Object.hasOwn(messages, context.reality)) {
    return messages[context.reality as keyof typeof messages];
  }
  if (opportunity === "scene" && context.scene === "phone") return messages.phone;
  return getCompanionMessages(context.scene, false, false, false, false, context.reality);
}

export interface SpeechHistory {
  used: readonly string[];
  last?: string;
}

export function drawSpeech(pool: readonly string[], history: SpeechHistory, random = Math.random) {
  const remaining = pool.filter((message) => !history.used.includes(message));
  const available = remaining.length ? remaining : pool;
  const message = chooseMessage(available, history.last, random);
  return {
    message,
    history: { last: message, used: [...(remaining.length ? history.used : []), message] },
  };
}

// Session history survives a refresh without tracking visitors across sessions.
export function parseSpeechHistories(raw: string | null): Map<string, SpeechHistory> {
  const histories = new Map<string, SpeechHistory>();
  if (!raw) return histories;
  try {
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries)) return histories;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string") continue;
      const [key, value] = entry;
      if (
        !value ||
        !Array.isArray(value.used) ||
        !value.used.every((item: unknown) => typeof item === "string")
      )
        continue;
      if (typeof value.last !== "string") continue;
      histories.set(key, { last: value.last, used: value.used });
    }
  } catch {
    // Storage may be unavailable or contain invalid data.
  }
  return histories;
}
