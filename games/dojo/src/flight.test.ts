import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { DojoCartridge } from './cartridge';
import { ROOMS } from './rooms';

beforeAll(initPhysics);

/** The flight room, played: its recipe, a second on the tower by its lamp. */
function flight() {
  const d = drive(DojoCartridge, ROOMS.flight!.text);
  for (let i = 0; i < 60; i++) d.step();
  return d;
}

/**
 * FLIGHT (the forest's F10a, decision 0032: a room for each mechanism, opened by its measure): the engine's flight (its
 * F9, decision 0037) in the Dojo, on the mannequin, each number its room says: in still air and the dark (ambient 0.05).
 */
describe('flight (the forest’s F10a)', () => {
  test('off the tower with no beat, one lands 13 m out in 4.3 s', () => {
    const { step, at, c, world } = flight();
    step({ move: [0, 0, -1], jump: true });
    let steps = 1;
    while (!c().grounded && steps < 600) {
      step({ move: [0, 0, -1] });
      steps++;
    }
    expect(-at()[2]).toBeCloseTo(13.3, 0);
    expect(steps / 60).toBeCloseTo(4.3, 1);
    world().dispose();
  });

  test('hovering takes three to four beats a second: three let one down, four take one up', () => {
    const hover = (every: number) => {
      const { session, step, at, world } = drive(DojoCartridge, ROOMS.flight!.text);
      session.registry.run('dojo.goto 0 30 -40', 'console');
      step();
      for (let n = 1; n <= 300; n++) step({ jump: n % every === 0 });
      const y = at()[1];
      world().dispose();
      return y;
    };
    expect(hover(20)).toBeLessThan(25);
    expect(hover(15)).toBeGreaterThan(32);
  });

  test('flying on, the lift of its speed holds one up: a beat every 1.3 s climbs slowly, and a full light lasts some 25 s, out near the post at 160 m', () => {
    const { step, at, c, world } = flight();
    step({ move: [0, 0, -1], jump: true });
    let out = -1;
    let outAt = 0;
    let at10 = 0;
    for (let n = 1; n <= 2400 && out < 0; n++) {
      step({ move: [0, 0, -1], jump: n % 80 === 0 });
      if (n === 600) at10 = at()[1];
      if ((c().fuel ?? 1) < 0.02) [out, outAt] = [n / 60, -at()[2]];
    }
    // Between 10 s and the light's end, never down: about a metre a second up.
    expect(at()[1]).toBeGreaterThan(at10);
    expect(out).toBeGreaterThan(24);
    expect(out).toBeLessThan(30);
    expect(outAt).toBeGreaterThan(140);
    expect(outAt).toBeLessThan(165);
    world().dispose();
  });

  test('by the tower’s lamp, an empty light is full again in under two seconds', () => {
    const { step, me, c, world } = flight();
    me().character!.fuel = 0;
    let steps = 0;
    while ((c().fuel ?? 0) < 0.999 && steps < 600) {
      step();
      steps++;
    }
    expect(steps / 60).toBeLessThan(2);
    expect(steps / 60).toBeGreaterThan(1.5);
    world().dispose();
  });
});
