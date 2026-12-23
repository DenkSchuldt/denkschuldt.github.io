import { RENDERING_QUALITY_PROFILES } from "./profiles.ts";
import { QUALITY_PROFILE_ORDER } from "./adaptiveController.ts";
import type {
  DiagnosticQualityOverrides,
  PreliminaryCapabilities,
  QualityPreference,
  QualityProfileId,
  QualitySelection,
  RenderingQualityProfile,
} from "./types.ts";

export const isQualityProfileId = (value: unknown): value is QualityProfileId =>
  typeof value === "string" && value in RENDERING_QUALITY_PROFILES;
export const parseQualityPreference = (value: unknown): QualityPreference =>
  value === "auto" || (isQualityProfileId(value) && value !== "fallback") ? value : "auto";

export function parseDiagnosticQualityOverrides(search: string): DiagnosticQualityOverrides {
  const params = new URLSearchParams(search),
    rawProfile = params.get("perfProfile"),
    rawDpr = params.get("perfDpr");
  const profile = isQualityProfileId(rawProfile) ? rawProfile : null,
    dpr = rawDpr && Number.isFinite(Number(rawDpr)) ? Number(rawDpr) : null;
  const disabled = new Set((params.get("perfDisable") ?? "").split(",").filter(Boolean)),
    warnings: string[] = [];
  if (rawProfile && !profile) warnings.push(`Invalid perfProfile '${rawProfile}' ignored.`);
  if (rawDpr && dpr === null) warnings.push(`Invalid perfDpr '${rawDpr}' ignored.`);
  if (
    profile &&
    dpr !== null &&
    !RENDERING_QUALITY_PROFILES[profile].renderer.dprLevels.includes(dpr)
  )
    warnings.push(`perfDpr ${dpr} is outside profile ${profile}; it will be clamped.`);
  return { profile, dpr, disabled, warnings };
}

export function selectInitialQuality(input: {
  diagnostics: DiagnosticQualityOverrides;
  preference: QualityPreference;
  capabilities: PreliminaryCapabilities;
}): QualitySelection {
  const { diagnostics, preference } = input;
  if (diagnostics.profile)
    return {
      profileId: diagnostics.profile,
      reason: "diagnostic-override",
      signals: [`perfProfile=${diagnostics.profile}`],
      userForced: true,
      adaptiveAllowed: false,
    };
  if (preference !== "auto")
    return {
      profileId: preference,
      reason: "user-preference",
      signals: [`manual=${preference}`],
      userForced: true,
      adaptiveAllowed: false,
    };
  return {
    profileId: "mobile",
    reason: "mobile-default",
    signals: ["preference=auto"],
    userForced: false,
    adaptiveAllowed: true,
  };
}

export function resolveDrawingBufferDpr(
  profile: RenderingQualityProfile,
  capabilities: PreliminaryCapabilities,
  requested: number,
) {
  if (capabilities.smartTv) {
    return Math.min(
      1,
      capabilities.devicePixelRatio,
      1280 / Math.max(1, capabilities.viewportWidth),
      720 / Math.max(1, capabilities.viewportHeight),
    );
  }
  return Math.max(profile.renderer.dprMin, Math.min(profile.renderer.dprMax, requested));
}

export function resolveFeatureFlags(
  profileId: QualityProfileId,
  diagnostics: DiagnosticQualityOverrides,
) {
  const profile = RENDERING_QUALITY_PROFILES[profileId],
    off = diagnostics.disabled;
  return {
    postProcessing: profile.postprocessing.enabled && !off.has("post"),
    ambientOcclusion: profile.postprocessing.ao.enabled && !off.has("ao"),
    depthOfField: profile.postprocessing.dof.enabled && !off.has("dof"),
    bloom: profile.postprocessing.bloom.enabled && !off.has("bloom"),
    grading: profile.postprocessing.grading.enabled && !off.has("grading"),
    vignette: profile.postprocessing.vignette.enabled && !off.has("vignette"),
    allShadows: profile.shadows.enabled && !off.has("shadows"),
    contactShadows: profile.shadows.contactEnabled && !off.has("contactShadows"),
    directionalShadow: profile.shadows.directionalEnabled && !off.has("directionalShadow"),
    deskShadow: profile.shadows.deskSpotEnabled && !off.has("deskShadow"),
    antialias: profile.renderer.antialias && !off.has("aa"),
    screenProjection: !off.has("projection"),
    coffeeSteam: !off.has("steam"),
    nonCameraTasks: !off.has("tasks"),
  };
}
export type ResolvedQualityFeatures = ReturnType<typeof resolveFeatureFlags>;

export function preserveAdaptiveSelection(previous: QualitySelection, next: QualitySelection) {
  if (next.reason === "mobile-default") return next;
  if (next.userForced || previous.reason !== "adaptive-performance") return next;
  // Resizing must not undo a downgrade already justified by sustained rendering load.
  return QUALITY_PROFILE_ORDER.indexOf(previous.profileId) >=
    QUALITY_PROFILE_ORDER.indexOf(next.profileId)
    ? previous
    : { ...next, reason: "adaptive-performance" as const };
}

// Keep the same pixel ceiling across adaptive profile changes.
export function maximumAutoDpr(capabilities: PreliminaryCapabilities) {
  const { viewportWidth, viewportHeight, devicePixelRatio, deviceMemoryGb } = capabilities;
  const constrained =
    capabilities.coarsePointer ||
    capabilities.iosHint ||
    capabilities.touchPoints > 1 ||
    (deviceMemoryGb !== null && deviceMemoryGb <= 4);
  const budget = constrained ? 2_073_600 : 3_686_400;
  const area = Math.max(1, viewportWidth * viewportHeight);
  return Math.min(Math.max(1, devicePixelRatio), Math.sqrt(budget / area));
}

export function resolveQualityDpr(
  selection: QualitySelection,
  capabilities: PreliminaryCapabilities,
  override: number | null,
  previous?: number,
) {
  const profile = RENDERING_QUALITY_PROFILES[selection.profileId];
  const requested = override ?? capabilities.devicePixelRatio;
  const preferred = resolveDrawingBufferDpr(profile, capabilities, requested);
  if (capabilities.smartTv || selection.userForced || override !== null) return preferred;
  return Math.min(
    preferred,
    maximumAutoDpr(capabilities),
    Math.max(profile.renderer.dprMin, previous ?? preferred),
  );
}
