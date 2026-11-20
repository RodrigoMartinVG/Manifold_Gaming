/**
 * WHAT BOTS PLAN WITH (stage 4d, decisions 0023 and 0024): the navigation of a level, paths over it,
 * and what a signal asks for. It runs where the match is hosted, out of the hash, without a screen.
 */
export {
  buildNav,
  CELL,
  cellAt,
  chest,
  inZone,
  NAV_BODY,
  NAV_BUDGET,
  navBuilding,
  navOf,
  type Cell,
  type Condition,
  type Edge,
  type EdgeKind,
  type Nav,
  type NavBody,
} from './navigation';
export { findPath, type Path, type PlanOptions, type Step } from './path';
export { wayTo, type Way } from './signals';
export { buildTerrainNav, REGION, STEEPEST, terrainNavOf, type TerrainNav, type TerrainNavOptions } from './terrain';
