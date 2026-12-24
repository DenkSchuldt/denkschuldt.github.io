import type { ScreenProjection } from "./screenProjection";

// Every overlay starts as an axis-aligned rectangle. Solve its two perspective
// coefficients directly on the unit square, then scale the columns to CSS pixels.
export function solveHomography(width: number, height: number, points: ScreenProjection["points"]) {
  const [origin, right, opposite, bottom] = points;
  const rx = right.x - opposite.x;
  const ry = right.y - opposite.y;
  const bx = bottom.x - opposite.x;
  const by = bottom.y - opposite.y;
  const determinant = rx * by - bx * ry;
  if (width <= 0 || height <= 0 || Math.abs(determinant) < 1e-8) return null;

  const dx = origin.x - right.x + opposite.x - bottom.x;
  const dy = origin.y - right.y + opposite.y - bottom.y;
  const perspectiveX = (dx * by - bx * dy) / determinant;
  const perspectiveY = (rx * dy - dx * ry) / determinant;
  const a = (right.x * (1 + perspectiveX) - origin.x) / width;
  const b = (right.y * (1 + perspectiveX) - origin.y) / width;
  const c = (bottom.x * (1 + perspectiveY) - origin.x) / height;
  const d = (bottom.y * (1 + perspectiveY) - origin.y) / height;
  return `matrix3d(${a},${b},0,${perspectiveX / width},${c},${d},0,${perspectiveY / height},0,0,1,0,${origin.x},${origin.y},0,1)`;
}
