import * as THREE from 'three';
import { component, type World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import trees from '../assets/trees.glb?url';
import { TREE_VARIANTS, TREES, treesIn, type Tree } from './trees';

/**
 * THE TREES, DRAWN (the forest's F3b, decision 0032's "drawing many things"): every tree of the world in a few
 * draws, whatever their number. For each variant, its near model and its far one (`art/trees.py`), each one
 * instanced mesh a material (bark, leaves); a tree within `near` m of the camera is drawn near, within `far` m far,
 * past it not at all (the fog has hidden it). The instances are placed again when the camera has moved `moved` m,
 * or the trees changed. Six hundred trees are twelve draws.
 */
export const TREE_LOD = { near: 45, far: 230, moved: 4 } as const;

type Kind = { near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[] };

export function mountTrees(page: GamePage): Piece {
  const { scene, camera } = page.stage;
  const kinds = new Map<string, Kind>();
  let models: Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material }[]> | null = null;
  let world: World | null = null;
  let list: Tree[] = [];
  const placedFrom = new THREE.Vector3(Infinity, 0, 0);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);

  const clear = () => {
    for (const k of kinds.values())
      for (const m of [...k.near, ...k.far]) {
        scene.remove(m);
        m.dispose();
      }
    kinds.clear();
  };
  /** The world's trees (read from the resource its trees' entity names), and an instanced mesh for each variant's parts. */
  const collect = (w: World) => {
    world = w;
    list = [];
    for (const e of w.entities.values()) {
      const s = e.body?.shape;
      if (component(e, TREES) && s?.kind === 'compound' && typeof s.parts === 'string')
        list.push(...treesIn(w.resourceOf(s.parts).numbers));
    }
    clear();
    placedFrom.set(Infinity, 0, 0);
    if (!models) return;
    const counts = new Map<string, number>();
    for (const t of list) counts.set(t.variant, (counts.get(t.variant) ?? 0) + 1);
    for (const [variant, n] of counts) {
      const make = (name: string) =>
        (models!.get(name) ?? []).map(({ geometry, material }) => {
          const mesh = new THREE.InstancedMesh(geometry, material, n);
          mesh.count = 0;
          mesh.frustumCulled = false;
          scene.add(mesh);
          return mesh;
        });
      kinds.set(variant, { near: make(variant), far: make(`${variant}_far`) });
    }
  };
  /** Each tree near, far or not drawn, by how far the camera is. */
  const place = () => {
    const filled = new Map<THREE.InstancedMesh, number>();
    for (const t of list) {
      const k = kinds.get(t.variant);
      if (!k) continue;
      const d = Math.hypot(t.foot[0] - camera.position.x, t.foot[2] - camera.position.z);
      const parts = d < TREE_LOD.near ? k.near : d < TREE_LOD.far ? k.far : null;
      if (!parts) continue;
      matrix.compose(at.set(...t.foot), turn.set(...t.rotation), one);
      for (const m of parts) {
        const i = filled.get(m) ?? 0;
        m.setMatrixAt(i, matrix);
        filled.set(m, i + 1);
      }
    }
    for (const k of kinds.values())
      for (const m of [...k.near, ...k.far]) {
        m.count = filled.get(m) ?? 0;
        m.instanceMatrix.needsUpdate = true;
      }
    placedFrom.copy(camera.position);
  };

  page.assets.use(
    trees,
    (gltf) => {
      models = new Map();
      for (const name of Object.keys(TREE_VARIANTS).flatMap((v) => [v, `${v}_far`])) {
        const node = gltf.scene.getObjectByName(name);
        const parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
        node?.traverse((o) => {
          if (o instanceof THREE.Mesh && !Array.isArray(o.material)) parts.push({ geometry: o.geometry, material: o.material });
        });
        models.set(name, parts);
      }
      if (world) collect(world);
    },
    (error) => console.warn('the trees did not load', error),
  );

  return {
    welcome(session) {
      collect(session.world);
    },
    event(ev, w) {
      if (ev.type !== 'entityCreated' && ev.type !== 'entityRemoved') return;
      const e = ev.type === 'entityCreated' ? w.entities.get(ev.id) : undefined;
      if (w !== world || (e && component(e, TREES))) collect(w);
    },
    frame(f) {
      if (f.world !== world) collect(f.world);
      if (camera.position.distanceTo(placedFrom) > TREE_LOD.moved) place();
    },
    stop: clear,
  };
}
