import { quat, vec3, type Quat, type Vec3 } from '@manifold/common';
import {
  CHARACTER_GAP,
  DEFAULT_MOVEMENT,
  mechanismAt,
  STANDS_ON,
  STEP_UP,
  type Capabilities,
  type EntityId,
  type Shape,
  type World,
} from '@manifold/core';
import { wayTo } from './signals';

/**
 * NAVIGATION (stage 4d, decision 0024): where a body can go in a level, as a grid of cells where a
 * standing body fits, sampled from the world as it is: the flat enough tops of what never moves (boxes,
 * turned or not, and the parts of a map's floor), and on each, a cell every half meter where the body's
 * capsule overlaps nothing. Its edges join neighboring cells: walking (within a step), dropping, jumping
 * up (within a jump), climbing (for a body that climbs), and across a gap. What a program moves is not a
 * cell like the rest: a door gives an edge that needs it open; a lift, cells at its foot and at its top
 * that need it there, and a ride between them. Built once for a level, where the brains run (decision
 * 0023): it is not part of the world's state, and nothing in the simulation reads it.
 */

/** How far apart the cells are (m): a little narrower than the character (0.6). */
export const CELL = 0.5;
/** Their centers, a quarter of a cell off the round numbers, where a level's edges usually are. */
const OFFSET = CELL / 2;
/** A level wider than this many cells is not sampled (a room of 150 × 150 m). */
const MOST_CELLS = 90_000;

/** The body a navigation is made for: its standing capsule, and how it moves. */
export interface NavBody {
  radius: number;
  halfHeight: number;
  /** What it steps up without jumping (the controller's), how high it jumps onto something, how far across a gap. */
  stepUp: number;
  jumpUp: number;
  jumpAcross: number;
  /** How fast it walks and climbs (m/s), and the gravity it falls by (m/s²). */
  speed: number;
  climbSpeed: number;
  gravity: number;
}

/**
 * The games' character (stage 4a: a capsule of 0.5 + 0.3), with the engine's numbers: it jumps 6.5 m/s
 * up (2.15 m on Earth; onto what is 1.8 m up, with room for its feet), and across 2.5 m.
 */
export const NAV_BODY: NavBody = Object.freeze({
  radius: 0.3,
  halfHeight: 0.5,
  stepUp: STEP_UP,
  jumpUp: 1.8,
  jumpAcross: 2.5,
  speed: DEFAULT_MOVEMENT.walk.speed,
  climbSpeed: DEFAULT_MOVEMENT.climb.speed,
  gravity: 9.81,
});

/** What a mechanism must say for a cell or an edge to be there: a signal's value. */
export interface Condition {
  signal: string;
  value: number;
}

/** A cell: its column, where a body's feet are on it, what it stands on, and what it needs (a lift there). */
export interface Cell {
  id: number;
  i: number;
  j: number;
  at: Vec3;
  on: EntityId;
  when: Condition | null;
}

export type EdgeKind = 'walk' | 'drop' | 'jump' | 'climb' | 'across' | 'ride';

/** An edge: from a cell to another, how, how long it takes (s), the capability it needs, and what a mechanism must say. */
export interface Edge {
  from: number;
  to: number;
  kind: EdgeKind;
  cost: number;
  needs: keyof Capabilities | null;
  when: Condition | null;
  /** A ride: standing at its start makes its signal so (the keep's lift goes up when someone is on it). */
  byStanding: boolean;
  /** A door it goes through (by name, or its entity's number), if any. */
  door: string | null;
}

export interface Nav {
  body: NavBody;
  cells: Cell[];
  /** Each cell's edges out. */
  out: Edge[][];
  /** Cells by column (`i j`), lowest first. */
  columns: Map<string, number[]>;
  /** Why there is none, when there is none. */
  reason: string | null;
}

const key = (i: number, j: number) => `${i} ${j}`;
const DOWN: Vec3 = [0, -1, 0];

/** A flat enough top: a box's face, as a plane with its two half sizes, and what it belongs to. */
interface Top {
  center: Vec3;
  normal: Vec3;
  u: Vec3;
  v: Vec3;
  hu: number;
  hv: number;
  low: [number, number];
  high: [number, number];
  on: EntityId;
  when: Condition | null;
}

