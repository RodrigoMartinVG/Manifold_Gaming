import { beforeAll } from 'vitest';
import { initPhysics } from '@manifold/core';
import { describeReferences } from '@manifold/shell/references';
import { CANOPY_CARTRIDGE, CANOPY_LEVEL_LIST } from './cartridge';
import { CANOPY_REPLAYS } from './replays';

beforeAll(initPhysics);

/** Its reference replays: one for each level, by its id. */
describeReferences(
  'the canopy’s reference replays',
  CANOPY_CARTRIDGE,
  CANOPY_REPLAYS,
  CANOPY_LEVEL_LIST.map((l) => l.id),
  CANOPY_LEVEL_LIST,
);
