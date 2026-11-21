import type { Vec3 } from '@manifold/common';
import { triangulate, type Face } from './faces';
import type { Point, Structure } from './map';

/**
 * LIGHT THAT STAYS (the forge's S2, decision 0038): a structure's still light worked out into its faces when its level
 * loads, as Quake's light maps were: every face a patch of an atlas, a texel every `luxel` m, and in each texel the
 * light that falls there:
 *
 *   - each lamp's (as three draws it: its colour times its intensity, its fall with distance, the angle it meets the
 *     face at), if nothing stands between (a ray to it): its shadows;
 *   - the sun's, where a ray toward it leaves the level (a yard's floor, not a room's);
 *   - the sky's fill, as much of it as the face sees of the sky (rays over the face's half of the sky that leave the
 *     level): open yards are lit by it, rooms not;
 *   - each room's own glow (its `light`, and a share of what its lamps light, sent back by its faces: one bounce, as an
 *     average), less where a corner keeps it out (rays that meet something within a step: the shade of the corners).
 *
 * Pure arithmetic over plain data (the drawing makes it a texture); not the step's: any arithmetic (a view's).
 */

/** A lamp as the drawing lights it: where, how far it reaches, its colour times its intensity (linear). */
export interface BakedLamp {
  readonly at: Vec3;
  readonly radius: number;
  readonly color: Vec3;
}

/** The sky's light: the sun's way (toward it) and colour, the fill's sky and ground colours (all linear, times intensity). */
export interface BakedSky {
  readonly sun: { readonly toward: Vec3; readonly color: Vec3 } | null;
  readonly fill: { readonly sky: Vec3; readonly ground: Vec3 } | null;
}

/** Where a face is in the atlas: its corner and size in texels, and its frame (its along and up, in the world). */
export interface Chart {
  readonly face: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The face's along (t) and up (b) in the world, and where its patch starts along them (m). */
  readonly t: Vec3;
  readonly b: Vec3;
  readonly s0: number;
  readonly w0: number;
}

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly luxel: number;
  readonly charts: readonly Chart[];
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function unit(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0];
}

/**
 * A face's frame, as the drawing maps its pictures (view.ts's `uvOf`): a floor's along +x and up −z, a ceiling's along
 * +x and up +z, a wall's along it to the right and up; a slope's along its own x, projected.
 */
export function frameOf(n: Vec3): { t: Vec3; b: Vec3 } {
  const [ax, ay, az] = n.map(Math.abs) as [number, number, number];
  const t: Vec3 = ay >= ax && ay >= az ? unit([1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]) : unit([n[2], 0, -n[0]]);
  return { t, b: cross(n, t) };
}

/** The faces laid in an atlas `width` texels wide, a texel every `luxel` m, each with a texel round it (for filtering). */
export function layoutLight(faces: readonly Face[], luxel: number, width = 1024): Layout {
  const boxes = faces.map((f, face) => {
    const { t, b } = frameOf(f.normal);
    const s = f.points.map((p) => dot(p, t));
    const w = f.points.map((p) => dot(p, b));
    const s0 = Math.min(...s);
    const w0 = Math.min(...w);
    return {
      face,
      t,
      b,
      s0,
      w0,
      w: Math.min(width - 2, Math.ceil((Math.max(...s) - s0) / luxel)) + 2,
      h: Math.ceil((Math.max(...w) - w0) / luxel) + 2,
    };
  });
  // Shelves: the tallest first, left to right, a new shelf when one is full.
  const order = [...boxes].sort((p, q) => q.h - p.h || q.w - p.w || p.face - q.face);
  const charts: Chart[] = [];
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const box of order) {
    if (x + box.w > width) {
      y += shelf;
      x = 0;
      shelf = 0;
    }
    charts.push({ ...box, x, y });
    x += box.w;
    shelf = Math.max(shelf, box.h);
  }
  charts.sort((p, q) => p.face - q.face);
  return { width, height: Math.max(4, Math.ceil((y + shelf) / 4) * 4), luxel, charts };
}

/** A face's corner's place in the atlas (0 to 1 across and up), by its chart. */
export function lightUv(layout: Layout, chart: Chart, p: Vec3): [number, number] {
  const s = (dot(p, chart.t) - chart.s0) / layout.luxel;
  const w = (dot(p, chart.b) - chart.w0) / layout.luxel;
  return [(chart.x + 1 + s) / layout.width, (chart.y + 1 + w) / layout.height];
}

/**
 * RAYS THROUGH A MESH: a tree of boxes round its triangles (each node's box holds its triangles; a leaf holds four at
 * most), and whether a ray meets any triangle before a distance (a shadow, a corner, the sky).
 */
