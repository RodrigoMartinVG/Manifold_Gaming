/**
 * THE ARCHITECT (the shooter's S1, decision 0038): levels drawn as rooms of air and pieces of matter, made into one
 * mesh that collides (the engine's `mesh`, a resource named by its lines) and is drawn (`./view`).
 */
export {
  counterclockwise,
  overlap,
  doubledArea,
  isSimple,
  readStructure,
  snap,
  type Mover,
  type Point,
  type Sector,
  type Solid,
  type Structure,
  type Surfaces,
} from './map';
export { facesOf, normalOf, subtract, triangulate, type Face, type FaceKind } from './faces';
export { meshNumbers, STRUCTURE_RESOURCE, structureOf, trianglesOf, type Triangles } from './mesh';
export { buildMovers, moversOf, structuresIn, type MoverBox } from './movers';
export { drawnFaces, TRIM, trimsOf } from './trims';

/** The architect's version (`Cartridge.versions`): what its faces are made of changes the hash of every level built with it. */
export const ARCHITECT_VERSION = { architect: 1 } as const;
