import { beforeAll, describe, expect, test } from 'vitest';
import { FIREARMS_ATTACK, ALT, loadoutOf } from '@manifold/arms';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { FORGE_CARTRIDGE } from './cartridge';
import { delveOf } from './rules';

beforeAll(initPhysics);

/** The range, played: steering toward points as a person does; `put` only to start a measure. */
function range() {
  const d = drive(FORGE_CARTRIDGE, 'forge.level range');
  const toward = (x: number, z: number, near = 0.3, extra: Record<string, number | boolean> = {}, max = 900) => {
    for (let i = 0; i < max; i++) {
      const p = d.at();
      const far = Math.hypot(x - p[0], z - p[2]);
      if (far < near) return true;
      d.step({ move: [(x - p[0]) / far, 0, (z - p[2]) / far], ...extra });
    }
    return false;
  };
  const wait = (n: number, input: Record<string, number | boolean> = {}) => {
    for (let i = 0; i < n; i++) d.step(input);
  };
  const put = (x: number, y: number, z: number) => {
    d.world().place(d.me(), [x, y, z]);
    wait(30);
  };
  const l = () => loadoutOf(d.me())!;
  const h = () => delveOf(d.me())!;
  return { ...d, toward, wait, put, l, h };
}

/**
 * THE RANGE (the forge's S3): its structure built with its door, the delver with its hammer and riveter, the scattergun
 * on its pedestal, the targets that stand again, the way out by its button.
 */
describe('the forge’s range (the forge’s S3)', () => {
  test('built: its structure one mesh, its door made from its lines, eleven targets standing, the delver with its loadout', () => {
    const r = range();
    expect(r.named('range').body!.shape.kind).toBe('mesh');
    expect(r.named('exit_door').body!.type).toBe('kinematic');
    const targets = [...r.world().with('health')].filter((e) => e.game?.['forge.target']);
    expect(targets).toHaveLength(11);
    expect([r.l().owned, r.l().held, r.l().ammo.rivets, r.l().loaded.riveter]).toEqual([['hammer', 'riveter'], 'hammer', 36, 12]);
    r.world().dispose();
  });

  test('the scattergun on its pedestal: walked to, taken, raised; its shells beside it', () => {
    const r = range();
    r.wait(20);
    r.toward(0, -13);
    r.toward(-6.7, -13, 0.15, {}, 200);
    expect(r.at()[0]).toBeLessThan(-6.5);
    r.wait(20);
    expect(r.l().owned).toContain('scattergun');
    expect(r.l().held).toBe('scattergun');
    r.toward(-5, -11);
    r.wait(10);
    expect(r.l().ammo.shells).toBe(8 + 12);
    r.world().dispose();
  });

  test('a target struck down stands again a second and a half later, whole; the hits are counted', () => {
    const r = range();
    r.put(0, 0.9, -24);
    r.wait(20, { 'arms.slot2': true });
    r.wait(20);
    // The target 4 m ahead (at z −28): rivets at its chest.
    const chest = -Math.atan2(0.44, 4) / (Math.PI / 2);
    for (let k = 0; k < 6; k++) {
      r.step({ [FIREARMS_ATTACK]: true, pitch: chest });
      r.wait(14, { pitch: chest });
    }
    const target = [...r.world().with('health')].find(
      (e) => e.game?.['forge.target'] && Math.abs(e.transform!.position[2] + 28) < 1,
    )!;
    expect(target.health!.down).toBeGreaterThanOrEqual(0);
    expect(r.h().struck).toBeGreaterThanOrEqual(4);
    r.wait(100);
    expect(target.health!.down).toBe(-1);
    expect(target.health!.points).toBe(80);
    r.world().dispose();
  });

  test('the hammer’s slam, charged in the pit, throws and hurts the targets round it', () => {
    const r = range();
    r.put(13.2, -0.6, -30);
    const before = r.h().struck;
    r.wait(70, { [ALT]: true, yaw: 0 });
    r.step();
    r.wait(5);
    expect(r.h().struck - before).toBeGreaterThanOrEqual(3);
    r.world().dispose();
  });

  test('the way out: the button opens its door, and through it the level is done', () => {
    const r = range();
    r.put(2.6, 0.9, -42);
    r.toward(2.6, -45, 0.15);
    r.step({ use: true });
    r.wait(80);
    r.toward(0, -45);
    expect(r.toward(0, -51)).toBe(true);
    r.wait(5);
    expect(r.h().finish).toBeGreaterThan(0);
    r.world().dispose();
  });
});

/**
 * (The forge's S4b) ITS LEVELS IN THE ORDER THEY ARE PLAYED: with La boca beside the range, the range first in the
 * alphabet no more, the level built when none is asked for is still the range, and a delve's `place` its level's in the
 * run (by name, La boca took both, and the range's reference replay changed hash for nothing).
 */
describe('the forge’s levels, in the order they are played (the forge’s S4b)', () => {
  test('the range built when none is asked for; each delve’s place its level’s in the run', () => {
    const first = drive(FORGE_CARTRIDGE, '');
    expect(first.world().origin?.title).toBe('The range');
    expect(delveOf(first.me())!.place).toBe(0);
    first.world().dispose();
    const second = drive(FORGE_CARTRIDGE, 'forge.level pithead');
    expect(delveOf(second.me())!.place).toBe(1);
    second.world().dispose();
  });
});
