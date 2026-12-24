import { Box3, InstancedMesh, Mesh } from "three";

import type { Matrix4, Object3D } from "three";

interface CasterState {
  transform: Matrix4;
  geometryId: number;
  instanceVersion: number;
  frame: number;
}

// Called after Three updates world matrices. Camera motion alone leaves the sun map valid.
export function createShadowCasterTracker(movedBounds = new Box3()) {
  const states = new WeakMap<Mesh, CasterState>();
  const scratch = new Box3();
  let fullRefresh = false;
  let frame = 0;
  let previousCount = -1;
  let count = 0;
  let changed = false;

  function inspect(object: Object3D) {
    if (!object.castShadow || !(object instanceof Mesh)) return;
    count++;
    const instanceVersion = object instanceof InstancedMesh ? object.instanceMatrix.version : 0;
    const state = states.get(object);
    if (!state) {
      states.set(object, {
        transform: object.matrixWorld.clone(),
        geometryId: object.geometry.id,
        instanceVersion,
        frame,
      });
      fullRefresh = true;
      return;
    }
    const replaced =
      state.frame !== frame - 1 ||
      state.geometryId !== object.geometry.id ||
      state.instanceVersion !== instanceVersion;
    if (replaced || !state.transform.equals(object.matrixWorld)) {
      if (!replaced && object instanceof InstancedMesh && object.boundingBox) {
        // Include both footprints to erase the shadow at its old location.
        movedBounds.union(scratch.copy(object.boundingBox).applyMatrix4(state.transform));
        movedBounds.union(scratch.copy(object.boundingBox).applyMatrix4(object.matrixWorld));
      } else {
        fullRefresh = true;
      }
      state.transform.copy(object.matrixWorld);
      state.geometryId = object.geometry.id;
      state.instanceVersion = instanceVersion;
      changed = true;
    }
    state.frame = frame;
  }

  return function haveCastersChanged(scene: Object3D) {
    movedBounds.makeEmpty();
    fullRefresh = false;
    frame++;
    count = 0;
    changed = false;
    scene.traverseVisible(inspect);
    if (count !== previousCount) fullRefresh = true;
    if (fullRefresh) movedBounds.makeEmpty();
    previousCount = count;
    return fullRefresh || changed;
  };
}
