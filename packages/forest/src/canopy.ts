import type { Vec3 } from '@manifold/common';
import type { KitPieces, Material } from '@manifold/core';
import made from '../assets/canopy.json' with { type: 'json' };

/**
 * THE CANOPY'S KIT (the forest's F4d): the old tree's crown (a walkway 24 m up round its trunk) and a pillar of bark
 * to climb, their boxes as `art/canopy.py` writes them beside their models, so a level's `kit crown …` line builds the
 * body its model draws (decision 0026). They are all bark: a game gives its world the climbable material (`BARK`).
 */
type Box = { center: number[]; half: number[]; turn?: number };
const piece = (name: 'crown' | 'pillar') => {
  const p = made.pieces[name] as { boxes: Box[]; size: number[] };
  return {
    boxes: p.boxes.map((b) => ({
      center: b.center as Vec3,
      half: b.half as Vec3,
      ...(b.turn ? { turn: { axis: 'y' as const, degrees: b.turn } } : {}),
    })),
    size: p.size as Vec3,
    model: `forest.${name}`,
  };
};
export const CANOPY_KIT: KitPieces = { crown: piece('crown'), pillar: piece('pillar') };

/** Where a crown's liana hangs from, in its frame (its branch's end): 9.5 m out along +X, 9.6 m over its walkway. */
export const BRANCH = made.branch as Vec3;

/**
 * THE OLD TREES' BARK (the forest's F4, decision 0032: "climbing by material: which barks are"): what a character that
 * climbs only what is climbable climbs.
 */
export const BARK: Material = { friction: 0.75, bounce: 0.1, density: 700, drag: 2, climbable: true };
