import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseMessage,
  getCompanionMessages,
  getCompanionState,
  messages,
} from "../src/scene/camera/companionState.ts";
import {
  clampCompanionPosition,
  parseCompanionPosition,
} from "../src/scene/camera/companionPosition.ts";

test("companion provides varied messages for each scene and action", () => {
  for (const pool of Object.values(messages)) {
    assert.ok(pool.length >= 3);
    assert.equal(new Set(pool).size, pool.length);
    for (const previous of pool) {
      assert.notEqual(
        chooseMessage(pool, previous, () => 0),
        previous,
      );
      assert.notEqual(
        chooseMessage(pool, previous, () => 0.99999),
        previous,
      );
    }
  }
  assert.equal(chooseMessage(["Look around"], "Look around"), "Look around");
});

test("drag, transition, fracture and reality have contextual messages", () => {
  assert.deepEqual(
    getCompanionMessages("about", false, false, false, true, "anime"),
    messages.moving,
  );
  assert.deepEqual(
    getCompanionMessages("about", true, false, false, false, "anime"),
    messages.transition,
  );
  assert.deepEqual(
    getCompanionMessages("wall", false, false, true, false, "anime"),
    messages.fracture,
  );
  assert.deepEqual(
    getCompanionMessages("phone", false, false, false, false, "abyss"),
    messages.abyss,
  );
  assert.deepEqual(getCompanionMessages("opening", false, true, false, false, "cinematic"), [
    "Look around",
  ]);
  assert.deepEqual(
    getCompanionMessages("projects", false, false, false, false, "blueprint"),
    messages.projects,
  );
});

test("companion glyph uses navigation and drag state", () => {
  assert.equal(getCompanionState("opening", true, false, false, false), "thinking");
  assert.equal(getCompanionState("about", false, false, false, true), "responding");
  assert.equal(getCompanionState("phone", false, false, true, false), "error");
  assert.equal(getCompanionState("projects", false, false, false, false), "building");
});

test("companion remains within viewport and rejects invalid storage", () => {
  assert.deepEqual(clampCompanionPosition(-20, 600, 400, 500), { x: 38 / 400, y: 462 / 500 });
  assert.deepEqual(clampCompanionPosition(12, 12, 50, 50), { x: 0.5, y: 0.5 });
  assert.deepEqual(parseCompanionPosition('{"x":0.4,"y":0.7}'), { x: 0.4, y: 0.7 });
  for (const invalid of [null, "null", "bad", '{"x":2,"y":0.5}', '{"x":"0.3","y":0.5}'])
    assert.equal(parseCompanionPosition(invalid), null);
});

test("companions at the bottom speak into the wider side of the viewport", async () => {
  const { getCompanionSpeechSide } = await import("../src/scene/camera/companionPosition.ts");
  assert.equal(getCompanionSpeechSide(null), "left");
  assert.equal(getCompanionSpeechSide({ x: 0.8, y: 0.9 }), "left");
  assert.equal(getCompanionSpeechSide({ x: 0.2, y: 0.9 }), "right");
  assert.equal(getCompanionSpeechSide({ x: 0.5, y: 0.8 }), "left");
  assert.equal(getCompanionSpeechSide({ x: 0.85, y: 0.45 }), null);
});

test("each scene arrival speaks once, while other opportunities are cooldown-limited", async () => {
  const { getSpeechOpportunity, planSpeech, SPEECH_COOLDOWN_MS } =
    await import("../src/scene/camera/companionDialogue.ts");
  const opening = {
    scene: "opening",
    reality: "cinematic",
    fracture: false,
    moveRevision: 0,
    showHint: true,
  };
  const about = { ...opening, scene: "about", showHint: false };
  assert.equal(getSpeechOpportunity(null, opening), "welcome");
  assert.equal(getSpeechOpportunity(opening, opening), null);
  assert.equal(getSpeechOpportunity(opening, about), "scene");
  assert.equal(getSpeechOpportunity(about, { ...about, showHint: true }), null);
  assert.equal(getSpeechOpportunity(about, { ...about, moveRevision: 1 }), "move");
  assert.equal(getSpeechOpportunity(about, { ...about, reality: "anime" }), "reality");
  assert.equal(getSpeechOpportunity(about, { ...about, fracture: true }), "fracture");
  assert.ok(planSpeech("scene", 1000, 0, () => 0) >= 650);
  assert.ok(planSpeech("scene", 1000, 0, () => 0.99999) <= 1100);
  assert.equal(
    planSpeech("move", SPEECH_COOLDOWN_MS - 1, 0, () => 0),
    null,
  );
  assert.equal(
    planSpeech("reality", 1000, 0, () => 0),
    null,
  );
  assert.ok(planSpeech("welcome", 0, null, () => 0.9) > 350);
  assert.equal(
    planSpeech("move", 50000, 0, () => 0.9),
    null,
  );
});

test("speech draws from a shuffle bag before repeating a phrase", async () => {
  const { drawSpeech } = await import("../src/scene/camera/companionDialogue.ts");
  const pool = ["One", "Two", "Three"];
  let history = { used: [] };
  const drawn = [];
  for (let i = 0; i < 4; i++) {
    const result = drawSpeech(pool, history, () => 0);
    drawn.push(result.message);
    history = result.history;
  }
  assert.equal(new Set(drawn.slice(0, 3)).size, 3);
  assert.notEqual(drawn[2], drawn[3]);
});

test("scene dialogue remains contextual and varies after a refresh", async () => {
  const { drawSpeech, getSpeechPool, parseSpeechHistories } =
    await import("../src/scene/camera/companionDialogue.ts");
  const phone = {
    scene: "phone",
    reality: "anime",
    fracture: false,
    moveRevision: 0,
    showHint: false,
  };
  const pool = getSpeechPool("scene", phone);
  assert.deepEqual(pool, messages.phone);
  const first = drawSpeech(pool, { used: [] }, () => 0);
  const restored = parseSpeechHistories(JSON.stringify([[pool.join("|"), first.history]]));
  const next = drawSpeech(pool, restored.get(pool.join("|")), () => 0);
  assert.notEqual(next.message, first.message);
  assert.ok(getSpeechPool("welcome", { ...phone, scene: "opening" }).length > 1);
  for (const invalid of [null, "bad", "null", '[["key",{"used":[42]}]]'])
    assert.equal(parseSpeechHistories(invalid).size, 0);
});