/** The face of a box (its center, turn and half sizes) that looks most up, if it is flat enough to stand on. */
function topOf(center: Vec3, rotation: Quat, half: Vec3, on: EntityId, when: Condition | null): Top | null {
  const axes = [quat.rotate(rotation, [1, 0, 0]), quat.rotate(rotation, [0, 1, 0]), quat.rotate(rotation, [0, 0, 1])];
  let best = 0;
  for (let k = 1; k < 3; k++) if (Math.abs(axes[k]![1]) > Math.abs(axes[best]![1])) best = k;
  const sign = axes[best]![1] >= 0 ? 1 : -1;
  const normal = vec3.scale(axes[best]!, sign);
  if (normal[1] < STANDS_ON) return null;
  const face = vec3.add(center, vec3.scale(normal, half[best]!));
  const a = (best + 1) % 3;
  const b = (best + 2) % 3;
  const u = axes[a]!;
  const v = axes[b]!;
  const hu = half[a]!;
  const hv = half[b]!;
  const xs: number[] = [];
  const zs: number[] = [];
  for (const su of [-1, 1])
    for (const sv of [-1, 1]) {
      const corner = vec3.add(face, vec3.add(vec3.scale(u, su * hu), vec3.scale(v, sv * hv)));
      xs.push(corner[0]);
      zs.push(corner[2]);
    }
  return {
    center: face,
    normal,
    u,
    v,
    hu,
    hv,
    low: [Math.min(...xs), Math.min(...zs)],
    high: [Math.max(...xs), Math.max(...zs)],
    on,
    when,
  };
}

/** Where a vertical line at (x, z) meets a top, if it does within it. */
function heightOn(t: Top, x: number, z: number): number | null {
  if (x < t.low[0] || x > t.high[0] || z < t.low[1] || z > t.high[1]) return null;
  const y = t.center[1] - (t.normal[0] * (x - t.center[0]) + t.normal[2] * (z - t.center[2])) / t.normal[1];
  const d = vec3.sub([x, y, z], t.center);
  const eps = 1e-9;
  return Math.abs(vec3.dot(d, t.u)) <= t.hu + eps && Math.abs(vec3.dot(d, t.v)) <= t.hv + eps ? y : null;
}

/**
 * (The forge's S4) A TRIANGLE TO STAND ON: one of a mesh's (an architect's structure) that faces up enough, its corners
 * in the world, the box it covers on the ground; the height over a point is its plane's there, if the point is in it.
 */
interface Facet {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  normal: Vec3;
  low: [number, number];
  high: [number, number];
  on: EntityId;
}

/** A mesh's triangles that face up enough to stand on, its body at `at` (a fixed body never turns: its triangles as they are, moved). */
function facetsOf(numbers: ArrayLike<number>, at: Vec3, on: EntityId): Facet[] {
  const corners = numbers[0]!;
  const count = numbers[1]!;
  const corner = (i: number): Vec3 => [numbers[2 + 3 * i]! + at[0], numbers[3 + 3 * i]! + at[1], numbers[4 + 3 * i]! + at[2]];
  const base = 2 + 3 * corners;
  const out: Facet[] = [];
  for (let t = 0; t < count; t++) {
    const a = corner(numbers[base + 3 * t]!);
    const b = corner(numbers[base + 3 * t + 1]!);
    const c = corner(numbers[base + 3 * t + 2]!);
    const n = vec3.cross(vec3.sub(b, a), vec3.sub(c, a));
    const length = vec3.length(n);
    if (length < 1e-9) continue;
    const normal = vec3.scale(n, 1 / length);
    if (normal[1] < STANDS_ON) continue;
    out.push({
      a,
      b,
      c,
      normal,
      low: [Math.min(a[0], b[0], c[0]), Math.min(a[2], b[2], c[2])],
      high: [Math.max(a[0], b[0], c[0]), Math.max(a[2], b[2], c[2])],
      on,
    });
  }
  return out;
}

