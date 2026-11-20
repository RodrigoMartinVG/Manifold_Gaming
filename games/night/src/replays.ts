import { byName } from '@manifold/shell/run';

/** THE NIGHT'S REFERENCE REPLAYS: each level played to its goal by its test (references/night.test.ts). */
const files = import.meta.glob<string>('../replays/*.replay', { query: '?raw', import: 'default', eager: true });

export const NIGHT_REPLAYS: Readonly<Record<string, string>> = byName(files);
