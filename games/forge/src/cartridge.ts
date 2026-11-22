import type { Cartridge, Entity, World } from '@manifold/core';
import { FORGE_LEVELS } from './levels';
import { createForge, delveOf } from './rules';

/** Its levels, in order: each one's recipe, its name's key and its gold time (s: `goldOf` its reference run). */
export const FORGE_LEVEL_LIST = [
  { id: 'range', recipe: 'forge.level range', name: 'forge.level.range', gold: 35 },
  { id: 'pithead', recipe: 'forge.level pithead', name: 'forge.level.pithead', gold: 125 },
  { id: 'workshops', recipe: 'forge.level workshops', name: 'forge.level.workshops', gold: 250 },
  { id: 'cistern', recipe: 'forge.level cistern', name: 'forge.level.cistern', gold: 405 },
];

/**
 * THE FORGE WITHOUT A SCREEN: its rules with its levels, the levels in order, and when one is done; what a test, a
 * server or a check plays. The page (`game.ts`) adds what is seen and heard.
 */
export const FORGE_CARTRIDGE: Cartridge = createForge(
  FORGE_LEVELS,
  FORGE_LEVEL_LIST.map((l) => l.id),
);

/** Whether the level being played is done, and how it went (the shell reads it on every frame). */
export function forgeDone(_: World, hero: Entity | undefined) {
  const h = hero && delveOf(hero);
  if (!h || h.finish < 0) return null;
  const notes: [string, ...string[]][] = [
    ...(h.secretsHere > 0 ? [['forge.tally.secrets', String(h.secrets), String(h.secretsHere)] as [string, ...string[]]] : []),
    ...(h.struck > 0 ? [['forge.tally.struck', String(h.struck)] as [string, ...string[]]] : []),
    ...(h.foesHere > 0 ? [['forge.tally.felled', String(h.felled), String(h.foesHere)] as [string, ...string[]]] : []),
  ];
  return { steps: h.finish - h.start, stars: h.downs === 0 ? 1 : 0, falls: h.downs, notes };
}
