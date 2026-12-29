import assert from "node:assert/strict";
import test from "node:test";

import * as THREE from "three";

import {
  canOfferRoomMotion,
  RoomMotionLook,
  ROOM_MOTION_PITCH_LIMIT,
  ROOM_MOTION_YAW_LIMIT,
} from "../src/scene/camera/roomMotionLook.ts";

function settle(look, aspect = 0.46, fov = 68) {
  const camera = new THREE.PerspectiveCamera(fov, aspect);
  const start = new THREE.Vector3(2, 3, 4);
  camera.position.copy(start);
  let settling = true;
  for (let i = 0; i < 120 && settling; i++) {
    camera.quaternion.identity();
    settling = look.apply(camera, 1 / 60);
  }
  assert.equal(settling, false);
  assert.deepEqual(camera.position.toArray(), start.toArray());
  return new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
}

test("motion is offered only on secure touch devices with orientation support", () => {
  assert.equal(canOfferRoomMotion(true, 1, true, true, false, false), true);
  for (const args of [
    [false, 1, true, true, false, false],
    [true, 0, true, true, false, false],
    [true, 1, false, true, false, false],
    [true, 1, true, false, false, false],
    [true, 1, true, true, true, false],
    [true, 1, true, true, false, true],
  ])
    assert.equal(canOfferRoomMotion(...args), false);
});

test("first valid sensor sample calibrates the phone without moving the camera", () => {
  const look = new RoomMotionLook();
  assert.equal(look.sample({ alpha: null, beta: 80, gamma: 0 }, 0, 0), null);
  assert.equal(look.sample({ alpha: 180, beta: 80, gamma: 20 }, 0, 1), true);
  const result = settle(look);
  assert.ok(Math.abs(result.x) < 0.0001);
  assert.ok(Math.abs(result.y) < 0.0001);
  assert.equal(look.hasOffset, false);
});

test("horizontal exploration is clamped on both sides and vertical movement is limited", () => {
  for (const alpha of [280, 80]) {
    const look = new RoomMotionLook();
    look.sample({ alpha: 180, beta: 90, gamma: 0 }, 0, 0);
    look.sample({ alpha, beta: 90, gamma: 0 }, 0, 50);
    const result = settle(look);
    assert.equal(Math.sign(result.y), Math.sign(alpha - 180));
    assert.ok(Math.abs(result.y) <= ROOM_MOTION_YAW_LIMIT + 0.001);
    assert.ok(Math.abs(result.y) > THREE.MathUtils.degToRad(35));
    assert.ok(Math.abs(result.z) < 0.001);
  }
  const look = new RoomMotionLook();
  look.sample({ alpha: 180, beta: 90, gamma: 0 }, 0, 0);
  look.sample({ alpha: 180, beta: 140, gamma: 0 }, 0, 150);
  const result = settle(look);
  assert.ok(Math.abs(Math.abs(result.x) - ROOM_MOTION_PITCH_LIMIT) < 0.001);
});

test("screen rotation recalibrates, compass wrap is continuous, and recenter settles", () => {
  const look = new RoomMotionLook();
  look.sample({ alpha: 359, beta: 90, gamma: 0 }, 0, 0);
  look.sample({ alpha: 1, beta: 90, gamma: 0 }, 0, 50);
  assert.ok(Math.abs(settle(look).y) < THREE.MathUtils.degToRad(3));
  look.sample({ alpha: 1, beta: 90, gamma: 0 }, 90, 100);
  assert.ok(Math.abs(settle(look).y) < 0.002);
  look.sample({ alpha: 1, beta: 90, gamma: 20 }, 90, 150);
  look.recenter();
  assert.ok(Math.abs(settle(look).y) < 0.002);
});

test("jitter and high-frequency input do not request continuous motion renders", () => {
  const look = new RoomMotionLook();
  look.sample({ alpha: 0, beta: 90, gamma: 0 }, 0, 0);
  assert.equal(look.sample({ alpha: 20, beta: 90, gamma: 0 }, 0, 10), false);
  assert.equal(look.sample({ alpha: 0.2, beta: 90, gamma: 0 }, 0, 50), false);
  look.sample({ alpha: 60, beta: 90, gamma: 0 }, 0, 100);
  settle(look);
  assert.equal(look.apply(new THREE.PerspectiveCamera(68, 0.46), 1 / 60), false);
  look.recenter();
  settle(look);
  assert.equal(look.hasOffset, false);
});

test("turning the phone past the forward arc never flips the camera to the other side", () => {
  const look = new RoomMotionLook();
  look.sample({ alpha: 0, beta: 90, gamma: 0 }, 0, 0);
  look.sample({ alpha: 160, beta: 90, gamma: 0 }, 0, 50);
  const before = settle(look).y;
  look.sample({ alpha: 200, beta: 90, gamma: 0 }, 0, 100);
  const after = settle(look).y;
  assert.ok(Math.abs(before - after) < 0.002);
});

test("wide landscape cameras have a tighter bound to avoid the back of the room", () => {
  const look = new RoomMotionLook();
  look.sample({ alpha: 0, beta: 90, gamma: 0 }, 0, 0);
  look.sample({ alpha: 90, beta: 90, gamma: 0 }, 0, 50);
  assert.ok(Math.abs(settle(look, 1.8, 68).y) < ROOM_MOTION_YAW_LIMIT);
});

test("gyroscope rate fallback can explore without a compass and remains bounded", () => {
  const look = new RoomMotionLook();
  const reading = { alpha: null, beta: 0, gamma: 180 };
  look.sampleRotationRate(reading, 0, 0);
  for (let i = 1; i <= 20; i++) look.sampleRotationRate(reading, 0, i * 40);
  const right = settle(look).y;
  assert.ok(right > THREE.MathUtils.degToRad(30));
  assert.ok(right <= ROOM_MOTION_YAW_LIMIT + 0.001);

  for (let i = 21; i <= 40; i++) {
    look.sampleRotationRate({ ...reading, gamma: -180 }, 0, i * 40);
  }
  const left = settle(look).y;
  assert.ok(left < -THREE.MathUtils.degToRad(30));
  assert.ok(left >= -ROOM_MOTION_YAW_LIMIT - 0.001);

  look.recenter();
  assert.ok(Math.abs(settle(look).y) < 0.002);
});

test("rotation-rate fallback ignores stationary sensor jitter", () => {
  const look = new RoomMotionLook();
  const reading = { alpha: null, beta: 0.1, gamma: -0.1 };
  look.sampleRotationRate(reading, 0, 0);
  assert.equal(look.sampleRotationRate(reading, 0, 40), false);
  assert.ok(Math.abs(settle(look).y) < 0.002);
});

test("small phone rotations produce a gentler pan with a gradual response", () => {
  const look = new RoomMotionLook();
  look.sample({ alpha: 180, beta: 90, gamma: 0 }, 0, 0);
  look.sample({ alpha: 200, beta: 90, gamma: 0 }, 0, 50);
  const camera = new THREE.PerspectiveCamera(68, 0.46);
  assert.equal(look.apply(camera, 1 / 60), true);
  const firstFrame = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
  assert.ok(firstFrame.y > 0 && firstFrame.y < THREE.MathUtils.degToRad(2));
  const final = settle(look);
  assert.ok(Math.abs(final.y - THREE.MathUtils.degToRad(14.8)) < 0.002);
});