/** The height of a facet over (x, z), if (x, z) is in it seen from above (its edges count). */
function heightOnFacet(f: Facet, x: number, z: number): number | null {
  if (x < f.low[0] - 1e-9 || x > f.high[0] + 1e-9 || z < f.low[1] - 1e-9 || z > f.high[1] + 1e-9) return null;
  const side = (p: Vec3, q: Vec3) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]);
  const d1 = side(f.a, f.b);
  const d2 = side(f.b, f.c);
  const d3 = side(f.c, f.a);
  const eps = 1e-9;
  if ((d1 < -eps || d2 < -eps || d3 < -eps) && (d1 > eps || d2 > eps || d3 > eps)) return null;
  return f.a[1] - (f.normal[0] * (x - f.a[0]) + f.normal[2] * (z - f.a[2])) / f.normal[1];
}

/** The boxes a shape is made of, in its body's frame: itself, or a compound's parts (turned within it: a kit's ramp, stage 4.5e). */
function boxesOf(shape: Shape): { offset: Vec3; half: Vec3; rotation: Quat }[] {
  if (shape.kind === 'box') return [{ offset: [0, 0, 0], half: shape.halfExtents, rotation: quat.identity() }];
  // (A compound naming its parts by a resource, the forest's trees, is the navigation over terrain's: not a level of boxes.)
  if (shape.kind === 'compound' && typeof shape.parts !== 'string')
    return shape.parts.map((p) => ({ offset: p.offset, half: p.halfExtents, rotation: p.rotation ?? quat.identity() }));
  return [];
}

/** Whether the body, its feet at `at`, overlaps nothing that never moves above what it steps up (a curb does not count). */
function fits(world: World, body: NavBody, at: Vec3, lift = body.stepUp): boolean {
  const capsule: Shape = { kind: 'capsule', halfHeight: body.halfHeight, radius: body.radius };
  const center: Vec3 = [at[0], at[1] + lift + CHARACTER_GAP + body.radius + body.halfHeight, at[2]];
  return world.castShape(capsule, center, quat.identity(), DOWN, 1e-3, QUERY) === null;
}

/** Whether the body goes from `a` to `b` (feet) with nothing in the way above what it steps up, at the higher one's height. */
function clear(world: World, body: NavBody, a: Vec3, b: Vec3): boolean {
  const y = Math.max(a[1], b[1]) + body.stepUp + CHARACTER_GAP + body.radius + body.halfHeight;
  const from: Vec3 = [a[0], y, a[2]];
  const way: Vec3 = [b[0] - a[0], 0, b[2] - a[2]];
  const length = Math.sqrt(way[0] * way[0] + way[2] * way[2]);
  if (length < 1e-9) return true;
  const capsule: Shape = { kind: 'capsule', halfHeight: body.halfHeight, radius: body.radius };
  return world.castShape(capsule, from, quat.identity(), vec3.scale(way, 1 / length), length, QUERY) === null;
}

/**
 * WHETHER A BODY RISES STRAIGHT UP a column, from standing at `low` to standing as high as `high` (and so
 * whether it falls down it from there): nothing in between (stage 4.5f). A drop, a jump or a climb is
 * across to the next column and up or down the lower one's: `clear` asks the first, this the second. The
 * citadel found it missing: from its hall's roof, a drop to the hall's floor right under it, through the
 * roof. (A little thinner than the body: a cell beside a wall fits it, and rising past that wall's face
 * is not touching it.)
 */
function rises(world: World, body: NavBody, low: Vec3, high: number): boolean {
  const length = high - low[1];
  if (length <= 0) return true;
  const capsule: Shape = { kind: 'capsule', halfHeight: body.halfHeight, radius: body.radius - 0.05 };
  const from: Vec3 = [low[0], low[1] + CHARACTER_GAP + body.radius + body.halfHeight, low[2]];
  return world.castShape(capsule, from, quat.identity(), [0, 1, 0], length, QUERY) === null;
}

/** What never moves: no characters, nothing the physics or a program moves. */
const QUERY = { characters: false, dynamic: false, moving: false } as const;

