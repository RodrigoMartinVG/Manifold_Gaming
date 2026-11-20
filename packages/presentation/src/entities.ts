import type { ComponentName, Entity, With, World } from '@manifold/core';

/**
 * THE ENTITIES BY WHAT THEY HAVE, for the view (stage 5.5g, the audit's V7; stage R1). Before 5.5g, eight pieces
 * walked every entity of the world on every frame, and the page found its player by copying all of them, twice
 * a frame and once an event; 5.5g gave the view an index of its own, kept from the world's events. Since R1 the
 * world keeps the index itself (`world.with`, the one the step's systems read), so this is the view's door to
 * it: the world the page draws now, whichever way it came (a restart, a load, a snapshot, a replay, a join), and
 * this page's player, kept until it goes.
 */
export interface EntityIndex {
  /** The entities that have `component` now, in id order. */
  with<C extends ComponentName>(component: C): readonly With<C>[];
  /** This page's player's character (the one it drives), if the world has one. */
  hero(): Entity | undefined;
}

/** The index of the world the page draws now (`world`), for the player `who` says (it may change: driving a bot, joining a match). */
export function createEntityIndex(world: () => World, who: () => number): EntityIndex {
  let hero: Entity | undefined;
  let heroOf = -1;
  let heroIn: World | null = null;
  return {
    with: (component) => [...world().with(component)],
    hero() {
      const now = world();
      const player = who();
      if (hero && heroIn === now && heroOf === player && now.entities.get(hero.id) === hero && hero.character?.player === player)
        return hero;
      hero = undefined;
      heroOf = player;
      heroIn = now;
      for (const e of now.with('character'))
        if (e.character.player === player) {
          hero = e;
          break;
        }
      return hero;
    },
  };
}
