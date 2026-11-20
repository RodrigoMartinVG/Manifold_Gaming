import type { Cartridge, Entity, World } from '@manifold/core';
import { climber, createCanopy } from './rules';
import { CANOPY_LEVELS } from './levels';

/** THE CANOPY WITHOUT A SCREEN: its rules with its levels; what a test, a server or a check plays. */
export const CANOPY_CARTRIDGE: Cartridge = createCanopy(CANOPY_LEVELS);

/** Its levels, in order: each one's recipe, its name's key and its gold time (s). */
export const CANOPY_LEVEL_LIST = [
  // (The forest's F10d) Longer, as 0031 asks: gold, 1.3 times its reference run (37, 24 and 35 s), as phase 5's.
  { id: 'first', recipe: 'canopy.level first', name: 'canopy.level.first', gold: 50 },
  { id: 'current', recipe: 'canopy.level current', name: 'canopy.level.current', gold: 35 },
  { id: 'owl', recipe: 'canopy.level owl', name: 'canopy.level.owl', gold: 45 },
];

/** Whether the level being played is done, and how it went (the shell reads it on every frame). */
export function canopyDone(_: World, hero: Entity | undefined) {
  const run = hero && climber(hero);
  return run && run.finish >= 0 ? { steps: run.finish - run.start, stars: 0, falls: run.falls } : null;
}
