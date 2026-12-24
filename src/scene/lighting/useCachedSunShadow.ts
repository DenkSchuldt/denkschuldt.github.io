import { useLayoutEffect, useRef } from "react";

import { useThree } from "@react-three/fiber";
import { Box3 } from "three";

import { useRenderDemand, useRenderScheduler } from "../runtime/render-scheduler";

import { createShadowCasterTracker } from "./shadowCasters";
import { createShadowRegion } from "./shadowRegion";

import type { Frustum, DirectionalLight, DirectionalLightShadow, Scene } from "three";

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
  const movedBounds = new Box3();
  const haveCastersChanged = createShadowCasterTracker(movedBounds);
  const updateRegion = createShadowRegion();
  const originalFrustum = shadow.getFrustum;
  let region: Frustum | null = null;
  shadow.getFrustum = () => region ?? originalFrustum.call(shadow);
  const previous = scene.onBeforeRender;
  const autoUpdate = shadow.autoUpdate;
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;

  const beforeRender: Scene["onBeforeRender"] = function (...args) {
    previous.apply(scene, args);
    const changed = haveCastersChanged(scene);
    if (!changed && !shadow.needsUpdate) return;
    if (shadow.needsUpdate) movedBounds.makeEmpty();
    region = updateRegion(shadow, movedBounds);
    shadow.needsUpdate = true;
  };
  scene.onBeforeRender = beforeRender;
  return () => {
    if (scene.onBeforeRender === beforeRender) scene.onBeforeRender = previous;
    shadow.getFrustum = originalFrustum;
    if (shadow.map) shadow.map.scissorTest = false;
    shadow.autoUpdate = autoUpdate;
  };
}
