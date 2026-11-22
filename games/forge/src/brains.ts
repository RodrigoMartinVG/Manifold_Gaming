import { findPath, navOf, type Step } from '@manifold/bots';
import { vec3, type Vec3 } from '@manifold/common';
import { eyeHeightOf, waterAt, type Brain, type Entity, type Memory, type PlayerInput, type World } from '@manifold/core';
import { FIREARMS_ATTACK, loadoutOf } from '@manifold/arms';
import { AIM, BESTIARY, foeOf, type FoeKind } from './bestiary';
import { has, POWERS } from './powers';

/**
 * THE FORGE'S BRAINS (the forge's S4, decision 0023: a brain thinks where the match is hosted, any arithmetic, and what it
 * asks for is a player's input, recorded). Fair, as the research's numbers ask: a moment to react, a wind-up seen and
 * heard before each burst, at most two aiming at once (tokens), a flinch on a hit by each kind's pain chance, and a
 * monster hurt by another turns on it (infighting). Their way through the level is the navigation's (`@manifold/bots`),
 * which stands on the architect's meshes; where the way is straight, straight.
 */

const EYES = 0.62;
/** Where a monster sees and aims from, over its middle: the sentry's eyes, the crawler's low ones, a machine's head (S5). */
const eyeOf = (self: Entity, kind: FoeKind) =>
  kind === 'sentry' || kind === 'walker'
    ? EYES
    : kind === 'crawler'
      ? 0.2
      : kind === 'spitter'
        ? 0.35
        : eyeHeightOf(self.character!, self.body!);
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

/**
 * Whether `self` sees `target`'s chest from its eyes (nothing that does not move between them), and within its cone unless
 * awake; (S6) half as far if the target is veiled (the veil's power).
 */
function sees(world: World, self: Entity, target: Entity, awake: boolean, kind: FoeKind): boolean {
  const n = BESTIARY[kind];
  const eye = vec3.add(self.transform!.position, [0, eyeOf(self, kind), 0]);
  const chest = vec3.add(target.transform!.position, [0, 0.3, 0]);
  const to = vec3.sub(chest, eye);
  const d = vec3.length(to);
  if (d > n.sight * (has(world, target, 'veil') ? POWERS.veil.sight : 1)) return false;
  if (!awake) {
    const facing = self.character!.facing;
    const cos = (facing[0] * to[0] + facing[2] * to[2]) / Math.max(1e-6, Math.hypot(to[0], to[2]));
    if (cos < Math.cos(((n.cone / 2) * Math.PI) / 180)) return false;
  }
  const hit = world.castRay(eye, vec3.scale(to, 1 / Math.max(d, 1e-6)), d, { skip: self.id, characters: false });
  return !hit || hit.distance >= d - 0.3;
}

/** (S6) Whether a monster of the slag has its eyes under a water's surface (cooled: it waits). */
export function cooled(world: World, self: Entity, kind: FoeKind): boolean {
  if (kind !== 'crawler' && kind !== 'spitter' && kind !== 'walker') return false;
  const eye = vec3.add(self.transform!.position, [0, eyeOf(self, kind), 0]);
  const water = waterAt(world, eye);
  return water !== null && eye[1] < water.surface;
}

/** The delver (player 1, on its feet). */
const delver = (world: World) =>
  [...world.with('character')].find((e) => e.character.player === 1 && !e.brain && (e.health?.down ?? -1) < 0);

/**
 * WHO A MONSTER IS AFTER, and whether it is awake: it wakes on seeing the delver (a deaf one only so), or (not deaf) on a
 * shot or a blast heard near; hurt by another monster, it turns on that one for five seconds; hurt at all, it may flinch.
 */
