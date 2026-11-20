import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics, replayFromText, resimulateOwn } from '@manifold/core';
import { FAIRY_CARTRIDGE } from './cartridge';
import { FAIRY_REPLAYS } from './replays';

beforeAll(initPhysics);

/**
 * ONE'S OWN CHARACTER, RE-SIMULATED AS DECISION 0016 WILL, the fairy's case (0032's table: "Flight: the fairy's mode,
 * velocity and light; one's own character re-simulated with it; the wind is a function"): her flight, her beats and
 * her light (in her state), the breeze a function of the place; she ends every step as recorded.
 */
describe('the fairy, re-simulated (the forest’s F9, decision 0016)', () => {
  test('flying against the wind: her mode, her velocity and her light in her own state', () => {
    const w = resimulateOwn(FAIRY_CARTRIDGE, replayFromText(FAIRY_REPLAYS['wind']!), 1, { window: 30, every: 90 });
    expect(w.length).toBeGreaterThan(20);
    expect(w.filter((x) => x.differs)).toEqual([]);
  });
});
