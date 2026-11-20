import type { Mount } from '@manifold/presentation';
import { startGame } from '@manifold/shell';
import { NIGHT } from './game';

/** Starts the night inside `container` (the site's `/jugar/noche/`), on the games' shell. */
export function startNight(container: HTMLElement): Promise<Mount> {
  return startGame(container, NIGHT);
}

export { NIGHT, NIGHT_THEME, NIGHT_WORDS } from './game';
export { NIGHT_CARTRIDGE, NIGHT_LEVEL_LIST, nightDone } from './cartridge';
export { NIGHT_LEVELS } from './levels';
