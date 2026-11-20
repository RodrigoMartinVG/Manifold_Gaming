import { quat, vec3, type Vec3 } from '@manifold/common';
import {
  component,
  heightAt,
  sampleHeights,
  setComponent,
  STEP,
  type Entity,
  type EntityId,
  type System,
  type World,
} from '@manifold/core';
import { FLYER, presence, ROT, type Flyer, type Rot } from './beam';
import { groundOf, knightsOf } from './creatures';
import { VALLEY } from './valley';

/**
 * THE ROT'S SWARMS (the forest's F7, decision 0032: "swarms that fly ... purifying as damage"; born as a module, decision
 * 0036): moths of the Rot, flying in three dimensions, steered by a system of the forest's library that a game puts in
 * its schedule (`Cartridge.systems`), as F0d measured (a swarm of 50 steered by a system of the step's own, 0.35 ms;
 * asked of each other, 200 took 3.8: so a grid of their neighbors).
 *
 * - **A moth** (`forest.moth`) has no body: its place and velocity are its own, moved by the system. The Rot is on it
 *   (`forest.rot`, a little: the shield's beam purifies it in a moment, `BEAM`), and purified it leaves.
 * - **How it flies** (boids): away from the neighbors too near, along with those near, towards their middle; towards the
 *   knight it notices (within the knight's reach and more: a moth sees light from farther, `SWARM.sight`), else round
 *   its nest; between `low` and `high` m over the valley's ground, never under `floor`; at `speed` at most, turning at
 *   `turn` m/s²; never through what is solid (a ray along its way each step: what it would fly into turns it back).
 * - **A nest** (`forest.nest`): something the Rot is on, which lets out a moth every `every` steps while fewer than
 *   `most` of its own fly, until it is purified.
 * - **A sting** (`stings`): a moth within `reach` of a knight, at most once every `rest` steps, and it flies off while
 *   it rests (away and up: it strikes and goes). What it costs is its game's.
 *
 * Sums, products and square roots, the same in every browser.
 */
export const MOTH = 'forest.moth';
export const NEST = 'forest.nest';
export type Moth = { velocity: Vec3; nest: EntityId; rest: number };
export type Nest = { every: number; most: number; next: number };

export const SWARM = {
  speed: 6,
  turn: 14,
  near: 3,
  apart: 1.2,
  sight: 1.6,
  orbit: 6,
  low: 1.2,
  high: 4,
  floor: 0.4,
  reach: 0.9,
  rest: 90,
  radius: 0.3,
  amount: 0.25,
} as const;

/** A nest on `e` (something the Rot is on): a moth every `every` steps, `most` of them at once. */
export function makeNest(e: Entity, every = 90, most = 6) {
  setComponent(e, NEST, { every, most, next: every } satisfies Nest);
}

/** Eight ways along the ground, 45° apart: the way a moth leaves its nest, by its number (no trigonometry in the step). */
const WAYS: readonly Vec3[] = [
  [1, 0, 0],
  [0.7071067811865476, 0, 0.7071067811865476],
  [0, 0, 1],
  [-0.7071067811865476, 0, 0.7071067811865476],
  [-1, 0, 0],
  [-0.7071067811865476, 0, -0.7071067811865476],
  [0, 0, -1],
  [0.7071067811865476, 0, -0.7071067811865476],
];

function letOut(world: World, nest: Entity) {
  const at = vec3.add(nest.transform!.position, [0, 1.5, 0]);
  const e = world.createEntity({ transform: { position: at, rotation: quat.identity() } });
  const out = WAYS[e.id % WAYS.length]!;
  setComponent(e, MOTH, { velocity: [out[0] * 2, 2, out[2] * 2], nest: nest.id, rest: 0 } satisfies Moth);
  setComponent(e, ROT, { amount: SWARM.amount, purified: false, told: false } satisfies Rot);
  setComponent(e, FLYER, { radius: SWARM.radius } satisfies Flyer);
  return e;
}

