import { levelFromText, type Level } from '@manifold/core';
import { FOREST_TERRAINS } from '@manifold/forest';
import { KIT } from '@manifold/kit';
import { byName } from '@manifold/shell/run';
import { SPRING_ZONES } from './rules';

/** The spring's levels: text files in `games/spring/levels/`, read with its zones, the kit and the forest's terrains. */
const files = import.meta.glob<string>('../levels/*.level', { query: '?raw', import: 'default', eager: true });
export const SPRING_LEVELS: Readonly<Record<string, Level>> = byName(files, (text) =>
  levelFromText(text, { zones: SPRING_ZONES, kit: KIT, terrains: FOREST_TERRAINS }),
);
