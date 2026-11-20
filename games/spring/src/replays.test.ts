import { beforeAll } from 'vitest';
import { initPhysics } from '@manifold/core';
import { describeReferences } from '@manifold/shell/references';
import { SPRING_CARTRIDGE, SPRING_LEVEL_LIST } from './cartridge';
import { SPRING_REPLAYS } from './replays';

beforeAll(initPhysics);

/** Its reference replays: one for each level, by its id. */
describeReferences(
  'the spring’s reference replays',
  SPRING_CARTRIDGE,
  SPRING_REPLAYS,
  SPRING_LEVEL_LIST.map((l) => l.id),
  SPRING_LEVEL_LIST,
);
