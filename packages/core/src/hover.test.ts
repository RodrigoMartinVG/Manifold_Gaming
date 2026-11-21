import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { HOVER } from './character';
import { initPhysics } from './physics';
import type { PlayerInput } from './types';
import { World } from './world';

beforeAll(initPhysics);

const CAPSULE = { kind: 'capsule', halfHeight: 0.15, radius: 0.3 } as const;

/** A floor and a wall at x = 6, and a character at `at`: hovering (at `speed`, or the defaults), or not. */
function hall(start: Vec3, o: { hover?: boolean; speed?: number } = {}) {
  const world = new World({ seed: 1 });
  world.createEntity({
    transform: { position: [0, -0.5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [30, 0.5, 30] } },
  });
  world.createEntity({
    transform: { position: [6.5, 3, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [0.5, 3, 10] } },
  });
  const me = world.createEntity({
    transform: { position: [...start], rotation: quat.identity() },
    body: { type: 'character', shape: CAPSULE },
    character: {
      player: 1,
      facing: [1, 0, 0],
      can: o.hover === false ? {} : { hover: true },
      ...(o.speed !== undefined ? { movement: { hover: { speed: o.speed, acceleration: HOVER.acceleration } } } : {}),
    },
  });
  const step = (input: PlayerInput = {}, n = 1) => {
    for (let i = 0; i < n; i++) {
      world.applyInputs(new Map([[1, input]]));
      world.step();
    }
  };
  const at = () => me.transform!.position;
  return { world, me, step, at };
}

/**
 * HOVERING (the forge's S5, decision 0038): a machine held up by its own works, for the forge's drones and turrets. No
 * gravity; along the ground and up as it is asked, at its speed; a turret (speed 0) stays where it is put.
 */
describe('hovering (the forge’s S5)', () => {
  test('held up where it is put: two seconds asking nothing, it has not fallen, and its mode is hovering', () => {
    const h = hall([0, 3, 0]);
    h.step({}, 120);
    expect(h.me.character!.mode).toBe('hover');
    expect(h.at()[1]).toBeCloseTo(3, 3);
    // One that does not hover falls to the floor.
    const n = hall([0, 3, 0], { hover: false });
    n.step({}, 120);
    expect(n.at()[1]).toBeLessThan(0.6);
  });

  test('up and along as asked, at its speed: a second up (its input’s move up), then along, stopped by a wall', () => {
    const h = hall([0, 1, 0]);
    h.step({ move: [0, 1, 0] }, 60);
    // Up at 3.5 m/s, reached in 0.35 s: about 3 m in a second.
    expect(h.at()[1]).toBeGreaterThan(3.3);
    expect(h.at()[1]).toBeLessThan(4.6);
    const y = h.at()[1];
    h.step({ move: [1, 0, 0] }, 60);
    // Along, it stops rising (in a third of a second, at its acceleration: some 60 cm more) and keeps that height; it
    // goes as far as the wall (its face at x = 6, its radius 0.3).
    expect(h.at()[1]).toBeGreaterThan(y + 0.4);
    expect(h.at()[1]).toBeLessThan(y + 0.8);
    expect(h.at()[0]).toBeGreaterThan(2.6);
    expect(h.at()[0]).toBeLessThan(5.75);
    h.step({ move: [1, 0, 0] }, 60);
    expect(h.at()[0]).toBeLessThan(5.75);
    expect(h.at()[0]).toBeGreaterThan(5.5);
  });

  test('a turret (speed 0, its game’s number kept: before, `newCharacter` left it out) stays where it is put whatever it is asked, and turns to face what it is told', () => {
    const h = hall([0, 4, 2], { speed: 0 });
    h.step({ move: [1, -1, 0], jump: true, face: [0, 0, 1] }, 90);
    expect(h.at()[0]).toBeCloseTo(0, 3);
    expect(h.at()[1]).toBeCloseTo(4, 3);
    expect(h.at()[2]).toBeCloseTo(2, 3);
    expect(h.me.character!.facing[2]).toBeGreaterThan(0.99);
  });
});
