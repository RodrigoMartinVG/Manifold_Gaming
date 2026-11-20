import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics } from '@manifold/core';
import { CHAIN, chain, chainProbe, pendulum, pendulumProbe } from './joints';

beforeAll(initPhysics);

/** THE PENDULUM BESIDE A CHAIN OF JOINTS (the forest's F0d): what Node holds of them; the browsers' are the browser tests'. */
describe('the pendulum beside a chain of joints (the forest’s F0d)', () => {
  test('each steps to the same hash twice; the chain keeps its links’ length, the multibody closer; the pendulum its string’s', () => {
    for (const probe of [pendulumProbe, () => chainProbe('impulse'), () => chainProbe('multibody')]) {
      const once = probe();
      expect(once).toMatch(/^[0-9a-f]{8}$/);
      expect(probe()).toBe(once);
    }
    // Measured (2026-11-20): the impulse joints let the links stretch 2.4 mm, the multibody 0.7.
    expect(chain('impulse').stretch).toBeLessThan(0.005);
    expect(chain('multibody').stretch).toBeLessThan(0.002);
    const [x, y, z] = pendulum();
    expect(Math.hypot(x!, y! - 10, z!)).toBeLessThanOrEqual(CHAIN.links * CHAIN.length + 1e-9);
    // Let go from level, it swung down and back: below the point it hangs from.
    expect(y!).toBeLessThan(10);
  });
});