/** Whether a segment crosses a turned box (its center, turn, half sizes): the slabs' test, in the box's frame. */
function crosses(a: Vec3, b: Vec3, center: Vec3, rotation: Quat, half: Vec3): boolean {
  const back = quat.conjugate(rotation);
  const p = quat.rotate(back, vec3.sub(a, center));
  const d = quat.rotate(back, vec3.sub(b, a));
  let t0 = 0;
  let t1 = 1;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]!) < 1e-12) {
      if (Math.abs(p[k]!) > half[k]!) return false;
      continue;
    }
    let near = (-half[k]! - p[k]!) / d[k]!;
    let far = (half[k]! - p[k]!) / d[k]!;
    if (near > far) [near, far] = [far, near];
    t0 = Math.max(t0, near);
    t1 = Math.min(t1, far);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * THE NAVIGATION OF A LEVEL, sampled from `world` as it is now for `body` (the games' character, if
 * none is said). With gravity along −Y: in a world whose "down" is another, none (its `reason` says why).
 */
export function buildNav(world: World, body: NavBody = NAV_BODY): Nav {
  const building = navBuilding(world, body);
  for (;;) {
    const at = building.next();
    if (at.done) return at.value;
  }
}

/**
 * THE SAME, A QUERY AT A TIME (stage 4.5a): it stops after each of its queries to the physics (they are
 * three quarters of its time), so whoever builds it can spread it over steps (`navOf`). Built in one go,
 * a room with guards stopped for 0.1 to 1.2 s as it started (the first time, the code not yet compiled).
 * A way between two cells is asked about once: from one to the other or back, the body sweeps the same
 * space (half the queries).
 */
