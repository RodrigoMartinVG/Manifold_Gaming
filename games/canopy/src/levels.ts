import { levelFromText, type Level } from '@manifold/core';
import { CANOPY_KIT, FOREST_TERRAINS } from '@manifold/forest';
import { byName } from '@manifold/shell/run';
import { CANOPY_ZONES } from './rules';

/** The canopy's levels: text files in `games/canopy/levels/`, read with its zones, its kit and the forest's terrains. */
const files = import.meta.glob<string>('../levels/*.level', { query: '?raw', import: 'default', eager: true });
export const CANOPY_LEVELS: Readonly<Record<string, Level>> = byName(files, (text) =>
  levelFromText(text, { zones: CANOPY_ZONES, kit: CANOPY_KIT, terrains: FOREST_TERRAINS }),
);
