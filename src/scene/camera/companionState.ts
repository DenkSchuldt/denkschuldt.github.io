import type { AgentGlyphState } from "@denkschuldt/agent-glyph";
import type { SceneId } from "./navigationTypes";

const states: Record<SceneId, AgentGlyphState> = {
  opening: "idle",
  about: "reading",
  projects: "building",
  certificates: "verifying",
  wall: "analyzing",
  phone: "connecting",
  poems: "reading",
  drawer: "searching",
};

export const messages = {
  opening: [
    "Make yourself at home.",
    "Take your time exploring.",
    "Where should we go first?",
    "Ready when you are.",
    "There's more to this room than meets the eye.",
  ],
  about: [
    "Let me introduce you to Denny.",
    "Meet the human behind the desk.",
    "Every project starts with a person.",
    "Here's the story behind this space.",
    "And that little face? That's Pinscher.",
  ],
  projects: [
    "Take a look at what he builds.",
    "Ideas turning into things.",
    "From a question to something real.",
    "Let's peek at the selected work.",
    "Curiosity meets craft.",
  ],
  certificates: [
    "A little evidence of curiosity.",
    "Look how much he has learned.",
    "Always something new to learn.",
    "One milestone at a time.",
    "Learning never really ends.",
  ],
  wall: [
    "These worlds inspired him.",
    "A few stories worth exploring.",
    "Cinema leaves its fingerprints here.",
    "Recognize any of these?",
    "Four windows into other worlds.",
  ],
  phone: [
    "That's DenkOS. Try changing reality.",
    "There's a little universe in that phone.",
    "Reality is only a tap away.",
    "What would this room look like in another world?",
    "Go on, explore DenkOS.",
    "Tap Reality. See what happens.",
    "Same room, different worlds. Try Reality.",
    "DenkOS can bend reality. Give it a try.",
    "Pick a reality and watch the room change.",
  ],
  poems: [
    "There's a whole world between the lines.",
    "Find a poem that speaks to you.",
    "Some stories are written in silence.",
    "Take your time with the words.",
    "Follow the thread between poems.",
  ],
  drawer: [
    "Let's see what's tucked away.",
    "A few more things to discover.",
    "Curiosity looks good on you.",
    "There's always another little detail.",
    "What catches your eye?",
  ],
  moving: [
    "I'll stay right here.",
    "Nice spot!",
    "Better view from here.",
    "Lead the way.",
    "I'm right where you need me.",
    "A change of perspective.",
    "Cozy spot. I like it.",
    "All settled.",
    "I'll keep out of your way.",
    "This works!",
  ],
  transition: [
    "Look around",
    "Let's see what's next.",
    "Follow the light.",
    "Come along.",
    "New perspective incoming.",
    "On to the next corner.",
  ],
  fracture: [
    "Something feels different.",
    "The realities are overlapping.",
    "That's not quite normal.",
    "Reality seems to have other plans.",
    "Looks like we found a glitch.",
  ],
  cinematic: [
    "Back to the cinematic world.",
    "Everything feels familiar again.",
    "Look at the light.",
  ],
  anime: [
    "A world painted by hand.",
    "Even the light feels illustrated.",
    "Like stepping into a drawing.",
    "Look at the little details.",
  ],
  blueprint: [
    "Let's look beneath the surface.",
    "Blueprint mode. See the structure.",
    "Every line tells a story.",
    "Even Pinscher has a technical side.",
  ],
  grayscale: [
    "Without color, light tells the story.",
    "A little film noir.",
    "Notice the shadows.",
    "A whole world in shades of gray.",
  ],
  abyss: [
    "Welcome to the deep.",
    "Look what glows in the dark.",
    "The ocean has its own kind of light.",
    "It feels quieter down here.",
  ],
} as const;

export function getCompanionState(
  scene: SceneId,
  transitioning: boolean,
  hint: boolean,
  fracture: boolean,
  moved: boolean,
): AgentGlyphState {
  if (transitioning) return "thinking";
  if (moved) return "responding";
  if (fracture) return "error";
  return hint ? "responding" : states[scene];
}

export function getCompanionMessages(
  scene: SceneId,
  transitioning: boolean,
  hint: boolean,
  fracture: boolean,
  moved: boolean,
  reality: string,
): readonly string[] {
  if (transitioning) return messages.transition;
  if (moved) return messages.moving;
  if (fracture) return messages.fracture;
  if (hint) return ["Look around"];
  if (scene === "phone" && reality !== "cinematic" && Object.hasOwn(messages, reality)) {
    return messages[reality as keyof typeof messages];
  }
  return messages[scene];
}

export function chooseMessage(
  pool: readonly string[],
  previous?: string,
  random = Math.random,
): string {
  const choices = pool.filter((message) => message !== previous);
  const candidates = choices.length > 0 ? choices : pool;
  return (
    candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))] ?? ""
  );
}
