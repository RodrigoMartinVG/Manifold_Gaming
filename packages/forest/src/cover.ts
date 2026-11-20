import * as THREE from 'three';
import { sampleHeights, type World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';

/**
 * THE GROUND'S COVER (the forest's F3c, decision 0032: "ground cover in cells of 16 m drawn within a radius"): tufts
 * of grass, ferns, and the mushrooms that glow under the old trees (the concept image's), the view's only: nothing in
 * the world. Each cell of `cell` m within `radius` m of the camera is filled by a hash of where it is, so a cell is
 * the same each time it comes back; how much of each grows by the ground's slope (none on what is steeper than
 * `steepest`, as tan θ) and by where it is (ferns and mushrooms in the old forest, west of the creek). One instanced
 * mesh a kind: three draws for the whole cover, filled again when the camera goes into another cell.
 */
export const COVER = { cell: 16, radius: 64, steepest: 0.6 } as const;

/** Each kind: how many to a square meter, in the open and in the old forest, its size, its colors. */
const KINDS = {
  tuft: { open: 0.9, forest: 0.35, size: [0.35, 0.6], colors: [0x6f9a45, 0x86a85a, 0x5a7f3a] },
  fern: { open: 0.04, forest: 0.22, size: [0.5, 0.9], colors: [0x4f7a3a, 0x3f6a32] },
  mushroom: { open: 0.003, forest: 0.035, size: [0.25, 0.55], colors: [0x8fe0d0, 0xb0f0e0] },
} as const;
type Kind = keyof typeof KINDS;

/** A number in [0, 1) for three integers (the view's: the same each time, so a cell comes back as it was). */
function dice(a: number, b: number, c: number): number {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A tuft: three blades, each a narrow triangle, leaning out round its foot. */
function tuft(): THREE.BufferGeometry {
  const points: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    points.push(-0.06 * s, 0, 0.06 * c, 0.06 * s, 0, -0.06 * c, 0.25 * c, 1, 0.25 * s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return g;
}

/** A fern: four fronds, each two triangles arching out from its middle. */
function fern(): THREE.BufferGeometry {
  const points: number[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const lx = -s * 0.12;
    const lz = c * 0.12;
    points.push(0, 0.05, 0, 0.5 * c + lx, 0.55, 0.5 * s + lz, 0.95 * c, 0.35, 0.95 * s);
    points.push(0, 0.05, 0, 0.95 * c, 0.35, 0.95 * s, 0.5 * c - lx, 0.55, 0.5 * s - lz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return g;
}

/** A mushroom: a short stem and a cap, a cone of eight sides, its glow the material's. */
function mushroom(): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(0.05, 0.07, 0.5, 6, 1, true).translate(0, 0.25, 0);
  const cap = new THREE.ConeGeometry(0.22, 0.18, 8).translate(0, 0.55, 0);
  const g = new THREE.BufferGeometry();
  const join = [stem, cap].map((x) => x.toNonIndexed());
  const count = join.reduce((n, x) => n + x.attributes.position!.count, 0);
  const position = new Float32Array(count * 3);
  let at = 0;
  for (const x of join) {
    position.set(x.attributes.position!.array as Float32Array, at);
    at += x.attributes.position!.array.length;
  }
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.computeVertexNormals();
  for (const x of [stem, cap, ...join]) x.dispose();
  return g;
}

export function mountCover(page: GamePage): Piece {
  const { scene, camera } = page.stage;
  const meshes = new Map<Kind, THREE.InstancedMesh>();
  const capacity = (k: Kind) => Math.ceil(Math.PI * COVER.radius * COVER.radius * KINDS[k].open * 1.4) + 64;
  const make = (k: Kind, geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(
      geometry,
      material,
      Math.max(capacity(k), Math.ceil(Math.PI * COVER.radius * COVER.radius * KINDS[k].forest * 1.4)),
    );
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    meshes.set(k, mesh);
  };
  make('tuft', tuft(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
  make('fern', fern(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
  make('mushroom', mushroom(), new THREE.MeshLambertMaterial({ emissive: 0x3fc0b0, emissiveIntensity: 0.9 }));
  let ground: { heights: ArrayLike<number>; cells: number; size: number; at: [number, number, number] } | null = null;
  let world: World | null = null;
  let filledFor = '';
  const matrix = new THREE.Matrix4();
  const where = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();

  /** (The forest's F6) The world's water (zones with a density): nothing grows under it. */
  let waters: { at: readonly number[]; half: readonly number[] }[] = [];
  const find = (w: World) => {
    world = w;
    ground = null;
    filledFor = '';
    waters = [...w.with('sensor')]
      .filter((z) => z.sensor.params.density !== undefined && z.transform)
      .map((z) => ({ at: z.transform!.position, half: z.sensor.half }));
    for (const e of w.with('body')) {
      const s = e.body.shape;
      if (s.kind !== 'heightfield' || !e.transform) continue;
      ground = {
        heights: typeof s.heights === 'string' ? w.resourceOf(s.heights).numbers : s.heights,
        cells: s.cols,
        size: s.size[0],
        at: [...e.transform.position],
      };
      break;
    }
    if (!ground) for (const m of meshes.values()) m.count = 0;
  };
  const h = (x: number, z: number) =>
    ground!.at[1] + sampleHeights(ground!.heights, ground!.cells, ground!.size, x - ground!.at[0], z - ground!.at[2]);

  const fill = (ci: number, cj: number) => {
    const counts = new Map<Kind, number>([...meshes.keys()].map((k) => [k, 0]));
    const r = Math.ceil(COVER.radius / COVER.cell);
    const half = ground!.size / 2 - 2;
    for (let di = -r; di <= r; di++)
      for (let dj = -r; dj <= r; dj++) {
        if ((di * di + dj * dj) * COVER.cell * COVER.cell > COVER.radius * COVER.radius) continue;
        const i = ci + di;
        const j = cj + dj;
        for (const [k, kind] of Object.entries(KINDS) as [Kind, (typeof KINDS)[Kind]][]) {
          const mesh = meshes.get(k)!;
          const most = Math.ceil(COVER.cell * COVER.cell * kind.open + COVER.cell * COVER.cell * kind.forest);
          for (let n = 0; n < most; n++) {
            const x = (j + dice(i, j, n * 7 + 1)) * COVER.cell;
            const z = (i + dice(i, j, n * 7 + 2)) * COVER.cell;
            if (Math.abs(x - ground!.at[0]) > half || Math.abs(z - ground!.at[2]) > half) continue;
            const old = x < -20 && z < 120;
            if (dice(i, j, n * 7 + 3) * (kind.open + kind.forest) > (old ? kind.forest : kind.open)) continue;
            const y = h(x, z);
            if (
              waters.some(
                (v) => Math.abs(x - v.at[0]!) <= v.half[0]! && Math.abs(z - v.at[2]!) <= v.half[2]! && y < v.at[1]! + v.half[1]!,
              )
            )
              continue;
            const sx = h(x + 0.5, z) - h(x - 0.5, z);
            const sz = h(x, z + 0.5) - h(x, z - 0.5);
            if (sx * sx + sz * sz > COVER.steepest * COVER.steepest) continue;
            const c = counts.get(k)!;
            if (c >= mesh.instanceMatrix.count) continue;
            const size = kind.size[0] + (kind.size[1] - kind.size[0]) * dice(i, j, n * 7 + 4);
            matrix.compose(
              where.set(x, y, z),
              turn.setFromAxisAngle(up, dice(i, j, n * 7 + 5) * 6.283),
              scale.set(size, size, size),
            );
            mesh.setMatrixAt(c, matrix);
            mesh.setColorAt(c, color.setHex(kind.colors[Math.floor(dice(i, j, n * 7 + 6) * kind.colors.length)]!));
            counts.set(k, c + 1);
          }
        }
      }
    for (const [k, mesh] of meshes) {
      mesh.count = counts.get(k)!;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };

  return {
    welcome(session) {
      find(session.world);
    },
    frame(f) {
      if (f.world !== world) find(f.world);
      if (!ground) return;
      const ci = Math.floor(camera.position.z / COVER.cell);
      const cj = Math.floor(camera.position.x / COVER.cell);
      const key = `${ci} ${cj}`;
      if (key === filledFor) return;
      filledFor = key;
      fill(ci, cj);
    },
    stop() {
      for (const m of meshes.values()) {
        scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        m.dispose();
      }
      meshes.clear();
    },
  };
}
