"use client";

import { useCallback } from "react";

import * as THREE from "three";

import { withSceneBasePath } from "../camera/sceneRoutes";
import { useActiveReality } from "../reality/RealityProvider";
import { useRenderingQuality } from "../rendering/quality";
import { useRenderDemand } from "../runtime/render-scheduler";
import { useOwnedTexture } from "../runtime/working-set";

interface SurfaceTextureOptions {
  name: "walnut" | "floor";
  repeat: readonly [number, number];
}

const SURFACES: Record<SurfaceTextureOptions["name"], SurfaceTextureOptions> = {
  // Extruded desk UVs are in world units; the floor plane uses normalized UVs.
  walnut: { name: "walnut", repeat: [1 / 3, 1] },
  floor: { name: "floor", repeat: [6, 15] },
};

function configureSurface(options: SurfaceTextureOptions, color: boolean) {
  return (texture: THREE.Texture) => {
    texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...options.repeat);
    // Mipmaps and a modest anisotropy keep the fine grain stable at grazing angles.
    texture.anisotropy = 4;
  };
}

const CONFIGURATIONS = {
  walnut: {
    color: configureSurface(SURFACES.walnut, true),
    surface: configureSurface(SURFACES.walnut, false),
  },
  floor: {
    color: configureSurface(SURFACES.floor, true),
    surface: configureSurface(SURFACES.floor, false),
  },
};

const ANIME_WOOD_PATH = "/realities/anime/wood-paint.webp";
const PAINTED_WOOD_CONFIGURATIONS = {
  walnut: configureSurface({ name: "walnut", repeat: [0.34, 0.46] }, true),
  floor: configureSurface({ name: "floor", repeat: [3, 5] }, true),
};

export function useSurfaceTextures(name: SurfaceTextureOptions["name"]) {
  const anime = useActiveReality(({ id }) => id === "anime");
  const detailed = useRenderingQuality(
    ({ profile }) => profile.id !== "mobile" && profile.id !== "fallback",
  );
  const map = useOwnedTexture(
    withSceneBasePath(anime ? ANIME_WOOD_PATH : `/materials/${name}-color.webp`),
    `surface:${name}:color`,
    true,
    anime ? PAINTED_WOOD_CONFIGURATIONS[name] : CONFIGURATIONS[name].color,
  );
  // Mobile keeps the same grain and scale, without extra roughness/bump sampling or downloads.
  const surface = useOwnedTexture(
    withSceneBasePath(`/materials/${name}-surface.webp`),
    `surface:${name}:detail`,
    detailed && !anime,
    CONFIGURATIONS[name].surface,
  );
  // A keyed surface replaces its material after the loader reports readiness.
  const demand = useRenderDemand(`surface:${name}`);
  const materialRef = useCallback(
    (material: THREE.MeshStandardMaterial | null) => {
      if (material) demand.invalidate("asset-ready");
    },
    [demand],
  );
  return { map, surface, materialRef };
}
