import { byName } from '@manifold/shell/run';

/** THE PROLOGUE'S REFERENCE REPLAY: played to the spring by its test (references/prologue.test.ts). */
const files = import.meta.glob<string>('../replays/*.replay', { query: '?raw', import: 'default', eager: true });

export const PROLOGUE_REPLAYS: Readonly<Record<string, string>> = byName(files);
