import { beforeAll, describe, expect, test } from 'vitest';
import { quat, type Vec3 } from '@manifold/common';
import { characterParts } from '@manifold/character';
import {
  initPhysics,
  NO_INPUT,
  Session,
  type Cartridge,
  type Entity,
  type Event,
  type PlayerInput,
  type World,
} from '@manifold/core';
import {
  ALT,
  FIREARMS_ATTACK,
  FIREARMS_RELOAD,
  firearms,
  firearmsInputs,
  giveFirearm,
  LAST,
  LOADOUT,
  loadout,
  loadoutOf,
  type Armory,
} from './firearms';

beforeAll(initPhysics);

/** A test's armory: a hammer that slams, a riveter that bursts, a scattergun loaded shell by shell with a slug. */
const ARMORY: Armory = {
  hammer: {
    ammo: null,
    raise: 12,
    fire: { kind: 'melee', damage: 45, reach: 1.7, radius: 0.3, every: 30 },
    alt: { kind: 'slam', damage: 80, radius: 2.5, strength: 600, charge: 60, least: 0.3, every: 45 },
  },
  riveter: {
    ammo: 'rivets',
    raise: 12,
    magazine: { holds: 12, steps: 70 },
    fire: { kind: 'hitscan', damage: 20, reach: 60, spread: 0.6, every: 14 },
    alt: { kind: 'hitscan', damage: 20, reach: 60, spread: 1.5, burst: 3, gap: 4, spends: 3, every: 40 },
  },
  scattergun: {
    ammo: 'shells',
    raise: 18,
    magazine: { holds: 6, steps: 30, oneByOne: true },
    fire: { kind: 'hitscan', damage: 10, reach: 30, spread: 6, pellets: 8, every: 55 },
    alt: { kind: 'hitscan', damage: 60, reach: 70, spread: 0.3, every: 70 },
  },
};

/** A floor, a player with a loadout, and dummies (characters with health, nobody driving them) where asked. */
function range(dummies: Vec3[] = []): Cartridge {
  return {
    id: 'firearms-range',
    title: 'Range',
    inputs: firearmsInputs(ARMORY),
    onStart(world) {
      world.createEntity({
        transform: { position: [0, -0.5, 0], rotation: quat.identity() },
        body: { type: 'fixed', shape: { kind: 'box', halfExtents: [40, 0.5, 40] } },
      });
      const make = (player: number, at: Vec3, game: Entity['game'] = {}) => {
        const parts = characterParts({ player, facing: player === 1 ? [0, 0, -1] : [0, 0, 1], color: 0x93d9c9 });
        world.createEntity({
          name: player === 1 ? 'me' : `dummy_${player}`,
          transform: { position: at, rotation: quat.identity() },
          body: parts.body,
          character: parts.character,
          appearance: parts.appearance,
          health: { most: 1000 },
          game,
        });
      };
      make(1, [0, 0.82, 0], { [LOADOUT]: loadout(ARMORY, ['hammer', 'riveter', 'scattergun'], { rivets: 30, shells: 10 }) });
      dummies.forEach((at, k) => make(50 + k, at));
    },
    onStep(world, events) {
      firearms(world, events, ARMORY);
    },
  };
}

function play(dummies: Vec3[] = []) {
  const session = new Session(range(dummies));
  const world = (): World => session.world;
  const me = (): Entity => world().named('me')!;
  const l = () => loadoutOf(me())!;
  const all: Event[] = [];
  const step = (input: PlayerInput = NO_INPUT) => {
    session.setInput(1, input);
    session.step();
    all.push(...world().stepEvents);
  };
  for (let i = 0; i < 30; i++) step();
  all.length = 0;
  return { session, world, me, l, step, all };
}
const count = (all: Event[], type: Event['type']) => all.filter((e) => e.type === type).length;
const hurtOf = (all: Event[]) => all.reduce((n, e) => n + (e.type === 'hurt' ? e.amount : 0), 0);

