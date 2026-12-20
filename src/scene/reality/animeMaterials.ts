import type { Material, Mesh, MeshStandardMaterial, Object3D } from "three";

const MATTE_LIGHTING = /* glsl */ `
  outgoingLight = mix(outgoingLight, totalDiffuse + totalEmissiveRadiance, 0.9);
`;

const PAINTED_PALETTE = /* glsl */ `
  float luminance = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float shadow = 1.0 - smoothstep(0.12, 0.64, luminance);
  float midtone = smoothstep(0.14, 0.32, luminance);
  vec3 pigment = mix(vec3(luminance), gl_FragColor.rgb, 1.07);
  pigment = mix(pigment, pigment * vec3(0.97, 0.91, 1.12), shadow * 0.65);
  pigment += vec3(0.034, 0.019, 0.013) * midtone;
  float contour = 1.0 - smoothstep(0.04, 0.21, abs(dot(normal, normalize(vViewPosition))));
  gl_FragColor.rgb = mix(max(pigment, vec3(0.0)), vec3(0.057, 0.040, 0.067), contour * 0.46);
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
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <opaque_fragment>", `${MATTE_LIGHTING}\n#include <opaque_fragment>`)
            .replace(
              "#include <tonemapping_fragment>",
              `#include <tonemapping_fragment>\n${PAINTED_PALETTE}`,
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
