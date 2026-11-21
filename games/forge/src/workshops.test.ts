import { beforeAll, describe, expect, test } from 'vitest';
import { buildNav, findPath } from '@manifold/bots';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { foesIn, foeOf } from './bestiary';
import { FORGE_CARTRIDGE } from './cartridge';
import { pressOf } from './machinery';
import { delveOf } from './rules';

beforeAll(initPhysics);

/** LOS TALLERES (the forge's S5b): built, its monsters by skill, its machinery, its levers' doors and bridges, its ways. */
describe('los talleres, the workshops (the forge’s S5b)', () => {
  test('built on each skill: more monsters the higher, its machines among them; three secrets; its machinery and its doors', () => {
    const counts = ['1', '2', '3'].map((skill) => {
      const d = drive(FORGE_CARTRIDGE, `forge.skill ${skill}\nforge.level workshops`);
      const foes = foesIn(d.world());
      if (skill === '2') {
        const kinds = new Set(foes.map((e) => foeOf(e)!.kind));
        expect([...kinds].sort()).toEqual(['crawler', 'drone', 'sentry', 'turret']);
        expect(delveOf(d.me())!.secretsHere).toBe(3);
        const w = d.world();
        expect([...w.with('body')].filter((e) => pressOf(e))).toHaveLength(3);
        expect([...w.with('body')].filter((e) => e.mechanism?.door)).toHaveLength(2);
        expect([...w.with('sensor')].filter((z) => z.sensor.kind === 'belt')).toHaveLength(1);
        expect([...w.with('health')].filter((e) => e.appearance?.opacity !== undefined)).toHaveLength(1);
        for (const door of ['office_door', 'press_back_door', 'boiler_door', 'foundry_gate'])
          expect(d.named(door).body!.type).toBe('kinematic');
      }
      d.world().dispose();
      return foes.length;
    });
    expect(counts[0]).toBeLessThan(counts[1]!);
    expect(counts[1]).toBeLessThan(counts[2]!);
    expect(counts[1]).toBeGreaterThanOrEqual(25);
  });

  test('the presses’ lever lowers the bay’s two bridges and opens the back corridor; the boilers’ lever opens the foundry and their door back', () => {
    const d = drive(FORGE_CARTRIDGE, 'forge.level workshops');
    const run = (n: number) => {
      for (let i = 0; i < n; i++) d.step({});
    };
    const w = d.world();
    const bridges = [...w.with('body')].filter((e) => e.mechanism?.door);
    // Stowed: standing up on the catwalks' edges, as high as they are long.
    for (const b of bridges) expect(b.transform!.position[1]).toBeGreaterThan(10);
    w.place(d.me(), [-48.6, 0.9, -3]);
    run(5);
    d.step({ use: true });
    run(220);
    for (const b of bridges) expect(b.transform!.position[1]).toBeCloseTo(4.925, 1);
    expect(w.signal('wing_w')).toBe(1);
    expect(d.named('press_back_door').transform!.position[1]).toBeGreaterThan(3);
    // The boilers' lever.
    expect(d.named('foundry_gate').transform!.position[1]).toBeLessThan(3);
    w.place(d.me(), [48.6, 0.9, 7]);
    run(5);
    d.step({ use: true });
    run(150);
    expect(d.named('foundry_gate').transform!.position[1]).toBeGreaterThan(4);
    expect(d.named('boiler_door').transform!.position[1]).toBeGreaterThan(3);
    w.dispose();
  });

  test('the bots’ ways: up the bay’s ramp to its west catwalk, along the press line’s side, round the foundry’s rims', () => {
    const d = drive(FORGE_CARTRIDGE, 'forge.level workshops');
    const nav = buildNav(d.world());
    expect(nav.reason).toBeNull();
    const up = findPath(d.world(), nav, [0, 0, 20], [-15, 5, 0]);
    expect(up).not.toBeNull();
    expect(up!.steps.at(-1)!.at[1]).toBeGreaterThan(4.5);
    expect(findPath(d.world(), nav, [-24, 0, -4], [-32, 0, -4])).not.toBeNull();
    expect(findPath(d.world(), nav, [-14, 0, -28], [14, 0, -52])).not.toBeNull();
    d.world().dispose();
  });
});
