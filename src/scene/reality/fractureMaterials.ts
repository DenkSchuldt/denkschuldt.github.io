import type {
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Texture,
} from "three";

import { REALITY_INVARIANT_MATERIAL } from "./realitySurface.ts";

import type { PortraitFrames } from "./portraitRegistration";

export interface FractureArtwork {
  anime: Texture;
  blueprint: Texture;
  abyss?: Texture;
  frames?: PortraitFrames;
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

const NOISE = /* glsl */ `
  float fractureHash(vec2 p) {
    vec3 k = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    k += dot(k, k.yzx + 33.33);
    return fract((k.x + k.y) * k.z);
  }

  float fractureNoise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(
      mix(fractureHash(cell), fractureHash(cell + vec2(1., 0.)), f.x),
      mix(fractureHash(cell + vec2(0., 1.)), fractureHash(cell + vec2(1., 1.)), f.x),
      f.y
    );
  }
`;

const FRAGMENT = /* glsl */ `
  vec3 p = vFractureWorld;
  float age = max(0., fractureTime - .24);
  float phase = age * fractureMotion * 2.8;
  vec2 field = p.xz + vec2(p.y * .72, p.y * 1.13);
  #ifdef FRACTURE_ART
    field = vFractureUv * vec2(3.45, 4.28) + field * .34;
  #endif
  float warp = fractureNoise(field * .55 + vec2(8.3, -phase * .10));
  vec2 drift = vec2(warp * 1.46, (1. - warp) * .87);
  float grain = fractureNoise(field * 2.9 + drift - vec2(phase * .068, phase * .043));
  float ink = fractureNoise(field * .98 + drift + vec2(phase * .11, 2.7)) * .78 + grain * .22;
  float bloom = fractureNoise(field.yx * 1.21 - drift + vec2(4.2, -phase * .134));
  float tide = fractureNoise(field * .77 + drift.yx + vec2(-phase * .096, 6.1));
  float paintedWeight = smoothstep(.24, .75, ink) * .94;
  float planWeight = smoothstep(.27, .73, bloom) * .94;
  float grayWeight = smoothstep(.35, .78, tide) * .93;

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

  #ifdef FRACTURE_PORTRAIT
    vec2 portrait = vec2(vFractureUv.x, 1. - vFractureUv.y);
    float edge = (grain - .5) * .22;
    vec2 paintedDrift = vec2(sin(phase * .36), sin(phase * .23)) * vec2(.14, .11);
    vec2 planDrift = vec2(sin(phase * .29), sin(phase * .43)) * vec2(.13, .14);
    vec2 grayDrift = vec2(sin(phase * .25), sin(phase * .32)) * vec2(.12, .13);
    vec2 animeUv = (portrait - fractureAnimeFrame.zw) / fractureAnimeFrame.xy;
    vec2 blueprintUv = (portrait - fractureBlueprintFrame.zw) / fractureBlueprintFrame.xy;
    paintedWeight = 1. - smoothstep(.44, 1., length(
      (portrait - vec2(.93, .42) - paintedDrift) / vec2(.49, .55)) + edge);
    planWeight = 1. - smoothstep(.42, 1., length(
      (portrait - vec2(.21, .79) - planDrift) / vec2(.56, .43)) + edge);
    grayWeight = 1. - smoothstep(.35, 1., length(
      (portrait - vec2(.09, .14) - grayDrift) / vec2(.34, .36)) - edge);
    painted = texture2D(fractureAnime, vec2(animeUv.x, 1. - animeUv.y)).rgb;
    plan = texture2D(fractureBlueprint, vec2(blueprintUv.x, 1. - blueprintUv.y)).rgb;
  #elif defined(FRACTURE_ART)
    painted = texture2D(fractureAnime, vFractureUv).rgb * (.72 + luma * .28);
    plan = texture2D(fractureBlueprint, vFractureUv).rgb * .92;
  #endif
  float abyssWeight = smoothstep(.46, .84, fractureNoise(field * 1.35 - drift + vec2(5.7, phase * .16))) * .84;
  vec3 abyss = base * vec3(.43, .83, .85) + vec3(.014, .067, .075);
  abyss += vec3(.02, .17, .13) * pow(max(0., 1. - abs(ink - tide) * 7.), 3.);
  #ifdef FRACTURE_ABYSS
    #ifdef FRACTURE_PORTRAIT
      vec2 abyssUv = (portrait - fractureAbyssFrame.zw) / fractureAbyssFrame.xy;
      abyss = texture2D(fractureAbyss, vec2(abyssUv.x, 1. - abyssUv.y)).rgb;
      abyssWeight = (1. - smoothstep(.32, 1., length(
        (portrait - vec2(.55, .1) - vec2(sin(phase * .21), sin(phase * .39)) * .12) / vec2(.48, .33)) + edge)) * .92;
    #else
      abyss = texture2D(fractureAbyss, vFractureUv).rgb;
    #endif
  #endif
  vec3 fused = mix(base, painted, paintedWeight);
  fused = mix(fused, plan, planWeight * (1. - paintedWeight * .26));
  fused = mix(fused, abyss, abyssWeight * (1. - planWeight * .2));
  float fusedLuma = dot(fused, vec3(.2126, .7152, .0722));
  #ifdef FRACTURE_PORTRAIT
    fused = mix(fused, vec3(luma), grayWeight);
  #else
    fused = mix(fused, vec3(fusedLuma), grayWeight * (1. - planWeight * .42));
  #endif
  float spread = .08 + warp * .46;
  float reveal = mix(1., smoothstep(spread, spread + 1.05, age), fractureMotion);
  gl_FragColor.rgb = mix(base, fused, reveal);
`;

function supportsFracture(material: Material) {
  return (
    material.name !== REALITY_INVARIANT_MATERIAL &&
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
        const portrait = art?.frames ? "#define FRACTURE_PORTRAIT\n" : "";
        const abyss = art?.abyss ? "#define FRACTURE_ABYSS\n" : "";
        const varying = `${artVarying}${portrait}${abyss}varying vec3 vFractureWorld;\n`;
        material.onBeforeCompile = function (shader, renderer) {
          original.call(this, shader, renderer);
          shader.uniforms.fractureTime = clock;
          shader.uniforms.fractureMotion = motion;
          if (art) {
            shader.uniforms.fractureAnime = { value: art.anime };
            shader.uniforms.fractureBlueprint = { value: art.blueprint };
            if (art.abyss) shader.uniforms.fractureAbyss = { value: art.abyss };
            if (art.frames) {
              shader.uniforms.fractureAnimeFrame = { value: art.frames.anime };
              shader.uniforms.fractureBlueprintFrame = { value: art.frames.blueprint };
              if (art.abyss) shader.uniforms.fractureAbyssFrame = { value: art.frames.abyss };
            }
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
            (art?.frames ? "uniform vec4 fractureAnimeFrame, fractureBlueprintFrame;\n" : "") +
            (art?.abyss ? "uniform sampler2D fractureAbyss;\n" : "") +
            (art?.abyss && art.frames ? "uniform vec4 fractureAbyssFrame;\n" : "") +
            NOISE +
            shader.fragmentShader.replace(
              "#include <tonemapping_fragment>",
              `#include <tonemapping_fragment>\n${FRAGMENT}`,
            );
        };
        material.customProgramCacheKey = () =>
          `${key}:fracture:${art?.frames ? "portrait" : Number(Boolean(art))}${art?.abyss ? ":abyss" : ""}`;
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
