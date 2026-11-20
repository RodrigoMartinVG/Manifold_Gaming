import { beforeAll, describe, expect, test } from 'vitest';
import { quat } from '@manifold/common';
import { component, heightAt, initPhysics, stateHash, terrainRecipe, World } from '@manifold/core';
import { plantTrees, TREE_VARIANTS, TREES, treesIn, treesOf } from './trees';
import { PLACES, VALLEY } from './valley';

beforeAll(initPhysics);

/** THE VALLEY'S TREES (the forest's F3b): planted by the engine's arithmetic, each a trunk in the world, drawn within the floor's budget. */
describe('the valley’s trees (the forest’s F3b)', () => {
  test('each variant within the floor’s budget: near under 1,400 triangles, far under 160; its trunk from its foot up to its crown', () => {
    for (const [name, v] of Object.entries(TREE_VARIANTS)) {
      expect(v.triangles, name).toBeLessThan(1400);
      expect(v.far, name).toBeLessThan(160);
      // Its trunk's box from under the ground (sunk 0.6 m) up to where its crown starts.
      expect(v.trunk.center[1] - v.trunk.half[1]).toBeCloseTo(-0.6, 6);
      expect(v.trunk.center[1] + v.trunk.half[1]).toBeGreaterThan(v.height * 0.45);
    }
  });

  test('where they stand: the same every time, hundreds, none on a flat place, near the creek or on steep ground; more in the old forest', () => {
    const trees = treesOf();
    expect(treesOf()).toEqual(trees);
    expect(trees.length).toBeGreaterThan(400);
    for (const t of trees) {
      for (const f of VALLEY.flats ?? []) expect(Math.hypot(t.at[0] - f.at[0], t.at[2] - f.at[1])).toBeGreaterThan(f.radius);
      expect(t.at[1]).toBe(heightAt(VALLEY, t.at[0], t.at[2]));
    }
    expect(trees.every((t) => Math.hypot(t.at[0] - PLACES.entrance[0], t.at[2] - PLACES.entrance[1]) > 15)).toBe(true);
    const old = trees.filter((t) => t.at[0] < -20 && t.at[2] < 120).length;
    expect(old / trees.length).toBeGreaterThan(0.5);
  });

  test('planted: one entity, its shape the trees’ trunks named by their resource; a trunk where a tree stands; the hash, a name', () => {
    const hashes = [1, 2].map(() => {
      const world = new World({ seed: 1 });
      world.createEntity({
        transform: { position: [0, 0, 0], rotation: quat.identity() },
        body: {
          type: 'fixed',
          shape: {
            kind: 'heightfield',
            cols: 500,
            rows: 500,
            heights: world.resource(terrainRecipe(VALLEY)),
            size: [500, 1, 500],
            fixEdges: true,
          },
        },
      });
      const forest = plantTrees(world);
      const shape = forest.body!.shape;
      expect(shape.kind === 'compound' && typeof shape.parts === 'string').toBe(true);
      const name = (shape as { parts: string }).parts;
      const trees = treesIn(world.resourceOf(name).numbers);
      expect(trees.length).toBe(treesOf().length);
      expect(component(forest, TREES)).toBeDefined();
      // The first tree's foot where it was planted (in 32 bits), its variant's.
      const first = treesOf()[0]!;
      expect(trees[0]!.variant).toBe(first.variant);
      expect(trees[0]!.foot[0]).toBeCloseTo(first.at[0], 4);
      expect(trees[0]!.foot[1]).toBeCloseTo(first.at[1], 3);
      world.step();
      // A ray down beside its foot, inside its trunk's box, hits the forest's entity, not the ground.
      const t = trees[0]!;
      const hit = world.castRay([t.foot[0], t.foot[1] + 5, t.foot[2]], [0, -1, 0], 10)!;
      expect(hit.entity).toBe(forest.id);
      // What the hash walks of the trees: a name.
      expect(JSON.stringify(forest).length).toBeLessThan(400);
      const h = stateHash(world);
      world.dispose();
      return h;
    });
    expect(hashes[0]).toBe(hashes[1]);
  });
});
