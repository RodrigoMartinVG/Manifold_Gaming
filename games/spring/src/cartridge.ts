import type { Cartridge, Entity, World } from '@manifold/core';
import { createSpring, knight } from './rules';
import { SPRING_LEVELS } from './levels';

/** THE SPRING WITHOUT A SCREEN: its rules with its levels; what a test, a server or a check plays. */
export const SPRING_CARTRIDGE: Cartridge = createSpring(SPRING_LEVELS);

/** Its levels, in order: each one's recipe, its name's key and its gold time (s). */
export const SPRING_LEVEL_LIST = [
  // (The forest's F10d) Its two halves, each its three levels of the F5 and the F6 made one: gold, 1.3 times its
  // reference run (90 and 83 s), as phase 5's.
  { id: 'light', recipe: 'spring.level light', name: 'spring.level.light', gold: 120 },
  { id: 'return', recipe: 'spring.level return', name: 'spring.level.return', gold: 110 },
];

/** Whether the level being played is done, and how it went (the shell reads it on every frame). */
export function springDone(_: World, hero: Entity | undefined) {
  const run = hero && knight(hero);
  return run && run.finish >= 0 ? { steps: run.finish - run.start, stars: 0, falls: run.dimmed } : null;
}
