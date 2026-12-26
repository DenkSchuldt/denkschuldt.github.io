import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceIncursions,
  chooseIncursionDonors,
  createIncursionSlots,
  getIncursionFragments,
  seedIncursions,
  selectOffscreenSlots,
} from "../src/scene/components/poemIncursions.ts";

const poems = [
  { slug: "a", language: "en", body: "First\nline.\n\nSecond.\n\n***\n\nThird." },
  { slug: "b", language: "en", body: "A different stanza.\n\nAnother line.\n\n***" },
  { slug: "c", language: "es", body: "Otro poema.\n\nOtro párrafo." },
  { slug: "d", language: "es", body: "Un verso distinto." },
  { slug: "e", language: "en", body: "A new verse." },
  { slug: "f", language: "en", body: "Another poem." },
];

test("donors span the collection and languages without fetching the selected poem", () => {
  const donors = chooseIncursionDonors(poems, "a", 4, () => 0);
  assert.equal(donors.length, 4);
  assert.ok(donors.every((poem) => poem.slug !== "a"));
  assert.equal(new Set(donors.map((poem) => poem.slug)).size, 4);
  assert.equal(new Set(donors.map((poem) => poem.language)).size, 2);
});

test("incursions use intact published stanzas, leave separators and originals untouched", () => {
  const source = poems[0].body.split(/\n{2,}/);
  const original = createIncursionSlots(source, "a", "en");
  const fragments = getIncursionFragments(poems.slice(1));
  const mixed = seedIncursions(original, fragments, () => 0);
  assert.ok(mixed[0].current.sourceSlug !== "a");
  assert.equal(mixed[2].current.text, "***");
  assert.deepEqual(
    original.map((slot) => slot.current.text),
    source,
  );
  assert.ok(
    mixed.every(
      (slot) =>
        slot.current.sourceSlug === "a" ||
        fragments.some((item) => item.id === slot.current.id && item.text === slot.current.text),
    ),
  );
  assert.equal(new Set(mixed.map((slot) => slot.current.text)).size, mixed.length);
  assert.equal(mixed.length, original.length);
});

test("subsequent incursions change eligible stanzas independently and retain outgoing text", () => {
  const original = createIncursionSlots(["One.", "Two.", "***", "Three."], "a", "en");
  const fragments = getIncursionFragments(poems.slice(1));
  const mixed = seedIncursions(original, fragments, () => 0);
  const next = advanceIncursions(mixed, fragments, [1], () => 0.8);
  assert.equal(next[0], mixed[0]);
  assert.equal(next[2], mixed[2]);
  assert.equal(next[3], mixed[3]);
  assert.notEqual(next[1].current.id, mixed[1].current.id);
  assert.equal(next[1].previous, mixed[1].current);
  assert.equal(next[1].revision, mixed[1].revision + 1);
  assert.deepEqual(
    advanceIncursions(next, fragments, [], () => 0),
    next,
  );
});

test("scroll incursions protect visible stanzas and their buffer, preferring the passed side", () => {
  const regions = [
    { index: 0, top: -180, bottom: -60 },
    { index: 1, top: -60, bottom: 20 },
    { index: 2, top: 20, bottom: 200 },
    { index: 3, top: 200, bottom: 390 },
    { index: 4, top: 410, bottom: 520 },
    { index: 5, top: 510, bottom: 650 },
  ];
  assert.deepEqual(selectOffscreenSlots(regions, 0, 400, true), [0, 5]);
  assert.deepEqual(selectOffscreenSlots(regions, 0, 400, false), [5, 0]);
  assert.deepEqual(selectOffscreenSlots(regions.slice(1, 5), 0, 400, true), []);
});

test("ink keeps the complete text and gives independent fragments a stable visual score", async () => {
  const { createIncursionInk } = await import("../src/scene/components/poemIncursionInk.ts");
  const text =
    "The first line, and\nits quieter ending.\nOtra frase, llena de palabras.\nAnd the last.";
  const patterns = Array.from({ length: 30 }, (_, i) => createIncursionInk(text, String(i)));
  assert.ok(patterns.some((pattern) => pattern.tilt !== 0));
  assert.ok(patterns.some((pattern) => pattern.lines.some((line) => line.tilt !== 0)));
  assert.ok(patterns.some((pattern) => pattern.lines.some((line) => line.fading)));
  assert.ok(new Set(patterns.map((pattern) => JSON.stringify(pattern))).size > 1);
  assert.deepEqual(createIncursionInk(text, "repeat"), createIncursionInk(text, "repeat"));
  for (const pattern of patterns) {
    assert.equal(
      pattern.lines.map(({ before, fading, after }) => before + fading + after).join("\n"),
      text,
    );
    for (const line of pattern.lines) {
      assert.ok(line.floor >= 0.12 && line.floor <= 0.36);
      assert.ok(line.duration >= 4.8 && line.duration <= 9.4);
      assert.ok(!line.fading || line.before || line.after);
    }
  }
});

test("artwork follows current stanza sources, keeps stable masks, and excludes repeated images", async () => {
  const { getIncursionArtwork } = await import("../src/scene/components/poemIncursions.ts");
  const original = createIncursionSlots(["One.", "Two.", "Three."], "a", "en");
  const donors = [
    { ...poems[1], imageUrl: "/b.webp" },
    { ...poems[2], imageUrl: "/c.webp" },
    { ...poems[3], imageUrl: null },
    { ...poems[4], imageUrl: "/a.webp" },
  ];
  const fragments = getIncursionFragments(donors);
  const mixed = seedIncursions(original, fragments, () => 0);
  assert.deepEqual(getIncursionArtwork(original, donors, "/a.webp"), [
    { slug: "b", imageUrl: "/b.webp", mask: "anime", active: false },
    { slug: "c", imageUrl: "/c.webp", mask: "blueprint", active: false },
  ]);
  const layers = getIncursionArtwork(mixed, donors, "/a.webp");
  assert.deepEqual(
    layers.map(({ slug, active }) => [slug, active]),
    [
      ["b", true],
      ["c", false],
    ],
  );
  const revised = advanceIncursions(mixed, fragments, [0], () => 0.5);
  const revisedLayers = getIncursionArtwork(revised, donors, "/a.webp");
  const sources = new Set(revised.map(({ current }) => current.sourceSlug));
  for (const layer of revisedLayers) {
    assert.equal(layer.active, sources.has(layer.slug));
    assert.equal(layer.mask, layers.find(({ slug }) => slug === layer.slug).mask);
  }
});
