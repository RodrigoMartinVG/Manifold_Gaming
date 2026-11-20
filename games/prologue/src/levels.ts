import { levelFromText, type Level } from '@manifold/core';
import { FOREST_TERRAINS } from '@manifold/forest';
import { byName } from '@manifold/shell/run';
import { PROLOGUE_ZONES } from './rules';

/** The prologue's level: a text file in `games/prologue/levels/`, read with its zones and the forest's terrains. */
const files = import.meta.glob<string>('../levels/*.level', { query: '?raw', import: 'default', eager: true });
export const PROLOGUE_LEVELS: Readonly<Record<string, Level>> = byName(files, (text) =>
  levelFromText(text, { zones: PROLOGUE_ZONES, terrains: FOREST_TERRAINS }),
);
