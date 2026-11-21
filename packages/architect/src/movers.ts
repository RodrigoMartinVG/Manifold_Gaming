import type { Vec3 } from '@manifold/common';
import { quat } from '@manifold/common';
import type { Entity, World } from '@manifold/core';
import { readStructure, type Sector, type Structure } from './map';
import { STRUCTURE_RESOURCE } from './mesh';

/**
 * WHAT MOVES IN A STRUCTURE (the shooter's S1): its doors' leaves and its lifts' platforms, each a box the engine's
 * mechanism moves when its signal turns on (decision 0018), and back when it turns off.
 *
 *   - A DOOR's leaf fills its way, floor to ceiling, and rises its own height into the matter over it: its underside is
 *     then the doorway's ceiling (the structure draws none there).
 *   - A LIFT's platform rests with its top where the lift says and goes down to the shaft's floor; it is the shaft's
 *     floor (the structure draws none), its sides the shaft's walls under it while it is up.
 *
 * Made by the game when its level is built (`buildMovers`, after `buildLevel`), from its structures' own lines: nothing
 * of them is written in the level twice, and a level written back from its world (`levelOfWorld`) has its structure
 * and no movers, which are made from it again.
 */
export interface MoverBox {
  readonly name: string;
  readonly center: Vec3;
  readonly half: Vec3;
  readonly by: Vec3;
  readonly seconds: number;
  readonly signal: string;
  readonly surface: string;
  readonly kind: 'door' | 'lift';
}

/** How far a lift's platform reaches under its top while it rests (m): down to the shaft's floor, and a hand more. */
const UNDER = 0.1;

/** The movers of a structure standing at `at`: each door's leaf and lift's platform, where it rests, how it moves. */
export function moversOf(structure: Structure, at: Vec3 = [0, 0, 0]): MoverBox[] {
  const out: MoverBox[] = [];
  for (const s of structure.sectors) {
    if (!s.mover) continue;
    if (!s.mover.signal) throw new Error(`the ${s.mover.kind} "${s.name}" follows no signal (\`signal <name>\`)`);
    const [x0, x1] = extent(s, 0);
    const [z0, z1] = extent(s, 1);
    if (s.points.length !== 4 || !s.points.every((p) => (p[0] === x0 || p[0] === x1) && (p[1] === z0 || p[1] === z1)))
      throw new Error(
        `the ${s.mover.kind} "${s.name}" is not a rectangle along x and z (\`${s.mover.kind} <name> … x0 z0 x1 z1\`)`,
      );
    const cx = at[0] + (x0 + x1) / 2;
    const cz = at[2] + (z0 + z1) / 2;
    const hx = (x1 - x0) / 2;
    const hz = (z1 - z0) / 2;
    if (s.mover.kind === 'door') {
      const h = s.ceil - s.floor;
      out.push({
        name: s.name,
        kind: 'door',
        center: [cx, at[1] + s.floor + h / 2, cz],
        half: [hx, h / 2, hz],
        by: [0, h, 0],
        seconds: s.mover.seconds,
        signal: s.mover.signal,
        surface: s.mover.surface,
      });
    } else {
      const high = s.mover.high!;
      const half = (high - s.floor + UNDER) / 2;
      out.push({
        name: s.name,
        kind: 'lift',
        center: [cx, at[1] + high - half, cz],
        half: [hx, half, hz],
        by: [0, s.floor - high, 0],
        seconds: s.mover.seconds,
        signal: s.mover.signal,
        surface: s.mover.surface,
      });
    }
  }
  return out;
}

function extent(s: Sector, k: 0 | 1): [number, number] {
  const values = s.points.map((p) => p[k]);
  return [Math.min(...values), Math.max(...values)];
}

/** The structures standing in a world: each entity whose mesh is a structure's, and what its lines draw. */
export function structuresIn(world: World): { entity: Entity; structure: Structure; lines: readonly string[] }[] {
  const out: { entity: Entity; structure: Structure; lines: readonly string[] }[] = [];
  for (const e of world.with('body')) {
    const shape = e.body!.shape;
    if (shape.kind !== 'mesh' || typeof shape.triangles !== 'string') continue;
    const recipe = world.resourceOf(shape.triangles).recipe;
    if (recipe.kind !== STRUCTURE_RESOURCE) continue;
    const lines = (recipe.params as { lines: string[] }).lines;
    out.push({ entity: e, structure: readStructure(lines, `the structure ${e.name ?? e.id}`), lines });
  }
  return out;
}

/** Builds every structure's movers into a world (after its level): kinematic boxes, named as their rooms, not drawn by the engine. */
export function buildMovers(world: World): Entity[] {
  const made: Entity[] = [];
  for (const { entity, structure } of structuresIn(world))
    for (const m of moversOf(structure, entity.transform!.position))
      made.push(
        world.createEntity({
          name: m.name,
          transform: { position: [...m.center], rotation: quat.identity() },
          body: { type: 'kinematic', shape: { kind: 'box', halfExtents: [...m.half] }, material: 'metal' },
          mechanism: { signal: m.signal, seconds: m.seconds, lift: { by: [...m.by] } },
        }),
      );
  return made;
}
