export interface CompanionPosition {
  x: number;
  y: number;
}

export function clampCompanionPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  inset = 38,
): CompanionPosition {
  const normalize = (value: number, dimension: number) =>
    dimension <= inset * 2 ? 0.5 : Math.min(dimension - inset, Math.max(inset, value)) / dimension;
  return { x: normalize(x, width), y: normalize(y, height) };
}

export function parseCompanionPosition(value: string | null): CompanionPosition | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const { x, y } = parsed;
    if (
      typeof x !== "number" ||
      typeof y !== "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0 ||
      x > 1 ||
      y < 0 ||
      y > 1
    )
      return null;
    return { x, y };
  } catch {
    return null;
  }
}

export function getCompanionSpeechSide(position: CompanionPosition | null) {
  if (!position) return "left";
  if (position.y < 0.7) return null;
  return position.x >= 0.5 ? "left" : "right";
}

/** Positions in CSS pixels while the orb is moving. */
export interface CompanionPoint {
  x: number;
  y: number;
}

export function clampCompanionPoint(
  point: CompanionPoint,
  width: number,
  height: number,
): CompanionPoint {
  const position = clampCompanionPosition(point.x, point.y, width, height);
  return { x: position.x * width, y: position.y * height };
}

/** Frame-rate independent ease toward the finger or the projected drop point. */
export function advanceCompanionPoint(
  current: CompanionPoint,
  target: CompanionPoint,
  elapsedMs: number,
  settling: boolean,
): CompanionPoint {
  const timeConstant = settling ? 68 : 28;
  const progress = 1 - Math.exp(-Math.max(0, elapsedMs) / timeConstant);
  const x = current.x + (target.x - current.x) * progress;
  const y = current.y + (target.y - current.y) * progress;
  return Math.hypot(target.x - x, target.y - y) < 0.35 ? target : { x, y };
}

/** A short flick carries momentum; the side rails attract only nearby drops. */
export function getCompanionDropPoint(
  point: CompanionPoint,
  velocity: CompanionPoint,
  width: number,
  height: number,
  reducedMotion: boolean,
): CompanionPoint {
  const speed = Math.hypot(velocity.x, velocity.y);
  const travel = reducedMotion || speed === 0 ? 0 : Math.min(72, speed * 65) / speed;
  const target = clampCompanionPoint(
    { x: point.x + velocity.x * travel, y: point.y + velocity.y * travel },
    width,
    height,
  );
  const inset = 38;
  const pull = Math.min(60, width * 0.14);
  if (width > inset * 2) {
    if (target.x <= inset + pull) target.x = inset;
    else if (target.x >= width - inset - pull) target.x = width - inset;
  }
  // The little orb can dock to either side without covering the lower nav buttons.
  if (width <= 640 && (target.x === inset || target.x === width - inset)) {
    target.y = Math.min(target.y, Math.max(inset, height - 112));
  }
  return clampCompanionPoint(target, width, height);
}
