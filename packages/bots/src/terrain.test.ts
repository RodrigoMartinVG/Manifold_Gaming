import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { initPhysics, World, type Shape } from '@manifold/core';
import { buildTerrainNav, REGION, STEEPEST } from './terrain';

beforeAll(initPhysics);

/** A field of 128 m in cells of 1 m, its heights from h, centered at the origin. */
function field(h: (x: number, z: number) => number): Shape {
  const heights: number[] = [];
  for (let i = 0; i <= 128; i++) for (let j = 0; j <= 128; j++) heights.push(h(-64 + j, -64 + i));
  return { kind: 'heightfield', cols: 128, rows: 128, heights, size: [128, 1, 128], fixEdges: true };
}
/**
 * A flat plain with a ridge across it along Z, from z = −40 to 40: 10 m high, 2 m wide at its foot, a sharp top (far
 * steeper than 30°). (A ridge with a flat top would be walkable up there, and out of reach.)
 */
const RIDGE = (x: number, z: number) => (x === 0 && Math.abs(z) <= 40 ? 10 : 0);

function worldOn(h: (x: number, z: number) => number) {
  const world = new World({ seed: 1 });
  world.createEntity({ transform: { position: [0, 0, 0], rotation: quat.identity() }, body: { type: 'fixed', shape: field(h) } });
  world.step();
  return world;
}

/** Every corner walkable, and the ground between each two no steeper than the navigation's slope, read every 25 cm. */
function walked(nav: NonNullable<ReturnType<typeof buildTerrainNav>>, path: Vec3[]) {
  for (let k = 1; k < path.length; k++) {
    const [a, b] = [path[k - 1]!, path[k]!];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.25);
    for (let t = 0; t <= n; t++) {
      const x = a[0] + ((b[0] - a[0]) * t) / n;
      const z = a[2] + ((b[2] - a[2]) * t) / n;
      if (!nav.walkable(x, z)) return false;
    }
  }
  return true;
}

const length = (path: Vec3[]) => path.slice(1).reduce((sum, p, k) => sum + Math.hypot(p[0] - path[k]![0], p[2] - path[k]![2]), 0);

/** THE NAVIGATION OVER TERRAIN (the forest's F2c, decision 0034): computed by the terrain, by regions and portals. */
describe('the navigation over terrain (the forest’s F2c)', () => {
  test('a ridge too steep to walk is walked round, its ends; every stretch of the path walkable', () => {
    const world = worldOn(RIDGE);
    const nav = buildTerrainNav(world)!;
    expect(nav.walkable(0, 0)).toBe(false);
    expect(nav.walkable(-10, 0)).toBe(true);
    const path = nav.path([-30, 0, 0], [30, 0, 0])!;
    expect(path).not.toBeNull();
    expect(walked(nav, path)).toBe(true);
    // Round an end of the ridge, 40 m off the straight line: well over the 60 m straight across.
    expect(length(path)).toBeGreaterThan(2 * Math.hypot(30, 40) - 4);
    expect(Math.max(...path.map((p) => Math.abs(p[2])))).toBeGreaterThan(40);
    const last = path.at(-1)!;
    expect(Math.hypot(last[0] - 30, last[2])).toBeLessThan(0.5);
    world.dispose();
  });

  test('water it is told to keep out of, and what stands on the ground, are not walked; the rest is', () => {
    const world = worldOn(() => 0);
    world.createEntity({
      transform: { position: [0, 0.5, 0], rotation: quat.identity() },
      sensor: { kind: 'water', half: [6, 0.5, 20] },
    });
    world.createEntity({
      transform: { position: [20, 1, 20], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [1, 1, 1] } },
    });
    world.step();
    const dry = buildTerrainNav(world, { avoid: ['water'] })!;
    expect(dry.walkable(0, 0)).toBe(false);
    expect(dry.walkable(20, 20)).toBe(false);
    expect(dry.walkable(23, 20)).toBe(true);
    const path = dry.path([-20, 0, 0], [20, 0, 0])!;
    expect(walked(dry, path)).toBe(true);
    expect(Math.max(...path.map((p) => Math.abs(p[2])))).toBeGreaterThan(19);
    // Told nothing of water, it walks through it.
    expect(buildTerrainNav(world)!.walkable(0, 0)).toBe(true);
    world.dispose();
  });

  test('regions are built when a path needs them, not before; a slope of 30° is walked, a steeper one is not', () => {
    const world = worldOn(() => 0);
    const nav = buildTerrainNav(world)!;
    expect(nav.built).toBe(0);
    nav.path([-60, 0, -60], [-50, 0, -50]);
    // A short way in one corner: its region and the neighbors its portals look across to, out of the 16.
    expect(nav.built).toBeGreaterThan(0);
    expect(nav.built).toBeLessThanOrEqual(3);
    expect(REGION * 0.5).toBe(32);
    world.dispose();
    const ramp = (tan: number) => {
      const w = worldOn((x) => tan * x);
      const ok = buildTerrainNav(w)!.walkable(0, 0);
      w.dispose();
      return ok;
    };
    expect(ramp(STEEPEST * 0.98)).toBe(true);
    expect(ramp(STEEPEST * 1.1)).toBe(false);
  });
});
