import { describe, expect, test } from 'vitest';
import { heightAt, makeResource, terrainRecipe } from '@manifold/core';
import { LAKE_SURFACE, PLACES, VALLEY } from './valley';

/** The slope at (x, z), in tan θ: |∇h| by differences 0.5 m apart. */
const slope = (x: number, z: number) => {
  const dx = heightAt(VALLEY, x + 0.25, z) - heightAt(VALLEY, x - 0.25, z);
  const dz = heightAt(VALLEY, x, z + 0.25) - heightAt(VALLEY, x, z - 0.25);
  return Math.sqrt(dx * dx + dz * dz) / 0.5;
};
const TAN_30 = 0.5774;

/** THE VALLEY'S LAYOUT (the forest's F2b, decisions 0032 and 0034): what its levels and games lean on. */
describe('the valley’s layout (the forest’s F2b)', () => {
  test('its heights: the same resource every time (its name held: a change to the layout is a change of FOREST_VERSION)', () => {
    const made = makeResource(terrainRecipe(VALLEY));
    expect(made.name).toBe('terrain.8e6dc410');
    expect(made.numbers.length).toBe(501 * 501);
  });

  test('its places on flat ground at their heights; the entrance a pass through the rim; the lake’s basin under its water', () => {
    for (const [x, z] of [PLACES.lake, PLACES.ruins, PLACES.entrance]) expect(slope(x, z), `${x} ${z}`).toBeLessThan(0.05);
    // The clearing and the spring, beside the creek, are flat a few meters off it.
    expect(slope(12, 0)).toBeLessThan(0.05);
    expect(slope(12, -168)).toBeLessThan(0.05);
    expect(heightAt(VALLEY, ...PLACES.entrance)).toBe(6);
    // The rim to either side of the entrance, over 20 m higher.
    expect(heightAt(VALLEY, 100, 225) - 6).toBeGreaterThan(20);
    expect(heightAt(VALLEY, -40, 225) - 6).toBeGreaterThan(20);
    expect(heightAt(VALLEY, ...PLACES.lake)).toBeLessThan(LAKE_SURFACE - 1);
  });

  test('about three quarters of it walkable (30°: what the navigation holds), the rest the rim’s cliffs; the creek’s banks walkable', () => {
    let walkable = 0;
    let n = 0;
    for (let x = -240; x <= 240; x += 4)
      for (let z = -240; z <= 240; z += 4) {
        n++;
        if (slope(x, z) <= TAN_30) walkable++;
      }
    expect(walkable / n).toBeGreaterThan(0.7);
    expect(walkable / n).toBeLessThan(0.85);
    // Across the creek near the bridge, every half meter, no slope over 30°.
    for (let x = -14; x <= 4; x += 0.5) expect(slope(x, 20), `x ${x}`).toBeLessThan(TAN_30);
  });
});
