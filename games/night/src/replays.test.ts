import { beforeAll } from 'vitest';
import { initPhysics } from '@manifold/core';
import { describeReferences } from '@manifold/shell/references';
import { NIGHT_CARTRIDGE, NIGHT_LEVEL_LIST } from './cartridge';
import { NIGHT_REPLAYS } from './replays';

beforeAll(initPhysics);

/** Its reference replays: one for each level, by its id. */
describeReferences(
  'the night’s reference replays',
  NIGHT_CARTRIDGE,
  NIGHT_REPLAYS,
  NIGHT_LEVEL_LIST.map((l) => l.id),
  NIGHT_LEVEL_LIST,
);
