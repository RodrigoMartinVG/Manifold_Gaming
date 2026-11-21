import * as THREE from 'three';
import type { Vec3 } from '@manifold/common';
import type { Entity, World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import { facesOf, triangulate, type Face } from './faces';
import { moversOf, structuresIn, type MoverBox } from './movers';
import { readStructure } from './map';

/**
 * A STRUCTURE, DRAWN (the shooter's S1): its faces, the same ones its mesh collides with, in one mesh a surface; and its
 * movers (doors' leaves, lifts' platforms) where the simulation has them, between its last two steps.
 *
 * Every face is mapped by the world's coordinates, a meter a meter (`uvOf`): a wall's across along it and up its
 * height, a floor's and a ceiling's by x and z, a slope's by the plane it mostly faces. So a picture runs on across the
 * faces of a long wall, from one room into the next, and never repeats a piece (the kit's did, every meter).
 *
 * The surfaces' look is a colour each here (S1); their pictures and the light that stays are S2's.
 */
export const SURFACE_COLORS: Readonly<Record<string, number>> = {
  stone: 0x8a8378,
  flagstone: 0x6f675c,
  plaster: 0xb7ad9c,
  brick: 0x8c4f3c,
  metal: 0x6d7378,
  rust: 0x7d4a2e,
  grate: 0x4e5357,
  timber: 0x6b4b31,
  concrete: 0x8f8e88,
  tiles: 0x9aa3a0,
  rock: 0x5f574d,
  slag: 0x3a2b26,
  door: 0x5d6166,
  platform: 0x575c61,
};
const METALLIC = new Set(['metal', 'rust', 'grate', 'door', 'platform']);

/** A surface's colour: its own, or a grey of its own made from its name (the same name, the same grey). */
export function surfaceColor(surface: string): number {
  const own = SURFACE_COLORS[surface];
  if (own !== undefined) return own;
  let h = 0;
  for (let i = 0; i < surface.length; i++) h = (h * 31 + surface.charCodeAt(i)) >>> 0;
  const v = 0x60 + (h % 0x40);
  return (v << 16) | (v << 8) | v;
}

/** A point's picture coordinates on a face, in meters: along a wall and up it, by x and z on a floor, by the plane a slope mostly faces. */
export function uvOf(p: Vec3, n: Vec3): [number, number] {
  const [ax, ay, az] = n.map(Math.abs) as [number, number, number];
  if (ay >= ax && ay >= az) return [p[0], n[1] > 0 ? -p[2] : p[2]];
  // A wall: across it to its right as one faces it, and up.
  const length = Math.hypot(n[0], n[2]) || 1;
  return [(p[0] * n[2] - p[2] * n[0]) / length, p[1]];
}

/** Faces as one geometry: each triangle's corners, the face's normal, its picture's coordinates. */
export function geometryOf(faces: readonly Face[]): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  for (const f of faces)
    for (const t of triangulate(f.points, f.normal))
      for (const i of t) {
        const p = f.points[i]!;
        position.push(...p);
        normal.push(...f.normal);
        uv.push(...uvOf(p, f.normal));
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

/** A box's faces, around its middle, seen from outside (a mover's leaf or platform). */
export function boxFaces(half: Vec3, surface: string): Face[] {
  const [x, y, z] = half;
  const c = (sx: number, sy: number, sz: number): Vec3 => [sx * x, sy * y, sz * z];
  const quads: [Vec3, Vec3[]][] = [
    [
      [1, 0, 0],
      [c(1, -1, 1), c(1, -1, -1), c(1, 1, -1), c(1, 1, 1)],
    ],
    [
      [-1, 0, 0],
      [c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)],
    ],
    [
      [0, 1, 0],
      [c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)],
    ],
    [
      [0, -1, 0],
      [c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)],
    ],
    [
      [0, 0, 1],
      [c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)],
    ],
    [
      [0, 0, -1],
      [c(1, -1, -1), c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1)],
    ],
  ];
  return quads.map(([normal, points]) => ({ points, normal, surface, kind: 'solid' as const, owner: surface }));
}

export function mountStructures(page: GamePage): Piece {
  const { scene } = page.stage;
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const materialOf = (surface: string) => {
    let m = materials.get(surface);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: surfaceColor(surface),
        roughness: METALLIC.has(surface) ? 0.55 : 0.92,
        metalness: METALLIC.has(surface) ? 0.45 : 0,
      });
      materials.set(surface, m);
    }
    return m;
  };
  const groups: THREE.Group[] = [];
  const movers = new Map<number, { mesh: THREE.Mesh; was: THREE.Vector3; box: MoverBox }>();
  let world: World | null = null;
  let drawn = '';

  const clear = () => {
    for (const g of groups) {
      scene.remove(g);
      g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    groups.length = 0;
    for (const { mesh } of movers.values()) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    movers.clear();
  };
  /** The world's structures, each a group of one mesh a surface, where its entity stands; its movers, found by their names. */
  const collect = (w: World) => {
    clear();
    world = w;
    for (const { entity, structure } of structuresIn(w)) {
      const group = new THREE.Group();
      group.position.set(...entity.transform!.position);
      const bySurface = new Map<string, Face[]>();
      for (const f of facesOf(structure)) bySurface.set(f.surface, [...(bySurface.get(f.surface) ?? []), f]);
      for (const [surface, faces] of bySurface) {
        const mesh = new THREE.Mesh(geometryOf(faces), materialOf(surface));
        mesh.name = `${entity.name ?? 'structure'}.${surface}`;
        group.add(mesh);
      }
      scene.add(group);
      groups.push(group);
      for (const box of moversOf(structure, entity.transform!.position)) {
        const e = w.named(box.name);
        if (!e) continue;
        const mesh = new THREE.Mesh(geometryOf(boxFaces(box.half, box.surface)), materialOf(box.surface));
        mesh.name = box.name;
        scene.add(mesh);
        movers.set(e.id, { mesh, was: new THREE.Vector3(...e.transform!.position), box });
      }
    }
  };
  const signature = (w: World) =>
    structuresIn(w)
      .map(({ entity }) => `${entity.id}:${(entity.body!.shape as { triangles: string }).triangles}`)
      .join(' ');

  return {
    beforeStep() {
      if (!world) return;
      for (const [id, m] of movers) {
        const e: Entity | undefined = world.entities.get(id);
        if (e?.transform) m.was.set(...e.transform.position);
      }
    },
    frame({ world: w, alpha }) {
      if (w !== world || signature(w) !== drawn) {
        collect(w);
        drawn = signature(w);
      }
      for (const [id, m] of movers) {
        const e = w.entities.get(id);
        if (!e?.transform) continue;
        m.mesh.position.copy(m.was).lerp(new THREE.Vector3(...e.transform.position), alpha);
      }
    },
    stop() {
      clear();
      for (const m of materials.values()) m.dispose();
    },
  };
}

/** (For a test's sake) a structure's lines drawn as one geometry a surface, without a page. */
export function surfacesOf(lines: readonly string[]): Map<string, THREE.BufferGeometry> {
  const bySurface = new Map<string, Face[]>();
  for (const f of facesOf(readStructure(lines))) bySurface.set(f.surface, [...(bySurface.get(f.surface) ?? []), f]);
  return new Map([...bySurface].map(([s, faces]) => [s, geometryOf(faces)]));
}
