import { beforeAll, describe, expect, test } from 'vitest';
import { buildNav, findPath } from '@manifold/bots';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { foesIn } from './bestiary';
import { FORGE_CARTRIDGE } from './cartridge';
import { delveOf } from './rules';

beforeAll(initPhysics);

/** LA BOCA (the forge's S4b): built, its monsters by skill, its ways for the bots, its doors where they are. */
describe('la boca, the pithead (the forge’s S4b)', () => {
  test('built on each skill: more monsters the higher, three secrets, its doors and its yellow door made from its lines', () => {
    const counts = ['1', '2', '3'].map((skill) => {
      const d = drive(FORGE_CARTRIDGE, `forge.skill ${skill}\nforge.level pithead`);
      const n = foesIn(d.world()).length;
      if (skill === '2') {
        expect(delveOf(d.me())!.secretsHere).toBe(3);
        expect(d.named('yellow_door').body!.type).toBe('kinematic');
        expect(d.named('closet_n_door').body!.type).toBe('kinematic');
      }
      d.world().dispose();
      return n;
    });
    expect(counts[0]).toBeLessThan(counts[1]!);
    expect(counts[1]).toBeLessThan(counts[2]!);
    expect(counts[1]).toBeGreaterThanOrEqual(20);
  });

  test('the bots’ ways: from the yard to the gatehouse’s upper room by its stair, and over the wall-walk to the shed’s gallery', () => {
    const d = drive(FORGE_CARTRIDGE, 'forge.level pithead');
    const nav = buildNav(d.world());
    expect(nav.reason).toBeNull();
    const up = findPath(d.world(), nav, [0, 0, 20], [-25, 4, -2]);
    expect(up).not.toBeNull();
    const across = findPath(d.world(), nav, [-25, 4, -2], [26, 4, -2]);
    expect(across).not.toBeNull();
    expect(across!.steps.every((s) => s.at[1] > 3.5)).toBe(true);
    d.world().dispose();
  });
});
