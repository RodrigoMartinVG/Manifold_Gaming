import { beforeAll, describe, expect, test } from 'vitest';
import { vec3, type Vec3 } from '@manifold/common';
import { ALT } from '@manifold/arms';
import { initPhysics } from '@manifold/core';
import { referenceText } from '@manifold/shell/references';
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
});
