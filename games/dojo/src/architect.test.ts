import { beforeAll, describe, expect, test } from 'vitest';
import type { Vec3 } from '@manifold/common';
import { initPhysics } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { DojoCartridge } from './cartridge';
import { ROOMS } from './rooms';

beforeAll(initPhysics);

/** The architect's room, played: its recipe, steering toward points as a person does; `put` only to start a measure. */
function room() {
  const d = drive(DojoCartridge, ROOMS.architect!.text);
  const put = (x: number, y: number, z: number, settle = 60) => {
    d.session.registry.run(`dojo.goto ${x} ${y} ${z}`, 'console');
    for (let i = 0; i < settle; i++) d.step();
  };
  /** Toward (x, z), every step, until within `near` (or `max` steps). */
  const toward = (x: number, z: number, near = 0.3, extra: object = {}, max = 900) => {
    for (let i = 0; i < max; i++) {
      const p = d.at();
      const dx = x - p[0];
      const dz = z - p[2];
      const far = Math.hypot(dx, dz);
      if (far < near) return true;
      d.step({ move: [dx / far, 0, dz / far], ...extra });
    }
    return false;
  };
  const wait = (n: number) => {
    for (let i = 0; i < n; i++) d.step();
  };
  return { ...d, put, toward, wait };
}

/** A character's feet (its middle is 0.8 m over them: the mannequin's capsule). */
const feet = (at: Vec3) => at[1] - 0.8;

/**
 * THE ARCHITECT'S ROOM (the forge's S1, decision 0038): rooms of air and solids made one mesh, measured where a person
 * tries them: the stairs climbed, the balcony over the cellar, the door that rises on its button, the lift its plate
 * calls, the window's sill, the bridge over the pit, the ramp.
 */
