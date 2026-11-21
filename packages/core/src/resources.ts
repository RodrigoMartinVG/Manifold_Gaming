import { terrainHeights, type TerrainLayout } from './terrain';
import type { CompoundPart, PlainData, Shape } from './types';
import { OWNED } from './words';

/**
 * RESOURCES BY REFERENCE (stage R3, the forest's F2, decision 0034): large data that never changes, kept once in a
 * world and named by its hash, so that what an entity holds is the name. The world's hash and its snapshots carry
 * the name, never the numbers (a valley's 251,001 heights took 27 to 30 ms of every hash inside an entity, F0a).
 *
 * A resource is made from a RECIPE (what kind it is and its parameters, plain data) by its kind's maker, here: the
 * same recipe gives the same numbers, and so the same name, in every runtime. A snapshot carries the recipes, and
 * a world restored makes its resources again and checks they come out with the same names. (A file a script made,
 * when one comes, is a kind whose recipe names it and its hash.)
 */
export interface ResourceRecipe {
  readonly kind: string;
  readonly params: PlainData;
}

export interface Resource {
  /** `<kind>.<8 hex digits of its numbers' hash>`. */
  readonly name: string;
  readonly recipe: ResourceRecipe;
  readonly numbers: Float32Array;
}

/** A kind's maker: from its parameters, its numbers. */
export type ResourceMaker = (params: PlainData) => Float32Array;

/**
 * EACH KIND'S MAKER, by its name: the engine's (`terrain`), and those a library adds (`addResourceMaker`: the forest's
 * trees, `forest.trees`), each when its module is loaded, as a game's models are. A snapshot naming a kind no module
 * added is refused when it is restored, with the kind's name.
 */
export const RESOURCE_MAKERS: Readonly<Record<string, ResourceMaker>> = {
  terrain: (params) => terrainHeights(params as unknown as TerrainLayout),
};
const added = new Map<string, ResourceMaker>();

/** A library's kind of resource, by its namespaced name (`forest.trees`); the same maker again changes nothing. */
export function addResourceMaker(kind: string, maker: ResourceMaker) {
  if (!OWNED.test(kind)) throw new Error(`"${kind}" is not a library's resource kind: \`<library>.<kind>\`, like forest.trees`);
  const known = added.get(kind);
  if (known && known !== maker) throw new Error(`the resource kind "${kind}" has another maker already`);
  added.set(kind, maker);
}

/**
 * PARTS BY REFERENCE (the forest's F3b): a compound's parts as a resource's numbers, eleven a part: its offset (3),
 * its half extents (3), its rotation (4: x, y, z, w) and a tag a game reads (which tree it is). Hundreds of trees are
 * one entity whose shape names them, instead of hundreds of entities in every hash (596 trees: 9.4 ms of hash).
 */
export const PART_NUMBERS = 11;

/** The FNV-1a hash of these numbers' bytes, as 8 hex digits. */
function hashOf(numbers: Float32Array): string {
  const bytes = new Uint8Array(numbers.buffer, numbers.byteOffset, numbers.byteLength);
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i]!, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/**
 * The resources made lately, by their recipe (as text), shared by every world: a resource never changes, so a
 * world restored (a save loaded, a window re-simulated, a match joined) takes the one made before instead of
 * making the valley again (about 100 ms). The last few only.
 */
const made = new Map<string, Resource>();
const KEPT = 8;

/** A resource made from its recipe, named (or the same one, made lately). */
export function makeResource(recipe: ResourceRecipe): Resource {
  const key = JSON.stringify(recipe);
  const known = made.get(key);
  if (known) return known;
  const make = Object.hasOwn(RESOURCE_MAKERS, recipe.kind) ? RESOURCE_MAKERS[recipe.kind] : added.get(recipe.kind);
  if (!make)
    throw new Error(
      `no resource of the kind "${recipe.kind}" (${[...Object.keys(RESOURCE_MAKERS), ...added.keys()].join(', ')}): is the library that makes it loaded?`,
    );
  const numbers = make(recipe.params);
  const resource: Resource = { name: `${recipe.kind}.${hashOf(numbers)}`, recipe, numbers };
  made.set(key, resource);
  if (made.size > KEPT) made.delete(made.keys().next().value!);
  return resource;
}

/**
 * A SHAPE WITH ITS RESOURCES' NUMBERS IN IT (for the physics, which takes numbers: the core resolves the names at
 * its boundary, and the entity keeps them). The same shape if it names none.
 */
export function resolvedShape(shape: Shape, numbersOf: (name: string) => Float32Array): Shape {
  if (shape.kind === 'heightfield' && typeof shape.heights === 'string')
    return { ...shape, heights: Array.from(numbersOf(shape.heights)) };
  if (shape.kind === 'compound' && typeof shape.parts === 'string') return { ...shape, parts: partsOf(numbersOf(shape.parts)) };
  if (shape.kind === 'mesh' && typeof shape.triangles === 'string')
    return { ...shape, triangles: Array.from(numbersOf(shape.triangles)) };
  return shape;
}

/** A resource's numbers as a compound's parts (`PART_NUMBERS` a part; its tag is left to whoever reads it). */
export function partsOf(numbers: ArrayLike<number>): CompoundPart[] {
  const out: CompoundPart[] = [];
  for (let k = 0; k + PART_NUMBERS <= numbers.length; k += PART_NUMBERS) {
    const n = (i: number) => numbers[k + i]!;
    out.push({ offset: [n(0), n(1), n(2)], halfExtents: [n(3), n(4), n(5)], rotation: [n(6), n(7), n(8), n(9)] });
  }
  return out;
}
