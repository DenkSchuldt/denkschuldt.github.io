import { useLayoutEffect, useRef } from "react";

import { useThree } from "@react-three/fiber";

import { useRenderDemand, useRenderScheduler } from "../runtime/render-scheduler";

import { createShadowCasterTracker } from "./shadowCasters";

import type { DirectionalLight, DirectionalLightShadow, Scene } from "three";

export function useCachedSunShadow(enabled: boolean, mapSize: number) {
  const scene = useThree((state) => state.scene);
  const canvas = useThree((state) => state.gl.domElement);
  const revision = useRenderScheduler((state) => state.shadowRevision);
  const demand = useRenderDemand("sun-shadow");
  const light = useRef<DirectionalLight>(null);

  useLayoutEffect(() => {
    if (!enabled || !light.current) return;
    const shadow = light.current.shadow;
    const release = cacheSunShadow(scene, shadow);
    function handleRestore() {
      shadow.needsUpdate = true;
      demand.invalidate("projection-sync");
    }
    canvas.addEventListener("webglcontextrestored", handleRestore);
    return () => {
      canvas.removeEventListener("webglcontextrestored", handleRestore);
      release();
    };
  }, [canvas, demand, enabled, mapSize, scene]);

  useLayoutEffect(() => {
    if (enabled && light.current) light.current.shadow.needsUpdate = true;
  }, [enabled, revision]);

  return light;
}

function cacheSunShadow(scene: Scene, shadow: DirectionalLightShadow) {
  const haveCastersChanged = createShadowCasterTracker();
  const previous = scene.onBeforeRender;
  const autoUpdate = shadow.autoUpdate;
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;

  const beforeRender: Scene["onBeforeRender"] = function (...args) {
    previous.apply(scene, args);
    if (haveCastersChanged(scene)) shadow.needsUpdate = true;
  };
  scene.onBeforeRender = beforeRender;
  return () => {
    if (scene.onBeforeRender === beforeRender) scene.onBeforeRender = previous;
    shadow.autoUpdate = autoUpdate;
  };
}
