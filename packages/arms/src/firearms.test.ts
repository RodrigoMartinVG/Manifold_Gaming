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

/** (The forge's S5) A rotary that spins and heats, and a bolter that fires slow projectiles. */
const MACHINES: Armory = {
  rotary: {
    ammo: 'rivets',
    raise: 10,
    auto: true,
    spin: { up: 30, down: 60 },
    heat: { per: 1, cool: 0.1, most: 20, back: 8 },
    fire: { kind: 'hitscan', damage: 7, reach: 60, spread: 3, every: 4 },
  },
  bolter: {
    ammo: null,
    raise: 0,
    fire: { kind: 'projectile', damage: 12, speed: 10, radius: 0.15, life: 120, look: { color: 0x7fd0ff, size: 0.3 }, every: 40 },
  },
  // (The forge's S6) A launcher: a rocket that blows where it strikes; its alternate a grenade, lobbed, that bounces and
  // bursts at its fuse.
  launcher: {
    ammo: null,
    raise: 0,
    fire: {
      kind: 'projectile',
      damage: 40,
      speed: 20,
      radius: 0.1,
      life: 180,
      blast: { radius: 3.5, strength: 800, damage: 100 },
      every: 50,
    },
    alt: {
      kind: 'projectile',
      damage: 0,
      speed: 9,
      radius: 0.09,
      life: 120,
      gravity: true,
      lift: 3,
      bounce: { normal: 0.45, along: 0.7 },
      fuse: true,
      blast: { radius: 3.5, strength: 800, damage: 100 },
      every: 40,
    },
  },
};

/** A floor, the player with the machines, and a dummy 6 m ahead of it. */
function machines() {
  const session = new Session({
    id: 'firearms-machines',
    title: 'Machines',
    inputs: firearmsInputs(MACHINES),
    onStart(world) {
      world.createEntity({
        transform: { position: [0, -0.5, 0], rotation: quat.identity() },
        body: { type: 'fixed', shape: { kind: 'box', halfExtents: [40, 0.5, 40] } },
      });
      for (const [player, at] of [
        [1, [0, 0.82, 0]],
        [50, [0, 0.82, -6]],
      ] as const) {
        const parts = characterParts({ player, facing: player === 1 ? [0, 0, -1] : [0, 0, 1], color: 0x93d9c9 });
        world.createEntity({
          name: player === 1 ? 'me' : 'dummy',
          transform: { position: [...at], rotation: quat.identity() },
          body: parts.body,
          character: parts.character,
          health: { most: 1000 },
          game: player === 1 ? { [LOADOUT]: loadout(MACHINES, ['rotary', 'bolter', 'launcher'], { rivets: 300 }) } : {},
        });
      }
    },
    onStep(world, events) {
      firearms(world, events, MACHINES);
    },
  });
  const me = () => session.world.named('me')!;
  const l = () => loadoutOf(me())!;
  const all: Event[] = [];
  const step = (input: PlayerInput = NO_INPUT, n = 1) => {
    for (let i = 0; i < n; i++) {
      session.setInput(1, input);
      session.step();
      all.push(...session.world.stepEvents);
    }
  };
  step(NO_INPUT, 20);
  all.length = 0;
  return { session, me, l, step, all };
}

