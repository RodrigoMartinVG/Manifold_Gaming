import type { Entity, World } from '@manifold/core';
import { STEPS_PER_SECOND } from '@manifold/shell/run';

/**
 * THE FORGE'S WATER (the forge's S6, decision 0038: La cisterna, "the water's level is the trick"). A `water` zone is the
 * engine's medium (its `density`: the delver swims in it, what floats floats, its top the surface); one that says how far
 * it falls (`drop`, m), in how many stages (`stages`) and how fast (`seconds` a stage) falls as the signal of its name
 * says (the engine's mechanism with stages, moving the zone itself: a stage for each pump turned on, by the level's
 * signals). Under it, the delver's breath runs out (the engine's, 20 s); out of breath, it drowns, `DROWN.damage` a
 * second.
 */
export const WATER_ZONE = { density: 1, drop: 1, stages: 1, seconds: 1 } as const;
export const DROWN = { damage: 10, every: STEPS_PER_SECOND } as const;

/** The water zones of a level that fall: each given the mechanism its numbers say (after the level is built). */
export function buildWater(world: World) {
  for (const zone of [...world.with('sensor')]) {
    if (zone.sensor.kind !== 'water') continue;
    const p = zone.sensor.params;
    const drop = p.drop?.[0];
    // (A still water: `drop 0`.)
    if (!drop) continue;
    if (!zone.name) throw new Error('a water that falls follows the signal of its name: give its zone one (`name <word>`)');
    const stages = p.stages?.[0] ?? 1;
    world.give(zone, 'mechanism', {
      signal: zone.name,
      seconds: (p.seconds?.[0] ?? 4) * stages,
      lift: { by: [0, -drop, 0] },
      stages,
    });
  }
}

/** Whether a level has water (its delver swims). */
export const hasWater = (world: World) => [...world.with('sensor')].some((z) => z.sensor.kind === 'water');

/** Out of breath under the water: hurt, once a second, unless something keeps it off (the suit: the forge's filter). */
export function drown(world: World, e: Entity) {
  if (e.character?.breath === 0 && (e.health?.down ?? -1) < 0 && world.tick % DROWN.every === 0)
    world.hurt(e.id, DROWN.damage, { from: null, kind: 'drown' });
}
