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

describe('the spring, played (the forest’s F5d; its two halves since the F10d)', () => {
  test('the light: the spring’s stones and its wolf, the ruins’ mirror and the fox on the plate, the cave’s veil and the first shard; a reference', async () => {
    await expect(played('light')).toMatchFileSnapshot('../../replays/light.replay');
  }, 300_000);
  test('the return: the lake swum and dived, the young stag ridden over the grove’s step, the ride back to the spring; a reference', async () => {
    await expect(played('return')).toMatchFileSnapshot('../../replays/return.replay');
  }, 300_000);
});
