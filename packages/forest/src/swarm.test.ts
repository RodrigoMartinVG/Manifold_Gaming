import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import {
  component,
  heightAt,
  initPhysics,
  setComponent,
  stateHash,
  World,
  type Entity,
  type Memory,
  type PlayerInput,
} from '@manifold/core';
import { BEAM_SYSTEM, BURST, BURST_INPUT_NAME, ROT, SHIELD, shieldOf, SHINE, type Rot, type Shield } from './beam';
import { PACK, packBrain } from './brains';
import { makeWolf } from './creatures';
import { makeNest, MOTH, stings, SWARM, SWARM_SYSTEM } from './swarm';
import { VALLEY } from './valley';

beforeAll(initPhysics);

/** The clearing's ground (flat, 8 m up: the valley's, which the moths fly over), a knight at its middle looking at −Z, a nest 10 m north. */
function clearing(o: { nest?: boolean; every?: number; most?: number; nestAt?: number; stings?: boolean } = {}) {
  const ground = heightAt(VALLEY, 0, 0);
  const world = new World({ seed: 1 }).attach({ systems: [SWARM_SYSTEM, BEAM_SYSTEM] });
  world.createEntity({
    transform: { position: [0, ground - 0.5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [60, 0.5, 60] } },
  });
  const knight = world.createEntity({
    name: 'knight',
    transform: { position: [0, ground + 0.82, 0], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } },
    character: { player: 1, facing: [0, 0, -1] },
  });
  setComponent(knight, SHIELD, shieldOf(100, 0));
  let nest: Entity | null = null;
  if (o.nest !== false) {
    nest = world.createEntity({
      transform: { position: [0, ground + 0.8, o.nestAt ?? -10], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [0.8, 0.8, 0.8] } },
    });
    setComponent(nest, ROT, { amount: 3, purified: false, told: false } satisfies Rot);
    makeNest(nest, o.every ?? 30, o.most ?? 5);
  }
  const memories = new Map<number, Memory>();
  const stung: number[] = [];
  const step = (input: PlayerInput = {}, n = 1) => {
    for (let i = 0; i < n; i++) {
      const inputs = new Map<number, PlayerInput>([[1, input]]);
      for (const e of world.with('brain')) {
        if (!memories.has(e.id)) memories.set(e.id, {});
        inputs.set(e.character!.player, packBrain(world, e, memories.get(e.id)!));
      }
      world.applyInputs(inputs);
      world.step();
      if (o.stings !== false) for (const _ of stings(world)) stung.push(world.tick);
    }
  };
  const moths = () => [...world.entities.values()].filter((e) => component(e, MOTH));
  return { world, knight, nest, step, moths, stung, ground };
}

