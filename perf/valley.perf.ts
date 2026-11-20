import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { buildNav, buildTerrainNav } from '@manifold/bots';
import { initPhysics, replayFromText, resimulateOwn, stateHash, terrainRecipe, World, type Shape } from '@manifold/core';
import { DojoCartridge } from '@manifold/dojo/cartridge';
import { REFERENCE_REPLAYS } from '@manifold/dojo/replays';
import { FOREST_ZONES, PLACES, plantTrees, VALLEY } from '@manifold/forest';
import { fieldFrom, hills } from '@manifold/dojo/terrain';
import { record, time } from './measure';

/**
 * THE VALLEY AT SCALE, WITHOUT A SCREEN (the forest's F0c, decision 0032's pieces 3 and 5): a height field of
 * 501 × 501 heights over 500 m (the probe's hills, its edges fixed) and a forest of compound bodies on it, one per
 * tree (a trunk and four roots, boxes: a compound's parts are boxes today). What its navigation costs, the way
 * today's is built and with the terrain answering for its own cells, whole and by regions; and what the world's
 * snapshot weighs with all that static collision in it.
 */

beforeAll(initPhysics);

const SIZE = 500;
const CELLS = 500;
/** The navigation's cell (m), its body's capsule and what it steps up: the games' character (packages/bots). */
const CELL = 0.5;
const BODY = { radius: 0.3, halfHeight: 0.5, stepUp: 0.35 } as const;
/** The steepest ground the grid lets one walk (F1 chooses: the gym stands to 30°, walks up to 45°). */
const STEEPEST = Math.tan((30 * Math.PI) / 180);
const h = hills(7);

