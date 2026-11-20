import type { Look } from '@manifold/presentation';
import canopy from '../assets/canopy.glb?url';
import knight from '../assets/knight.glb?url';
import spring from '../assets/spring.glb?url';
import stag from '../assets/stag.glb?url';
import trees from '../assets/trees.glb?url';

/**
 * THE FOREST'S LOOK (the forest's F3d, decision 0035: designed for the floor first): fog as an ally that ends the
 * view nearer than the citadel's (the old trees close it in), and a stronger glow from what gives light (the shield's
 * rim, the mushrooms, the stags' spots), which is how light shows on the floor, where six lamps are all there are.
 * The fog's color is the sky's at its hour: at dusk, the golden haze of the concept image.
 */
export const FOREST_LOOK: Look = Object.freeze({
  nightFill: 0.55,
  coolFill: 0x8fa6d8,
  moonlight: 0.45,
  fog: { day: [40, 165], night: [16, 80] } as const,
  exposure: { day: 1.05, night: 1.2 } as const,
  glow: { strength: 0.75, radius: 0.5, threshold: 0.72 } as const,
  vignette: { offset: 1, darkness: 0.9 } as const,
});

/** The forest's models, by the names its entities' appearances give (`forest.knight`, `forest.stag`). */
export const FOREST_MODELS: Readonly<Record<string, string>> = {
  'forest.knight': knight,
  'forest.stag': stag,
  'forest.trees': trees,
  'forest.crown': `${canopy}#crown`,
  'forest.pillar': `${canopy}#pillar`,
  'forest.mirror': `${spring}#mirror`,
  'forest.crystal': `${spring}#crystal`,
  'forest.stone': `${spring}#stone`,
  'forest.shard': `${spring}#shard`,
};
