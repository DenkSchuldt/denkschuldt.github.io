import assert from "node:assert/strict";
import test from "node:test";

import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
} from "three";

import { createShadowCasterTracker } from "../src/scene/lighting/shadowCasters.ts";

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
