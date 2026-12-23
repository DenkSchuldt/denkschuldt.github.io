"use client";

import { useThree } from "@react-three/fiber";

import { useActiveReality, useRealityFracture } from "../reality";
import {
  RENDERING_INTENT,
  resolveHemisphereIntensity,
  resolveSunShadowRadius,
} from "../rendering/renderingIntent";

import { CachedContactShadows } from "./CachedContactShadows";
import { useCachedSunShadow } from "./useCachedSunShadow";

import type { RenderingQualityProfile, ResolvedQualityFeatures } from "../rendering/quality";

export function Lighting({
  desk,
  sun,
  sunColor,
  bounce,
  fillEnabled = true,
  shadowsEnabled = true,
  profile,
  features,
}: {
  desk: number;
  sun: number;
  sunColor: string;
  bounce: number;
  fillEnabled?: boolean;
  shadowsEnabled?: boolean;
  profile: RenderingQualityProfile;
  features: ResolvedQualityFeatures;
}) {
  const aspect = useThree((state) => state.size.width / state.size.height);
  const reality = useActiveReality(({ id }) => id);
  const blueprint = reality === "blueprint";
  const anime = reality === "anime";
  const grayscale = reality === "grayscale";
  const fracture = useRealityFracture();
  const abyss = reality === "abyss" && !fracture;
  const fill = resolveHemisphereIntensity(bounce, aspect);
  const fillArgs: [string, string, number] = ["#dde4e6", "#4a3c30", fill];
  if (blueprint) {
    fillArgs[0] = "#b8c6db";
    fillArgs[1] = "#16223a";
    fillArgs[2] = fill * 1.6;
  }
  if (anime) {
    fillArgs[0] = "#f0e6fa";
    fillArgs[1] = "#8a7181";
    fillArgs[2] = fill * 1.58;
  }
  if (grayscale) {
    fillArgs[0] = "#e8e8e8";
    fillArgs[1] = "#252525";
    fillArgs[2] = fill * 0.66;
  }
  if (abyss) {
    fillArgs[0] = "#77f1e9";
    fillArgs[1] = "#222551";
    fillArgs[2] = fill * 0.74;
  }
  let keyColor = sunColor;
  let keyIntensity = sun;
  let deskColor = "#ff9b50";
  let deskIntensity = desk * 0.24;
  if (blueprint) {
    keyColor = "#cfe0f5";
    keyIntensity = sun * 0.2;
  }
  if (anime) {
    keyColor = "#e0d7fb";
    keyIntensity = sun * 0.72;
    deskColor = "#ffd39d";
    deskIntensity = desk * 0.34;
  }
  if (grayscale) {
    keyColor = "#ffffff";
    keyIntensity = sun * 1.12;
    deskColor = "#dedede";
    deskIntensity = desk * 0.33;
  }
  if (abyss) {
    keyColor = "#73ebe1";
    keyIntensity = sun * 0.62;
    deskColor = "#98dfd5";
    deskIntensity = desk * 0.08;
  }
  const directionalShadows =
    shadowsEnabled && features.allShadows && features.directionalShadow && !blueprint;
  const sunRef = useCachedSunShadow(directionalShadows, profile.shadows.directionalMapSize);
  return (
    <>
      {fillEnabled && <hemisphereLight name="hemisphere-fill" args={fillArgs} />}
      <directionalLight
        ref={sunRef}
        key={`sun-key:${profile.shadows.directionalMapSize}`}
        name="sun-key"
        position={RENDERING_INTENT.lighting.sunPosition}
        color={keyColor}
        intensity={keyIntensity}
        castShadow={directionalShadows}
        shadow-mapSize={[profile.shadows.directionalMapSize, profile.shadows.directionalMapSize]}
        // Keep depth precision local to this room instead of the 500-unit default.
        shadow-camera-near={0.5}
        shadow-camera-far={30}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-3}
        shadow-bias={-0.00018}
        shadow-radius={resolveSunShadowRadius(profile.shadows.directionalMapSize)}
      />
      {fillEnabled && !blueprint && (
        <pointLight
          name="desk-fill"
          position={[-1.55, 1.72, -1.05]}
          color={deskColor}
          intensity={deskIntensity}
          distance={2.7}
          decay={2}
        />
      )}
      {shadowsEnabled && features.allShadows && features.contactShadows && !blueprint && (
        <CachedContactShadows
          key={`${profile.id}:${profile.shadows.contactResolution}`}
          profile={profile}
        />
      )}
    </>
  );
}
