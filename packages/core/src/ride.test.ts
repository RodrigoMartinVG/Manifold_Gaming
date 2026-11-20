import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { MOUNT_REACH, RIDE_SYSTEM, seatOf } from './features/ride';
import { stateHash } from './hash';
import { initPhysics } from './physics';
import type { PlayerInput } from './types';
import { World } from './world';

beforeAll(initPhysics);

/** A floor, a rider (player 1) at `at`, and a mount (player 9, a stag's size) at the origin looking at −Z. */
function field(at: Vec3 = [1.5, 0.82, 0]) {
  const world = new World({ seed: 1 }).attach({ systems: [RIDE_SYSTEM] });
  world.createEntity({
    transform: { position: [0, -0.5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [40, 0.5, 40] } },
  });
  const rider = world.createEntity({
    name: 'rider',
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } },
    character: { player: 1, facing: [-1, 0, 0] },
  });
  const mount = world.createEntity({
    name: 'stag',
    transform: { position: [0, 0.86, 0], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.3, radius: 0.55 } },
    character: { player: 9, facing: [0, 0, -1], movement: { walk: { speed: 5, run: 10, acceleration: 30 } } },
    mount: { seat: [0, 1.65, 0], rider: null },
  });
  const step = (input: PlayerInput = {}, n = 1, own: PlayerInput = {}) => {
    for (let i = 0; i < n; i++) {
      world.applyInputs(
        new Map<number, PlayerInput>([
          [1, input],
          [9, own],
        ]),
      );
      world.step();
    }
  };
  return { world, rider, mount, step };
}

/** RIDING (the forest's F6, decision 0032: "a character that rides another: the inputs routed"). */
describe('riding (the forest’s F6)', () => {
  test('`use` beside a mount gets on: its body given up, on the seat; the mount goes where its rider asks, not its own player', () => {
    const f = field();
    f.step({}, 30);
    f.step({ use: true });
    expect(f.rider.character!.riding?.mount).toBe(f.mount.id);
    expect(f.rider.body).toBeUndefined();
    expect(f.mount.mount!.rider).toBe(f.rider.id);
    expect(f.mount.character!.rider).toBe(1);
    // Its rider's move takes it; its own player's does nothing.
    f.step({ move: [0, 0, -1] }, 60, { move: [1, 0, 0] });
    expect(f.mount.transform!.position[2]).toBeLessThan(-3);
    expect(Math.abs(f.mount.transform!.position[0])).toBeLessThan(0.05);
    expect(f.rider.transform!.position).toEqual(seatOf(f.mount));
    expect(f.rider.character!.mode).toBe('ride');
    f.world.dispose();
  });

  test('`use` again gets off beside it, its body back; then it walks on its own, and the mount waits', () => {
    const f = field();
    f.step({}, 30);
    f.step({ use: true });
    f.step({}, 5);
    f.step({ use: true });
    expect(f.rider.character!.riding).toBeUndefined();
    expect(f.rider.body?.type).toBe('character');
    expect(f.mount.mount!.rider).toBeNull();
    expect(f.mount.character!.rider).toBeUndefined();
    f.step({}, 60);
    expect(f.rider.character!.grounded).toBe(true);
    const was = [...f.mount.transform!.position];
    f.step({ move: [1, 0, 0] }, 60);
    expect(f.rider.transform!.position[0]).toBeGreaterThan(4);
    expect(f.mount.transform!.position).toEqual(was);
    f.world.dispose();
  });

  test('out of reach, `use` does nothing; the mount gone, its rider gets off where it was', () => {
    const far = field([MOUNT_REACH + 0.5, 0.82, 0]);
    far.step({}, 30);
    far.step({ use: true });
    expect(far.rider.character!.riding).toBeUndefined();
    far.world.dispose();
    const f = field();
    f.step({}, 30);
    f.step({ use: true });
    f.world.removeEntity(f.mount.id);
    f.step({}, 2);
    expect(f.rider.character!.riding).toBeUndefined();
    expect(f.rider.body?.type).toBe('character');
    f.world.dispose();
  });

  test('the same ride twice gives the same world', () => {
    const run = () => {
      const f = field();
      for (let i = 0; i < 300; i++)
        f.step({ use: i === 30 || i === 250, move: i > 40 && i < 240 ? [0.3, 0, -1] : [0, 0, 0], run: i > 120 });
      const h = stateHash(f.world);
      f.world.dispose();
      return h;
    };
    expect(run()).toBe(run());
  });
});
