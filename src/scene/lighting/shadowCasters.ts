import { InstancedMesh, Mesh } from "three";

import type { Matrix4, Object3D } from "three";

interface CasterState {
  transform: Matrix4;
  geometryId: number;
  instanceVersion: number;
  frame: number;
}

// Called after Three updates world matrices. Camera motion alone leaves the sun map valid.
export function createShadowCasterTracker() {
  const states = new WeakMap<Mesh, CasterState>();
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
      changed = true;
      return;
    }
    if (
      state.frame !== frame - 1 ||
      state.geometryId !== object.geometry.id ||
      state.instanceVersion !== instanceVersion ||
      !state.transform.equals(object.matrixWorld)
    ) {
      state.transform.copy(object.matrixWorld);
      state.geometryId = object.geometry.id;
      state.instanceVersion = instanceVersion;
      changed = true;
    }
    state.frame = frame;
  }

  return function haveCastersChanged(scene: Object3D) {
    frame++;
    count = 0;
    changed = false;
    scene.traverseVisible(inspect);
    const dirty = changed || count !== previousCount;
    previousCount = count;
    return dirty;
  };
}