function think(world: World, self: Entity, memory: Memory, kind: FoeKind): Entity | null {
  // (S6) The slag under the water is cooled: it does nothing, and wakes (on seeing, or hurt) once the water is off it.
  if (cooled(world, self, kind)) return null;
  const foe = foeOf(self)!;
  const n = BESTIARY[kind];
  const me = delver(world);
  // (S6) Made awake (a crawler out of a nest): after its target from its first step.
  if (foe.woke && !memory.awake) {
    memory.awake = true;
    memory.reactAt = world.tick;
  }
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
 * A way to face or to go, in steps of `degrees` (a brain's input is recorded each time it changes: a face that follows
 * its target by a tenth of a degree every step made a level's run three times as long to write, for nothing a shot's
 * spread does not swallow). (S5) Faces in 2°, ways to go in 6°: Los talleres's thirty monsters wrote 178 KB at 1°.
 */
const FACE = 2;
const WAY = 6;
function steady(way: Vec3, degrees = FACE): Vec3 {
  if (way[0] === 0 && way[2] === 0) return way;
  const a = (Math.round((Math.atan2(way[0], -way[2]) * 180) / Math.PI / degrees) * degrees * Math.PI) / 180;
  return [Math.sin(a), 0, -Math.cos(a)];
}

/**
 * (S5) The same, held: the step it said last (`memory[key]`) while the way asked is within a step of it, and a new one
 * only once it has moved further (a way on the border of two steps flickered between them, a line each).
 */
function held(memory: Memory, key: string, way: Vec3, degrees: number): Vec3 {
  if (way[0] === 0 && way[2] === 0) return way;
  const last = memory[key] as Vec3 | undefined;
  if (last) {
    const cos = (last[0] * way[0] + last[2] * way[2]) / Math.max(1e-9, Math.hypot(way[0], way[2]));
    if (cos >= Math.cos((degrees * Math.PI) / 180)) return last;
  }
  const next = steady(way, degrees);
  memory[key] = next;
  return next;
}

/**
 * (S6) Where a monster aims, if its target is veiled: off by up to `miss` m each way, a new guess every half second (its
 * own dice: the same in every copy).
 */
function blur(world: World, self: Entity, target: Entity | null, at: Vec3): Vec3 {
  if (!target || !has(world, target, 'veil')) return at;
  const k = Math.floor(world.tick / 30);
  const m = POWERS.veil.miss;
  return [
    at[0] + (dice(self.id, k, 11) * 2 - 1) * m,
    at[1] + (dice(self.id, k, 12) * 2 - 1) * m * 0.5,
    at[2] + (dice(self.id, k, 13) * 2 - 1) * m,
  ];
}

/** The aim at a point from the eyes: where to face (flat, in whole degrees), and the pitch (a quarter turn a unit, in fiftieths). */
function aimAt(self: Entity, to: Vec3, height = EYES, memory?: Memory): PlayerInput {
  const eye = vec3.add(self.transform!.position, [0, height, 0]);
  const v = vec3.sub(to, eye);
  const d = Math.hypot(v[0], v[2]);
  const pitch = (Math.atan2(v[1], d) * 180) / Math.PI / 90;
  const way: Vec3 = [v[0] / Math.max(d, 1e-6), 0, v[2] / Math.max(d, 1e-6)];
  return { face: memory ? held(memory, 'heldFace', way, FACE) : steady(way), pitch: Math.round(pitch * 50) / 50 };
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
  const lagged = blur(world, self, target, trail[0] ?? goal);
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
  const input: PlayerInput = { move: held(memory, 'heldWay', move, WAY), ...aimAt(self, lagged, EYES, memory) };
  if (staggered) {
    memory.windup = undefined;
    return { move: [0, 0, 0], ...aimAt(self, lagged, EYES, memory) };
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
    return { move: held(memory, 'heldWay', t, WAY), run: true, jump: true, face: held(memory, 'heldFace', t, FACE) };
  }
  // Round to its side while far, straight in when near.
  const side = self.id % 2 === 0 ? 1 : -1;
  const bend = d > 4 ? 0.45 : 0;
  const way = d > 6 ? wayTo(world, self, memory, goal) : t;
  const move: Vec3 = [way[0] - way[2] * side * bend, 0, way[2] + way[0] * side * bend];
  const len = Math.hypot(move[0], move[2]) || 1;
  return {
    move: held(memory, 'heldWay', [move[0] / len, 0, move[2] / len], WAY),
    run: true,
    face: held(memory, 'heldFace', t, FACE),
  };
};

/** Where its target was a fifth of a second back (it aims there: it does not read minds), kept in its memory. */
function lagged(memory: Memory, target: Entity | null): Vec3 | undefined {
  const trail = ((memory.trail as Vec3[] | undefined) ?? []).slice(-12);
  if (target) trail.push(vec3.add(target.transform!.position, [0, 0.3, 0]));
  memory.trail = trail;
  return trail[0];
}

/**
 * (S5) THE TURRET: still where it was put, it turns to its target. Shut, its armour takes every hit; seeing its target,
 * its reaction past and its rest over, and fewer than two aiming, it opens (`forge.aim` held: its wind-up, seen and
 * heard), and once open pours its rivets while it sees, for `open` steps; then it shuts for `rest`. A flinch stops its
 * pouring a moment, not its being open.
 */
export const turretBrain: Brain = (world, self, memory): PlayerInput => {
  const n = BESTIARY.turret;
  const target = think(world, self, memory, 'turret');
  const was = lagged(memory, target);
  if (!target) {
    memory.openAt = undefined;
    return {};
  }
  const visible = memory.seenAt === world.tick || foeOf(target) !== undefined;
  const aim = aimAt(self, blur(world, self, target, was ?? target.transform!.position), eyeOf(self, 'turret'), memory);
  if (memory.openAt === undefined) {
    const may =
      visible &&
      world.tick >= ((memory.reactAt as number) ?? 0) &&
      world.tick >= ((memory.shutUntil as number) ?? 0) &&
      aiming(world) < 2;
    if (!may) return aim;
    memory.openAt = world.tick;
  }
  const since = world.tick - (memory.openAt as number);
  // Not given its opening by the world (two others aim already), or its time open done: shut, for a while.
  const refused = since > 1 && !self.game?.['forge.aiming'];
  if (refused || since >= n.windup + n.open) {
    memory.openAt = undefined;
    memory.shutUntil = world.tick + (refused ? 30 : n.rest);
    return aim;
  }
  const firing = since >= n.windup && visible && world.tick >= ((memory.stagger as number) ?? 0);
  return { ...aim, [AIM]: true, ...(firing ? { [FIREARMS_ATTACK]: true } : {}) };
};

/**
 * (S5) THE DRONE: it keeps `above` m over its target's eyes (bobbing, each its own), `keep` m from it along the ground:
 * nearer, it backs off; farther, it comes; between, it strafes. Not seeing it, it flies straight to where it saw it last.
 * Ready, its reaction past and fewer than two aiming, it winds up (`forge.aim`) and fires a slow bolt at where its target
 * was a fifth of a second before.
 */
export const droneBrain: Brain = (world, self, memory): PlayerInput => {
  const n = BESTIARY.drone;
  const target = think(world, self, memory, 'drone');
  const was = lagged(memory, target);
  if (!target) return {};
  const at = self.transform!.position;
  const goal = target.transform!.position;
  const visible = memory.seenAt === world.tick || foeOf(target) !== undefined;
  const to = visible ? goal : ((memory.last as Vec3 | undefined) ?? goal);
  const d = flat(at, to);
  const height = to[1] + 0.6 + n.above + 0.3 * Math.sin((world.tick + self.id * 37) / 40);
  const rise = Math.round(Math.max(-1, Math.min(1, (height - at[1]) / 1.2)) * 20) / 20;
  let along: Vec3;
  if (!visible || d > n.keep[1]) along = toward(at, to);
  else if (d < n.keep[0]) along = vec3.scale(toward(at, to), -1);
  else {
    if (world.tick >= ((memory.strafeAt as number) ?? 0)) {
      memory.side = dice(self.id, world.tick, 3) < 0.5 ? -1 : 1;
      memory.strafeAt = world.tick + 80;
    }
    const t = toward(at, to);
    along = vec3.scale([-t[2], 0, t[0]], memory.side as number);
  }
  const flatWay = held(memory, 'heldWay', along, WAY);
  const input: PlayerInput = {
    move: [flatWay[0], rise, flatWay[2]],
    ...aimAt(self, blur(world, self, target, was ?? goal), eyeOf(self, 'drone'), memory),
  };
  if (world.tick < ((memory.stagger as number) ?? 0)) {
    memory.windup = undefined;
    return input;
  }
  const l = loadoutOf(self)!;
  const ready = world.tick >= l.ready && world.tick >= ((memory.reactAt as number) ?? 0) && visible;
  if (memory.windup === undefined && ready && aiming(world) < 2) memory.windup = world.tick + n.windup;
  if (memory.windup !== undefined) {
    if (world.tick > (memory.windup as number) - n.windup + 1 && !self.game?.['forge.aiming']) {
      memory.windup = undefined;
      return input;
    }
    if (world.tick < (memory.windup as number)) return { ...input, [AIM]: true };
    memory.windup = undefined;
    return { ...input, [AIM]: true, [FIREARMS_ATTACK]: true };
  }
  return input;
};

/**
 * (S6) The pitch that lobs a projectile of `speed` from `eye` to `to` (the low arc, under the world's gravity), a quarter
 * turn a unit, in hundredths; 45° if it is out of reach.
 */
function lob(eye: Vec3, to: Vec3, speed: number, g = 9.81): number {
  const dx = Math.max(0.1, flat(eye, to));
  const dy = to[1] - eye[1];
  const v2 = speed * speed;
  const root = v2 * v2 - g * (g * dx * dx + 2 * dy * v2);
  const angle = root < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(root)) / (g * dx));
  return Math.round(((angle * 180) / Math.PI / 90) * 100) / 100;
}

