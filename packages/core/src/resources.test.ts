import { beforeAll, describe, expect, test } from 'vitest';
import { quat } from '@manifold/common';
import { stateHash } from './hash';
import { initPhysics, RapierPhysics } from './physics';
import { heightAt, sampleHeights, terrainHeights, terrainRecipe, type TerrainLayout } from './terrain';
import type { Shape } from './types';
import { World } from './world';

beforeAll(initPhysics);

/** A valley of 500 m in cells of 1 m: hills, a flat place, a creek, a rim. */
const VALLEY: TerrainLayout = {
  cells: 500,
  size: 500,
  seed: 7,
  octaves: [
    { across: 80, height: 10 },
    { across: 16, height: 2 },
  ],
  flats: [{ at: [0, 0], radius: 20, height: 4, blend: 15 }],
  creeks: [
    {
      points: [
        [0, -240],
        [10, -60],
        [-5, 0],
        [0, 240],
      ],
      width: 4,
      depth: 1.5,
    },
  ],
  rim: { from: 180, height: 40 },
};

const fieldOf = (world: World, layout: TerrainLayout): Shape => ({
  kind: 'heightfield',
  cols: layout.cells,
  rows: layout.cells,
  heights: world.resource(terrainRecipe(layout)),
  size: [layout.size, 1, layout.size],
  fixEdges: true,
});

/**
 * RESOURCES BY REFERENCE (stage R3, the forest's F2, decision 0034), and the terrain's generator: what is large and
 * never changes kept once, named by its hash; the entity, the hash and the snapshots keep the name.
 */
describe('resources by reference, and the terrain’s generator (R3, F2)', () => {
  test('the generator: its octaves, a flat place flat, a creek lower along its curve, the rim higher at the edge; the same bits twice', () => {
    const a = terrainHeights(VALLEY);
    expect(a.length).toBe(501 * 501);
    expect(terrainHeights(VALLEY)).toEqual(a);
    // Flat within its radius (no creek there: it runs 5 m to the west of the middle), at its height.
    expect(heightAt(VALLEY, 10, 10)).toBe(4);
    // The creek's middle lower than 3 m off it, on the same line across.
    expect(heightAt(VALLEY, 10, -60)).toBeLessThan(heightAt(VALLEY, 13, -60) - 0.5);
    // The rim: at the edge's middle, higher than anywhere inside it by about its height.
    expect(heightAt(VALLEY, 249, 0) - heightAt(VALLEY, 150, 0)).toBeGreaterThan(25);
    // Between corners, the field read bilinearly; at a corner, exactly the corner.
    expect(sampleHeights(a, 500, 500, -250 + 37, -250 + 81)).toBe(a[81 * 501 + 37]);
    expect(Math.abs(sampleHeights(a, 500, 500, 30.5, 40.25) - heightAt(VALLEY, 30.5, 40.25))).toBeLessThan(0.05);
  });

  test('the same recipe, the same resource, kept once; another seed, another name', () => {
    const world = new World({ seed: 1 });
    const name = world.resource(terrainRecipe(VALLEY));
    expect(name).toMatch(/^terrain\.[0-9a-f]{8}$/);
    expect(world.resource(terrainRecipe({ ...VALLEY }))).toBe(name);
    expect(world.resourceOf(name).numbers).toEqual(terrainHeights(VALLEY));
    expect(world.resource(terrainRecipe({ ...VALLEY, seed: 8 }))).not.toBe(name);
    expect(() => world.resourceOf('terrain.00000000')).toThrow(/no resource/);
    world.dispose();
  });

  test('a height field naming its resource: the physics given the numbers, the entity keeping the name; the physics refuses a name', () => {
    const world = new World({ seed: 1 });
    const ground = world.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: fieldOf(world, VALLEY) },
    });
    world.step();
    const shape = ground.body!.shape as Extract<Shape, { kind: 'heightfield' }>;
    expect(typeof shape.heights).toBe('string');
    for (const [x, z] of [
      [10, 10],
      [-120.3, 77.7],
      [200, -210],
    ] as const) {
      const hit = world.castRay([x, 200, z], [0, -1, 0], 400)!;
      expect(hit.entity).toBe(ground.id);
      // The physics' two triangles a cell, against the corners read bilinearly: within a few centimeters on these slopes.
      expect(
        Math.abs(hit.point[1] - sampleHeights(world.resourceOf(shape.heights as string).numbers, 500, 500, x, z)),
      ).toBeLessThan(0.1);
    }
    const physics = new RapierPhysics([0, -9.81, 0], 1 / 60);
    expect(() => physics.addBody({ type: 'fixed', shape }, { position: [0, 0, 0], rotation: quat.identity() })).toThrow(
      /core gives it the numbers/,
    );
    world.dispose();
  });

  test('the hash with a valley by reference costs a reference’s, and another valley hashes otherwise', () => {
    const inline = new World({ seed: 1 });
    inline.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: {
        type: 'fixed',
        shape: {
          ...(fieldOf(inline, VALLEY) as Extract<Shape, { kind: 'heightfield' }>),
          heights: Array.from(terrainHeights(VALLEY)),
        },
      },
    });
    const named = new World({ seed: 1 });
    named.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: fieldOf(named, VALLEY) },
    });
    const other = new World({ seed: 1 });
    other.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: fieldOf(other, { ...VALLEY, seed: 9 }) },
    });
    const timed = (w: World) => {
      const start = performance.now();
      for (let i = 0; i < 5; i++) stateHash(w);
      return (performance.now() - start) / 5;
    };
    expect(timed(named)).toBeLessThan(timed(inline) / 10);
    expect(stateHash(named)).not.toBe(stateHash(other));
    for (const w of [inline, named, other]) w.dispose();
  });

  test('a snapshot carries the recipe, not the numbers; restored, the resource is made again and the world goes on to the same hash', () => {
    const world = new World({ seed: 1 });
    world.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: fieldOf(world, VALLEY) },
    });
    world.createEntity({
      transform: { position: [30, heightAt(VALLEY, 30, 30) + 2, 30], rotation: quat.identity() },
      body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.3 } },
    });
    for (let i = 0; i < 30; i++) world.step();
    const s = world.snapshot();
    // Its entities and resources as text: the recipe and the name, a few kilobytes, not the 251,001 heights.
    expect(JSON.stringify({ entities: s.entities, resources: s.resources }).length).toBeLessThan(10_000);
    const restored = World.restore(s);
    for (let i = 0; i < 60; i++) [world, restored].forEach((w) => w.step());
    expect(stateHash(restored)).toBe(stateHash(world));
    // A recipe that no longer makes what it named is refused.
    const tampered = { ...s, resources: s.resources!.map((r) => ({ ...r, name: 'terrain.00000000' })) };
    expect(() => World.restore(tampered)).toThrow(/made again/);
    for (const w of [world, restored]) w.dispose();
  });
});
