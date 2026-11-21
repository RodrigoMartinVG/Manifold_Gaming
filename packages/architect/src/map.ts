/**
 * A STRUCTURE DRAWN AS SECTORS AND SOLIDS (the shooter's S1, decision 0038). The architecture of a level as the
 * classics drew it: rooms of air, each a polygon on the ground with its floor and its ceiling at any height (Doom's
 * sectors), and pieces of matter set inside them (Quake's and Unreal's brushes: a bridge, a pillar, a ramp, a
 * catwalk). The walls are not written: where two rooms meet along an edge, what one's air has and the other's has
 * not is wall (a step's riser, the lintel over a door, a window's sill); where a room meets nothing, wall from its
 * floor to its ceiling. One thing a line, between a level's `structure` and its `end`:
 *
 *     surfaces walls stone  floor flagstone  ceil timber
 *                                             what follows is drawn with these (until said again)
 *     rect hall  0 8  -12 8 12 32             a rectangle of air: floor 0, ceiling 8, its corners (x z x z)
 *     sector apse  0 8  -6 32  6 32  4 38  -4 38  walls brick  light 0.6
 *                                             any simple polygon (x z, in order), its own surfaces, its light
 *     rect yard  0 12  -30 -20 30 8  sky       open above: its walls stand 12 m, and no ceiling
 *     stairs up  0 3 +3  -2 32 2 38  11 +z    eleven steps from floor 0 to 3 along +z, each its ceiling 3 m over it
 *     door gate  0 3.2  -1.5 -0.2 1.5 0.2  signal gate_open  seconds 1
 *                                             a doorway whose leaf rises 3.2 m when its signal is on
 *     lift cage  0 6 9  8 0 11 3  signal cage_down  seconds 2
 *                                             a shaft from floor 0 to a ceiling of 9, its platform resting at 6, down when called
 *     block pier  0 1.2  -1 10 1 30  surface metal  top grate
 *                                             a box of matter from 0 to 1.2 m: its sides and its top
 *     solid pillar  0 8  -0.5 0  0 -0.5  0.5 0  0 0.5     a prism: any convex or concave polygon, from 0 to 8
 *     ramp bank  -4 0 -2 6  0 1.5 +z          a wedge on the floor, from 0 at its −z edge to 1.5 at its +z edge
 *
 * Heights are meters up (y); `x z` are meters on the ground. Every number is snapped to the millimeter as it is read,
 * so that two edges written to meet do meet. Pure: the same lines, the same structure; plain data out (it is a
 * resource's recipe: the world's hash names it).
 */

/** A point on the ground: x, z (m). */
export type Point = readonly [number, number];

/** What a room's faces are drawn with: its walls (and, where it meets a room, the part under or over it), floor, ceiling. */
export interface Surfaces {
  readonly walls: string;
  readonly lower: string;
  readonly upper: string;
  readonly floor: string;
  readonly ceil: string;
}

/** A room's mover: a door's leaf rises out of its air; a lift's platform rests at `high` and goes down to its floor. */
export interface Mover {
  readonly kind: 'door' | 'lift';
  readonly signal: string | null;
  readonly seconds: number;
  /** A lift's platform's top when it rests (m). */
  readonly high?: number;
  /** What its leaf or platform is drawn with. */
  readonly surface: string;
}

/** A room of air: its polygon (counterclockwise seen from above: the area by x and z positive), its floor and ceiling. */
export interface Sector {
  readonly name: string;
  readonly points: readonly Point[];
  readonly floor: number;
  readonly ceil: number;
  /** Open above: no ceiling face, its walls stand to `ceil`. */
  readonly sky: boolean;
  readonly surfaces: Surfaces;
  /** How lit it is with no lamp, if it says (0 to 1): the look's (S2). */
  readonly light: number | null;
  readonly mover: Mover | null;
}

/** A piece of matter: a prism over its polygon, from `bottom` to its top, which may slope (a ramp: a height a point). */
export interface Solid {
  readonly name: string;
  readonly points: readonly Point[];
  readonly bottom: number;
  /** Its top's height over each point (a plane: a block's all the same, a ramp's rising along it). */
  readonly tops: readonly number[];
  readonly sides: string;
  readonly top: string;
  readonly under: string;
}

