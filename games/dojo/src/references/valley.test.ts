import { beforeAll, describe, expect, test } from 'vitest';
import type { Vec3 } from '@manifold/common';
import { terrainNavOf } from '@manifold/bots';
import { heightAt, initPhysics } from '@manifold/core';
import { FOREST_ZONES, PLACES, VALLEY } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { referenceText } from '@manifold/shell/references';
import { DojoCartridge } from '../cartridge';
import { ROOMS } from '../rooms';

beforeAll(initPhysics);

/** Where the spring's flat is, off the creek. */
const SPRING: Vec3 = [12, 0, -168];

/**
 * THE VALLEY, DRIVEN (the forest's F2e, decision 0032): from the entrance, to the south, to the spring, to the north,
 * without teleporting, by a driver that runs towards each corner of the path the navigation over terrain finds,
 * aiming at it every step as a player steers. A second player joins on the way and runs beside the first: the
 * re-simulation's other (resimulation.test.ts). The run is a reference replay (decision 0025): the valley's ground,
 * made by the generator from its layout, played to the same hash in Node and in every browser.
 */
describe('the valley, driven (the forest’s F2e)', () => {
  test('from the entrance to the spring, running, along the path over the ground, never a jump in its place; a reference', async () => {
    const d = drive(DojoCartridge, ROOMS.valley!.text);
    const { session, at, step } = d;
    // Settled on the entrance's flat.
    for (let i = 0; i < 30; i++) step();
    const nav = terrainNavOf(session.world, { avoid: Object.keys(FOREST_ZONES) })!;
    const path = nav.path(at(), SPRING)!;
    expect(path).not.toBeNull();
    let last: Vec3 = [...at()];
    let most = 0;
    let steps = 0;
    const stepTo = (input: Parameters<typeof step>[0]) => {
      step(input);
      steps++;
      if (steps === 60) session.registry.run('players.join 2', 'console');
      // The second player runs where the first does, a little behind.
      const second = [...session.world.with('character')].find((e) => e.character.player === 2);
      if (second) {
        const p = second.transform!.position;
        const dx = at()[0] - p[0];
        const dz = at()[2] - p[2];
        const far = Math.hypot(dx, dz);
        session.setInput(2, far > 2 ? { move: [dx / far, 0, dz / far], run: true } : {});
      }
      const now = at();
      most = Math.max(most, Math.hypot(now[0] - last[0], now[2] - last[2]));
      last = [...now];
    };
    for (const corner of path.slice(1)) {
      for (let i = 0; i < 4000; i++) {
        const dx = corner[0] - at()[0];
        const dz = corner[2] - at()[2];
        const far = Math.hypot(dx, dz);
        if (far < 1.2) break;
        stepTo({ move: [dx / far, 0, dz / far], run: true });
      }
    }
    for (let i = 0; i < 30; i++) stepTo({});
    // At the spring, on its ground.
    expect(Math.hypot(at()[0] - SPRING[0], at()[2] - SPRING[2])).toBeLessThan(2);
    expect(Math.abs(at()[1] - (heightAt(VALLEY, at()[0], at()[2]) + 0.82))).toBeLessThan(0.1);
    // Never a jump in its place: at most running's 7.5 m/s for a step, and a little.
    expect(most).toBeLessThan((7.5 / 60) * 1.2);
    // From the entrance: about 400 m in under a minute and a half.
    expect(steps).toBeLessThan(90 * 60);
    void PLACES;
    await expect(
      referenceText(
        session,
        "The forest's valley, run from its entrance to its spring along the path over its ground, a second player beside.",
        'games/dojo/src/references/valley.test.ts',
      ),
    ).toMatchFileSnapshot('../../replays/forest-valley.replay');
    session.world.dispose();
  }, 300_000);
});
