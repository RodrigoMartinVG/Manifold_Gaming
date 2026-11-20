import { beforeAll, describe, expect, test } from 'vitest';
import type { Vec3 } from '@manifold/common';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { referenceText } from '@manifold/shell/references';
import { PROLOGUE_CARTRIDGE, prologueDone } from '../cartridge';
import { guide, ROUTE, walker } from '../rules';

beforeAll(initPhysics);

/**
 * THE PROLOGUE, PLAYED (the forest's F3e): from the entrance to the spring as a player would: running after the light
 * and stopping a little short of it, so it goes on; at the clearing, where it waits, gathering the three motes; over
 * the bridge and up the creek's west bank; never a jump in its place. The run is its reference replay (decision 0025).
 */
describe('the prologue, played (the forest’s F3e)', () => {
  test('after the light, the three motes at the clearing, over the bridge, to the spring: in about three minutes; a reference', async () => {
    const d = drive(PROLOGUE_CARTRIDGE, '', { done: (s, me) => prologueDone(s.world, me) !== null });
    const { session, at, step, done, me } = d;
    let last: Vec3 = [...at()];
    let most = 0;
    let steps = 0;
    const tick = (move: Vec3 | null) => {
      step(move ? { move, run: true } : {});
      steps++;
      const now = at();
      most = Math.max(most, Math.hypot(now[0] - last[0], now[2] - last[2]));
      last = [...now];
    };
    /** Running towards (x, z) until within `near` m (or `most` steps). */
    const toward = (x: number, z: number, near: number, limit = 3000) => {
      for (let i = 0; i < limit && !done(); i++) {
        const dx = x - at()[0];
        const dz = z - at()[2];
        const far = Math.hypot(dx, dz);
        if (far < near) return true;
        tick([dx / far, 0, dz / far]);
      }
      return false;
    };
    const light = () => session.world.named('light')!;
    for (let i = 0; i < 30; i++) tick(null);
    // After the light to the clearing, where it waits for the motes.
    let waited = false;
    for (let i = 0; i < 6000 && guide(light())!.next <= 2 && !done(); i++) {
      const p = light().transform!.position;
      if (guide(light())!.next === 2 && Math.hypot(p[0] - ROUTE[1]![0], p[2] - ROUTE[1]![1]) < 0.01) {
        waited = true;
        break;
      }
      if (Math.hypot(p[0] - at()[0], p[2] - at()[2]) > 4) toward(p[0], p[2], 4, 1);
      else tick(null);
    }
    expect(waited).toBe(true);
    // It does not go on before the motes: a few seconds beside it, and it is where it was.
    for (let i = 0; i < 120; i++) tick(null);
    expect(guide(light())!.next).toBe(2);
    for (const [x, z] of [
      [-28, 12],
      [26, 20],
      [6, -24],
    ] as const)
      expect(toward(x, z, 0.5)).toBe(true);
    expect(walker(me())!.motes).toBe(3);
    // After it again, to the spring.
    for (let i = 0; i < 20000 && !done(); i++) {
      const p = light().transform!.position;
      if (Math.hypot(p[0] - at()[0], p[2] - at()[2]) > 4) toward(p[0], p[2], 4, 1);
      else tick(null);
    }
    expect(done()).toBe(true);
    // Never a jump in its place: at most running's 7.5 m/s for a step, and a little.
    expect(most).toBeLessThan((7.5 / 60) * 1.2);
    // Three minutes, give or take: between one and a half and five.
    expect(steps / 60).toBeGreaterThan(90);
    expect(steps / 60).toBeLessThan(300);
    await expect(
      referenceText(
        session,
        'The prologue, played from the entrance to the spring: after the light, the three motes, over the bridge.',
        'games/prologue/src/references/prologue.test.ts',
      ),
    ).toMatchFileSnapshot('../../replays/bridge.replay');
    session.world.dispose();
  }, 300_000);
});
