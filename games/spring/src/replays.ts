import { byName } from '@manifold/shell/run';

/** THE SPRING'S REFERENCE REPLAYS: each level played to its goal by its test (references/spring.test.ts). */
const files = import.meta.glob<string>('../replays/*.replay', { query: '?raw', import: 'default', eager: true });

export const SPRING_REPLAYS: Readonly<Record<string, string>> = byName(files);
