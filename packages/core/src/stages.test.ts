import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { waterAt } from './character';
import { initPhysics } from './physics';
import type { Event } from './types';
import { STEP, World } from './world';

beforeAll(initPhysics);

const run = (world: World, n: number) => {
  const events: Event[] = [];
  for (let i = 0; i < n; i++) {
    world.step();
    events.push(...world.stepEvents);
  }
  return events;
};

/**
 * MECHANISMS THAT STOP ON THEIR WAY, AND MOVE ZONES (the forge's S6, decision 0038: "water that changes its level": La
 * cisterna's pumps lower its water a stage each). A mechanism with `stages` goes as far as its signal's value says;
 * without, as before (on all the way, off none). On a zone (no body), it moves the zone, and its box with it: the water's
 * surface where the zone's top is.
 */
describe('mechanisms with stages, and on zones (the forge’s S6)', () => {
  test('a lift of two stages: its signal at 1 takes it half its way and stops; at 2 the rest; back to 0, down again', () => {
    const world = new World({ seed: 1 });
    world.addSignal('floors', 'input', []);
    const lift = world.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: { type: 'kinematic', shape: { kind: 'box', halfExtents: [1, 0.1, 1] } },
      mechanism: { signal: 'floors', seconds: 1, lift: { by: [0, 4, 0] }, stages: 2 },
    });
    world.setSignal('floors', 1);
    run(world, 120);
    expect(lift.transform!.position[1]).toBeCloseTo(2, 3);
    expect(lift.mechanism!.toward).toBe(0.5);
    world.setSignal('floors', 2);
    run(world, 120);
    expect(lift.transform!.position[1]).toBeCloseTo(4, 3);
    world.setSignal('floors', 0);
    run(world, 120);
    expect(lift.transform!.position[1]).toBeCloseTo(0, 3);
    // Its value past its stages takes it all the way, no further; a share between is rounded to a stage.
    world.setSignal('floors', 7);
    run(world, 150);
    expect(lift.transform!.position[1]).toBeCloseTo(4, 3);
    world.dispose();
  });

  test('without stages, as before: any value on is all the way (one second for its whole way, half of it in half a second)', () => {
    const world = new World({ seed: 1 });
    world.addSignal('up', 'input', []);
    const lift = world.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: { type: 'kinematic', shape: { kind: 'box', halfExtents: [1, 0.1, 1] } },
      mechanism: { signal: 'up', seconds: 1, lift: { by: [0, 4, 0] } },
    });
    world.setSignal('up', 3);
    run(world, 31);
    expect(lift.transform!.position[1]).toBeCloseTo(4 * 30 * STEP, 3);
    run(world, 60);
    expect(lift.transform!.position[1]).toBeCloseTo(4, 3);
    world.dispose();
  });

  test('a stage is a whole number of them, one or more', () => {
    const world = new World({ seed: 1 });
    world.addSignal('s', 'input', []);
    const make = (stages: number) => () =>
      world.createEntity({
        transform: { position: [0, 0, 0], rotation: quat.identity() },
        body: { type: 'kinematic', shape: { kind: 'box', halfExtents: [1, 0.1, 1] } },
        mechanism: { signal: 's', seconds: 1, lift: { by: [0, 1, 0] }, stages },
      });
    expect(make(0)).toThrow(/whole number of stages/);
    expect(make(1.5)).toThrow(/whole number of stages/);
    world.dispose();
  });

  test('on a zone of water: its surface falls a stage at each pump, a body under it is no longer in it, and the water at a place follows', () => {
    const world = new World({ seed: 1 });
    world.addSignal('pumps', 'input', []);
    world.createEntity({
      transform: { position: [0, -0.5, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [20, 0.5, 20] } },
    });
    // Water 4 m deep over the floor (its top at 4), falling 3 m in three stages.
    const water = world.createEntity({
      name: 'cistern',
      transform: { position: [0, 2, 0], rotation: quat.identity() },
      sensor: { kind: 'water', half: [10, 2, 10], params: { density: [1000] } },
      mechanism: { signal: 'pumps', seconds: 2, lift: { by: [0, -3, 0] }, stages: 3 },
    });
    const crate = world.createEntity({
      transform: { position: [3, 3.5, 0], rotation: quat.identity() },
      body: { type: 'kinematic', shape: { kind: 'box', halfExtents: [0.2, 0.2, 0.2] } },
    });
    run(world, 2);
    expect(waterAt(world, [0, 0, 0])!.surface).toBeCloseTo(4, 6);
    expect(water.sensor!.inside).toContain(crate.id);
    world.setSignal('pumps', 1);
    run(world, 60);
    expect(waterAt(world, [0, 0, 0])!.surface).toBeCloseTo(3, 3);
    // (The crate at 3.5 is out of it now.)
    expect(water.sensor!.inside).not.toContain(crate.id);
    world.setSignal('pumps', 3);
    run(world, 150);
    expect(water.transform!.position[1]).toBeCloseTo(-1, 3);
    expect(waterAt(world, [0, 0.5, 0])!.surface).toBeCloseTo(1, 3);
    expect(waterAt(world, [0, 1.5, 0])).toBeNull();
    world.dispose();
  });

  test('a signal that counts how many of those it reads are on', () => {
    const world = new World({ seed: 1 });
    world.addSignal('a', 'input', []);
    world.addSignal('b', 'input', []);
    world.addSignal('c', 'input', []);
    world.addSignal('on', 'count', ['a', 'b', 'c']);
    run(world, 1);
    expect(world.signal('on')).toBe(0);
    world.setSignal('a', 1);
    world.setSignal('c', 5);
    run(world, 1);
    expect(world.signal('on')).toBe(2);
    expect(() => world.addSignal('none', 'count', [])).toThrow(/a count reads one signal or more/);
    world.dispose();
  });
});

