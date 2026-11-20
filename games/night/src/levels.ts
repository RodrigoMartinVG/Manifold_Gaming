import { levelFromText, type Level } from '@manifold/core';
import { FOREST_TERRAINS } from '@manifold/forest';
import { byName } from '@manifold/shell/run';
import { NIGHT_ZONES } from './rules';

/** The night's levels: text files in `games/night/levels/`, read with its zones and the forest's terrains. */
const files = import.meta.glob<string>('../levels/*.level', { query: '?raw', import: 'default', eager: true });
export const NIGHT_LEVELS: Readonly<Record<string, Level>> = byName(files, (text) =>
  levelFromText(text, { zones: NIGHT_ZONES, terrains: FOREST_TERRAINS }),
);
