import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  heightAt,
  initPhysics,
  levelFromText,
  setComponent,
  World,
  type PlayerInput,
  type WorldSnapshot,
} from '@manifold/core';
import {
  BEAM,
  BEAM_SYSTEM,
  beamPieces,
  FOREST_TERRAINS,
  MOTH,
  plantTrees,
  ROT,
  SHIELD,
  shieldOf,
  SHINE,
  SWARM,
  SWARM_SYSTEM,
  VALLEY,
} from '@manifold/forest';
import { median, ms, record, ROUNDS, time } from './measure';

/**
 * THE SHIELD'S BEAM, A STEP (the forest's F5a, decision 0032: "the rays a step measured first"): in the valley's old
 * forest (its height field and its six hundred trees, one compound body), four knights each holding up its shield's
 * light, `BEAM.rays` rays each, reflected by a mirror up to `BEAM.bounces` times: what it adds to the step, against
 * the step without it in the same round (how it is measured: measure.ts). Not against Rapier's own step, as the
 * light's scenario is: in the valley everything but the four knights is still, and Rapier's step is next to nothing
 * (0.016 ms, measured), while the world's step (the characters' controllers on the height field) is not.
 */

beforeAll(initPhysics);

/** Four knights among the old trees west of the creek, each looking another way, a stone of the Rot and a mirror before each. */
const PLACES: { at: [number, number]; facing: Vec3 }[] = [
  { at: [-90, -30], facing: [0, 0, -1] },
  { at: [-100, -10], facing: [1, 0, 0] },
  { at: [-80, 10], facing: [0, 0, 1] },
  { at: [-110, 20], facing: [-1, 0, 0] },
];

function forest(): WorldSnapshot {
  const world = new World({ seed: 1, edge: 800 }).attach({ terrains: FOREST_TERRAINS, systems: [BEAM_SYSTEM] });
  const things = PLACES.flatMap(({ at: [x, z], facing: f }) => {
    const y = heightAt(VALLEY, x + f[0] * 7, z + f[2] * 7);
    return [
      `box ${x + f[0] * 7} ${y + 0.8} ${z + f[2] * 7}  0.8 0.8 0.8  affords forest.rot`,
      `box ${x + f[0] * 10 + f[2] * 3} ${y + 1} ${z + f[2] * 10 + f[0] * 3}  0.7 1 0.05  rotate y 45  affords forest.mirror`,
    ];
  });
  buildLevel(
    world,
    levelFromText(`# Manifold level 11\nterrain valley  0 0 0\n${things.join('\n')}`, { terrains: FOREST_TERRAINS }),
  );
  plantTrees(world);
  beamPieces(world);
  PLACES.forEach(({ at: [x, z], facing }, k) => {
    const knight = world.createEntity({
      transform: { position: [x, heightAt(VALLEY, x, z) + 0.9, z], rotation: quat.identity() },
      body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } },
      character: { player: k + 1, facing: [...facing] },
    });
    setComponent(knight, SHIELD, shieldOf(100, 0));
  });
  for (let i = 0; i < 60; i++) world.step();
  const snap = world.snapshot();
  world.dispose();
  return snap;
}

describe('the shield’s beam (the forest’s F5a), four shields in the old forest', () => {
  test(`four shields up, ${BEAM.rays} rays each, add less than three quarters of the step without them`, () => {
    const snap = forest();
    const steps = 120;
    const stepping = (step: (w: World) => void, shine: boolean) => {
      const world = World.restore(snap);
      world.attach({ terrains: FOREST_TERRAINS, systems: [BEAM_SYSTEM] });
      const input: PlayerInput = shine ? { [SHINE]: true } : {};
      const held = new Map<number, PlayerInput>(PLACES.map((_, k) => [k + 1, input]));
      const spent = time(() => {
        for (let i = 0; i < steps; i++) {
          world.applyInputs(held);
          step(world);
        }
      });
      world.dispose();
      return spent / steps;
    };
    const rounds = Array.from({ length: ROUNDS }, () => {
      const rapier = stepping((x) => x.physics.step(), false);
      const without = stepping((x) => x.step(), false);
      const up = stepping((x) => x.step(), true);
      return { beam: (up - without) / without, perShield: (up - without) / PLACES.length, without, up, rapier };
    });
    const beam = median(rounds.map((r) => r.beam));
    const perShield = median(rounds.map((r) => r.perShield));
    const said = `the step with four shields up ${ms(median(rounds.map((r) => r.up)))}, without ${ms(median(rounds.map((r) => r.without)))}; Rapier's ${ms(median(rounds.map((r) => r.rapier)))}; a shield ${ms(perShield)}`;
    console.log(said, `ratio ${beam.toFixed(3)}`);
    record('beam', {
      'ratio.beam': beam,
      'ms.perShield': perShield,
      'ms.up': median(rounds.map((r) => r.up)),
      'ms.without': median(rounds.map((r) => r.without)),
      'ms.rapier': median(rounds.map((r) => r.rapier)),
    });
    // Measured on 2026-11-20 (the forest's F5a): 0.057 ms a shield, the four 0.39 of the step without them (0.59 ms).
    expect(beam, said).toBeLessThan(0.75);
  }, 300_000);
});

