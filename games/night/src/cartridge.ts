import type { Cartridge, Entity, World } from '@manifold/core';
import { createNight, knight } from './rules';
import { NIGHT_LEVELS } from './levels';

/** THE NIGHT WITHOUT A SCREEN: its rules with its levels; what a test, a server or a check plays. */
export const NIGHT_CARTRIDGE: Cartridge = createNight(NIGHT_LEVELS);

/** Its levels, in order: each one's recipe, its name's key and its gold time (s). */
export const NIGHT_LEVEL_LIST = [
  { id: 'bridge', recipe: 'night.level bridge', name: 'night.level.bridge', gold: 60 },
  { id: 'forest', recipe: 'night.level forest', name: 'night.level.forest', gold: 90 },
  { id: 'caves', recipe: 'night.level caves', name: 'night.level.caves', gold: 120 },
];

/** Whether the level being played is done, and how it went (the shell reads it on every frame). */
export function nightDone(_: World, hero: Entity | undefined) {
  const run = hero && knight(hero);
  return run && run.finish >= 0 ? { steps: run.finish - run.start, stars: 0, falls: run.dimmed } : null;
}
