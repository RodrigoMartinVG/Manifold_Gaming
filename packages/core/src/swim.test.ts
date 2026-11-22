import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { SWIM } from './character';
import { WATER_SYSTEM } from './features/water';
import { stateHash } from './hash';
import { initPhysics } from './physics';
import type { PlayerInput } from './types';
import { World } from './world';

beforeAll(initPhysics);

const CAPSULE = { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } as const;
/** The water's surface, over a floor at 0: 3 m deep. */
const SURFACE = 3;

/** A floor, water 3 m deep over 20 × 20 m (and a bank 0.4 m over its surface at x > 8), and a character at `at`. */
function pool(at: Vec3, o: { swim?: boolean; water?: boolean; arc?: boolean } = {}) {
  const world = new World({ seed: 1 });
  world.createEntity({
    transform: { position: [0, -0.5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [30, 0.5, 30] } },
  });
  world.createEntity({
    transform: { position: [12, (SURFACE + 0.4) / 2, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [4, (SURFACE + 0.4) / 2, 10] } },
  });
  if (o.water !== false)
    world.createEntity({
      transform: { position: [0, SURFACE / 2, 0], rotation: quat.identity() },
      sensor: { kind: 'water', half: [10, SURFACE / 2, 10], params: { density: [1000] } },
    });
  const me = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: CAPSULE },
    character: {
      player: 1,
      facing: [1, 0, 0],
      can: o.swim === false ? {} : { swim: true },
      // (The forge's S6) A grounded jump's arc, as the shooters' (`GROUNDED` in the character package): 17 m/s² rising.
      ...(o.arc ? { movement: { arc: { height: 1.1, time: 0.36, release: 2, fall: 1.4, terminal: 30, corner: 0.1 } } } : {}),
    },
  });
  const step = (input: PlayerInput = {}, n = 1) => {
    for (let i = 0; i < n; i++) {
      world.applyInputs(new Map([[1, input]]));
      world.step();
    }
  };
  const y = () => me.transform!.position[1];
  return { world, me, step, y };
}

/** How much of the swimmer (1.6 m tall) is under the surface. */
const under = (y: number) => (SURFACE - (y - 0.8)) / 1.6;

