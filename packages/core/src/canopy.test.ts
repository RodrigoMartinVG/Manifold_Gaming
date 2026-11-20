import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { initPhysics } from './physics';
import { terrainRecipe, type TerrainLayout } from './terrain';
import { airAt, LIFT_FADE } from './wind';
import { World } from './world';

beforeAll(initPhysics);

const CAPSULE = { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } as const;
const BARK = { friction: 0.7, bounce: 0.1, density: 700, drag: 2, climbable: true };

/** A wall of `material` at x = 2 and a character facing it, pushing into it for two seconds: how high it got. */
function climbs(material: string, onlyClimbable: boolean) {
  const world = new World({ seed: 1 });
  world.addMaterial('bark', BARK);
  world.createEntity({
    transform: { position: [0, -0.5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [20, 0.5, 20] } },
  });
  world.createEntity({
    transform: { position: [2, 5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [0.5, 5, 3] }, material },
  });
  const me = world.createEntity({
    transform: { position: [0.5, 0.82, 0], rotation: quat.identity() },
    body: { type: 'character', shape: CAPSULE },
    character: { player: 1, can: { climb: true, ...(onlyClimbable ? { climbable: true } : {}) } },
  });
  for (let i = 0; i < 120; i++) {
    world.inputs.set(1, { move: [1, 0, 0] });
    world.step();
  }
  const y = me.transform!.position[1];
  world.dispose();
  return y;
}

/** THE CANOPY'S MECHANISMS (the forest's F4c, decision 0032): climbing by material, and the wind from the relief. */
describe('climbing by material and the wind from the relief (the forest’s F4c)', () => {
  test('one that climbs only what is climbable climbs bark, not stone; one that climbs anything climbs both', () => {
    expect(climbs('bark', true)).toBeGreaterThan(3);
    expect(climbs('stone', true)).toBeLessThan(1);
    expect(climbs('stone', false)).toBeGreaterThan(3);
    expect(climbs('bark', false)).toBeGreaterThan(3);
  });

  test('the air rises where the wind climbs the slope, by w · ∇h at the ground, fading to nothing 40 m up; none downwind, none without a wind', () => {
    // A plane rising 0.2 m a meter along +X.
    const layout: TerrainLayout = { cells: 32, size: 64, seed: 1, octaves: [] };
    const world = new World({ seed: 1 });
    const field = world.resource(terrainRecipe({ ...layout, flats: [] }));
    void field;
    const heights: number[] = [];
    for (let i = 0; i <= 32; i++) for (let j = 0; j <= 32; j++) heights.push(0.2 * (-32 + 2 * j));
    world.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'heightfield', cols: 32, rows: 32, heights, size: [64, 1, 64] } },
    });
    const at = (x: number, above: number): Vec3 => [x, 0.2 * x + above, 0];
    expect(airAt(world, at(0, 0))).toEqual([0, 0, 0]);
    world.wind = [5, 0, 0];
    // Up the slope at 5 m/s: 1 m/s at the ground, half of it 20 m up, none 40 m up.
    expect(airAt(world, at(0, 0))[1]).toBeCloseTo(1, 6);
    expect(airAt(world, at(0, LIFT_FADE / 2))[1]).toBeCloseTo(0.5, 6);
    expect(airAt(world, at(0, LIFT_FADE))[1]).toBeCloseTo(0, 6);
    // Down the slope, none.
    world.wind = [-5, 0, 0];
    expect(airAt(world, at(0, 0))[1]).toBe(0);
    world.dispose();
  });

  test('a glider over the slope, the wind climbing it, falls slower than without it, and rises where the lift is more than its fall', () => {
    const run = (wind: number, slope: number) => {
      const world = new World({ seed: 1 });
      const heights: number[] = [];
      for (let i = 0; i <= 32; i++) for (let j = 0; j <= 32; j++) heights.push(slope * (-64 + 4 * j));
      world.createEntity({
        transform: { position: [0, 0, 0], rotation: quat.identity() },
        body: { type: 'fixed', shape: { kind: 'heightfield', cols: 32, rows: 32, heights, size: [128, 1, 128] } },
      });
      world.wind = [wind, 0, 0];
      const me = world.createEntity({
        transform: { position: [-20, slope * -20 + 12, 0], rotation: quat.identity() },
        body: { type: 'character', shape: CAPSULE },
        character: { player: 1, can: { glide: true } },
      });
      for (let i = 0; i < 90; i++) {
        world.inputs.set(1, { jump: true });
        world.step();
      }
      const y = me.transform!.position[1];
      world.dispose();
      return y;
    };
    const calm = run(0, 0.3);
    expect(run(4, 0.3)).toBeGreaterThan(calm + 1);
    // A strong wind up a steep slope: more lift than its slow fall, it rises.
    expect(run(10, 0.6)).toBeGreaterThan(-20 * 0.6 + 12);
  });
});
