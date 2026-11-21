import type { Vec3 } from '@manifold/common';
import { doubledArea, type Point, type Sector, type Solid, type Structure } from './map';

/**
 * THE FACES OF A STRUCTURE (the shooter's S1): every surface between air and matter, each a flat polygon seen from
 * its air (counterclockwise from there), with what it is drawn with. The same faces collide (as triangles: the
 * engine's mesh) and are drawn (the view), so what is seen and what stops can never drift apart.
 *
 *   - A room's FLOOR and CEILING: its polygon at its two heights (no ceiling under the sky, none where a door's leaf
 *     rises, no floor where a lift's platform is the floor).
 *   - Its WALLS, edge by edge: from its floor to its ceiling, less what is open, the air its neighbors across that
 *     edge share with it (a step up shows a riser under the neighbor's air, a lintel over it). Two open rooms side by
 *     side under the sky share all their air up to the taller one's walls.
 *   - A SOLID's faces: its top (flat or sloping), its underside, its sides, seen from outside it.
 *
 * Edges meet whole: each edge is split where any other room's corner lies on it, and each wall's upright sides at
 * every height a wall there changes, so faces meet edge to edge and the mesh has no T (a T is where a body sliding
 * along a surface catches). Pure arithmetic (no trigonometry: the same bits in every browser, decision 0000).
 */
export type FaceKind = 'floor' | 'ceil' | 'wall' | 'solid';

export interface Face {
  /** A flat polygon, counterclockwise seen from its front (its air). */
  readonly points: readonly Vec3[];
  /** Its unit normal, toward its air. */
  readonly normal: Vec3;
  readonly surface: string;
  readonly kind: FaceKind;
  /** The room or the solid it bounds. */
  readonly owner: string;
}

const EPSILON = 1e-6;
const key2 = (p: Point) => `${p[0]},${p[1]}`;

/** Each room's polygon with every other room's corner that lies on one of its edges put in, in order along it. */
function splitPolygons(sectors: readonly Sector[]): Point[][] {
  const corners = new Map<string, Point>();
  for (const s of sectors) for (const p of s.points) corners.set(key2(p), p);
  const all = [...corners.values()];
  return sectors.map((s) => {
    const out: Point[] = [];
    s.points.forEach((a, i) => {
      const b = s.points[(i + 1) % s.points.length]!;
      out.push(a);
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len2 = dx * dx + dz * dz;
      const on: { t: number; p: Point }[] = [];
      for (const p of all) {
        const cross = dx * (p[1] - a[1]) - dz * (p[0] - a[0]);
        if (cross * cross > EPSILON * EPSILON * len2) continue;
        const t = (dx * (p[0] - a[0]) + dz * (p[1] - a[1])) / len2;
        if (t > EPSILON && t < 1 - EPSILON) on.push({ t, p });
      }
      on.sort((u, v) => u.t - v.t);
      for (const { p } of on) out.push(p);
    });
    return out;
  });
}

/** An interval of heights. */
type Span = readonly [number, number];

/** `whole` less every span of `open` (each clipped to it), in order. */
export function subtract(whole: Span, open: readonly Span[]): Span[] {
  const cuts = open
    .map(([a, b]) => [Math.max(a, whole[0]), Math.min(b, whole[1])] as Span)
    .filter(([a, b]) => b > a)
    .sort((u, v) => u[0] - v[0]);
  const out: Span[] = [];
  let at = whole[0];
  for (const [a, b] of cuts) {
    if (a > at) out.push([at, a]);
    at = Math.max(at, b);
  }
  if (at < whole[1]) out.push([at, whole[1]]);
  return out;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function unit(v: Vec3): Vec3 {
  const l = Math.sqrt(dot(v, v));
  return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0];
}

/** A flat polygon's normal by Newell's sum (the direction it is counterclockwise around). */
export function normalOf(points: readonly Vec3[]): Vec3 {
  const n: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return unit(n);
}

