"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import { useRenderingQuality } from "../rendering/quality/QualityProvider";
import { useRenderDemand, useRenderScheduler } from "../runtime/render-scheduler";
import { useWorkingSet } from "../runtime/working-set/WorkingSetProvider";

import { createAbyssMaterialPass } from "./abyssMaterials";
import { createAnimeMaterialPass } from "./animeMaterials";
import { createFractureMaterialPass } from "./fractureMaterials";
import { REALITY_INVARIANT_MATERIAL } from "./realitySurface";
import { BLUEPRINT_ART_MATERIAL, useActiveReality, useRealityFracture } from "./RealityProvider";

import type { Reality } from "./RealityProvider";

const FIELD_HUE = 216.7 / 360;
const FIELD_SATURATION = 0.72;
const FIELD_LIGHTNESS = 0.42;
const BLUEPRINT_FIELD = new THREE.Color().setHSL(FIELD_HUE, FIELD_SATURATION, FIELD_LIGHTNESS);
const ANIME_FIELD = new THREE.Color("#322747");
const ABYSS_FIELD = new THREE.Color("#063b42");
const GRAYSCALE_FIELD = new THREE.Color("#242424");
const TECHNICAL_LIGHT = "#ebeced";
const MAPPED_SURFACE_TONE = new THREE.Color().setHSL(FIELD_HUE, 0.35, 0.1);
const BLUEPRINT_ROUGHNESS = 1;
const TRANSITION_DURATION_MS = 850;

const hslScratch = { h: 0, s: 0, l: 0 };
function blueprintTone(original: THREE.Color) {
  original.getHSL(hslScratch);
  const lift = (hslScratch.l - 0.5) * 0.16;
  const lightness = THREE.MathUtils.clamp(FIELD_LIGHTNESS + lift, 0.14, 0.6);
  return new THREE.Color().setHSL(FIELD_HUE, FIELD_SATURATION, lightness);
}

const colorOriginals = new WeakMap<THREE.Color, THREE.Color>();
function originalColorFor(color: THREE.Color) {
  let original = colorOriginals.get(color);
  if (!original) {
    original = color.clone();
    colorOriginals.set(color, original);
  }
  return original;
}

interface SurfaceBackup {
  metalness?: number;
  roughness?: number;
  maps: Partial<Record<(typeof SUPPRESSED_MAP_KEYS)[number], THREE.Texture | null>>;
}
const SUPPRESSED_MAP_KEYS = ["normalMap", "roughnessMap", "metalnessMap", "aoMap"] as const;
const materialSurfaceBackups = new WeakMap<THREE.Material, SurfaceBackup>();
const mappedToneMappedBackups = new WeakMap<THREE.Material, boolean>();

type ColoredMaterial = THREE.Material &
  Partial<{
    color: THREE.Color;
    map: THREE.Texture | null;
    metalness: number;
    roughness: number;
    normalMap: THREE.Texture | null;
    roughnessMap: THREE.Texture | null;
    metalnessMap: THREE.Texture | null;
    aoMap: THREE.Texture | null;
    toneMapped: boolean;
  }>;

interface ColorTransitionEntry {
  live: THREE.Color;
  from: THREE.Color;
  to: THREE.Color;
}

function isInstanced(object: THREE.Object3D): object is THREE.InstancedMesh {
  return (object as THREE.InstancedMesh).isInstancedMesh === true;
}

const EDGE_MATERIAL = new THREE.LineBasicMaterial({ color: TECHNICAL_LIGHT, toneMapped: false });
const wireframeGeometryCache = new WeakMap<THREE.BufferGeometry, THREE.WireframeGeometry>();