export interface Structure {
  readonly sectors: readonly Sector[];
  readonly solids: readonly Solid[];
}

/** A number snapped to the millimeter (two edges written to meet, meet). */
export const snap = (v: number) => Math.round(v * 1000) / 1000;

/** Twice a polygon's signed area by x and z: positive when it goes counterclockwise seen from above (+y). */
export function doubledArea(points: readonly Point[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, z0] = points[i]!;
    const [x1, z1] = points[(i + 1) % points.length]!;
    a += x0 * z1 - x1 * z0;
  }
  return a;
}

/** The polygon counterclockwise (seen from above), its repeated points out. */
export function counterclockwise(points: readonly Point[]): Point[] {
  const out = points.filter((p, i) => {
    const q = points[(i + 1) % points.length]!;
    return p[0] !== q[0] || p[1] !== q[1];
  });
  return doubledArea(out) < 0 ? out.reverse() : out;
}

/** Whether two segments cross or touch where they are not neighbors (a polygon that crosses itself). */
function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const d1 = side(c, d, a);
  const d2 = side(c, d, b);
  const d3 = side(a, b, c);
  const d4 = side(a, b, d);
  if (d1 !== d2 && d3 !== d4 && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0) return true;
  const on = (p: Point, q: Point, r: Point) =>
    side(p, q, r) === 0 &&
    Math.min(p[0], q[0]) <= r[0] &&
    r[0] <= Math.max(p[0], q[0]) &&
    Math.min(p[1], q[1]) <= r[1] &&
    r[1] <= Math.max(p[1], q[1]);
  return on(c, d, a) || on(c, d, b) || on(a, b, c) || on(a, b, d);
}

/** Whether a point is strictly inside a polygon (on its edge is not). */
function strictlyInside(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    // On this edge: not strictly inside.
    const c = (xj - xi) * (p[1] - zi) - (zj - zi) * (p[0] - xi);
    if (c === 0 && Math.min(xi, xj) <= p[0] && p[0] <= Math.max(xi, xj) && Math.min(zi, zj) <= p[1] && p[1] <= Math.max(zi, zj))
      return false;
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether two simple polygons share some area (touching along an edge or at a corner does not count). */
export function overlap(a: readonly Point[], b: readonly Point[]): boolean {
  const mid = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const probes = (poly: readonly Point[]) => [...poly, ...poly.map((p, i) => mid(p, poly[(i + 1) % poly.length]!))];
  if (probes(a).some((p) => strictlyInside(p, b)) || probes(b).some((p) => strictlyInside(p, a))) return true;
  // Edges that cross properly (each through the other's middle).
  const side = (p: Point, q: Point, r: Point) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      const [p, q] = [a[i]!, a[(i + 1) % a.length]!];
      const [r, s] = [b[j]!, b[(j + 1) % b.length]!];
      const d = [side(r, s, p), side(r, s, q), side(p, q, r), side(p, q, s)];
      if (d.every((v) => v !== 0) && d[0] !== d[1] && d[2] !== d[3]) return true;
    }
  // The same polygon (every probe on the other's edges).
  return a.length === b.length && a.every((p) => b.some((q) => q[0] === p[0] && q[1] === p[1]));
}

/** Whether a polygon is simple: three points or more, an area, no edge crossing another. */
export function isSimple(points: readonly Point[]): boolean {
  const n = points.length;
  if (n < 3 || doubledArea(points) === 0) return false;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (crosses(points[i]!, points[(i + 1) % n]!, points[j]!, points[(j + 1) % n]!)) return false;
    }
  return true;
}

const DIRECTIONS = ['+x', '-x', '+z', '-z'] as const;
type Direction = (typeof DIRECTIONS)[number];
const SURFACE_KEYS = ['walls', 'lower', 'upper', 'floor', 'ceil'] as const;
const DEFAULT_SURFACES: Surfaces = { walls: 'stone', lower: 'stone', upper: 'stone', floor: 'flagstone', ceil: 'plaster' };

