import { byName } from '@manifold/shell/run';

/** Its reference replays (one level a file), recorded by `references/forge.test.ts`: what every browser plays. */
const files = import.meta.glob<string>('../replays/*.replay', { query: '?raw', import: 'default', eager: true });
export const FORGE_REPLAYS: Readonly<Record<string, string>> = byName(files);
