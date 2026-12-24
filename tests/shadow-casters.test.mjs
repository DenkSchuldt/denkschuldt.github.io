import assert from "node:assert/strict";
import test from "node:test";

import {
  Box3,
  DirectionalLight,
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderTarget,
} from "three";

import { createShadowCasterTracker } from "../src/scene/lighting/shadowCasters.ts";
import { createShadowRegion } from "../src/scene/lighting/shadowRegion.ts";

test("sun shadows follow casters and visibility while camera movement reuses the map", () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const group = new Group();
  const box = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  box.castShadow = true;
  group.add(box);
  scene.add(group, camera);
  const changed = createShadowCasterTracker();
  function inspect() {
    scene.updateMatrixWorld();
    return changed(scene);
  }
  assert.equal(inspect(), true);
  camera.position.x = 4;
  assert.equal(inspect(), false);
  group.position.y = 1;
  assert.equal(inspect(), true);
  group.visible = false;
  assert.equal(inspect(), true);
  assert.equal(inspect(), false);
  group.visible = true;
  assert.equal(inspect(), true);
  const instances = new InstancedMesh(box.geometry, box.material, 2);
  instances.castShadow = true;
  group.add(instances);
  assert.equal(inspect(), true);
  assert.equal(inspect(), false);
  instances.setMatrixAt(0, new Matrix4().makeTranslation(1, 0, 0));
  instances.instanceMatrix.needsUpdate = true;
  assert.equal(inspect(), true);
  group.remove(instances);
  assert.equal(inspect(), true);
});

test("moving instances redraw both footprints and structural changes force a full refresh", () => {
  const scene = new Scene();
  const bounds = new Box3();
  const track = createShadowCasterTracker(bounds);
  const leaves = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 1);
  leaves.computeBoundingBox();
  leaves.castShadow = true;
  scene.add(leaves);
  assert.equal(track(scene), true);
  assert.ok(bounds.isEmpty());
  leaves.position.x = 2;
  scene.updateMatrixWorld();
  assert.equal(track(scene), true);
  assert.equal(bounds.min.x, -0.5);
  assert.equal(bounds.max.x, 2.5);
  assert.equal(track(scene), false);
  leaves.instanceMatrix.needsUpdate = true;
  assert.equal(track(scene), true);
  assert.ok(bounds.isEmpty());
  leaves.dispose();
  leaves.geometry.dispose();
  leaves.material.dispose();
});

test("shadow scissor and caster culling cover the same region and reset for full refresh", () => {
  const light = new DirectionalLight();
  const shadow = light.shadow;
  const camera = shadow.camera;
  camera.position.set(0, 0, 5);
  camera.updateMatrixWorld();
  shadow.map = new WebGLRenderTarget(100, 100);
  const update = createShadowRegion();
  const bounds = new Box3(new Vector3(1, 1, 0), new Vector3(2, 2, 1));
  const region = update(shadow, bounds);
  assert.equal(shadow.map.scissorTest, true);
  assert.ok(region.containsPoint(bounds.min));
  assert.ok(region.containsPoint(bounds.max));
  assert.ok(!region.containsPoint(new Vector3(0, 0, 0)));
  assert.ok(shadow.map.scissor.x > 50 && shadow.map.scissor.z < 20);
  assert.equal(update(shadow, bounds.makeEmpty()), null);
  assert.equal(shadow.map.scissorTest, false);
  shadow.dispose();
});
