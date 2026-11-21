import { beforeAll, describe, expect, test } from 'vitest';
import type { Vec3 } from '@manifold/common';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { referenceText } from '@manifold/shell/references';
import { DojoCartridge } from '../cartridge';
import { ROOMS } from '../rooms';

beforeAll(initPhysics);

const HERE = 'games/dojo/src/references/architect.test.ts';

/**
 * THE ARCHITECT'S ROOM, PLAYED (the forge's S1): the whole room run through as a person does, never put somewhere; a
 * reference replay (decision 0025): a level of rooms of air and solids, one mesh, its door and its lift, played to the
 * same hash in Node and in every browser.
 */
describe('the architect’s room, played (the forge’s S1)', () => {
  test('up the stairs, off the balcony, the vault by its door, up its lift, round to the court, over the bridge, onto the dais; a reference', async () => {
    const d = drive(DojoCartridge, ROOMS.architect!.text);
    let last: Vec3 = [...d.at()];
    let most = 0;
    const step = (input: Parameters<typeof d.step>[0] = {}) => {
      d.step(input);
      const now = d.at();
      most = Math.max(most, Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]));
      last = [...now];
    };
    const toward = (x: number, z: number, near = 0.3, max = 900) => {
      for (let i = 0; i < max; i++) {
        const p = d.at();
        const far = Math.hypot(x - p[0], z - p[2]);
        if (far < near) return true;
        step({ move: [(x - p[0]) / far, 0, (z - p[2]) / far] });
      }
      return false;
    };
    const wait = (n: number) => {
      for (let i = 0; i < n; i++) step();
    };
    const feet = () => d.at()[1] - 0.8;

    wait(30);
    // Up the open stairs to the landing, onto the balcony, and off its edge into the hall.
    toward(7, -4.6);
    toward(9.5, -4.6);
    expect(toward(9.5, -17.5)).toBe(true);
    expect(feet()).toBeCloseTo(3, 1);
    toward(0, -18);
    toward(0, -12);
    wait(30);
    expect(feet()).toBeCloseTo(0, 1);
    // Under the balcony into the cellar, the button, and through the vault's door.
    toward(2.6, -19.2);
    step({ use: true });
    wait(70);
    expect(toward(0, -22)).toBe(true);
    // The lift's plate: it comes down; onto it, off the plate, and up to the loft.
    toward(2.8, -26);
    wait(130);
    toward(5.5, -26);
    wait(140);
    expect(feet()).toBeCloseTo(3, 1);
    // The loft, the landing, down the stairs, the hall, the doorway, the court.
    toward(9, -24);
    toward(9.5, -18);
    toward(9.5, -5);
    toward(6, -4.6);
    toward(-6, -2.5);
    expect(toward(-10, -2.5)).toBe(true);
    // Across the bridge over the pit, and up the ramp onto the dais.
    toward(-11, -12);
    expect(toward(-21, -12)).toBe(true);
    expect(feet()).toBeCloseTo(0, 1);
    toward(-22.5, -8);
    expect(toward(-22.5, -1)).toBe(true);
    expect(feet()).toBeCloseTo(1.5, 1);
    // Never a jump in its place: the most it moved in a step is a run's, or a fall's.
    expect(most).toBeLessThan(0.3);
    await expect(
      referenceText(
        d.session,
        'The architect: up the stairs, off the balcony, the vault by its door, up its lift, round to the court, over the bridge, onto the dais.',
        HERE,
      ),
    ).toMatchFileSnapshot('../../replays/forge-architect.replay');
    d.world().dispose();
  });
});
