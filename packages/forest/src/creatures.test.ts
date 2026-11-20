import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { component, initPhysics, setComponent, World, type Entity, type Memory, type PlayerInput } from '@manifold/core';
import { BEAM_SYSTEM, ROT, SHIELD, shieldOf, SHINE, type Rot } from './beam';
import { foxBrain, wolfBrain } from './brains';
import { BITE, bites, makeFox, makeWolf, ORDER } from './creatures';

beforeAll(initPhysics);

const CAPSULE = { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } as const;

/** A floor, a knight (player 1) at the origin looking at −Z with its shield, and what `add` puts there; their brains think every step. */
function meadow(add: (world: World) => void) {
  const world = new World({ seed: 1 }).attach({ systems: [BEAM_SYSTEM] });
  world.createEntity({
    transform: { position: [0, -0.5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [60, 0.5, 60] } },
  });
  const knight = world.createEntity({
    name: 'knight',
    transform: { position: [0, 0.82, 0], rotation: quat.identity() },
    body: { type: 'character', shape: CAPSULE },
    character: { player: 1, facing: [0, 0, -1] },
  });
  setComponent(knight, SHIELD, shieldOf(100, 0));
  add(world);
  const memories = new Map<number, Memory>();
  const bitten: number[] = [];
  const step = (input: PlayerInput = {}, n = 1) => {
    for (let i = 0; i < n; i++) {
      const inputs = new Map<number, PlayerInput>([[1, input]]);
      for (const e of world.with('brain')) {
        if (!memories.has(e.id)) memories.set(e.id, {});
        const brain = e.brain.name === 'forest.wolf' ? wolfBrain : foxBrain;
        inputs.set(e.character!.player, brain(world, e, memories.get(e.id)!));
      }
      world.applyInputs(inputs);
      world.step();
      for (const _ of bites(world)) bitten.push(world.tick);
    }
  };
  return { world, knight, step, bitten };
}

const flat = (a: Entity, b: Entity) =>
  Math.hypot(a.transform!.position[0] - b.transform!.position[0], a.transform!.position[2] - b.transform!.position[2]);

/** THE VALLEY'S CREATURES (the forest's F5c, decision 0032): the wolves of the Rot and the fox, each a body of its size a brain drives. */
describe('the creatures (the forest’s F5c)', () => {
  test('a wolf that runs into the knight stops against it (their radii and the skin apart): it neither goes through nor pushes', () => {
    const m = meadow((w) => makeWolf(w, 2, [0, 0.6, -6], [0, 0, 1]));
    const wolf = [...m.world.with('brain')][0]!;
    for (let i = 0; i < 180; i++) {
      m.world.applyInputs(
        new Map<number, PlayerInput>([
          [1, {}],
          [2, { move: [0, 0, 1], run: true }],
        ]),
      );
      m.world.step();
    }
    expect(m.knight.transform!.position[2]).toBeCloseTo(0, 6);
    expect(flat(wolf, m.knight)).toBeGreaterThan(0.7);
    expect(flat(wolf, m.knight)).toBeLessThan(0.75);
    m.world.dispose();
  });

  test('a wolf notices a knight farther when its light is up: 12 m off, quiet it stays, lit it comes', () => {
    const quiet = meadow((w) => makeWolf(w, 2, [0, 0.6, -12], [0, 0, 1]));
    const wolf = () => quiet.world.named('wolf') ?? [...quiet.world.with('brain')][0]!;
    quiet.step({}, 120);
    expect(flat(wolf(), quiet.knight)).toBeGreaterThan(11.5);
    // Its light up the other way (on the wolf, it would clean it as it came): seen from 17 m now.
    quiet.step({ [SHINE]: true, face: [0, 0, 1] }, 120);
    expect(flat(wolf(), quiet.knight)).toBeLessThan(2);
    quiet.world.dispose();
  });

  test('it notices only what it sees: behind a wall, lit and 10 m off, the knight is not noticed', () => {
    const m = meadow((w) => {
      w.createEntity({
        transform: { position: [0, 1.5, -5], rotation: quat.identity() },
        body: { type: 'fixed', shape: { kind: 'box', halfExtents: [4, 1.5, 0.3] } },
      });
      makeWolf(w, 2, [0, 0.6, -10], [0, 0, 1]);
    });
    const wolf = [...m.world.with('brain')][0]!;
    m.step({ [SHINE]: true, face: [0, 0, 1] }, 120);
    expect(flat(wolf, m.knight)).toBeGreaterThan(9.5);
    m.world.dispose();
  });

  test('the Rot on it, it bites a knight within reach, once a second; purified, never, and it runs off', () => {
    const m = meadow((w) => makeWolf(w, 2, [0, 0.6, -3], [0, 0, 1]));
    const wolf = [...m.world.with('brain')][0]!;
    m.step({}, 240);
    expect(m.bitten.length).toBeGreaterThanOrEqual(2);
    const gaps = m.bitten.slice(1).map((t, i) => t - m.bitten[i]!);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(BITE.rest);
    // The light held on it until it is clean.
    for (let i = 0; i < 600 && !component<Rot>(wolf, ROT)!.purified; i++) {
      const to = wolf.transform!.position;
      const at = m.knight.transform!.position;
      const d = Math.hypot(to[0] - at[0], to[2] - at[2]) || 1;
      m.step({ [SHINE]: true, face: [(to[0] - at[0]) / d, 0, (to[2] - at[2]) / d] as Vec3 });
    }
    expect(component<Rot>(wolf, ROT)!.purified).toBe(true);
    const after = m.bitten.length;
    m.step({}, 120);
    expect(m.bitten.length).toBe(after);
    expect(flat(wolf, m.knight)).toBeGreaterThan(6);
    m.world.dispose();
  });

  test('the fox follows its knight; ordered, it goes where the knight looks and stays there; ordered again, it follows', () => {
    const m = meadow((w) => makeFox(w, 3, [2, 0.5, 2]));
    const fox = m.world.named('fox')!;
    m.step({ move: [1, 0, 0] }, 180);
    expect(flat(fox, m.knight)).toBeLessThan(3.5);
    // Looking at −Z, an order: the fox goes 4 m ahead of the knight and stays.
    m.step({ face: [0, 0, -1] }, 30);
    const here = [...m.knight.transform!.position];
    m.step({ [ORDER]: true }, 1);
    m.step({}, 120);
    expect(Math.hypot(fox.transform!.position[0] - here[0]!, fox.transform!.position[2] - (here[2]! - 4))).toBeLessThan(0.6);
    m.step({ move: [-1, 0, 0] }, 120);
    expect(Math.hypot(fox.transform!.position[0] - here[0]!, fox.transform!.position[2] - (here[2]! - 4))).toBeLessThan(0.6);
    m.step({ [ORDER]: true }, 1);
    m.step({ move: [-1, 0, 0] }, 180);
    expect(flat(fox, m.knight)).toBeLessThan(3.5);
    m.world.dispose();
  });
});
