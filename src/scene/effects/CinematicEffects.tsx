"use client";

import { memo, useEffect, useLayoutEffect, useRef } from "react";

import { useFrame, useThree } from "@react-three/fiber";
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  HueSaturation,
  N8AO,
  Vignette,
} from "@react-three/postprocessing";

import { measurePerformanceTask } from "../diagnostics/performance/performanceStore";
import { useActiveReality } from "../reality";
import { useRenderDemand, useRenderSchedulerStore } from "../runtime/render-scheduler";

import type { ReactElement, ReactNode } from "react";
import type {
  DepthOfFieldEffect,
  EffectComposer as PostprocessingEffectComposer,
} from "postprocessing";
import type { SceneSettings } from "../Scene";
import type { RenderIsolationState } from "../rendering/renderIsolation";
import type { RenderingQualityProfile, ResolvedQualityFeatures } from "../rendering/quality";

function ManagedEffectComposer({ children }: { children: ReactNode }) {
  const composerRef = useRef<PostprocessingEffectComposer | null>(null);
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  // The wrapper watches CSS size only. A DPR-only change also resizes GPU targets.
  useLayoutEffect(() => {
    composerRef.current?.setSize(size.width, size.height);
  }, [dpr, size]);
  useEffect(() => {
    const composer = composerRef.current;
    return () => composer?.dispose();
  }, []);
  return (
    <EffectComposer ref={composerRef} multisampling={0}>
      {children as ReactElement[]}
    </EffectComposer>
  );
}

function CinematicEffects({
  focusDistance,
  focusRef,
  readingMode,
  isolation,
  profile,
  features,
}: {
  focusDistance: SceneSettings["focusDistance"];
  focusRef: React.MutableRefObject<number>;
  readingMode: boolean;
  isolation: RenderIsolationState;
  profile: RenderingQualityProfile;
  features: ResolvedQualityFeatures;
}) {
  const dof = useRef<DepthOfFieldEffect | null>(null);
  const gl = useThree((state) => state.gl);
  const reality = useActiveReality(({ id }) => id);
  const blueprint = reality === "blueprint";
  const anime = reality === "anime";
  const renderDemand = useRenderDemand("cinematic-effects"),
    scheduler = useRenderSchedulerStore();
  const showLensEffects = !readingMode && !blueprint && !anime;
  const composerActive = isolation.postProcessing && features.postProcessing;
  useLayoutEffect(() => {
    if (!composerActive) gl.autoClear = true;
    return () => {
      gl.autoClear = true;
    };
  }, [composerActive, gl]);
  useEffect(
    () => renderDemand.acquireFor({ reason: "effects-settle", priority: 2 }, 500),
    [composerActive, profile.id, readingMode, reality, renderDemand],
  );
  useFrame(() =>
    measurePerformanceTask("CinematicEffectsFocusUpdate", () => {
      if (!features.depthOfField) return;
      const effect = dof.current as {
        circleOfConfusionMaterial?: { uniforms?: { focusDistance?: { value: number } } };
      } | null;
      const uniform = effect?.circleOfConfusionMaterial?.uniforms?.focusDistance;
      if (uniform && Math.abs(uniform.value - focusRef.current) > 0.000001) {
        uniform.value = focusRef.current;
        scheduler.recordDof();
      }
    }),
  );
  if (!composerActive) return null;
  return (
    <ManagedEffectComposer>
      {isolation.ambientOcclusion && features.ambientOcclusion && !blueprint && !anime ? (
        <N8AO
          aoRadius={profile.postprocessing.ao.radius}
          intensity={profile.postprocessing.ao.intensity}
          distanceFalloff={profile.postprocessing.ao.distanceFalloff}
          quality={profile.postprocessing.ao.quality}
          halfRes={profile.postprocessing.ao.halfResolution}
        />
      ) : null}
      {showLensEffects && features.depthOfField ? (
        <DepthOfField
          ref={dof}
          focusDistance={focusDistance}
          focalLength={profile.postprocessing.dof.focalLength}
          bokehScale={profile.postprocessing.dof.bokehScale}
          height={profile.postprocessing.dof.height}
        />
      ) : null}
      {showLensEffects && isolation.bloom && features.bloom ? (
        <Bloom
          intensity={profile.postprocessing.bloom.intensity}
          luminanceThreshold={profile.postprocessing.bloom.luminanceThreshold}
          luminanceSmoothing={profile.postprocessing.bloom.luminanceSmoothing}
          mipmapBlur={profile.postprocessing.bloom.mipmapBlur}
        />
      ) : null}
      {features.grading ? (
        <HueSaturation
          hue={profile.postprocessing.grading.hue}
          saturation={profile.postprocessing.grading.saturation}
        />
      ) : null}
      {isolation.vignette && features.vignette ? (
        <Vignette
          eskil={false}
          offset={profile.postprocessing.vignette.offset}
          darkness={profile.postprocessing.vignette.darkness}
        />
      ) : null}
    </ManagedEffectComposer>
  );
}

// A new children array makes the composer rebuild every effect pass.
export default memo(CinematicEffects);
