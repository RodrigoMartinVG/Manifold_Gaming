import * as THREE from 'three';
import { component } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import { MOTH, type Moth } from './swarm';

/**
 * THE SWARMS, DRAWN (the forest's F7): every moth of the Rot in one instanced draw, whatever their number: two dark
 * wings with a violet glow (seen at night against the dark), turned the way it flies, beating. Up to `MOST` at once.
 */
const MOST = 256;

export function mountSwarm(page: GamePage): Piece {
  const { scene } = page.stage;
  const wing = new THREE.BufferGeometry();
  // Two wings, a little apart, in the moth's frame (its −Z where it flies).
  wing.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, -0.08, -0.32, 0.02, 0.06, 0, 0, 0.12, 0, 0, -0.08, 0, 0, 0.12, 0.32, 0.02, 0.06], 3),
  );
  wing.computeVertexNormals();
  const material = new THREE.MeshBasicMaterial({ color: 0x8a64c8, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(wing, material, MOST);
  mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const ahead = new THREE.Vector3(0, 0, -1);
  const way = new THREE.Vector3();
  return {
    frame({ world, now }) {
      let n = 0;
      for (const e of world.entities.values()) {
        const m = component<Moth>(e, MOTH);
        if (!m || !e.transform || n >= MOST) continue;
        way.set(m.velocity[0], 0, m.velocity[2]);
        if (way.lengthSq() > 1e-6) turn.setFromUnitVectors(ahead, way.normalize());
        const beat = 0.35 + 0.65 * Math.abs(Math.sin(now / 45 + e.id));
        matrix.compose(at.set(...e.transform.position), turn, size.set(beat, 1, 1));
        mesh.setMatrixAt(n++, matrix);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
    stop() {
      scene.remove(mesh);
      mesh.dispose();
      wing.dispose();
      material.dispose();
    },
  };
}