function applyBlueprintPass(
  scene: THREE.Scene,
  reality: Reality["id"],
  edgeLineCache: THREE.LineSegments[],
): ColorTransitionEntry[] {
  const toBlueprint = reality === "blueprint";
  const entries: ColorTransitionEntry[] = [];
  const buildEdges = edgeLineCache.length === 0;
  const addColor = (color: THREE.Color, target?: THREE.Color) => {
    const original = originalColorFor(color);
    entries.push({
      live: color,
      from: color.clone(),
      to: target ?? original,
    });
  };
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => {
      if ([BLUEPRINT_ART_MATERIAL, REALITY_INVARIANT_MATERIAL].includes(material.name)) return;
      const colored = material as ColoredMaterial;
      if (!colored.color) return;
      const hasPhotoMap = Boolean(colored.map);
      addColor(
        colored.color,
        toBlueprint
          ? hasPhotoMap
            ? MAPPED_SURFACE_TONE
            : blueprintTone(originalColorFor(colored.color))
          : undefined,
      );
      if (hasPhotoMap) {
        if (colored.toneMapped !== undefined) {
          if (!mappedToneMappedBackups.has(material))
            mappedToneMappedBackups.set(material, colored.toneMapped);
          colored.toneMapped = toBlueprint ? false : mappedToneMappedBackups.get(material)!;
        }
        return;
      }
      let surface = materialSurfaceBackups.get(material);
      if (!surface) {
        surface = {
          metalness: colored.metalness,
          roughness: colored.roughness,
          maps: Object.fromEntries(SUPPRESSED_MAP_KEYS.map((key) => [key, colored[key] ?? null])),
        };
        materialSurfaceBackups.set(material, surface);
      }
      if (colored.metalness !== undefined) colored.metalness = toBlueprint ? 0 : surface.metalness;
      if (colored.roughness !== undefined)
        colored.roughness = toBlueprint ? BLUEPRINT_ROUGHNESS : surface.roughness;
      let mapsChanged = false;
      SUPPRESSED_MAP_KEYS.forEach((key) => {
        const originalMap = surface!.maps[key];
        if (!originalMap) return;
        const next = toBlueprint ? null : originalMap;
        if (colored[key] !== next) {
          colored[key] = next;
          mapsChanged = true;
        }
      });
      if (mapsChanged) material.needsUpdate = true;
    });
    if (buildEdges && !isInstanced(mesh) && mesh.geometry) {
      let wireframe = wireframeGeometryCache.get(mesh.geometry);
      if (!wireframe) {
        wireframe = new THREE.WireframeGeometry(mesh.geometry);
        wireframeGeometryCache.set(mesh.geometry, wireframe);
      }
      const line = new THREE.LineSegments(wireframe, EDGE_MATERIAL);
      line.raycast = () => {};
      line.visible = false;
      mesh.add(line);
      edgeLineCache.push(line);
    }
  });
  let field: THREE.Color | undefined;
  if (toBlueprint) field = BLUEPRINT_FIELD;
  if (reality === "anime") field = ANIME_FIELD;
  if (reality === "grayscale") field = GRAYSCALE_FIELD;
  if (reality === "abyss") field = ABYSS_FIELD;
  if (scene.background instanceof THREE.Color) addColor(scene.background, field);
  if (scene.fog) addColor(scene.fog.color, field);
  edgeLineCache.forEach((line) => {
    const material = (line.parent as THREE.Mesh | null)?.material;
    const isArtwork =
      !Array.isArray(material) &&
      [BLUEPRINT_ART_MATERIAL, REALITY_INVARIANT_MATERIAL].includes(material?.name ?? "");
    line.visible = toBlueprint && !isArtwork;
  });
  return entries;
}

