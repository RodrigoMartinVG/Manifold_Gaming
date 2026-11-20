import { sinCosDegrees, type Vec3 } from '@manifold/common';
import { heightAt, type Entity, type TerrainLayout, type World } from '@manifold/core';
import made from '../assets/stag.json' with { type: 'json' };
import { VALLEY } from './valley';

/**
 * THE GUARDIAN STAGS (the forest's F3d, decision 0032): standing still for now (their gait is the creatures', F5),
 * each a body that never moves whose shape is its four legs (`art/stag.py` writes them beside the model): its body
 * is over a walking character's head, so one walks under its belly. Drawn with its model.
 */
const LEGS = made.legs as { center: Vec3; half: Vec3 }[];

/** A stag standing on the ground at (x, z), turned `degrees` about the vertical (0: looking at −Z). */
export function placeStag(world: World, x: number, z: number, degrees: number, layout: TerrainLayout = VALLEY): Entity {
  const [s, c] = sinCosDegrees(degrees / 2);
  return world.createEntity({
    transform: { position: [x, heightAt(layout, x, z), z], rotation: [0, s, 0, c] },
    body: {
      type: 'fixed',
      shape: { kind: 'compound', parts: LEGS.map((l) => ({ offset: [...l.center], halfExtents: [...l.half] })) },
    },
    appearance: { shape: 'box', size: [1.7, 7.6, 4.4], color: 0x6b5a45, model: 'forest.stag' },
  });
}