export class Rays {
  private readonly tris: Float32Array;
  private readonly lo: Float32Array;
  private readonly hi: Float32Array;
  private readonly left: Int32Array;
  private readonly first: Int32Array;
  private readonly count: Int32Array;
  private readonly order: Int32Array;
  private nodes = 0;
  constructor(triangles: readonly (readonly [Vec3, Vec3, Vec3])[]) {
    const n = triangles.length;
    this.tris = new Float32Array(n * 9);
    triangles.forEach((t, i) => t.forEach((p, k) => this.tris.set(p, i * 9 + k * 3)));
    const most = Math.max(1, 2 * n);
    this.lo = new Float32Array(most * 3);
    this.hi = new Float32Array(most * 3);
    this.left = new Int32Array(most);
    this.first = new Int32Array(most);
    this.count = new Int32Array(most);
    this.order = Int32Array.from({ length: n }, (_, i) => i);
    const centers = new Float32Array(n * 3);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++)
        centers[i * 3 + k] = (this.tris[i * 9 + k]! + this.tris[i * 9 + 3 + k]! + this.tris[i * 9 + 6 + k]!) / 3;
    if (n) this.build(0, n, centers);
  }
  private build(from: number, to: number, centers: Float32Array): number {
    const node = this.nodes++;
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++) {
      const t = this.order[i]! * 9;
      for (let c = 0; c < 9; c += 3)
        for (let k = 0; k < 3; k++) {
          const v = this.tris[t + c + k]!;
          if (v < lo[k]!) lo[k] = v;
          if (v > hi[k]!) hi[k] = v;
        }
    }
    this.lo.set(lo, node * 3);
    this.hi.set(hi, node * 3);
    if (to - from <= 4) {
      this.first[node] = from;
      this.count[node] = to - from;
      this.left[node] = -1;
      return node;
    }
    // Split along the box's longest side, at its triangles' middle one (by their centers).
    const axis =
      hi[0]! - lo[0]! >= hi[1]! - lo[1]! && hi[0]! - lo[0]! >= hi[2]! - lo[2]! ? 0 : hi[1]! - lo[1]! >= hi[2]! - lo[2]! ? 1 : 2;
    const part = Array.from(this.order.subarray(from, to)).sort((a, b) => centers[a * 3 + axis]! - centers[b * 3 + axis]!);
    this.order.set(part, from);
    const mid = (from + to) >> 1;
    this.count[node] = 0;
    this.build(from, mid, centers);
    this.left[node] = this.build(mid, to, centers);
    return node;
  }
  /** The nodes still to look in, kept (a ray's walk allocates nothing). */
  private readonly stack = new Int32Array(128);
  /** Whether a ray from `o` along unit `d` meets a triangle closer than `far`. */
  blocked(o: Vec3, d: Vec3, far: number): boolean {
    if (!this.nodes) return false;
    const [ox, oy, oz] = o;
    const ix = 1 / d[0];
    const iy = 1 / d[1];
    const iz = 1 / d[2];
    const lo = this.lo;
    const hi = this.hi;
    const stack = this.stack;
    let top = 0;
    stack[top++] = 0;
    while (top > 0) {
      const node = stack[--top]!;
      // The node's box: the slab test, axis by axis.
      const n3 = node * 3;
      let a = (lo[n3]! - ox) * ix;
      let b = (hi[n3]! - ox) * ix;
      let tmin = a < b ? a : b;
      let tmax = a < b ? b : a;
      a = (lo[n3 + 1]! - oy) * iy;
      b = (hi[n3 + 1]! - oy) * iy;
      tmin = Math.max(tmin, a < b ? a : b);
      tmax = Math.min(tmax, a < b ? b : a);
      a = (lo[n3 + 2]! - oz) * iz;
      b = (hi[n3 + 2]! - oz) * iz;
      tmin = Math.max(tmin, a < b ? a : b, 0);
      tmax = Math.min(tmax, a < b ? b : a, far);
      if (tmin > tmax) continue;
      const left = this.left[node]!;
      if (left < 0) {
        const first = this.first[node]!;
        const last = first + this.count[node]!;
        for (let i = first; i < last; i++) if (this.meets(this.order[i]! * 9, o, d, far)) return true;
        continue;
      }
      stack[top++] = node + 1;
      stack[top++] = left;
    }
    return false;
  }
  /** Möller and Trumbore's test: a ray and a triangle, either side. */
  private meets(t: number, o: Vec3, d: Vec3, far: number): boolean {
    const T = this.tris;
    const e1x = T[t + 3]! - T[t]!;
    const e1y = T[t + 4]! - T[t + 1]!;
    const e1z = T[t + 5]! - T[t + 2]!;
    const e2x = T[t + 6]! - T[t]!;
    const e2y = T[t + 7]! - T[t + 1]!;
    const e2z = T[t + 8]! - T[t + 2]!;
    const px = d[1] * e2z - d[2] * e2y;
    const py = d[2] * e2x - d[0] * e2z;
    const pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) return false;
    const f = 1 / det;
    const sx = o[0] - T[t]!;
    const sy = o[1] - T[t + 1]!;
    const sz = o[2] - T[t + 2]!;
    const u = f * (sx * px + sy * py + sz * pz);
    if (u < 0 || u > 1) return false;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = f * (d[0] * qx + d[1] * qy + d[2] * qz);
    if (v < 0 || u + v > 1) return false;
    const dist = f * (e2x * qx + e2y * qy + e2z * qz);
    return dist > 1e-4 && dist < far;
  }
}

