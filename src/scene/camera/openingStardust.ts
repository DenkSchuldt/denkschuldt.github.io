import type { PoemGlyphSample } from "../components/poemGlyphSampler";

export const OPENING_CREDITS_DURATION_MS = 6000;
const RELEASE_START = 1630;
const RELEASE_WINDOW = 650;
const FLIGHT_MS = 820;
const EXIT_START = 4630;
const EXIT_WINDOW = 300;
const EXIT_FLIGHT_MS = 950;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function progress(start: number, end: number, value: number) {
  return Math.min(1, Math.max(0, (value - start) / (end - start)));
}

function smoothstep(start: number, end: number, value: number) {
  const t = progress(start, end, value);
  return t * t * (3 - 2 * t);
}

export function openingStardustFrame(elapsed: number) {
  const sourceSweep = progress(RELEASE_START, RELEASE_START + RELEASE_WINDOW, elapsed);
  const arrivalSweep = progress(
    RELEASE_START + FLIGHT_MS + 80,
    RELEASE_START + FLIGHT_MS + RELEASE_WINDOW + 80,
    elapsed,
  );

  return {
    identity: smoothstep(30, 420, elapsed) * (sourceSweep < 1 ? 1 : 0),
    thesis:
      arrivalSweep > 0
        ? 1 - smoothstep(EXIT_START - 40, EXIT_START + EXIT_WINDOW + 90, elapsed)
        : 0,
    morphAlpha:
      elapsed >= RELEASE_START - 100 && elapsed <= RELEASE_START + RELEASE_WINDOW + FLIGHT_MS + 240
        ? 1
        : 0,
    dissolveAlpha:
      elapsed >= EXIT_START - 100 && elapsed <= EXIT_START + EXIT_WINDOW + EXIT_FLIGHT_MS ? 1 : 0,
    sourceSweep,
    arrivalSweep,
  };
}

export interface OpeningParticle {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  driftX: number;
  driftY: number;
  exitX: number;
  exitY: number;
  delay: number;
  exitDelay: number;
  seed: number;
  size: number;
  warm: boolean;
}

function orderedGlyphs(sample: PoemGlyphSample) {
  return Array.from({ length: sample.count }, (_, index) => ({
    x: sample.points[index * 2],
    y: sample.points[index * 2 + 1],
  })).sort((a, b) => a.x - b.x || a.y - b.y);
}

export function createOpeningParticles(
  from: PoemGlyphSample,
  to: PoemGlyphSample,
  budget: number,
  viewportWidth: number,
  viewportHeight: number,
  random = Math.random,
) {
  const count = Math.min(budget, Math.max(from.count, to.count));
  if (count <= 0 || !from.count || !to.count) return [];
  const source = orderedGlyphs(from);
  const target = orderedGlyphs(to);
  const spread = Math.min(viewportWidth, viewportHeight);
  const particles: OpeningParticle[] = [];

  for (let index = 0; index < count; index++) {
    const rank = index / Math.max(1, count - 1);
    const start = source[Math.min(source.length - 1, Math.floor(rank * source.length))];
    const end = target[Math.min(target.length - 1, Math.floor(rank * target.length))];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const distance = Math.hypot(dx, dy) || 1;
    const seed = random();
    // The wind bends every path in the same direction; deviation stays
    // perpendicular to travel and small enough to avoid a radial cloud.
    const bend = Math.min(25, spread * 0.065, distance * 0.11) * (0.65 + random() * 0.6);
    // Only the final dissolution is multidirectional. Even angular spacing
    // avoids bunching, with a little random turbulence and buoyancy.
    const exitDistance = spread * (0.2 + random() * 0.3);
    const exitAngle = index * GOLDEN_ANGLE + (random() - 0.5) * 0.4;
    particles.push({
      fromX: start.x,
      fromY: start.y,
      toX: end.x,
      toY: end.y,
      driftX: (-dy / distance) * bend,
      driftY: (dx / distance) * bend,
      exitX: Math.cos(exitAngle) * exitDistance,
      exitY: (Math.sin(exitAngle) - 0.12) * exitDistance,
      delay: rank * RELEASE_WINDOW + (random() - 0.5) * 60,
      exitDelay: random() * EXIT_WINDOW,
      seed,
      size: 0.8 + random() * 0.95,
      warm: random() < 0.38,
    });
  }
  return particles.sort((a, b) => Number(a.warm) - Number(b.warm));
}

export function openingParticlePosition(
  particle: OpeningParticle,
  elapsed: number,
  dissolve: boolean,
) {
  if (dissolve) {
    const departure = EXIT_START + particle.exitDelay;
    const t = progress(departure, departure + EXIT_FLIGHT_MS, elapsed);
    const travel = t * (2 - t);
    return {
      x: particle.toX + particle.exitX * travel,
      y: particle.toY + particle.exitY * travel,
      alpha: smoothstep(departure - 100, departure + 70, elapsed) * (1 - smoothstep(0.32, 1, t)),
      scale: 1 - t * 0.5,
    };
  }

  const departure = RELEASE_START + particle.delay;
  const arrival = departure + FLIGHT_MS;
  const t = smoothstep(departure, arrival, elapsed);
  const airflow = Math.sin(Math.PI * t) * (0.9 + Math.sin(t * 12 + particle.seed * 7) * 0.1);
  return {
    x: particle.fromX + (particle.toX - particle.fromX) * t + particle.driftX * airflow,
    y: particle.fromY + (particle.toY - particle.fromY) * t + particle.driftY * airflow,
    alpha:
      smoothstep(departure - 100, departure + 70, elapsed) *
      (1 - smoothstep(arrival + 70, arrival + 210, elapsed)),
    scale: 1 - Math.sin(Math.PI * t) * 0.22,
  };
}

export function glyphSweepX(points: readonly number[], sweep: number) {
  const index = Math.min(points.length - 1, Math.floor(sweep * points.length));
  return points[index];
}
