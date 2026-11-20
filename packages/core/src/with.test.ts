import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { COMPONENT_NAMES } from './components';
import { initPhysics } from './physics';
import type { Appearance, Entity } from './types';
import { World } from './world';

beforeAll(initPhysics);

const at = (x = 0, y = 0, z = 0) => ({ position: [x, y, z] as Vec3, rotation: quat.identity() });
const ids = (it: Iterable<Entity>) => [...it].map((e) => e.id);

/**
 * THE ENTITIES BY COMPONENT, ONE WAY IN (stage R1, the forest's first refactor): the world answers "every entity
 * with X" in the order the step visits them, and a component given or taken after birth goes through it.
 */
describe('the entities by component, one way in (R1)', () => {
  test('with: in id order, born with it or given it later (to an older one too), taken, removed, restored', () => {
    const world = new World({ seed: 1 });
    const a = world.createEntity({ transform: at(), spin: { angularVelocity: [0, 1, 0] } });
    const b = world.createEntity({ transform: at() });
    const c = world.createEntity({ transform: at(), spin: { angularVelocity: [0, 2, 0] } });
    expect(ids(world.with('spin'))).toEqual([a.id, c.id]);
    // Given to b, older than c: its place is between them, as a walk of every entity finds it.
    world.give(b, 'spin', { angularVelocity: [0, 3, 0] });
    expect(ids(world.with('spin'))).toEqual([a.id, b.id, c.id]);
    world.take(a, 'spin');
    expect(a.spin).toBeUndefined();
    world.removeEntity(c.id);
    expect(ids(world.with('spin'))).toEqual([b.id]);
    expect(ids(world.with('transform'))).toEqual([a.id, b.id]);
    // A world restored from a snapshot has the same lists.
    const restored = World.restore(world.snapshot());
    expect(ids(restored.with('spin'))).toEqual([b.id]);
    expect(ids(restored.with('transform'))).toEqual([a.id, b.id]);
    restored.dispose();
    world.dispose();
  });

  test('give: made by its maker as at birth (checked, with what it starts with), or kept as it is given; not another world’s entity', () => {
    const world = new World({ seed: 1 });
    const nowhere = world.createEntity({});
    const lamp = { radius: 3, intensity: 1, signal: null };
    // What `createEntity` refuses, `give` refuses.
    expect(() => world.createEntity({ lamp })).toThrow(/transform/);
    expect(() => world.give(nowhere, 'lamp', lamp)).toThrow(/transform/);
    const e = world.createEntity({ transform: at() });
    expect(() => world.give(e, 'lamp', { ...lamp, radius: 0 })).toThrow(/radius/);
    expect(() => world.give(e, 'health', { most: 0 })).toThrow(/most/);
    // What it starts with: a lamp on if it follows no signal, health full.
    expect(world.give(e, 'lamp', lamp)).toEqual({ radius: 3, intensity: 1, signal: null, on: true });
    expect(world.give(e, 'health', { most: 40 })).toEqual({ points: 40, most: 40, down: -1 });
    expect(ids(world.with('lamp'))).toEqual([e.id]);
    // One without a maker, as it is.
    const look: Appearance = { shape: 'box', size: [1, 1, 1], color: 0xffffff };
    expect(world.give(e, 'appearance', look)).toBe(look);
    const other = new World({ seed: 2 });
    expect(() => other.give(e, 'spin', { angularVelocity: [0, 1, 0] })).toThrow(/not this world/);
    other.dispose();
    world.dispose();
  });

  test('a body given after birth is in the physics and its queries; taken, it is not; given again, the old one leaves', () => {
    const world = new World({ seed: 1 });
    const e = world.createEntity({ transform: at(0, 0, 0) });
    const down: Vec3 = [0, -1, 0];
    expect(world.castRay([0, 5, 0], down, 10)).toBeNull();
    const first = world.give(e, 'body', { type: 'fixed', shape: { kind: 'box', halfExtents: [1, 1, 1] } });
    expect(world.castRay([0, 5, 0], down, 10)?.entity).toBe(e.id);
    expect(world.entityOfHandle(first.handle)).toBe(e);
    const second = world.give(e, 'body', { type: 'fixed', shape: { kind: 'box', halfExtents: [2, 2, 2] } });
    expect(world.entityOfHandle(first.handle)).toBeUndefined();
    expect(world.castRay([0, 5, 0], down, 10)?.point[1]).toBeCloseTo(2, 4);
    world.take(e, 'body');
    expect(world.entityOfHandle(second.handle)).toBeUndefined();
    expect(world.castRay([0, 5, 0], down, 10)).toBeNull();
    expect(ids(world.with('body'))).toEqual([]);
    world.dispose();
  });

  test('a walk is live, as one of every entity: one removed before it is reached is not visited, one made in it is', () => {
    const world = new World({ seed: 1 });
    const [a, b, c] = [0, 1, 2].map(() => world.createEntity({ transform: at() }));
    const seen: number[] = [];
    let d: Entity | undefined;
    for (const e of world.with('transform')) {
      seen.push(e.id);
      if (e === a) world.removeEntity(b!.id);
      if (e === c) d = world.createEntity({ transform: at() });
    }
    expect(seen).toEqual([a!.id, c!.id, d!.id]);
    world.dispose();
  });

  test('the index is what a walk of every entity finds, at every step of a world where things break, fall and are made', () => {
    const world = new World({ seed: 3 });
    const ground = world.createEntity({
      transform: at(0, -0.5, 0),
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [20, 0.5, 20] } },
    });
    for (let k = 0; k < 6; k++) {
      world.createEntity({
        transform: at(-5 + 2 * k, 0.5, 0),
        body: { type: 'fixed', shape: { kind: 'box', halfExtents: [0.4, 0.4, 0.4] } },
        breakable: { threshold: 1 },
      });
      world.createEntity({
        transform: at(-5 + 2 * k, 4 + k, 0),
        body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.3 }, linearVelocity: [0, -8, 0] },
      });
    }
    let broke = 0;
    for (let i = 0; i < 400; i++) {
      world.step();
      broke += world.stepEvents.filter((ev) => ev.type === 'broke').length;
      // Given to an older entity before it breaks (and is removed: what breaks and is no lamp goes); the floor's
      // body taken, so what lies on it falls.
      if (i === 5) world.give([...world.with('breakable')][0]!, 'spin', { angularVelocity: [0, 1, 0] });
      if (i === 120) world.take(ground, 'body');
      for (const c of COMPONENT_NAMES)
        expect(ids(world.with(c)), `${c} at step ${i}`).toEqual(
          [...world.entities.values()].filter((e) => e[c] !== undefined).map((e) => e.id),
        );
    }
    expect(broke).toBeGreaterThan(0);
    world.dispose();
  });
});