export function* navBuilding(world: World, given: NavBody = NAV_BODY): Generator<void, Nav, void> {
  const g = world.gravity.vector;
  // Its falls and jumps by the world's gravity, not the Earth's (stage 4.5's close, found by the audit
  // of what assumes "up" is +Y): the same push off the ground goes as much higher and farther as the
  // gravity is weaker (on the Dojo's moon, six times).
  const weaker = g[1] < 0 ? given.gravity / -g[1] : 1;
  const body: NavBody =
    weaker === 1 ? given : { ...given, gravity: -g[1], jumpUp: given.jumpUp * weaker, jumpAcross: given.jumpAcross * weaker };
  const nav: Nav = { body, cells: [], out: [], columns: new Map(), reason: null };
  if (Math.abs(g[0]) > 1e-9 || Math.abs(g[2]) > 1e-9 || !(g[1] < 0)) {
    nav.reason = `its gravity is not along −Y (${g.join(' ')}): the grid is sampled along one "down"`;
    return nav;
  }
  // The tops: of what never moves, and of a lift where it waits and where it goes.
  const tops: Top[] = [];
  const facets: Facet[] = [];
  const doors: { name: string; center: Vec3; rotation: Quat; half: Vec3; when: Condition }[] = [];
  const lifts: { name: string; down: Top[]; up: Top[]; signal: string; seconds: number }[] = [];
  /** The space each lift sweeps (from where it waits to where it goes, along the axes): no body stands under it, only on it. */
  const swept: { low: Vec3; high: Vec3 }[] = [];
  for (const e of world.entities.values()) {
    const b = e.body;
    const t = e.transform;
    if (!b || !t || e.character || b.type === 'dynamic') continue;
    const name = e.name ?? String(e.id);
    const m = e.mechanism;
    if (m?.door && b.shape.kind === 'box') {
      // Closed, it is in the way through it (it must be open); open, its leaf is in the way where it
      // swung to (it must be closed to go there).
      const open = mechanismAt(m, 1);
      doors.push(
        {
          name,
          center: m.closed.position,
          rotation: m.closed.rotation,
          half: b.shape.halfExtents,
          when: { signal: m.signal, value: 1 },
        },
        { name, center: open.position, rotation: open.rotation, half: b.shape.halfExtents, when: { signal: m.signal, value: 0 } },
      );
      continue;
    }
    if (m?.lift) {
      const at = (by: Vec3, value: number) =>
        boxesOf(b.shape).flatMap((part) => {
          const center = vec3.add(vec3.add(m.closed.position, by), quat.rotate(m.closed.rotation, part.offset));
          const top = topOf(center, m.closed.rotation, part.half, e.id, { signal: m.signal, value });
          return top ? [top] : [];
        });
      const down = at([0, 0, 0], 0);
      const up = at(m.lift.by, 1);
      const corners = boxesOf(b.shape).flatMap((part) =>
        [m.closed.position, vec3.add(m.closed.position, m.lift!.by)].flatMap((p) =>
          [-1, 1].flatMap((sx) =>
            [-1, 1].flatMap((sy) =>
              [-1, 1].map((sz) =>
                vec3.add(
                  vec3.add(p, quat.rotate(m.closed.rotation, part.offset)),
                  quat.rotate(m.closed.rotation, [sx * part.half[0], sy * part.half[1], sz * part.half[2]]),
                ),
              ),
            ),
          ),
        ),
      );
      swept.push({
        low: [0, 1, 2].map((k) => Math.min(...corners.map((c) => c[k]!))) as Vec3,
        high: [0, 1, 2].map((k) => Math.max(...corners.map((c) => c[k]!))) as Vec3,
      });
      tops.push(...down, ...up);
      lifts.push({ name, down, up, signal: m.signal, seconds: m.seconds });
      continue;
    }
    // A program moves it (a platform that goes or turns): not sampled.
    if (b.type !== 'fixed' || e.mover || e.spin || m) continue;
    // (The forge's S4) A mesh, an architect's structure: its triangles that face up.
    if (b.shape.kind === 'mesh') {
      const numbers = typeof b.shape.triangles === 'string' ? world.resourceOf(b.shape.triangles).numbers : b.shape.triangles;
      facets.push(...facetsOf(numbers, t.position, e.id));
      continue;
    }
    for (const part of boxesOf(b.shape)) {
      const turn = quat.multiply(t.rotation, part.rotation);
      const top = topOf(vec3.add(t.position, quat.rotate(t.rotation, part.offset)), turn, part.half, e.id, null);
      if (top) tops.push(top);
    }
  }
  if (tops.length === 0 && facets.length === 0) {
    nav.reason = 'nothing to stand on';
    return nav;
  }
  const spans = [...tops, ...facets];
  const lowX = Math.min(...spans.map((t) => t.low[0]));
  const lowZ = Math.min(...spans.map((t) => t.low[1]));
  const highX = Math.max(...spans.map((t) => t.high[0]));
  const highZ = Math.max(...spans.map((t) => t.high[1]));
  const i0 = Math.floor((lowX - OFFSET) / CELL);
  const j0 = Math.floor((lowZ - OFFSET) / CELL);
  const i1 = Math.ceil((highX - OFFSET) / CELL);
  const j1 = Math.ceil((highZ - OFFSET) / CELL);
  if ((i1 - i0 + 1) * (j1 - j0 + 1) > MOST_CELLS) {
    nav.reason = `too wide to sample: ${((i1 - i0) * CELL).toFixed(0)} × ${((j1 - j0) * CELL).toFixed(0)} m`;
    return nav;
  }
  // (The forge's S4) The facets by the columns they cover: a mesh has thousands, and each column looks only at its own.
  const facetsAt = new Map<string, Facet[]>();
  for (const f of facets)
    for (let i = Math.floor((f.low[0] - OFFSET) / CELL); i <= Math.ceil((f.high[0] - OFFSET) / CELL); i++)
      for (let j = Math.floor((f.low[1] - OFFSET) / CELL); j <= Math.ceil((f.high[1] - OFFSET) / CELL); j++) {
        const k = key(i, j);
        const list = facetsAt.get(k);
        if (list) list.push(f);
        else facetsAt.set(k, [f]);
      }
  // The cells: down each column, every top it meets where the body fits (a lift's, as it would be there).
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++) {
      const x = OFFSET + i * CELL;
      const z = OFFSET + j * CELL;
      const found: { y: number; top: Top | Facet }[] = [];
      for (const top of tops) {
        const y = heightOn(top, x, z);
        if (y !== null) found.push({ y, top });
      }
      // (A facet's height counted once, though two triangles share the edge it is on.)
      for (const f of facetsAt.get(key(i, j)) ?? []) {
        const y = heightOnFacet(f, x, z);
        if (y !== null && !found.some((g) => Math.abs(g.y - y) < 1e-6)) found.push({ y, top: f });
      }
      found.sort((a, b) => a.y - b.y);
      const ids: number[] = [];
      for (const { y, top } of found) {
        const at: Vec3 = [x, y, z];
        // Not under a lift (where it comes down): a body stands on it, or beside it.
        const when = 'when' in top ? top.when : null;
        if (!when && swept.some((w) => x > w.low[0] && x < w.high[0] && z > w.low[2] && z < w.high[2] && y < w.high[1] - 0.01))
          continue;
        // (A surface under another's thickness is not a floor: what the body would stand in is in the way.)
        const room = fits(world, body, at);
        yield;
        if (!room) continue;
        // Where a door's leaf is when closed, the body is there only while it is open; where it is when
        // open, only while it is closed.
        const feet: Vec3 = [x, y + body.stepUp, z];
        const head: Vec3 = [x, y + 2 * (body.halfHeight + body.radius), z];
        const leaf = doors.find((d) =>
          crosses(feet, head, d.center, d.rotation, [d.half[0] + body.radius, d.half[1], d.half[2] + body.radius]),
        );
        const id = nav.cells.length;
        nav.cells.push({
          id,
          i,
          j,
          at,
          on: top.on,
          when: when ?? (leaf ? { ...leaf.when } : null),
        });
        nav.out.push([]);
        ids.push(id);
      }
      if (ids.length > 0) nav.columns.set(key(i, j), ids);
    }
  // The edges, to the eight around each cell (and across a gap, along them).
  const link = (from: Cell, to: Cell, kind: EdgeKind, cost: number, needs: keyof Capabilities | null) => {
    const door = doors.find((d) => crosses(chest(from, body), chest(to, body), d.center, d.rotation, d.half));
    // Onto a lift's cell, it must be there (a ride makes it so; on it already, it is there); through a
    // door, it must be open.
    const onIt = from.when !== null && to.when !== null && from.on === to.on && from.when.value === to.when.value;
    const when = door?.when ?? (kind === 'ride' || onIt ? null : to.when);
    nav.out[from.id]!.push({ from: from.id, to: to.id, kind, cost, needs, when, byStanding: false, door: door?.name ?? null });
  };
  const fallTime = (h: number) => Math.sqrt((2 * Math.max(0, h)) / body.gravity);
  // What was asked of a way between two cells, either way round (by the pair, the lower number first).
  const asked = new Map<number, boolean>();
  // And whether the ground halfway between two cells makes them a stair (by the pair, too).
  const halfway = new Map<number, boolean>();
  // And whether the lower one's column is free up to the higher one's height (by the pair, too).
  const upright = new Map<number, boolean>();
  const n = nav.cells.length;
  const pair = (a: Cell, b: Cell) => (a.id < b.id ? a.id * n + b.id : b.id * n + a.id);
  const around = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const;
  for (const a of nav.cells) {
    for (const [di, dj] of around) {
      const flat = Math.sqrt(di * di + dj * dj) * CELL;
      const there = nav.columns.get(key(a.i + di, a.j + dj)) ?? [];
      for (const id of there) {
        const b = nav.cells[id]!;
        // A lift's cells, at its foot and at its top, are not walked between (that is the ride).
        if (a.when && b.when && a.on === b.on && a.when.value !== b.when.value) continue;
        const rise = b.at[1] - a.at[1];
        let open = asked.get(pair(a, b));
        if (open === undefined) {
          asked.set(pair(a, b), (open = clear(world, body, a.at, b.at)));
          yield;
        }
        if (!open) continue;
        // Up or down a stair (stage 4.5e: a kit's steps are 0.4 m deep, the cells 0.5 apart, so two
        // cells may be two steps apart): within two steps' height, the ground halfway between them
        // asked once, and if each half is a step, it is walked.
        let stepped = false;
        if (Math.abs(rise) > body.stepUp && Math.abs(rise) <= 2 * body.stepUp) {
          const known = halfway.get(pair(a, b));
          if (known === undefined) {
            const mid: Vec3 = [(a.at[0] + b.at[0]) / 2, Math.max(a.at[1], b.at[1]) + 0.5, (a.at[2] + b.at[2]) / 2];
            const hit = world.castRay(mid, DOWN, Math.abs(rise) + 1, QUERY);
            const y = hit ? hit.point[1] : -Infinity;
            stepped = Math.abs(y - a.at[1]) <= body.stepUp + 1e-6 && Math.abs(b.at[1] - y) <= body.stepUp + 1e-6;
            halfway.set(pair(a, b), stepped);
            yield;
          } else stepped = known;
        }
        if (Math.abs(rise) <= body.stepUp || stepped) {
          link(a, b, 'walk', flat / body.speed, null);
          continue;
        }
        // Down to it, or up to it: the lower one's column free between the two heights.
        let free = upright.get(pair(a, b));
        if (free === undefined) {
          const [low, high] = rise < 0 ? [b, a] : [a, b];
          upright.set(pair(a, b), (free = rises(world, body, low.at, high.at[1])));
          yield;
        }
        if (!free) continue;
        if (rise < 0) link(a, b, 'drop', flat / body.speed + fallTime(-rise), null);
        else if (rise <= body.jumpUp) link(a, b, 'jump', flat / body.speed + 2 * fallTime(rise), null);
        else link(a, b, 'climb', rise / body.climbSpeed + 0.3, 'climb');
      }
      // Across a gap: along this way, past columns with nothing near this height, a cell at about it.
      const near = (id: number) => Math.abs(nav.cells[id]!.at[1] - a.at[1]) <= body.stepUp;
      if (there.some(near)) continue;
      for (let k = 2; k * flat <= body.jumpAcross; k++) {
        const far = (nav.columns.get(key(a.i + k * di, a.j + k * dj)) ?? []).map((id) => nav.cells[id]!);
        const b = far.find((c) => c.at[1] - a.at[1] <= body.stepUp && c.at[1] - a.at[1] >= -body.jumpUp && !c.when);
        if (b) {
          let open = asked.get(pair(a, b));
          if (open === undefined) {
            asked.set(pair(a, b), (open = clear(world, body, a.at, b.at)));
            yield;
          }
          if (open) link(a, b, 'across', (k * flat) / body.speed + 0.4, null);
          break;
        }
        if (far.some((c) => c.at[1] > a.at[1] - body.jumpUp)) break;
      }
    }
  }
  // A lift's ride: from each cell at its foot to the one above it at its top.
  for (const lift of lifts) {
    const way = wayTo(world, lift.signal, 1);
    const zone = way && !way.use ? world.named(way.zone) : undefined;
    for (const a of nav.cells) {
      if (a.when?.signal !== lift.signal || a.when.value !== 0 || !lift.down.some((t) => t.on === a.on)) continue;
      const b = (nav.columns.get(key(a.i, a.j)) ?? [])
        .map((id) => nav.cells[id]!)
        .find((c) => c.on === a.on && c.when?.value === 1);
      if (!b) continue;
      nav.out[a.id]!.push({
        from: a.id,
        to: b.id,
        kind: 'ride',
        cost: lift.seconds,
        needs: null,
        when: { signal: lift.signal, value: 1 },
        byStanding: zone !== undefined && inZone(world, zone.id, chest(a, body)),
        door: null,
      });
    }
  }
  return nav;
}