/** A line's words, read in order, with what it is for in every complaint. */
class Words {
  private at = 0;
  constructor(
    private readonly words: readonly string[],
    private readonly where: string,
  ) {}
  fail(why: string): never {
    throw new Error(`${this.where}: ${why}`);
  }
  get done() {
    return this.at >= this.words.length;
  }
  peek(): string | undefined {
    return this.words[this.at];
  }
  word(what: string): string {
    const w = this.words[this.at++];
    if (w === undefined) this.fail(`${what} is missing`);
    return w;
  }
  number(what: string): number {
    const w = this.word(what);
    const v = Number(w);
    if (!Number.isFinite(w === '' ? NaN : v)) this.fail(`${what}: "${w}" is not a number`);
    return snap(v);
  }
  /** Whether the next word is a number. */
  get numeric(): boolean {
    const w = this.peek();
    return w !== undefined && w !== '' && Number.isFinite(Number(w));
  }
  /** Points while there are numbers (x z pairs). */
  points(): Point[] {
    const out: Point[] = [];
    while (this.numeric) out.push([this.number('a point’s x'), this.number('a point’s z')]);
    return out;
  }
  rect(): Point[] {
    const x0 = this.number('x0');
    const z0 = this.number('z0');
    const x1 = this.number('x1');
    const z1 = this.number('z1');
    if (x0 === x1 || z0 === z1) this.fail('a rectangle has an area (x0 ≠ x1, z0 ≠ z1)');
    const [a, b] = [Math.min(x0, x1), Math.max(x0, x1)];
    const [c, d] = [Math.min(z0, z1), Math.max(z0, z1)];
    return [
      [a, c],
      [b, c],
      [b, d],
      [a, d],
    ];
  }
  direction(): Direction {
    const w = this.word('a direction');
    if (!(DIRECTIONS as readonly string[]).includes(w)) this.fail(`"${w}" is not a direction (+x, -x, +z, -z)`);
    return w as Direction;
  }
}

/** A line's options after its positions: words, each with its value (`walls brick`, `light 0.6`, `sky`). */
function options(r: Words, known: Record<string, 'word' | 'number' | 'flag'>): Record<string, string | number | true> {
  const out: Record<string, string | number | true> = {};
  while (!r.done) {
    const key = r.word('an option');
    const kind = known[key];
    if (!kind) r.fail(`"${key}" is not one of its options (${Object.keys(known).join(', ')})`);
    if (key in out) r.fail(`"${key}" said twice`);
    out[key] = kind === 'flag' ? true : kind === 'number' ? r.number(key) : r.word(key);
  }
  return out;
}

const ROOM_OPTIONS = {
  walls: 'word',
  lower: 'word',
  upper: 'word',
  floor: 'word',
  ceil: 'word',
  light: 'number',
  sky: 'flag',
} as const;
const MOVER_OPTIONS = { ...ROOM_OPTIONS, signal: 'word', seconds: 'number', surface: 'word' } as const;
const SOLID_OPTIONS = { surface: 'word', top: 'word', under: 'word' } as const;

const NAME = /^[a-z][a-z0-9_]*$/;

