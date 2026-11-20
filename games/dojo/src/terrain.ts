import { quat, sinCosDegrees, type Vec3 } from '@manifold/common';
import { CHARACTER_SHAPE, characterParts } from '@manifold/character';
import { stateHash, World, type PlayerInput, type Shape } from '@manifold/core';

/**
 * THE TERRAIN'S MEASURES (the forest's F0a, decision 0032): height fields made the same everywhere, and a world
 * on one that every browser must step to the same hash. Measures, not the forest's terrain: its format and its
 * generator are F1's choice, from these numbers. Only the engine's arithmetic (no `sin`, no `pow`): the heights
 * are part of the world, so they must be the same bits in Node and in every browser.
 */

export type Field = Extract<Shape, { kind: 'heightfield' }>;

/**
 * A field of `cells` × `cells` square cells over `size` m, centered on its body, its height at each corner
 * `h(x, z)` (in meters, from the body's center).
 */
export function fieldFrom(cells: number, size: number, h: (x: number, z: number) => number, fixEdges = false): Field {
  const heights: number[] = [];
  for (let i = 0; i <= cells; i++)
    for (let j = 0; j <= cells; j++) heights.push(h(-size / 2 + (j * size) / cells, -size / 2 + (i * size) / cells));
  return { kind: 'heightfield', cols: cells, rows: cells, heights, size: [size, 1, size], ...(fixEdges ? { fixEdges } : {}) };
}

/** A number in [0, 1) for a corner of an integer lattice, from a seed: integer arithmetic only. */
function lattice(seed: number, i: number, j: number): number {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise in [0, 1): the lattice's corners, blended smoothly (3t² − 2t³) inside each square of 1 × 1. */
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

/** Hills: two octaves of noise, 16 m and 5 m across, up to 4 m and 1 m high, and nothing to hold a sense of up. */
export const hills = (seed: number) => (x: number, z: number) => 4 * noise(seed, x / 16, z / 16) + noise(seed + 1, x / 5, z / 5);

/** The probe: 64 m of hills in cells of 1 m, ten things dropped on it, a character walking a square over it for ten seconds. */
export const TERRAIN_PROBE = { seed: 7, cells: 64, size: 64, steps: 600 } as const;

/** What player 1 asks for at step `n` of the probe: a square, a side every 2.5 s, a jump every 1.5 s. */
function walk(n: number): PlayerInput {
  const sides: Vec3[] = [
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1],
  ];
  return { move: sides[Math.floor(n / 150) % 4]!, ...(n % 90 < 10 ? { jump: true } : {}) };
}

/**
 * THE PROBE'S WORLD, stepped to its end: its hash (8 hex digits), with or without the field's edges fixed. The
 * page "La misma huella" steps it in the reader's browser, and the browser tests compare it with Node's.
 */
