import { vec3, type Vec3 } from '@manifold/common';
import { waterAt } from '../../character';
import type { System } from '../../schedule';
import { gravityAt } from '../../gravity';
import type { Shape } from '../../types';
import { STEP, type World } from '../../world';

/**
 * WATER THAT HOLDS THINGS UP, A FEATURE OF ITS OWN (the forest's F6, decision 0032: "zones of a medium ... buoyancy";
 * born as a module, decision 0036): a system the game puts in its schedule, before the physics steps
 * (`Cartridge.systems`). Every moving body in a medium's zone (a zone with a `density`) is held up by what of it is
 * under, Archimedes: a velocity up of g ρw V f / m a second (V its volume, f the part of its height under the surface,
 * m its mass; the physics adds gravity), and dragged by the water, `DRAG` of its velocity a second, as much as it is
 * under. Wood (700 kg/m³) floats with seven tenths under; stone sinks, slowed. Its height and volume come from its
 * shape as it is unturned (a box's, a ball's, a capsule's): good enough for a crate and a log, and the same in every
 * browser. (A character swims instead: its mode, `character/modes.ts`.)
 */
export const DRAG = 1.5;

/** A shape's half height and volume, unturned; null for what it does not know (a compound, a height field). */
function measure(shape: Shape): { half: number; volume: number } | null {
  if (shape.kind === 'box')
    return { half: shape.halfExtents[1], volume: 8 * shape.halfExtents[0] * shape.halfExtents[1] * shape.halfExtents[2] };
  if (shape.kind === 'ball')
    return { half: shape.radius, volume: (4 / 3) * Math.PI * shape.radius * shape.radius * shape.radius };
  if (shape.kind === 'capsule') {
    const r2 = shape.radius * shape.radius;
    return {
      half: shape.halfHeight + shape.radius,
      volume: Math.PI * r2 * (2 * shape.halfHeight) + (4 / 3) * Math.PI * r2 * shape.radius,
    };
  }
  return null;
}

export const WATER_SYSTEM: System = {
  name: 'water',
  before: 'physics',
  run(world: World) {
    for (const e of world.with('body')) {
      if (e.body.type !== 'dynamic' || !e.transform) continue;
      const size = measure(e.body.shape);
      if (!size) continue;
      const at = e.transform.position;
      const bottom: Vec3 = [at[0], at[1] - size.half, at[2]];
      const water = waterAt(world, bottom);
      if (!water) continue;
      const f = Math.min(1, Math.max(0, (water.surface - bottom[1]) / (2 * size.half)));
      if (f <= 0) continue;
      const mass = world.physics.massOf(e.body.handle);
      if (!(mass > 0)) continue;
      const g = vec3.length(gravityAt(world.gravity, at));
      const lift = (g * water.density * size.volume * f) / mass;
      const v = e.body.linearVelocity;
      const dv = vec3.sub(vec3.scale([0, lift, 0], STEP), vec3.scale(v, DRAG * f * STEP));
      world.physics.push(e.body.handle, vec3.scale(dv, mass));
    }
  },
};
