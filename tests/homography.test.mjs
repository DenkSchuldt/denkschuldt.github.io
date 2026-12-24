import assert from "node:assert/strict";
import test from "node:test";

import { solveHomography } from "../src/scene/homography.ts";

test("CSS transforms map every overlay corner through perspective in both orientations", () => {
  for (const [width, height] of [
    [1200, 770],
    [770, 1200],
    [260, 370],
    [1000, 1600],
  ]) {
    for (const points of [
      [
        { x: 10, y: 20 },
        { x: 150, y: 20 },
        { x: 150, y: 220 },
        { x: 10, y: 220 },
      ],
      [
        { x: -39, y: 18 },
        { x: 532.2, y: 30 },
        { x: 407, y: 620 },
        { x: 11, y: 455 },
      ],
    ]) {
      const css = solveHomography(width, height, points);
      const m = css.slice(9, -1).split(",").map(Number);
      for (const [index, { x, y }] of points.entries()) {
        const u = index === 1 || index === 2 ? width : 0;
        const v = index >= 2 ? height : 0;
        const w = m[3] * u + m[7] * v + 1;
        assert.ok(Math.abs((m[0] * u + m[4] * v + m[12]) / w - x) < 1e-8);
        assert.ok(Math.abs((m[1] * u + m[5] * v + m[13]) / w - y) < 1e-8);
      }
    }
  }
});

test("a collapsed projection never emits an invalid CSS matrix", () => {
  assert.equal(solveHomography(100, 200, Array(4).fill({ x: 3, y: 4 })), null);
});
