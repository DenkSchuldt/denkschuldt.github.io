import assert from "node:assert/strict";
import test from "node:test";
import { createConstellationIncursions } from "../src/scene/poemverse/constellationIncursions.ts";

const stars = Array.from({ length: 25 }, (_, index) => ({
  index,
  constellationIndex: index % 5,
}));
const lines = [
  { from: 0, to: 1 },
  { from: 2, to: 3 },
];
const connections = [
  { from: 4, to: 5 },
  { from: 6, to: 7 },
];
const layout = { stars, lines, connections };

test("phantom strands connect distinct constellations without changing the literary graph", () => {
  const snapshot = JSON.stringify(layout);
  const strands = createConstellationIncursions(layout, () => 0.3);
  assert.equal(strands.length, 10);
  const key = (edge) => [edge.from, edge.to].sort((a, b) => a - b).join(":");
  const known = new Set([...lines, ...connections].map(key));
  const degrees = new Map();
  for (const edge of strands) {
    assert.ok(edge.isIncursion);
    assert.notEqual(stars[edge.from].constellationIndex, stars[edge.to].constellationIndex);
    assert.ok(!known.has(key(edge)));
    known.add(key(edge));
    for (const index of [edge.from, edge.to]) degrees.set(index, (degrees.get(index) ?? 0) + 1);
  }
  assert.ok([...degrees.values()].every((degree) => degree <= 2));
  assert.equal(JSON.stringify(layout), snapshot);
});

test("the fracture has a bounded visual budget and varied link selections", () => {
  assert.notDeepEqual(
    createConstellationIncursions(layout, () => 0.1),
    createConstellationIncursions(layout, () => 0.8),
  );
  assert.ok(createConstellationIncursions({ ...layout, stars: [] }).length === 0);
});
