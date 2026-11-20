import { beforeAll, describe, expect, test } from 'vitest';
import { quat } from '@manifold/common';
import { characterParts } from '@manifold/character';
import { heightAt, initPhysics, stateHash, terrainRecipe, World, type Shape, type TerrainLayout } from '@manifold/core';
import { fieldFrom, hills } from '@manifold/dojo/terrain';
import { measure, ms, record, time } from './measure';

/**
 * THE VALLEY'S GROUND (the forest's F0a, decision 0032): a height field of 501 × 501 heights over 500 m, its
 * hills from the probe's seed, with fifty things on it and a character walking, against the same on a box
 * of the same size; with its cells' edges as they come and fixed. What a step costs on it, next to the box's
 * in the same round (measure.ts); and what the world's hash costs while the heights are in the entity, as
 * any shape's numbers are today (the finding that makes F1 keep a reference to them instead).
 */

beforeAll(initPhysics);

/** (R3) A valley of the engine's generator, of the same size and cells, for the named field. */
const LAYOUT: TerrainLayout = {
  cells: 500,
  size: 500,
  seed: 7,
  octaves: [
    { across: 16, height: 4 },
    { across: 5, height: 1 },
  ],
};

type Floor = 'box' | 'field' | 'fixed' | 'named';

function valley(floor: Floor) {
  const h = hills(7);
  const at = (x: number, z: number) => (floor === 'box' ? 0 : floor === 'named' ? heightAt(LAYOUT, x, z) : h(x, z));
  const world = new World({ seed: 1 });
  const shape: Shape =
    floor === 'box'
      ? { kind: 'box', halfExtents: [250, 0.5, 250] }
      : floor === 'named'
        ? { ...fieldFrom(500, 500, h, true), heights: world.resource(terrainRecipe(LAYOUT)) }
        : fieldFrom(500, 500, h, floor === 'fixed');
  world.createEntity({
    transform: { position: [0, floor === 'box' ? -0.5 : 0, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape },
  });
  for (let k = 0; k < 50; k++) {
    const x = -30 + (k % 10) * 6;
    const z = -30 + Math.floor(k / 10) * 12;
    world.createEntity({
      transform: { position: [x, at(x, z) + 2, z], rotation: quat.identity() },
      body: { type: 'dynamic', shape: k % 2 ? { kind: 'box', halfExtents: [0.3, 0.3, 0.3] } : { kind: 'ball', radius: 0.3 } },
    });
  }
  const parts = characterParts({ player: 1, facing: [0, 0, -1], color: 0x93d9c9 });
  world.createEntity({
    transform: { position: [0, at(0, 0) + 1.5, 0], rotation: quat.identity() },
    body: parts.body,
    character: parts.character,
  });
  let n = 0;
  /** A step, the character walking back and forth along X (100 steps each way). */
  const step = () => {
    world.inputs.set(1, { move: [n++ % 200 < 100 ? 1 : -1, 0, 0] });
    world.step();
  };
  // Two seconds in: what was dropped has landed.
  for (let i = 0; i < 120; i++) step();
  return { world, step };
}

describe('the valley’s ground (the forest’s F0a): a step on 501 × 501 heights, against a box', () => {
  test('a step with its edges fixed costs under a millisecond (0032: 1.5 on average); the hash with the heights’ name, a tenth of theirs', () => {
    const v = { box: valley('box'), field: valley('field'), fixed: valley('fixed') };
    // (R3, F2a) The same field, its heights a resource the entity names.
    const named = valley('named');
    const steps = 30;
    const stepping = (f: keyof typeof v) => () =>
      time(() => {
        for (let i = 0; i < steps; i++) v[f].step();
      }) / steps;
    const t = measure('box', {
      box: stepping('box'),
      field: stepping('field'),
      fixed: stepping('fixed'),
      fieldHash: () => time(() => stateHash(v.field.world)),
      namedHash: () => time(() => stateHash(named.world)),
      boxHash: () => time(() => stateHash(v.box.world)),
    });
    const message = `a step: on the box ${ms(t.ms.box)}, on the field ${ms(t.ms.field)} (${t.ratio.field.toFixed(2)}×), fixed ${ms(t.ms.fixed)} (${t.ratio.fixed.toFixed(2)}×); the hash ${ms(t.ms.boxHash)} on the box, ${ms(t.ms.fieldHash)} with the heights, ${ms(t.ms.namedHash)} with their resource's name`;
    record('terrain', {
      boxStepMs: t.ms.box,
      fieldStepMs: t.ms.field,
      fixedStepMs: t.ms.fixed,
      fieldStepRatio: t.ratio.field,
      fixedStepRatio: t.ratio.fixed,
      boxHashMs: t.ms.boxHash,
      fieldHashMs: t.ms.fieldHash,
      namedHashMs: t.ms.namedHash,
    });
    // Measured on the author's machine (2026-11-19): 0.22 to 0.27 ms on the box; 0.66 to 0.75 with the edges
    // fixed (3.8×), the way F0a's edges measure points the forest to; as they come, 0.76 to 1.1 (4.5×: what
    // hops at the edges makes more contacts). (2026-11-20) The box's step went down to 0.12 ms and the field's
    // stayed, so a ratio to the box no longer holds the field still: the field's is held against 0032's target
    // for the step, 1.5 ms on average, with room; both ratios are recorded.
    expect(t.ms.fixed, message).toBeLessThan(1);
    // (R3) The hash with the heights' name costs about what the box's does, not the heights'.
    expect(t.ms.namedHash, message).toBeLessThan(t.ms.fieldHash / 10);
    for (const { world } of [...Object.values(v), named]) world.dispose();
  }, 300_000);
});
