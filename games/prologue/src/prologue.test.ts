import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics, Session } from '@manifold/core';
import { buildTerrainNav } from '@manifold/bots';
import { FOREST_ZONES } from '@manifold/forest';
import { PROLOGUE_CARTRIDGE } from './cartridge';
import { guide, LIGHT, ROUTE } from './rules';

beforeAll(initPhysics);

/** THE PROLOGUE'S RULES (the forest's F3e): its route walkable, the light that waits. */
describe('the prologue’s rules (the forest’s F3e)', () => {
  test('its route, every stretch walkable over the ground but the bridge’s (its deck is walked: the playthrough)', () => {
    const session = new Session(PROLOGUE_CARTRIDGE);
    const nav = buildTerrainNav(session.world, { avoid: Object.keys(FOREST_ZONES) })!;
    for (let k = 1; k < ROUTE.length; k++) {
      const [a, b] = [ROUTE[k - 1]!, ROUTE[k]!];
      if (a[1] === 0 && b[1] === 0) continue; // over the bridge
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
      for (let t = 0; t <= n; t++) {
        const x = a[0] + ((b[0] - a[0]) * t) / n;
        const z = a[1] + ((b[1] - a[1]) * t) / n;
        expect(nav.walkable(x, z), `${x.toFixed(1)} ${z.toFixed(1)}`).toBe(true);
      }
    }
    session.world.dispose();
  });

  test('the light waits for the knight: far from it, it stays where it is; near, it goes at most its speed', () => {
    const session = new Session(PROLOGUE_CARTRIDGE);
    const light = session.world.named('light')!;
    const knight = session.world.named('knight')!;
    session.world.place(knight, [30, 7, 100]);
    const was = [...light.transform!.position];
    for (let i = 0; i < 60; i++) session.step();
    expect(light.transform!.position).toEqual(was);
    session.world.place(knight, [30, 7, 214]);
    session.step();
    session.step();
    const moved = Math.hypot(light.transform!.position[0] - was[0]!, light.transform!.position[2] - was[2]!);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(2 * LIGHT.speed * (1 / 60) + 1e-9);
    expect(guide(light)!.next).toBe(1);
    session.world.dispose();
  });
});