/** A cell's body center, its feet `at` and its capsule above them. */
export const chest = (c: Cell, body: NavBody): Vec3 => [
  c.at[0],
  c.at[1] + CHARACTER_GAP + body.radius + body.halfHeight,
  c.at[2],
];

/** Whether a point is inside a zone (its box, turned), by the zone's entity. */
export function inZone(world: World, zone: EntityId, p: Vec3): boolean {
  const e = world.entities.get(zone);
  if (!e?.sensor || !e.transform) return false;
  const local = quat.rotate(quat.conjugate(e.transform.rotation), vec3.sub(p, e.transform.position));
  return [0, 1, 2].every((k) => Math.abs(local[k]!) <= e.sensor!.half[k]!);
}

/** The cell a point stands on (a body's center, or its feet): its column's highest cell not above it, or the nearest around. */
export function cellAt(nav: Nav, p: Vec3): Cell | null {
  const i = Math.round((p[0] - OFFSET) / CELL);
  const j = Math.round((p[2] - OFFSET) / CELL);
  let best: Cell | null = null;
  let distance = Infinity;
  for (let r = 0; r <= 2 && !best; r++)
    for (let di = -r; di <= r; di++)
      for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        for (const id of nav.columns.get(key(i + di, j + dj)) ?? []) {
          const c = nav.cells[id]!;
          if (c.at[1] > p[1] + 0.1) continue;
          const d = vec3.length(vec3.sub(c.at, p));
          if (d < distance) {
            distance = d;
            best = c;
          }
        }
      }
  return best;
}

