import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { referenceText } from '@manifold/shell/references';
import { playCanopy } from '../play';
import { climber } from '../rules';

beforeAll(initPhysics);

/**
 * THE CANOPY, PLAYED (the forest's F4d): each level to its goal as a player does (`play.ts`): up the bark, liana to
 * liana pumped and let go over the next crown, a gap glided across; never a fall, never a jump in its place. Each run
 * is its level's reference replay (decision 0025).
 */
/** A level played and checked; its replay's text, to be kept in its file. */
function played(id: string) {
  const r = playCanopy(id);
  expect(r.done()).toBe(true);
  expect(climber(r.me())!.falls).toBe(0);
  expect(r.most).toBeLessThan((7.5 / 60) * 1.2);
  const text = referenceText(
    r.session,
    `The canopy's level "${id}", played to its goal.`,
    'games/canopy/src/references/canopy.test.ts',
  );
  r.session.world.dispose();
  return text;
}

describe('the canopy, played (the forest’s F4d)', () => {
  test('first: up the bark and seven lianas to its goal, turning twice, no fall, no jump in its place; a reference', async () => {
    await expect(played('first')).toMatchFileSnapshot('../../replays/first.replay');
  }, 300_000);
  test('current: two lianas, a gap glided across, a liana, a second glide let go over its crown, a liana turning south; a reference', async () => {
    await expect(played('current')).toMatchFileSnapshot('../../replays/current.replay');
  }, 300_000);
  test('owl: up a taller pillar, six lianas round the hill, to the owl’s cage; a reference', async () => {
    await expect(played('owl')).toMatchFileSnapshot('../../replays/owl.replay');
  }, 300_000);
});
