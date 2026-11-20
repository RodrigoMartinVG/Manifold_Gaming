import { beforeAll, describe, expect, test } from 'vitest';
import type { Vec3 } from '@manifold/common';
import { initPhysics, levelFromText } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { DojoCartridge } from './cartridge';
import { LEVELS } from './levels';
import { createDojo, DOJO_ZONES, runner } from './rules';
import { ROOMS } from './rooms';

beforeAll(initPhysics);

/**
 * ONE TRY IN THE PADDOCK: the knight on foot, or the young stag ridden (put at its start, its rider beside it, `use`),
 * at (x, y, z), running along −Z and jumping once it is past `at` (z); where it ends, once it lands.
 */
function attempt(riding: boolean, start: Vec3, at: number): Vec3 {
  const d = drive(DojoCartridge, ROOMS.paddock!.text);
  const { session, step, me, named } = d;
  const stag = named('young_stag');
  if (riding) {
    session.world.place(stag, start);
    session.registry.run(`dojo.goto ${start[0] + 1.2} ${start[1]} ${start[2]}`, 'console');
    for (let i = 0; i < 40; i++) step();
    step({ use: true });
    step();
    expect(me().character!.riding?.mount).toBe(stag.id);
  } else {
    session.registry.run(`dojo.goto ${start.join(' ')}`, 'console');
    for (let i = 0; i < 40; i++) step();
  }
  const body = () => (riding ? stag : me());
  let jumped = false;
  for (let i = 0; i < 240; i++) {
    const jump: boolean = !jumped && body().transform!.position[2] < at;
    jumped ||= jump;
    step({ move: [0, 0, -1], run: true, jump });
    if (jumped && i > 10 && body().character!.grounded && body().transform!.position[2] < at - 2) break;
  }
  const p: Vec3 = [...body().transform!.position];
  session.world.dispose();
  return p;
}

/** Over a fence at z = 0 (its lane's x), from any of `takeoffs` (m before it). */
const clears = (riding: boolean, x: number, takeoffs: number[]) => takeoffs.some((m) => attempt(riding, [x, 1, 22], m)[2] < -0.8);
/** Across a gap from its runway (2 m up, its end at z = 2) onto its landing, jumping at `z`. */
const across = (riding: boolean, x: number, gap: number, zs: number[]) =>
  zs.some((z) => {
    const p = attempt(riding, [x, 3, 13.5], z);
    return p[1] > 2.5 && p[2] < 2 - gap;
  });

/**
 * THE PADDOCK (the forest's F10a, decision 0032: a room for each mechanism, opened by its measure): the engine's riding
 * (its F6), measured as its room says, each fence and gap tried from the take-offs a person would try.
 */
describe('the paddock (the forest’s F10a)', () => {
  test('`use` beside the young stag gets on it, and again gets off; ridden, it runs at 11 m/s', () => {
    const { step, me, named, walkTo, c, world } = drive(DojoCartridge, ROOMS.paddock!.text);
    const stag = named('young_stag');
    for (let i = 0; i < 30; i++) step();
    walkTo(stag.transform!.position[0] - 1, stag.transform!.position[2], 0.3);
    step({ use: true });
    step();
    expect(c().riding?.mount).toBe(stag.id);
    expect(stag.mount!.rider).toBe(me().id);
    let fastest = 0;
    for (let i = 0; i < 90; i++) {
      step({ move: [0, 0, -1], run: true });
      fastest = Math.max(fastest, Math.hypot(stag.character!.velocity[0], stag.character!.velocity[2]));
    }
    expect(fastest).toBeCloseTo(11, 1);
    for (let i = 0; i < 30; i++) step();
    step({ use: true });
    step();
    expect(c().riding).toBeUndefined();
    expect(stag.mount!.rider).toBeNull();
    world().dispose();
  });

  test('the fences: on foot 2 m, not 2.5; on the stag 2.5, not 3.5', () => {
    // (From 3 or 4 m before the fence, the knight lands on its top, 20 cm wide, and stands there.)
    expect(clears(false, 0, [2, 5])).toBe(true);
    expect(clears(false, 6, [1, 2, 3, 4, 5, 6])).toBe(false);
    expect(clears(true, 6, [4, 6, 8])).toBe(true);
    expect(clears(true, 12, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe(false);
  }, 60_000);

  test('the gaps, 2 m up: on foot not 12 m; on the stag 12 and 16 m, not 20', () => {
    expect(across(false, 19, 12, [2, 2.25, 2.5, 3])).toBe(false);
    expect(across(true, 19, 12, [3])).toBe(true);
    expect(across(true, 24, 16, [2.5])).toBe(true);
    expect(across(true, 29, 20, [2, 2.25, 2.5, 2.75, 3])).toBe(false);
  }, 60_000);

  test('what the Dojo makes its characters able to do is not a mount’s: a young stag moves as its own body does', () => {
    const { step, named, session, world } = drive(DojoCartridge, `${ROOMS.paddock!.text}\ndojo.climb on\ndojo.fly on`);
    step();
    const stag = named('young_stag');
    expect(stag.character!.can.climb).toBeFalsy();
    expect(stag.character!.can.fly).toBeFalsy();
    session.registry.run('dojo.shield on', 'console');
    step();
    expect(stag.game?.['forest.shield']).toBeUndefined();
    world().dispose();
  });

  test('a mount ridden that comes into a zone brings its rider in: a checkpoint is its rider’s; off the void, both are back', () => {
    // A strip of floor with a checkpoint on it, and the void past its end.
    const level = levelFromText(
      `# Manifold level 11
title Riding to the edge
spawn 0 1 8
facing 0 0 -1
box 0 -0.5 0  3 0.5 10  grid  name strip
sensor mount  1.2 0.9 8  0.5 0.5 0.5  facing 0 -1  name stag_stands
sensor checkpoint  0 1 -2  3 1 0.5  name halfway
sensor fall  0 -10 -20  20 2 20  name void`,
      { zones: DOJO_ZONES },
    );
    const dojo = createDojo({ ...LEVELS, edge: level });
    const { step, me, named, c, world } = drive(dojo, 'dojo.level edge');
    const stag = named('young_stag');
    for (let i = 0; i < 30; i++) step();
    step({ use: true });
    step();
    expect(c().riding?.mount).toBe(stag.id);
    // Through the checkpoint, and off the strip's end.
    let checkpoint: Vec3 | null = null;
    for (let i = 0; i < 600 && !checkpoint; i++) {
      step({ move: [0, 0, -1] });
      if (runner(me())!.checkpoint[2] === -2) checkpoint = [...runner(me())!.checkpoint];
    }
    expect(checkpoint).toEqual([0, 1, -2]);
    for (let i = 0; i < 600 && runner(me())!.falls === 0; i++) step({ move: [0, 0, -1] });
    expect(runner(me())!.falls).toBe(1);
    step();
    // Its rider off it, at the checkpoint; the stag where it stood.
    expect(c().riding).toBeUndefined();
    expect(me().transform!.position[2]).toBeCloseTo(-2, 0);
    expect(stag.transform!.position[2]).toBeCloseTo(8, 0);
    world().dispose();
  });
});
