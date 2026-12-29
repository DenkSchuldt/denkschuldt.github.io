import assert from "node:assert/strict";
import test from "node:test";

import { probeRoomMotionPermission } from "../src/scene/camera/roomMotionPermission.ts";

test("returning visitors keep their existing motion permission without another prompt", async () => {
  assert.equal(await probeRoomMotionPermission(async () => "granted", false), "granted");
  assert.equal(await probeRoomMotionPermission(async () => "denied", false), "denied");
});

test("a browser requiring a user gesture remains eligible to request permission", async () => {
  const request = async () => {
    throw new DOMException("User gesture required", "NotAllowedError");
  };
  assert.equal(await probeRoomMotionPermission(request, false), "unknown");
  assert.equal(await probeRoomMotionPermission(async () => "prompt", false), "unknown");
});

test("the permission probe cannot trigger a native dialog using an active gesture", async () => {
  let calls = 0;
  const request = async () => {
    calls++;
    return "granted";
  };
  assert.equal(await probeRoomMotionPermission(request, true), "unknown");
  assert.equal(calls, 0);
});
