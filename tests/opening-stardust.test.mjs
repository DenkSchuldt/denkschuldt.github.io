import assert from "node:assert/strict";
import test from "node:test";

import {
  createOpeningParticles,
  glyphSweepX,
  OPENING_CREDITS_DURATION_MS,
  openingParticlePosition,
  openingStardustFrame,
} from "../src/scene/camera/openingStardust.ts";

const from = { points: new Float32Array([1, 2, 3, 4, 5, 6]), count: 3, spacing: 2 };
const to = { points: new Float32Array([190, 260, 210, 275]), count: 2, spacing: 2 };

test("the source erodes and the destination rebuilds within the six-second intro", () => {
  assert.equal(OPENING_CREDITS_DURATION_MS, 6000);
  assert.equal(openingStardustFrame(1000).identity, 1);
  assert.equal(openingStardustFrame(1000).sourceSweep, 0);
  const travelling = openingStardustFrame(1955);
  assert.equal(travelling.morphAlpha, 1);
  assert.equal(travelling.sourceSweep, 0.5);
  assert.equal(travelling.arrivalSweep, 0);
  const arriving = openingStardustFrame(2855);
  assert.equal(arriving.sourceSweep, 1);
  assert.equal(arriving.arrivalSweep, 0.5);
  assert.equal(openingStardustFrame(3650).thesis, 1);
  assert.equal(openingStardustFrame(5100).dissolveAlpha, 1);
  assert.equal(openingStardustFrame(6000).thesis, 0);
  assert.equal(openingStardustFrame(6000).dissolveAlpha, 0);
  assert.equal(glyphSweepX([10, 20, 30, 40], 0.5), 30);
});

test("each grain moves forward along its path without a radial expansion", () => {
  const particles = createOpeningParticles(from, to, 3, 390, 844, () => 0.5);
  assert.equal(particles.length, 3);
  for (const particle of particles) {
    const source = openingParticlePosition(particle, 1470, false);
    const target = openingParticlePosition(particle, 3150, false);
    const dispersed = openingParticlePosition(particle, 5980, true);
    assert.equal(source.x, particle.fromX);
    assert.equal(source.y, particle.fromY);
    assert.ok(Math.abs(target.x - particle.toX) < 0.001);
    assert.ok(Math.abs(target.y - particle.toY) < 0.001);
    assert.equal(dispersed.alpha, 0);
    assert.ok(Math.hypot(dispersed.x - particle.toX, dispersed.y - particle.toY) > 0);
    const dx = particle.toX - particle.fromX;
    const dy = particle.toY - particle.fromY;
    const distance = Math.hypot(dx, dy);
    let previous = -1;
    for (let time = 1600; time <= 3150; time += 20) {
      const p = openingParticlePosition(particle, time, false);
      const rx = p.x - particle.fromX;
      const ry = p.y - particle.fromY;
      const forward = (rx * dx + ry * dy) / distance;
      const sideways = Math.abs(rx * -dy + ry * dx) / distance;
      assert.ok(forward >= previous - 0.001);
      assert.ok(sideways <= distance * 0.15);
      previous = forward;
    }
  }
  // Not all grains depart or land together.
  assert.ok(particles[2].delay - particles[0].delay > 500);
  const early = openingParticlePosition(particles[0], 2050, false);
  const late = openingParticlePosition(particles[2], 2050, false);
  assert.ok(early.x > particles[0].fromX);
  assert.equal(late.x, particles[2].fromX);
});

test("particle counts obey the mobile budget and empty glyphs use the fallback", () => {
  assert.equal(createOpeningParticles(from, to, 2, 390, 844).length, 2);
  assert.equal(createOpeningParticles(from, { ...to, count: 0 }, 10, 390, 844).length, 0);
});

test("the final phrase scatters outward and upward rather than falling in one direction", () => {
  const points = new Float32Array(80);
  for (let index = 0; index < 40; index++) {
    points[index * 2] = 190 + index;
    points[index * 2 + 1] = 260 + (index % 5);
  }
  const particles = createOpeningParticles(
    from,
    { points, count: 40, spacing: 2 },
    40,
    390,
    844,
    () => 0.5,
  );
  const offsets = particles.map((particle) => {
    const point = openingParticlePosition(particle, 5980, true);
    return { x: point.x - particle.toX, y: point.y - particle.toY };
  });
  assert.ok(offsets.some(({ x, y }) => x > 0 && y < 0));
  assert.ok(offsets.some(({ x, y }) => x < 0 && y < 0));
  assert.ok(offsets.some(({ x, y }) => x > 0 && y > 0));
  assert.ok(offsets.some(({ x, y }) => x < 0 && y > 0));
  assert.ok(offsets.reduce((sum, offset) => sum + offset.y, 0) < 0);
  assert.equal(openingStardustFrame(4500).thesis, 1);
  assert.ok(openingStardustFrame(4750).thesis > 0 && openingStardustFrame(4750).thesis < 1);
  assert.equal(openingStardustFrame(5100).thesis, 0);
});
