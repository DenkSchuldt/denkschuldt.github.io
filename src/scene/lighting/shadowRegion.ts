import { Box3, Frustum, Matrix4 } from "three";

import type { DirectionalLightShadow } from "three";

// A scissored clear preserves the rest of the existing depth texture. Restrict
// caster culling to the same texels, but leave the light projection unchanged.
export function createShadowRegion() {
  const projected = new Box3();
  const viewProjection = new Matrix4();
  const crop = new Matrix4();
  const frustum = new Frustum();

  return function updateRegion(shadow: DirectionalLightShadow, bounds: Box3) {
    const target = shadow.map;
    if (!target) return null;
    target.scissorTest = false;
    if (bounds.isEmpty()) return null;

    const { camera } = shadow;
    const { width, height } = target;
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    projected.copy(bounds).applyMatrix4(viewProjection);
    // Round outwards with a one-texel margin for floating-point differences.
    const left = Math.max(0, Math.floor(((projected.min.x + 1) * width) / 2) - 1);
    const bottom = Math.max(0, Math.floor(((projected.min.y + 1) * height) / 2) - 1);
    const right = Math.min(width, Math.ceil(((projected.max.x + 1) * width) / 2) + 1);
    const top = Math.min(height, Math.ceil(((projected.max.y + 1) * height) / 2) + 1);
    const w = right - left;
    const h = top - bottom;
    if (w <= 0 || h <= 0 || (w === width && h === height)) return null;

    target.scissor.set(left, bottom, w, h);
    target.scissorTest = true;
    crop.makeScale(width / w, height / h, 1);
    crop.setPosition((width - left - right) / w, (height - bottom - top) / h, 0);
    return frustum.setFromProjectionMatrix(
      crop.multiply(viewProjection),
      camera.coordinateSystem,
      camera.reversedDepth,
    );
  };
}