/** THE ROT'S SWARMS (the forest's F7): moths that fly, born from nests, purified by the light; and packs that circle. */
describe('the swarms and the packs (the forest’s F7)', () => {
  test('a nest lets a moth out every so often, so many at most; purified, no more', () => {
    const c = clearing({ every: 30, most: 4 });
    c.step({}, 31);
    expect(c.moths().length).toBe(1);
    c.step({}, 300);
    expect(c.moths().length).toBe(4);
    component<Rot>(c.nest!, ROT)!.purified = true;
    for (const m of c.moths()) component<Rot>(m, ROT)!.purified = true;
    c.step({}, 120);
    expect(c.moths().length).toBe(0);
    c.world.dispose();
  });

  test('round their nest they fly between their heights over the ground, apart from one another', () => {
    // (The nest far from the knight: near it, they would come for it.)
    const c = clearing({ every: 10, most: 6, nestAt: -26 });
    c.step({}, 600);
    const ms = c.moths();
    expect(ms.length).toBe(6);
    for (const m of ms) {
      const [x, y, z] = m.transform!.position;
      const over = y - heightAt(VALLEY, x, z);
      expect(over).toBeGreaterThanOrEqual(SWARM.floor - 1e-9);
      expect(over).toBeLessThan(SWARM.high + 1.5);
    }
    // Apart: each from its nearest, on the average, more than half of how far apart they keep (one snapshot may catch two passing).
    const nearest = ms.map((a) =>
      Math.min(
        ...ms
          .filter((b) => b !== a)
          .map((b) => Math.hypot(...a.transform!.position.map((x, k) => x - b.transform!.position[k]!))),
      ),
    );
    expect(nearest.reduce((x, y) => x + y, 0) / nearest.length).toBeGreaterThan(SWARM.apart / 2);
    c.world.dispose();
  });

  test('a knight lit is seen from farther: they come and sting it, each at most once in a while', () => {
    const c = clearing({ every: 10, most: 5 });
    c.step({}, 120);
    expect(c.stung.length).toBe(0);
    // Its light up, the other way (on them, it would purify them).
    c.step({ [SHINE]: true, face: [0, 0, 1] }, 240);
    expect(c.stung.length).toBeGreaterThan(2);
    c.world.dispose();
  });

  test('the beam swept through them purifies them, every one along a ray; they leave', () => {
    // (Without their stings, which send them off up and away: this is the sweep's.)
    const c = clearing({ every: 10, most: 5, stings: false });
    c.step({}, 200);
    const before = c.moths().map((m) => m.id);
    expect(before.length).toBe(5);
    // Turning slowly with the light up, towards the nest: what it sweeps through is purified and gone.
    for (let i = 0; i < 240; i++) {
      const near = c
        .moths()
        .sort((a, b) => a.transform!.position[2] - b.transform!.position[2])
        .at(-1);
      const to = near?.transform!.position ?? [0, 0, -10];
      const d = Math.hypot(to[0], to[2]) || 1;
      c.step({ [SHINE]: true, face: [to[0] / d, 0, to[2] / d] as Vec3 });
    }
    // (The nest lets out others in their place: those it swept are gone.)
    const now = new Set(c.moths().map((m) => m.id));
    expect(before.filter((id) => !now.has(id)).length).toBeGreaterThan(2);
    c.world.dispose();
  });

  test('a burst cleans every moth within its reach at once, for some of the light, and then rests', () => {
    const c = clearing({ nest: false });
    for (const [x, z] of [
      [2, 0],
      [-2, 1],
      [0, 3],
      [8, 0],
    ]) {
      const m = c.world.createEntity({ transform: { position: [x!, c.ground + 1.5, z!], rotation: quat.identity() } });
      setComponent(m, MOTH, { velocity: [0, 0, 0], nest: -1, rest: 0 });
      setComponent(m, ROT, { amount: SWARM.amount, purified: false, told: false } satisfies Rot);
    }
    c.step({ [BURST_INPUT_NAME]: true });
    const shield = component<Shield>(c.knight, SHIELD)!;
    expect(shield.light).toBe(100 - BURST.cost);
    expect(shield.burst).toBe(BURST.rest);
    c.step({}, 2);
    // The three within its reach gone; the one 8 m off still there.
    expect(c.moths().length).toBe(1);
    // Pressed again at once: it rests.
    c.step({ [BURST_INPUT_NAME]: true });
    expect(shield.light).toBe(100 - BURST.cost);
    c.world.dispose();
  });

  test('a pack’s wolf, once it notices the knight, circles it at its distance and darts in now and then', () => {
    const c = clearing({ nest: false });
    const wolf = makeWolf(c.world, 2, [0, c.ground + 0.6, -4], [0, 0, 1], true);
    // Noticed (4 m off, quiet), then watched for ten seconds.
    const ds: number[] = [];
    for (let i = 0; i < 600; i++) {
      c.step({});
      const p = wolf.transform!.position;
      ds.push(Math.hypot(p[0], p[2]));
    }
    const circling = ds.filter((d) => Math.abs(d - PACK.radius) < 1.5).length / ds.length;
    expect(circling).toBeGreaterThan(0.4);
    expect(Math.min(...ds.slice(60))).toBeLessThan(1.5);
    c.world.dispose();
  });

  test('the same swarm twice gives the same world', () => {
    const run = () => {
      const c = clearing({ every: 10, most: 8 });
      for (let i = 0; i < 400; i++) c.step({ [SHINE]: i > 200, face: [Math.sin(i / 40), 0, -1] as Vec3 });
      const h = stateHash(c.world);
      c.world.dispose();
      return h;
    };
    expect(run()).toBe(run());
  });
});

describe('the light aimed (the forest’s F7)', () => {
  test('aimed up (its pitch), the beam lights a moth over the knight it cannot reach level', () => {
    const c = clearing({ nest: false });
    const m = c.world.createEntity({ transform: { position: [0, c.ground + 4.5, -5], rotation: quat.identity() } });
    setComponent(m, ROT, { amount: SWARM.amount, purified: false, told: false } satisfies Rot);
    setComponent(m, 'forest.flyer', { radius: SWARM.radius });
    c.step({ [SHINE]: true }, 20);
    expect(component<Rot>(m, ROT)!.amount).toBe(SWARM.amount);
    // Its elevation from the shield, about 34°, and the cone's 5° down: a pitch of 39°, a quarter turn a unit.
    for (let i = 0; i < 60; i++) c.step({ [SHINE]: true, pitch: 39 / 90 });
    expect(component<Rot>(m, ROT)!.purified).toBe(true);
    c.world.dispose();
  });
});
