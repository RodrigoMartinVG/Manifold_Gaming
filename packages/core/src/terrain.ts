import type { PlainData } from './types';

/**
 * THE TERRAIN'S GENERATOR (the forest's F2, decision 0034): a height field's heights from a seed and a layout, in
 * the step's arithmetic (sums, products, quotients, square roots, an integer hash: no `sin`, no `pow`), so the same
 * layout gives the same bits in Node and in every browser. Any outdoor level may use it; the valley's own layout is
 * the forest's library's.
 *
 * The heights are at the corners of `cells` × `cells` square cells over `size` m, centered on the body: corner
 * (i, j) is at x = −size/2 + j·size/cells, z = −size/2 + i·size/cells, row by row from the lowest Z (the order of
 * a height field's `heights`). What is made is rounded to 32 bits, as the physics keeps it, so every reader of the
 * heights (the physics, the navigation, the wind, the view) reads the same numbers.
 */
export interface TerrainLayout {
  readonly cells: number;
  readonly size: number;
  readonly seed: number;
  /** Octaves of value noise: each its wavelength (m) and how high it rises (m, from 0). */
  readonly octaves: readonly { readonly across: number; readonly height: number }[];
  /** Places flattened: a center (x, z), a radius where it is flat, its height, and how far beyond it the blend reaches. */
  readonly flats?: readonly {
    readonly at: readonly [number, number];
    readonly radius: number;
    readonly height: number;
    readonly blend: number;
  }[];
  /** Creeks carved along a curve (its points, x and z), how wide (from the middle to the bank) and how deep in the middle. */
  readonly creeks?: readonly {
    readonly points: readonly (readonly [number, number])[];
    readonly width: number;
    readonly depth: number;
  }[];
  /** A rim of hills toward the edge: from `from` m off the center it rises, to `height` at the edge's middle. */
  readonly rim?: { readonly from: number; readonly height: number };
}

/** A number in [0, 1) for a corner of an integer lattice, from a seed: integer arithmetic only. */
function lattice(seed: number, i: number, j: number): number {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise in [0, 1): the lattice's corners blended smoothly (3t² − 2t³) inside each square of 1 × 1. */
export function noise(seed: number, x: number, z: number): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const fade = (t: number) => t * t * (3 - 2 * t);
  const u = fade(x - i);
  const v = fade(z - j);
  const a = lattice(seed, i, j);
  const b = lattice(seed, i + 1, j);
  const c = lattice(seed, i, j + 1);
  const d = lattice(seed, i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** 3t² − 2t³ of t clamped to [0, 1]: 0 below, 1 above, smooth between. */
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** How far (x, z) is from the segment a–b. */
function toSegment(x: number, z: number, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const along = dx * dx + dz * dz;
  const t = along > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / along)) : 0;
  const px = a[0] + t * dx - x;
  const pz = a[1] + t * dz - z;
  return Math.sqrt(px * px + pz * pz);
}

/** THE LAYOUT'S HEIGHT at (x, z), in meters: its octaves, its rim, its flats blended in, its creeks carved. */
export function heightAt(layout: TerrainLayout, x: number, z: number): number {
  let h = 0;
  layout.octaves.forEach((o, k) => {
    h += o.height * noise(layout.seed + 17 * k, x / o.across, z / o.across);
  });
  if (layout.rim) {
    const half = layout.size / 2;
    const r = Math.max(Math.abs(x), Math.abs(z));
    const t = (r - layout.rim.from) / Math.max(1e-9, half - layout.rim.from);
    if (t > 0) h += layout.rim.height * t * t;
  }
  for (const f of layout.flats ?? []) {
    const dx = x - f.at[0];
    const dz = z - f.at[1];
    const d = Math.sqrt(dx * dx + dz * dz);
    const w = 1 - smooth((d - f.radius) / Math.max(1e-9, f.blend));
    h += (f.height - h) * w;
  }
  for (const c of layout.creeks ?? []) {
    let d = Infinity;
    for (let k = 1; k < c.points.length; k++) d = Math.min(d, toSegment(x, z, c.points[k - 1]!, c.points[k]!));
    if (d < c.width) {
      const t = d / c.width;
      h -= c.depth * (1 - t * t);
    }
  }
  return h;
}

/** THE HEIGHTS of a layout, at its cells' corners, rounded to 32 bits: what a height field's resource holds. */
export function terrainHeights(layout: TerrainLayout): Float32Array {
  const n = layout.cells + 1;
  const out = new Float32Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      out[i * n + j] = heightAt(
        layout,
        -layout.size / 2 + (j * layout.size) / layout.cells,
        -layout.size / 2 + (i * layout.size) / layout.cells,
      );
  return out;
}

/**
 * A HEIGHT FIELD'S HEIGHT at (x, z) from its corners (`cells` × `cells` over `size`, centered at the origin), by
 * bilinear interpolation: what the navigation, the wind and the view read between corners. (The physics uses the
 * cells' two triangles: they differ by much less than the controller's gap on the valley's slopes.) Outside the
 * field, its nearest edge's.
 */
export function sampleHeights(heights: ArrayLike<number>, cells: number, size: number, x: number, z: number): number {
  const n = cells + 1;
  const fx = Math.max(0, Math.min(cells, ((x + size / 2) / size) * cells));
  const fz = Math.max(0, Math.min(cells, ((z + size / 2) / size) * cells));
  const j = Math.min(cells - 1, Math.floor(fx));
  const i = Math.min(cells - 1, Math.floor(fz));
  const u = fx - j;
  const v = fz - i;
  const a = heights[i * n + j]!;
  const b = heights[i * n + j + 1]!;
  const c = heights[(i + 1) * n + j]!;
  const d = heights[(i + 1) * n + j + 1]!;
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** A layout as plain data, for a resource's recipe (it is one already: this checks it is a layout). */
export function terrainRecipe(layout: TerrainLayout): { kind: 'terrain'; params: PlainData } {
  if (!(layout.cells >= 1 && Number.isInteger(layout.cells)) || !(layout.size > 0))
    throw new Error('A terrain has whole cells, 1 or more, over a size over 0');
  return { kind: 'terrain', params: layout as unknown as PlainData };
}
