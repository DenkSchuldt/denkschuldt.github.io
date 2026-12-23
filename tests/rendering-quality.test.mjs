import { ActiveFrameSamples } from "../src/scene/rendering/quality/frameSamples.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { isSmartTvAgent } from "../src/scene/rendering/quality/capabilityDetection.ts";
import {
  createAdaptiveState,
  evaluateAdaptiveDpr,
} from "../src/scene/rendering/quality/adaptiveController.ts";
import {
  RENDERING_QUALITY_PROFILES,
  validateRenderingQualityProfiles,
} from "../src/scene/rendering/quality/profiles.ts";
import {
  parseDiagnosticQualityOverrides,
  maximumAutoDpr,
  resolveQualityDpr,
  parseQualityPreference,
  resolveDrawingBufferDpr,
  resolveFeatureFlags,
  selectInitialQuality,
  preserveAdaptiveSelection,
} from "../src/scene/rendering/quality/qualitySelection.ts";

const capabilities = {
  viewportWidth: 1280,
  viewportHeight: 720,
  devicePixelRatio: 2,
  estimatedPixelCount: 2359296,
  coarsePointer: false,
  touchPoints: 0,
  reducedMotion: false,
  hardwareConcurrency: 8,
  deviceMemoryGb: 8,
  iosHint: false,
};
const diagnostics = parseDiagnosticQualityOverrides("");
const health = (patch = {}) => ({
  medianFrameMs: 17,
  p95FrameMs: 20,
  overBudgetRatio: 0.1,
  longestFrameMs: 24,
  sampleDurationMs: 5000,
  sampleCount: 300,
  targetFrameMs: 16.67,
  transitioning: false,
  visible: true,
  overlayChanging: false,
  warmingUp: false,
  ...patch,
});

test("quality profiles are valid and fallback is safe", () => {
  assert.equal(validateRenderingQualityProfiles(), true);
  for (const profile of Object.values(RENDERING_QUALITY_PROFILES))
    assert.ok(profile.renderer.dprMin <= profile.renderer.dprMax);
  assert.equal(RENDERING_QUALITY_PROFILES.fallback.renderer.dprMax, 1);
  assert.equal(RENDERING_QUALITY_PROFILES.fallback.shadows.enabled, false);
  assert.equal(RENDERING_QUALITY_PROFILES.fallback.postprocessing.enabled, false);
});

test("diagnostic and user preferences follow precedence", () => {
  const user = selectInitialQuality({ diagnostics, preference: "high", capabilities });
  assert.equal(user.profileId, "high");
  assert.equal(user.reason, "user-preference");
  assert.equal(user.adaptiveAllowed, false);
  const forced = selectInitialQuality({
    diagnostics: parseDiagnosticQualityOverrides("?perfProfile=mobile"),
    preference: "ultra",
    capabilities,
  });
  assert.equal(forced.profileId, "mobile");
  assert.equal(forced.reason, "diagnostic-override");
  assert.equal(parseQualityPreference("obsolete"), "auto");
});

test("reduced motion stays independent from graphical capability", () => {
  const selection = selectInitialQuality({
    diagnostics,
    preference: "auto",
    capabilities: { ...capabilities, reducedMotion: true },
  });
  assert.equal(selection.profileId, "mobile");
  assert.equal(selection.reason, "mobile-default");
});

test("auto starts on mobile across desktop, high resolution and touch displays", () => {
  for (const overrides of [
    {},
    { estimatedPixelCount: 5_000_000 },
    { coarsePointer: true },
    { hardwareConcurrency: 32, deviceMemoryGb: 32 },
  ]) {
    const selection = selectInitialQuality({
      diagnostics,
      preference: "auto",
      capabilities: { ...capabilities, ...overrides },
    });
    assert.equal(selection.profileId, "mobile");
    assert.equal(selection.adaptiveAllowed, true);
    assert.equal(selection.userForced, false);
    assert.equal(resolveFeatureFlags(selection.profileId, diagnostics).depthOfField, false);
    assert.equal(
      preserveAdaptiveSelection(
        { ...selection, profileId: "fallback", reason: "adaptive-performance" },
        selection,
      ).profileId,
      "mobile",
    );
  }
});