/** (S6) A wind-up as a sentry's (a token of the world's, at most two aiming), then the shot; null while there is none. */
function windUp(
  world: World,
  self: Entity,
  memory: Memory,
  windup: number,
  ready: boolean,
  input: PlayerInput,
): PlayerInput | null {
  if (memory.windup === undefined && ready && aiming(world) < 2) memory.windup = world.tick + windup;
  if (memory.windup === undefined) return null;
  if (world.tick > (memory.windup as number) - windup + 1 && !self.game?.['forge.aiming']) {
    memory.windup = undefined;
    return null;
  }
  if (world.tick < (memory.windup as number)) return { ...input, move: [0, 0, 0], [AIM]: true };
  memory.windup = undefined;
  return { ...input, move: [0, 0, 0], [AIM]: true, [FIREARMS_ATTACK]: true };
}

/**
 * (S6) THE SPITTER: awake, it keeps its distance (8 to 14 m: nearer, it backs away; farther, it comes), sidling now and
 * then; within its glob's reach, ready and given its token, it rears back (`forge.aim`: the tell, seen and heard) and lobs
 * its glob in the arc that lands it where its target was a fifth of a second before.
 */
export const spitterBrain: Brain = (world, self, memory): PlayerInput => {
  const n = BESTIARY.spitter;
  const target = think(world, self, memory, 'spitter');
  const was = lagged(memory, target);
  if (!target) return {};
  const at = self.transform!.position;
  const goal = target.transform!.position;
  const d = flat(at, goal);
  const visible = memory.seenAt === world.tick || foeOf(target) !== undefined;
  let move: Vec3;
  if (!visible) move = wayTo(world, self, memory, (memory.last as Vec3 | undefined) ?? goal);
  else if (d > n.keep[1]) move = wayTo(world, self, memory, goal);
  else if (d < n.keep[0]) move = vec3.scale(toward(at, goal), -1);
  else {
    if (world.tick >= ((memory.strafeAt as number) ?? 0)) {
      memory.side = dice(self.id, world.tick, 4) < 0.4 ? 0 : dice(self.id, world.tick, 5) < 0.5 ? -1 : 1;
      memory.strafeAt = world.tick + 100;
    }
    const t = toward(at, goal);
    move = vec3.scale([-t[2], 0, t[0]], memory.side as number);
  }
  const aimed = blur(world, self, target, was ?? goal);
  const eye = vec3.add(at, [0, eyeOf(self, 'spitter'), 0]);
  const face = held(memory, 'heldFace', toward(at, aimed), FACE);
  const input: PlayerInput = { move: held(memory, 'heldWay', move, WAY), face };
  if (world.tick < ((memory.stagger as number) ?? 0)) {
    memory.windup = undefined;
    return { move: [0, 0, 0], face };
  }
  const l = loadoutOf(self)!;
  const ready = world.tick >= l.ready && world.tick >= ((memory.reactAt as number) ?? 0) && visible && d <= n.reach;
  const fire = windUp(world, self, memory, n.windup, ready, { ...input, pitch: lob(eye, aimed, 13) });
  return fire ?? input;
};

