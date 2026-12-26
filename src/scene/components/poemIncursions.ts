import type { PoemRecord } from "../content/poems.ts";

export interface PoemFragment {
  id: string;
  text: string;
  sourceSlug: string;
  language: string;
}

export interface IncursionSlot {
  original: PoemFragment;
  current: PoemFragment;
  previous?: PoemFragment;
  revision: number;
}

function draw<T>(values: readonly T[], random: () => number): T | undefined {
  if (!values.length) return undefined;
  return values[Math.min(values.length - 1, Math.floor(random() * values.length))];
}

export function chooseIncursionDonors(
  poems: readonly PoemRecord[],
  activeSlug: string,
  count = 4,
  random = Math.random,
): PoemRecord[] {
  const remaining = poems.filter((poem) => poem.slug !== activeSlug);
  const selected: PoemRecord[] = [];
  const languages = new Set<string>();
  while (selected.length < count && remaining.length) {
    const newLanguages = remaining.filter((poem) => !languages.has(poem.language));
    const next = draw(newLanguages.length ? newLanguages : remaining, random);
    if (!next) break;
    selected.push(next);
    languages.add(next.language);
    remaining.splice(remaining.indexOf(next), 1);
  }
  return selected;
}

export function getIncursionFragments(poems: readonly PoemRecord[]): PoemFragment[] {
  return poems.flatMap((poem) =>
    poem.body.split(/\n{2,}/).flatMap((paragraph, index) => {
      if (!paragraph.trim() || paragraph.trim() === "***") return [];
      return [
        {
          id: `${poem.slug}:${index}`,
          text: paragraph,
          sourceSlug: poem.slug,
          language: poem.language,
        },
      ];
    }),
  );
}

export function createIncursionSlots(
  paragraphs: readonly string[],
  slug: string,
  language: string,
): IncursionSlot[] {
  return paragraphs.map((text, index) => {
    const original = { id: `${slug}:${index}`, text, sourceSlug: slug, language };
    return { original, current: original, revision: 0 };
  });
}

function replaceFragment(
  slots: readonly IncursionSlot[],
  index: number,
  pool: readonly PoemFragment[],
  random: () => number,
  allowOriginal: boolean,
): IncursionSlot[] {
  const slot = slots[index];
  if (!slot || slot.original.text.trim() === "***") return [...slots];
  const occupied = new Set(slots.map(({ current }) => current.text));
  const choices = pool.filter(
    (fragment) =>
      fragment.sourceSlug !== slot.original.sourceSlug &&
      fragment.text !== slot.current.text &&
      !occupied.has(fragment.text),
  );
  const restore = allowOriginal && slot.current.id !== slot.original.id && random() < 0.2;
  const current = restore ? slot.original : draw(choices, random);
  if (!current) return [...slots];
  return slots.map((candidate, i) =>
    i === index
      ? { ...candidate, current, previous: candidate.current, revision: candidate.revision + 1 }
      : candidate,
  );
}

export function seedIncursions(
  slots: readonly IncursionSlot[],
  pool: readonly PoemFragment[],
  random = Math.random,
): IncursionSlot[] {
  const indices = slots.flatMap((slot, index) =>
    slot.original.text.trim() === "***" ? [] : [index],
  );
  // Start with a conspicuous incursion near the opening, then scatter the rest.
  const count = Math.max(1, Math.ceil(indices.length * 0.65));
  let result = [...slots];
  for (let i = 0; i < count && indices.length; i++) {
    const index = i === 0 ? indices[0] : draw(indices, random);
    if (index === undefined) break;
    indices.splice(indices.indexOf(index), 1);
    result = replaceFragment(result, index, pool, random, false);
  }
  return result;
}

export function advanceIncursions(
  slots: readonly IncursionSlot[],
  pool: readonly PoemFragment[],
  eligibleIndices: readonly number[],
  random = Math.random,
): IncursionSlot[] {
  const candidates = eligibleIndices.filter(
    (index) => slots[index] && slots[index].original.text.trim() !== "***",
  );
  const index = candidates[0];
  if (index === undefined) return [...slots];
  let result = replaceFragment(slots, index, pool, random, true);
  // Occasionally let a second verse change independently, never the whole page at once.
  const next = draw(
    candidates.filter((candidate) => candidate !== index),
    random,
  );
  if (next !== undefined && random() < 0.35) {
    result = replaceFragment(result, next, pool, random, true);
  }
  return result;
}

export interface StanzaRegion {
  index: number;
  top: number;
  bottom: number;
}

/** Prefer previously passed stanzas, with a protected buffer around the viewport. */
export function selectOffscreenSlots(
  regions: readonly StanzaRegion[],
  top: number,
  bottom: number,
  forward: boolean,
  buffer = 48,
): number[] {
  const above = regions
    .filter((region) => region.bottom <= top - buffer)
    .sort((a, b) => b.bottom - a.bottom);
  const below = regions
    .filter((region) => region.top >= bottom + buffer)
    .sort((a, b) => a.top - b.top);
  const candidates = forward ? [...above, ...below] : [...below, ...above];
  return candidates.map((region) => region.index);
}

export interface IncursionArtwork {
  slug: string;
  imageUrl: string;
  mask: "anime" | "blueprint" | "abyss" | "gray";
  active: boolean;
}

const ARTWORK_MASKS = ["anime", "blueprint", "abyss", "gray"] as const;

export function getIncursionArtwork(
  slots: readonly IncursionSlot[],
  donors: readonly PoemRecord[],
  baseImage: string | null,
): IncursionArtwork[] {
  const activeSlugs = new Set(slots.map(({ current }) => current.sourceSlug));
  const activeImages = new Set(
    donors.filter((donor) => activeSlugs.has(donor.slug)).map((donor) => donor.imageUrl),
  );
  const images = new Set(baseImage ? [baseImage] : []);
  return donors.slice(0, ARTWORK_MASKS.length).flatMap((donor, index) => {
    if (!donor.imageUrl || images.has(donor.imageUrl)) return [];
    images.add(donor.imageUrl);
    return [
      {
        slug: donor.slug,
        imageUrl: donor.imageUrl,
        mask: ARTWORK_MASKS[index],
        active: activeImages.has(donor.imageUrl),
      },
    ];
  });
}
