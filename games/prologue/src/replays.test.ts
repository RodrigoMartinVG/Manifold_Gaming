import { beforeAll } from 'vitest';
import { initPhysics } from '@manifold/core';
import { describeReferences } from '@manifold/shell/references';
import { PROLOGUE_CARTRIDGE, PROLOGUE_LEVEL_LIST } from './cartridge';
import { PROLOGUE_REPLAYS } from './replays';

beforeAll(initPhysics);

/** Its reference replay: the bridge, from the entrance to the spring. */
describeReferences(
  'the prologue’s reference replay',
  PROLOGUE_CARTRIDGE,
  PROLOGUE_REPLAYS,
  PROLOGUE_LEVEL_LIST.map((l) => l.id),
  PROLOGUE_LEVEL_LIST,
);
