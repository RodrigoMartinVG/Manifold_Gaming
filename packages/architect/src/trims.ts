import type { Vec3 } from '@manifold/common';
import type { Face } from './faces';
import type { Structure } from './map';

/**
 * THE TRIMS (the forge's S2, decision 0038): what a builder adds where surfaces meet, drawn and lit, never collided
 * with (a hand's width of moulding: the mesh that collides stays the rooms' and the solids'). Along the foot of every
 * wall that stands on its room's floor, a skirting; under every ceiling, a cornice. Each a strip along its wall,
 * standing `depth` into the room, `height` tall: its front, its top (or underside), its two ends.
 */
export const TRIM = {
  skirting: { height: 0.14, depth: 0.025, surface: 'trim' },
  cornice: { height: 0.12, depth: 0.035, surface: 'trim' },
  /** A wall shorter than this gets none (a step's riser, a sill's face). */
  least: 1.2,
} as const;

/** A strip along a wall's edge from `a` to `b` (on the ground), from `y0` to `y1`, `depth` out along `n` (the wall's normal). */
function strip(
  a: Vec3,
  b: Vec3,
  y0: number,
  y1: number,
  depth: number,
  n: Vec3,
  surface: string,
  owner: string,
  under: boolean,
): Face[] {
  const out = (p: Vec3, y: number, k: number): Vec3 => [p[0] + n[0] * k, y, p[2] + n[2] * k];
  const front: Vec3[] = [out(a, y0, depth), out(b, y0, depth), out(b, y1, depth), out(a, y1, depth)];
  // Its top (a skirting's) or its underside (a cornice's): from the wall out to its front.
  const lid: Vec3[] = under
    ? [out(a, y0, 0), out(b, y0, 0), out(b, y0, depth), out(a, y0, depth)]
    : [out(a, y1, depth), out(b, y1, depth), out(b, y1, 0), out(a, y1, 0)];
  const along: Vec3 = [b[0] - a[0], 0, b[2] - a[2]];
  const len = Math.sqrt(along[0] * along[0] + along[2] * along[2]) || 1;
  const t: Vec3 = [along[0] / len, 0, along[2] / len];
  const faces: Face[] = [
    { points: front, normal: n, surface, kind: 'solid', owner },
    { points: lid, normal: under ? [0, -1, 0] : [0, 1, 0], surface, kind: 'solid', owner },
    // Its ends, where a wall stops (a doorway's side, a corner that stands out).
    {
      points: [out(a, y0, 0), out(a, y0, depth), out(a, y1, depth), out(a, y1, 0)],
      normal: [-t[0], 0, -t[2]],
      surface,
      kind: 'solid',
      owner,
    },
    { points: [out(b, y0, depth), out(b, y0, 0), out(b, y1, 0), out(b, y1, depth)], normal: t, surface, kind: 'solid', owner },
  ];
  return faces;
}

/** A structure's trims: a skirting at the foot of each wall that stands on its room's floor, a cornice under each ceiling. */
export function trimsOf(structure: Structure, faces: readonly Face[]): Face[] {
  const rooms = new Map(structure.sectors.map((s) => [s.name, s]));
  const out: Face[] = [];
  for (const f of faces) {
    if (f.kind !== 'wall') continue;
    const room = rooms.get(f.owner);
    if (!room || room.mover) continue;
    const ys = f.points.map((p) => p[1]);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    if (hi - lo < TRIM.least) continue;
    // The wall's bottom edge (its first two corners: a → b, as faces.ts makes a wall).
    const [a, b] = f.points as [Vec3, Vec3];
    if (lo === room.floor)
      out.push(
        ...strip(
          a,
          b,
          lo,
          lo + TRIM.skirting.height,
          TRIM.skirting.depth,
          f.normal,
          TRIM.skirting.surface,
          `${f.owner}.trim`,
          false,
        ),
      );
    if (!room.sky && hi === room.ceil)
      out.push(
        ...strip(a, b, hi - TRIM.cornice.height, hi, TRIM.cornice.depth, f.normal, TRIM.cornice.surface, `${f.owner}.trim`, true),
      );
  }
  return out;
}

/** What is drawn of a structure: its faces (those that collide), then its trims. The light is worked out on the same list. */
export function drawnFaces(structure: Structure, faces: readonly Face[]): Face[] {
  return [...faces, ...trimsOf(structure, faces)];
}
