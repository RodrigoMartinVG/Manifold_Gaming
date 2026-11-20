import { byName } from '@manifold/shell/run';

/** THE CANOPY'S REFERENCE REPLAYS: each level played to its goal by its test (references/canopy.test.ts). */
const files = import.meta.glob<string>('../replays/*.replay', { query: '?raw', import: 'default', eager: true });

export const CANOPY_REPLAYS: Readonly<Record<string, string>> = byName(files);
