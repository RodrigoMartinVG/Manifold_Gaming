import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { FAIRY_CARTRIDGE } from './cartridge';
import { flight, lanternsLeft, STRANDED } from './rules';

beforeAll(initPhysics);

const level = (id: string) => {
  const d = drive(FAIRY_CARTRIDGE, `fairy.level ${id}`, { think: true });
  /** `n` steps asking for nothing. */
  const wait = (n: number) => {
    for (let i = 0; i < n; i++) d.step({});
  };
  return { ...d, wait };
};

/** THE FAIRY'S RULES (the forest's F9): lanterns put out until reached, her light filled by them, put back with none. */
describe('the fairy’s rules (the forest’s F9)', () => {
  test('a lantern is out until she reaches it: lit, it fills her light and is where she comes back to', () => {
    const d = level('lanterns');
    d.step({});
    expect(lanternsLeft(d.world())).toBe(5);
    expect(d.named('lantern_1').lamp!.out).toBe(true);
    d.world().place(d.me(), [-8, 11.1, -140]);
    d.wait(3);
    expect(d.named('lantern_1').lamp!.out).toBe(false);
    expect(lanternsLeft(d.world())).toBe(4);
    expect(flight(d.me())!.checkpoint).toEqual([-8, 11.1, -140]);
    d.c().fuel = 0.2;
    d.wait(120);
    expect(d.c().fuel).toBeGreaterThan(0.6);
    d.world().dispose();
  });

  test('on the ground with no light to fly on, a while, and she is back at her last lantern, her light full', () => {
    const d = level('lanterns');
    d.world().place(d.me(), [-12, 8, -125]);
    d.wait(60);
    d.c().fuel = 0;
    for (let i = 0; i < STRANDED * 60 + 60 && flight(d.me())!.lost === 0; i++) d.step({});
    expect(flight(d.me())!.lost).toBe(1);
    expect(d.c().fuel).toBe(1);
    expect(Math.hypot(d.at()[0] + 1, d.at()[2] + 156)).toBeLessThan(0.5);
    d.world().dispose();
  });

  test('the level is done when every lantern is lit', () => {
    const d = level('moths');
    d.step({});
    for (const l of [...d.world().with('lamp')]) if (l.name?.startsWith('lantern_')) l.lamp.out = false;
    d.step({});
    expect(flight(d.me())!.finish).toBeGreaterThan(0);
    d.world().dispose();
  });
});
