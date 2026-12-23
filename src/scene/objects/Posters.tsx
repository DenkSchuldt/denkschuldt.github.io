"use client";

import { Suspense, useEffect } from "react";

import { RoundedBox } from "@react-three/drei";
import { useLoader } from "@react-three/fiber";

import { withSceneBasePath } from "../camera/sceneRoutes";
import { BLUEPRINT_ART_MATERIAL, useActiveReality, useRealityFracture } from "../reality";
import { useWorkingSetStore } from "../runtime/working-set";

import { PosterTextureLoader } from "./PosterTextureLoader";
import { StaticBoxes } from "./StaticBoxes";

const WALL_POSTERS = ["arrival", "her", "interstellar", "matrix"];
const WALL_IMAGES = WALL_POSTERS.map((name) =>
  withSceneBasePath(`/wall/${name}.${name === "arrival" ? "webp" : "jpg"}`),
);
const ANIME_WALL_IMAGES = WALL_POSTERS.map((name) =>
  withSceneBasePath(`/realities/anime/wall-${name}.webp`),
);

const BLUEPRINT_WALL_IMAGES = WALL_POSTERS.map((name) =>
  withSceneBasePath(`/realities/blueprint/wall-${name}.webp`),
);

const ABYSS_WALL_IMAGES = WALL_POSTERS.map((name) =>
  withSceneBasePath(`/realities/abyss/wall-${name}.webp`),
);

const FRAME_POSITIONS: Record<"row" | "grid", readonly [number, number][]> = {
  row: [
    [-2.13, 0],
    [-0.71, 0],
    [0.71, 0],
    [2.13, 0],
  ],
  grid: [
    [0.71, 0.45],
    [2.13, 0.45],
    [0.71, -0.45],
    [2.13, -0.45],
  ],
};

const PICTURE_LIGHT_POSITION: Record<"row" | "grid", [number, number, number]> = {
  row: [0, 0.67, 0.08],
  grid: [1.42, 1.12, 0.08],
};

function PosterImages({ positions }: { positions: readonly [number, number][] }) {
  const reality = useActiveReality(({ id }) => id);
  const blueprint = reality === "blueprint";
  const images =
    {
      blueprint: BLUEPRINT_WALL_IMAGES,
      anime: ANIME_WALL_IMAGES,
      abyss: ABYSS_WALL_IMAGES,
    }[reality as "blueprint" | "anime" | "abyss"] ?? WALL_IMAGES;
  const abyss = reality === "abyss";
  const textures = useLoader(PosterTextureLoader, images);
  const workingSet = useWorkingSetStore();
  useEffect(() => {
    const pixels = textures.reduce((sum, { image }) => sum + image.width * image.height, 0);
    workingSet.resourceEvent("prepare-end", "wall-images", {
      status: "resident",
      cache: "shared-loader",
      estimatedDecodedBytes: Math.round((pixels * 4 * 4) / 3),
    });
  }, [textures, workingSet]);

  return (
    <>
      {positions.map(([x, y], i) => (
        <mesh key={WALL_POSTERS[i]} position={[x, y, 0.035]}>
          <planeGeometry args={[1.18, 0.67]} />
          {blueprint || abyss ? (
            <meshBasicMaterial name={BLUEPRINT_ART_MATERIAL} map={textures[i]} toneMapped={false} />
          ) : (
            <meshStandardMaterial map={textures[i]} roughness={0.82} toneMapped />
          )}
        </mesh>
      ))}
    </>
  );
}

function FracturePosterImages({ positions }: { positions: readonly [number, number][] }) {
  // Match the normal poster cache keys so switching realities reuses uploaded textures.
  const textures = useLoader(PosterTextureLoader, WALL_IMAGES);
  const anime = useLoader(PosterTextureLoader, ANIME_WALL_IMAGES);
  const blueprint = useLoader(PosterTextureLoader, BLUEPRINT_WALL_IMAGES);
  const abyss = useLoader(PosterTextureLoader, ABYSS_WALL_IMAGES);
  return positions.map(([x, y], i) => (
    <mesh key={WALL_POSTERS[i]} position={[x, y, 0.035]}>
      <planeGeometry args={[1.18, 0.67]} />
      <meshStandardMaterial
        map={textures[i]}
        roughness={0.82}
        userData={{
          fractureArtwork: {
            anime: anime[i],
            blueprint: blueprint[i],
            abyss: abyss[i],
          },
        }}
      />
    </mesh>
  ));
}

export function Posters({ mobile = false }: { mobile?: boolean }) {
  const fracture = useRealityFracture();
  const layout = mobile ? "grid" : "row";
  const positions = FRAME_POSITIONS[layout];
  return (
    <group position={[1.7, 3, -3.84]}>
      <group position={PICTURE_LIGHT_POSITION[layout]}>
        <RoundedBox
          args={[0.92, 0.075, 0.12]}
          radius={0.035}
          smoothness={2}
          bevelSegments={2}
          castShadow
        >
          <meshStandardMaterial color="#343231" metalness={0.28} roughness={0.55} />
        </RoundedBox>
        <mesh position={[0, -0.03, -0.12]}>
          <boxGeometry args={[0.08, 0.08, 0.22]} />
          <meshStandardMaterial color="#292827" metalness={0.2} roughness={0.6} />
        </mesh>
      </group>
      <StaticBoxes
        positions={positions}
        size={[1.3, 0.79, 0.06]}
        color="#151413"
        roughness={0.72}
        castShadow
      />
      <Suspense fallback={null}>
        {fracture ? (
          <Suspense fallback={<PosterImages positions={positions} />}>
            <FracturePosterImages positions={positions} />
          </Suspense>
        ) : (
          <PosterImages positions={positions} />
        )}
      </Suspense>
    </group>
  );
}
