"use client";

import { sceneForCameraTarget } from "./sceneRegistry";
import { CameraRig } from "./CameraRig";
import { CameraTargetHelpers } from "./CameraTargetHelper";

import type { CameraGaze } from "./cameraGaze";
import type { RoomMotionLook } from "./roomMotionLook";
import type { CinematicNavigationSystem } from "./useCinematicCamera";

export function CameraController({
  system,
  focusRef,
  certificateFocusRef,
  gaze,
  roomMotion,
}: {
  system: CinematicNavigationSystem;
  focusRef: React.MutableRefObject<number>;
  certificateFocusRef: React.MutableRefObject<{ x: number; y: number } | null>;
  gaze?: CameraGaze;
  roomMotion: RoomMotionLook;
}) {
  return (
    <>
      <CameraRig
        requestedTarget={system.selectedTarget}
        directEntry={system.directEntry}
        introVersion={system.introVersion}
        skipVersion={system.skipVersion}
        returnVersion={system.returnVersion}
        resumeVersion={system.resumeVersion}
        workspaceVersion={system.workspaceVersion}
        focusVersion={system.focusVersion}
        reducedMotion={system.reducedMotion}
        paused={system.pauseTransitions}
        transitionSpeed={system.transitionSpeed}
        aboutTransitionSpeed={system.aboutTransitionSpeed}
        openingAboutTransitionSpeed={system.openingAboutTransitionSpeed}
        openingDuration={system.openingDuration}
        openingHold={system.openingHold}
        breathingEnabled={system.breathingEnabled}
        breathingStrength={system.breathingStrength}
        breathingSpeed={system.breathingSpeed}
        overshootStrength={system.overshootStrength}
        nearClip={system.nearClip}
        farClip={system.farClip}
        tuning={system.tuning}
        focusRef={focusRef}
        certificateFocusRef={certificateFocusRef}
        stateRef={system.cameraState}
        resolveSceneTransition={(target) =>
          system.engine.resolveSceneTransition(sceneForCameraTarget(target))
        }
        onTransitionProgress={system.engine.updateTransition}
        onTransitionComplete={system.engine.completeTransition}
        onResponsiveMode={system.engine.setResponsiveMode}
        onIntroState={system.engine.setIntroState}
        gaze={gaze}
        roomMotion={roomMotion}
      />
      <CameraTargetHelpers visible={system.targetHelpers} />
    </>
  );
}
