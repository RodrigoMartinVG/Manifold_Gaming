import type { TerrainLayout, TerrainLayouts, ZoneKinds } from '@manifold/core';

/**
 * THE VALLEY (decision 0032, its layout by decision 0034): about 500 × 500 m under one day, crossed by the forest's
 * three games. North is −Z. At its heart the clearing and the bridge over the creek; the creek runs from the
 * spring, to the north, down to the lake in the southwest; the ruins to the east; a rim of hills all round, whose
 * cliffs hold the caves, broken to the south by the entrance. Made by the engine's generator from this layout, the
 * same bits everywhere.
 */
export const VALLEY: TerrainLayout = {
  cells: 500,
  size: 500,
  seed: 32,
  octaves: [
    { across: 120, height: 14 },
    { across: 40, height: 4 },
    { across: 10, height: 0.8 },
  ],
  flats: [
    // The clearing and the bridge.
    { at: [0, 0], radius: 35, height: 8, blend: 30 },
    // The spring, up to the north.
    { at: [0, -165], radius: 14, height: 12, blend: 25 },
    // The lake's basin, in the southwest.
    { at: [-120, 110], radius: 45, height: 2, blend: 35 },
    // The ruins, to the east.
    { at: [140, -30], radius: 28, height: 11, blend: 25 },
    // The entrance, a pass through the rim to the south.
    { at: [30, 225], radius: 15, height: 6, blend: 40 },
  ],
  creeks: [
    {
      points: [
        [0, -160],
        [10, -110],
        [-4, -55],
        [-5, 0],
        [-25, 40],
        [-70, 80],
        [-105, 100],
      ],
      // Its banks at most 2·depth/width: about 22°, walked down and up (the bridge is for the look and the stags).
      width: 7,
      depth: 1.4,
    },
  ],
  rim: { from: 170, height: 45 },
};

/** The valley's places (x, z), as its levels and tests name them. */
export const PLACES = {
  bridge: [-5, 0],
  clearing: [0, 0],
  spring: [0, -165],
  lake: [-120, 110],
  ruins: [140, -30],
  entrance: [30, 225],
} as const satisfies Record<string, readonly [number, number]>;

/**
 * The lake's water: its surface's height (m), 3.5 m over the basin's 2 m (the forest's F8: one water for the whole
 * valley; the prologue's and the Dojo's lake was 1.2 m deep, too shallow to dive, and the spring's its own).
 */
export const LAKE_SURFACE = 5.5;

/** The forest's terrains, by the name a level's `terrain` line gives (format 11). */
export const FOREST_TERRAINS: TerrainLayouts = { valley: VALLEY };

/**
 * The forest's zones (format 2's sensors): water, a box whose top is its surface, with its medium's `density` (kg/m³),
 * which the engine reads: one that can swim swims in it (F6); drawn so, and what the navigation keeps out of.
 */
export const FOREST_ZONES: ZoneKinds = { water: { density: 1 } };

/**
 * THE VERSION OF ITS RULES (decision 0033's parts): the valley's layout and zones. It goes up when what they make
 * changes what a replay gives; every game whose rules use it names it in its `versions`.
 *
 *   1  the forest's F2: the valley's first layout
 *   2  the forest's F3b: the valley's trees, planted
 *   3  the forest's F8: one water, a medium (its density), the lake full
 */
export const FOREST_VERSION = { forest: 3 } as const;
