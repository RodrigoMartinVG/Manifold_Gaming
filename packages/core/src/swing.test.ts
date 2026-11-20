import { beforeAll, describe, expect, test } from 'vitest';
import { quat, vec3, type Vec3 } from '@manifold/common';
import type { Cartridge } from './cartridge';
import { stateHash } from './hash';
import { initPhysics } from './physics';
import { resimulateOwn } from './reconcile';
import { replayOf } from './replay';
import { Session } from './session';
import type { Entity, PlayerInput } from './types';
import { World } from './world';

beforeAll(initPhysics);

const CAPSULE = { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } as const;
const ANCHOR: Vec3 = [0, 12, 0];

/** A world: a floor far below, an anchor 12 m up with 6 m of line, a wall at x = 7 to swing into, and a character to the west. */
function swingWorld(world: World, can = true, wall = false) {
  world.createEntity({
    transform: { position: [0, -0.5, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [40, 0.5, 40] } },
  });
  world.createEntity({ name: 'liana', transform: { position: ANCHOR, rotation: quat.identity() }, anchor: { length: 6 } });
  if (wall)
    world.createEntity({
      transform: { position: [3, 8, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [0.3, 3, 3] } },
    });
  // Off a ledge 3 m west of the line, running east: falling past the line, its hands cross it.
  world.createEntity({
    transform: { position: [-6, 6.9, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: { kind: 'box', halfExtents: [2, 0.4, 2] } },
  });
  return world.createEntity({
    name: 'me',
    transform: { position: [-6.5, 8.2, 0], rotation: quat.identity() },
    body: { type: 'character', shape: CAPSULE },
    character: { player: 1, can: can ? { swing: true } : {} },
  });
}

const handsOf = (e: Entity) => vec3.add(e.transform!.position, [0, 0.5, 0]);

/**
 * What a player asks for: running east off the ledge until it holds the line; then pumping, pushing the way it
 * swings (the pendulum's energy grows by the push along its velocity).
 */
const pumping = (me: Entity): PlayerInput => {
  const sw = me.character!.swing;
  if (!sw) return { move: [1, 0, 0] as Vec3, run: true };
  return { move: [Math.sign(sw.velocity[0]) || 1, 0, 0] as Vec3 };
};

/** The cartridge of these tests: the world above, and a run east off the ledge (a replay's inputs). */
const SWINGS: Cartridge = { id: 'swings', title: 'Swings', onStart: (world) => void swingWorld(world) };

/** THE LIANA (the forest's F4, decision 0032): a pendulum the simulation computes, the hold in the character's own state. */
describe('the liana: a pendulum the simulation computes (the forest’s F4)', () => {
  test('falling past its line, it grabs it; pumped, it swings wide, its hands never past the line’s length; jumping, it lets go with what it swung', () => {
    const world = new World({ seed: 1 });
    const me = swingWorld(world);
    let grabbed = -1;
    let most = 0;
    let turned = 0;
    let lastVx = 0;
    const reach: number[] = [];
    for (let i = 0; i < 600; i++) {
      world.inputs.set(1, pumping(me));
      world.step();
      const c = me.character!;
      if (c.mode === 'swing') {
        if (grabbed < 0) grabbed = i;
        const r = vec3.length(vec3.sub(handsOf(me), ANCHOR));
        most = Math.max(most, r - c.swing!.length);
        const vx = c.swing!.velocity[0];
        if (lastVx !== 0 && Math.sign(vx) !== Math.sign(lastVx)) {
          turned++;
          reach.push(Math.abs(me.transform!.position[0]));
        }
        lastVx = vx;
      }
    }
    expect(grabbed).toBeGreaterThan(0);
    // Its hands within the line's length (the controller's gap, a hair over).
    expect(most).toBeLessThan(0.03);
    // Back and forth (about 4.7 s a swing, 2π √(L/g)), pumped: wide (over 3 m out from under the anchor) and not dying down.
    expect(turned).toBeGreaterThanOrEqual(3);
    expect(Math.min(...reach)).toBeGreaterThan(3);
    expect(reach.at(-1)!).toBeGreaterThan(reach[0]! - 0.3);
    // Jumping, it lets go: in the air with what it swung, and up a little.
    const before = me.character!.swing!.velocity;
    world.inputs.set(1, { jump: true });
    world.step();
    expect(me.character!.swing).toBeUndefined();
    expect(me.character!.mode).toBe('air');
    expect(Math.abs(me.character!.velocity[0] - before[0])).toBeLessThan(0.5);
    // Not grabbing it again at once.
    expect(me.character!.swingRegrab).toBeGreaterThan(0);
    world.dispose();
  });

  test('a character that cannot swing falls past the line: no world before the forest swings', () => {
    const world = new World({ seed: 1 });
    const me = swingWorld(world, false);
    for (let i = 0; i < 200; i++) {
      world.inputs.set(1, { move: [1, 0, 0], run: true });
      world.step();
      expect(me.character!.mode).not.toBe('swing');
    }
    world.dispose();
  });

  test('a swing into a wall stops against it: what it really moved becomes its velocity', () => {
    const world = new World({ seed: 1 });
    const me = swingWorld(world, true, true);
    let stopped = false;
    for (let i = 0; i < 900 && !stopped; i++) {
      world.inputs.set(1, pumping(me));
      world.step();
      const c = me.character!;
      // Its body never through the wall's face (x = 2.7), its radius off it.
      expect(me.transform!.position[0]).toBeLessThan(2.7 - 0.3 + 0.05);
      if (c.mode === 'swing' && me.transform!.position[0] > 2.2) stopped = Math.abs(c.swing!.velocity[0]) < 0.5;
    }
    expect(stopped).toBe(true);
    world.dispose();
  });

  test('the same run twice, the same world; one’s own character re-simulated through its swing ends every step as recorded (0016)', () => {
    const run = () => {
      const session = new Session(SWINGS);
      const me = session.world.named('me')!;
      for (let i = 0; i < 360; i++) {
        session.setInput(1, i === 300 ? { jump: true } : pumping(me));
        session.step();
      }
      return session;
    };
    const [a, b] = [run(), run()];
    expect(stateHash(a.world)).toBe(stateHash(b.world));
    const windows = resimulateOwn(SWINGS, replayOf(a), 1, { window: 30, every: 40 });
    expect(windows.length).toBeGreaterThan(5);
    expect(windows.filter((w) => w.differs)).toEqual([]);
    for (const s of [a, b]) s.world.dispose();
  });
});
