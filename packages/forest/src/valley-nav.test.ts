import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { buildTerrainNav, type TerrainNav } from '@manifold/bots';
import { initPhysics, terrainRecipe, World } from '@manifold/core';
import { FOREST_ZONES, PLACES, VALLEY } from './valley';

beforeAll(initPhysics);

/** Every stretch of a path walkable, read every 25 cm. */
function walked(nav: TerrainNav, path: Vec3[]) {
  for (let k = 1; k < path.length; k++) {
    const [a, b] = [path[k - 1]!, path[k]!];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.25);
    for (let t = 0; t <= n; t++) if (!nav.walkable(a[0] + ((b[0] - a[0]) * t) / n, a[2] + ((b[2] - a[2]) * t) / n)) return false;
  }
  return true;
}

/** THE VALLEY'S NAVIGATION (the forest's F2c): its ground walked by the terrain's own cells, by regions. */
describe('the valley’s navigation (the forest’s F2c)', () => {
  test('from its entrance to its spring, a path over the ground, every stretch walkable, without building the whole valley', () => {
    const world = new World({ seed: 1 });
    world.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: {
        type: 'fixed',
        shape: {
          kind: 'heightfield',
          cols: VALLEY.cells,
          rows: VALLEY.cells,
          heights: world.resource(terrainRecipe(VALLEY)),
          size: [VALLEY.size, 1, VALLEY.size],
          fixEdges: true,
        },
      },
    });
    world.step();
    const nav = buildTerrainNav(world, { avoid: Object.keys(FOREST_ZONES) })!;
    const [ex, ez] = PLACES.entrance;
    const path = nav.path([ex, 0, ez], [12, 0, -168])!;
    expect(path).not.toBeNull();
    expect(walked(nav, path)).toBe(true);
    expect(nav.built).toBeLessThan(16 * 16);
    world.dispose();
  }, 60_000);
});