/**
 * How many queries to the physics a world's navigation takes each step while it is built (stage 4.5a):
 * about a millisecond here once the code is warm. Counted in queries, not in milliseconds, so that it
 * takes the same steps on every machine: a bot does the same on each, and the tests with it too. The
 * arena's (10,900 queries) takes about 55 steps, under a second. Measured at the arena's start, cold,
 * the slowest step thinking: 874 ms built in one go; 132 ms at 400 a step; 32 ms at 200 (its first
 * step, the code compiling); 26 ms at 100, for twice the wait.
 */
export const NAV_BUDGET = 200;

/** A world's navigation while it is first built: none yet (a brain acts without it: straight at where it goes). */
const NOT_YET = (body: NavBody): Nav => ({ body, cells: [], out: [], columns: new Map(), reason: 'being built' });

/**
 * Each world's navigation: the last one built, what it was sampled from (its bodies that never move,
 * by number), when that was looked at again (every half second), and one being built, if any, with
 * the step it last went on at.
 */
const navs = new WeakMap<
  World,
  {
    nav: Nav | null;
    signature: string;
    checked: number;
    building: { steps: Generator<void, Nav, void>; signature: string; at: number } | null;
  }
>();
/**
 * What a navigation is sampled from, as text: the gravity, and what never moves or a program moves (by
 * entity, and where it is, for what never moves: stage 4.5's close found the gravity and a body put
 * elsewhere with `set` left out, the navigation as it was).
 */
