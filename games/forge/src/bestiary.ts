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
 *
 * What a monster is lives in its `forge.foe` component (plain data, hashed): its kind, and whether it is deaf (it wakes
 * only on seeing: an ambush). What it thinks (awake or not, who it is after: the delver, or a monster that hurt it, its
 * flinch) is its brain's memory, and what it does with it its inputs, recorded.
 */
export type FoeKind = 'sentry' | 'crawler';
export type Foe = { kind: FoeKind; deaf: boolean };
export const FOE = 'forge.foe';
export const foeOf = (e: Entity) => component<Foe>(e, FOE);
export const SENTRY_BRAIN = 'forge.sentry';
/** (The forge's S4b) The sentry's model (`art/sentry.py`); the crawler has no appearance: the forge's view draws it, its legs walking (`bestiary-view.ts`). */
export const SENTRY_MODEL = 'forge.sentry';
export const CRAWLER_BRAIN = 'forge.crawler';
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

/** The monsters standing (not down). */
export const foesIn = (world: World) => [...world.with('character')].filter((e) => foeOf(e) && e.health && e.health.down < 0);
