import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics, replayFromText, resimulateOwn } from '@manifold/core';
import { SPRING_CARTRIDGE } from './cartridge';
import { SPRING_REPLAYS } from './replays';

beforeAll(initPhysics);

/** The step at which the knight, in the first half's cave, is pressed against a wolf that moves too (below). */
const PRESSED = 5267;

/** One level's windows of 30 steps, every `every` steps, re-simulated: how many, and those that differed. */
const windows = (id: string, every: number) =>
  resimulateOwn(SPRING_CARTRIDGE, replayFromText(SPRING_REPLAYS[id]!), 1, { window: 30, every });

/**
 * ONE'S OWN CHARACTER, RE-SIMULATED AS DECISION 0016 WILL (stage 5.5c's harness), the forest's cases (0032): among
 * the creatures (F5), swimming and diving (F6), and riding (F6: its mount is one's own while it rides, the prediction
 * moved to it). The others are put where the recording had them, and it ends every step as recorded.
 */
describe('the spring, re-simulated (the forest’s F5 and F6, decision 0016)', () => {
  // (Since the F10d each half is a level of 90 s: its windows farther apart, and the time a whole level's run gets.)
  test('(F5) among the creatures: the wolf of the spring coming, purified; the fox, the wolves of the ruins and the cave', () => {
    const w = windows('light', 150);
    expect(w.length).toBeGreaterThan(30);
    // (But the window on the knight pressed against a wolf of the cave as it moves: the next test.)
    expect(w.filter((x) => x.differs && !(x.from <= PRESSED && PRESSED <= x.to))).toEqual([]);
  }, 180_000);

  /**
   * (The forest's F10d found it, for phase 6) ONE'S OWN PRESSED AGAINST ANOTHER THAT MOVES IN THE SAME STEP: in the cave,
   * at step 5267, the knight walks into a wolf of the Rot that moves too. In the recording the wolf, made first, moves
   * before the knight does, and the knight meets it where it went; re-simulated, the others ask for nothing and stay
   * where the step began, and the knight meets it 5 cm back: its velocity 21 m/s, not 3.09. Decision 0016 predicts one's
   * own against the others where they were last confirmed, so this is the case phase 6 names (what one's own pushes
   * and is pushed by), not this harness's: until then, it fails as said.
   */
  test.fails(
    '(for phase 6) one’s own pressed against a wolf that moves in the same step re-simulates as recorded',
    () => {
      const [w] = resimulateOwn(SPRING_CARTRIDGE, replayFromText(SPRING_REPLAYS.light!), 1, {
        window: 30,
        every: 30,
        first: PRESSED - 17,
      });
      expect(w!.differs).toBeNull();
    },
    180_000,
  );

  test('(F6) in the water: swimming out, diving, the light under it', () => {
    const w = windows('return', 150);
    expect(w.length).toBeGreaterThan(30);
    expect(w.filter((x) => x.differs)).toEqual([]);
  }, 180_000);

  test('(F6) riding: getting on, the young stag driven, the leap over the step, the ride back', () => {
    const w = windows('return', 60);
    expect(w.length).toBeGreaterThan(80);
    expect(w.filter((x) => x.differs)).toEqual([]);
  }, 180_000);
});