/**
 * THE ROT'S SWARM, A STEP (the forest's F7a, decision 0032: "swarms in 3D"; F0d measured 50 flyers steered by a system
 * of the step's own at 0.35 ms): sixty moths over the valley's old forest, steered by the forest's swarm system (their
 * neighbors by a grid, a ray each along its way so none flies through rock or trunk), round a knight whose light is up
 * and swept through them (the beam's test of every ray against every moth). What the swarm adds to the step.
 */
describe('the Rot’s swarm (the forest’s F7a), sixty moths in the old forest', () => {
  test('sixty moths steered, their rays and the beam through them, cost less than six steps without them', () => {
    const world = new World({ seed: 1, edge: 800 }).attach({ terrains: FOREST_TERRAINS, systems: [SWARM_SYSTEM, BEAM_SYSTEM] });
    buildLevel(world, levelFromText('# Manifold level 11\nterrain valley  0 0 0', { terrains: FOREST_TERRAINS }));
    plantTrees(world);
    const [x, z] = [-90, -30];
    const knight = world.createEntity({
      transform: { position: [x, heightAt(VALLEY, x, z) + 0.9, z], rotation: quat.identity() },
      body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } },
      character: { player: 1, facing: [0, 0, -1] },
    });
    setComponent(knight, SHIELD, shieldOf(1e9, 0));
    for (let k = 0; k < 60; k++) {
      const a = (k * 2 * Math.PI) / 60;
      const [mx, mz] = [x + Math.cos(a) * (6 + (k % 5)), z + Math.sin(a) * (6 + (k % 5))];
      const m = world.createEntity({
        transform: { position: [mx, heightAt(VALLEY, mx, mz) + 2 + (k % 3), mz], rotation: quat.identity() },
      });
      setComponent(m, MOTH, { velocity: [0, 0, 0], nest: -1, rest: 0 });
      // (So much of the Rot that none is purified while it is measured.)
      setComponent(m, ROT, { amount: 1e9, purified: false, told: false });
      setComponent(m, 'forest.flyer', { radius: SWARM.radius });
    }
    for (let i = 0; i < 30; i++) world.step();
    const snap = world.snapshot();
    world.dispose();
    const steps = 120;
    const stepping = (systems: readonly (typeof SWARM_SYSTEM)[], moths: boolean) => {
      const w = World.restore(snap);
      w.attach({ terrains: FOREST_TERRAINS, systems });
      if (!moths) for (const e of [...w.entities.values()]) if (e.game?.[MOTH]) w.removeEntity(e.id);
      const held = new Map<number, PlayerInput>([[1, { [SHINE]: true }]]);
      const spent = time(() => {
        for (let i = 0; i < steps; i++) {
          w.applyInputs(held);
          w.step();
        }
      });
      w.dispose();
      return spent / steps;
    };
    const rounds = Array.from({ length: ROUNDS }, () => {
      const without = stepping([BEAM_SYSTEM], false);
      const swarm = stepping([SWARM_SYSTEM, BEAM_SYSTEM], true);
      return { ratio: (swarm - without) / without, swarm, without };
    });
    const ratio = median(rounds.map((r) => r.ratio));
    const said = `the step with sixty moths ${ms(median(rounds.map((r) => r.swarm)))}, without ${ms(median(rounds.map((r) => r.without)))}`;
    console.log(said, `ratio ${ratio.toFixed(3)}`);
    record('swarm', {
      'ratio.swarm': ratio,
      'ms.swarm': median(rounds.map((r) => r.swarm)),
      'ms.without': median(rounds.map((r) => r.without)),
    });
    // Measured on 2026-11-20 (the forest's F7a): 0.74 ms for the sixty (12 µs a moth, its ray along its way most of it;
    // F0d's flyers, without rays, 7), 3.7 times the step without them (0.18 ms: one knight on the valley). A level has
    // twelve at most (two nests of six).
    expect(ratio, said).toBeLessThan(6);
  }, 300_000);
});