/** The ground's height at (x, z): the world's height field, sampled as the view and the navigation do; without one, the valley's layout. */
function groundSampler(world: World): (x: number, z: number) => number {
  for (const e of world.with('body')) {
    const s = e.body.shape;
    if (s.kind !== 'heightfield' || !e.transform) continue;
    const heights = typeof s.heights === 'string' ? world.resourceOf(s.heights).numbers : s.heights;
    const [ox, oy, oz] = e.transform.position;
    return (x, z) => oy + sampleHeights(heights, s.cols, s.size[0], x - ox, z - oz);
  }
  return (x, z) => heightAt(VALLEY, x, z);
}

/** The moths of the world, by id. */
const mothsOf = (world: World) => [...world.entities.values()].filter((e) => component<Moth>(e, MOTH) && e.transform);

function limit(v: Vec3, most: number): Vec3 {
  const l = vec3.length(v);
  return l > most ? vec3.scale(v, most / l) : v;
}

export const SWARM_SYSTEM: System = {
  name: 'forest.swarm',
  after: 'characters',
  run(world) {
    // The purified leave; the nests let out more.
    for (const e of mothsOf(world)) if (component<Rot>(e, ROT)?.purified) world.removeEntity(e.id);
    const moths = mothsOf(world);
    for (const nest of world.entities.values()) {
      const n = component<Nest>(nest, NEST);
      if (!n || !nest.transform || component<Rot>(nest, ROT)?.purified) continue;
      if (--n.next > 0) continue;
      n.next = n.every;
      if (moths.filter((m) => component<Moth>(m, MOTH)!.nest === nest.id).length < n.most) moths.push(letOut(world, nest));
    }
    // Their neighbors, by a grid of `near` m (each cell one whole number: i, j, k packed, 1024 cells a side).
    const cell = (i: number, j: number, k: number) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
    const grid = new Map<number, Entity[]>();
    for (const m of moths) {
      const p = m.transform!.position;
      const c = cell(Math.floor(p[0] / SWARM.near), Math.floor(p[1] / SWARM.near), Math.floor(p[2] / SWARM.near));
      const list = grid.get(c);
      if (list) list.push(m);
      else grid.set(c, [m]);
    }
    // The ground under them, from the world's height field (as drawn and as walked), else the valley's layout.
    const ground = groundSampler(world);
    // The knights, where each really is and how far a moth sees it, once for all of them.
    const knights = knightsOf(world).flatMap((kn) => {
      const g = groundOf(world, kn);
      return g ? [{ at: vec3.add(g, [0, 0.4, 0]), sight: presence(kn, world).reach * SWARM.sight }] : [];
    });
    for (const m of moths) {
      const moth = component<Moth>(m, MOTH)!;
      const p = m.transform!.position;
      const [i, j, k] = [Math.floor(p[0] / SWARM.near), Math.floor(p[1] / SWARM.near), Math.floor(p[2] / SWARM.near)];
      let away: Vec3 = [0, 0, 0];
      let along: Vec3 = [0, 0, 0];
      let middle: Vec3 = [0, 0, 0];
      let count = 0;
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          for (let dk = -1; dk <= 1; dk++)
            for (const o of grid.get(cell(i + di, j + dj, k + dk)) ?? []) {
              if (o === m) continue;
              const d = vec3.sub(p, o.transform!.position);
              const l = vec3.length(d);
              if (l > SWARM.near || l < 1e-6) continue;
              if (l < SWARM.apart) away = vec3.add(away, vec3.scale(d, (SWARM.apart - l) / (l * SWARM.apart)));
              along = vec3.add(along, component<Moth>(o, MOTH)!.velocity);
              middle = vec3.add(middle, o.transform!.position);
              count++;
            }
      // Where it goes: the knight it notices, else round its nest.
      let target: Vec3 | null = null;
      let best = Infinity;
      for (const kn of knights) {
        const d = vec3.length(vec3.sub(kn.at, p));
        if (d < kn.sight && d < best) [target, best] = [kn.at, d];
      }
      // Having stung, it flies off while it rests, away from the knight and up: it strikes and goes.
      if (target && moth.rest > 0) {
        const off = vec3.sub(p, target);
        const l = vec3.length(off) || 1;
        target = vec3.add(p, vec3.add(vec3.scale(off, 4 / l), [0, 2, 0]));
      }
      if (!target) {
        const nest = world.entities.get(moth.nest)?.transform?.position ?? p;
        const r = vec3.sub(p, nest);
        // (Right over its nest, the way its number points: from there, its circle had no way round.)
        const flat: Vec3 = r[0] * r[0] + r[2] * r[2] > 0.25 ? [r[0], 0, r[2]] : WAYS[m.id % WAYS.length]!;
        const l = vec3.length(flat);
        // A point ahead on its circle round the nest, `orbit` m out.
        target = vec3.add(nest, vec3.add(vec3.scale(flat, SWARM.orbit / l), vec3.scale([-flat[2] / l, 0, flat[0] / l], 3)));
      }
      let want = vec3.scale(limit(vec3.sub(target, p), 1), SWARM.speed);
      want = vec3.add(want, vec3.scale(away, SWARM.speed * 1.5));
      if (count > 0) {
        want = vec3.add(want, vec3.scale(vec3.sub(vec3.scale(along, 1 / count), moth.velocity), 0.3));
        want = vec3.add(want, vec3.scale(vec3.sub(vec3.scale(middle, 1 / count), p), 0.2));
      }
      // Between `low` and `high` over the ground.
      const floor = ground(p[0], p[2]);
      const over = p[1] - floor;
      if (over < SWARM.low) want = vec3.add(want, [0, (SWARM.low - over) * 4, 0]);
      else if (over > SWARM.high && !target) want = vec3.add(want, [0, (SWARM.high - over) * 2, 0]);
      const change = limit(vec3.sub(limit(want, SWARM.speed), moth.velocity), SWARM.turn * STEP);
      moth.velocity = limit(vec3.add(moth.velocity, change), SWARM.speed);
      let next = vec3.add(p, vec3.scale(moth.velocity, STEP));
      // Never through what is solid (rock, a trunk): what it would fly into turns it back, v − 2 (v · n) n.
      const speed = vec3.length(moth.velocity);
      if (speed > 1e-6) {
        const hit = world.castRay(p, vec3.scale(moth.velocity, 1 / speed), speed * STEP + SWARM.radius, { dynamic: false });
        if (hit) {
          moth.velocity = vec3.sub(moth.velocity, vec3.scale(hit.normal, 2 * vec3.dot(moth.velocity, hit.normal)));
          next = p;
        }
      }
      // Never into the ground: a moth diving at a knight skims it.
      if (next[1] < floor + SWARM.floor) {
        next[1] = floor + SWARM.floor;
        moth.velocity = [moth.velocity[0], Math.max(0, moth.velocity[1]), moth.velocity[2]];
      }
      m.transform!.position = next;
      if (moth.rest > 0) moth.rest--;
    }
  },
};

/** THE MOTHS' STINGS AT THIS STEP: each moth of the Rot within `reach` of a knight (where it really is), at most once every `rest` steps. */
export function stings(world: World): { moth: Entity; knight: Entity }[] {
  const out: { moth: Entity; knight: Entity }[] = [];
  const knights = knightsOf(world);
  for (const m of mothsOf(world)) {
    const moth = component<Moth>(m, MOTH)!;
    if (moth.rest > 0 || component<Rot>(m, ROT)?.purified) continue;
    for (const kn of knights) {
      const g = groundOf(world, kn);
      if (!g) continue;
      if (vec3.length(vec3.sub(vec3.add(g, [0, 0.4, 0]), m.transform!.position)) < SWARM.reach) {
        moth.rest = SWARM.rest;
        out.push({ moth: m, knight: kn });
        break;
      }
    }
  }
  return out;
}