export function terrainProbe(fixEdges: boolean): string {
  const { seed, cells, size, steps } = TERRAIN_PROBE;
  const h = hills(seed);
  const world = new World({ seed: 1 });
  world.createEntity({
    transform: { position: [0, 0, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: fieldFrom(cells, size, h, fixEdges) },
    appearance: { shape: 'field', size: [size, 1, size], color: 0x6f8f4e },
  });
  for (let k = 0; k < 10; k++) {
    const x = -20 + 40 * lattice(seed, k, 100);
    const z = -20 + 40 * lattice(seed, k, 200);
    world.createEntity({
      transform: { position: [x, h(x, z) + 3 + k * 0.5, z], rotation: quat.identity() },
      body: { type: 'dynamic', shape: k % 2 ? { kind: 'box', halfExtents: [0.3, 0.3, 0.3] } : { kind: 'ball', radius: 0.3 } },
    });
  }
  const parts = characterParts({ player: 1, facing: [0, 0, -1], color: 0x93d9c9 });
  world.createEntity({
    transform: { position: [0, h(0, 0) + 1.5, 0], rotation: quat.identity() },
    body: parts.body,
    character: parts.character,
  });
  let last: PlayerInput = {};
  for (let n = 0; n < steps; n++) {
    const input = walk(n);
    world.inputs.set(1, input);
    world.lastInputs.set(1, last);
    world.step();
    last = input;
  }
  const hash = stateHash(world).toString(16).padStart(8, '0');
  world.dispose();
  return hash;
}

/** Which way the character goes on a slope (F0b): up it, down it, or across it, level. */
export type Way = 'up' | 'down' | 'across';

/** What a walk on a slope measured (F0b). */
export interface SlopeWalk {
  /** The speed asked for (m/s: walking's or running's). */
  asked: number;
  /** The speed got, over the ground's plan (m/s), and along its surface. */
  got: number;
  along: number;
  /** The steps it was not on the ground, of those measured; and how high its feet rose off the surface at most (m). */
  airborne: number;
  gap: number;
}

/** The slopes F0b measures (degrees): gentle, a hill's, steep, and nearly the steepest it stands on (30°). */
export const SLOPES = [5, 10, 20, 28] as const;

/**
 * A WALK ON A SLOPE (the forest's F0b, decision 0032's piece 4, with 5a's measures): the games' character on a
 * plane rising `degrees` along +X, made a height field of 64 × 64 cells of 1 m with its edges fixed (F0a's
 * finding) or as they come (`unfixed`), or, to compare, one box turned as much (`ramp`). Set down and still for half a second, then asked to
 * go `way` for two and a half seconds, walking or running; measured over the last second and a half: its
 * speed over the plan and along the surface, the steps it was off the ground, and how high its feet rose off
 * the surface (a sphere of radius r resting on a plane of slope θ has its center r / cos θ above it).
 */
export function slopeWalk(degrees: number, way: Way, run: boolean, ground: 'field' | 'unfixed' | 'ramp'): SlopeWalk {
  const [s, c] = sinCosDegrees(degrees);
  const rise = s / c;
  const surface = (x: number) => rise * x;
  const world = new World({ seed: 1 });
  if (ground !== 'ramp')
    world.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: fieldFrom(64, 64, surface, ground === 'field') },
    });
  else {
    // Turned about +Z by θ (+X rises), its top through the origin: its center half its thickness below, along its normal.
    const [hs, hc] = sinCosDegrees(degrees / 2);
    world.createEntity({
      transform: { position: [0.5 * s, -0.5 * c, 0], rotation: [0, 0, hs, hc] },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [40, 0.5, 40] } },
    });
  }
  const direction: Vec3 = way === 'up' ? [1, 0, 0] : way === 'down' ? [-1, 0, 0] : [0, 0, 1];
  const start: Vec3 = way === 'up' ? [-16, 0, 0] : way === 'down' ? [16, 0, 0] : [0, 0, -14];
  const { halfHeight, radius } = CHARACTER_SHAPE;
  const lift = halfHeight + radius / c;
  const parts = characterParts({ player: 1, facing: direction, color: 0x93d9c9 });
  const e = world.createEntity({
    transform: { position: [start[0], surface(start[0]) + lift + 0.05, start[2]], rotation: quat.identity() },
    body: parts.body,
    character: parts.character,
  });
  const input: PlayerInput = { move: direction, ...(run ? { run: true } : {}) };
  let airborne = 0;
  let gap = 0;
  let from: Vec3 = [0, 0, 0];
  for (let n = 0; n < 180; n++) {
    world.inputs.set(1, n < 30 ? {} : input);
    world.lastInputs.set(1, n < 31 ? {} : input);
    world.step();
    const p = e.transform!.position;
    if (n === 89) from = [...p];
    if (n >= 90) {
      if (!e.character!.grounded) airborne++;
      gap = Math.max(gap, p[1] - lift - surface(p[0]));
    }
  }
  const to = e.transform!.position;
  const seconds = 90 / 60;
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const movement = e.character!.movement.walk;
  const result = {
    asked: run ? movement.run : movement.speed,
    got: (d[0] * direction[0] + d[2] * direction[2]) / seconds,
    along: Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) / seconds,
    airborne,
    gap,
  };
  world.dispose();
  return result;
}

/**
 * A WALK OVER HILLS (F0b): the probe's hills (up to 5 m high, 16 m and 5 m across), crossed in a straight line for
 * four seconds from its west edge, walking or running, with the field's edges fixed or not: the steps the
 * character was off the ground (over a crest it may leave it, as a body thrown would; at a cell's edge it should
 * not), and the most in a row.
 */
export function hillsWalk(run: boolean, fixEdges: boolean): { airborne: number; longest: number } {
  const h = hills(TERRAIN_PROBE.seed);
  const world = new World({ seed: 1 });
  world.createEntity({
    transform: { position: [0, 0, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: fieldFrom(64, 64, h, fixEdges) },
  });
  const parts = characterParts({ player: 1, facing: [1, 0, 0], color: 0x93d9c9 });
  const e = world.createEntity({
    transform: { position: [-30, h(-30, 3) + 1.2, 3], rotation: quat.identity() },
    body: parts.body,
    character: parts.character,
  });
  const input: PlayerInput = { move: [1, 0, 0], ...(run ? { run: true } : {}) };
  let airborne = 0;
  let longest = 0;
  let row = 0;
  for (let n = 0; n < 270; n++) {
    world.inputs.set(1, n < 30 ? {} : input);
    world.lastInputs.set(1, n < 31 ? {} : input);
    world.step();
    if (n < 30) continue;
    row = e.character!.grounded ? 0 : row + 1;
    if (row) airborne++;
    longest = Math.max(longest, row);
  }
  world.dispose();
  return { airborne, longest };
}
