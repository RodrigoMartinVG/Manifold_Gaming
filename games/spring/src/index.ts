import type { Mount } from '@manifold/presentation';
import { startGame } from '@manifold/shell';
import { SPRING } from './game';

/** Starts the spring inside `container` (the site's `/jugar/manantial/`), on the games' shell. */
export function startSpring(container: HTMLElement): Promise<Mount> {
  return startGame(container, SPRING);
}

export { SPRING, SPRING_THEME, SPRING_WORDS } from './game';
export { SPRING_CARTRIDGE, SPRING_LEVEL_LIST, springDone } from './cartridge';
export { SPRING_LEVELS } from './levels';
