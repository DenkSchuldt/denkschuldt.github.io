import type { SkyLayout, SkyLine } from "./constellationLayout";

export interface IncursionSkyLine extends SkyLine {
  isIncursion: true;
}

function edgeKey(from: number, to: number) {
  return from < to ? `${from}:${to}` : `${to}:${from}`;
}

/** Ephemeral cross-constellation strands are never part of the literary graph. */
export function createConstellationIncursions(
  layout: SkyLayout,
  random = Math.random,
): IncursionSkyLine[] {
  const occupied = new Set([
    ...layout.lines.map(({ from, to }) => edgeKey(from, to)),
    ...layout.connections.map(({ from, to }) => edgeKey(from, to)),
  ]);
  const candidates: { from: number; to: number }[] = [];
  layout.stars.forEach((star, from) => {
    layout.stars.slice(from + 1).forEach((other, offset) => {
      const to = from + 1 + offset;
      if (star.constellationIndex === other.constellationIndex || occupied.has(edgeKey(from, to)))
        return;
      candidates.push({ from, to });
    });
  });
  const limit = Math.min(16, Math.ceil(layout.stars.length * 0.38));
  const degree = new Map<number, number>();
  const result: IncursionSkyLine[] = [];
  while (result.length < limit && candidates.length) {
    const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
    const [{ from, to }] = candidates.splice(index, 1);
    if ((degree.get(from) ?? 0) >= 2 || (degree.get(to) ?? 0) >= 2) continue;
    degree.set(from, (degree.get(from) ?? 0) + 1);
    degree.set(to, (degree.get(to) ?? 0) + 1);
    result.push({
      from,
      to,
      constellationIndex: -1,
      isBridge: false,
      isIncursion: true,
      order: result.length,
    });
  }
  return result;
}
