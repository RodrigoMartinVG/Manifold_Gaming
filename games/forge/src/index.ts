import { CHARACTER_MODELS } from '@manifold/character/models';
import firearms from '../assets/firearms.glb?url';
import foundry from '../assets/foundry.glb?url';
import relics from '../assets/relics.glb?url';
import sentry from '../assets/sentry.glb?url';
import walker from '../assets/walker.glb?url';
import type { Mount } from '@manifold/presentation';
import { startGame } from '@manifold/shell';
import { FORGE_ARMORY } from './armory';
import { POWER_KINDS } from './powers';
import { FORGE } from './game';

/**
 * Starts the forge inside `container` (the site's `/jugar/forja/`), on the games' shell (the forge's S3). Its weapons'
 * models (S3b, `art/firearms.py`): each as it lies on its rack (`forge.<weapon>`) and as it is held (`…_view`); (S4b) the
 * sentry (`art/sentry.py`, on the mannequin's skeleton), the barrel and the crate (`art/foundry.py`; its crawler, the forge's
 * view draws); (S6) the rocket and the grenade, the slag walker (`art/walker.py`), the relics (`art/relics.py`).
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
    // (S6) The launcher's rocket and grenade (as they fly), the slag walker (on the characters' skeleton), the relics.
    'forge.rocket': `${firearms}#rocket`,
    'forge.grenade': `${firearms}#grenade`,
    'forge.walker': walker,
    ...Object.fromEntries(POWER_KINDS.map((k) => [`forge.${k}`, `${relics}#${k}`])),
  };
  return startGame(container, { ...FORGE, models });
}

export { FORGE, FORGE_WORDS, FORGE_THEME } from './game';
export { FORGE_CARTRIDGE, FORGE_LEVEL_LIST, forgeDone } from './cartridge';
export { FORGE_LEVELS } from './levels';
