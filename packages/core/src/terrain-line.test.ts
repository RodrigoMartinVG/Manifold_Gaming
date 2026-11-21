import { beforeAll, describe, expect, test } from 'vitest';
import { levelOfWorld } from './building';
import { buildLevel, LEVEL_FORMAT, levelFromText, levelToText } from './level';
import { initPhysics } from './physics';
import { heightAt, type TerrainLayout } from './terrain';
import { World } from './world';

beforeAll(initPhysics);

/** A small terrain of the generator's: 64 m in cells of 2 m, hills and a flat place. */
const HILLS: TerrainLayout = {
  cells: 32,
  size: 64,
  seed: 3,
  octaves: [{ across: 16, height: 3 }],
  flats: [{ at: [0, 0], radius: 6, height: 2, blend: 6 }],
};
const TERRAINS = { hills: HILLS };
const TEXT = `# Manifold level 11\ntitle Hills\nterrain hills  0 0 0  name ground\nbox  0 3 0  0.5 0.5 0.5\n`;

/** THE `terrain` LINE (format 11, the forest's F2b, decision 0034): read, written back, built as a height field naming its heights. */
describe('the terrain line (format 11)', () => {
  test('read and written back as it was: the layout’s name and its middle, never the heights', () => {
    expect(LEVEL_FORMAT).toBeGreaterThanOrEqual(11);
    const level = levelFromText(TEXT, { terrains: TERRAINS });
    expect(level.terrains).toEqual([{ name: 'ground', layout: 'hills', center: [0, 0, 0] }]);
    expect(levelToText(level)).toContain('terrain hills  0 0 0  name ground');
    expect(levelToText(level).length).toBeLessThan(200);
  });

  test('refused before format 11, and a layout the game does not have, with its line', () => {
    expect(() => levelFromText(TEXT.replace('level 11', 'level 10'))).toThrow(/line 3/);
    expect(() => levelFromText(TEXT.replace('terrain hills', 'terrain dunes'), { terrains: TERRAINS })).toThrow(/line 3.*dunes/);
  });

  test('built first, as one body naming its heights’ resource, its edges fixed; the world written back has the same line', () => {
    const world = new World({ seed: 1 }).attach({ terrains: TERRAINS });
    buildLevel(world, levelFromText(TEXT, { terrains: TERRAINS }));
    const ground = world.named('ground')!;
    // Built before the box, though the box is a line of its own: the ground first.
    expect(ground.id).toBeLessThan([...world.with('body')].find((e) => e !== ground)!.id);
    const shape = ground.body!.shape;
    expect(shape).toMatchObject({ kind: 'heightfield', cols: 32, rows: 32, size: [64, 1, 64], fixEdges: true });
    expect(
      shape.kind === 'heightfield' && typeof shape.heights === 'string' && world.resourceOf(shape.heights).numbers.length,
    ).toBe(33 * 33);
    world.step();
    // The ground is where the layout says, under the box's corner.
    expect(world.castRay([10, 20, 10], [0, -1, 0], 40)!.point[1]).toBeCloseTo(heightAt(HILLS, 10, 10), 1);
    expect(levelToText(levelOfWorld(world))).toContain('terrain hills  0 0 0  name ground');
    world.dispose();
  });
});