/** SWIMMING (the forest's F6, decision 0032): the water holds a body up as much as it is under; diving, breath, hopping out. */
describe('swimming (the forest’s F6)', () => {
  test('the swimmer at the surface, measured: dropped in, it settles at its float line (a fifth out) without bobbing for ever', () => {
    const p = pool([0, 2.5, 0]);
    const ys: number[] = [];
    for (let i = 0; i < 300; i++) {
      p.step();
      ys.push(p.y());
    }
    expect(p.me.character!.mode).toBe('swim');
    // At rest: f ρw/ρb = 1, a part of it under of 800/1000.
    expect(under(p.y())).toBeCloseTo(SWIM.density / 1000, 2);
    expect(Math.abs(p.me.character!.velocity[1])).toBeLessThan(0.005);
    // Its bobbing: how far past the line it went at most, and by when it stayed within a centimeter of it.
    const line = SURFACE + 0.8 - 1.6 * (SWIM.density / 1000);
    const overshoot = Math.max(...ys.map((y) => Math.abs(y - line)).slice(30));
    const settled = ys.findIndex((_, i) => ys.slice(i).every((y) => Math.abs(y - line) < 0.01));
    // Measured on 2026-11-20 (the forest's F6a): 8 mm past its line at most after half a second, within 1 cm of it from
    // step 27 (the water's drag, 2.5 a second, all but stops its bobbing).
    expect(overshoot).toBeLessThan(0.02);
    expect(settled).toBeGreaterThan(0);
    expect(settled).toBeLessThan(60);
    p.world.dispose();
  });

  test('it swims as fast as asked, harder a little faster; slower than it walks', () => {
    const p = pool([-6, 2.5, 0]);
    p.step({}, 120);
    p.step({ move: [1, 0, 0] }, 60);
    expect(p.me.character!.velocity[0]).toBeCloseTo(SWIM.speed, 2);
    p.step({ move: [1, 0, 0], run: true }, 40);
    expect(p.me.character!.velocity[0]).toBeCloseTo(SWIM.run, 2);
    p.world.dispose();
  });

  test('crouching it dives, down to the bottom; let go, the water brings it back up', () => {
    const p = pool([0, 2.5, 0]);
    p.step({}, 120);
    p.step({ crouch: true }, 120);
    expect(p.y()).toBeLessThan(1);
    p.step({}, 240);
    expect(under(p.y())).toBeCloseTo(SWIM.density / 1000, 1);
    p.world.dispose();
  });

  test('its breath runs out under the water a second a second, and comes back out of it', () => {
    const p = pool([0, 2.5, 0]);
    p.step({}, 60);
    expect(p.me.character!.breath).toBeUndefined();
    p.step({ crouch: true }, 300);
    expect(p.me.character!.breath).toBeLessThan(SWIM.breath - 3);
    p.step({}, 60 * 20);
    expect(p.me.character!.breath).toBeUndefined();
    p.world.dispose();
  });

  test('at the surface a jump hops out, onto a bank 0.4 m over the water', () => {
    const p = pool([6, 2.5, 0]);
    p.step({}, 120);
    p.step({ move: [1, 0, 0] }, 40);
    for (let i = 0; i < 60 && p.me.character!.mode === 'swim'; i++) p.step({ move: [1, 0, 0], jump: true });
    p.step({ move: [1, 0, 0] }, 60);
    expect(p.me.transform!.position[0]).toBeGreaterThan(8.5);
    expect(p.y()).toBeGreaterThan(SURFACE + 0.4 + 0.75);
    expect(p.me.character!.grounded).toBe(true);
    p.world.dispose();
  });

  test('(the forge’s S6) one that jumps by its own arc hops out too: against its arc’s gravity, not the world’s', () => {
    const p = pool([6, 2.5, 0], { arc: true });
    p.step({}, 120);
    p.step({ move: [1, 0, 0] }, 40);
    for (let i = 0; i < 60 && p.me.character!.mode === 'swim'; i++) p.step({ move: [1, 0, 0], jump: true });
    p.step({ move: [1, 0, 0], jump: true }, 30);
    p.step({ move: [1, 0, 0] }, 60);
    expect(p.me.transform!.position[0]).toBeGreaterThan(8.5);
    expect(p.y()).toBeGreaterThan(SURFACE + 0.4 + 0.75);
    expect(p.me.character!.grounded).toBe(true);
    p.world.dispose();
  });

  test('one that cannot swim walks on the bottom; with no medium, the water is only a zone', () => {
    const cannot = pool([0, 2.5, 0], { swim: false });
    cannot.step({}, 120);
    expect(cannot.me.character!.mode).toBe('walk');
    expect(cannot.y()).toBeLessThan(1);
    cannot.world.dispose();
    const dry = pool([0, 2.5, 0], { water: false });
    dry.step({}, 120);
    expect(dry.me.character!.mode).toBe('walk');
    dry.world.dispose();
  });

  test('the same swim twice gives the same world', () => {
    const run = () => {
      const p = pool([-4, 2.5, 0]);
      for (let i = 0; i < 400; i++) p.step({ move: [1, 0, 0.3], crouch: i > 120 && i < 200, jump: i > 300 });
      const h = stateHash(p.world);
      p.world.dispose();
      return h;
    };
    expect(run()).toBe(run());
  });
});

/** THINGS IN WATER (the forest's F6): held up as much as they are under (`WATER_SYSTEM`). */
describe('things in water (the forest’s F6)', () => {
  function tank(material: string) {
    const world = new World({ seed: 1 }).attach({ systems: [WATER_SYSTEM] });
    world.createEntity({
      transform: { position: [0, -0.5, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [10, 0.5, 10] } },
    });
    world.createEntity({
      transform: { position: [0, SURFACE / 2, 0], rotation: quat.identity() },
      sensor: { kind: 'water', half: [10, SURFACE / 2, 10], params: { density: [1000] } },
    });
    const crate = world.createEntity({
      transform: { position: [0, SURFACE + 1, 0], rotation: quat.identity() },
      body: { type: 'dynamic', shape: { kind: 'box', halfExtents: [0.5, 0.5, 0.5] }, material },
    });
    for (let i = 0; i < 600; i++) world.step();
    const y = crate.transform!.position[1];
    world.dispose();
    return y;
  }

  test('a crate of wood floats with seven tenths of it under; one of stone sinks to the bottom', () => {
    // Wood, 700 kg/m³: at rest, f = 0.7 of its metre under the surface.
    expect(SURFACE - (tank('wood') - 0.5)).toBeCloseTo(0.7, 1);
    expect(tank('stone')).toBeCloseTo(0.5, 1);
  });
});
