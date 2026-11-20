import type { Cartridge, Entity, World } from '@manifold/core';
import { createPrologue, walker } from './rules';
import { PROLOGUE_LEVELS } from './levels';

/** THE PROLOGUE WITHOUT A SCREEN: its rules with its level; what a test, a server or a check plays. */
export const PROLOGUE_CARTRIDGE: Cartridge = createPrologue(PROLOGUE_LEVELS);

/** Its one level: its recipe (none: the cartridge builds its level), its name's key and its gold time (s). */
// (The forest's F10d) Gold, 1.3 times its reference run (106 s), as phase 5's (`goldOf`).
export const PROLOGUE_LEVEL_LIST = [{ id: 'bridge', recipe: '', name: 'prologue.level', gold: 140 }];

/** Whether it is done, and how it went (the shell reads it on every frame). */
export function prologueDone(_: World, hero: Entity | undefined) {
  const run = hero && walker(hero);
  return run && run.finish >= 0 ? { steps: run.finish - run.start, stars: run.motes, falls: 0 } : null;
}