/** Directions over a half sphere round +z, as many as asked, spread evenly and weighted by the cosine (a golden spiral). */
export function hemisphere(count: number): Vec3[] {
  const out: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt((i + 0.5) / count);
    const a = i * golden;
    out.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(Math.max(0, 1 - r * r))]);
  }
  return out;
}

/** How the light is worked out: how many rays over the sky, how far a corner's shade reaches, how far the sky is. */
export const BAKE = {
  /** Rays over a face's half of the sky, for its view of the sky and its corners' shade (worked out every second texel). */
  rays: 14,
  /** A corner's shade: what is met within this (m) keeps a room's glow out. */
  corner: 1.4,
  /** A ray that goes this far (m) without meeting anything reached the sky. */
  sky: 120,
  /** How far off its face a texel's rays start (m). */
  lift: 0.02,
  /** How far in from a face's edge a texel's point is kept (m). */
  inset: 0.04,
  /** What a room's faces send back of the light that falls on them (an average colour's share): the bounce. */
  bounce: 0.35,
  /** A room's glow when it says none (its `light`): the least, so nothing is black. */
  glow: 0.06,
  /** The most texels an atlas has (a level larger than that gets larger texels: `luxelFor`). */
  texels: 90_000,
  /**
   * How much stronger the sky's fill is, worked out, than three draws it: three's fill lights every face as if it saw
   * the whole sky; here a yard's floor sees part of it (its walls take the rest), and what the sky lights round it
   * sends back more than one bounce gives.
   */
  sky_gain: 1.8,
} as const;

/**
 * A texel's size for these faces (m): a quarter of a metre, larger for a large level so that its atlas keeps to
 * `BAKE.texels` texels (a room of the Dojo, 0.25; a whole level, about a third of a metre).
 */
export function luxelFor(faces: readonly Face[]): number {
  let area = 0;
  for (const f of faces) {
    let [x, y, z] = [0, 0, 0];
    for (let i = 0; i < f.points.length; i++) {
      const a = f.points[i]!;
      const b = f.points[(i + 1) % f.points.length]!;
      x += (a[1] - b[1]) * (a[2] + b[2]);
      y += (a[2] - b[2]) * (a[0] + b[0]);
      z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    area += Math.hypot(x, y, z) / 2;
  }
  return Math.max(0.25, Math.sqrt(area / BAKE.texels));
}

/** The nearest point of a polygon (2D) to `p`, if `p` is outside it; `p` itself inside. */
function into(poly: readonly Point[], p: Point): Point {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  if (inside) return p;
  let best: Point = poly[0]!;
  let near = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = dx * dx + dz * dz;
    const k = len > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len)) : 0;
    const q: Point = [a[0] + k * dx, a[1] + k * dz];
    const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
    if (d < near) {
      near = d;
      best = q;
    }
  }
  return best;
}

/** The room a solid stands in (its middle within a room's polygon and heights), for its faces' glow. */
function roomOf(structure: Structure, at: Vec3): string | null {
  for (const s of structure.sectors) {
    if (at[1] < s.floor || at[1] > s.ceil) continue;
    const q = into(s.points, [at[0], at[2]]);
    if (q[0] === at[0] && q[1] === at[2]) return s.name;
  }
  return null;
}

