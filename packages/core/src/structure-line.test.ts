import { beforeAll, describe, expect, test } from 'vitest';
import { quat } from '@manifold/common';
import { levelOfWorld } from './building';
import { buildLevel, LEVEL_FORMAT, levelFromText, levelToText } from './level';
import { initPhysics } from './physics';
import { addResourceMaker } from './resources';
import { NO_INPUT } from './input';
import type { PlainData } from './types';
import { World } from './world';

beforeAll(initPhysics);

/**
 * A toy library's structure, for the engine's sake (the architect is a library: the core cannot read it): each line
 * `room x0 z0 x1 z1 floor ceil`, a closed box of air seen from inside, its twelve triangles counterclockwise toward it.
 */
addResourceMaker('toy.rooms', (params: PlainData) => {
  const lines = (params as { lines: string[] }).lines;
  const out: number[] = [];
  const corners: number[] = [];
  const triangles: number[] = [];
  for (const line of lines) {
    const [, x0, z0, x1, z1, y0, y1] = line.split(' ').map(Number) as number[];
    const base = corners.length / 3;
    for (const [x, y, z] of [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y0, z1],
      [x0, y0, z1],
      [x0, y1, z0],
      [x1, y1, z0],
      [x1, y1, z1],
      [x0, y1, z1],
    ])
      corners.push(x!, y!, z!);
    // Seen from inside: the floor's front up, the ceiling's down, each wall's toward the middle.
    const quads = [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ];
    for (const [a, b, c, d] of quads) triangles.push(base + a!, base + b!, base + c!, base + a!, base + c!, base + d!);
  }
  out.push(corners.length / 3, triangles.length / 3, ...corners, ...triangles);
  return Float32Array.from(out);
});

const TEXT = [
  '# Manifold level 12',
  'title A room',
  'structure toy.rooms  0 0 0  name hold',
  '# its one room, 10 by 6 m, 4 m high',
  'room -5 -3 5 3 0 4   # a comment, not kept',
  'end',
  'box  0 2 0  0.3 0.3 0.3  dynamic',
  '',
].join('\n');

/** THE `structure` LINE (format 12, the shooter's S1, decision 0038): a library's lines kept, built as a mesh naming them. */
describe('the structure line (format 12) and the mesh it builds', () => {
  test('read and written back: its kind, its place, its lines as written less their comments', () => {
    expect(LEVEL_FORMAT).toBe(12);
    const level = levelFromText(TEXT);
    expect(level.structures).toEqual([{ name: 'hold', kind: 'toy.rooms', center: [0, 0, 0], lines: ['room -5 -3 5 3 0 4'] }]);
    const written = levelToText(level);
    expect(written).toContain('structure toy.rooms  0 0 0  name hold\nroom -5 -3 5 3 0 4\nend');
    expect(levelToText(levelFromText(written))).toBe(written);
  });

  test('refused before format 12, without its end, with no lines, or with a kind that is no library’s, each with its line', () => {
    expect(() => levelFromText(TEXT.replace('level 12', 'level 11'))).toThrow(/line 3/);
    expect(() => levelFromText(TEXT.replace('end\n', ''))).toThrow(/line 3.*does not end/);
    expect(() => levelFromText(TEXT.replace('room -5 -3 5 3 0 4   # a comment, not kept\n', ''))).toThrow(
      /a structure with no lines/,
    );
    expect(() => levelFromText(TEXT.replace('toy.rooms', 'rooms'))).toThrow(/line 3.*not a library's kind/);
  });

  test('one body that never moves, its mesh named by its lines: what falls in it lands on its floor, a ray finds its walls', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText(TEXT));
    const hold = world.named('hold')!;
    const shape = hold.body!.shape;
    expect(shape.kind).toBe('mesh');
    expect(shape.kind === 'mesh' && typeof shape.triangles === 'string' && shape.triangles.startsWith('toy.rooms.')).toBe(true);
    for (let i = 0; i < 120; i++) world.step();
    const crate = [...world.with('body')].find((e) => e.body!.type === 'dynamic')!;
    expect(crate.transform!.position[1]).toBeCloseTo(0.3, 1);
    // From the middle, east: the wall at 5; up: the ceiling at 4.
    expect(world.castRay([0, 1, 0], [1, 0, 0], 20)!.point[0]).toBeCloseTo(5, 3);
    expect(world.castRay([0, 1, 0], [0, 1, 0], 20)!.point[1]).toBeCloseTo(4, 3);
    expect(levelToText(levelOfWorld(world))).toContain('structure toy.rooms  0 0 0  name hold\nroom -5 -3 5 3 0 4\nend');
    world.dispose();
  });

  test('a character walks on its floor and is stopped by its wall, as by a box’s', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText(TEXT));
    const hero = world.createEntity({
      transform: { position: [0, 0.82, 0], rotation: quat.identity() },
      body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } },
      character: { player: 1 },
    });
    for (let i = 0; i < 240; i++) {
      world.applyInputs(new Map([[1, { ...NO_INPUT, move: [1, 0, 0] as [number, number, number] }]]));
      world.step();
    }
    const [x, y] = hero.transform!.position;
    expect(x).toBeGreaterThan(4.5);
    expect(x).toBeLessThan(5);
    expect(y).toBeCloseTo(0.8, 1);
    world.dispose();
  });
});
