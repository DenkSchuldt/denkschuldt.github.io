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
