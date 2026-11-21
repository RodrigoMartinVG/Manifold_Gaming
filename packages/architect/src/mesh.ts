import type { Vec3 } from '@manifold/common';
import { addResourceMaker, type PlainData } from '@manifold/core';
import { facesOf, triangulate, type Face } from './faces';
import { readStructure, type Structure } from './map';

/**
 * A STRUCTURE AS ONE MESH OF TRIANGLES (the shooter's S1): every face's triangles, their corners shared where faces
 * meet (so the physics knows which triangles are neighbors, and nothing catches on a seam). The numbers of the
 * engine's mesh (`kind: 'mesh'`): how many corners, how many triangles, each corner's x y z, each triangle's three
 * corners (counterclockwise from the air: the side the physics keeps bodies on).
 */
export interface Triangles {
  readonly corners: readonly Vec3[];
  readonly triangles: readonly (readonly [number, number, number])[];
}

/** A corner's key, to the tenth of a millimeter (faces that meet share their corners exactly: they are snapped). */
const cornerKey = (p: Vec3) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)},${Math.round(p[2] * 1e4)}`;

/**
 * These faces as one mesh, corners shared: the rooms' among themselves (their air is one space, its walls and floors
 * meet edge to edge), each solid's among its own (a closed piece; a pillar standing on a floor touches it, it does not
 * become part of it, so every edge has two triangles, one each way).
 */
export function trianglesOf(faces: readonly Face[]): Triangles {
  const corners: Vec3[] = [];
  const index = new Map<string, number>();
  const cornerOf = (p: Vec3, group: string) => {
    const k = `${group}:${cornerKey(p)}`;
    let i = index.get(k);
    if (i === undefined) {
      i = corners.length;
      corners.push(p);
      index.set(k, i);
    }
    return i;
  };
  const triangles: [number, number, number][] = [];
  for (const face of faces) {
    const group = face.kind === 'solid' ? face.owner : '';
    for (const [a, b, c] of triangulate(face.points, face.normal))
      triangles.push([cornerOf(face.points[a]!, group), cornerOf(face.points[b]!, group), cornerOf(face.points[c]!, group)]);
  }
  return { corners, triangles };
}

/** A mesh as the engine's numbers: [corners, triangles, x y z…, i j k…]. */
export function meshNumbers({ corners, triangles }: Triangles): Float32Array {
  const out = new Float32Array(2 + corners.length * 3 + triangles.length * 3);
  out[0] = corners.length;
  out[1] = triangles.length;
  corners.forEach((p, i) => out.set(p, 2 + i * 3));
  const base = 2 + corners.length * 3;
  triangles.forEach((t, i) => out.set(t, base + i * 3));
  return out;
}

/**
 * THE KIND OF RESOURCE a structure is (`architect.structure`): its recipe the lines a level writes between its
 * `structure` and `end` (`{ lines }`), its numbers the mesh of every face. A level's structure is one body that never
 * moves, in the hash as a name.
 */
export const STRUCTURE_RESOURCE = 'architect.structure';

/** A structure's lines, as the recipe says them. */
export function structureOf(params: PlainData): Structure {
  const lines = (params as { lines?: unknown }).lines;
  if (!Array.isArray(lines) || lines.some((l) => typeof l !== 'string'))
    throw new Error('a structure’s recipe is its lines: `{ lines: string[] }`');
  return readStructure(lines as string[]);
}

addResourceMaker(STRUCTURE_RESOURCE, (params) => meshNumbers(trianglesOf(facesOf(structureOf(params)))));