/** Every face of a structure, rooms first (each its floor, ceiling and walls), then solids. */
export function facesOf(structure: Structure): Face[] {
  const { sectors } = structure;
  const polygons = splitPolygons(sectors);
  // Each directed edge (a → b) of every room, by its ends: a neighbor across it has the same edge, b → a.
  const edges = new Map<string, number[]>();
  polygons.forEach((poly, s) =>
    poly.forEach((a, i) => {
      const k = `${key2(a)}>${key2(poly[(i + 1) % poly.length]!)}`;
      edges.set(k, [...(edges.get(k) ?? []), s]);
    }),
  );
  const top = (s: Sector) => s.ceil;

  // The walls' spans, edge by edge; and the heights each upright line (a corner on the ground) is split at.
  interface Wall {
    s: number;
    a: Point;
    b: Point;
    spans: { span: Span; surface: string }[];
  }
  const walls: Wall[] = [];
  const heights = new Map<string, Set<number>>();
  const mark = (p: Point, y: number) => {
    const k = key2(p);
    if (!heights.has(k)) heights.set(k, new Set());
    heights.get(k)!.add(y);
  };
  polygons.forEach((poly, s) => {
    const S = sectors[s]!;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]!;
      const across = edges.get(`${key2(b)}>${key2(a)}`) ?? [];
      const open: Span[] = across
        .map((n) => {
          const N = sectors[n]!;
          return [Math.max(S.floor, N.floor), S.sky && N.sky ? Math.max(top(S), top(N)) : Math.min(top(S), top(N))] as Span;
        })
        .filter(([lo, hi]) => hi > lo);
      const pieces = subtract([S.floor, top(S)], open);
      const lowest = Math.min(...open.map((o) => o[0]));
      const highest = Math.max(...open.map((o) => o[1]));
      const spans = pieces.map((span) => ({
        span,
        surface: !open.length
          ? S.surfaces.walls
          : span[1] <= lowest
            ? S.surfaces.lower
            : span[0] >= highest
              ? S.surfaces.upper
              : S.surfaces.walls,
      }));
      for (const { span } of spans) {
        mark(a, span[0]);
        mark(a, span[1]);
        mark(b, span[0]);
        mark(b, span[1]);
      }
      if (spans.length) walls.push({ s, a, b, spans });
    });
  });

  const faces: Face[] = [];
  polygons.forEach((poly, s) => {
    const S = sectors[s]!;
    if (S.mover?.kind !== 'lift')
      faces.push({
        points: [...poly].reverse().map(([x, z]) => [x, S.floor, z] as Vec3),
        normal: [0, 1, 0],
        surface: S.surfaces.floor,
        kind: 'floor',
        owner: S.name,
      });
    if (!S.sky && S.mover?.kind !== 'door')
      faces.push({
        points: poly.map(([x, z]) => [x, S.ceil, z] as Vec3),
        normal: [0, -1, 0],
        surface: S.surfaces.ceil,
        kind: 'ceil',
        owner: S.name,
      });
  });
  // Each wall's span: its bottom edge a → b, up b's side through every height that line is split at, its top edge
  // back, and down a's side.
  for (const { s, a, b, spans } of walls) {
    const S = sectors[s]!;
    const n = unit([-(b[1] - a[1]), 0, b[0] - a[0]]);
    const at = (p: Point) => [...(heights.get(key2(p)) ?? [])].sort((u, v) => u - v);
    for (const { span, surface } of spans) {
      const [lo, hi] = span;
      const up = at(b).filter((y) => y > lo && y < hi);
      const down = at(a)
        .filter((y) => y > lo && y < hi)
        .reverse();
      faces.push({
        points: [
          [a[0], lo, a[1]],
          [b[0], lo, b[1]],
          ...up.map((y) => [b[0], y, b[1]] as Vec3),
          [b[0], hi, b[1]],
          [a[0], hi, a[1]],
          ...down.map((y) => [a[0], y, a[1]] as Vec3),
        ],
        normal: n,
        surface,
        kind: 'wall',
        owner: S.name,
      });
    }
  }
  for (const solid of structure.solids) faces.push(...solidFaces(solid));
  return faces;
}

