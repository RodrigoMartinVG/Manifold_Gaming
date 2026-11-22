import { beforeAll, describe, expect, test } from 'vitest';
import { vec3, type Vec3 } from '@manifold/common';
import { ALT } from '@manifold/arms';
import { initPhysics } from '@manifold/core';
import { referenceText } from '@manifold/shell/references';
import { foesIn } from '../bestiary';
import { levelOf } from '../play';

beforeAll(initPhysics);

const HERE = 'games/forge/src/references/forge.test.ts';

/**
 * THE FORGE'S LEVELS PLAYED TO THEIR WAY OUT (the forge's S3): as one who knows them would. Each run, a reference replay
 * every browser plays to the same hash.
 */
describe('the forge’s levels, played to their way out', () => {
  test(
    'the range: the scattergun from its pedestal, a target with each weapon, the slam in the pit, the way out by its button',
    { timeout: 120_000 },
    async () => {
      const f = levelOf(0);
      f.wait(20);
      // The corridor, the armory: the scattergun and its shells.
      f.toward(0, -13);
      f.toward(-6.7, -13, 0.15, {}, 200);
      f.toward(-5, -11);
      expect(f.l().owned).toContain('scattergun');
      // The hall: the riveter at the first lane's target, the scattergun's slug at the far one, its blast at another.
      f.toward(0, -13);
      f.toward(0, -18);
      const chestOf = (at: Vec3): Vec3 => vec3.add(at, [0, 0.2, 0]);
      const near = f.targets().find((e) => Math.abs(e.transform!.position[2] + 22) < 1)!;
      f.wait(10, { 'arms.slot2': true });
      f.wait(20);
      f.fireAt(() => chestOf(near.transform!.position), 4);
      const far = f.targets().find((e) => Math.abs(e.transform!.position[2] + 44) < 1)!;
      f.wait(10, { 'arms.slot3': true });
      f.wait(25);
      f.fireAt(() => chestOf(far.transform!.position), 1, true);
      f.toward(0, -24);
      const mid = f.targets().find((e) => Math.abs(e.transform!.position[2] + 28) < 1)!;
      f.fireAt(() => chestOf(mid.transform!.position), 1);
      expect(f.h().struck).toBeGreaterThanOrEqual(6);
      // East, down the steps to the pit: the hammer's slam among its targets.
      f.toward(5.5, -30);
      f.toward(12.5, -30);
      f.toward(13.4, -30, 0.15);
      f.wait(10, { 'arms.slot1': true, face: [1, 0, 0] });
      f.wait(15, { face: [1, 0, 0] });
      const before = f.h().struck;
      f.wait(65, { [ALT]: true, face: [1, 0, 0] });
      f.wait(10, { face: [1, 0, 0] });
      expect(f.h().struck - before).toBeGreaterThanOrEqual(3);
      // Back up, to the hall's north end: the button, the door, the way out.
      f.toward(9, -30);
      f.toward(5, -30);
      f.toward(2.6, -42);
      f.toward(2.6, -45, 0.15);
      f.step({ use: true });
      f.wait(80);
      f.toward(0, -45);
      f.toward(0, -51);
      f.wait(5);
      expect(f.h().finish).toBeGreaterThan(0);
      expect(f.h().downs).toBe(0);
      await expect(
        referenceText(f.session, 'The range: the scattergun, a target with each weapon, the slam in the pit, the way out.', HERE),
      ).toMatchFileSnapshot('../../replays/range.replay');
      f.world().dispose();
    },
  );

  test(
    'la boca: the yard, the gatehouse and its armory’s ambush, the yellow key, the stash, the wall-walk, the shed, the yellow door, the recess, the cage',
    { timeout: 300_000 },
    async () => {
      const f = levelOf(1);
      f.wait(20);
      // The cut, the gate: the yard's pack and the wall-walk's sentries.
      expect(f.go(0, 31.5)).toBe(true);
      f.fight();
      f.wait(60);
      f.fight();
      f.go(0, 20);
      f.fight();
      // The gatehouse: its hall, its armory (the scattergun, the closets' ambush), its shells.
      f.go(-16, 14.5);
      f.go(-22, 14.5);
      f.fight();
      f.go(-29, 14);
      f.go(-34.2, 14);
      expect(f.l().owned).toContain('scattergun');
      f.fight();
      f.wait(60);
      f.fight();
      f.go(-38.5, 11);
      f.go(-33, 14);
      f.go(-28.6, 14);
      f.fight();
      // Up its stair: the yellow key by the window, the stash behind its button.
      f.go(-25.5, 10.8);
      expect(f.go(-25.5, 3)).toBe(true);
      f.fight();
      f.go(-20.8, 0);
      expect(f.h().keys).toBe(1 << 2);
      f.go(-33, 3);
      f.step({ use: true });
      f.wait(70);
      f.go(-35.6, -5);
      // Over the wall-walk to the shed's gallery, down its stair, through the shed, back to the yard.
      f.go(-26, -8);
      f.go(-18.2, -8);
      f.go(0, -8);
      f.fight();
      f.go(18.2, -8);
      f.fight();
      f.go(26, -6);
      f.fight();
      f.go(31, -6);
      f.go(32, 4);
      f.go(32, 17.5);
      f.fight();
      f.go(32, 21);
      f.fight();
      f.go(24, 16);
      f.fight();
      f.go(18.2, 16);
      f.go(6, 4);
      f.fight();
      // Through the yellow door into the headframe's yard; the recess in its north cliff; the cage.
      f.go(0, -4);
      f.wait(100);
      expect(f.go(0, -11)).toBe(true);
      f.fight();
      f.wait(60);
      f.fight();
      f.go(-16, -43);
      f.fight();
      f.go(-20.2, -43);
      f.fight();
      f.go(-17.6, -43);
      f.go(-12, -40);
      f.fight();
      f.go(0, -31);
      f.fight();
      f.go(0, -34);
      f.wait(5);
      expect(f.h().finish).toBeGreaterThan(0);
      expect(f.h().secrets).toBe(2);
      expect(f.h().felled).toBeGreaterThanOrEqual(16);
      expect(f.h().downs).toBe(0);
      await expect(
        referenceText(
          f.session,
          'La boca: the yard, the gatehouse and its ambush, the yellow key, the stash, the wall-walk, the shed, the yellow door, the recess, the cage.',
          HERE,
        ),
      ).toMatchFileSnapshot('../../replays/pithead.replay');
      f.world().dispose();
    },
  );

  test(
    'los talleres: the bay, the press line and its lever, the bridges, the niche, the boilers and the rotary, their lever, the foundry and the red key, the office, its cage',
    { timeout: 600_000 },
    async () => {
      const f = levelOf(2);
      f.wait(20);
      // The arrival: the scattergun and its shells; into the bay, its sentries, drones and turret.
      f.toward(0, 31, 0.5);
      f.toward(1.8, 29, 0.5);
      expect(f.l().owned).toContain('scattergun');
      expect(f.go(0, 22)).toBe(true);
      f.fight();
      f.go(-6, 14);
      f.fight();
      f.go(-14, 2);
      f.fight();
      // West, the press line: under each press while it is up, its sentries; the end wall's turret, shot when it opens.
      f.go(-19, 0);
      f.go(-25, -3.5);
      f.fight();
      for (const [x, next] of [
        [-28, -31.5],
        [-35, -38.5],
        [-42, -45],
      ] as const) {
        f.go(x + 2.2, 0, 0.4);
        f.fight();
        f.pressUp(x, 0);
        expect(f.toward(next, 0, 0.4)).toBe(true);
        f.fight();
      }
      expect(f.h().downs).toBe(0);
      // Off the belt (it would carry it on), then the end wall's turret: waited for, shot when it opens.
      f.go(-44.5, -3.5, 0.4);
      const turretNear = () => foesIn(f.world()).some((e) => e.transform!.position[0] < -48);
      for (let i = 0; i < 900 && turretNear(); i++) {
        if (f.visibleFoes().length) f.fight();
        else f.step({ ...f.aimAt([-49.4, 3.5, 0]) });
      }
      // The double on its pedestal; the lever (the bridges lowered, the back corridor's door open); back by the corridor.
      f.go(-45.9, 3, 0.4);
      expect(f.l().owned).toContain('double');
      f.go(-48.6, -3, 0.4);
      f.step({ use: true });
      f.wait(80);
      f.fight();
      f.go(-47.5, -5.5, 0.4);
      f.go(-47.5, -8.5, 0.4);
      f.fight();
      f.go(-30, -8.5, 0.4);
      f.fight();
      expect(f.go(-17, -8.5, 0.4)).toBe(true);
      f.fight();
      // Up the ramp, along the west catwalk, across the bridges to the east one; its niche (a secret), its rivets.
      f.go(-10, 10, 0.4);
      f.go(-10, 25.4, 0.4);
      f.go(-14.5, 25.4, 0.4);
      f.go(-14.5, 0, 0.4);
      f.fight();
      expect(f.go(14.5, 0, 0.4)).toBe(true);
      expect(f.at()[1]).toBeGreaterThan(5);
      f.fight();
      f.go(15, 19.5, 0.4);
      f.go(19.6, 19.8, 0.25);
      expect(f.h().secrets).toBe(1);
      f.go(15, 19.5, 0.4);
      f.go(15, -12, 0.25);
      f.fight();
      // East at catwalk height, the boilers: their catwalk, the rotary, down the ramp, their lever, back by their door.
      f.go(15, 0, 0.5);
      f.go(19.5, 0, 0.4);
      f.go(23, 1.5, 0.3);
      f.fight();
      f.go(23.5, -8, 0.5);
      f.fight();
      f.go(40, -8, 0.5);
      f.fight();
      expect(f.l().owned).toContain('rotary');
      f.go(47.5, -7.5, 0.5);
      f.fight();
      f.go(48, 5, 0.5);
      f.fight();
      f.go(48.6, 7, 0.4);
      f.step({ use: true });
      f.wait(60);
      f.fight();
      f.go(40, 7.5, 0.5);
      f.fight();
      f.go(23, 7.2, 0.5);
      f.fight();
      expect(f.go(16, 7.2, 0.5)).toBe(true);
      f.fight();
      // North through the foundry's gate: its rims' health and shells, across the pit by its span to the red key, back.
      f.go(0, -16, 0.5);
      f.go(0, -24, 0.4);
      f.fight();
      f.go(0, -28, 0.4);
      f.fight();
      f.go(-14, -28, 0.3);
      f.fight();
      f.go(14, -28, 0.3);
      f.fight();
      f.go(0, -29.5, 0.3);
      f.go(0, -40, 0.3);
      f.fight();
      f.go(0, -52, 0.15);
      f.fight();
      expect(f.h().keys).toBe(1);
      f.go(0, -40, 0.3);
      f.go(0, -28, 0.3);
      f.fight();
      f.go(0, -18, 0.4);
      // Up again, along the catwalks to the office's door (the red key): its sentries, its cage.
      f.go(-10, 10, 0.4);
      f.go(-10, 25.4, 0.4);
      f.go(-14.5, 25.4, 0.4);
      f.go(-14.5, -18, 0.4);
      f.go(-4.2, -18, 0.4);
      f.fight();
      expect(f.go(-4.2, -21.5, 0.4)).toBe(true);
      f.fight();
      f.go(-5, -22.5, 0.4);
      f.go(-7.5, -22.5, 0.4);
      f.wait(10);
      expect(f.h().finish).toBeGreaterThan(0);
      expect(f.h().felled).toBeGreaterThanOrEqual(24);
      expect(f.h().downs).toBe(0);
      await expect(
        referenceText(
          f.session,
          'Los talleres: the bay, the press line and its lever, the bridges, the niche, the boilers and the rotary, their lever, the foundry and the red key, the office, its cage.',
          HERE,
        ),
      ).toMatchFileSnapshot('../../replays/workshops.replay');
      f.world().dispose();
    },
  );

  test(
    'la cisterna: the gallery and the suit, under the water to the sunk room, the alcove, the ledge and the pump house, its pump, the ring, the aqueduct, the vaults and the launcher, the cache, the second pump, the floor, the sluice and the crypt, the red key, the niche, the red door, the cage',
    { timeout: 900_000 },
    async () => {
      const f = levelOf(3);
      f.wait(20);
      // The corridor onto the gallery: the scattergun, its shells, the suit.
      f.toward(0, 40, 0.5);
      f.toward(-1, 34, 0.4);
      f.toward(1, 33, 0.4);
      f.toward(1, 34.8, 0.4);
      f.toward(-14, 34.8, 0.4);
      f.toward(-14, 33, 0.4);
      expect(f.l().owned).toContain('scattergun');
      // Into the water: to the south-west corner, under, through the way to the room, its platform.
      f.toward(-14, 29, 0.4, {}, 200);
      f.swim(-20, 24, { near: 0.8 });
      f.swim(-30, 24, { dive: true, near: 0.8 });
      f.swim(-34, 24, { near: 0.8 });
      f.swim(-36.5, 24, { out: true });
      f.toward(-37, 22, 0.3, {}, 200);
      f.toward(-37, 26.5, 0.3, {}, 300);
      expect(f.h().secrets).toBe(1);
      // Back under the way to the hall, across it to the north alcove (hopped into: its pack and rivets).
      f.toward(-34, 24, 0.5, {}, 200);
      f.swim(-33, 24, { near: 0.8, most: 200 });
      f.swim(-21, 24, { dive: true, near: 0.8, most: 600 });
      f.swim(-16, 13, { near: 1 });
      f.swim(-16, 2, { near: 1 });
      f.swim(-6, -2, { near: 1 });
      f.swim(-6, -16, { near: 1 });
      f.swim(-2, -19.5, { near: 0.8 });
      f.swim(-2, -23.2, { out: true });
      f.toward(-2.8, -23.6, 0.3, {}, 200);
      f.toward(-1, -23.6, 0.3, {}, 200);
      // Back into the water, east to the ledge, hopped onto; the pump house's door.
      f.toward(-2, -21.5, 0.4, {}, 200);
      f.swim(-2, -16, { near: 1 });
      f.swim(16, -2, { near: 1 });
      f.swim(19.5, 1, { out: true });
      f.fight();
      f.go(20, 6.5, 0.4);
      f.fight();
      f.go(25, 6.5, 0.4);
      f.fight();
      f.finish();
      f.go(28, 8, 0.4);
      f.fight();
      f.go(30, 10, 0.4);
      expect(f.l().owned).toContain('double');
      f.go(31.9, 6, 0.3);
      f.use(60);
      // Down its stairs to the low corridor, onto the ring (out of the water now).
      f.go(28, 1, 0.4);
      f.go(28, -9, 0.4);
      f.fight();
      f.go(24, -10, 0.4);
      f.fight();
      f.go(20, -10, 0.4);
      f.go(20, -20, 0.4);
      f.fight();
      f.finish();
      // West along the ring's north side, over the sluice's slab; south along the west side to the aqueduct.
      f.go(4, -20, 0.4);
      f.fight();
      f.finish();
      f.go(-12, -20, 0.4);
      f.go(-20, -20, 0.4);
      f.fight();
      f.finish();
      f.go(-20, 0, 0.4);
      f.fight();
      f.go(-25, 0, 0.4);
      f.go(-40, 0, 0.4);
      f.fight();
      f.go(-46, 0, 0.4);
      f.go(-51, 0, 0.4);
      f.fight();
      f.finish();
      // The launcher; those who come when it is taken.
      f.go(-56, 0, 0.4);
      f.go(-58, 0, 0.3);
      expect(f.l().owned).toContain('launcher');
      f.wait(40);
      f.fight();
      f.finish();
      f.fight();
      f.finish();
      // The cracked wall: a rocket at it from six metres; its cache.
      f.go(-58, 8, 0.4);
      f.wait(10, { 'arms.slot6': true });
      f.wait(25);
      f.fireAt(() => [-58, 6.25, 14.2], 1);
      f.wait(30);
      f.go(-58, 13, 0.4);
      f.go(-58, 16, 0.3);
      f.go(-59, 16.6, 0.3);
      f.go(-57, 16.6, 0.3);
      // The second pump.
      f.go(-58, 10, 0.4);
      f.go(-63.6, 6, 0.3);
      f.use(60);
      // Back down the stairs, through the aqueduct, round the ring, down its north-west ramp to the hall's floor.
      f.go(-56, 0, 0.4);
      f.go(-49, 0, 0.4);
      f.go(-44, 0, 0.4);
      f.go(-23, 0, 0.4);
      f.go(-20, -3, 0.4);
      f.go(-20, -19.5, 0.4);
      f.go(-16.5, -18.5, 0.4);
      f.go(-16.5, -7, 0.4);
      f.fight();
      f.finish();
      f.go(-6, 12, 0.4);
      f.fight();
      f.finish();
      f.go(6, -2, 0.4);
      f.fight();
      f.finish();
      // The sluice: under the slab, through the gate, to the crypt.
      f.go(-12, -14, 0.4);
      f.go(-12, -21, 0.4);
      f.go(-12, -30, 0.4);
      f.go(-12, -43, 0.4);
      f.fight();
      f.finish();
      f.go(-12, -48, 0.4);
      f.fight();
      f.finish();
      f.go(-10, -56, 0.4);
      f.fight();
      f.finish();
      f.go(-10, -63.5, 0.3);
      f.fight();
      f.finish();
      // The crypt's cracked wall: a rocket; its niche.
      f.go(-2, -54.5, 0.4);
      f.wait(10, { 'arms.slot6': true });
      f.wait(25);
      f.fireAt(() => [4.2, 1.5, -54.5], 1);
      f.wait(30);
      f.go(3, -54.5, 0.4);
      f.go(6.6, -55.5, 0.3);
      f.go(6.6, -53.5, 0.3);
      // Back through the sluice to the floor, up the north-east ramp to the ring, the red door, its way, the cage.
      f.go(-1, -54.5, 0.4);
      f.go(-12, -45, 0.4);
      f.go(-12, -23, 0.4);
      f.go(-12, -16, 0.4);
      f.go(6, -5, 0.4);
      f.go(6, -19, 0.4);
      f.go(12, -20, 0.4);
      f.go(12, -24, 0.4);
      f.fight();
      f.go(12, -38, 0.4);
      f.fight();
      f.go(12, -42.5, 0.3);
      f.wait(10);
      expect(f.h().finish).toBeGreaterThan(0);
      expect(f.h().secrets).toBe(4);
      expect(f.h().felled).toBeGreaterThanOrEqual(36);
      expect(f.h().downs).toBe(0);
      await expect(
        referenceText(
          f.session,
          'La cisterna: the gallery and the suit, under the water to the sunk room, the alcove, the ledge and the pump house, its pump, the ring, the aqueduct, the vaults and the launcher, the cache, the second pump, the floor, the sluice and the crypt, the red key, the niche, the red door, the cage.',
          HERE,
        ),
      ).toMatchFileSnapshot('../../replays/cistern.replay');
      f.world().dispose();
    },
  );
});
