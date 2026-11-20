import { beforeAll, describe, expect, test } from 'vitest';
import { quat } from '@manifold/common';
import type { Cartridge } from './cartridge';
import { initPhysics } from './physics';
import { ENGINE_SYSTEMS, scheduleOf, type System } from './schedule';
import { Session } from './session';
import { PHASES, World } from './world';

beforeAll(initPhysics);

const noop = (name: string, place: { after?: string; before?: string }): System => ({ name, ...place, run: () => {} });

/**
 * THE STEP'S SCHEDULE (stage R2, the forest's second refactor): the engine's systems in their order, and a game's
 * put each in a named place, without editing the world.
 */
describe('the step’s schedule (R2)', () => {
  test('the engine’s systems are the twelve phases, in their order; a world without a game runs those', () => {
    expect(ENGINE_SYSTEMS.map((s) => s.name)).toEqual([...PHASES]);
    const world = new World({ seed: 1 });
    expect(world.schedule).toEqual([...PHASES]);
    world.dispose();
  });

  test('a game’s systems in their places: several after one in the order declared, after what hangs from it; before one, the same', () => {
    const names = scheduleOf([
      noop('rope', { after: 'physics' }),
      noop('rope.knots', { after: 'rope' }),
      noop('water', { after: 'physics' }),
      noop('legs', { before: 'physics' }),
      noop('wind', { before: 'physics' }),
      noop('last', { after: 'story' }),
    ]).map((s) => s.name);
    expect(names.slice(names.indexOf('characters'), names.indexOf('breaks') + 1)).toEqual([
      'characters',
      'legs',
      'wind',
      'physics',
      'rope',
      'rope.knots',
      'water',
      'breaks',
    ]);
    expect(names.at(-1)).toBe('last');
  });

  test('what it refuses: a name that is no word or is there twice, a place both or neither, a place no system has', () => {
    expect(() => scheduleOf([noop('Rope', { after: 'physics' })])).toThrow(/not a system's name/);
    expect(() => scheduleOf([noop('physics', { after: 'spin' })])).toThrow(/in the step already/);
    expect(() => scheduleOf([noop('rope', {})])).toThrow(/one of the two/);
    expect(() => scheduleOf([noop('rope', { after: 'spin', before: 'physics' })])).toThrow(/one of the two/);
    expect(() => scheduleOf([noop('rope', { after: 'swim' })])).toThrow(/no system is named so/);
  });

  test('a game’s system runs at every step in its place, in the world its session makes and the one it loads', () => {
    const seen: string[] = [];
    const cartridge: Cartridge = {
      id: 'scheduled',
      title: 'Scheduled',
      systems: [
        {
          name: 'before_physics',
          before: 'physics',
          run: (w) => void seen.push(`b${w.tick}`),
        },
        { name: 'after_physics', after: 'physics', run: (w) => void seen.push(`a${w.tick}`) },
      ],
      onStart(world) {
        world.createEntity({
          transform: { position: [0, 5, 0], rotation: quat.identity() },
          body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.3 } },
        });
      },
    };
    const session = new Session(cartridge);
    expect(session.world.schedule.indexOf('before_physics')).toBe(session.world.schedule.indexOf('physics') - 1);
    expect(session.world.schedule.indexOf('after_physics')).toBe(session.world.schedule.indexOf('physics') + 1);
    session.step();
    session.step();
    expect(seen).toEqual(['b1', 'a1', 'b2', 'a2']);
    // Loaded from a save, the world keeps its game's systems.
    const save = session.save();
    session.step();
    session.load(save);
    expect(session.world.schedule).toContain('after_physics');
    session.world.dispose();
  });
});
