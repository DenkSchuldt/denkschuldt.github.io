export interface InkLine {
  before: string;
  fading: string;
  after: string;
  tilt: number;
  duration: number;
  delay: number;
  floor: number;
}

function seededRandom(seed: string) {
  let state = 2166136261;
  for (const char of seed) {
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  }
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function angle(random: () => number, min: number, max: number) {
  return (random() < 0.5 ? -1 : 1) * (min + random() * (max - min));
}

/** A fixed visual score for each stanza; only opacity changes over time. */
export function createIncursionInk(text: string, seed: string) {
  const random = seededRandom(seed);
  const sourceLines = text.split("\n");
  const eligible = sourceLines.flatMap((line, index) =>
    line.trim().split(/\s+/).length > 1 ? [index] : [],
  );
  const picked = new Set<number>();
  const budget = Math.min(eligible.length, Math.max(1, Math.ceil(sourceLines.length * 0.36)));
  if (random() < 0.86) {
    while (picked.size < budget && eligible.length) {
      const position = Math.floor(random() * eligible.length);
      picked.add(eligible.splice(position, 1)[0]!);
    }
  }
  const tilt = random() < 0.3 ? angle(random, 0.24, 0.6) : 0;

  const palettes = ["#25303a", "#264f49", "#542e32", "#38334f", "#242424", "#244066"];
  const color = palettes[Math.floor(random() * palettes.length)]!;

  const lines: InkLine[] = sourceLines.map((line, index) => {
    const words = [...line.matchAll(/\S+/g)];
    const lineTilt = !tilt && random() < 0.23 ? angle(random, 0.35, 0.95) : 0;
    const base = {
      before: line,
      fading: "",
      after: "",
      tilt: lineTilt,
      duration: 4.8 + random() * 4.6,
      delay: -random() * 12,
      floor: 0.12 + random() * 0.24,
    };
    if (!picked.has(index) || words.length < 2) return base;
    const count = Math.min(words.length - 1, random() < 0.5 ? 1 : 2);
    const edge = random();
    const start =
      edge < 0.4
        ? 0
        : edge < 0.8
          ? words.length - count
          : Math.floor(random() * (words.length - count + 1));
    const first = words[start]!;
    const last = words[start + count - 1]!;
    const from = first.index;
    const to = last.index + last[0].length;
    return {
      ...base,
      before: line.slice(0, from),
      fading: line.slice(from, to),
      after: line.slice(to),
    };
  });

  return { tilt, lines, color };
}
