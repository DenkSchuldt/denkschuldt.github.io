import { Mesh, MeshBasicMaterial, MeshStandardMaterial } from "three";

import { fadingOpaqueMaterials, REALITY_INVARIANT_MATERIAL } from "./realitySurface.ts";

import type { Material, Object3D } from "three";

const VERTEX = /* glsl */ `
  vec4 abyssPosition = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    abyssPosition = instanceMatrix * abyssPosition;
  #endif
  vAbyssWorld = (modelMatrix * abyssPosition).xyz;
`;

const FRAGMENT = /* glsl */ `
  vec3 p = vAbyssWorld;
  vec2 surface = p.xz + p.y * vec2(.37, .58);
  float t = abyssTime * .38;
  vec2 flow = vec2(sin(surface.y * 1.8 + t), cos(surface.x * 1.6 - t));
  vec2 cell = surface * 2.5 + flow * .58;
  float a = sin(cell.x * 2.2 + sin(cell.y * 1.8 - t));
  float b = sin(cell.y * 2.1 + sin(cell.x * 1.6 + t));
  float caustic = pow(max(0., 1. - abs(a + b) * 1.3), 5.);
  float depth = smoothstep(0., 9., distance(cameraPosition, p));
  #ifdef STANDARD
    float angle = 1. - smoothstep(.03, .48, abs(dot(normal, normalize(vViewPosition))));
  #else
    // Unlit artwork has no view-space normal. Keep its detail at reading distance.
    float angle = 0.;
  #endif
  float beam = smoothstep(-.7, .85, sin(p.x * .63 + p.z * .48 + p.y * .42 + t * .18));
  float crest = smoothstep(.0, 4.2, p.y);
  vec3 base = gl_FragColor.rgb;
  float luma = dot(base, vec3(.2126, .7152, .0722));
  float whitePreserve = smoothstep(.24, .82, luma);
  #ifndef STANDARD
    whitePreserve *= 1. - depth;
    base *= 1. - .45 * depth;
  #endif
  vec3 deepColor = mix(vec3(.008, .026, .048), vec3(.012, .062, .057), beam);
  vec3 water = base * mix(vec3(.32, .64, .72), vec3(.76, .92, .93), whitePreserve) + deepColor;
  water += caustic * vec3(.019, .12, .11) * (.3 + .7 * beam) * (.52 + crest * .48);
  water += angle * mix(vec3(.03, .04, .10), vec3(.025, .10, .08), beam);
  gl_FragColor.rgb = mix(water, deepColor, depth * .5 * (1. - whitePreserve * .5));
`;

export function createAbyssMaterialPass(reducedMotion: boolean) {
  const clock = { value: 0 };
  const patched = new Map<Material, () => void>();

  function sync(root: Object3D) {
    const present = new Set<Material>();
    let changed = false;
    root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const mesh = object;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (
          !(material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial) ||
          (material.transparent && !fadingOpaqueMaterials.has(material)) ||
          material.name === REALITY_INVARIANT_MATERIAL
        )
          continue;
        present.add(material);
        if (patched.has(material)) continue;
        const original = material.onBeforeCompile;
        const originalKey = material.customProgramCacheKey;
        const key = originalKey.call(material);
        material.onBeforeCompile = function (shader, renderer) {
          original.call(this, shader, renderer);
          shader.uniforms.abyssTime = clock;
          shader.vertexShader =
            "varying vec3 vAbyssWorld;\n" +
            shader.vertexShader.replace(
              "#include <project_vertex>",
              "#include <project_vertex>\n" + VERTEX,
            );
          shader.fragmentShader =
            "uniform float abyssTime; varying vec3 vAbyssWorld;\n" +
            shader.fragmentShader.replace(
              "#include <tonemapping_fragment>",
              "#include <tonemapping_fragment>\n" + FRAGMENT,
            );
        };
        material.customProgramCacheKey = () => `${key}:abyss`;
        material.needsUpdate = true;
        changed = true;
        patched.set(material, () => {
          material.onBeforeCompile = original;
          material.customProgramCacheKey = originalKey;
          material.needsUpdate = true;
        });
      }
    });
    for (const [material, restore] of patched) {
      if (present.has(material)) continue;
      restore();
      patched.delete(material);
      changed = true;
    }
    return changed;
  }
  return {
    sync,
    tick(elapsed: number) {
      clock.value = reducedMotion ? 0 : elapsed;
    },
    dispose() {
      patched.forEach((restore) => restore());
      patched.clear();
    },
  };
}
