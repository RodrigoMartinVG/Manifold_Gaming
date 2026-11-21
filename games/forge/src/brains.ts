import { findPath, navOf, type Step } from '@manifold/bots';
import { vec3, type Vec3 } from '@manifold/common';
import { type Brain, type Entity, type Memory, type PlayerInput, type World } from '@manifold/core';
import { FIREARMS_ATTACK, loadoutOf } from '@manifold/arms';
import { AIM, BESTIARY, foeOf, type FoeKind } from './bestiary';

/**
 * THE FORGE'S BRAINS (the forge's S4, decision 0023: a brain thinks where the match is hosted, any arithmetic, and what it
 * asks for is a player's input, recorded). Fair, as the research's numbers ask: a moment to react, a wind-up seen and
 * heard before each burst, at most two aiming at once (tokens), a flinch on a hit by each kind's pain chance, and a
 * monster hurt by another turns on it (infighting). Their way through the level is the navigation's (`@manifold/bots`),
 * which stands on the architect's meshes; where the way is straight, straight.
 */

const EYES = 0.62;
const flat = (a: Vec3, b: Vec3) => Math.hypot(b[0] - a[0], b[2] - a[2]);
const toward = (from: Vec3, to: Vec3): Vec3 => {
  const d = flat(from, to);
  return d < 1e-6 ? [0, 0, 0] : [(to[0] - from[0]) / d, 0, (to[2] - from[2]) / d];
};
/** A number from 0 to 1 for this entity at this step (the same every time it is asked: a brain's dice, deterministic). */
const dice = (id: number, tick: number, salt: number) => {
  let h = (id * 73856093) ^ (tick * 19349663) ^ (salt * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** Whether `self` sees `target`'s chest from its eyes (nothing that does not move between them), and within its cone unless awake. */
function sees(world: World, self: Entity, target: Entity, awake: boolean, kind: FoeKind): boolean {
  const n = BESTIARY[kind];
  const eye = vec3.add(self.transform!.position, [0, kind === 'sentry' ? EYES : 0.2, 0]);
  const chest = vec3.add(target.transform!.position, [0, 0.3, 0]);
  const to = vec3.sub(chest, eye);
  const d = vec3.length(to);
  if (d > n.sight) return false;
  if (!awake) {
    const facing = self.character!.facing;
    const cos = (facing[0] * to[0] + facing[2] * to[2]) / Math.max(1e-6, Math.hypot(to[0], to[2]));
    if (cos < Math.cos(((n.cone / 2) * Math.PI) / 180)) return false;
  }
  const hit = world.castRay(eye, vec3.scale(to, 1 / Math.max(d, 1e-6)), d, { skip: self.id, characters: false });
  return !hit || hit.distance >= d - 0.3;
}

/** The delver (player 1, on its feet). */
const delver = (world: World) =>
  [...world.with('character')].find((e) => e.character.player === 1 && !e.brain && (e.health?.down ?? -1) < 0);

/**
 * WHO A MONSTER IS AFTER, and whether it is awake: it wakes on seeing the delver (a deaf one only so), or (not deaf) on a
 * shot or a blast heard near; hurt by another monster, it turns on that one for five seconds; hurt at all, it may flinch.
 */
function think(world: World, self: Entity, memory: Memory, kind: FoeKind): Entity | null {
  const foe = foeOf(self)!;
  const n = BESTIARY[kind];
  const me = delver(world);
  for (const ev of world.stepEvents) {
    if (ev.type === 'hurt' && ev.target === self.id) {
      memory.awake = true;
      if (dice(self.id, world.tick, 1) < n.pain) memory.stagger = world.tick + n.flinch;
      const by = ev.from !== null ? world.entities.get(ev.from) : undefined;
      if (by && by.id !== self.id && foeOf(by) && (by.health?.down ?? -1) < 0)
        [memory.grudge, memory.grudgeUntil] = [by.id, world.tick + 300];
    }
    if (!foe.deaf && !memory.awake && (ev.type === 'fired' || ev.type === 'blast')) {
      const at = ev.type === 'fired' ? ev.at : ev.at;
      if (vec3.length(vec3.sub(at, self.transform!.position)) < 22) memory.awake = true;
    }
  }
  const grudge =
    memory.grudge !== undefined && world.tick < (memory.grudgeUntil as number)
      ? world.entities.get(memory.grudge as number)
      : undefined;
  if (grudge && (grudge.health?.down ?? -1) < 0) return grudge;
  if (!me) return null;
  const seen = sees(world, self, me, !!memory.awake, kind);
  if (seen) {
    if (!memory.awake || memory.seenAt === undefined) memory.reactAt = world.tick + n.react;
    memory.awake = true;
    memory.seenAt = world.tick;
    memory.last = [...me.transform!.position];
  }
  return memory.awake ? me : null;
}

/** Toward a point along the navigation's way (or straight, if the way is straight or not known). */
function wayTo(world: World, self: Entity, memory: Memory, goal: Vec3): Vec3 {
  const at = self.transform!.position;
  const direct = world.castRay(vec3.add(at, [0, 0.2, 0]), toward(at, goal), flat(at, goal), { skip: self.id, characters: false });
  if (!direct) return toward(at, goal);
  if (!memory.path || world.tick >= ((memory.pathAt as number) ?? 0)) {
    const nav = navOf(world);
    const path = nav.cells.length ? findPath(world, nav, at, goal) : null;
    memory.path = path ? path.steps.map((s: Step) => s.at) : undefined;
    memory.pathAt = world.tick + 45;
  }
  const steps = memory.path as Vec3[] | undefined;
  if (!steps) return toward(at, goal);
  while (steps.length > 1 && flat(at, steps[0]!) < 0.6) steps.shift();
  return toward(at, steps[0]!);
}

/**
 * A way to face, in whole degrees (a brain's input is recorded each time it changes: a face that follows its target by a
 * tenth of a degree every step made a level's run three times as long to write, for nothing a shot's spread does not
 * swallow).
 */
function steady(way: Vec3): Vec3 {
  if (way[0] === 0 && way[2] === 0) return way;
  const a = (Math.round((Math.atan2(way[0], -way[2]) * 180) / Math.PI) * Math.PI) / 180;
  return [Math.sin(a), 0, -Math.cos(a)];
}

/** The aim at a point from the eyes: where to face (flat, in whole degrees), and the pitch (a quarter turn a unit, in fiftieths). */
function aimAt(self: Entity, to: Vec3): PlayerInput {
  const eye = vec3.add(self.transform!.position, [0, EYES, 0]);
  const v = vec3.sub(to, eye);
  const d = Math.hypot(v[0], v[2]);
  const pitch = (Math.atan2(v[1], d) * 180) / Math.PI / 90;
  return { face: steady([v[0] / Math.max(d, 1e-6), 0, v[2] / Math.max(d, 1e-6)]), pitch: Math.round(pitch * 50) / 50 };
}

/** How many monsters aim now (their wind-up under way): the tokens a sentry waits for. */
const aiming = (world: World) => [...world.with('character')].filter((e) => e.game?.['forge.aiming']).length;

/**
 * THE SENTRY: awake, it keeps its distance (7 to 15 m: nearer, it backs off; farther, it comes), strafing side to side; when
 * its riveter is ready and fewer than two are aiming, it winds up (`forge.aim` held: seen, heard) for its `windup` steps,
 * aiming where its target was a fifth of a second before, and fires its burst. A flinch stops a wind-up. Not awake, it
 * stands where it was put, looking where it looks.
 */
export const sentryBrain: Brain = (world, self, memory): PlayerInput => {
  const n = BESTIARY.sentry;
  const target = think(world, self, memory, 'sentry');
  const at = self.transform!.position;
  // A history of where its target was, a fifth of a second back (it aims there: it does not read minds).
  const trail = ((memory.trail as Vec3[] | undefined) ?? []).slice(-12);
  if (target) trail.push(vec3.add(target.transform!.position, [0, 0.3, 0]));
  memory.trail = trail;
  if (!target) return {};
  const staggered = world.tick < ((memory.stagger as number) ?? 0);
  const goal = target.transform!.position;
  const d = flat(at, goal);
  const visible = memory.seenAt === world.tick || foeOf(target) !== undefined;
  const lagged = trail[0] ?? goal;
  // Moving: to its distance band, or round; strafing every second and a half, the other way when blocked.
  let move: Vec3;
  if (!visible) move = wayTo(world, self, memory, (memory.last as Vec3 | undefined) ?? goal);
  else if (d > n.keep[1]) move = wayTo(world, self, memory, goal);
  else if (d < n.keep[0]) move = vec3.scale(toward(at, goal), -1);
  else {
    if (world.tick >= ((memory.strafeAt as number) ?? 0)) {
      memory.side = dice(self.id, world.tick, 2) < 0.5 ? -1 : 1;
      memory.strafeAt = world.tick + 90;
    }
    const t = toward(at, goal);
    move = vec3.scale([-t[2], 0, t[0]], memory.side as number);
  }
  const input: PlayerInput = { move, ...aimAt(self, lagged) };
  if (staggered) {
    memory.windup = undefined;
    return { move: [0, 0, 0], ...aimAt(self, lagged) };
  }
  const l = loadoutOf(self)!;
  const ready = world.tick >= l.ready && world.tick >= ((memory.reactAt as number) ?? 0) && visible;
  if (memory.windup === undefined && ready && aiming(world) < 2) memory.windup = world.tick + n.windup;
  // (The world grants at most two aims a step: `rules.ts`.)
  if (memory.windup !== undefined) {
    // Not given its aim by the world (two others aim already): it waits for its turn.
    if (world.tick > (memory.windup as number) - n.windup + 1 && !self.game?.['forge.aiming']) {
      memory.windup = undefined;
      return input;
    }
    // Aiming: still, its riveter up.
    if (world.tick < (memory.windup as number)) return { ...input, move: [0, 0, 0], [AIM]: true };
    memory.windup = undefined;
    return { ...input, move: [0, 0, 0], [AIM]: true, [FIREARMS_ATTACK]: true };
  }
  return input;
};

/**
 * THE CRAWLER: awake, it comes for its target at a run along its way, swinging round to one side (each its own, by its
 * id: a pack spreads); within 3 to 6 m, and its leap rested, it leaps at it; within reach, it bites. Hit, it may flinch.
 */
export const crawlerBrain: Brain = (world, self, memory): PlayerInput => {
  const n = BESTIARY.crawler;
  const target = think(world, self, memory, 'crawler');
  if (!target) return {};
  const at = self.transform!.position;
  const goal = target.transform!.position;
  const d = flat(at, goal);
  if (world.tick < ((memory.stagger as number) ?? 0)) return { face: steady(toward(at, goal)) };
  const t = toward(at, goal);
  // Within reach: it bites, at the chest (from its low eyes, up).
  if (d < 1.2) {
    const eye = vec3.add(at, [0, 0.2, 0]);
    const chest = vec3.add(goal, [0, 0.2, 0]);
    const pitch = (Math.atan2(chest[1] - eye[1], Math.max(d, 0.3)) * 180) / Math.PI / 90;
    return {
      face: d > 0.05 ? steady(t) : self.character!.facing,
      pitch: Math.round(pitch * 50) / 50,
      [FIREARMS_ATTACK]: world.tick >= loadoutOf(self)!.ready,
    };
  }
  // A leap: within its band, every two seconds at most.
  if (
    d > n.leap[0] &&
    d < n.leap[1] &&
    world.tick >= ((memory.leapAt as number) ?? 0) &&
    world.tick >= ((memory.reactAt as number) ?? 0)
  ) {
    memory.leapAt = world.tick + 120;
    return { move: steady(t), run: true, jump: true, face: steady(t) };
  }
  // Round to its side while far, straight in when near.
  const side = self.id % 2 === 0 ? 1 : -1;
  const bend = d > 4 ? 0.45 : 0;
  const way = d > 6 ? wayTo(world, self, memory, goal) : t;
  const move: Vec3 = [way[0] - way[2] * side * bend, 0, way[2] + way[0] * side * bend];
  const len = Math.hypot(move[0], move[2]) || 1;
  return { move: steady([move[0] / len, 0, move[2] / len]), run: true, face: steady(t) };
};

/** The forge's brains, by the names its monsters' `brain` components give. */
export const FORGE_BRAINS: Readonly<Record<string, Brain>> = { 'forge.sentry': sentryBrain, 'forge.crawler': crawlerBrain };
