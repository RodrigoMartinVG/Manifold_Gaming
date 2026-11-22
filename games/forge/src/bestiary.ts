import { characterParts } from '@manifold/character';
import { quat, type Vec3 } from '@manifold/common';
import { component, setComponent, type Entity, type World } from '@manifold/core';
import { LOADOUT, loadout, type Armory } from '@manifold/arms';

/**
 * THE FORGE'S BESTIARY, ITS FIRST TWO (the forge's S4, decision 0038): each monster a character of its own size that a
 * brain drives (decision 0023: it thinks where the match is hosted, and what it asks for is recorded as anyone's), its
 * attacks the arms library's firearms with the bestiary's own weapons (so a monster's shot is a player's shot: the same
 * mechanism, the same replays), its numbers by the skill the level is played on.
 *
 *   - **the sentry** (centinela), one of the guild's machines: hitscan fodder. It sees in a cone, takes a moment to react,
 *     raises its riveter (its eye lit, heard: `forge.aim`) before a burst of three, at most two aiming at once, and keeps
 *     its distance, strafing; hit, it may flinch (its pain chance) and lose its aim.
 *   - **the crawler** (rastrero), of the slag: low and quick, in packs; it comes round, leaps the last metres and bites.
 *   - (S5) **the turret** (torreta), a machine on a wall or a ceiling (it hovers, still: the engine's `hover` at speed 0):
 *     shut, its armour takes every hit; seeing the delver it opens (its wind-up, the tell), pours rivets for a while and
 *     shuts again; open, and only then, it can be hurt. Broken, it bursts in pieces.
 *   - (S5) **the drone** (zángano), a flyer: it hovers above its target's eyes at its distance, strafing, and fires slow
 *     bolts that can be stepped out of. Broken, it falls burning, and bursts where it lands.
 *
 *   - (S6) **the spitter** (escupidor), of the slag: it keeps its distance and backs away, rears back (its tell) and lobs a
 *     glob of molten slag in an arc that leaves a burning puddle a few seconds where it lands (`slag.ts`).
 *   - (S6) **the slag walker** (escoria): it shambles and swipes; struck down it melts into a puddle and rises again
 *     unless a blast or the hammer finishes it (`slag.ts`).
 *   - (S6) **the nest** (nido): it grows on a wall and, awake, sends out a crawler every few seconds until it is broken
 *     (a still thing, as a turret is: the engine's `hover` at speed 0, too heavy for a blast to move).
 *
 * What a monster is lives in its `forge.foe` component (plain data, hashed): its kind, and whether it is deaf (it wakes
 * only on seeing: an ambush). What it thinks (awake or not, who it is after: the delver, or a monster that hurt it, its
 * flinch) is its brain's memory, and what it does with it its inputs, recorded.
 */
export type FoeKind = 'sentry' | 'crawler' | 'turret' | 'drone' | 'spitter' | 'walker' | 'nest';
/**
 * A monster: its kind, whether it is deaf; (S6) awake already when it is made (`woke`: a crawler out of a nest), and the
 * nest it came out of (`from`). Absent, as before S6.
 */
export type Foe = { kind: FoeKind; deaf: boolean; woke?: boolean; from?: number };
export const FOE = 'forge.foe';
export const foeOf = (e: Entity) => component<Foe>(e, FOE);
export const SENTRY_BRAIN = 'forge.sentry';
/** (The forge's S4b) The sentry's model (`art/sentry.py`); the crawler has no appearance: the forge's view draws it, its legs walking (`bestiary-view.ts`). */
export const SENTRY_MODEL = 'forge.sentry';
export const CRAWLER_BRAIN = 'forge.crawler';
export const TURRET_BRAIN = 'forge.turret';
export const DRONE_BRAIN = 'forge.drone';
export const SPITTER_BRAIN = 'forge.spitter';
export const WALKER_BRAIN = 'forge.walker';
/** (S6) The slag walker's model (`art/slag.py`, dressed on the characters' skeleton, as the sentry). */
export const WALKER_MODEL = 'forge.walker';
/** The input a monster holds while it aims (its wind-up, seen and heard before it fires). */
export const AIM = 'forge.aim';

/** The skills a level is played on: 1 apprentice, 2 journeyman, 3 master (what each zone's `skill` asks for, at least). */
export const SKILLS = [1, 2, 3] as const;
/** How much of a hit the delver takes, by skill. */
export const HURT_BY_SKILL: Readonly<Record<number, number>> = { 1: 0.6, 2: 1, 3: 1.35 };

/**
 * EACH KIND'S NUMBERS (health in multiples of the scattergun's close blast, about 80): its health, how fast it walks and
 * runs (m/s), how far it sees (m) and how wide (degrees), its reaction (steps from first sight to its first aim), its
 * wind-up (steps it aims before it fires), the share of hits that make it flinch, how long a flinch lasts (steps).
 */
