import type { Cartridge, Entity, World } from '@manifold/core';
import { createSpring, knight } from './rules';
import { SPRING_LEVELS } from './levels';

/** THE SPRING WITHOUT A SCREEN: its rules with its levels; what a test, a server or a check plays. */
export const SPRING_CARTRIDGE: Cartridge = createSpring(SPRING_LEVELS);

/** Its levels, in order: each one's recipe, its name's key and its gold time (s). */
export const SPRING_LEVEL_LIST = [
  { id: 'spring', recipe: 'spring.level spring', name: 'spring.level.spring', gold: 90 },
  { id: 'ruins', recipe: 'spring.level ruins', name: 'spring.level.ruins', gold: 100 },
  { id: 'cave', recipe: 'spring.level cave', name: 'spring.level.cave', gold: 90 },
];

/** Whether the level being played is done, and how it went (the shell reads it on every frame). */
export function springDone(_: World, hero: Entity | undefined) {
  const run = hero && knight(hero);
  return run && run.finish >= 0 ? { steps: run.finish - run.start, stars: 0, falls: run.dimmed } : null;
}