describe('the architect’s room (the forge’s S1)', () => {
  test('one body of the structure, a mesh; its door and its lift made from its lines, where they rest', () => {
    const { named, world } = room();
    expect(named('structure').body!.shape.kind).toBe('mesh');
    const door = named('vault_door');
    expect(door.body!.type).toBe('kinematic');
    // The door fills its way, floor to ceiling (2.4 m): its middle 1.2 up.
    expect(door.transform!.position).toEqual([0, 1.2, -20.2]);
    // The lift's platform rests with its top at 3.
    const cage = named('cage');
    expect(cage.transform!.position[1] + (cage.body!.shape as { halfExtents: Vec3 }).halfExtents[1]).toBeCloseTo(3, 5);
    world().dispose();
  });

  test('the open stairs: eleven steps up the hall’s side to the landing at 3 m, walked; off their side, back down', () => {
    const r = room();
    r.wait(30);
    // Onto the first step from the hall beside it (0.25 m), then up along them.
    r.toward(7, -4.6);
    r.toward(9.5, -4.6);
    expect(r.toward(9.5, -17.5)).toBe(true);
    expect(feet(r.at())).toBeCloseTo(3, 1);
    // Onto the balcony, over the cellar, and off its edge into the hall.
    r.toward(0, -18);
    expect(feet(r.at())).toBeCloseTo(3, 1);
    r.toward(0, -12);
    r.wait(60);
    expect(feet(r.at())).toBeCloseTo(0, 1);
    r.world().dispose();
  });

  test('the cellar under the balcony is 2.6 m high: a jump there meets its ceiling', () => {
    const r = room();
    r.put(-4, 0.9, -18);
    let top = 0;
    r.step({ jump: true });
    for (let i = 0; i < 60; i++) {
      r.step();
      top = Math.max(top, r.at()[1] + 0.8);
    }
    expect(top).toBeLessThanOrEqual(2.61);
    expect(top).toBeGreaterThan(2.3);
    r.world().dispose();
  });

  test('the vault’s door rises its height when its button is pressed, and lets one through; pressed again, it shuts', () => {
    const r = room();
    r.put(2.6, 0.9, -19.2);
    r.step({ use: true });
    r.wait(90);
    expect(r.named('vault_door').transform!.position[1]).toBeCloseTo(1.2 + 2.4, 3);
    expect(r.toward(0, -24)).toBe(true);
    r.put(2.6, 0.9, -19.2);
    r.step({ use: true });
    r.wait(90);
    expect(r.named('vault_door').transform!.position[1]).toBeCloseTo(1.2, 3);
    // Shut, it stops whoever walks at it.
    r.put(0, 0.9, -18.5);
    r.toward(0, -24, 0.3, {}, 180);
    expect(r.at()[2]).toBeGreaterThan(-20.1);
    r.world().dispose();
  });

  test('the lift: on the plate it comes down; stepped onto, off the plate, it rises to the loft at 3 m', () => {
    const r = room();
    r.put(2.8, 0.9, -26);
    r.wait(150);
    const cage = r.named('cage');
    const top = () => cage.transform!.position[1] + (cage.body!.shape as { halfExtents: Vec3 }).halfExtents[1];
    expect(top()).toBeCloseTo(0, 2);
    r.toward(5.5, -26);
    r.wait(150);
    expect(top()).toBeCloseTo(3, 2);
    expect(feet(r.at())).toBeCloseTo(3, 1);
    expect(r.toward(9, -24)).toBe(true);
    expect(feet(r.at())).toBeCloseTo(3, 1);
    r.world().dispose();
  });

  test('the window: the court is seen through it, but its sill (1.2 m) is not walked or jumped over', () => {
    const r = room();
    // A ray from the hall west through the window reaches the court's far wall (x = −24 is past the pit; it meets the
    // court's west strip's wall).
    const hit = r.world().castRay([-6, 1.9, -10], [-1, 0, 0], 40, { skip: r.me().body!.handle });
    expect(hit!.point[0]).toBeCloseTo(-24, 3);
    r.put(-6.5, 0.9, -10);
    for (let i = 0; i < 120; i++) r.step({ move: [-1, 0, 0], jump: i % 20 === 0 });
    expect(r.at()[0]).toBeGreaterThan(-8.1);
    r.world().dispose();
  });

  test('the court: through the doorway, across the bridge over the pit, up the ramp onto the dais', () => {
    const r = room();
    r.wait(30);
    r.toward(-6, -2.5);
    expect(r.toward(-10, -2.5)).toBe(true);
    r.toward(-11, -12);
    expect(r.toward(-21, -12, 0.3)).toBe(true);
    expect(feet(r.at())).toBeCloseTo(0, 1);
    r.toward(-22.5, -8);
    expect(r.toward(-22.5, -1)).toBe(true);
    expect(feet(r.at())).toBeCloseTo(1.5, 1);
    // Off the bridge, into the pit: its floor 3 m down.
    r.put(-16, 0.9, -13);
    r.wait(90);
    expect(feet(r.at())).toBeCloseTo(-3, 1);
    r.world().dispose();
  });
});

describe('the architect’s room, for the bots (the forge’s S4)', () => {
  test('the navigation stands on a structure’s mesh: cells on its floors, and a way from the hall up the stairs to the balcony', async () => {
    const { buildNav, findPath, cellAt } = await import('@manifold/bots');
    const r = room();
    const nav = buildNav(r.world());
    expect(nav.reason).toBeNull();
    expect(cellAt(nav, [0, 0, -8])?.at[1]).toBeCloseTo(0, 3);
    expect(cellAt(nav, [0, 3, -18])?.at[1]).toBeCloseTo(3, 3);
    const path = findPath(r.world(), nav, [0, 0, -8], [0, 3, -18]);
    expect(path).not.toBeNull();
    // Up the stairs on the hall's east side: a step of the way there, between floor and landing.
    expect(path!.steps.some((s) => s.at[0] > 8 && s.at[1] > 0.5 && s.at[1] < 2.9)).toBe(true);
    r.world().dispose();
  });
});
