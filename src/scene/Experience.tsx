"use client";

import { lazy, Profiler, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Canvas } from "@react-three/fiber";
import * as THREE from "three";

import {
  CinematicRuntimeProvider,
  RuntimeInspector,
  useCinematicRuntimeController,
} from "@denk/cinematic-navigation/react";

import { scheduleAnalytics, trackEvent } from "./analytics";
import { CameraGaze } from "./camera/cameraGaze";
import { shouldSyncRouteShot } from "./camera/cameraNavigation";
import { CinematicFade } from "./camera/CinematicFade";
import { NavigationDebugPanel } from "./camera/NavigationDebugPanel";
import { OpeningCredits } from "./camera/OpeningCredits";
import { RoomMotionLook } from "./camera/roomMotionLook";
import { useRoomMotion } from "./camera/useRoomMotion";
import { SceneNavigation } from "./camera/SceneNavigation";
import { pathForFocus, pathForScene, requireScenePath } from "./camera/sceneRoutes";
import {
  FOCUS_COLLECTIONS,
  getFocusItem,
  GUIDED_SCENE_IDS,
  locationForScene,
  SCENE_REGISTRY,
} from "./camera/sceneRegistry";
import {
  useAutoSceneNavigation,
  useCameraKeyboardNavigation,
  useCameraPinchNavigation,
  useCameraTapNavigation,
  useCinematicNavigation,
} from "./camera/useCinematicCamera";
import { useSceneRouter } from "./camera/useSceneRouter";
import { CertificateGalleryOverlay } from "./components/CertificateGalleryOverlay";
import { PhotoLightbox } from "./components/PhotoLightbox";
import { PoemverseLaunch } from "./components/PoemverseLaunch";
import { usePoems } from "./content/usePoems";
import {
  MeasuredRuntimeFrameBridge,
  PerformanceOverlay,
  PerformanceProbe,
} from "./diagnostics/performance/PerformanceDiagnostics";
import { performanceDiagnostics } from "./diagnostics/performance/performanceStore";
import { createPoemverseStore, usePoemverse } from "./poemverse/poemverseStore";
import {
  RealityProvider,
  RealityRuntimeBridge,
  useActiveReality,
  useRealityStore,
} from "./reality";
import {
  QualityPreferenceControl,
  QualityProvider,
  QualityRuntimeBridge,
  useRenderingQuality,
} from "./rendering/quality";
import { DEFAULT_RENDER_ISOLATION } from "./rendering/renderIsolation";
import { MOBILE_RENDERING_MEDIA_QUERY, RENDERING_INTENT } from "./rendering/renderingIntent";
import {
  RenderSchedulerBridge,
  RenderSchedulerNavigationAdapter,
  RenderSchedulerProvider,
} from "./runtime/render-scheduler";
import {
  WorkingSetNavigationAdapter,
  WorkingSetProvider,
  useDestinationResources,
} from "./runtime/working-set";
import { Scene } from "./Scene";
import { POEMS_TABLET_LAYOUT } from "./sceneLayout";
import { createScreenProjection } from "./screenProjection";
import { useMediaQuery } from "./useMediaQuery";

import type { RuntimeNodeRegistration } from "@denk/cinematic-navigation";
import type { NavigationLocation, SceneId } from "./camera/navigationTypes";
import type { CinematicNavigationSystem } from "./camera/useCinematicCamera";
import type { PoemGlyphSample } from "./components/poemGlyphSampler";
import type { PoemverseScreenPoint } from "./poemverse/poemverseStore";
import type { SceneSettings } from "./Scene";

type PoemInteractionDetail = { slug?: string; title?: string; url?: string; comment?: string };
type FocusedSceneState = { sceneId: string; cameraTargetId: string };

const PoemReader = lazy(() =>
  import("./components/PoemReader").then((module) => ({ default: module.PoemReader })),
);
const ProjectsOverlay = lazy(() =>
  import("./components/ProjectsOverlay").then((module) => ({ default: module.ProjectsOverlay })),
);
const AboutOverlay = lazy(() =>
  import("./components/AboutOverlay").then((module) => ({ default: module.AboutOverlay })),
);
const PoemsOverlay = lazy(() =>
  import("./components/PoemsOverlay").then((module) => ({ default: module.PoemsOverlay })),
);
const PolaroidCaptionOverlay = lazy(() =>
  import("./components/PolaroidCaptionOverlay").then((module) => ({
    default: module.PolaroidCaptionOverlay,
  })),
);
const PhoneOverlay = lazy(() =>
  import("./components/PhoneOverlay").then((module) => ({ default: module.PhoneOverlay })),
);
const RUNTIME_NODES: readonly RuntimeNodeRegistration[] = [
  { id: "world", scope: "world", mountPolicy: "persistent" },
  ...GUIDED_SCENE_IDS.map((sceneId) => ({
    id: `scene:${sceneId}`,
    scope: "scene" as const,
    sceneId,
    mountPolicy: "lazy" as const,
    retainOnSleep: false,
  })),
  ...Object.values(FOCUS_COLLECTIONS).map((collection) => ({
    id: `collection:${collection.id}`,
    scope: "collection" as const,
    sceneId: collection.sceneId,
    collectionId: collection.id,
    mountPolicy: "lazy" as const,
    retainOnSleep: false,
  })),
];

