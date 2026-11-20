import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { referenceText } from '@manifold/shell/references';
import { playFairy } from '../play';
import { flight } from '../rules';

beforeAll(initPhysics);

/**
 * THE FAIRY, PLAYED (the forest's F9): each level to its end as a player does (`play.ts`), flying by the engine's
 * flight in the game's breeze: every lantern reached and lit, her light let fill under each; never put back, never a
 * jump in her place. Each run is its level's reference replay (decision 0025).
 */
function played(id: string) {
  const r = playFairy(id);
  expect(r.done()).toBe(true);
  expect(flight(r.me())!.lost).toBe(0);
  // (No step moves her farther than the fastest she goes: a dive, her wings folded, about 20 m/s.)
  expect(r.most).toBeLessThan((20 / 60) * 1.3);
  const text = referenceText(
    r.session,
    `The fairy's level "${id}", played to its end.`,
    'games/fairy/src/references/fairy.test.ts',
  );
  r.session.world.dispose();
  return text;
}

describe('the fairy, played (the forest’s F9)', () => {
  test('lanterns: down the creek in the dark, five lanterns lit, her light filled at each; a reference', async () => {
    await expect(played('lanterns')).toMatchFileSnapshot('../../replays/lanterns.replay');
  }, 300_000);
  test('wind: east into the breeze, round the old trees, five lanterns; a reference', async () => {
    await expect(played('wind')).toMatchFileSnapshot('../../replays/wind.replay');
  }, 300_000);
  test('moths: six lanterns by the nests of the moths that hunt light, in the clearing and up the creek; a reference', async () => {
    await expect(played('moths')).toMatchFileSnapshot('../../replays/moths.replay');
  }, 300_000);
});