/** FIREARMS FROM TABLES (the forge's S3): the mechanisms, measured with a test's armory. */
describe('firearms from tables (the forge’s S3)', () => {
  test('a loadout: its weapons in the armory’s order, each magazine full, the first in the hands; one taken is raised', () => {
    const l = loadout(ARMORY, ['scattergun', 'hammer'], { shells: 4 });
    expect(l.owned).toEqual(['hammer', 'scattergun']);
    expect(l.held).toBe('scattergun');
    expect(l.loaded).toEqual({ scattergun: 6 });
    expect(giveFirearm(l, ARMORY, 'riveter', 24, 100)).toBe(true);
    expect([l.held, l.last, l.owned, l.ammo.rivets, l.loaded.riveter, l.ready]).toEqual([
      'riveter',
      'scattergun',
      ['hammer', 'riveter', 'scattergun'],
      24,
      12,
      112,
    ]);
    // Taken again: only its ammunition.
    expect(giveFirearm(l, ARMORY, 'riveter', 12, 200)).toBe(false);
    expect(l.ammo.rivets).toBe(36);
    expect(() => giveFirearm(l, ARMORY, 'cannon', 1)).toThrow(/no weapon "cannon"/);
  });

  test('slots and the last weapon: each raised in its steps; the last one goes back and forth', () => {
    const { step, l, world } = play();
    step({ 'arms.slot2': true });
    expect(l().held).toBe('riveter');
    step({ 'arms.slot3': true });
    expect([l().held, l().last]).toEqual(['scattergun', 'riveter']);
    step({ [LAST]: true });
    expect([l().held, l().last]).toEqual(['riveter', 'scattergun']);
    world().dispose();
  });

  test('the scattergun: eight pellets a shot, all striking at two metres; its slug, one, far and true', () => {
    const { step, all, l, world } = play([[0, 0.82, -2]]);
    step({ 'arms.slot3': true });
    for (let i = 0; i < 20; i++) step();
    // Aimed at its chest (0.44 m under the eyes, 2 m on).
    const chest = -Math.atan2(0.44, 2) / (Math.PI / 2);
    step({ [FIREARMS_ATTACK]: true, pitch: chest });
    expect(count(all, 'shot')).toBe(8);
    expect(hurtOf(all)).toBe(80);
    expect(l().loaded.scattergun).toBe(5);
    all.length = 0;
    // Pressed again within its rhythm: nothing.
    for (let i = 0; i < 40; i++) step({ [FIREARMS_ATTACK]: i % 2 === 0 });
    expect(count(all, 'fired')).toBe(0);
    for (let i = 0; i < 20; i++) step();
    step({ [ALT]: true, pitch: chest });
    expect(all.filter((e) => e.type === 'fired').map((e) => (e.type === 'fired' ? e.kind : ''))).toEqual(['scattergun:alt']);
    expect(count(all, 'shot')).toBe(1);
    expect(hurtOf(all)).toBe(60);
    world().dispose();
  });

  test('the scattergun reloads shell by shell, and a shot stops the reload with what is in', () => {
    const { step, l, all, world } = play();
    step({ 'arms.slot3': true });
    for (let i = 0; i < 20; i++) step();
    for (let k = 0; k < 3; k++) {
      step({ [FIREARMS_ATTACK]: true });
      for (let i = 0; i < 60; i++) step();
    }
    expect(l().loaded.scattergun).toBe(3);
    step({ [FIREARMS_RELOAD]: true });
    for (let i = 0; i < 31; i++) step();
    expect(l().loaded.scattergun).toBe(4);
    expect(l().reload).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) step();
    expect(l().loaded.scattergun).toBe(5);
    all.length = 0;
    step({ [FIREARMS_ATTACK]: true });
    expect(count(all, 'fired')).toBe(1);
    expect(l().reload).toBe(-1);
    expect([l().loaded.scattergun, l().ammo.shells]).toEqual([4, 8]);
    world().dispose();
  });

  test('the riveter: its magazine of twelve, reloaded whole; its alternate, a burst of three for one press', () => {
    const { step, l, all, world } = play();
    step({ 'arms.slot2': true });
    for (let i = 0; i < 20; i++) step();
    step({ [ALT]: true });
    for (let i = 0; i < 40; i++) step();
    expect(all.filter((e) => e.type === 'shot').length).toBe(3);
    expect(l().loaded.riveter).toBe(9);
    // Empty it: a click when nothing is left loaded, and a reload begun by itself.
    for (let k = 0; k < 9; k++) {
      step({ [FIREARMS_ATTACK]: true });
      for (let i = 0; i < 15; i++) step();
    }
    expect(l().loaded.riveter).toBe(0);
    step({ [FIREARMS_ATTACK]: true });
    expect(l().reload).toBeGreaterThan(0);
    for (let i = 0; i < 72; i++) step();
    expect([l().loaded.riveter, l().ammo.rivets]).toEqual([12, 18]);
    world().dispose();
  });

  test('the hammer: a blow at arm’s length; its slam, charged, hurts and throws more, and spares whoever swung it', () => {
    const { step, all, me, world } = play([[0, 0.82, -1.4]]);
    step({ [FIREARMS_ATTACK]: true });
    expect(hurtOf(all)).toBe(45);
    for (let i = 0; i < 40; i++) step();
    const slam = (held: number) => {
      all.length = 0;
      for (let i = 0; i < held; i++) step({ [ALT]: true });
      step();
      return hurtOf(all);
    };
    const quick = slam(1);
    for (let i = 0; i < 120; i++) step();
    const full = slam(70);
    expect(full).toBeGreaterThan(quick * 2);
    expect(all.some((e) => e.type === 'blast')).toBe(true);
    expect(me().character!.thrown ?? false).toBe(false);
    world().dispose();
  });
});
