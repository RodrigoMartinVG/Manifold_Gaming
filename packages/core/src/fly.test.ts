import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { FLY } from './character';
import { stateHash } from './hash';
import { initPhysics } from './physics';
import type { PlayerInput } from './types';
import { World } from './world';

beforeAll(initPhysics);

/** The fairy's body (decision 0037): a capsule 0.6 m tall. */
const FAIRY = { kind: 'capsule', halfHeight: 0.15, radius: 0.15 } as const;

/** A floor 200 m wide, and a flyer at `at` with velocity `v`, in a world as lit as `ambient`, with `wind`. */
function sky(at: Vec3, o: { v?: Vec3; ambient?: number; wind?: Vec3; fly?: boolean } = {}) {
  const world = new World({ seed: 1 }).attach({ wind: o.wind ?? [0, 0, 0] });
  world.ambient = o.ambient ?? 1;
  world.createEntity({
    transform: { position: [0, -0.5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [100, 0.5, 100] } },
  });
  const me = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: FAIRY },
    character: { player: 1, facing: [1, 0, 0], can: o.fly === false ? {} : { fly: true } },
  });
  if (o.v) me.character!.velocity = [...o.v];
  const step = (input: PlayerInput = {}, n = 1) => {
    for (let i = 0; i < n; i++) {
      world.applyInputs(new Map([[1, input]]));
      world.step();
    }
  };
  const p = () => me.transform!.position;
  const c = () => me.character!;
  return { world, me, step, p, c };
}

/** FLYING (the forest's F9, decision 0037): 0032's equation, a wing beat, light as fuel. */
describe('flying (the forest’s F9)', () => {
  test('measured: launched at 8 m/s from 20 m with its wings out, it glides on its speed and sinks as it slows', () => {
    const s = sky([0, 20, 0], { v: [8, 0, 0] });
    let air = 0;
    const heights: number[] = [];
    for (let i = 0; i < 1200 && !s.c().grounded; i++) {
      s.step();
      air++;
      if (i % 30 === 0) heights.push(s.p()[1]);
    }
    expect(s.c().grounded).toBe(true);
    // Fast, near level at first (the lift of 8 m/s is all of gravity's); as the drag slows it, it sinks.
    expect(heights[1]!).toBeGreaterThan(19.5);
    const distance = s.p()[0];
    // Measured on 2026-11-20 (the forest's F9a): 3.8 s in the air, 10 m flown before it lands (with no wind, the drag
    // of 0.12/m takes its speed within a second or two: a fairy is light; it flies by beating, and the wind carries it).
    expect(air / 60).toBeGreaterThan(3);
    expect(distance).toBeGreaterThan(8);
    s.world.dispose();
  });

  test('measured: beats hold it up, about three a second level, each spending its light', () => {
    const rate = (every: number) => {
      const s = sky([0, 20, 0]);
      for (let i = 0; i < 360; i++) s.step(i % every === 0 ? { jump: true } : {});
      const y = s.p()[1];
      const fuel = s.c().fuel!;
      s.world.dispose();
      return { y, fuel };
    };
    // A beat every 15 steps (four a second): it climbs; every 30 (two): it sinks.
    const four = rate(15);
    const two = rate(30);
    expect(four.y).toBeGreaterThan(16);
    expect(two.y).toBeLessThan(four.y - 3);
    // In full light (1) its fuel fills faster than four beats a second spend it: full.
    expect(four.fuel).toBe(FLY.most);
    const dark = sky([0, 20, 0], { ambient: 0 });
    for (let i = 0; i < 720; i++) dark.step(i % 15 === 0 ? { jump: true } : {});
    // In the dark: twelve seconds of four beats a second and its burn, 12 × (4 × 0.02 + 0.05) = 1.56 of it: it ran out.
    expect(dark.c().fuel).toBeLessThan(FLY.beat);
    dark.world.dispose();
  });

  test('out of light, a beat does nothing: it glides down', () => {
    const s = sky([0, 20, 0], { ambient: 0 });
    s.step({}, 2);
    s.c().fuel = 0;
    const before = s.p()[1];
    for (let i = 0; i < 60; i++) s.step(i % 10 === 0 ? { jump: true } : {});
    expect(s.p()[1]).toBeLessThan(before - 3);
    s.world.dispose();
  });

  test('the wind carries it: gliding in a wind, it drifts with the air', () => {
    const s = sky([0, 60, 0], { wind: [0, 0, 6] });
    s.step({}, 240);
    // Measured: 16 m in four seconds, its speed through the air going to nothing as it takes the wind's.
    expect(s.p()[2]).toBeGreaterThan(12);
    expect(Math.abs(s.p()[0])).toBeLessThan(0.5);
    s.world.dispose();
  });

  test('its wings folded (crouching) it dives faster than gliding; asked along, it steers', () => {
    const glide = sky([0, 40, 0], { v: [6, 0, 0] });
    const dive = sky([0, 40, 0], { v: [6, 0, 0] });
    glide.step({}, 60);
    dive.step({ crouch: true }, 60);
    expect(dive.p()[1]).toBeLessThan(glide.p()[1] - 2);
    const steer = sky([0, 40, 0]);
    steer.step({ move: [0, 0, 1] }, 60);
    expect(steer.p()[2]).toBeGreaterThan(1);
    for (const x of [glide, dive, steer]) x.world.dispose();
  });

  test('standing it walks; a jump off the ground takes it into the air, where it flies; one that cannot fly falls as ever', () => {
    const s = sky([0, 0.32, 0]);
    s.step({}, 30);
    expect(s.c().mode).toBe('walk');
    s.step({ jump: true }, 2);
    s.step({}, 3);
    expect(s.c().mode).toBe('fly');
    const cannot = sky([0, 20, 0], { fly: false });
    cannot.step({}, 10);
    expect(cannot.c().mode).toBe('air');
    expect(cannot.c().fuel).toBeUndefined();
    s.world.dispose();
    cannot.world.dispose();
  });

  test('the light fills its fuel: in a lamp’s light it comes back; in the dark it drains', () => {
    const s = sky([0, 0.32, 0], { ambient: 0 });
    s.step({}, 5);
    s.c().fuel = 0.5;
    s.step({}, 120);
    expect(s.c().fuel).toBeCloseTo(0.5 - 2 * FLY.burn, 2);
    s.world.createEntity({
      transform: { position: [0, 2, 0], rotation: quat.identity() },
      lamp: { radius: 6, intensity: 1, signal: null },
    });
    s.step({}, 120);
    expect(s.c().fuel).toBeGreaterThan(0.5);
    s.world.dispose();
  });

  test('the same flight twice gives the same world', () => {
    const run = () => {
      const s = sky([0, 10, 0], { wind: [2, 0, 1], ambient: 0.4 });
      for (let i = 0; i < 400; i++) s.step({ jump: i % 14 === 0, move: [Math.sign(200 - i), 0, 0.3], crouch: i > 300 });
      const h = stateHash(s.world);
      s.world.dispose();
      return h;
    };
    expect(run()).toBe(run());
  });
});