/** The structure its lines draw (the lines between a level's `structure` and `end`). */
export function readStructure(lines: readonly string[], source = 'a structure'): Structure {
  const sectors: Sector[] = [];
  const solids: Solid[] = [];
  const names = new Set<string>();
  let surfaces: Surfaces = DEFAULT_SURFACES;

  const room = (
    r: Words,
    name: string,
    points: Point[],
    floor: number,
    ceil: number,
    o: Record<string, string | number | true>,
    mover: Mover | null = null,
  ): Sector => {
    if (!isSimple(points)) r.fail('its polygon is not simple (three points or more, an area, no edge crossing another)');
    if (ceil <= floor) r.fail(`its ceiling (${ceil}) is not over its floor (${floor})`);
    const light = o.light as number | undefined;
    if (light !== undefined && (light < 0 || light > 1)) r.fail(`its light (${light}) is not from 0 to 1`);
    const own = Object.fromEntries(
      SURFACE_KEYS.map((k) => [k, (o[k] as string | undefined) ?? surfaces[k]]),
    ) as unknown as Surfaces;
    // A room that says its walls and not what is under or over a neighbor draws those with its walls too.
    const walls = o.walls as string | undefined;
    const drawn: Surfaces = {
      ...own,
      lower: (o.lower as string | undefined) ?? walls ?? own.lower,
      upper: (o.upper as string | undefined) ?? walls ?? own.upper,
    };
    return {
      name,
      points: counterclockwise(points),
      floor,
      ceil,
      sky: o.sky === true,
      surfaces: drawn,
      light: light ?? null,
      mover,
    };
  };

  lines.forEach((text, i) => {
    const line = text.replace(/#.*/, '').trim();
    if (!line) return;
    const words = line.split(/\s+/);
    const kind = words[0]!;
    const r = new Words(words.slice(1), `${source}, line ${i + 1} (${kind})`);
    const named = () => {
      const name = r.word('its name');
      if (!NAME.test(name)) r.fail(`"${name}" is not a name (lowercase letters, digits, _)`);
      if (names.has(name)) r.fail(`"${name}" is said twice`);
      names.add(name);
      return name;
    };
    switch (kind) {
      case 'surfaces': {
        const o = options(r, { walls: 'word', lower: 'word', upper: 'word', floor: 'word', ceil: 'word' });
        const walls = o.walls as string | undefined;
        surfaces = {
          ...surfaces,
          ...(o as Partial<Surfaces>),
          lower: (o.lower as string | undefined) ?? walls ?? surfaces.lower,
          upper: (o.upper as string | undefined) ?? walls ?? surfaces.upper,
        };
        return;
      }
      case 'rect':
      case 'sector': {
        const name = named();
        const floor = r.number('its floor');
        const ceil = r.number('its ceiling');
        const points = kind === 'rect' ? r.rect() : r.points();
        sectors.push(room(r, name, points, floor, ceil, options(r, ROOM_OPTIONS)));
        return;
      }
      case 'stairs': {
        const name = named();
        const from = r.number('the floor it starts from');
        const to = r.number('the floor it climbs to');
        const ceilWord = r.word('its ceiling');
        const relative = ceilWord.startsWith('+');
        const ceil = Number(ceilWord);
        if (!Number.isFinite(ceil)) r.fail(`its ceiling: "${ceilWord}" is not a number (or +meters over each step)`);
        const [[x0, z0], , [x1, z1]] = r.rect() as [Point, Point, Point, Point];
        const steps = r.number('how many steps');
        if (!Number.isInteger(steps) || steps < 1) r.fail(`its steps (${steps}) are a whole number, one or more`);
        const toward = r.direction();
        const o = options(r, ROOM_OPTIONS);
        const along = toward[1] === 'x' ? [x0, x1] : [z0, z1];
        for (let k = 0; k < steps; k++) {
          // Strip k from the side it starts at; its floor the (k + 1)th of steps + 1 risers from `from` to `to`.
          const [lo, hi] = along as [number, number];
          const w = (hi - lo) / steps;
          const [s0, s1] = toward[0] === '+' ? [lo + k * w, lo + (k + 1) * w] : [hi - (k + 1) * w, hi - k * w];
          const floor = snap(from + ((to - from) * (k + 1)) / (steps + 1));
          const pts: Point[] =
            toward[1] === 'x'
              ? [
                  [snap(s0), z0],
                  [snap(s1), z0],
                  [snap(s1), z1],
                  [snap(s0), z1],
                ]
              : [
                  [x0, snap(s0)],
                  [x1, snap(s0)],
                  [x1, snap(s1)],
                  [x0, snap(s1)],
                ];
          const stepName = `${name}_${k + 1}`;
          if (names.has(stepName)) r.fail(`"${stepName}" is said twice`);
          names.add(stepName);
          sectors.push(room(r, stepName, pts, floor, snap(relative ? floor + ceil : ceil), o));
        }
        return;
      }
      case 'door': {
        const name = named();
        const floor = r.number('its floor');
        const ceil = r.number('its ceiling');
        const points = r.rect();
        const o = options(r, MOVER_OPTIONS);
        const mover: Mover = {
          kind: 'door',
          signal: (o.signal as string | undefined) ?? null,
          seconds: (o.seconds as number | undefined) ?? 1,
          surface: (o.surface as string | undefined) ?? 'door',
        };
        sectors.push(room(r, name, points, floor, ceil, o, mover));
        return;
      }
      case 'lift': {
        const name = named();
        const low = r.number('its floor (the platform’s lowest)');
        const high = r.number('where its platform rests');
        const ceil = r.number('its ceiling');
        const points = r.rect();
        const o = options(r, MOVER_OPTIONS);
        if (high <= low || high >= ceil)
          r.fail(`its platform rests (${high}) between its floor (${low}) and its ceiling (${ceil})`);
        const mover: Mover = {
          kind: 'lift',
          signal: (o.signal as string | undefined) ?? null,
          seconds: (o.seconds as number | undefined) ?? 2,
          high,
          surface: (o.surface as string | undefined) ?? 'platform',
        };
        sectors.push(room(r, name, points, low, ceil, o, mover));
        return;
      }
      case 'block':
      case 'solid':
      case 'ramp': {
        const name = named();
        let points: Point[];
        let bottom: number;
        let tops: number[];
        if (kind === 'ramp') {
          points = r.rect();
          const low = r.number('its low edge’s height');
          const high = r.number('its high edge’s height');
          const toward = r.direction();
          if (high <= low) r.fail(`it rises (${low} to ${high})`);
          bottom = low;
          // Each corner's top: `low` at the edge it starts from, `high` at the far one.
          const k = toward[1] === 'x' ? 0 : 1;
          const values = points.map((p) => p[k]);
          const [lo, hi] = [Math.min(...values), Math.max(...values)];
          tops = points.map((p) => {
            const t = (p[k] - lo) / (hi - lo);
            return snap(low + (high - low) * (toward[0] === '+' ? t : 1 - t));
          });
          // Where it is lowest it is only an edge: lift it a millimeter there, so every side is a face.
          tops = tops.map((t) => (t === bottom ? snap(t + 0.001) : t));
        } else {
          bottom = r.number('its bottom');
          const top = r.number('its top');
          if (top <= bottom) r.fail(`its top (${top}) is not over its bottom (${bottom})`);
          points = kind === 'block' ? r.rect() : r.points();
          tops = points.map(() => top);
        }
        if (!isSimple(points)) r.fail('its polygon is not simple (three points or more, an area, no edge crossing another)');
        const o = options(r, SOLID_OPTIONS);
        const ordered = counterclockwise(points);
        if (ordered[0] !== points[0] || ordered.length !== points.length)
          tops = ordered.map((p) => tops[points.findIndex((q) => q[0] === p[0] && q[1] === p[1])]!);
        const sides = (o.surface as string | undefined) ?? surfaces.walls;
        solids.push({
          name,
          points: ordered,
          bottom,
          tops,
          sides,
          top: (o.top as string | undefined) ?? (kind === 'ramp' ? sides : surfaces.floor),
          under: (o.under as string | undefined) ?? sides,
        });
        return;
      }
      default:
        r.fail(`"${kind}" is not a structure's line (surfaces, rect, sector, stairs, door, lift, block, solid, ramp)`);
    }
  });
  if (!sectors.length) throw new Error(`${source}: a structure has a room of air at least (rect, sector)`);
  // A room's floor right on another's ceiling, where they overlap, would be a slab of no thickness: two faces back to
  // back, sharing every edge (the physics' mesh is no longer a surface there). Matter between them, as a building has.
  for (const a of sectors)
    for (const b of sectors)
      if (a !== b && a.ceil === b.floor && overlap(a.points, b.points))
        throw new Error(
          `${source}: "${b.name}" stands right on "${a.name}"'s ceiling (${a.ceil}): leave matter between them (a floor over a ceiling, as 3.3 over 3)`,
        );
  return { sectors, solids };
}
