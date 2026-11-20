import { quat, type Vec3 } from '@manifold/common';
import { resolvedShape, sampleHeights, type CompoundPart, type Entity, type Shape, type World } from '@manifold/core';
import { CELL, NAV_BODY, type NavBody } from './navigation';

/**
 * NAVIGATION OVER TERRAIN (the forest's F2c, decision 0034): where a body can go on a height field, its cells
 * computed by the terrain itself, not sampled from the physics. A cell (half a meter, as the rest of the
 * navigation) is walkable where the ground's slope is at most the body's steepest (30° for the games' character,
 * which it stands on: F0b), it is not in water, and nothing else that never moves is in the way there: only near
 * such things is the physics asked, with the terrain left out of the question (F0c: 7 µs a question against 31).
 *
 * The valley's million cells are kept by REGIONS of 32 m (64 × 64 cells), each built the first time a path
 * needs it (F0c: 13 ms a region). Where two regions' walkable cells meet along their border, a PORTAL; inside a
 * region, how far each of its portals is from the others. A path is planned over the portals first (A*, its
 * heuristic the straight distance), then walked cell by cell inside each region it crosses, and pulled straight.
 *
 * It is the brains' (decision 0023): built where the match is hosted, never in the world's state. One per world
 * and size of body: a fox's grid is not a stag's.
 */

/** Cells along a region's side. */
export const REGION = 64;
/** The steepest ground a navigation over terrain walks, as tan θ: 30°, where the character stands still (F0b). */
export const STEEPEST = 0.5774;

/** What a terrain's navigation is for: the body (its capsule, its step), its steepest slope, the zones it keeps out of. */
export interface TerrainNavOptions {
  body?: NavBody;
  steepest?: number;
  /** The zones' kinds it does not walk in (`water`): none, unless said. */
  avoid?: readonly string[];
}

/** A region, built: its cells' heights and whether each is walkable, its portals' sides, and how far apart they are. */
interface Region {
  readonly ri: number;
  readonly rj: number;
  readonly y: Float32Array;
  readonly walk: Uint8Array;
  /** Its portals' sides in it: the global cell each one is at. */
  sides: number[];
  /** From each side (by its index in `sides`) to each other one, inside the region: the distance (m), or none. */
  between: Map<number, Map<number, number>>;
  /** The portals across its border, each with the side in it and the side in its neighbor (global cells). */
  portals: { here: number; there: number }[];
}

export interface TerrainNav {
  readonly body: NavBody;
  /** How many regions it has built, and the milliseconds that took (for the budgets). */
  readonly built: number;
  /** The ground's height at (x, z), and whether a body can stand there (its cell walkable), building its region if it must. */
  heightAt(x: number, z: number): number;
  walkable(x: number, z: number): boolean;
  /** The way from one place to another over the ground: where the feet go, the corners only; null if it does not reach. */
  path(from: Vec3, to: Vec3): Vec3[] | null;
}

/** The world's terrain: its body's entity, its heights, its cells and size, and where its middle is. */
function groundOf(world: World): { e: Entity; heights: ArrayLike<number>; cells: number; size: number; at: Vec3 } | null {
  for (const e of world.with('body')) {
    const s = e.body.shape;
    if (s.kind !== 'heightfield' || e.body.type !== 'fixed' || !e.transform) continue;
    const heights = typeof s.heights === 'string' ? world.resourceOf(s.heights).numbers : s.heights;
    return { e, heights, cells: s.cols, size: s.size[0], at: e.transform.position };
  }
  return null;
}

/** How far a shape reaches across, from its body's center (m): what makes a cell near it ask the physics. */
function across(shape: Shape): number {
  switch (shape.kind) {
    case 'ball':
      return shape.radius;
    case 'capsule':
      return shape.radius + shape.halfHeight;
    case 'box':
      return Math.sqrt(shape.halfExtents[0] ** 2 + shape.halfExtents[2] ** 2);
    default:
      return 0;
  }
}

