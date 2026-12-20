"use client";

import { useEffect, useMemo, useRef } from "react";

import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { useActiveReality, useRealityFracture } from "../reality";

const COUNT = 96;

function createPlanktonGeometry() {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  const random = (n: number) => {
    const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = (random(i * 3) - 0.5) * 9;
    positions[i * 3 + 1] = 0.35 + random(i * 3 + 1) * 4;
    positions[i * 3 + 2] = (random(i * 3 + 2) - 0.5) * 8;
    seeds[i] = random(i + 777);
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
  return geometry;
}

export function AbyssAtmosphere() {
  const active = useActiveReality(({ id }) => id === "abyss");
  const fracture = useRealityFracture();
  return active && !fracture ? <Plankton /> : null;
}

function Plankton() {
  const reducedMotion = useRef(false);
  const geometry = useMemo(createPlanktonGeometry, []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { time: { value: 0 } },
        vertexShader: /* glsl */ `
      attribute float seed;
      uniform float time;
      varying float vSeed;
      void main() {
        vSeed = seed;
        vec3 p = position;
        p.x += sin(time * .22 + seed * 11.) * .25;
        p.y += sin(time * .13 + seed * 23.) * .18;
        p.z += cos(time * .19 + seed * 13.) * .24;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((3. + seed * 3.) / max(1., -mv.z) * 2., 1.5, 7.);
      }
    `,
        fragmentShader: /* glsl */ `
      varying float vSeed;
      void main() {
        float halo = 1. - smoothstep(.04, .5, length(gl_PointCoord - .5));
        vec3 color = mix(vec3(.13, .92, .77), vec3(.96, .62, .28), step(.82, vSeed));
        gl_FragColor = vec4(color, halo * .72);
      }
    `,
      }),
    [],
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedMotion.current = media.matches;
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(() => {
    material.uniforms.time.value = reducedMotion.current ? 0 : performance.now() / 1000;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} dispose={null} />;
}
