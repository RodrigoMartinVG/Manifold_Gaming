import { CHARACTER_MODELS } from '@manifold/character/models';
import firearms from '../assets/firearms.glb?url';
import foundry from '../assets/foundry.glb?url';
import sentry from '../assets/sentry.glb?url';
import type { Mount } from '@manifold/presentation';
import { startGame } from '@manifold/shell';
import { FORGE_ARMORY } from './armory';
import { FORGE } from './game';

/**
 * Starts the forge inside `container` (the site's `/jugar/forja/`), on the games' shell (the forge's S3). Its weapons'
 * models (S3b, `art/firearms.py`): each as it lies on its rack (`forge.<weapon>`) and as it is held (`…_view`); (S4b) the
 * sentry (`art/sentry.py`, on the mannequin's skeleton), the barrel and the crate (`art/foundry.py`; its crawler, the forge's
 * view draws).
 */
export function startForge(container: HTMLElement): Promise<Mount> {
  const models = {
    ...CHARACTER_MODELS,
    ...Object.fromEntries(
      Object.keys(FORGE_ARMORY).flatMap((w) => [
        [`forge.${w}`, `${firearms}#${w}`],
        [`forge.${w}_view`, `${firearms}#${w}_view`],
      ]),
    ),
    'forge.sentry': sentry,
    'forge.barrel': `${foundry}#barrel`,
    'forge.crate': `${foundry}#crate`,
    'forge.press': `${foundry}#press`,
  };
  return startGame(container, { ...FORGE, models });
}

export { FORGE, FORGE_WORDS, FORGE_THEME } from './game';
export { FORGE_CARTRIDGE, FORGE_LEVEL_LIST, forgeDone } from './cartridge';
export { FORGE_LEVELS } from './levels';
