import { beforeAll, describe, expect, test } from 'vitest';
import '@manifold/architect';
import { initPhysics, levelFromText, NO_INPUT, waterAt, type Event, type PlayerInput } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { foesIn } from './bestiary';
import { createForge, FORGE_ZONES } from './rules';

beforeAll(initPhysics);

/**
 * A vault of the architect's, its floor 3 m under the deck the delver starts on, water 2.5 m deep in it falling 2 m in
 * two stages (two pumps, each a stage), and a relic of the suit at the deck's end, if asked.
 */
function vault(o: { suit?: boolean; water?: boolean; walker?: boolean } = {}) {
  const text = [
    '# Manifold level 12',
    'title Vault',
    'spawn 0 0.9 18',
    'facing 0 0 -1',
    'structure architect.structure  0 0 0  name vault',
    'rect deck  0 8  -10 14 10 20',
    'rect pool  -3 8  -10 -10 10 14',
    'end',
    ...(o.water === false
      ? []
      : [
          'sensor water  0 -1.75 2  10 1.25 12  density 1000  drop 2  stages 2  seconds 2  name cistern',
          'sensor area  -8 1 18  0.9 1 0.9  name pump_a',
          'sensor area  8 1 18  0.9 1 0.9  name pump_b',
          'signal never',
          'signal pump_a_used  used pump_a',
          'signal pump_b_used  used pump_b',
          'signal pump_a_on  latch pump_a_used never',
          'signal pump_b_on  latch pump_b_used never',
          'signal cistern  count pump_a_on pump_b_on',
        ]),
    ...(o.suit ? ['sensor power  0 1 15  0.6 0.8 0.6  kind 5'] : []),
    ...(o.walker ? ['sensor walker  0 -2.1 6  0.3 0.3 0.3  rotate y 180  count 1  deaf 1  skill 1'] : []),
  ].join('\n');
  const d = drive(createForge({ vault: levelFromText(text, { zones: FORGE_ZONES }) }), 'forge.level vault', { think: true });
  const all: Event[] = [];
  const step = (input: PlayerInput = NO_INPUT) => {
    d.step(input);
    all.push(...d.world().stepEvents);
  };
  const run = (n: number, input: PlayerInput = NO_INPUT) => {
    for (let i = 0; i < n; i++) step(input);
  };
  return { ...d, all, step, run };
}

/** THE WATER THAT FALLS (the forge's S6: La cisterna's trick), swimming in it, and drowning under it. */
describe('the forge’s water (the forge’s S6)', () => {
  test('each pump turned on lowers the water a stage (a metre, in two seconds); the second the rest', () => {
    const v = vault();
    v.run(5);
    const surface = () => waterAt(v.world(), [0, -2.9, 0])!.surface;
    expect(surface()).toBeCloseTo(-0.5, 6);
    v.world().place(v.me(), [-8, 0.9, 18]);
    v.run(3);
    v.step({ use: true });
    v.run(60);
    expect(surface()).toBeLessThan(-0.5);
    expect(surface()).toBeGreaterThan(-1.5);
    v.run(80);
    expect(surface()).toBeCloseTo(-1.5, 3);
    // The same pump again: nothing more (it is on already).
    v.step({ use: true });
    v.run(150);
    expect(surface()).toBeCloseTo(-1.5, 3);
    v.world().place(v.me(), [8, 0.9, 18]);
    v.run(3);
    v.step({ use: true });
    v.run(150);
    expect(surface()).toBeCloseTo(-2.5, 3);
    v.world().dispose();
  });

  test('in the water the delver swims; held under, it drowns once its breath is out, ten a second', () => {
    const v = vault();
    v.run(5);
    expect(v.me().character!.can.swim).toBe(true);
    v.world().place(v.me(), [0, -1.2, 2]);
    v.run(30);
    expect(v.me().character!.mode).toBe('swim');
    // Held under (diving, crouched, all the while): its breath, 20 s, then a hurt a second.
    v.all.length = 0;
    v.run(19 * 60, { crouch: true });
    expect(v.all.some((e) => e.type === 'hurt' && e.kind === 'drown')).toBe(false);
    v.run(3 * 60 + 5, { crouch: true });
    const drowned = v.all.filter((e) => e.type === 'hurt' && e.kind === 'drown');
    expect(drowned.length).toBeGreaterThanOrEqual(2);
    expect(drowned.every((e) => e.type === 'hurt' && e.amount === 10)).toBe(true);
    v.world().dispose();
  });

  test('with the suit it does not drown', () => {
    const v = vault({ suit: true });
    v.run(5);
    for (let i = 0; i < 40; i++) v.step({ move: [0, 0, -1] });
    v.world().place(v.me(), [0, -1.2, 2]);
    v.all.length = 0;
    v.run(25 * 60, { crouch: true });
    expect(v.me().character!.breath).toBe(0);
    expect(v.all.some((e) => e.type === 'hurt' && e.kind === 'drown')).toBe(false);
    v.world().dispose();
  });

  test('the slag under the water is cooled: a walker on the drowned floor does not come; drained, it does', () => {
    const v = vault({ walker: true });
    const walker = foesIn(v.world())[0]!;
    v.run(5);
    // The walker 2 m under the surface, the delver on the deck in its sight: it stays.
    const start = [...walker.transform!.position];
    v.run(240);
    expect(Math.hypot(walker.transform!.position[0] - start[0]!, walker.transform!.position[2] - start[2]!)).toBeLessThan(0.3);
    // Both pumps: the water off it; it wakes on seeing the delver and comes.
    for (const [x, z] of [
      [-8, 18],
      [8, 18],
    ] as const) {
      v.world().place(v.me(), [x, 0.9, z]);
      v.run(5);
      v.step({ use: true });
      v.run(20);
    }
    v.world().place(v.me(), [0, 0.9, 16]);
    v.run(400);
    expect(Math.hypot(walker.transform!.position[0] - start[0]!, walker.transform!.position[2] - start[2]!)).toBeGreaterThan(2);
    v.world().dispose();
  });

  test('a level without water: its delver does not swim (and its replays are not a bit changed)', () => {
    const v = vault({ water: false });
    v.run(5);
    expect(v.me().character!.can.swim).toBeUndefined();
    v.world().dispose();
  });
});