export const BESTIARY = Object.freeze({
  sentry: {
    health: 50,
    walk: 2.8,
    run: 4.2,
    sight: 32,
    cone: 110,
    react: 24,
    windup: 26,
    pain: 0.55,
    flinch: 18,
    keep: [7, 15] as const,
  },
  crawler: {
    health: 30,
    walk: 4,
    run: 8,
    sight: 26,
    cone: 160,
    react: 12,
    windup: 0,
    pain: 0.8,
    flinch: 12,
    leap: [3.5, 5.5] as const,
  },
  // (S5) Its wind-up is its opening; `open` the steps it stays open, pouring, and `rest` those it stays shut.
  turret: {
    health: 120,
    walk: 0,
    run: 0,
    sight: 28,
    cone: 150,
    react: 30,
    windup: 30,
    pain: 0.25,
    flinch: 10,
    open: 90,
    rest: 110,
  },
  // (S5) It keeps `above` m over its target's eyes, `keep` m from it along the ground.
  drone: {
    health: 40,
    walk: 3.6,
    run: 3.6,
    sight: 30,
    cone: 220,
    react: 18,
    windup: 24,
    pain: 0.5,
    flinch: 14,
    keep: [6, 13] as const,
    above: 1.6,
  },
  // (S6) It keeps `keep` m from its target, and lobs at most as far as its glob reaches (`reach`, m).
  spitter: {
    health: 60,
    walk: 2.6,
    run: 3.6,
    sight: 30,
    cone: 140,
    react: 20,
    windup: 30,
    pain: 0.5,
    flinch: 16,
    keep: [8, 14] as const,
    reach: 16,
  },
  // (S6) Struck down, it lies melted `rise` steps and stands again, unless finished.
  walker: {
    health: 70,
    walk: 1.5,
    run: 2.1,
    sight: 24,
    cone: 120,
    react: 30,
    windup: 22,
    pain: 0.3,
    flinch: 20,
    rise: 300,
  },
  // (S6) Awake (its target within `wake` m and seen, or hurt), a crawler every `every` steps, at most `most` of its own
  // standing at once and `brood` in all.
  nest: {
    health: 120,
    walk: 0,
    run: 0,
    sight: 20,
    cone: 180,
    react: 40,
    windup: 0,
    pain: 0.15,
    flinch: 0,
    every: 200,
    most: 3,
    brood: 8,
  },
});

/** The bestiary's weapons (firearms, the arms library's mechanisms): the sentry's burst of rivets, the crawler's bite. */
export const BESTIARY_ARMORY: Armory = {
  sentry_rivets: {
    ammo: null,
    raise: 0,
    fire: { kind: 'hitscan', damage: 7, reach: 40, spread: 2.2, burst: 3, gap: 6, every: 80 },
  },
  crawler_bite: {
    ammo: null,
    raise: 0,
    fire: { kind: 'melee', damage: 9, reach: 1.25, radius: 0.35, every: 42 },
  },
  // (S5) The turret's stream of rivets while it is open (fired while held), the drone's slow bolt.
  turret_rivets: {
    ammo: null,
    raise: 0,
    auto: true,
    fire: { kind: 'hitscan', damage: 4, reach: 36, spread: 4, every: 8 },
  },
  drone_bolt: {
    ammo: null,
    raise: 0,
    fire: {
      kind: 'projectile',
      damage: 12,
      speed: 11,
      radius: 0.16,
      life: 200,
      look: { color: 0x7fd0ff, size: 0.28 },
      every: 90,
    },
  },
  // (S6) The spitter's glob, lobbed (its brain aims the arc), that leaves a burning puddle where it lands; the walker's
  // swipe, slow and heavy.
  spitter_glob: {
    ammo: null,
    raise: 0,
    fire: {
      kind: 'projectile',
      damage: 12,
      speed: 13,
      radius: 0.18,
      life: 240,
      gravity: true,
      look: { color: 0xff7a20, size: 0.32 },
      every: 150,
    },
  },
  walker_swipe: {
    ammo: null,
    raise: 0,
    fire: { kind: 'melee', damage: 18, reach: 1.5, radius: 0.4, every: 60 },
  },
};

/** A sentry where its zone is, looking where the zone looks; deaf if the zone says so. */
export function makeSentry(world: World, player: number, at: Vec3, facing: Vec3, deaf: boolean): Entity {
  const n = BESTIARY.sentry;
  const parts = characterParts({ player, facing, color: 0x6d747c });
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: parts.body,
    character: {
      ...parts.character,
      movement: { ...parts.character.movement, walk: { ...parts.character.movement?.walk, speed: n.walk, run: n.run } },
    },
    appearance: { ...parts.appearance, model: SENTRY_MODEL },
    health: { most: n.health },
    brain: { name: SENTRY_BRAIN, route: null },
    game: { [LOADOUT]: loadout(BESTIARY_ARMORY, ['sentry_rivets'], {}) },
  });
  setComponent(e, FOE, { kind: 'sentry', deaf } satisfies Foe);
  return e;
}