function PortfolioRuntimeDeclaration({
  cameraSystem,
  runtime,
}: {
  cameraSystem: CinematicNavigationSystem;
  runtime: ReturnType<typeof useCinematicRuntimeController>;
}) {
  const nodes = useMemo(() => {
    const focusCollection = cameraSystem.selectedFocusCollection,
      focusItem = cameraSystem.selectedFocusItem;
    return focusCollection && focusItem
      ? [
          ...RUNTIME_NODES,
          {
            id: `focus:${focusCollection}:${focusItem}`,
            scope: "focus-item" as const,
            sceneId: cameraSystem.selectedScene,
            collectionId: focusCollection,
            focusItemId: focusItem,
            mountPolicy: "lazy" as const,
            retainOnSleep: false,
          },
        ]
      : RUNTIME_NODES;
  }, [
    cameraSystem.selectedFocusCollection,
    cameraSystem.selectedFocusItem,
    cameraSystem.selectedScene,
  ]);
  useEffect(() => {
    const cleanups = nodes.map((node) => runtime.registerNode(node));
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [runtime, nodes]);
  return null;
}
const SETTINGS: SceneSettings = {
  desk: 19,
  sun: 2.35,
  sunColor: "#fff1df",
  bounce: 0.62,
  bloom: 0.08,
  fog: 16.5,
  exposure: RENDERING_INTENT.renderer.exposure,
  dof: 0.45,
  focusDistance: 0.02,
  helpers: false,
  laptopPosition: [-0.55, 0, -0.28],
  laptopRotation: -3,
  tabletPosition: POEMS_TABLET_LAYOUT.position,
  tabletRotation: POEMS_TABLET_LAYOUT.rotationDegrees,
  paperPosition: [-2, 0.518],
  paperRotation: 12,
  penPosition: [0.46, 0.05],
  penRotation: 78,
  coffeePosition: [1.18, 0.175, -0.58],
  plantPosition: [-2.48, 1.35, -2.34],
  plantRotationY: -12,
  lampPosition: [-1.9, -0.07, -0.45],
};

export default function Experience({ initialPath = "/" }: { initialPath?: string }) {
  return (
    <QualityProvider>
      <WorkingSetProvider>
        <RenderSchedulerProvider>
          <RealityProvider>
            <ExperienceContent initialPath={initialPath} />
          </RealityProvider>
        </RenderSchedulerProvider>
      </WorkingSetProvider>
    </QualityProvider>
  );
}

function ExperienceContent({ initialPath = "/" }: { initialPath?: string }) {
  useMemo(
    () =>
      performanceDiagnostics.configure(typeof window === "undefined" ? "" : window.location.search),
    [],
  );
  const qualityProfile = useRenderingQuality((state) => state.profile);
  const smartTv = useRenderingQuality(({ preliminary }) => Boolean(preliminary.smartTv));
  const qualityFeatures = useRenderingQuality((state) => state.features);
  const currentDpr = useRenderingQuality((state) => state.adaptive.currentDpr);
  const [renderIsolation, setRenderIsolation] = useState(DEFAULT_RENDER_ISOLATION);
  const [sceneReady, setSceneReady] = useState(false);
  const [cinematicFadeReady, setCinematicFadeReady] = useState(false);
  const [projectsCameraFocused, setProjectsCameraFocused] = useState(false);
  const [projectsOverlayReady, setProjectsOverlayReady] = useState(false);
  const [aboutCameraFocused, setAboutCameraFocused] = useState(false);
  const [aboutOverlayReady, setAboutOverlayReady] = useState(false);
  const [poemsCameraFocused, setPoemsCameraFocused] = useState(false);
  const [poemsOverlayReady, setPoemsOverlayReady] = useState(false);
  const [phoneCameraFocused, setPhoneCameraFocused] = useState(false);
  const [phoneOverlayReady, setPhoneOverlayReady] = useState(false);
  const [poemReaderOpen, setPoemReaderOpen] = useState(false);
  const [readerPoemSlug, setReaderPoemSlug] = useState<string | null>(null);
  const [photoLightboxOpen, setPhotoLightboxOpen] = useState(() =>
    /^\/about\/socials\/?$/.test(initialPath),
  );

  const directPoemEntry = useRef(/^\/poems\/[^/]+(?:\/)?$/.test(initialPath));
  const directPoemOpened = useRef(false);
  const previousProjectsScene = useRef<SceneId | null>(null);
  const previousAboutScene = useRef<SceneId | null>(null);
  const previousPoemsScene = useRef<SceneId | null>(null);
  const previousPhoneScene = useRef<SceneId | null>(null);
  const lastCertificateVisit = useRef<string | null>(null);
  const lastPoemRead = useRef<string | null>(null);
  const sceneReadyRef = useRef(false);
  const pendingSceneFocus = useRef<FocusedSceneState | null>(null);
  const skippedSceneFocus = useRef(false);
  const lastSkipVersion = useRef(0);
  const laptopScreenRef = useRef<THREE.Mesh | null>(null);
  const screenProjectionRef = useMemo(() => createScreenProjection(), []);
  const paperScreenRef = useRef<THREE.Mesh | null>(null);
  const paperProjectionRef = useMemo(() => createScreenProjection(), []);
  const polaroidScreenRef = useRef<THREE.Mesh | null>(null);
  const polaroidProjectionRef = useMemo(() => createScreenProjection(), []);
  const poemsScreenRef = useRef<THREE.Mesh | null>(null);
  const poemsProjectionRef = useMemo(() => createScreenProjection(), []);
  const phoneScreenRef = useRef<THREE.Mesh | null>(null);
  const phoneProjectionRef = useMemo(() => createScreenProjection(), []);
  const poemverse = useMemo(() => createPoemverseStore(), []);
  const cameraGaze = useMemo(() => new CameraGaze(), []);
  const roomMotion = useMemo(() => new RoomMotionLook(), []);
  const poemverseState = usePoemverse(poemverse);
  const poemversePhase = poemverseState.phase;
  const isMobileViewport = useMediaQuery(MOBILE_RENDERING_MEDIA_QUERY);

  useEffect(() => {
    if (!sceneReady) return;
    return scheduleAnalytics();
  }, [sceneReady]);

  const onSceneReady = useCallback(() => setSceneReady(true), []);
  const onCinematicFadeComplete = useCallback(() => setCinematicFadeReady(true), []);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const frame = window.requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      const disabled = new Set((params.get("renderDisable") ?? "").split(",").filter(Boolean));
      if (disabled.size)
        setRenderIsolation((current) => ({
          ...current,
          postProcessing: !disabled.has("post"),
          ambientOcclusion: !disabled.has("ao"),
          vignette: !disabled.has("vignette"),
          bloom: !disabled.has("bloom"),
          shadows: !disabled.has("shadows"),
          environmentLighting: !disabled.has("environment"),
          fillLighting: !disabled.has("fill"),
          mobilePerformanceAdaptations: !disabled.has("mobile"),
        }));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const route = useSceneRouter(initialPath);
  const {
    focusCollectionId: routeFocusCollection,
    sceneId: routeScene,
    navigate: routeNavigate,
    navigateWithinScene,
    replaceWithinScene,
  } = route;
  const commitNavigation = useCallback(
    (location: NavigationLocation) => {
      if (location.focusCollectionId && location.focusItemId) {
        const path = pathForFocus(location.focusCollectionId, location.focusItemId);
        if (routeFocusCollection === location.focusCollectionId) replaceWithinScene(path);
        else routeNavigate(path);
        return;
      }
      const path = pathForScene(location.sceneId);
      if (path === null) return;
      if (routeFocusCollection && routeScene === location.sceneId) replaceWithinScene(path);
      else if (location.sceneId === "opening" || location.sceneId === "about")
        navigateWithinScene(path);
      else routeNavigate(path);
    },
    [routeFocusCollection, routeScene, routeNavigate, navigateWithinScene, replaceWithinScene],
  );
  const cameraSystem = useCinematicNavigation(route, route.directEntry, {
    onNavigate: commitNavigation,
  });
  const showMotionPermissionGate = useRoomMotion(
    roomMotion,
    cameraSystem.selectedScene === "opening",
    cameraSystem.cameraState,
  );
  const { skipIntro } = cameraSystem;
  const onReturningOpeningVisit = useCallback(() => skipIntro(), [skipIntro]);

  performanceDiagnostics.setLocation(
    cameraSystem.selectedScene,
    cameraSystem.selectedFocusCollection,
    cameraSystem.selectedFocusItem,
  );
  const runtime = useCinematicRuntimeController(cameraSystem.engine);

  const poemsSceneActive = cameraSystem.selectedScene === "poems";
  const poemverseMounted = poemverseState.isRetained || poemversePhase !== "idle";
  const poemsResourcesResident = useDestinationResources("poems");
  const projectsResourcesResident = useDestinationResources("projects");
  const aboutResourcesResident = useDestinationResources("about");
  const phoneResourcesResident = useDestinationResources("phone");

  const poemsContent = usePoems(
    poemsSceneActive && routeFocusCollection === "poems" ? (route.slug ?? null) : null,
    poemsResourcesResident,
  );
  const phonePoemsContent = usePoems(null, phoneResourcesResident);
  const workingSetOverlays = useMemo(
    () => [
      ...(poemReaderOpen ? ["poem-reader-chunk", "poem-markdown"] : []),
      ...(cameraSystem.selectedFocusCollection === "certificates" ? ["certificate-original"] : []),
      ...(projectsOverlayReady ? ["projects-overlay"] : []),
      ...(aboutOverlayReady ? ["about-overlay"] : []),
      ...(poemsOverlayReady ? ["poems-overlay"] : []),
      ...(poemverseMounted ? ["poemverse-scene"] : []),
      ...(phoneOverlayReady ? ["phone-overlay"] : []),
    ],
    [
      poemReaderOpen,
      cameraSystem.selectedFocusCollection,
      projectsOverlayReady,
      aboutOverlayReady,
      poemsOverlayReady,
      poemverseMounted,
      phoneOverlayReady,
    ],
  );
  const poemNavigationKey = poemsContent.poems
    .map(
      ({ slug, title, date, imageUrl }) =>
        `${slug}\u0000${title}\u0000${date}\u0000${imageUrl ?? ""}`,
    )
    .join("\u0001");
  const poemNavigationItems = useMemo(
    () =>
      poemsContent.poems.map(({ slug, title, date, imageUrl }) => ({
        slug,
        title,
        date,
        imageUrl,
      })),
    [poemNavigationKey],
  );
  const { syncRoute, goToScene, resumeFromStart } = cameraSystem;
  const realityStore = useRealityStore();

  useEffect(() => {
    sceneReadyRef.current = sceneReady;
  }, [sceneReady]);

  useEffect(() => {
    if (cameraSystem.skipVersion === lastSkipVersion.current) return;
    lastSkipVersion.current = cameraSystem.skipVersion;
    skippedSceneFocus.current = true;
    pendingSceneFocus.current = null;
  }, [cameraSystem.skipVersion]);

  useEffect(() => {
    if (!sceneReady || !pendingSceneFocus.current || skippedSceneFocus.current) return;
    const state = pendingSceneFocus.current;
    pendingSceneFocus.current = null;
    trackEvent("scene_viewed", {
      scene_id: state.sceneId,
      scene_name: SCENE_REGISTRY[state.sceneId as SceneId]?.label ?? state.sceneId,
      camera_target: state.cameraTargetId,
      reality: realityStore.getSnapshot().id,
      reality_fractured: Boolean(realityStore.getFracture()),
    });
  }, [realityStore, sceneReady]);

  useEffect(() => {
    const unsubscribe = cameraSystem.engine.onSceneFocused((state) => {
      setProjectsCameraFocused(state.sceneId === "projects" && state.cameraTargetId === "projects");
      setAboutCameraFocused(state.sceneId === "about" && state.cameraTargetId === "about");
      setPoemsCameraFocused(state.sceneId === "poems" && state.cameraTargetId === "poems");
      setPhoneCameraFocused(state.sceneId === "phone" && state.cameraTargetId === "phone");
      if (skippedSceneFocus.current) {
        skippedSceneFocus.current = false;
        pendingSceneFocus.current = null;
        return;
      }
      if (!sceneReadyRef.current) {
        pendingSceneFocus.current = state;
        return;
      }
      trackEvent("scene_viewed", {
        scene_id: state.sceneId,
        scene_name: SCENE_REGISTRY[state.sceneId as SceneId]?.label ?? state.sceneId,
        camera_target: state.cameraTargetId,
        reality: realityStore.getSnapshot().id,
        reality_fractured: Boolean(realityStore.getFracture()),
      });
    });
    return unsubscribe;
  }, [cameraSystem.engine, realityStore]);

  useEffect(() => {
    const onPoemLoved = (event: Event) => {
      const detail = (event as CustomEvent<PoemInteractionDetail>).detail ?? {};
      trackEvent("poem_loved", { slug: detail.slug, title: detail.title, url: detail.url });
    };
    const onPoemCommented = (event: Event) => {
      const detail = (event as CustomEvent<PoemInteractionDetail>).detail ?? {};
      trackEvent("poem_feedback", {
        slug: detail.slug,
        title: detail.title,
        comment: detail.comment,
        url: detail.url,
      });
    };
    window.addEventListener("poem:loved", onPoemLoved);
    window.addEventListener("poem:comment", onPoemCommented);
    return () => {
      window.removeEventListener("poem:loved", onPoemLoved);
      window.removeEventListener("poem:comment", onPoemCommented);
    };
  }, []);

  useEffect(() => {
    const isCertificateFocus =
      cameraSystem.selectedScene === "certificates" &&
      cameraSystem.selectedFocusCollection === "certificates" &&
      Boolean(cameraSystem.selectedFocusItem);
    if (!isCertificateFocus) {
      lastCertificateVisit.current = null;
      return;
    }
    const slug = cameraSystem.selectedFocusItem!;
    if (lastCertificateVisit.current === slug) return;
    const certificate = getFocusItem("certificates", slug);
    lastCertificateVisit.current = slug;
    trackEvent("certificate_viewed", {
      slug,
      title: certificate?.label ?? slug,
      url: certificate?.metadata?.url,
    });
  }, [
    cameraSystem.selectedScene,
    cameraSystem.selectedFocusCollection,
    cameraSystem.selectedFocusItem,
  ]);

  useEffect(() => {
    if (!poemReaderOpen || !readerPoemSlug) {
      if (!poemReaderOpen) lastPoemRead.current = null;
      return;
    }
    if (lastPoemRead.current === readerPoemSlug) return;
    const poem = poemsContent.poems.find(({ slug }) => slug === readerPoemSlug);
    if (!poem) return;
    lastPoemRead.current = readerPoemSlug;
    trackEvent("poem_read", {
      slug: poem.slug,
      title: poem.title,
      url: window.location.href,
    });
  }, [poemReaderOpen, readerPoemSlug, poemsContent.poems]);

  useEffect(() => {
    setProjectsOverlayReady(
      sceneReady &&
        cameraSystem.selectedScene === "projects" &&
        projectsCameraFocused &&
        cinematicFadeReady,
    );
  }, [cameraSystem.selectedScene, projectsCameraFocused, cinematicFadeReady, sceneReady]);

  useEffect(() => {
    const previous = previousProjectsScene.current;
    previousProjectsScene.current = cameraSystem.selectedScene;
    if (previous !== null && previous !== cameraSystem.selectedScene) {
      setProjectsCameraFocused(false);
      setProjectsOverlayReady(false);
    }
  }, [cameraSystem.selectedScene]);

  useEffect(() => {
    setAboutOverlayReady(
      sceneReady &&
        cameraSystem.selectedScene === "about" &&
        aboutCameraFocused &&
        cinematicFadeReady,
    );
  }, [cameraSystem.selectedScene, aboutCameraFocused, cinematicFadeReady, sceneReady]);

  useEffect(() => {
    const previous = previousAboutScene.current;
    previousAboutScene.current = cameraSystem.selectedScene;
    if (previous !== null && previous !== cameraSystem.selectedScene) {
      setAboutCameraFocused(false);
      setAboutOverlayReady(false);
      setPhotoLightboxOpen(false);
    }
  }, [cameraSystem.selectedScene]);

  useEffect(() => {
    setPoemsOverlayReady(
      sceneReady &&
        cameraSystem.selectedScene === "poems" &&
        poemsCameraFocused &&
        cinematicFadeReady,
    );
  }, [cameraSystem.selectedScene, poemsCameraFocused, cinematicFadeReady, sceneReady]);

  useEffect(() => {
    const previous = previousPoemsScene.current;
    previousPoemsScene.current = cameraSystem.selectedScene;
    if (previous !== null && previous !== cameraSystem.selectedScene) {
      setPoemsCameraFocused(false);
      setPoemsOverlayReady(false);
    }
  }, [cameraSystem.selectedScene]);

  useEffect(() => {
    if (!poemsSceneActive) poemverse.release();
  }, [poemsSceneActive, poemverse]);

  useEffect(() => {
    setPhoneOverlayReady(
      sceneReady &&
        cameraSystem.selectedScene === "phone" &&
        phoneCameraFocused &&
        cinematicFadeReady,
    );
  }, [cameraSystem.selectedScene, phoneCameraFocused, cinematicFadeReady, sceneReady]);

  useEffect(() => {
    const previous = previousPhoneScene.current;
    previousPhoneScene.current = cameraSystem.selectedScene;
    if (previous !== null && previous !== cameraSystem.selectedScene) {
      setPhoneCameraFocused(false);
      setPhoneOverlayReady(false);
    }
  }, [cameraSystem.selectedScene]);

  useEffect(() => {
    setCinematicFadeReady(false);
  }, [cameraSystem.introVersion, cameraSystem.skipVersion]);

  useEffect(() => {
    if (
      !directPoemEntry.current ||
      directPoemOpened.current ||
      route.focusCollectionId !== "poems" ||
      !route.slug ||
      poemsContent.loading
    )
      return;
    if (!poemsContent.poems.some((poem) => poem.slug === route.slug)) return;
    directPoemOpened.current = true;
    setReaderPoemSlug(route.slug);
    setPoemReaderOpen(true);
  }, [poemsContent.loading, poemsContent.poems, route.focusCollectionId, route.slug]);

  useEffect(() => {
    const collection = FOCUS_COLLECTIONS.poems;
    const unregister = poemNavigationItems.map((poem, index) =>
      cameraSystem.engine.registerFocusItem("poems", {
        id: poem.slug,
        subjectId: `poem:${poem.slug}`,
        cameraTargetId: "poems",
        framing: collection.defaultFraming,
        transition: collection.transition,
        neighbors: {
          left: poemNavigationItems[index - 1]?.slug,
          right: poemNavigationItems[index + 1]?.slug,
        },
        spatial: { x: index, y: 0, column: index, row: 0 },
        metadata: {
          label: poem.title,
          route: `/poems/${poem.slug}`,
          date: poem.date,
          imageUrl: poem.imageUrl,
        },
      }),
    );
    return () => unregister.forEach((dispose) => dispose());
  }, [cameraSystem.engine, poemNavigationItems]);

  useEffect(() => {
    if (!shouldSyncRouteShot(route.path, route.directEntry)) return;
    syncRoute({
      sceneId: route.sceneId,
      focusCollectionId: route.focusCollectionId,
      focusItemId: route.focusItemId,
      cameraTarget: route.cameraTarget,
    });
  }, [
    route.path,
    route.sceneId,
    route.focusCollectionId,
    route.focusItemId,
    route.cameraTarget,
    route.directEntry,
    syncRoute,
  ]);

  const navigateScene = useCallback(
    (sceneId: SceneId) => {
      if (resumeFromStart(sceneId)) return;
      goToScene(sceneId);
    },
    [resumeFromStart, goToScene],
  );

  const openPoemBySlug = useCallback(
    (slug: string) => {
      setReaderPoemSlug(slug);
      if (routeScene === "poems") replaceWithinScene(pathForFocus("poems", slug));
      setPoemReaderOpen(true);
    },
    [replaceWithinScene, routeScene],
  );

  const openPoemReader = useCallback(() => {
    const slug = poemsContent.poems[0]?.slug;
    if (slug) openPoemBySlug(slug);
  }, [openPoemBySlug, poemsContent.poems]);

  const enterPoemverse = useCallback(
    (origin: PoemverseScreenPoint) => {
      poemverse.launch(origin);
      trackEvent("poemverse_entered");
    },
    [poemverse],
  );

  const changeReaderPoem = useCallback(
    (slug: string) => {
      setReaderPoemSlug(slug);
      if (routeScene === "poems") replaceWithinScene(pathForFocus("poems", slug));
    },
    [replaceWithinScene, routeScene],
  );

  const closePoemReader = useCallback(
    (slug: string | null, glyphs: PoemGlyphSample | null) => {
      if (slug && glyphs) poemverse.requestInk({ slug, ...glyphs });
      setPoemReaderOpen(false);
      if (
        cameraSystem.selectedScene === "poems" &&
        cameraSystem.selectedFocusCollection === "poems"
      ) {
        cameraSystem.syncRoute(locationForScene("poems"));
        replaceWithinScene(requireScenePath("poems"));
      }
    },
    [cameraSystem, poemverse, replaceWithinScene],
  );

  const openLatestPoemFromPhone = useCallback(() => {
    const slug = phonePoemsContent.poems[0]?.slug;
    if (!slug) return;
    navigateScene("poems");
    setReaderPoemSlug(slug);
    setPoemReaderOpen(true);
    replaceWithinScene(pathForFocus("poems", slug));
  }, [phonePoemsContent.poems, navigateScene, replaceWithinScene]);

  const activeReality = useActiveReality((reality) => reality);
  const selectReality = useCallback(
    (id: Parameters<typeof realityStore.select>[0]) => {
      const from = realityStore.getSnapshot().id;
      realityStore.select(id);
      const to = realityStore.getSnapshot().id;
      if (from !== to)
        trackEvent("reality_interaction", { action: "selected", from, to, source: "phone" });
    },
    [realityStore],
  );

  const openPhotoLightbox = useCallback(() => {
    setPhotoLightboxOpen(true);
    if (routeScene === "about") replaceWithinScene("/about/socials");
  }, [routeScene, replaceWithinScene]);

  const closePhotoLightbox = useCallback(() => {
    setPhotoLightboxOpen(false);
    if (routeScene === "about" && route.slug === "socials")
      replaceWithinScene(requireScenePath("about"));
  }, [routeScene, route.slug, replaceWithinScene]);

  useEffect(() => {
    if (routeScene !== "about") return;
    setPhotoLightboxOpen(route.slug === "socials");
  }, [routeScene, route.slug]);

  useCameraKeyboardNavigation(cameraSystem, navigateScene);
  useCameraTapNavigation(cameraSystem, navigateScene);
  useAutoSceneNavigation(cameraSystem, navigateScene);

  const goToWorkspace = useCallback(() => {
    goToScene("opening", "workspace");
  }, [goToScene]);

  const selectCertificate = useCallback(
    (slug: string) => {
      cameraSystem.enterFocus("certificates", slug);
    },
    [cameraSystem],
  );

  const navigateToNextScene = useCallback(() => {
    cameraSystem.exitFocus();
    cameraSystem.nextScene();
  }, [cameraSystem]);

  useCameraPinchNavigation(cameraSystem, goToWorkspace);

  const settings = SETTINGS;
  const onProfile = useCallback(
    (
      id: string,
      phase: "mount" | "update" | "nested-update",
      actualDuration: number,
      baseDuration: number,
      startTime: number,
      commitTime: number,
    ) =>
      performanceDiagnostics.reactCommit(
        id,
        phase,
        actualDuration,
        baseDuration,
        startTime,
        commitTime,
      ),
    [],
  );
  return (
    <Profiler id="Experience" onRender={onProfile}>
      <CinematicRuntimeProvider runtime={runtime}>
        <PortfolioRuntimeDeclaration cameraSystem={cameraSystem} runtime={runtime} />
        <WorkingSetNavigationAdapter
          engine={cameraSystem.engine}
          profileId={qualityProfile.id}
          overlayResourceIds={workingSetOverlays}
        />
        <RenderSchedulerNavigationAdapter engine={cameraSystem.engine} />
        <div className={`canvas-stage${poemReaderOpen ? " poem-reader-open" : ""}`}>
          <Canvas
            frameloop="demand"
            shadows={renderIsolation.shadows && qualityFeatures.allShadows ? "percentage" : false}
            dpr={currentDpr}
            camera={{ position: [-0.72, 1.9, 4.82], fov: 42, near: 0.1, far: 45 }}
            gl={{
              alpha: false,
              antialias: qualityFeatures.antialias,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: settings.exposure,
              powerPreference: qualityProfile.renderer.powerPreference,
            }}
          >
            <CinematicRuntimeProvider runtime={runtime}>
              <RenderSchedulerBridge />
              <MeasuredRuntimeFrameBridge runtime={runtime} paused={poemReaderOpen} />
              <PerformanceProbe />
              <QualityRuntimeBridge
                cameraState={cameraSystem.cameraState}
                overlayChanging={
                  poemReaderOpen || cameraSystem.selectedFocusCollection === "certificates"
                }
              />
              <RealityRuntimeBridge
                revision={`${sceneReady}:${cameraSystem.selectedScene}:${qualityProfile.id}`}
              />
              <Profiler id="Scene" onRender={onProfile}>
                <Suspense fallback={null}>
                  <Scene
                    s={settings}
                    cameraSystem={cameraSystem}
                    certificateSlug={route.slug}
                    renderIsolation={renderIsolation}
                    qualityProfile={qualityProfile}
                    qualityFeatures={qualityFeatures}
                    onReady={onSceneReady}
                    laptopScreenRef={laptopScreenRef}
                    screenProjectionRef={screenProjectionRef}
                    paperScreenRef={paperScreenRef}
                    paperProjectionRef={paperProjectionRef}
                    polaroidScreenRef={polaroidScreenRef}
                    polaroidProjectionRef={polaroidProjectionRef}
                    poemsScreenRef={poemsScreenRef}
                    poemsProjectionRef={poemsProjectionRef}
                    phoneScreenRef={phoneScreenRef}
                    phoneProjectionRef={phoneProjectionRef}
                    cameraGaze={cameraGaze}
                    roomMotion={roomMotion}
                    poemverse={poemverseMounted ? poemverse : null}
                    featuredPoemSlug={poemsContent.poems[0]?.slug ?? null}
                    onSelectPoem={openPoemBySlug}
                    onPhotoOpen={openPhotoLightbox}
                  />
                </Suspense>
              </Profiler>
            </CinematicRuntimeProvider>
          </Canvas>
          <div
            className={`experience-loading${sceneReady ? " is-ready" : ""}`}
            role="status"
            aria-live="polite"
          >
            <span>Entering workspace</span>
          </div>
          <p className="workspace-badge">Denny K. Schuldt</p>
          {!route.directEntry && (
            <OpeningCredits
              isOpening={cameraSystem.selectedScene === "opening"}
              reducedMotion={cameraSystem.reducedMotion}
              mobile={isMobileViewport}
              smartTv={smartTv}
              replayKey={cameraSystem.introVersion}
              onReturningVisit={onReturningOpeningVisit}
            />
          )}
          <NavigationDebugPanel
            visible={cameraSystem.navigationDebug}
            stateRef={cameraSystem.cameraState}
            boundsVisible={settings.helpers}
          />
          <RuntimeInspector visible={cameraSystem.navigationDebug} />
          <Profiler id="SceneNavigation" onRender={onProfile}>
            <SceneNavigation
              engine={cameraSystem.engine}
              sceneReady={sceneReady}
              selectedScene={cameraSystem.selectedScene}
              selectedFocusCollection={cameraSystem.selectedFocusCollection}
              selectedFocusItem={cameraSystem.selectedFocusItem}
              resumeScene={cameraSystem.resumeScene}
              visitedAutoScenes={cameraSystem.visitedAutoScenes}
              stateRef={cameraSystem.cameraState}
              onNavigate={navigateScene}
              onNext={cameraSystem.nextScene}
              onEnterFocus={cameraSystem.enterFocus}
              onExitFocus={cameraSystem.exitFocus}
              poemReaderOpen={poemReaderOpen}
              photoLightboxOpen={photoLightboxOpen}
              currentLabelOverride={
                isMobileViewport && poemversePhase === "landed" ? "Poemverse" : null
              }
            />
          </Profiler>
          <CertificateGalleryOverlay
            open={cameraSystem.selectedFocusCollection === "certificates"}
            selectedSlug={cameraSystem.selectedFocusItem}
            onSelect={selectCertificate}
            onClose={cameraSystem.exitFocus}
            onNavigateNext={navigateToNextScene}
          />
          <PhotoLightbox open={photoLightboxOpen} onClose={closePhotoLightbox} />
          {projectsResourcesResident && (
            <Suspense fallback={null}>
              <ProjectsOverlay
                visible={cameraSystem.selectedScene === "projects" && projectsOverlayReady}
                projectionRef={screenProjectionRef}
              />
            </Suspense>
          )}
          {aboutResourcesResident && (
            <Suspense fallback={null}>
              <AboutOverlay
                visible={cameraSystem.selectedScene === "about" && aboutOverlayReady}
                projectionRef={paperProjectionRef}
              />
              <PolaroidCaptionOverlay
                visible={cameraSystem.selectedScene === "about" && aboutOverlayReady}
                projectionRef={polaroidProjectionRef}
              />
            </Suspense>
          )}
          {poemsResourcesResident && (
            <Suspense fallback={null}>
              <PoemsOverlay
                visible={
                  cameraSystem.selectedScene === "poems" &&
                  poemsOverlayReady &&
                  poemversePhase === "idle"
                }
                projectionRef={poemsProjectionRef}
                onRead={openPoemReader}
                onConnect={enterPoemverse}
                hasPoems={poemsContent.poems.length > 0}
                starLaunched={poemversePhase !== "idle"}
              />
            </Suspense>
          )}
          {poemverseState.origin && (
            <PoemverseLaunch
              key={poemverseState.launchId}
              store={poemverse}
              origin={poemverseState.origin}
              reducedMotion={cameraSystem.reducedMotion}
              poems={poemsContent.poems}
              onSelectPoem={openPoemBySlug}
            />
          )}
          {phoneResourcesResident && (
            <Suspense fallback={null}>
              <PhoneOverlay
                visible={cameraSystem.selectedScene === "phone" && phoneOverlayReady}
                projectionRef={phoneProjectionRef}
                latestPoem={phonePoemsContent.poems[0] ?? null}
                poemsLoading={phonePoemsContent.loading}
                onOpenPoetry={openLatestPoemFromPhone}
                activeReality={activeReality}
                onSelectReality={selectReality}
              />
            </Suspense>
          )}
          {poemReaderOpen && (
            <Suspense fallback={null}>
              <PoemReader
                open
                poems={poemsContent.poems}
                slug={readerPoemSlug}
                captureGlyphsOnClose={poemversePhase === "landed" && !cameraSystem.reducedMotion}
                onSlugChange={changeReaderPoem}
                onClose={closePoemReader}
              />
            </Suspense>
          )}
          <CinematicFade
            replayKey={cameraSystem.introVersion}
            skipKey={cameraSystem.skipVersion}
            hold={route.directEntry ? 0.18 : 0.35}
            duration={route.directEntry ? 1.65 : 1.8}
            reducedMotion={cameraSystem.reducedMotion}
            onComplete={onCinematicFadeComplete}
          />
          {showMotionPermissionGate && (
            <button
              type="button"
              className="room-motion-permission-gate"
              aria-label="Enable motion exploration"
            />
          )}
          <QualityPreferenceControl />
          {performanceDiagnostics.enabled && <PerformanceOverlay />}
        </div>
      </CinematicRuntimeProvider>
    </Profiler>
  );
}
