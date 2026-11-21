import { beforeAll } from 'vitest';
import { initPhysics } from '@manifold/core';
import { describeReferences } from '@manifold/shell/references';
import { FORGE_CARTRIDGE, FORGE_LEVEL_LIST } from './cartridge';
import { FORGE_REPLAYS } from './replays';

beforeAll(initPhysics);

/** Its reference replays: one for each level, by its id; each level's gold time from its run. */
describeReferences(
  'the forge’s reference replays',
  FORGE_CARTRIDGE,
  FORGE_REPLAYS,
  FORGE_LEVEL_LIST.map((l) => l.id),
  FORGE_LEVEL_LIST,
);
