import '@manifold/architect';
import { levelFromText, type Level } from '@manifold/core';
import { byName } from '@manifold/shell/run';
import { FORGE_ZONES } from './rules';

/** The forge's levels: text files in `games/forge/levels/`, read with its zones (their structures, the architect's). */
const files = import.meta.glob<string>('../levels/*.level', { query: '?raw', import: 'default', eager: true });
export const FORGE_LEVELS: Readonly<Record<string, Level>> = byName(files, (text) => levelFromText(text, { zones: FORGE_ZONES }));
