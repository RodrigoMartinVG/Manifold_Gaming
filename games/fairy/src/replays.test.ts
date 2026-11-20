import { beforeAll } from 'vitest';
import { initPhysics } from '@manifold/core';
import { describeReferences } from '@manifold/shell/references';
import { FAIRY_CARTRIDGE, FAIRY_LEVEL_LIST } from './cartridge';
import { FAIRY_REPLAYS } from './replays';

beforeAll(initPhysics);

/** Its reference replays: one for each level, by its id. */
describeReferences(
  'the fairy’s reference replays',
  FAIRY_CARTRIDGE,
  FAIRY_REPLAYS,
  FAIRY_LEVEL_LIST.map((l) => l.id),
  FAIRY_LEVEL_LIST,
);
