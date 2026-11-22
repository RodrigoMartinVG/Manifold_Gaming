import { beforeAll, describe, expect, test } from 'vitest';
import { buildNav, findPath } from '@manifold/bots';
import { initPhysics, waterAt } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { foesIn, foeOf } from './bestiary';
import { isCracked } from './breakables';
import { FORGE_CARTRIDGE } from './cartridge';
import { delveOf } from './rules';

beforeAll(initPhysics);

/** LA CISTERNA (the forge's S6): built, its monsters by skill, its water and its pumps, its gate, its ways. */
describe('la cisterna, the cistern (the forge’s S6)', () => {
  test('built on each skill: more monsters the higher, the slag among them; four secrets; its water, its cracked walls', () => {
    const counts = ['1', '2', '3'].map((skill) => {
      const d = drive(FORGE_CARTRIDGE, `forge.skill ${skill}\nforge.level cistern`);
      const foes = foesIn(d.world());
      if (skill === '2') {
        const kinds = new Set(foes.map((e) => foeOf(e)!.kind));
        expect([...kinds].sort()).toEqual(['crawler', 'nest', 'sentry', 'spitter', 'walker']);
        expect(delveOf(d.me())!.secretsHere).toBe(4);
        expect(d.me().character!.can.swim).toBe(true);
        expect([...d.world().with('health')].filter((e) => isCracked(e))).toHaveLength(2);
        expect(waterAt(d.world(), [0, 1, 0])!.surface).toBeCloseTo(4.6, 6);
      }
      d.world().dispose();
      return foes.length;
    });
    expect(counts[0]).toBeLessThan(counts[1]!);
    expect(counts[1]).toBeLessThan(counts[2]!);
    expect(counts[1]).toBeGreaterThanOrEqual(25);
  });

  test('each pump lowers the water a stage, in either order; drained, the sluice gate opens', () => {
    for (const order of [
      ['pump_a', 'pump_b'],
      ['pump_b', 'pump_a'],
    ]) {
      const d = drive(FORGE_CARTRIDGE, 'forge.level cistern');
      const w = d.world();
      const surface = () => waterAt(w, [0, 0.1, 0])?.surface ?? 0;
      const use = (name: string) => {
        const at = d.named(name).transform!.position;
        w.place(d.me(), [at[0], at[1] - 0.1, at[2]]);
        for (let i = 0; i < 5; i++) d.step({});
        d.step({ use: true });
        for (let i = 0; i < 330; i++) d.step({});
      };
      expect(d.named('sluice_gate').transform!.position[1]).toBeLessThan(2);
      use(order[0]!);
      expect(surface()).toBeCloseTo(2.6, 3);
      expect(d.named('sluice_gate').transform!.position[1]).toBeLessThan(2);
      use(order[1]!);
      expect(surface()).toBeCloseTo(0.6, 3);
      expect(d.named('sluice_gate').transform!.position[1]).toBeGreaterThan(2.5);
      w.dispose();
    }
  });

  test('the bots’ ways: along the ring, through the aqueduct up to the vaults, from the hall’s floor through the sluice to the crypt', () => {
    const d = drive(FORGE_CARTRIDGE, 'forge.level cistern');
    const nav = buildNav(d.world());
    expect(nav.reason).toBeNull();
    expect(findPath(d.world(), nav, [16, 2.6, -20], [-20, 2.6, 0])).not.toBeNull();
    const up = findPath(d.world(), nav, [-20, 2.6, 0], [-58, 5, 6]);
    expect(up).not.toBeNull();
    expect(up!.steps.at(-1)!.at[1]).toBeGreaterThan(4.5);
    expect(findPath(d.world(), nav, [0, 0, 0], [16, 2.6, -20])).not.toBeNull();
    d.world().dispose();
  });
});
