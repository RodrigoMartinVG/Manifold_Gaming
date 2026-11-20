import type { Cartridge, Entity, World } from '@manifold/core';
import { createNight, knight } from './rules';
import { NIGHT_LEVELS } from './levels';

/** THE NIGHT WITHOUT A SCREEN: its rules with its levels; what a test, a server or a check plays. */
export const NIGHT_CARTRIDGE: Cartridge = createNight(NIGHT_LEVELS);

/** Its levels, in order: each one's recipe, its name's key and its gold time (s). */
export const NIGHT_LEVEL_LIST = [
  // (The forest's F10d) Gold, 1.3 times its reference run (49, 33 and 77 s), as phase 5's (`goldOf`).
  { id: 'bridge', recipe: 'night.level bridge', name: 'night.level.bridge', gold: 65 },
  { id: 'forest', recipe: 'night.level forest', name: 'night.level.forest', gold: 45 },
  { id: 'caves', recipe: 'night.level caves', name: 'night.level.caves', gold: 100 },
];

/** Whether the level being played is done, and how it went (the shell reads it on every frame). */
export function nightDone(_: World, hero: Entity | undefined) {
  const run = hero && knight(hero);
  return run && run.finish >= 0 ? { steps: run.finish - run.start, stars: 0, falls: run.dimmed } : null;
}
