import type { Vec3 } from '@manifold/common';
import { sampleHeights } from './terrain';
import type { World } from './world';

/**
 * THE WIND FROM THE RELIEF (the forest's F4, decision 0032's piece 10): air that follows the ground rises where the
 * wind climbs the slope. At the surface its velocity up is w · ∇h (the kinematic boundary condition: the air cannot
 * go through the ground), fading linearly to nothing `FADE` m above it. The prevailing wind is its game's
 * (`Cartridge.wind`, on the ground's plane); the gliding currents of the canopy come from the terrain itself, not
 * from boxes set by hand. Dot products and differences of the heights: deterministic, without trigonometry. Not in
 * the hash: a function of the place (0032's table), the same on every copy.
 */
export const LIFT_FADE = 40;

/** The air's velocity at `p`: the prevailing wind along the ground, and what the relief makes it rise (m/s). */
export function airAt(world: World, p: Vec3): Vec3 {
  const w = world.wind;
  if (w[0] === 0 && w[2] === 0) return [0, 0, 0];
  for (const e of world.with('body')) {
    const s = e.body.shape;
    if (s.kind !== 'heightfield' || !e.transform) continue;
    const numbers = typeof s.heights === 'string' ? world.resourceOf(s.heights).numbers : s.heights;
    const at = e.transform.position;
    const h = (x: number, z: number) => at[1] + sampleHeights(numbers, s.cols, s.size[0], x - at[0], z - at[2]);
    const ground = h(p[0], p[2]);
    const gx = h(p[0] + 0.5, p[2]) - h(p[0] - 0.5, p[2]);
    const gz = h(p[0], p[2] + 0.5) - h(p[0], p[2] - 0.5);
    const fade = Math.max(0, 1 - (p[1] - ground) / LIFT_FADE);
    return [w[0], Math.max(0, w[0] * gx + w[2] * gz) * fade, w[2]];
  }
  return [w[0], 0, w[2]];
}
