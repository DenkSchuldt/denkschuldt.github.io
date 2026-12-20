"use client";

import { Suspense } from "react";

import { RoundedBox, useTexture } from "@react-three/drei";
import * as THREE from "three";

import { withSceneBasePath } from "../camera/sceneRoutes";
import { BLUEPRINT_ART_MATERIAL, useActiveReality, useRealityFracture } from "../reality";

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

const FRACTURE_WALL_IMAGES = [
  ...WALL_IMAGES,
  ...ANIME_WALL_IMAGES,
  ...BLUEPRINT_WALL_IMAGES,
  ...ABYSS_WALL_IMAGES,
];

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
  const textures = useTexture(images);
  textures.forEach((texture) => {
    const { width, height } = texture.image as HTMLImageElement;
    const sourceAspect = width / height;
    const frameAspect = 1.18 / 0.67;
    texture.colorSpace = THREE.SRGBColorSpace;
    if (sourceAspect > frameAspect) {
      texture.repeat.set(frameAspect / sourceAspect, 1);
      texture.offset.set((1 - texture.repeat.x) / 2, 0);
    } else {
      texture.repeat.set(1, sourceAspect / frameAspect);
      texture.offset.set(0, (1 - texture.repeat.y) / 2);
    }
  });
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
  const textures = useTexture(FRACTURE_WALL_IMAGES);
  const count = WALL_POSTERS.length;
  textures.forEach((texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
  });
  return positions.map(([x, y], i) => (
    <mesh key={WALL_POSTERS[i]} position={[x, y, 0.035]}>
      <planeGeometry args={[1.18, 0.67]} />
      <meshStandardMaterial
        map={textures[i]}
        roughness={0.82}
        userData={{
          fractureArtwork: {
            anime: textures[i + count],
            blueprint: textures[i + 2 * count],
            abyss: textures[i + 3 * count],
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
      {positions.map(([x, y], i) => (
        <group key={WALL_POSTERS[i]} position={[x, y, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.3, 0.79, 0.06]} />
            <meshStandardMaterial color="#151413" roughness={0.72} />
          </mesh>
        </group>
      ))}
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