const signatureOf = (world: World) =>
  [
    world.gravity.vector.join(' '),
    ...[...world.entities.values()]
      .filter((e) => e.body && !e.character && e.body.type !== 'dynamic')
      .map((e) => (e.body!.type === 'fixed' && e.transform ? `${e.id}@${e.transform.position.join(',')}` : String(e.id))),
  ].join(' ');

/**
 * A world's navigation for the games' character, built the first time a brain asks, and again when
 * what it is sampled from changed (a new level, the console's `add`, `delete`): every brain of a
 * world shares one. Built a little each step (`NAV_BUDGET` queries, however many brains ask): until
 * it is, the one it had (or none yet, its `reason` says so).
 */
export function navOf(world: World): Nav {
  let known = navs.get(world);
  if (!known) navs.set(world, (known = { nav: null, signature: '', checked: -Infinity, building: null }));
  if (!known.building && (world.tick - known.checked >= 30 || world.tick < known.checked)) {
    known.checked = world.tick;
    const signature = signatureOf(world);
    if (!known.nav || signature !== known.signature) known.building = { steps: navBuilding(world), signature, at: -1 };
  }
  const building = known.building;
  if (building && building.at !== world.tick) {
    building.at = world.tick;
    for (let k = 0; k < NAV_BUDGET; k++) {
      const at = building.steps.next();
      if (at.done) {
        known.nav = at.value;
        known.signature = building.signature;
        known.building = null;
        break;
      }
    }
  }
  return known.nav ?? NOT_YET(NAV_BODY);
}
