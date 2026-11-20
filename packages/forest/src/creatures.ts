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
export type Creature = { kind: 'wolf' | 'fox' };
export const WOLF = 'forest.wolf';
/** A wolf: the steps before it may bite again. */
export type Wolf = { rest: number };
/** A bite: how near (m, center to center, on the ground's plane) and how often (steps between two). */
export const BITE = { reach: 1.15, rest: 60 } as const;
export const FOX_BRAIN = 'forest.fox';

/** The knight's order to the fox (a game declares it among its actions): go where I look and stay; again, follow me. */
export const ORDER = 'forest.order';
export const ORDER_INPUT: InputAction = {
  name: ORDER,
  kind: 'button',
  description: 'an order to the companion: go 4 m ahead of where the character looks and stay there; given again, follow',
};

/** A wolf of the Rot at `at`, its player number `player` (a bot's), looking along `facing`. */
export function makeWolf(world: World, player: number, at: Vec3, facing: Vec3): Entity {
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.15, radius: 0.4 } },
    character: {
      player,
      facing: [...facing],
      movement: { walk: { speed: 3.5, run: 6.5, acceleration: 30 } },
    },
    brain: { name: WOLF_BRAIN, route: null },
  });
  setComponent(e, CREATURE, { kind: 'wolf' } satisfies Creature);
  setComponent(e, ROT, { amount: 1, purified: false, told: false } satisfies Rot);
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
 * THE WOLVES' BITES AT THIS STEP: each wolf the Rot is still on, within `BITE.reach` of a knight (a character no brain
 * drives, not down), bites the nearest, at most once every `BITE.rest` steps. What a bite costs is its game's.
 */
export function bites(world: World): { wolf: Entity; knight: Entity }[] {
  const out: { wolf: Entity; knight: Entity }[] = [];
  const knights = [...world.with('character')].filter((k) => k.transform && !k.brain && (k.health?.down ?? -1) < 0);
  for (const e of world.with('character')) {
    const wolf = component<Wolf>(e, WOLF);
    if (!wolf || !e.transform) continue;
    const at = e.transform.position;
    if (wolf.rest > 0) wolf.rest--;
    if (wolf.rest > 0 || component<Rot>(e, ROT)?.purified) continue;
    let best: Entity | null = null;
    let near: number = BITE.reach;
    for (const k of knights) {
      const to = k.transform!.position;
      const [dx, dy, dz] = [to[0] - at[0], to[1] - at[1], to[2] - at[2]];
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < near && Math.abs(dy) < 1.5) [best, near] = [k, d];
    }
    if (!best) continue;
    wolf.rest = BITE.rest;
    out.push({ wolf: e, knight: best });
  }
  return out;
}
