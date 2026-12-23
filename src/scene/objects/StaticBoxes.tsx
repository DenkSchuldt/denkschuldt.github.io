import { useLayoutEffect, useRef } from "react";

import { Matrix4 } from "three";

import type { InstancedMesh } from "three";

interface StaticBoxesProps {
  positions: readonly (readonly [number, number, number?])[];
  size: [number, number, number];
  color: string;
  roughness: number;
  castShadow?: boolean;
}

export function StaticBoxes({ positions, size, color, roughness, castShadow }: StaticBoxesProps) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const boxes = mesh.current;
    if (!boxes) return;
    const matrix = new Matrix4();
    positions.forEach(([x, y, z = 0], index) => {
      boxes.setMatrixAt(index, matrix.makeTranslation(x, y, z));
    });
    boxes.instanceMatrix.needsUpdate = true;
    boxes.computeBoundingSphere();
  }, [positions]);
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, positions.length]}
      castShadow={castShadow}
    >
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} />
    </instancedMesh>
  );
}
