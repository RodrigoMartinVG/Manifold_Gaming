import { CHARACTER_MODELS } from '@manifold/character/models';
import { ARMS_MODELS } from '@manifold/arms/models';
import type { Mount } from '@manifold/presentation';
import { startGame } from '@manifold/shell';
import { FORGE } from './game';

/**
 * Starts the forge inside `container` (the site's `/jugar/forja/`), on the games' shell (the forge's S3). Its weapons on
 * their racks borrow phase 5's models until their own (S3b): the hammer the staff's, the riveter the dart's, the
 * scattergun the shotgun's.
 */
export function startForge(container: HTMLElement): Promise<Mount> {
  const models = {
    ...CHARACTER_MODELS,
    ...ARMS_MODELS,
    'forge.hammer': ARMS_MODELS['arms.stick']!,
    'forge.riveter': ARMS_MODELS['arms.dart']!,
    'forge.scattergun': ARMS_MODELS['arms.shotgun']!,
  };
  return startGame(container, { ...FORGE, models });
}

export { FORGE, FORGE_WORDS, FORGE_THEME } from './game';
export { FORGE_CARTRIDGE, FORGE_LEVEL_LIST, forgeDone } from './cartridge';
export { FORGE_LEVELS } from './levels';
