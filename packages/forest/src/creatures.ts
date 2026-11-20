import { quat, type Vec3 } from '@manifold/common';
import { component, setComponent, type Entity, type InputAction, type World } from '@manifold/core';
import { ROT, type Rot } from './beam';

/**
 * THE VALLEY'S CREATURES (the forest's F5, decision 0032: "a body of its own size; the fox, the wolves, the stags"):
 * each a character of its own size that a brain drives (decision 0023: it thinks where the match is hosted, and what
 * it asks for is recorded as anyone's), drawn by the forest's view (`creatures-view.ts`: its model, its legs swung by the
 * distance it walks), not by an appearance. Their brains are `brains.ts`.
 *
 * - **A wolf of the Rot:** smaller than the knight, quicker, the shadow on it (`forest.rot`): it comes for the knight
 *   while the Rot is on it; purified by the shield's light, it is a wolf again and runs off (nothing is killed).
 * - **The fox,** the knight's companion: it follows, and on an order goes where the knight's light points and stays
 *   there, its weight on a plate (0032: "a companion that obeys").
 */
export const WOLF_BRAIN = 'forest.wolf';
/** Which creature it is (the view draws it by this: its model, its legs; it has no appearance of its own). */
export const CREATURE = 'forest.creature';
export type Creature = { kind: 'wolf' | 'fox' | 'stag' };
export const WOLF = 'forest.wolf';
/** A wolf: the steps before it may bite again. */
export type Wolf = { rest: number };
/** A bite: how near (m, center to center, on the ground's plane) and how often (steps between two). */
export const BITE = { reach: 1.15, rest: 60 } as const;
export const FOX_BRAIN = 'forest.fox';
/** (The forest's F7) A wolf of a pack: it circles the knight and darts in (`brains.ts`); the Rot on it, less than a lone wolf's. */
export const PACK_BRAIN = 'forest.pack';
export const PACK_ROT = 0.6;

/** The knight's order to the fox (a game declares it among its actions): go where I look and stay; again, follow me. */
export const ORDER = 'forest.order';
export const ORDER_INPUT: InputAction = {
  name: ORDER,
  kind: 'button',
  description: 'an order to the companion: go 4 m ahead of where the character looks and stay there; given again, follow',
};

/** A wolf of the Rot at `at`, its player number `player` (a bot's), looking along `facing`; (F7) of a pack, with `pack`. */
export function makeWolf(world: World, player: number, at: Vec3, facing: Vec3, pack = false): Entity {
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.15, radius: 0.4 } },
    character: {
      player,
      facing: [...facing],
      movement: { walk: { speed: 3.5, run: 6.5, acceleration: 30 } },
    },
    brain: { name: pack ? PACK_BRAIN : WOLF_BRAIN, route: null },
  });
  setComponent(e, CREATURE, { kind: 'wolf' } satisfies Creature);
  // (A pack's wolves carry less of it, `PACK_ROT`: they come three at a time, and a burst cleans one at once.)
  setComponent(e, ROT, { amount: pack ? PACK_ROT : 1, purified: false, told: false } satisfies Rot);
  setComponent(e, WOLF, { rest: 0 } satisfies Wolf);
  return e;
}

/** The fox at `at`, following the knight of `leader`. */
export function makeFox(world: World, player: number, at: Vec3): Entity {
  const e = world.createEntity({
    name: 'fox',
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.1, radius: 0.3 } },
    character: { player, facing: [0, 0, -1], movement: { walk: { speed: 5, run: 8, acceleration: 30 } } },
    brain: { name: FOX_BRAIN, route: null },
  });
  setComponent(e, CREATURE, { kind: 'fox' } satisfies Creature);
  return e;
}

/**
 * THE YOUNG STAG (the forest's F6, decision 0032: "the mount, a younger stag, the first body the player drives that is
 * not the mannequin"): 1.5 m at the withers, a body of its own size (a capsule 1.7 m tall and 1.1 m across: its long
 * body is the view's), quick on the ground and a long jumper, standing still until it is ridden. A knight that presses
 * `use` beside it gets on (the engine's riding, `RIDE_SYSTEM`), on its back over its middle (`STAG_SEAT`: off it, a
 * sharp turn swung the rider round it, 0.3 m in a step): from then on its rider's inputs drive it.
 */
export const STAG_SEAT: Vec3 = [0, 0.8, 0];
export function makeYoungStag(world: World, player: number, at: Vec3, facing: Vec3): Entity {
  const e = world.createEntity({
    name: 'young_stag',
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.3, radius: 0.55 } },
    character: {
      player,
      facing: [...facing],
      movement: { walk: { speed: 5, run: 11, acceleration: 22 }, jump: { speed: 7.5 } },
    },
    mount: { seat: [...STAG_SEAT], rider: null },
  });
  setComponent(e, CREATURE, { kind: 'stag' } satisfies Creature);
  return e;
}

/** What carries a character in the world: its mount while it rides one (its own body is given up), else itself. */
export function carrierOf(world: World, e: Entity): Entity {
  const riding = e.character?.riding;
  return (riding && world.entities.get(riding.mount)) || e;
}

/** Where a character really is in the world: its mount's place while it rides one (its own is the seat's). */
export const groundOf = (world: World, e: Entity): Vec3 | null => carrierOf(world, e).transform?.position ?? null;

/** The knights a creature cares about: the characters no brain drives (not a mount), not down. */
export const knightsOf = (world: World) =>
  [...world.with('character')].filter((k) => k.transform && !k.brain && !k.mount && (k.health?.down ?? -1) < 0);

/**
 * THE WOLVES' BITES AT THIS STEP: each wolf the Rot is still on, within `BITE.reach` of a knight (a character no brain
 * drives, not down; one riding, where its mount is: a bite on its mount is one on it), bites the nearest, at most once
 * every `BITE.rest` steps. What a bite costs is its game's.
 */
export function bites(world: World): { wolf: Entity; knight: Entity }[] {
  const out: { wolf: Entity; knight: Entity }[] = [];
  const knights = knightsOf(world);
  for (const e of world.with('character')) {
    const wolf = component<Wolf>(e, WOLF);
    if (!wolf || !e.transform) continue;
    const at = e.transform.position;
    if (wolf.rest > 0) wolf.rest--;
    if (wolf.rest > 0 || component<Rot>(e, ROT)?.purified) continue;
    let best: Entity | null = null;
    let near: number = BITE.reach;
    for (const k of knights) {
      const to = groundOf(world, k);
      if (!to) continue;
      const [dx, dy, dz] = [to[0] - at[0], to[1] - at[1], to[2] - at[2]];
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < near + (k.character!.riding ? 0.55 : 0) && Math.abs(dy) < 1.5) [best, near] = [k, d];
    }
    if (!best) continue;
    wolf.rest = BITE.rest;
    out.push({ wolf: e, knight: best });
  }
  return out;
}
