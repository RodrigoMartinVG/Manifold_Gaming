import type { Cartridge, Entity, World } from '@manifold/core';
import { createFairy, flight } from './rules';
import { FAIRY_LEVELS } from './levels';

/** THE FAIRY WITHOUT A SCREEN: her rules with her levels; what a test, a server or a check plays. */
export const FAIRY_CARTRIDGE: Cartridge = createFairy(FAIRY_LEVELS);

/** Her levels, in order: each one's recipe, its name's key and its gold time (s). */
export const FAIRY_LEVEL_LIST = [
  { id: 'lanterns', recipe: 'fairy.level lanterns', name: 'fairy.level.lanterns', gold: 50 },
  { id: 'wind', recipe: 'fairy.level wind', name: 'fairy.level.wind', gold: 60 },
  { id: 'moths', recipe: 'fairy.level moths', name: 'fairy.level.moths', gold: 60 },
];

/** Whether the level being played is done, and how it went (the shell reads it on every frame). */
export function fairyDone(_: World, hero: Entity | undefined) {
  const run = hero && flight(hero);
  return run && run.finish >= 0 ? { steps: run.finish - run.start, stars: 0, falls: run.lost } : null;
}