/**
 * PROJECTILES THAT BOUNCE, AND BURST (the forge's S6: the launcher's grenade, "a grenade that bounces, two seconds'
 * fuse"): off what has no health it bounces, its speed into the surface turned back (`normal` of it kept) and along it
 * slowed (`along`); what has health it strikes; out of its steps, it bursts where it is (an impact striking nothing).
 */
describe('projectiles that bounce and burst (the forge’s S6)', () => {
  const room = () => {
    const world = new World({ seed: 1 });
    world.createEntity({
      transform: { position: [0, -0.5, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [20, 0.5, 20] } },
    });
    world.createEntity({
      transform: { position: [5.5, 2, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [0.5, 2, 5] } },
    });
    return world;
  };
  const grenade = (world: World, at: Vec3, velocity: Vec3, life = 120) =>
    world.createEntity({
      transform: { position: [...at], rotation: quat.identity() },
      projectile: {
        from: null,
        velocity: [...velocity],
        radius: 0.08,
        damage: 0,
        kind: 'grenade',
        gravity: false,
        life,
        bounce: { normal: 0.5, along: 0.8 },
        burst: true,
      },
    });

  test('thrown at a wall, it comes back off it at half its speed, slowed along it, and is heard there', () => {
    const world = room();
    const g = grenade(world, [0, 1, 0], [10, 0, 2]);
    const events = run(world, 40);
    expect(g.projectile!.velocity[0]).toBeCloseTo(-5, 2);
    expect(g.projectile!.velocity[2]).toBeCloseTo(1.6, 2);
    expect(g.transform!.position[0]).toBeLessThan(5);
    expect(events.some((e) => e.type === 'impact')).toBe(false);
    expect(events.filter((e) => e.type === 'sound' && e.sound === 'hit')).toHaveLength(1);
    world.dispose();
  });

  test('out of its steps it bursts where it is: an impact that struck nothing; one without `burst` is gone silently', () => {
    const world = room();
    const g = grenade(world, [0, 1, 0], [0, 0, 1], 30);
    const plain = world.createEntity({
      transform: { position: [0, 1, 2], rotation: quat.identity() },
      projectile: { from: null, velocity: [0, 0, 1], radius: 0.08, damage: 0, kind: 'pellet', gravity: false, life: 30 },
    });
    const events = run(world, 31);
    const impacts = events.filter((e) => e.type === 'impact');
    expect(impacts).toHaveLength(1);
    expect(impacts[0]).toMatchObject({ projectile: g.id, hit: null, kind: 'grenade' });
    expect((impacts[0] as { at: Vec3 }).at[2]).toBeCloseTo(0.5, 3);
    expect(world.entities.has(plain.id)).toBe(false);
    world.dispose();
  });

  test('what has health it strikes, as any projectile (a grenade bursts on a monster it touches)', () => {
    const world = room();
    const target = world.createEntity({
      transform: { position: [3, 1, 0], rotation: quat.identity() },
      body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.4, radius: 0.3 } },
      character: { player: 2, facing: [1, 0, 0] },
      health: { most: 50 },
    });
    const g = grenade(world, [0, 1, 0], [10, 0, 0]);
    const events = run(world, 30);
    expect(events.find((e) => e.type === 'impact')).toMatchObject({ projectile: g.id, hit: target.id });
    world.dispose();
  });

  test('falling, it bounces lower and lower and comes to rest on the floor', () => {
    const world = room();
    const g = world.createEntity({
      transform: { position: [0, 2, 0], rotation: quat.identity() },
      projectile: {
        from: null,
        velocity: [1, 0, 0],
        radius: 0.08,
        damage: 0,
        kind: 'grenade',
        gravity: true,
        life: 400,
        bounce: { normal: 0.4, along: 0.7 },
      },
    });
    run(world, 300);
    expect(g.transform!.position[1]).toBeGreaterThan(0.07);
    expect(g.transform!.position[1]).toBeLessThan(0.12);
    expect(Math.abs(g.projectile!.velocity[0])).toBeLessThan(0.05);
    world.dispose();
  });
});
