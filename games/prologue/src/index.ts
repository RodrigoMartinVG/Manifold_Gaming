import type { Mount } from '@manifold/presentation';
import { startGame } from '@manifold/shell';
import { PROLOGUE } from './game';

/** Starts the prologue inside `container` (the site's `/jugar/prologo/`), on the games' shell. */
export function startPrologue(container: HTMLElement): Promise<Mount> {
  return startGame(container, PROLOGUE);
}

export { PROLOGUE, PROLOGUE_THEME, PROLOGUE_WORDS } from './game';
export { PROLOGUE_CARTRIDGE, PROLOGUE_LEVEL_LIST, prologueDone } from './cartridge';
export { PROLOGUE_LEVELS } from './levels';