/** A crawler where its zone is: low, dark, its slag glowing (drawn by the forge's view, `bestiary-view.ts`: no appearance). */
export function makeCrawler(world: World, player: number, at: Vec3, facing: Vec3, deaf: boolean): Entity {
  const n = BESTIARY.crawler;
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.12, radius: 0.36 } },
    character: {
      player,
      facing: [...facing],
      movement: { walk: { speed: n.walk, run: n.run, acceleration: 34 }, jump: { speed: 4.2 } },
    },
    health: { most: n.health },
    brain: { name: CRAWLER_BRAIN, route: null },
    game: { [LOADOUT]: loadout(BESTIARY_ARMORY, ['crawler_bite'], {}) },
  });
  setComponent(e, FOE, { kind: 'crawler', deaf } satisfies Foe);
  return e;
}

/** (S6) A spitter where its zone is: hunched, its sac of slag on its back (drawn by the forge's view: no appearance). */
export function makeSpitter(world: World, player: number, at: Vec3, facing: Vec3, deaf: boolean): Entity {
  const n = BESTIARY.spitter;
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.3, radius: 0.42 } },
    character: {
      player,
      facing: [...facing],
      movement: { walk: { speed: n.walk, run: n.run, acceleration: 20 } },
    },
    health: { most: n.health },
    brain: { name: SPITTER_BRAIN, route: null },
    game: { [LOADOUT]: loadout(BESTIARY_ARMORY, ['spitter_glob'], {}) },
  });
  setComponent(e, FOE, { kind: 'spitter', deaf } satisfies Foe);
  return e;
}

/** (S6) A slag walker where its zone is: the size of a man, slow (its model dressed on the characters' skeleton). */
export function makeWalker(world: World, player: number, at: Vec3, facing: Vec3, deaf: boolean): Entity {
  const n = BESTIARY.walker;
  const parts = characterParts({ player, facing, color: 0x3a2a24 });
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: parts.body,
    character: {
      ...parts.character,
      movement: { ...parts.character.movement, walk: { ...parts.character.movement?.walk, speed: n.walk, run: n.run } },
    },
    appearance: { ...parts.appearance, model: WALKER_MODEL },
    health: { most: n.health },
    brain: { name: WALKER_BRAIN, route: null },
    game: { [LOADOUT]: loadout(BESTIARY_ARMORY, ['walker_swipe'], {}) },
  });
  setComponent(e, FOE, { kind: 'walker', deaf } satisfies Foe);
  return e;
}

/** (S5) A machine that hovers (the engine's `hover`): a capsule of its size, its speed, its health, its brain, its weapon. */
function machine(
  world: World,
  player: number,
  at: Vec3,
  facing: Vec3,
  o: { kind: 'turret' | 'drone'; deaf: boolean; half: number; radius: number; speed: number; brain: string; weapon: string },
): Entity {
  const n = BESTIARY[o.kind];
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: o.half, radius: o.radius } },
    character: {
      player,
      facing: [...facing],
      can: { hover: true, crouch: false, roll: false, block: false },
      movement: { hover: { speed: o.speed, acceleration: 8 } },
    },
    health: { most: n.health },
    brain: { name: o.brain, route: null },
    game: { [LOADOUT]: loadout(BESTIARY_ARMORY, [o.weapon], {}) },
  });
  setComponent(e, FOE, { kind: o.kind, deaf: o.deaf } satisfies Foe);
  return e;
}

/** (S5) A turret where its zone is, looking where the zone looks: still, on a wall or a ceiling. */
export const makeTurret = (world: World, player: number, at: Vec3, facing: Vec3, deaf: boolean) =>
  machine(world, player, at, facing, {
    kind: 'turret',
    deaf,
    half: 0.1,
    radius: 0.32,
    speed: 0,
    brain: TURRET_BRAIN,
    weapon: 'turret_rivets',
  });

/** (S5) A drone where its zone is, looking where the zone looks. */
export const makeDrone = (world: World, player: number, at: Vec3, facing: Vec3, deaf: boolean) =>
  machine(world, player, at, facing, {
    kind: 'drone',
    deaf,
    half: 0.08,
    radius: 0.3,
    speed: BESTIARY.drone.walk,
    brain: DRONE_BRAIN,
    weapon: 'drone_bolt',
  });

/**
 * (S6) A nest where its zone is, against the wall behind it, looking out: still and heavy (the engine's `hover` at speed
 * 0, a blast's push nothing to it), no brain (what it does is the forge's step, `slag.ts`), no weapon.
 */
export function makeNest(world: World, player: number, at: Vec3, facing: Vec3, deaf: boolean): Entity {
  const n = BESTIARY.nest;
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.25, radius: 0.5 } },
    character: {
      player,
      facing: [...facing],
      mass: 1e6,
      can: { hover: true, crouch: false, roll: false, block: false },
      movement: { hover: { speed: 0, acceleration: 8 } },
    },
    health: { most: n.health },
  });
  setComponent(e, FOE, { kind: 'nest', deaf } satisfies Foe);
  return e;
}

/** The monsters standing (not down). */
export const foesIn = (world: World) => [...world.with('character')].filter((e) => foeOf(e) && e.health && e.health.down < 0);
