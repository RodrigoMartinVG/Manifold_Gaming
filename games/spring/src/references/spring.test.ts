import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { referenceText } from '@manifold/shell/references';
import { playSpring } from '../play';
import { knight } from '../rules';

beforeAll(initPhysics);

/**
 * THE SPRING, PLAYED (the forest's F5d): each level to its goal as a player does (`play.ts`), its wolves and its fox
 * thinking as a page hosting the match has them: the Rot cleaned, each wolf that comes purified with the light, the
 * mirror, the fox on the plate, the veil; (F6) the lake swum and dived, the young stag ridden; never dimmed, never a
 * jump in its place. Each run is its level's reference
 * replay (decision 0025), the bots' inputs recorded in it as anyone's.
 */
function played(id: string) {
  const r = playSpring(id);
  expect(r.done()).toBe(true);
  expect(knight(r.me())!.dimmed).toBe(0);
  // (No step moves it farther than the fastest here goes in one: the young stag's gallop, 11 m/s.)
  expect(r.most).toBeLessThan((11 / 60) * 1.3);
  const text = referenceText(
    r.session,
    `The spring's level "${id}", played to its goal.`,
    'games/spring/src/references/spring.test.ts',
  );
  r.session.world.dispose();
  return text;
}

describe('the spring, played (the forest’s F5d)', () => {
  test('spring: three stones and a wolf purified, then into the spring; a reference', async () => {
    await expect(played('spring')).toMatchFileSnapshot('../../replays/spring.replay');
  }, 300_000);
  test('ruins: the mirror lights the gate’s crystal, the fox holds the plate, through the door; a reference', async () => {
    await expect(played('ruins')).toMatchFileSnapshot('../../replays/ruins.replay');
  }, 300_000);
  test('cave: the wolf at its mouth, the veil, the two behind it, the first shard; a reference', async () => {
    await expect(played('cave')).toMatchFileSnapshot('../../replays/cave.replay');
  }, 300_000);
  test('lake: swum out, dived to the stone of the Rot on its bottom, the light on it under the water; a reference', async () => {
    await expect(played('lake')).toMatchFileSnapshot('../../replays/lake.replay');
  }, 300_000);
  test('stag: on the young stag, the grove’s step leapt; a reference', async () => {
    await expect(played('stag')).toMatchFileSnapshot('../../replays/stag.replay');
  }, 300_000);
  test('return: on the young stag, back across the valley to the spring at a gallop; a reference', async () => {
    await expect(played('return')).toMatchFileSnapshot('../../replays/return.replay');
  }, 300_000);
});
