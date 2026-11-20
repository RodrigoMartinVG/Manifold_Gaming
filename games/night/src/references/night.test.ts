import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { referenceText } from '@manifold/shell/references';
import { playNight } from '../play';
import { knight } from '../rules';

beforeAll(initPhysics);

/**
 * THE NIGHT, PLAYED (the forest's F7): each region taken back as a player does (`play.ts`), its wolves thinking as a
 * page hosting the match has them: every nest cleaned with the light aimed (where it looks and how high), a burst when
 * moths crowd it or a wolf darts in, its light let come back between fights, every beacon lit; never dimmed, never a
 * jump in its place. Each run is its level's reference replay (decision 0025), the bots' inputs recorded in it.
 */
function played(id: string) {
  const r = playNight(id);
  expect(r.done()).toBe(true);
  expect(knight(r.me())!.dimmed).toBe(0);
  expect(r.most).toBeLessThan((7.5 / 60) * 1.3);
  const text = referenceText(
    r.session,
    `The night's level "${id}", played to its end.`,
    'games/night/src/references/night.test.ts',
  );
  r.session.world.dispose();
  return text;
}

describe('the night, played (the forest’s F7)', () => {
  test('bridge: the nest by the bridge cleaned, its wolf purified, the beacon lit; a reference', async () => {
    await expect(played('bridge')).toMatchFileSnapshot('../../replays/bridge.replay');
  }, 300_000);
  test('forest: the pack that circles purified, the nest among the old trees, the beacon; a reference', async () => {
    await expect(played('forest')).toMatchFileSnapshot('../../replays/forest.replay');
  }, 300_000);
  test('caves: the nest in the open, the pack, the nest in the cave’s hall, the last beacon; a reference', async () => {
    await expect(played('caves')).toMatchFileSnapshot('../../replays/caves.replay');
  }, 300_000);
});
