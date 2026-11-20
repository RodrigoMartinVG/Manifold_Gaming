import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { DojoCartridge } from './cartridge';
import { runner } from './rules';
import { ROOMS } from './rooms';

beforeAll(initPhysics);

/** The pool's water: its top (the deck is half a metre over it). */
const SURFACE = -0.5;
/** A crate's half size. */
const HALF = 0.4;

/** The pool, played: its room's recipe, player 1 put somewhere (stopped) and left to settle. */
function pool() {
  const d = drive(DojoCartridge, ROOMS.pool!.text);
  const put = (x: number, y: number, z: number, settle = 180) => {
    d.session.registry.run(`dojo.goto ${x} ${y} ${z}`, 'console');
    for (let i = 0; i < settle; i++) d.step();
  };
  return { ...d, put };
}

/**
 * THE POOL (the forest's F10a, decision 0032: a room for each mechanism, opened by its measure): the engine's water as
 * its F6 made it, measured where a person tries it, each number the room's recipe says.
 */
describe('the pool (the forest’s F10a)', () => {
  test('its crates are held up by what of each is under: cork a quarter, wood seven tenths, stone on the bottom', () => {
    const { step, named, world } = pool();
    for (let i = 0; i < 900; i++) step();
    const under = (name: string) => (SURFACE - (named(name).transform!.position[1] - HALF)) / (2 * HALF);
    expect(under('cork')).toBeCloseTo(0.25, 1);
    expect(under('wood')).toBeCloseTo(0.7, 1);
    // (The deep end's bottom, its top at −4.5.)
    expect(named('stone').transform!.position[1] - HALF).toBeCloseTo(-4.5, 1);
    world().dispose();
  });

  test('one swims a fifth out, dives crouched, and with no breath left after 20 s is back at the deck, counted', () => {
    const { step, c, at, put, me, world } = pool();
    put(-2, -1, -8);
    expect(c().mode).toBe('swim');
    // Its body 800 kg/m³ to the water's 1000: a fifth of its 1.6 m out.
    const top = at()[1] + 0.8;
    expect((top - SURFACE) / 1.6).toBeCloseTo(0.2, 1);
    let steps = 0;
    while (steps < 1500 && c().breath !== 0) {
      step({ crouch: true });
      steps++;
      if (c().breath === undefined && steps > 60) break;
    }
    // Back at the deck (its checkpoint, where it started) once its breath ran out: 20 s under the surface, and the
    // seconds it took to go under.
    expect(steps / 60).toBeGreaterThan(20);
    expect(steps / 60).toBeLessThan(21);
    expect(at()[2]).toBeCloseTo(8, 0);
    expect(runner(me())!.falls).toBe(1);
    expect(c().breath).toBeUndefined();
    world().dispose();
  });

  test('a swimmer’s jump hops out over half a metre (the deck), not over 0.8 m (a bank)', () => {
    const out = (x: number, z: number, way: number) => {
      const { step, at, put, world } = pool();
      put(x, -1, z);
      for (let i = 0; i < 90; i++) step({ move: [way, 0, 0] });
      step({ move: [way, 0, 0], jump: true });
      for (let i = 0; i < 120; i++) step({ move: [way, 0, 0] });
      const p = [...at()];
      world().dispose();
      return p;
    };
    // West, the deck: out, walking on it.
    expect(out(-3.5, -9, -1)[1]).toBeCloseTo(0.82, 1);
    // East, the bank of 0.8 m: back in the water.
    expect(out(3.5, -11, 1)[1]).toBeLessThan(SURFACE);
  });
});