describe('firearms that spin, heat and fly (the forge’s S5)', () => {
  test('the rotary fires only once spun up (half a second held); its alternate spins it without firing, and then the fire is at once', () => {
    const m = machines();
    m.step({ [FIREARMS_ATTACK]: true }, 29);
    expect(count(m.all, 'fired')).toBe(0);
    m.step({ [FIREARMS_ATTACK]: true }, 31);
    // Spun up at the 30th step, then a rivet every 4 steps: 8 in the half second after.
    expect(count(m.all, 'fired')).toBeGreaterThanOrEqual(7);
    expect(count(m.all, 'fired')).toBeLessThanOrEqual(9);
    expect(hurtOf(m.all)).toBeGreaterThan(0);
    // Let go a second: it has wound down. Its alternate held spins it, firing nothing; with it spun, the fire is at once.
    m.step(NO_INPUT, 60);
    expect(m.l().spin).toBe(0);
    m.all.length = 0;
    m.step({ [ALT]: true }, 40);
    expect(count(m.all, 'fired')).toBe(0);
    expect(m.l().spin).toBe(30);
    m.step({ [ALT]: true, [FIREARMS_ATTACK]: true }, 2);
    expect(count(m.all, 'fired')).toBe(1);
  });

  test('the rotary heats: held long it is hot and stops, until it has cooled to its back; then it fires again', () => {
    const m = machines();
    // A shot adds 1 and its four steps cool 0.4: 0.6 a shot, hot at 20 after some 34 shots.
    m.step({ [FIREARMS_ATTACK]: true }, 30 + 4 * 36);
    expect(m.l().hot).toEqual(['rotary']);
    const fired = count(m.all, 'fired');
    m.step({ [FIREARMS_ATTACK]: true }, 40);
    expect(count(m.all, 'fired')).toBe(fired);
    // From 20 down to 8 at 0.1 a step: two seconds after it went hot.
    m.step({ [ALT]: true }, 100);
    expect(m.l().hot).toEqual([]);
    m.all.length = 0;
    m.step({ [FIREARMS_ATTACK]: true }, 10);
    expect(count(m.all, 'fired')).toBeGreaterThan(0);
  });

  test('a bolt flies from the eyes at its speed, strikes what it meets and is gone; slow, it takes most of a second to cross 6 m', () => {
    const m = machines();
    m.step({ 'arms.slot2': true });
    m.step(NO_INPUT, 2);
    m.all.length = 0;
    m.step({ [FIREARMS_ATTACK]: true });
    const bolt = [...m.session.world.with('projectile')][0]!;
    expect(bolt.projectile.from).toBe(m.me().id);
    expect(bolt.appearance?.color).toBe(0x7fd0ff);
    m.step(NO_INPUT, 30);
    expect(count(m.all, 'impact')).toBe(0);
    m.step(NO_INPUT, 30);
    expect(count(m.all, 'impact')).toBe(1);
    expect(hurtOf(m.all)).toBe(12);
    expect([...m.session.world.with('projectile')]).toHaveLength(0);
  });
});

describe('firearms that blow, bounce and burst (the forge’s S6)', () => {
  test('a rocket blows where it strikes: the dummy 6 m on is hurt by its strike and the blast, and thrown away', () => {
    const m = machines();
    m.step({ 'arms.slot3': true });
    m.step(NO_INPUT, 2);
    m.all.length = 0;
    m.step({ [FIREARMS_ATTACK]: true });
    const dummy = m.session.world.named('dummy')!;
    // Thrown, the step it blows (it lands and stops soon after).
    let thrown = 0;
    for (let i = 0; i < 30 && count(m.all, 'blast') === 0; i++) {
      m.step();
      thrown = dummy.character!.velocity[2];
    }
    m.step(NO_INPUT, 5);
    expect(count(m.all, 'impact')).toBe(1);
    expect(count(m.all, 'blast')).toBe(1);
    // Its strike (40), and the blast where it struck its head, most of a metre from its middle: some four fifths of it.
    expect(hurtOf(m.all)).toBeGreaterThanOrEqual(40 + 75);
    expect(thrown).toBeLessThan(-3);
  });

  test('a rocket at its maker’s feet throws it up (the rocket’s jump), and it is hurt by its share', () => {
    const m = machines();
    m.step({ 'arms.slot3': true });
    m.step(NO_INPUT, 2);
    m.all.length = 0;
    m.step({ [FIREARMS_ATTACK]: true, pitch: -1 });
    m.step({ pitch: -1 }, 5);
    const me = m.me();
    expect(count(m.all, 'blast')).toBe(1);
    expect(me.character!.velocity[1]).toBeGreaterThan(4);
    expect(me.health!.points).toBeLessThan(1000);
  });

  test('a grenade is lobbed, bounces off the floor, and bursts at its fuse, two seconds on, where it lies', () => {
    const m = machines();
    m.step({ 'arms.slot3': true });
    m.step(NO_INPUT, 2);
    m.all.length = 0;
    m.step({ [ALT]: true, face: [1, 0, 0] });
    const g = [...m.session.world.with('projectile')][0]!;
    expect(g.projectile.velocity[1]).toBeGreaterThan(2.9);
    expect(g.projectile.bounce).toEqual({ normal: 0.45, along: 0.7 });
    m.step(NO_INPUT, 110);
    expect(count(m.all, 'blast')).toBe(0);
    expect(m.all.filter((e) => e.type === 'sound' && e.sound === 'hit').length).toBeGreaterThan(0);
    m.step(NO_INPUT, 12);
    expect(count(m.all, 'blast')).toBe(1);
    const impact = m.all.find((e) => e.type === 'impact') as Extract<Event, { type: 'impact' }>;
    expect(impact.hit).toBeNull();
    expect(impact.kind).toBe('launcher:alt');
    expect(impact.at[1]).toBeLessThan(0.3);
  });
});
