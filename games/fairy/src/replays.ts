import { byName } from '@manifold/shell/run';

/** THE FAIRY'S REFERENCE REPLAYS: each level played to its goal by its test (references/fairy.test.ts). */
const files = import.meta.glob<string>('../replays/*.replay', { query: '?raw', import: 'default', eager: true });

export const FAIRY_REPLAYS: Readonly<Record<string, string>> = byName(files);
