import { levelFromText, type Level } from '@manifold/core';
import { FOREST_TERRAINS } from '@manifold/forest';
import { byName } from '@manifold/shell/run';
import { FAIRY_ZONES } from './rules';

/** The fairy's levels: text files in `games/fairy/levels/`, read with her zones and the forest's terrains. */
const files = import.meta.glob<string>('../levels/*.level', { query: '?raw', import: 'default', eager: true });
export const FAIRY_LEVELS: Readonly<Record<string, Level>> = byName(files, (text) =>
  levelFromText(text, { zones: FAIRY_ZONES, terrains: FOREST_TERRAINS }),
);