/**
 * (S6) THE SLAG WALKER: awake, it shambles at its target along its way, never fast; within reach, ready and given its
 * token, it raises its arms (`forge.aim`, the tell) and swipes.
 */
export const walkerBrain: Brain = (world, self, memory): PlayerInput => {
  const n = BESTIARY.walker;
  const target = think(world, self, memory, 'walker');
  if (!target) return {};
  const at = self.transform!.position;
  const goal = target.transform!.position;
  const d = flat(at, goal);
  const t = toward(at, goal);
  const face = held(memory, 'heldFace', t, FACE);
  if (world.tick < ((memory.stagger as number) ?? 0)) {
    memory.windup = undefined;
    return { face };
  }
  const near = d < 1.5;
  const input: PlayerInput = { move: near ? [0, 0, 0] : held(memory, 'heldWay', wayTo(world, self, memory, goal), WAY), face };
  const l = loadoutOf(self)!;
  const ready = near && world.tick >= l.ready && world.tick >= ((memory.reactAt as number) ?? 0);
  return windUp(world, self, memory, n.windup, ready, input) ?? input;
};

/** The forge's brains, by the names its monsters' `brain` components give. */
export const FORGE_BRAINS: Readonly<Record<string, Brain>> = {
  'forge.sentry': sentryBrain,
  'forge.crawler': crawlerBrain,
  'forge.turret': turretBrain,
  'forge.drone': droneBrain,
  'forge.spitter': spitterBrain,
  'forge.walker': walkerBrain,
};