/** A small binary heap of numbers by their key. */
class Heap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.ids.length;
  }
  push(id: number, key: number) {
    const ids = this.ids;
    const keys = this.keys;
    ids.push(id);
    keys.push(key);
    let k = ids.length - 1;
    while (k > 0) {
      const up = (k - 1) >> 1;
      if (keys[up]! <= key) break;
      ids[k] = ids[up]!;
      keys[k] = keys[up]!;
      k = up;
    }
    ids[k] = id;
    keys[k] = key;
  }
  pop(): number {
    const ids = this.ids;
    const keys = this.keys;
    const top = ids[0]!;
    const id = ids.pop()!;
    const key = keys.pop()!;
    if (ids.length) {
      let k = 0;
      for (;;) {
        const a = 2 * k + 1;
        if (a >= ids.length) break;
        const b = a + 1 < ids.length && keys[a + 1]! < keys[a]! ? a + 1 : a;
        if (keys[b]! >= key) break;
        ids[k] = ids[b]!;
        keys[k] = keys[b]!;
        k = b;
      }
      ids[k] = id;
      keys[k] = key;
    }
    return top;
  }
}

const AROUND = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** A navigation over the world's terrain, for a body; null if the world has no terrain. */
export function buildTerrainNav(world: World, o: TerrainNavOptions = {}): TerrainNav | null {
  const ground = groundOf(world);
  if (!ground) return null;
  const body = o.body ?? NAV_BODY;
  const steepest = o.steepest ?? STEEPEST;
  const side = Math.floor(ground.size / CELL);
  const regions = Math.ceil(side / REGION);
  const x0 = ground.at[0] - ground.size / 2;
  const z0 = ground.at[2] - ground.size / 2;
  const h = (x: number, z: number) =>
    ground.at[1] + sampleHeights(ground.heights, ground.cells, ground.size, x - ground.at[0], z - ground.at[2]);
  // What else never moves, by bins of 16 m: the cells near it ask the physics.
  const bins = new Map<string, { x: number; z: number; r: number }[]>();
  const bin = (x: number, z: number, r: number) => {
    for (let bi = Math.floor((x - r) / 16); bi <= Math.floor((x + r) / 16); bi++)
      for (let bj = Math.floor((z - r) / 16); bj <= Math.floor((z + r) / 16); bj++) {
        const k = `${bi} ${bj}`;
        const list = bins.get(k);
        if (list) list.push({ x, z, r });
        else bins.set(k, [{ x, z, r }]);
      }
  };
  for (const e of world.with('body')) {
    if (e === ground.e || e.body.type !== 'fixed' || !e.transform) continue;
    const s = e.body.shape;
    // A compound, a part at a time (the forest's trees are one compound over the whole valley, its parts by a resource).
    if (s.kind === 'compound') {
      const parts = resolvedShape(s, (name) => world.resourceOf(name).numbers) as Extract<Shape, { kind: 'compound' }>;
      for (const p of parts.parts as readonly CompoundPart[]) {
        const at = quat.rotate(e.transform.rotation, p.offset);
        bin(
          e.transform.position[0] + at[0],
          e.transform.position[2] + at[2],
          Math.sqrt(p.halfExtents[0] * p.halfExtents[0] + p.halfExtents[2] * p.halfExtents[2]) + body.radius + 0.1,
        );
      }
      continue;
    }
    bin(e.transform.position[0], e.transform.position[2], across(s) + body.radius + 0.1);
  }
  const near = (x: number, z: number) =>
    (bins.get(`${Math.floor(x / 16)} ${Math.floor(z / 16)}`) ?? []).some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < b.r * b.r);
  const avoid = new Set(o.avoid ?? []);
  const zones = [...world.with('sensor')].filter((z) => avoid.has(z.sensor.kind) && z.transform);
  const inZones = (x: number, y: number, z: number) =>
    zones.some((zone) => {
      const local = quat.rotate(quat.conjugate(zone.transform!.rotation), [
        x - zone.transform!.position[0],
        y - zone.transform!.position[1],
        z - zone.transform!.position[2],
      ]);
      const half = zone.sensor.half;
      return Math.abs(local[0]) <= half[0] && Math.abs(local[1]) <= half[1] + 0.5 && Math.abs(local[2]) <= half[2];
    });
  const capsule: Shape = { kind: 'capsule', halfHeight: body.halfHeight, radius: body.radius };
  const fits = (x: number, y: number, z: number) =>
    world.castShape(capsule, [x, y + body.stepUp + 0.02 + body.radius + body.halfHeight, z], quat.identity(), [0, -1, 0], 1e-3, {
      characters: false,
      dynamic: false,
      moving: false,
      skip: ground.e.id,
    }) === null;

  const built = new Map<number, Region>();
  let count = 0;
  const cellX = (j: number) => x0 + (j + 0.5) * CELL;
  const cellZ = (i: number) => z0 + (i + 0.5) * CELL;
  const regionOfCell = (i: number, j: number) => Math.floor(i / REGION) * regions + Math.floor(j / REGION);

  /** Builds a region's cells (not its portals). */
  const cellsOf = (ri: number, rj: number): Region => {
    const key = ri * regions + rj;
    const known = built.get(key);
    if (known) return known;
    const y = new Float32Array(REGION * REGION);
    const walk = new Uint8Array(REGION * REGION);
    for (let a = 0; a < REGION; a++)
      for (let b = 0; b < REGION; b++) {
        const i = ri * REGION + a;
        const j = rj * REGION + b;
        if (i >= side || j >= side) continue;
        const x = cellX(j);
        const z = cellZ(i);
        const here = h(x, z);
        y[a * REGION + b] = here;
        const dx = (h(x + 0.25, z) - h(x - 0.25, z)) / 0.5;
        const dz = (h(x, z + 0.25) - h(x, z - 0.25)) / 0.5;
        let ok = dx * dx + dz * dz <= steepest * steepest && !inZones(x, here, z);
        if (ok && near(x, z)) ok = fits(x, here, z);
        walk[a * REGION + b] = ok ? 1 : 0;
      }
    const region: Region = { ri, rj, y, walk, sides: [], between: new Map(), portals: [] };
    built.set(key, region);
    count++;
    return region;
  };

  /** A global cell's region, built, and its place in it. */
  const at = (cell: number) => {
    const i = Math.floor(cell / side);
    const j = cell % side;
    const r = cellsOf(Math.floor(i / REGION), Math.floor(j / REGION));
    return { r, k: (i - r.ri * REGION) * REGION + (j - r.rj * REGION), i, j };
  };
  const walkable = (cell: number) => {
    const { r, k } = at(cell);
    return r.walk[k] === 1;
  };
  const heightOf = (cell: number) => {
    const { r, k } = at(cell);
    return r.y[k]!;
  };
  /** Whether one walks from a cell to its neighbor: both walkable, and the ground between no steeper than the steepest. */
  const step = (a: number, b: number, d: number) =>
    walkable(a) && walkable(b) && Math.abs(heightOf(a) - heightOf(b)) <= steepest * d + 0.05;

  const portalsDone = new Set<number>();
  /** A region with its portals and the distances between them (its neighbors' cells built for the borders). */
  const regionOf = (ri: number, rj: number): Region => {
    const r = cellsOf(ri, rj);
    const key = ri * regions + rj;
    if (portalsDone.has(key)) return r;
    portalsDone.add(key);
    const portals: { here: number; there: number }[] = [];
    // Along each of its four borders, each run of cells that step across is one portal, at the run's middle.
    for (const [di, dj] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const) {
      const nri = ri + di;
      const nrj = rj + dj;
      if (nri < 0 || nrj < 0 || nri >= regions || nrj >= regions) continue;
      const run: [number, number][] = [];
      const flush = () => {
        if (run.length) {
          const [here, there] = run[Math.floor(run.length / 2)]!;
          portals.push({ here, there });
        }
        run.length = 0;
      };
      for (let t = 0; t < REGION; t++) {
        const i = di === 0 ? ri * REGION + t : di > 0 ? ri * REGION + REGION - 1 : ri * REGION;
        const j = dj === 0 ? rj * REGION + t : dj > 0 ? rj * REGION + REGION - 1 : rj * REGION;
        const ni = i + di;
        const nj = j + dj;
        if (i >= side || j >= side || ni >= side || nj >= side) {
          flush();
          continue;
        }
        const here = i * side + j;
        const there = ni * side + nj;
        if (step(here, there, CELL)) run.push([here, there]);
        else flush();
      }
      flush();
    }
    r.portals = portals;
    r.sides = portals.map((p) => p.here);
    // How far each side is from the others, inside the region (Dijkstra over its cells).
    r.sides.forEach((s, n) => {
      const d = within(r, s, null);
      const to = new Map<number, number>();
      r.sides.forEach((o, m) => {
        const v = d.get(o);
        if (m !== n && v !== undefined) to.set(m, v);
      });
      r.between.set(n, to);
    });
    return r;
  };

  /** Distances from a cell to every cell of its region it reaches inside it (and, with `goal`, stopping there), and how each was reached. */
  const parents = new Map<number, number>();
  function within(r: Region, from: number, goal: number | null): Map<number, number> {
    const dist = new Map<number, number>([[from, 0]]);
    parents.clear();
    const heap = new Heap();
    heap.push(from, 0);
    const gi = goal === null ? 0 : Math.floor(goal / side);
    const gj = goal === null ? 0 : goal % side;
    while (heap.size) {
      const c = heap.pop();
      if (c === goal) break;
      const dc = dist.get(c)!;
      const i = Math.floor(c / side);
      const j = c % side;
      for (const [di, dj] of AROUND) {
        const ni = i + di;
        const nj = j + dj;
        if (
          ni < r.ri * REGION ||
          nj < r.rj * REGION ||
          ni >= (r.ri + 1) * REGION ||
          nj >= (r.rj + 1) * REGION ||
          ni >= side ||
          nj >= side
        )
          continue;
        const n = ni * side + nj;
        const d = di && dj ? CELL * Math.SQRT2 : CELL;
        if (!step(c, n, d)) continue;
        const nd = dc + d;
        if (nd < (dist.get(n) ?? Infinity)) {
          dist.set(n, nd);
          parents.set(n, c);
          heap.push(n, goal === null ? nd : nd + CELL * Math.sqrt((ni - gi) ** 2 + (nj - gj) ** 2));
        }
      }
    }
    return dist;
  }

  /** The cells from one to another inside one region (A*), or null. */
  const walkWithin = (from: number, to: number): number[] | null => {
    const { r } = at(from);
    within(r, from, to);
    if (from !== to && !parents.has(to)) return null;
    const out = [to];
    for (let c = to; c !== from;) {
      c = parents.get(c)!;
      out.push(c);
    }
    return out.reverse();
  };

  const cellOf = (p: Vec3): number | null => {
    const j = Math.floor((p[0] - x0) / CELL);
    const i = Math.floor((p[2] - z0) / CELL);
    if (i < 0 || j < 0 || i >= side || j >= side) return null;
    return i * side + j;
  };
  const point = (cell: number): Vec3 => [cellX(cell % side), heightOf(cell), cellZ(Math.floor(cell / side))];

  /** Whether the straight line between two cells crosses only cells one steps between (to pull a path straight). */
  const straight = (a: number, b: number) => {
    const ai = Math.floor(a / side);
    const aj = a % side;
    const bi = Math.floor(b / side);
    const bj = b % side;
    const n = Math.max(Math.abs(bi - ai), Math.abs(bj - aj));
    let last = a;
    for (let t = 1; t <= n; t++) {
      const c = Math.round(ai + ((bi - ai) * t) / n) * side + Math.round(aj + ((bj - aj) * t) / n);
      if (c !== last && !step(last, c, CELL * Math.SQRT2)) return false;
      last = c;
    }
    return true;
  };

  return {
    body,
    get built() {
      return count;
    },
    heightAt: h,
    walkable(x, z) {
      const c = cellOf([x, 0, z]);
      return c !== null && walkable(c);
    },
    path(fromAt, toAt) {
      const from = cellOf(fromAt);
      const to = cellOf(toAt);
      if (from === null || to === null || !walkable(from) || !walkable(to)) return null;
      const startRegion = at(from).r;
      const goalRegion = at(to).r;
      // Over the portals: nodes are portal sides (a region's key and the side's index), the start and the goal.
      type Node = { cell: number; region: Region; side: number | null };
      const nodes: Node[] = [];
      // (By the cell and the side: a corner's cell is the side of two portals.)
      const ids = new Map<string, number>();
      const node = (cell: number, region: Region, sideIndex: number | null, name = `${cell}:${sideIndex}`) => {
        const known = ids.get(name);
        if (known !== undefined) return known;
        nodes.push({ cell, region, side: sideIndex });
        ids.set(name, nodes.length - 1);
        return nodes.length - 1;
      };
      const start = node(from, regionOf(startRegion.ri, startRegion.rj), null);
      const goal = to;
      const goalOf = regionOf(goalRegion.ri, goalRegion.rj);
      const g = new Map<number, number>([[start, 0]]);
      const came = new Map<number, number>();
      const heap = new Heap();
      const [gx, , gz] = point(goal);
      const guess = (cell: number) => {
        const [x, , z] = point(cell);
        return Math.sqrt((x - gx) ** 2 + (z - gz) ** 2);
      };
      heap.push(start, guess(from));
      const goalId = node(goal, goalOf, null, 'goal');
      const closed = new Set<number>();
      while (heap.size) {
        const id = heap.pop();
        if (id === goalId) break;
        if (closed.has(id)) continue;
        closed.add(id);
        const n = nodes[id]!;
        const r = regionOf(n.region.ri, n.region.rj);
        const relax = (to2: number, cost: number) => {
          const ng = g.get(id)! + cost;
          if (ng < (g.get(to2) ?? Infinity)) {
            g.set(to2, ng);
            came.set(to2, id);
            heap.push(to2, ng + guess(nodes[to2]!.cell));
          }
        };
        // Inside its region: to its sides (from a side, the distances kept; from the start, a walk), and to the goal.
        if (n.side !== null) for (const [m, d] of r.between.get(n.side) ?? []) relax(node(r.sides[m]!, r, m), d);
        else {
          const d = within(r, n.cell, null);
          r.sides.forEach((s, m) => {
            const v = d.get(s);
            if (v !== undefined) relax(node(s, r, m), v);
          });
        }
        if (r === goalOf) {
          const d = within(r, n.cell, goal).get(goal);
          if (d !== undefined) relax(goalId, d);
        }
        // Across a portal: from this side to the neighbor's.
        if (n.side !== null) {
          const p = r.portals[n.side]!;
          const there = at(p.there).r;
          const nr = regionOf(there.ri, there.rj);
          const back = nr.portals.findIndex((q) => q.here === p.there && q.there === p.here);
          if (back >= 0) relax(node(p.there, nr, back), CELL);
        }
      }
      if (!came.has(goalId) && goalId !== start) return null;
      // The chain of nodes, then the cells inside each region between them, then pulled straight.
      const chain = [goalId];
      for (let id = goalId; id !== start;) {
        id = came.get(id)!;
        chain.push(id);
      }
      chain.reverse();
      const cells: number[] = [from];
      for (let k = 1; k < chain.length; k++) {
        const a = nodes[chain[k - 1]!]!.cell;
        const b = nodes[chain[k]!]!.cell;
        if (regionOfCell(Math.floor(a / side), a % side) !== regionOfCell(Math.floor(b / side), b % side)) {
          cells.push(b);
          continue;
        }
        const part = walkWithin(a, b);
        if (!part) return null;
        cells.push(...part.slice(1));
      }
      const corners = [cells[0]!];
      let k = 0;
      while (k < cells.length - 1) {
        let far = k + 1;
        for (let t = cells.length - 1; t > far; t--)
          if (straight(cells[k]!, cells[t]!)) {
            far = t;
            break;
          }
        corners.push(cells[far]!);
        k = far;
      }
      return corners.map(point);
    },
  };
}

/** Each world's navigations over terrain, by body (a fox's is not a stag's): built once, where the brains run. */
const navs = new WeakMap<World, Map<string, TerrainNav | null>>();

/** The world's navigation over its terrain for a body (the games' character, if not said); null if it has no terrain. */
export function terrainNavOf(world: World, o: TerrainNavOptions = {}): TerrainNav | null {
  const key = JSON.stringify([o.body ?? NAV_BODY, o.steepest ?? STEEPEST, o.avoid ?? []]);
  let byBody = navs.get(world);
  if (!byBody) navs.set(world, (byBody = new Map()));
  if (!byBody.has(key)) byBody.set(key, buildTerrainNav(world, o));
  return byBody.get(key)!;
}
