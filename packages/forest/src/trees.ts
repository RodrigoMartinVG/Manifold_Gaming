import { sinCosDegrees, type Vec3 } from '@manifold/common';
import {
  addResourceMaker,
  heightAt,
  PART_NUMBERS,
  setComponent,
  type Entity,
  type TerrainLayout,
  type World,
} from '@manifold/core';
import made from '../assets/trees.json' with { type: 'json' };
import { PLACES, VALLEY } from './valley';

/**
 * THE VALLEY'S TREES (the forest's F3b, decision 0032): where the old trees stand, each one a body that never
 * moves (its trunk, the box `art/trees.py` writes beside its model) and a component that says which variant it is
 * and how it is turned. They are planted by the engine's arithmetic from the layout, so every copy of the world
 * has the same trees, in the hash like the rest of the level; how they look is the view's (`view.ts`: drawn in
 * batches, near and far, never one entity a draw).
 */
export interface TreeVariant {
  readonly height: number;
  /** Its trunk's box in its own frame (y up): its center from its foot, and its half extents. */
  readonly trunk: { readonly center: Vec3; readonly half: Vec3 };
  readonly crown: number;
  readonly triangles: number;
  readonly far: number;
}

/** The variants, by name (`tree_1`…), as the script made them. */
export const TREE_VARIANTS = made.variants as unknown as Readonly<Record<string, TreeVariant>>;
const NAMES = Object.keys(TREE_VARIANTS).sort();

/** A tree, as the view draws it: its variant, its turn (a rotation about the vertical), and where its foot is. */
export interface Tree {
  variant: string;
  rotation: [number, number, number, number];
  foot: Vec3;
}

/** A number in [0, 1) for three integers: integer arithmetic only. */
function dice(a: number, b: number, c: number): number {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** How far (x, z) is from the creek's curve (m). */
function fromCreek(layout: TerrainLayout, x: number, z: number): number {
  let d = Infinity;
  for (const c of layout.creeks ?? [])
    for (let k = 1; k < c.points.length; k++) {
      const [a, b] = [c.points[k - 1]!, c.points[k]!];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      const px = a[0] + t * dx - x;
      const pz = a[1] + t * dz - z;
      d = Math.min(d, Math.sqrt(px * px + pz * pz));
    }
  return d;
}

/**
 * WHERE THE TREES STAND: a lattice every `spacing` m, each point moved within its cell by the dice; a tree where the
 * dice say so, more often in the old forest (west of the creek), never on a flat place or near it (the clearing, the
 * spring, the lake, the ruins, the entrance), nor within 9 m of the creek, nor on ground steeper than 25°, nor near
 * the valley's edge. Its variant and its turn by the dice too.
 */
export function treesOf(layout: TerrainLayout = VALLEY, spacing = 9): { at: Vec3; variant: string; turn: number }[] {
  const out: { at: Vec3; variant: string; turn: number }[] = [];
  const half = layout.size / 2 - 12;
  const n = Math.floor((2 * half) / spacing);
  const keepOut = (layout.flats ?? []).map((f) => ({ x: f.at[0], z: f.at[1], r: f.radius + f.blend * 0.6 }));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = -half + (j + dice(i, j, 1)) * spacing;
      const z = -half + (i + dice(i, j, 2)) * spacing;
      const old = x < -20 && z < 120;
      if (dice(i, j, 3) > (old ? 0.7 : 0.18)) continue;
      if (keepOut.some((k) => (k.x - x) * (k.x - x) + (k.z - z) * (k.z - z) < k.r * k.r)) continue;
      if (fromCreek(layout, x, z) < 9) continue;
      const dx = (heightAt(layout, x + 0.5, z) - heightAt(layout, x - 0.5, z)) / 1;
      const dz = (heightAt(layout, x, z + 0.5) - heightAt(layout, x, z - 0.5)) / 1;
      if (dx * dx + dz * dz > 0.4663 * 0.4663) continue; // tan 25°
      out.push({
        at: [x, heightAt(layout, x, z), z],
        variant: NAMES[Math.floor(dice(i, j, 4) * NAMES.length)]!,
        turn: Math.floor(dice(i, j, 5) * 360),
      });
    }
  return out;
}

/**
 * THE TREES AS A RESOURCE (`forest.trees`, made from a layout): each tree's trunk as a compound's part, eleven numbers
 * (its center, its half extents, its turn about the vertical, and its variant's index as the tag the view reads).
 * Hundreds of trees are one entity whose shape names them: as entities, 596 trees took 9.4 ms of every hash.
 */
export const TREES_RESOURCE = 'forest.trees';
addResourceMaker(TREES_RESOURCE, (params) => {
  const trees = treesOf(params as unknown as TerrainLayout);
  const out = new Float32Array(trees.length * PART_NUMBERS);
  trees.forEach(({ at, variant, turn }, k) => {
    const v = TREE_VARIANTS[variant]!;
    const [s, c] = sinCosDegrees(turn / 2);
    out.set([at[0], at[1] + v.trunk.center[1], at[2], ...v.trunk.half, 0, s, 0, c, NAMES.indexOf(variant)], k * PART_NUMBERS);
  });
  return out;
});

/** The marker of the entity that holds a world's trees (its shape names their resource). */
export const TREES = 'forest.trees';

/**
 * PLANTS THE VALLEY'S TREES in a world whose ground is the valley's: one entity that never moves, its shape a compound
 * whose parts are the trees' trunks, named by their resource; in the hash as a name.
 */
export function plantTrees(world: World, layout: TerrainLayout = VALLEY): Entity {
  const e = world.createEntity({
    transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
    body: {
      type: 'fixed',
      shape: { kind: 'compound', parts: world.resource({ kind: TREES_RESOURCE, params: layout as never }) },
      material: 'wood',
    },
  });
  setComponent(e, TREES, {});
  return e;
}

/** THE TREES A RESOURCE HOLDS, read back: where each one's foot is, its variant and its turn. */
export function treesIn(numbers: ArrayLike<number>): Tree[] {
  const out: Tree[] = [];
  for (let k = 0; k + PART_NUMBERS <= numbers.length; k += PART_NUMBERS) {
    const variant = NAMES[numbers[k + 10]!]!;
    const v = TREE_VARIANTS[variant]!;
    out.push({
      variant,
      rotation: [numbers[k + 6]!, numbers[k + 7]!, numbers[k + 8]!, numbers[k + 9]!],
      foot: [numbers[k]!, numbers[k + 1]! - v.trunk.center[1], numbers[k + 2]!],
    });
  }
  return out;
}

/** (For the tests and the levels) The places the trees keep away from, by name. */
export const CLEARINGS = PLACES;
