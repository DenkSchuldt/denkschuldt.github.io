import type { Material } from "three";

export const REALITY_INVARIANT_MATERIAL = "denkos-reality-invariant";

// A navigation fade temporarily enables blending on otherwise opaque surfaces.
export const fadingOpaqueMaterials = new WeakSet<Material>();
