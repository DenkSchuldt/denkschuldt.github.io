import type {
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Texture,
} from "three";

export interface FractureArtwork {
  anime: Texture;
  blueprint: Texture;
}

const VERTEX = /* glsl */ `
  vec4 fracturePosition = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    fracturePosition = instanceMatrix * fracturePosition;
  #endif
  vFractureWorld = (modelMatrix * fracturePosition).xyz;
  #ifdef FRACTURE_ART
    vFractureUv = uv;
  #endif
`;

const FRAGMENT = /* glsl */ `
  vec3 p = vFractureWorld;
  float age = max(0., fractureTime - .24);
  float phase = age * .44 * fractureMotion;
  float ink = sin(p.x * 1.65 + p.z * 1.12 + sin(p.y * 1.8) + phase);
  float bloom = sin(p.y * 1.7 - p.z * 1.43 + sin(p.x * 1.1) - phase * 1.24);
  float tide = sin(p.z * 1.86 + p.x * .44 + sin(p.y * 1.33) + phase * .71);
  float paintedWeight = smoothstep(-.45, .78, ink) * .90;
  float planWeight = smoothstep(-.22, .84, bloom) * .92;
  float grayWeight = smoothstep(.0, .88, tide) * .91;

  vec3 base = gl_FragColor.rgb;
  float luma = dot(base, vec3(.2126, .7152, .0722));
  float steps = luma * 6.;
  float steppedLuma = (floor(steps) + smoothstep(.20, .82, fract(steps))) / 6.;
  vec3 painted = max(base + (steppedLuma - luma) * .62, vec3(0.));
  painted = painted * vec3(1.15, .94, 1.09) + vec3(.034, .012, .030);

  vec3 grid = abs(fract(p * 10.0 - .5) - .5) / max(fwidth(p * 10.0), vec3(.002));
  float rules = 1. - smoothstep(.15, 1.3, min(max(grid.x, grid.y), grid.z));
  #ifdef STANDARD
    float rim = 1. - smoothstep(.06, .26, abs(dot(normal, normalize(vViewPosition))));
  #else
    float rim = 0.;
  #endif
  vec3 plan = mix(vec3(.026, .068, .185), vec3(.19, .49, .70), smoothstep(.0, .8, luma));
  plan += vec3(.26, .51, .66) * max(rules * .22, rim * .64);

  #ifdef FRACTURE_ART
    painted = texture2D(fractureAnime, vFractureUv).rgb * (.72 + luma * .28);
    plan = texture2D(fractureBlueprint, vFractureUv).rgb * .92;
  #endif
  vec3 fused = mix(base, painted, paintedWeight);
  fused = mix(fused, plan, planWeight * (1. - paintedWeight * .26));
  float fusedLuma = dot(fused, vec3(.2126, .7152, .0722));
  fused = mix(fused, vec3(fusedLuma), grayWeight * (1. - planWeight * .42));
  float spread = .32 + sin(p.x * 2.1 + sin(p.z * 2.4)) * .23;
  float reveal = mix(1., smoothstep(spread, spread + 1.05, age), fractureMotion);
  gl_FragColor.rgb = mix(base, fused, reveal);
`;

function supportsFracture(material: Material) {
  return (
    !material.transparent &&
    ((material as MeshBasicMaterial).isMeshBasicMaterial === true ||
      (material as MeshStandardMaterial).isMeshStandardMaterial === true)
  );
}

export function createFractureMaterialPass(reducedMotion: boolean) {
  const clock = { value: 0 };
  const motion = { value: reducedMotion ? 0 : 1 };
  const patched = new Map<Material, () => void>();

  function sync(root: Object3D) {
    const present = new Set<Material>();
    let changed = false;
    root.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!supportsFracture(material)) continue;
        present.add(material);
        if (patched.has(material)) continue;

        const original = material.onBeforeCompile;
        const originalKey = material.customProgramCacheKey;
        const key = originalKey.call(material);
        const art = material.userData.fractureArtwork as FractureArtwork | undefined;
        const artVarying = art ? "#define FRACTURE_ART\nvarying vec2 vFractureUv;\n" : "";
        const varying = `${artVarying}varying vec3 vFractureWorld;\n`;
        material.onBeforeCompile = function (shader, renderer) {
          original.call(this, shader, renderer);
          shader.uniforms.fractureTime = clock;
          shader.uniforms.fractureMotion = motion;
          if (art) {
            shader.uniforms.fractureAnime = { value: art.anime };
            shader.uniforms.fractureBlueprint = { value: art.blueprint };
          }
          shader.vertexShader =
            varying +
            shader.vertexShader.replace(
              "#include <project_vertex>",
              `#include <project_vertex>\n${VERTEX}`,
            );
          shader.fragmentShader =
            varying +
            "uniform float fractureTime, fractureMotion;\n" +
            (art ? "uniform sampler2D fractureAnime, fractureBlueprint;\n" : "") +
            shader.fragmentShader.replace(
              "#include <tonemapping_fragment>",
              `#include <tonemapping_fragment>\n${FRAGMENT}`,
            );
        };
        material.customProgramCacheKey = () => `${key}:fracture:${Number(Boolean(art))}`;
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
      clock.value = elapsed;
    },
    dispose() {
      patched.forEach((restore) => restore());
      patched.clear();
    },
  };
}
