import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { referenceText } from '@manifold/shell/references';
import { playSpring } from '../play';
import { knight } from '../rules';

beforeAll(initPhysics);

/**
 * THE SPRING, PLAYED (the forest's F5d): each level to its goal as a player does (`play.ts`), its wolves and its fox
 * thinking as a page hosting the match has them: the Rot cleaned, each wolf that comes purified with the light, the
 * mirror, the fox on the plate, the veil; never dimmed, never a jump in its place. Each run is its level's reference
 * replay (decision 0025), the bots' inputs recorded in it as anyone's.
 */
function played(id: string) {
  const r = playSpring(id);
  expect(r.done()).toBe(true);
  expect(knight(r.me())!.dimmed).toBe(0);
  expect(r.most).toBeLessThan((7.5 / 60) * 1.3);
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
});