test("TVs use Mobile with the 720p drawing buffer limit", () => {
  for (const agent of [
    "Mozilla/5.0 (SMART-TV; Linux; Tizen 10.0) SamsungBrowser/9.0 TV Safari/537.36",
    "Mozilla/5.0 (Web0S; Linux/SmartTV) Chrome/132.0.0.0 Safari/537.36 WebAppManager",
    "Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7292) Silk/127.3.1",
  ])
    assert.equal(isSmartTvAgent(agent), true);
  assert.equal(isSmartTvAgent("Mozilla/5.0 (Android 14; SM-S928B) SamsungBrowser/27.0"), false);
  assert.equal(isSmartTvAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1"), false);

  const tv = {
    ...capabilities,
    viewportWidth: 3840,
    viewportHeight: 2160,
    smartTv: true,
  };
  const selection = selectInitialQuality({
    diagnostics,
    preference: "auto",
    capabilities: tv,
  });
  assert.equal(selection.profileId, "mobile");
  assert.equal(selection.reason, "mobile-default");
  assert.equal(selection.adaptiveAllowed, true);
  const profile = RENDERING_QUALITY_PROFILES[selection.profileId];
  const dpr = resolveDrawingBufferDpr(profile, tv, 2);
  assert.equal(tv.viewportWidth * dpr, 1280);
  assert.equal(tv.viewportHeight * dpr, 720);
  assert.equal(
    resolveDrawingBufferDpr(profile, { ...tv, viewportWidth: 1280, viewportHeight: 720 }, 2),
    1,
  );
  assert.equal(resolveDrawingBufferDpr(RENDERING_QUALITY_PROFILES.mobile, capabilities, 2), 1.25);
  assert.equal(resolveFeatureFlags(selection.profileId, diagnostics).screenProjection, true);
});

test("query switches override profile features", () => {
  const parsed = parseDiagnosticQualityOverrides(
    "?perfProfile=ultra&perfDisable=ao,bloom,deskShadow",
  );
  const flags = resolveFeatureFlags("ultra", parsed);
  assert.equal(flags.ambientOcclusion, false);
  assert.equal(flags.bloom, false);
  assert.equal(flags.deskShadow, false);
  assert.equal(flags.depthOfField, true);
});

test("adaptive downgrade requires sustained poor frames and ignores spikes", () => {
  const profile = RENDERING_QUALITY_PROFILES.ultra,
    state = createAdaptiveState(1.6, 0);
  const spike = evaluateAdaptiveDpr(
    { ...state, warmupUntil: 0 },
    {
      now: 4000,
      health: health({ p95FrameMs: 60, overBudgetRatio: 0.01, sampleDurationMs: 1000 }),
      profile,
      autoMode: true,
    },
  );
  assert.equal(spike.nextDpr, null);
  const poor = evaluateAdaptiveDpr(
    { ...state, warmupUntil: 0 },
    {
      now: 4000,
      health: health({ p95FrameMs: 24, overBudgetRatio: 0.5, sampleDurationMs: 4000 }),
      profile,
      autoMode: true,
    },
  );
  assert.equal(poor.nextDpr, 1.4);
});

test("upgrade needs longer stability and cooldown prevents oscillation", () => {
  const profile = RENDERING_QUALITY_PROFILES.ultra,
    state = { ...createAdaptiveState(1.25, 0), warmupUntil: 0 };
  const early = evaluateAdaptiveDpr(state, {
    now: 5000,
    health: health({ p95FrameMs: 10, overBudgetRatio: 0, sampleDurationMs: 5000 }),
    profile,
    autoMode: true,
  });
  assert.equal(early.nextDpr, null);
  const upgraded = evaluateAdaptiveDpr(state, {
    now: 13000,
    health: health({ p95FrameMs: 10, overBudgetRatio: 0, sampleDurationMs: 13000 }),
    profile,
    autoMode: true,
  });
  assert.equal(upgraded.nextDpr, 1.4);
  const cooldown = evaluateAdaptiveDpr(upgraded.state, {
    now: 14000,
    health: health({ p95FrameMs: 30, overBudgetRatio: 0.8, sampleDurationMs: 5000 }),
    profile,
    autoMode: true,
  });
  assert.equal(cooldown.nextDpr, null);
});

test("hidden tabs, transitions and explicit profiles suspend adaptation", () => {
  const profile = RENDERING_QUALITY_PROFILES.ultra,
    state = { ...createAdaptiveState(1.6, 0), warmupUntil: 0 },
    poor = health({ p95FrameMs: 30, overBudgetRatio: 0.8, sampleDurationMs: 5000 });
  assert.equal(
    evaluateAdaptiveDpr(state, {
      now: 6000,
      health: { ...poor, visible: false },
      profile,
      autoMode: true,
    }).nextDpr,
    null,
  );
  assert.equal(
    evaluateAdaptiveDpr(state, {
      now: 6000,
      health: { ...poor, transitioning: true },
      profile,
      autoMode: true,
    }).nextDpr,
    null,
  );
  assert.equal(
    evaluateAdaptiveDpr(state, { now: 6000, health: poor, profile, autoMode: false }).nextDpr,
    null,
  );
});

test("intentional periodic frames do not downgrade quality", () => {
  for (const fps of [15, 30]) {
    const samples = new ActiveFrameSamples();
    for (let now = 0; now < 10000; now += 1000 / fps) {
      samples.record({
        now,
        deltaMs: 1000 / fps,
        continuous: false,
        visible: true,
        warmingUp: false,
      });
    }
    const summary = samples.summarize(16.67);
    assert.equal(summary.sampleCount, 0);
    const result = evaluateAdaptiveDpr(createAdaptiveState(1.6, 0), {
      now: 10000,
      health: health(summary),
      profile: RENDERING_QUALITY_PROFILES.ultra,
      autoMode: true,
    });
    assert.equal(result.nextDpr, null);
    assert.equal(result.nextProfileId, null);
  }
});

test("active sampling excludes idle gaps, warmup and hidden intervals", () => {
  const samples = new ActiveFrameSamples();
  const record = (now, deltaMs, continuous = true, visible = true, warmingUp = false) =>
    samples.record({ now, deltaMs, continuous, visible, warmingUp });
  record(1000, 1000);
  record(1017, 17);
  record(1084, 67, false);
  record(10000, 8916);
  record(10017, 17);
  assert.equal(samples.summarize(16.67).sampleDurationMs, 34);
  assert.equal(samples.summarize(16.67).longestFrameMs, 17);
  record(11000, 983, true, false);
  assert.equal(samples.summarize(16.67).sampleCount, 0);
  record(12000, 1000, true, true, true);
  record(13000, 1000);
  record(13017, 17);
  assert.equal(samples.summarize(16.67).sampleCount, 1);
  record(50000, 36983, false);
  assert.equal(samples.summarize(16.67).sampleCount, 0);
});

test("stable 60 and 120 Hz rendering can recover DPR without exceeding native density", () => {
  for (const fps of [60, 120]) {
    const samples = new ActiveFrameSamples();
    for (let now = 0; now < 20000; now += 1000 / fps) {
      samples.record({
        now,
        deltaMs: 1000 / fps,
        continuous: true,
        visible: true,
        warmingUp: false,
      });
    }
    const input = {
      now: 20000,
      health: health(samples.summarize(16.67)),
      profile: RENDERING_QUALITY_PROFILES.ultra,
      autoMode: true,
    };
    assert.equal(evaluateAdaptiveDpr(createAdaptiveState(1, 0), input).nextDpr, 1.25);
    assert.equal(
      evaluateAdaptiveDpr(createAdaptiveState(1, 0), { ...input, maximumDpr: 1 }).nextDpr,
      null,
    );
  }
});

test("sustained load at minimum DPR steps down effects after the transition", () => {
  const samples = new ActiveFrameSamples();
  for (let now = 0; now <= 5000; now += 40) {
    samples.record({ now, deltaMs: 40, continuous: true, visible: true, warmingUp: false });
  }
  for (const [from, to] of [
    ["ultra", "high"],
    ["high", "balanced"],
    ["balanced", "mobile"],
    ["mobile", null],
  ]) {
    const state = createAdaptiveState(1, 0);
    const profile = RENDERING_QUALITY_PROFILES[from];
    const input = {
      now: 6000,
      health: health(samples.summarize(profile.runtime.targetFrameMs)),
      profile,
      autoMode: true,
    };
    assert.equal(
      evaluateAdaptiveDpr(state, { ...input, health: { ...input.health, transitioning: true } })
        .nextProfileId,
      null,
    );
    assert.equal(evaluateAdaptiveDpr(state, { ...input, autoMode: false }).nextProfileId, null);
    const result = evaluateAdaptiveDpr(state, input);
    assert.equal(result.nextProfileId, to);
    if (from === "mobile") {
      assert.equal(result.nextDpr, null);
      assert.equal(result.state.history.length, 0);
      continue;
    }
    assert.equal(result.state.history.at(-1).kind, "profile");
    assert.equal(evaluateAdaptiveDpr(result.state, { ...input, now: 7000 }).nextProfileId, null);
  }
});

test("resize preserves adaptive degradation but honors explicit user profiles", () => {
  const initial = selectInitialQuality({ diagnostics, preference: "auto", capabilities });
  const degraded = { ...initial, profileId: "mobile", reason: "adaptive-performance" };
  assert.equal(preserveAdaptiveSelection(degraded, initial).profileId, "mobile");
  const mobile = selectInitialQuality({
    diagnostics,
    preference: "auto",
    capabilities: { ...capabilities, coarsePointer: true },
  });
  const resized = preserveAdaptiveSelection({ ...degraded, profileId: "high" }, mobile);
  assert.equal(preserveAdaptiveSelection(resized, initial).profileId, "mobile");
  assert.equal(preserveAdaptiveSelection(degraded, mobile).reason, "mobile-default");
  const forced = selectInitialQuality({ diagnostics, preference: "high", capabilities });
  assert.equal(preserveAdaptiveSelection(degraded, forced).profileId, "high");
});

test("low memory takes precedence over 4K and the automatic pixel cap survives downgrades", () => {
  const display = {
    ...capabilities,
    viewportWidth: 3840,
    viewportHeight: 2160,
    devicePixelRatio: 1,
    estimatedPixelCount: 8294400,
    deviceMemoryGb: 4,
  };
  const selection = selectInitialQuality({
    diagnostics,
    preference: "auto",
    capabilities: display,
  });
  assert.equal(selection.profileId, "mobile");
  const dpr = resolveQualityDpr(selection, display, null);
  assert.equal(dpr, 0.5);
  assert.equal(resolveQualityDpr(selection, display, null, 1), dpr);
  const result = evaluateAdaptiveDpr(createAdaptiveState(dpr, 0), {
    profile: RENDERING_QUALITY_PROFILES.mobile,
    autoMode: true,
    now: 6000,
    health: health({ p95FrameMs: 50 }),
    maximumDpr: maximumAutoDpr(display),
  });
  assert.equal(result.nextProfileId, null);
  assert.equal(result.state.currentDpr, dpr);
  assert.equal(resolveQualityDpr({ ...selection, userForced: true }, display, null), 1);
});

test("automatic desktop quality limits high resolution and uncertain hardware", () => {
  const display = { ...capabilities, deviceMemoryGb: null };
  const selection = selectInitialQuality({
    diagnostics,
    preference: "auto",
    capabilities: display,
  });
  assert.equal(selection.profileId, "mobile");
  assert.equal(maximumAutoDpr({ ...display, viewportWidth: 3840, viewportHeight: 2160 }), 2 / 3);
  assert.equal(resolveQualityDpr(selection, display, 1.25), 1.25);
});
