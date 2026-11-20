import { beforeAll, describe, expect, test } from 'vitest';
import type { Vec3 } from '@manifold/common';
import { component, initPhysics } from '@manifold/core';
import { CRYSTAL, ROT, SHINE, type Crystal, type Rot } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { referenceText } from '@manifold/shell/references';
import { DojoCartridge } from '../cartridge';
import { ROOMS } from '../rooms';

beforeAll(initPhysics);

const HERE = 'games/dojo/src/references/rooms.test.ts';

/** A room played with a step counter and a check that it never jumped in its place (more than `most` m in a step). */
function room(name: string) {
  const d = drive(DojoCartridge, ROOMS[name]!.text);
  let last: Vec3 = [...d.at()];
  let most = 0;
  const step = (input: Parameters<typeof d.step>[0] = {}) => {
    d.step(input);
    const now = d.at();
    most = Math.max(most, Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]));
    last = [...now];
  };
  /** Towards (x, z) on what it stands on (or what carries it), every step, until within `near`. */
  const toward = (body: () => Vec3, x: number, z: number, near = 0.3, extra: object = {}, max = 900) => {
    for (let i = 0; i < max; i++) {
      const p = body();
      const dx = x - p[0];
      const dz = z - p[2];
      const far = Math.hypot(dx, dz);
      if (far < near) return true;
      step({ move: [dx / far, 0, dz / far], ...extra });
    }
    return false;
  };
  return { ...d, step, toward, most: () => most };
}

/**
 * THE FOREST'S ROOMS IN THE DOJO, PLAYED (the forest's F10a): each room run through what it measures, by a driver that
 * steers as a person does, never put somewhere; each run a reference replay (decision 0025): the forest's mechanisms
 * the Dojo shows, played to the same hash in Node and in every browser.
 */
describe('the forest’s rooms, played (the forest’s F10a)', () => {
  test('the pool: in from the deck, a swim to the deep end, a dive, up, and out onto the west deck; a reference', async () => {
    const r = room('pool');
    for (let i = 0; i < 30; i++) r.step();
    r.toward(() => r.at(), 0, -9);
    expect(r.c().mode).toBe('swim');
    for (let i = 0; i < 180; i++) r.step({ crouch: true });
    expect(r.c().breath).toBeLessThan(20);
    for (let i = 0; i < 120; i++) r.step({ jump: i % 2 === 0 });
    r.toward(() => r.at(), -4.6, -9, 0.2);
    // Against the wall, settled at the surface.
    for (let i = 0; i < 120; i++) r.step({ move: [-1, 0, 0] });
    r.step({ move: [-1, 0, 0], jump: true });
    for (let i = 0; i < 90; i++) r.step({ move: [-1, 0, 0] });
    // Out, on the deck.
    expect(r.at()[0]).toBeLessThan(-5);
    expect(r.at()[1]).toBeCloseTo(0.82, 1);
    expect(r.most()).toBeLessThan(0.2);
    await expect(
      referenceText(
        r.session,
        'The pool: in from the deck, a swim to the deep end, a dive, up, and out onto the west deck.',
        HERE,
      ),
    ).toMatchFileSnapshot('../../replays/forest-pool.replay');
    r.world().dispose();
  });

  test('the paddock: on the young stag, over the fence of 2.5 m, and off it; a reference', async () => {
    const r = room('paddock');
    const stag = r.named('young_stag');
    const at = () => stag.transform!.position;
    for (let i = 0; i < 30; i++) r.step();
    r.toward(() => r.at(), at()[0] - 1, at()[2]);
    r.step({ use: true });
    r.step();
    expect(r.c().riding?.mount).toBe(stag.id);
    // To the fence of 2.5 m's lane, back from it, and at it running, jumping 6 m before it.
    r.toward(at, 6, 12, 0.5);
    for (let i = 0; i < 30; i++) r.step({ move: [0, 0, -1] });
    let jumped = false;
    for (let i = 0; i < 150; i++) {
      const jump: boolean = !jumped && at()[2] < 6;
      jumped ||= jump;
      r.step({ move: [0, 0, -1], run: true, jump });
      if (at()[2] < -6) break;
    }
    expect(at()[2]).toBeLessThan(-0.8);
    for (let i = 0; i < 60; i++) r.step();
    r.step({ use: true });
    for (let i = 0; i < 30; i++) r.step();
    expect(r.c().riding).toBeUndefined();
    await expect(
      referenceText(r.session, 'The paddock: on the young stag, over the fence of 2.5 m, and off it.', HERE),
    ).toMatchFileSnapshot('../../replays/forest-paddock.replay');
    r.world().dispose();
  });

  test('the mirrors: the crystal at 10 m, the mirror’s, the periscope’s, and the Rot purified; a reference', async () => {
    const r = room('mirrors');
    const lit = (name: string) => component<Crystal>(r.named(name), CRYSTAL)!.lit;
    /** To a lane's mark, turned to look along −Z, and the shield up for a second. */
    const shineAt = (x: number) => {
      r.toward(() => r.at(), x, 13.5, 0.15);
      r.toward(() => r.at(), x, 12, 0.08);
      // (A touch along −Z: it turns to look there, and does not move.)
      for (let i = 0; i < 20; i++) r.step({ move: [0, 0, -0.01] });
      for (let i = 0; i < 60; i++) r.step({ [SHINE]: true });
    };
    for (let i = 0; i < 30; i++) r.step();
    shineAt(-9);
    expect(lit('crystal_10')).toBe(true);
    shineAt(5);
    expect(lit('crystal_mirror')).toBe(true);
    shineAt(12);
    expect(lit('crystal_periscope')).toBe(true);
    shineAt(-13);
    for (let i = 0; i < 90; i++) r.step({ [SHINE]: true });
    expect(component<Rot>(r.named('rot'), ROT)!.purified).toBe(true);
    await expect(
      referenceText(r.session, 'The mirrors: the crystal at 10 m, the mirror’s, the periscope’s, and the Rot purified.', HERE),
    ).toMatchFileSnapshot('../../replays/forest-mirrors.replay');
    r.world().dispose();
  });

  test('flight: off the tower, on along the posts beating, then the wings folded down to the floor; a reference', async () => {
    const r = room('flight');
    for (let i = 0; i < 60; i++) r.step();
    r.step({ move: [0, 0, -1], jump: true });
    for (let n = 1; n <= 900; n++) r.step({ move: [0, 0, -1], jump: n % 80 === 0 });
    expect(r.c().mode).toBe('fly');
    expect(-r.at()[2]).toBeGreaterThan(80);
    for (let i = 0; i < 600 && !r.c().grounded; i++) r.step({ move: [0, 0, -1], crouch: true });
    expect(r.c().grounded).toBe(true);
    for (let i = 0; i < 30; i++) r.step();
    await expect(
      referenceText(
        r.session,
        'Flight: off the tower, on along the posts beating, then the wings folded down to the floor.',
        HERE,
      ),
    ).toMatchFileSnapshot('../../replays/forest-flight.replay');
    r.world().dispose();
  });
});
