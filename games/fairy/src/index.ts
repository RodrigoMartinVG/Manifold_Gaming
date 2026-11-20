import type { Mount } from '@manifold/presentation';
import { startGame } from '@manifold/shell';
import { FAIRY } from './game';

/** Starts the fairy inside `container` (the site's `/jugar/hada/`), on the games' shell. */
export function startFairy(container: HTMLElement): Promise<Mount> {
  return startGame(container, FAIRY);
}

export { FAIRY, FAIRY_THEME, FAIRY_WORDS } from './game';
export { FAIRY_CARTRIDGE, FAIRY_LEVEL_LIST, fairyDone } from './cartridge';
export { FAIRY_LEVELS } from './levels';
