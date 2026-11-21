import { quat, vec3, type Vec3 } from '@manifold/common';
import { component, setComponent, type Entity, type World } from '@manifold/core';

/**
 * WHAT BREAKS IN THE FORGE (the forge's S4b, decision 0038: "tiene que haber cosas que se destruyan"): barrels and crates,
 * each a body the physics moves (pushed, thrown by a blast), with health, so a shot or a blow that strikes it hurts it.
 *
 *   - **A barrel** of the forge's fuel: brought down, it blows a tenth of a second later (`BARREL.fuse`), throwing and
 *     hurting all round by its share (`BARREL.damage` at its middle, less to `BARREL.radius`): a barrel beside another sets
 *     it off, and a row of them goes off one after another.
 *   - **A crate:** broken, it is gone in splinters (the presentation's fragments, from the world's `broke`), and what it
 *     held is left where it stood: rivets, shells, health or armor (`loot`, `amount`).
 *
 * Plain data in their components; their bodies the engine's. What a blast does to whoever is near is the engine's
 * (`explode`), what it takes from them the forge's (their health, by their share).
 */
export const BARREL = { half: [0.3, 0.45, 0.3] as Vec3, health: 20, fuse: 6, radius: 4.5, damage: 80, strength: 900 } as const;
export const CRATE = { half: [0.4, 0.4, 0.4] as Vec3, health: 25 } as const;
const BARREL_KEY = 'forge.barrel';
const CRATE_KEY = 'forge.crate';
type Barrel = { blown: boolean };
type Crate = { loot: number; amount: number };

/** What a crate's `loot` is: 1 rivets, 2 shells, 3 health, 4 armor; 0 nothing. */
const LOOT: readonly ({ kind: string; params: Record<string, number[]> } | null)[] = [
  null,
  { kind: 'ammo', params: { kind: [1] } },
  { kind: 'ammo', params: { kind: [2] } },
  { kind: 'health', params: {} },
  { kind: 'armor', params: {} },
];

/** A barrel standing at `at` (its zone's place: its middle). */
export function makeBarrel(world: World, at: Vec3): Entity {
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'dynamic', shape: { kind: 'box', halfExtents: [...BARREL.half] }, material: 'metal' },
    appearance: { shape: 'box', size: vec3.scale(BARREL.half, 2), color: 0x8a2a1c, model: 'forge.barrel' },
    health: { most: BARREL.health },
  });
  setComponent(e, BARREL_KEY, { blown: false } satisfies Barrel);
  return e;
}

/** A crate at `at`, holding `loot` (`amount` of it). */
export function makeCrate(world: World, at: Vec3, loot: number, amount: number): Entity {
  const e = world.createEntity({
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'dynamic', shape: { kind: 'box', halfExtents: [...CRATE.half] }, material: 'wood' },
    appearance: { shape: 'box', size: vec3.scale(CRATE.half, 2), color: 0x7a5a3a, model: 'forge.crate' },
    health: { most: CRATE.health },
  });
  setComponent(e, CRATE_KEY, { loot, amount } satisfies Crate);
  return e;
}

/**
 * THE BREAKABLES' STEP: each barrel brought down blows once its fuse is out, each crate brought down breaks (its loot left
 * where it was). A blast's hurt is from whoever brought the barrel down, so a chain of barrels a shot set off is that
 * shot's (and a monster caught in it, the delver's to count).
 */
export function breakables(world: World) {
  for (const e of [...world.with('health')]) {
    if (e.health.down < 0 || !e.transform) continue;
    const barrel = component<Barrel>(e, BARREL_KEY);
    const crate = component<Crate>(e, CRATE_KEY);
    if (barrel && !barrel.blown && world.tick - e.health.down >= BARREL.fuse) {
      barrel.blown = true;
      const at: Vec3 = [...e.transform.position];
      const by = (e.game?.['forge.by'] as { id: number } | undefined)?.id ?? null;
      world.emit({ type: 'broke', entity: e.id, at, by: by ?? e.id, energy: 50, seed: world.tick * 31 + e.id });
      world.removeEntity(e.id);
      for (const { entity, share } of world.explode(at, BARREL.radius, BARREL.strength, by))
        if (world.entities.get(entity)?.health)
          world.hurt(entity, Math.round(BARREL.damage * share), { from: by, kind: 'barrel' });
    } else if (crate) {
      const at: Vec3 = [...e.transform.position];
      const by = (e.game?.['forge.by'] as { id: number } | undefined)?.id ?? e.id;
      world.emit({ type: 'broke', entity: e.id, at, by, energy: 10, seed: world.tick * 17 + e.id });
      world.removeEntity(e.id);
      const loot = LOOT[crate.loot];
      if (loot)
        world.createEntity({
          // (A zone counts who has its middle in it: from the floor the crate stood on, a body's height up.)
          transform: { position: [at[0], at[1] - CRATE.half[1] + 0.8, at[2]], rotation: quat.identity() },
          sensor: { kind: loot.kind, half: [0.5, 0.8, 0.5], params: { ...loot.params, amount: [crate.amount] } },
          appearance: {
            shape: 'box',
            size: [0.3, 0.25, 0.25],
            color: loot.kind === 'health' ? 0xe8e8e0 : loot.kind === 'armor' ? 0x6aa86a : 0xb08a4a,
          },
        });
    }
  }
}

/** Remembers who brought a breakable down (its blast is theirs): the world's `down` events, each step. */
export function rememberBreakers(world: World, events: readonly { type: string; target?: number; from?: number | null }[]) {
  for (const ev of events) {
    if (ev.type !== 'down' || ev.target === undefined) continue;
    const e = world.entities.get(ev.target);
    if (!e || (!component(e, BARREL_KEY) && !component(e, CRATE_KEY))) continue;
    if (ev.from !== null && ev.from !== undefined) setComponent(e, 'forge.by', { id: ev.from });
  }
}
