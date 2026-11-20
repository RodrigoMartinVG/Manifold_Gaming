import type { Mount } from '@manifold/presentation';
import { startGame } from '@manifold/shell';
import { CANOPY } from './game';

/** Starts the canopy inside `container` (the site's `/jugar/copa/`), on the games' shell. */
export function startCanopy(container: HTMLElement): Promise<Mount> {
  return startGame(container, CANOPY);
}

export { CANOPY, CANOPY_THEME, CANOPY_WORDS } from './game';
export { CANOPY_CARTRIDGE, CANOPY_LEVEL_LIST, canopyDone } from './cartridge';
export { CANOPY_LEVELS } from './levels';
