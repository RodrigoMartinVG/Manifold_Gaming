import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics, replayFromText, resimulateOwn } from '@manifold/core';
import { SPRING_CARTRIDGE } from './cartridge';
import { SPRING_REPLAYS } from './replays';

beforeAll(initPhysics);

/** One level's windows of 30 steps, every `every` steps, re-simulated: how many, and those that differed. */
const windows = (id: string, every: number) =>
  resimulateOwn(SPRING_CARTRIDGE, replayFromText(SPRING_REPLAYS[id]!), 1, { window: 30, every });

/**
 * ONE'S OWN CHARACTER, RE-SIMULATED AS DECISION 0016 WILL (stage 5.5c's harness), the forest's cases (0032): among
 * the creatures (F5), swimming and diving (F6), and riding (F6: its mount is one's own while it rides, the prediction
 * moved to it). The others are put where the recording had them, and it ends every step as recorded.
 */
describe('the spring, re-simulated (the forest’s F5 and F6, decision 0016)', () => {
  test('(F5) among the creatures: the wolf of the spring coming, purified', () => {
    const w = windows('spring', 90);
    expect(w.length).toBeGreaterThan(10);
    expect(w.filter((x) => x.differs)).toEqual([]);
  });

  test('(F6) in the water: swimming out, diving, the light under it', () => {
    const w = windows('lake', 90);
    expect(w.length).toBeGreaterThan(10);
    expect(w.filter((x) => x.differs)).toEqual([]);
  });

  test('(F6) riding: getting on, the young stag driven, the leap over the step', () => {
    const w = windows('stag', 30);
    expect(w.length).toBeGreaterThan(15);
    expect(w.filter((x) => x.differs)).toEqual([]);
  });
});