/** A solid's faces, seen from outside it: its top, its underside, its sides. */
function solidFaces(solid: Solid): Face[] {
  const { points, bottom, tops } = solid;
  const out: Face[] = [];
  const topPoints = [...points.keys()].reverse().map((i) => [points[i]![0], tops[i]!, points[i]![1]] as Vec3);
  out.push({ points: topPoints, normal: normalOf(topPoints), surface: solid.top, kind: 'solid', owner: solid.name });
  out.push({
    points: points.map(([x, z]) => [x, bottom, z] as Vec3),
    normal: [0, -1, 0],
    surface: solid.under,
    kind: 'solid',
    owner: solid.name,
  });
  points.forEach((a, i) => {
    const j = (i + 1) % points.length;
    const b = points[j]!;
    const quad: Vec3[] = [
      [b[0], bottom, b[1]],
      [a[0], bottom, a[1]],
      [a[0], tops[i]!, a[1]],
      [b[0], tops[j]!, b[1]],
    ];
    out.push({
      points: quad,
      normal: unit([b[1] - a[1], 0, -(b[0] - a[0])]),
      surface: solid.sides,
      kind: 'solid',
      owner: solid.name,
    });
  });
  return out;
}

/**
 * A flat polygon as triangles, by ear clipping in the plane it mostly faces: each triangle counterclockwise seen from
 * its front, as the polygon is. A corner in a straight line with its neighbors is never an ear, but it is a corner of
 * the triangles round it (so a neighbor's edge that ends there meets an edge, not the middle of a triangle).
 */
export function triangulate(points: readonly Vec3[], normal: Vec3): [number, number, number][] {
  const n = points.length;
  if (n < 3) return [];
  // Into 2D, dropping the axis the normal is most along, so that the polygon keeps its turn (counterclockwise).
  const ax = Math.abs(normal[0]);
  const ay = Math.abs(normal[1]);
  const az = Math.abs(normal[2]);
  const flat: Point[] = points.map((p) => (ax >= ay && ax >= az ? [p[1], p[2]] : ay >= az ? [p[2], p[0]] : [p[0], p[1]]));
  const flip = (ax >= ay && ax >= az ? normal[0] : ay >= az ? normal[1] : normal[2]) < 0;
  const area2 = (p: Point, q: Point, r: Point) => {
    const v = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    return flip ? -v : v;
  };
  const inside = (p: Point, a: Point, b: Point, c: Point) => area2(a, b, p) >= 0 && area2(b, c, p) >= 0 && area2(c, a, p) >= 0;
  const left = [...points.keys()];
  const out: [number, number, number][] = [];
  let guard = 0;
  while (left.length > 3 && guard++ < n * n) {
    let clipped = false;
    for (let k = 0; k < left.length; k++) {
      const i = left[(k + left.length - 1) % left.length]!;
      const j = left[k]!;
      const l = left[(k + 1) % left.length]!;
      const [a, b, c] = [flat[i]!, flat[j]!, flat[l]!];
      if (area2(a, b, c) <= EPSILON * EPSILON) continue;
      let empty = true;
      for (const m of left) {
        if (m === i || m === j || m === l) continue;
        const p = flat[m]!;
        if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === c[0] && p[1] === c[1])) continue;
        if (inside(p, a, b, c)) {
          empty = false;
          break;
        }
      }
      if (!empty) continue;
      out.push([i, j, l]);
      left.splice(k, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (left.length === 3) {
    const [i, j, l] = left as [number, number, number];
    if (area2(flat[i]!, flat[j]!, flat[l]!) > EPSILON * EPSILON) out.push([i, j, l]);
  }
  return out;
}

/** Whether a polygon's points go counterclockwise seen from above (for a test's sake). */
export const isCounterclockwise = (points: readonly Point[]) => doubledArea(points) > 0;

export { cross, dot, sub, unit };
