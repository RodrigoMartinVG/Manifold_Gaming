import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  component,
  initPhysics,
  levelFromText,
  setComponent,
  stateHash,
  World,
  type Entity,
  type PlayerInput,
} from '@manifold/core';
import {
  BEAM_SYSTEM,
  beamPieces,
  CRYSTAL,
  presence,
  PRESENCE,
  ROT,
  SHIELD,
  shieldOf,
  SHINE,
  type Crystal,
  type Rot,
  type Shield,
} from './beam';

beforeAll(initPhysics);

const CAPSULE = { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } as const;

/** A world of `lines` (a level's, after its header) with the beam's system, and a knight at the origin looking at −Z. */
function room(lines: string, shield: Shield = shieldOf(100, 0)) {
  const world = new World({ seed: 1 }).attach({ systems: [BEAM_SYSTEM] });
  buildLevel(world, levelFromText(`# Manifold level 11\nbox 0 -0.5 0  30 0.5 30\n${lines}`));
  beamPieces(world);
  const knight = world.createEntity({
    name: 'knight',
    transform: { position: [0, 0.82, 0], rotation: quat.identity() },
    body: { type: 'character', shape: CAPSULE },
    character: { player: 1, facing: [0, 0, -1] },
  });
  setComponent(knight, SHIELD, shield);
  const step = (input: PlayerInput = {}, n = 1) => {
    for (let i = 0; i < n; i++) {
      world.applyInputs(new Map([[1, input]]));
      world.step();
    }
  };
  return { world, knight, step, named: (name: string) => world.named(name)! };
}

const rot = (e: Entity) => component<Rot>(e, ROT)!;
const crystal = (e: Entity) => component<Crystal>(e, CRYSTAL)!;

/**
 * THE SHIELD'S LIGHT (the forest's F5b, decision 0032: "a beam that reveals, freezes, lights, cleans"; a module of the
 * forest's library, decision 0036): a cone of rays from the shield held up, what cleans the Rot, reflected by mirrors,
 * lighting crystals and their signals.
 */
describe('the shield’s light (the forest’s F5b)', () => {
  test('held on the Rot it cleans it, a second at a time, and at none it is purified; not held, nothing', () => {
    const r = room('box 0 0.8 -6  0.8 0.8 0.8  affords forest.rot  name stone');
    const stone = r.named('stone');
    r.step({}, 60);
    expect(rot(stone).amount).toBe(1);
    // Half a second under two rays or more: half of it.
    r.step({ [SHINE]: true }, 30);
    expect(rot(stone).amount).toBeCloseTo(0.5, 6);
    expect(rot(stone).purified).toBe(false);
    r.step({ [SHINE]: true }, 600);
    expect(rot(stone).amount).toBe(0);
    expect(rot(stone).purified).toBe(true);
    r.world.dispose();
  });

  test('under one ray, half as fast: a stone 0.3 m across, 10 m off, gets only the cone’s middle', () => {
    const r = room('box 0 0.4 -10  0.15 0.4 0.15  affords forest.rot  name thin');
    r.step({ [SHINE]: true }, 30);
    expect(rot(r.named('thin')).amount).toBeCloseTo(0.75, 6);
    r.world.dispose();
  });

  test('beyond its reach, or behind a wall, the Rot is not cleaned', () => {
    const r = room(
      'box 0 0.8 -16  0.8 0.8 0.8  affords forest.rot  name far\nbox 4 0.8 -5  0.8 0.8 0.8  affords forest.rot  name hidden\nbox 2 1 -2.5  0.5 1 0.5',
    );
    r.world.place(r.knight, [0, 0.82, 0]);
    r.knight.character!.facing = [0, 0, -1];
    r.step({ [SHINE]: true }, 120);
    expect(rot(r.named('far')).amount).toBe(1);
    // The other stone is off the cone anyway; turned to it, the wall is in between.
    r.knight.character!.facing = [0.62469, 0, -0.78087];
    r.step({ [SHINE]: true, face: [0.62469, 0, -0.78087] }, 120);
    expect(rot(r.named('hidden')).amount).toBe(1);
    r.world.dispose();
  });

  test('a mirror reflects it, d − 2(d·n)n: a crystal round the corner is lit by way of it, and turns its signal on', () => {
    const lines = (affords: string) =>
      [
        `box 0 0.8 -6  0.7 0.8 0.05  rotate y 45  ${affords}  name mirror`,
        'box 5 0.6 -6  0.4 0.6 0.4  affords forest.crystal  name gate',
        'signal gate',
      ].join('\n');
    const r = room(lines('affords forest.mirror'));
    const gate = r.named('gate');
    r.step({}, 10);
    expect(crystal(gate).lit).toBe(false);
    expect(r.world.signal('gate')).toBe(0);
    r.step({ [SHINE]: true }, 10);
    expect(crystal(gate).lit).toBe(true);
    expect(r.world.signal('gate')).toBe(1);
    // Let down, it goes off; and a plain box where the mirror was sends the light nowhere near it.
    r.step({}, 10);
    expect(crystal(gate).lit).toBe(false);
    expect(r.world.signal('gate')).toBe(0);
    r.world.dispose();
    const plain = room(lines('color #777777'));
    plain.step({ [SHINE]: true }, 10);
    expect(crystal(plain.named('gate')).lit).toBe(false);
    plain.world.dispose();
  });

  test('up, it spends its light; with none left it does not shine, whatever is held', () => {
    const r = room('box 0 0.8 -6  0.8 0.8 0.8  affords forest.rot  name stone', shieldOf(1, 2));
    const shield = component<Shield>(r.knight, SHIELD)!;
    r.step({ [SHINE]: true }, 15);
    expect(shield.on).toBe(true);
    expect(shield.light).toBeCloseTo(0.5, 6);
    r.step({ [SHINE]: true }, 30);
    expect(shield.light).toBe(0);
    expect(shield.on).toBe(false);
    const left = rot(r.named('stone')).amount;
    r.step({ [SHINE]: true }, 30);
    expect(rot(r.named('stone')).amount).toBe(left);
    r.world.dispose();
  });

  test('how far the knight is noticed: quiet, lit by its shield, running', () => {
    const r = room('');
    r.step({}, 30);
    expect(presence(r.knight).reach).toBeCloseTo(PRESENCE.quiet, 6);
    r.step({ [SHINE]: true }, 2);
    expect(presence(r.knight).lit).toBe(1);
    expect(presence(r.knight).reach).toBeCloseTo(PRESENCE.quiet + PRESENCE.lit, 6);
    r.step({ move: [1, 0, 0] as Vec3, run: true }, 60);
    expect(presence(r.knight).loud).toBeGreaterThan(0.9);
    expect(presence(r.knight).reach).toBeGreaterThan(PRESENCE.quiet + PRESENCE.loud * 0.9);
    r.world.dispose();
  });

  test('the same light twice gives the same world', () => {
    const run = () => {
      const r = room(
        'box 0 0.8 -6  0.7 0.8 0.05  rotate y 45  affords forest.mirror\nbox 5 0.6 -6  0.4 0.6 0.4  affords forest.rot',
      );
      for (let i = 0; i < 200; i++) r.step({ [SHINE]: i % 50 < 40, move: i < 100 ? [0.2, 0, 0] : [0, 0, 0] });
      const h = stateHash(r.world);
      r.world.dispose();
      return h;
    };
    expect(run()).toBe(run());
  });
});