export function RealityRuntimeBridge({ revision }: { revision: string }) {
  const scene = useThree((state) => state.scene);
  const selectedId = useActiveReality((reality) => reality.id);
  const fracture = useRealityFracture();
  const smartTv = useRenderingQuality(({ preliminary }) => Boolean(preliminary.smartTv));
  const realityId = fracture ? "cinematic" : selectedId;
  const renderDemand = useRenderDemand("reality-runtime");
  const edgeLinesRef = useRef<THREE.LineSegments[]>([]);
  const transitionRef = useRef<{ entries: ColorTransitionEntry[]; start: number } | null>(null);

  const animePass = useRef<ReturnType<typeof createAnimeMaterialPass> | null>(null);

  useLayoutEffect(() => {
    if (realityId !== "anime") return;
    const pass = createAnimeMaterialPass();
    animePass.current = pass;
    return () => {
      pass.dispose();
      animePass.current = null;
      renderDemand.invalidate("reality-transition");
    };
  }, [realityId, renderDemand]);

  useLayoutEffect(() => {
    if (!animePass.current) return;
    animePass.current.sync(scene);
    renderDemand.invalidate("reality-transition");
  }, [realityId, renderDemand, revision, scene]);

  useEffect(() => {
    transitionRef.current = {
      entries: applyBlueprintPass(scene, realityId, edgeLinesRef.current),
      start: performance.now(),
    };
    renderDemand.invalidate("reality-transition");
    return renderDemand.acquireFor(
      { reason: "reality-transition", priority: 2 },
      TRANSITION_DURATION_MS + 100,
    );
  }, [realityId, scene, renderDemand]);

  // Suspense can mount artwork after the initial reality change.
  const surfaceRevision = useRenderScheduler((state) => state.shadowRevision);
  const posters = useWorkingSet(({ resources }) => resources["wall-images"]);
  const polaroid = useWorkingSet(({ resources }) => resources["polaroid-photo"]);
  const abyssPass = useRef<ReturnType<typeof createAbyssMaterialPass> | null>(null);
  useLayoutEffect(() => {
    if (realityId !== "abyss") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pass = createAbyssMaterialPass(reduced);
    abyssPass.current = pass;
    pass.sync(scene);
    const release = reduced
      ? () => undefined
      : renderDemand.acquireContinuous({
          reason: "reality-transition",
          cadence: smartTv ? "15fps" : "30fps",
          priority: 1,
        });
    renderDemand.invalidate("reality-transition");
    return () => {
      release();
      pass.dispose();
      abyssPass.current = null;
      renderDemand.invalidate("reality-transition");
    };
  }, [realityId, renderDemand, scene, smartTv]);
  useLayoutEffect(() => {
    if (abyssPass.current?.sync(scene)) renderDemand.invalidate("projection-sync");
  }, [realityId, revision, renderDemand, scene, posters, polaroid, surfaceRevision]);

  const fracturePass = useRef<ReturnType<typeof createFractureMaterialPass> | null>(null);
  useLayoutEffect(() => {
    if (!fracture) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pass = createFractureMaterialPass(reduced);
    pass.sync(scene);
    fracturePass.current = pass;

    const release = reduced
      ? () => undefined
      : renderDemand.acquireContinuous({
          reason: "reality-transition",
          cadence: smartTv ? "15fps" : "30fps",
          priority: 1,
        });
    const scan = window.setInterval(() => {
      if (document.hidden) return;
      const changed = pass.sync(scene);
      if (reduced && changed) renderDemand.invalidate("reality-transition");
    }, 420);

    renderDemand.invalidate("reality-transition");
    return () => {
      clearInterval(scan);
      release();
      pass.dispose();
      fracturePass.current = null;
    };
  }, [fracture, renderDemand, scene, smartTv]);

  useLayoutEffect(() => {
    if (fracturePass.current?.sync(scene)) renderDemand.invalidate("reality-transition");
  }, [renderDemand, revision, scene]);

  useFrame(() => {
    abyssPass.current?.tick(performance.now() / 1000);
    if (fracture) fracturePass.current?.tick((performance.now() - fracture.startedAt) / 1000);
    const transition = transitionRef.current;
    if (!transition) return;
    const t = Math.min(1, (performance.now() - transition.start) / TRANSITION_DURATION_MS);
    const eased = t * t * (3 - 2 * t);
    transition.entries.forEach(({ live, from, to }) => live.lerpColors(from, to, eased));
    if (t >= 1) transitionRef.current = null;
  });

  return null;
}