/** A number in [0, 1) from three integers (the trees' places): integer arithmetic. */
function dice(a: number, b: number, c: number): number {
  let x = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

/** `n` trees on a jittered lattice over the valley, each a trunk 1 m thick and 30 m tall and four roots 4 m long. */
function trees(n: number): { at: Vec3; shape: Shape }[] {
  const side = Math.ceil(Math.sqrt(n));
  const spacing = (SIZE - 20) / side;
  const out: { at: Vec3; shape: Shape }[] = [];
  for (let k = 0; k < n; k++) {
    const x = -SIZE / 2 + 10 + ((k % side) + dice(k, 1, 7)) * spacing;
    const z = -SIZE / 2 + 10 + (Math.floor(k / side) + dice(k, 2, 7)) * spacing;
    const root = (dx: number, dz: number) => ({
      offset: [dx * 2, 0.3, dz * 2] as Vec3,
      halfExtents: [0.9 + Math.abs(dx), 0.3, 0.9 + Math.abs(dz)] as Vec3,
    });
    out.push({
      at: [x, h(x, z) - 0.5, z],
      shape: {
        kind: 'compound',
        parts: [{ offset: [0, 15, 0], halfExtents: [0.5, 15, 0.5] }, root(1, 0), root(-1, 0), root(0, 1), root(0, -1)],
      },
    });
  }
  return out;
}

function valley(n: number): { world: World; ground: number } {
  const world = new World({ seed: 1, edge: 800 });
  const ground = world.createEntity({
    transform: { position: [0, 0, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: fieldFrom(CELLS, SIZE, h, true) },
  });
  for (const t of trees(n))
    world.createEntity({ transform: { position: t.at, rotation: quat.identity() }, body: { type: 'fixed', shape: t.shape } });
  world.step();
  return { world, ground: ground.id };
}

/**
 * Today's question for one cell (`fits` in packages/bots): does the standing capsule overlap anything there?
 * With `besides`, that body left out (the terrain, when it has answered for the cell itself).
 */
function fits(world: World, x: number, y: number, z: number, besides?: number): boolean {
  const capsule: Shape = { kind: 'capsule', halfHeight: BODY.halfHeight, radius: BODY.radius };
  const center: Vec3 = [x, y + BODY.stepUp + 0.02 + BODY.radius + BODY.halfHeight, z];
  const query = { characters: false, dynamic: false, moving: false, ...(besides !== undefined ? { skip: besides } : {}) };
  return world.castShape(capsule, center, quat.identity(), [0, -1, 0], 1e-3, query) === null;
}

/**
 * THE TERRAIN'S CELLS, COMPUTED (0032's piece 5): over a square of `cells` × `cells` cells from (x0, z0), each
 * cell's height from h and whether its ground is walkable (its slope, from h's differences), kept compactly; a
 * query to the physics only where something else stands (`near`: the cells within a tree's reach), the terrain
 * left out of it (it answered already: a cast against a height field costs ten times one against a box). Back,
 * the walkable cells and the queries asked.
 */
function terrainCells(
  world: World,
  ground: number,
  x0: number,
  z0: number,
  cells: number,
  near: (x: number, z: number) => boolean,
) {
  const y = new Float32Array(cells * cells);
  const walk = new Uint8Array(cells * cells);
  let queries = 0;
  let walkable = 0;
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) {
      const x = x0 + (j + 0.5) * CELL;
      const z = z0 + (i + 0.5) * CELL;
      const here = h(x, z);
      const dx = (h(x + 0.25, z) - h(x - 0.25, z)) / 0.5;
      const dz = (h(x, z + 0.25) - h(x, z - 0.25)) / 0.5;
      y[i * cells + j] = here;
      let ok = dx * dx + dz * dz <= STEEPEST * STEEPEST;
      if (ok && near(x, z)) {
        queries++;
        ok = fits(world, x, here, z, ground);
      }
      walk[i * cells + j] = ok ? 1 : 0;
      if (ok) walkable++;
    }
  return { y, walk, queries, walkable };
}

describe('the valley at scale (the forest’s F0c): its navigation and its snapshot', () => {
  test('its navigation: today’s refuses it; a cell asked the physics costs what is measured; computed from the terrain, whole and by regions', () => {
    const forest = trees(2000);
    const { world, ground } = valley(2000);
    // Today's: the tops of boxes only (the field is none), and no more than 90,000 cells.
    const today = buildNav(world);
    expect(today.cells.length).toBe(0);
    // What one of today's questions costs on the valley: 10,000 cells asked, scattered.
    let asked = 0;
    const perQuery =
      time(() => {
        for (let k = 0; k < 10_000; k++) {
          const x = -240 + 480 * dice(k, 3, 9);
          const z = -240 + 480 * dice(k, 4, 9);
          if (fits(world, x, h(x, z), z)) asked++;
        }
      }) / 10_000;
    // The same questions with the terrain left out (what is asked near a tree, once the terrain has answered).
    const besideQuery =
      time(() => {
        for (let k = 0; k < 10_000; k++) {
          const x = -240 + 480 * dice(k, 3, 9);
          const z = -240 + 480 * dice(k, 4, 9);
          fits(world, x, h(x, z), z, ground);
        }
      }) / 10_000;
    // The valley's million cells, asked one by one, and each walk to its neighbors swept (four pairs a cell, one sweep each, at least).
    const todaySeconds = (perQuery * (CELLS * 2) ** 2 * 5) / 1000;
    // Computed from the terrain: a query only within 3 m of a tree.
    const bins = new Map<string, Vec3[]>();
    for (const t of forest) {
      const k = `${Math.floor(t.at[0] / 16)} ${Math.floor(t.at[2] / 16)}`;
      bins.set(k, [...(bins.get(k) ?? []), t.at]);
    }
    const near = (x: number, z: number) => {
      const bi = Math.floor(x / 16);
      const bj = Math.floor(z / 16);
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          for (const t of bins.get(`${bi + di} ${bj + dj}`) ?? []) {
            const ddx = t[0] - x;
            const ddz = t[2] - z;
            if (ddx * ddx + ddz * ddz < 9) return true;
          }
      return false;
    };
    let whole = { queries: 0, walkable: 0 };
    const wholeMs = time(() => {
      const r = terrainCells(world, ground, -SIZE / 2, -SIZE / 2, CELLS * 2, near);
      whole = { queries: r.queries, walkable: r.walkable };
    });
    // By regions of 32 m (64 × 64 cells): the slowest of a row of them, and its portals' cells with its neighbor east.
    const regionMs: number[] = [];
    for (let r = 0; r < 8; r++) regionMs.push(time(() => void terrainCells(world, ground, -SIZE / 2 + r * 32, -16, 64, near)));
    const region = Math.max(...regionMs);
    const message = `today's: refused; ${(perQuery * 1000).toFixed(1)} µs a query (${(besideQuery * 1000).toFixed(1)} with the terrain left out), so about ${todaySeconds.toFixed(0)} s for the valley's cells and walks; computed: ${wholeMs.toFixed(0)} ms for its ${(CELLS * 2) ** 2} cells (${whole.walkable} walkable, ${whole.queries} asked near the trees), the slowest region of 32 m ${region.toFixed(1)} ms`;
    console.log(message);
    record('valley.nav', {
      perQueryUs: perQuery * 1000,
      besideQueryUs: besideQuery * 1000,
      todaySeconds,
      computedMs: wholeMs,
      walkable: whole.walkable,
      queriesNearTrees: whole.queries,
      regionMs: region,
    });
    expect(asked).toBeGreaterThan(0);
    // Computed, the whole valley well under today's, and a region within a frame's share.
    expect(besideQuery, message).toBeLessThan(perQuery / 2);
    expect(wholeMs, message).toBeLessThan((todaySeconds * 1000) / 20);
    expect(region, message).toBeLessThan(50);
    world.dispose();
  }, 300_000);

  test('its snapshot: the physics’ bytes with the field alone, with 500 and with 2,000 trees; the entities’ with the heights in them', () => {
    const numbers: Record<string, number> = {};
    for (const n of [0, 500, 2000]) {
      const { world } = valley(n);
      const s = world.snapshot();
      numbers[`physics${n}`] = s.physics.length;
      numbers[`entities${n}`] = JSON.stringify(s.entities).length;
      numbers[`takeMs${n}`] = time(() => void world.snapshot());
      const restored = World.restore(s);
      numbers[`restoreMs${n}`] = time(() => World.restore(s).dispose());
      restored.dispose();
      world.dispose();
    }
    console.log(
      `the physics' snapshot: ${(numbers.physics0! / 1e6).toFixed(2)} MB with the field, ${(numbers.physics500! / 1e6).toFixed(2)} with 500 trees, ${(numbers.physics2000! / 1e6).toFixed(2)} with 2,000; the entities' ${(numbers.entities0! / 1e6).toFixed(1)} MB as text with the heights in them, ${(numbers.entities2000! / 1e6).toFixed(1)} with the trees; taken in ${numbers.takeMs2000!.toFixed(0)} ms, restored in ${numbers.restoreMs2000!.toFixed(0)}`,
    );
    record('valley.snapshot', numbers);
    // The field is a megabyte of floats in Rapier's bytes, whatever the entities keep (0032: a reference to it in ours).
    expect(numbers.physics0!).toBeGreaterThan(1_000_000);
  }, 300_000);

  test('(F2c) the navigation over terrain: the valley from its entrance to its spring, its regions built as the path needs them', () => {
    const world = new World({ seed: 1, edge: 800 });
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
    world.step();
    const nav = buildTerrainNav(world, { avoid: Object.keys(FOREST_ZONES) })!;
    const [ex, ez] = PLACES.entrance;
    let corners = 0;
    const firstMs = time(() => void (corners = nav.path([ex, 0, ez], [12, 0, -168])!.length));
    const againMs = time(() => void nav.path([ex, 0, ez], [12, 0, -168]));
    const message = `the valley's path: ${firstMs.toFixed(0)} ms the first time (${nav.built} regions of 256 built), ${againMs.toFixed(1)} ms again; ${corners} corners`;
    console.log(message);
    record('valley.path', { firstMs, againMs, regions: nav.built, corners });
    expect(againMs, message).toBeLessThan(firstMs);
    world.dispose();
  }, 300_000);

  test('(F2e) re-simulating one’s own character on the valley: what a window of 30 steps costs, the whole world stepped', () => {
    const replay = replayFromText(REFERENCE_REPLAYS['forest-valley']!);
    let windows = 0;
    // Once to play the replay and keep what each window needs; again with the windows themselves: their difference.
    const playOnly = time(() => void resimulateOwn(DojoCartridge, replay, 1, { window: 30, every: 100_000 }));
    const withWindows = time(() => void (windows = resimulateOwn(DojoCartridge, replay, 1, { window: 30, every: 240 }).length));
    const perWindow = (withWindows - playOnly) / windows;
    const message = `a window of 30 steps re-simulated on the valley: ${perWindow.toFixed(1)} ms (${(perWindow / 30).toFixed(2)} ms a step, the whole world stepped)`;
    console.log(message);
    record('valley.resimulation', { perWindowMs: perWindow, perStepMs: perWindow / 30, windows });
    expect(windows).toBeGreaterThan(10);
  }, 300_000);

  test('(F3b) the valley with its trees planted: what a step and the hash cost, and the snapshot weighs', () => {
    const world = new World({ seed: 1, edge: 800 });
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
    const trees =
      shape.kind === 'compound' && typeof shape.parts === 'string' ? world.resourceOf(shape.parts).numbers.length / 11 : 0;
    world.step();
    const stepMs =
      time(() => {
        for (let i = 0; i < 60; i++) world.step();
      }) / 60;
    const hashMs = time(() => void stateHash(world));
    const snapshot = world.snapshot();
    const message = `the valley with ${trees} trees: a step ${stepMs.toFixed(3)} ms, the hash ${hashMs.toFixed(2)} ms, Rapier's snapshot ${(snapshot.physics.length / 1e6).toFixed(2)} MB`;
    console.log(message);
    record('valley.trees', { trees, stepMs, hashMs, physicsBytes: snapshot.physics.length });
    // 0032's target for the step, 1.5 ms on average: the trees are fixed, and cost the step little.
    expect(stepMs, message).toBeLessThan(1);
    world.dispose();
  }, 300_000);
});