/** A chart's values averaged with their neighbours' (3 × 3, within the chart): the blocks of four smoothed. */
function smooth(values: Float32Array, width: number, chart: Chart) {
  const copy = new Float32Array(chart.w * chart.h);
  for (let j = 0; j < chart.h; j++)
    for (let i = 0; i < chart.w; i++) {
      let sum = 0;
      let n = 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const ii = i + di;
          const jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= chart.w || jj >= chart.h) continue;
          sum += values[(chart.y + jj) * width + chart.x + ii]!;
          n++;
        }
      copy[j * chart.w + i] = sum / n;
    }
  for (let j = 0; j < chart.h; j++)
    for (let i = 0; i < chart.w; i++) values[(chart.y + j) * width + chart.x + i] = copy[j * chart.w + i]!;
}

export interface Baked {
  readonly layout: Layout;
  /** The atlas's light, red, green, blue and 1 a texel, a row at a time from its bottom (linear, as three's irradiance). */
  readonly light: Float32Array;
  readonly rays: number;
}

/** A structure's faces' still light: the atlas, and in it every face's light from these lamps and this sky. */
export function bakeLight(
  structure: Structure,
  faces: readonly Face[],
  lamps: readonly BakedLamp[],
  sky: BakedSky,
  o: { luxel?: number; width?: number; at?: Vec3; occluders?: number } = {},
): Baked {
  const at = o.at ?? [0, 0, 0];
  const luxel = o.luxel ?? luxelFor(faces);
  const layout = layoutLight(faces, luxel, o.width);
  // What stops light: the first `occluders` faces (the structure's own; its trims, after them, are lit but too thin to cast).
  const tris: [Vec3, Vec3, Vec3][] = [];
  for (const f of faces.slice(0, o.occluders ?? faces.length))
    for (const [a, b, c] of triangulate(f.points, f.normal)) tris.push([f.points[a]!, f.points[b]!, f.points[c]!]);
  const rays = new Rays(tris);
  let cast = 0;
  const blocked = (p: Vec3, d: Vec3, far: number) => {
    cast++;
    return rays.blocked(p, d, far);
  };
  const dirs = hemisphere(BAKE.rays);
  const glowOf = new Map(structure.sectors.map((s) => [s.name, s.light ?? BAKE.glow] as const));
  const ownerOf = faces.map((f) => {
    if (f.kind !== 'solid') return f.owner;
    const middle = f.points.reduce<Vec3>(
      (m, p) => [m[0] + p[0] / f.points.length, m[1] + p[1] / f.points.length, m[2] + p[2] / f.points.length],
      [0, 0, 0],
    );
    return roomOf(structure, middle) ?? '';
  });
  const out = new Float32Array(layout.width * layout.height * 4);
  // First, each texel's direct light (lamps, sun, sky) and how much of a room's glow reaches it (its corners' shade).
  const direct = new Float32Array(layout.width * layout.height * 3);
  const open = new Float32Array(layout.width * layout.height);
  const lit = new Map<string, { sum: Vec3; area: number }>();
  const seenOf = new Float32Array(layout.width * layout.height);
  const p: [number, number, number] = [0, 0, 0];
  const d: [number, number, number] = [0, 0, 0];
  for (const chart of layout.charts) {
    const f = faces[chart.face]!;
    const n = f.normal;
    // The face's polygon in its own frame (along, up), to keep each texel's point on it.
    const poly: Point[] = f.points.map((q) => [dot(q, chart.t), dot(q, chart.b)]);
    const plane = dot(f.points[0]!, n) + BAKE.lift;
    const side = frameOf(n);
    const room = ownerOf[chart.face]!;
    // Its middle (the average of its corners): a point on its edge is drawn a little toward it, so that rays from there
    // meet the walls it touches (from right on a wall's plane, a ray into the wall meets it at no distance, and passes).
    const mid: Point = [poly.reduce((a, q) => a + q[0], 0) / poly.length, poly.reduce((a, q) => a + q[1], 0) / poly.length];
    /** Texel (i, j)'s point: along and up on the face's plane (kept on the face, off its edges), lifted off it; into `p`. */
    const place = (i: number, j: number) => {
      let [s0, w0] = into(poly, [chart.s0 + (i - 0.5) * luxel, chart.w0 + (j - 0.5) * luxel]);
      const toward = Math.hypot(mid[0] - s0, mid[1] - w0);
      const k0 = toward > 0 ? Math.min(BAKE.inset, toward) / toward : 0;
      s0 += (mid[0] - s0) * k0;
      w0 += (mid[1] - w0) * k0;
      for (let k = 0; k < 3; k++) p[k] = chart.t[k]! * s0 + chart.b[k]! * w0 + n[k]! * plane;
    };
    const index = (i: number, j: number) => (chart.y + j) * layout.width + chart.x + i;
    // Over the face's half of the sky, every second texel each way (what changes slowly): what leaves the level (the
    // sky's fill) and what is met near (the corners' shade), given to its block of four.
    for (let j = 0; j < chart.h; j += 2)
      for (let i = 0; i < chart.w; i += 2) {
        place(Math.min(i + 0.5, chart.w - 1), Math.min(j + 0.5, chart.h - 1));
        let seen = 0;
        let clear = 0;
        for (const h of dirs) {
          for (let k = 0; k < 3; k++) d[k] = side.t[k]! * h[0] + side.b[k]! * h[1] + n[k]! * h[2];
          if (!blocked(p, d, BAKE.corner)) {
            clear++;
            if (!blocked(p, d, BAKE.sky)) seen++;
          }
        }
        for (let jj = j; jj < Math.min(j + 2, chart.h); jj++)
          for (let ii = i; ii < Math.min(i + 2, chart.w); ii++) {
            open[index(ii, jj)] = clear / dirs.length;
            seenOf[index(ii, jj)] = seen / dirs.length;
          }
      }
    // (The sky's share smoothed; the corners' shade kept sharp: the atlas's own filtering blends its blocks.)
    smooth(seenOf, layout.width, chart);
    // Then every texel's lamps and sun, and the sky's fill by what of it the texel sees.
    for (let j = 0; j < chart.h; j++)
      for (let i = 0; i < chart.w; i++) {
        place(i, j);
        let r = 0;
        let g = 0;
        let b = 0;
        for (const lamp of lamps) {
          // (The lamps are in the world; the faces where their structure stands from.)
          const lx = lamp.at[0] - at[0] - p[0];
          const ly = lamp.at[1] - at[1] - p[1];
          const lz = lamp.at[2] - at[2] - p[2];
          const dist = Math.sqrt(lx * lx + ly * ly + lz * lz);
          if (dist >= lamp.radius || dist < 1e-6) continue;
          d[0] = lx / dist;
          d[1] = ly / dist;
          d[2] = lz / dist;
          const ndl = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
          if (ndl <= 0) continue;
          if (blocked(p, d, dist - 0.05)) continue;
          const q = dist / lamp.radius;
          const window = Math.max(0, 1 - q * q * q * q) ** 2;
          const fall = (window / Math.max(dist, 0.01)) * ndl;
          r += lamp.color[0] * fall;
          g += lamp.color[1] * fall;
          b += lamp.color[2] * fall;
        }
        if (sky.sun) {
          const ndl = dot(n, sky.sun.toward);
          if (ndl > 0 && !blocked(p, sky.sun.toward, BAKE.sky)) {
            r += sky.sun.color[0] * ndl;
            g += sky.sun.color[1] * ndl;
            b += sky.sun.color[2] * ndl;
          }
        }
        const t = index(i, j);
        if (sky.fill) {
          const up = 0.5 * n[1] + 0.5;
          const k = seenOf[t]! * BAKE.sky_gain;
          r += (sky.fill.ground[0] * (1 - up) + sky.fill.sky[0] * up) * k;
          g += (sky.fill.ground[1] * (1 - up) + sky.fill.sky[1] * up) * k;
          b += (sky.fill.ground[2] * (1 - up) + sky.fill.sky[2] * up) * k;
        }
        direct[t * 3] = r;
        direct[t * 3 + 1] = g;
        direct[t * 3 + 2] = b;
        // (Inside its patch, not its border: what a room's faces get, by area, for the bounce.)
        if (i > 0 && j > 0 && i < chart.w - 1 && j < chart.h - 1 && room) {
          const sum = lit.get(room) ?? { sum: [0, 0, 0] as Vec3, area: 0 };
          sum.sum = [sum.sum[0] + r, sum.sum[1] + g, sum.sum[2] + b];
          sum.area += 1;
          lit.set(room, sum);
        }
      }
  }
  // Then each texel's glow: its room's own, and what its room's faces send back of their light, through its corners.
  for (const chart of layout.charts) {
    const room = ownerOf[chart.face]!;
    const r = lit.get(room);
    const back: Vec3 = r && r.area ? [r.sum[0] / r.area, r.sum[1] / r.area, r.sum[2] / r.area] : [0, 0, 0];
    const glow = glowOf.get(room) ?? BAKE.glow;
    for (let j = 0; j < chart.h; j++)
      for (let i = 0; i < chart.w; i++) {
        const t = (chart.y + j) * layout.width + chart.x + i;
        const shade = open[t]!;
        for (let k = 0; k < 3; k++) out[t * 4 + k] = direct[t * 3 + k]! + (glow + BAKE.bounce * back[k]!) * shade;
        out[t * 4 + 3] = 1;
      }
  }
  return { layout, light: out, rays: cast };
}
