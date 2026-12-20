import type { Material, Mesh, MeshStandardMaterial, Object3D } from "three";

const ANIME_FRAGMENT = /* glsl */ `
  float animeLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float animeBand = 0.055
    + 0.15 * smoothstep(0.09, 0.16, animeLuma)
    + 0.20 * smoothstep(0.23, 0.31, animeLuma)
    + 0.22 * smoothstep(0.42, 0.51, animeLuma)
    + 0.27 * smoothstep(0.66, 0.76, animeLuma);
  vec3 animeColor = gl_FragColor.rgb * (animeBand / max(animeLuma, 0.045));
  animeColor = mix(vec3(animeBand), animeColor, 0.96);
  vec3 animeTint = mix(vec3(0.92, 0.87, 1.09), vec3(1.12, 1.05, 0.94), animeBand);
  float animeRim = 1.0 - smoothstep(0.05, 0.24, abs(dot(normal, normalize(vViewPosition))));
  gl_FragColor.rgb = mix(
    mix(gl_FragColor.rgb, max(animeColor * animeTint, vec3(0.0)), 0.58),
    vec3(0.069, 0.039, 0.086),
    animeRim * 0.42
  );
`;

function isAnimeSurface(material: Material): material is MeshStandardMaterial {
  const surface = material as MeshStandardMaterial;
  return surface.isMeshStandardMaterial === true && !surface.transparent;
}

export function createAnimeMaterialPass() {
  const restoreMaterial = new Map<Material, () => void>();

  function sync(root: Object3D) {
    const visibleMaterials = new Set<Material>();
    root.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (!isAnimeSurface(material)) continue;
        visibleMaterials.add(material);
        if (restoreMaterial.has(material)) continue;

        const originalCompile = material.onBeforeCompile;
        const originalCacheKey = material.customProgramCacheKey;
        const cacheKey = originalCacheKey.call(material);
        material.onBeforeCompile = function (shader, renderer) {
          originalCompile.call(this, shader, renderer);
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <tonemapping_fragment>",
            `#include <tonemapping_fragment>\n${ANIME_FRAGMENT}`,
          );
        };
        material.customProgramCacheKey = () => `${cacheKey}:anime`;
        material.needsUpdate = true;
        restoreMaterial.set(material, () => {
          material.onBeforeCompile = originalCompile;
          material.customProgramCacheKey = originalCacheKey;
          material.needsUpdate = true;
        });
      }
    });
    for (const [material, restore] of restoreMaterial) {
      if (visibleMaterials.has(material)) continue;
      restore();
      restoreMaterial.delete(material);
    }
  }

  function dispose() {
    for (const restore of restoreMaterial.values()) restore();
    restoreMaterial.clear();
  }

  return { sync, dispose };
}
