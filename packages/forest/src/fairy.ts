import { quat, type Vec3 } from '@manifold/common';
import { setComponent, type Entity, type World } from '@manifold/core';

/**
 * THE FAIRY (the forest's F9, decision 0037): a second body the player drives, not the mannequin. Her own size, 0.6 m
 * tall (a capsule: small in a valley of 30 m trees), her controller's own step, her own mass; she walks, and off the
 * ground she flies (the engine's `fly`: wing beats that spend her light, gliding on her speed through the air, carried
 * by the wind). Drawn by the forest's view (`fairy-view.ts`: her model, her wings beaten with her beats), not by an
 * appearance.
 */
export const FAIRY = 'forest.fairy';
export const FAIRY_BODY = { kind: 'capsule', halfHeight: 0.15, radius: 0.15 } as const;

/** The fairy at `at`, the player `player`'s, looking along `facing`. */
export function makeFairy(world: World, player: number, at: Vec3, facing: Vec3, name = 'fairy'): Entity {
  const e = world.createEntity({
    name,
    transform: { position: [...at], rotation: quat.identity() },
    body: { type: 'character', shape: { ...FAIRY_BODY } },
    character: {
      player,
      facing: [...facing],
      movement: { walk: { speed: 2, run: 3, acceleration: 20 }, jump: { speed: 4.5 } },
      can: { fly: true },
      controller: { stepHeight: 0.12, stepWidth: 0.1, snapToGround: 0.1 },
      mass: 3,
    },
  });
  setComponent(e, FAIRY, {});
  return e;
}
