import { vec3, type Vec3 } from '@manifold/common';
import { component, pressed, type Brain, type Entity, type PlayerInput, type World } from '@manifold/core';
import { presence, ROT, type Rot } from './beam';
import { carrierOf, FOX_BRAIN, groundOf, knightsOf, ORDER, PACK_BRAIN, WOLF_BRAIN } from './creatures';

/**
 * THE CREATURES' BRAINS (the forest's F5, decision 0023: a brain thinks where the match is hosted and what it asks for
 * is a player's input, recorded; any arithmetic). A wolf of the Rot comes for the nearest knight; purified, it runs
 * off for a while, then wanders. The fox follows its knight, and on its knight's order goes where the knight looks and
 * stays there, until the next order.
 */

const flat = (a: Vec3, b: Vec3) => Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[2] - a[2]) * (b[2] - a[2]));
const toward = (from: Vec3, to: Vec3): Vec3 => {
  const d = flat(from, to);
  return d < 1e-6 ? [0, 0, 0] : [(to[0] - from[0]) / d, 0, (to[2] - from[2]) / d];
};

/** Whether `self` sees `k`: nothing between its eyes and the knight's middle. */
const sees = (world: World, self: Entity, k: Entity) => {
  const eye = vec3.add(self.transform!.position, [0, 0.3, 0]);
  const to = vec3.sub(k.transform!.position, eye);
  const d = vec3.length(to);
  if (d < 1e-6) return true;
  const hit = world.castRay(eye, vec3.scale(to, 1 / d), d, { skip: self.id });
  return !hit || hit.entity === k.id;
};

/**
 * A WOLF OF THE ROT: it notices the nearest knight it sees within that knight's reach (`presence`: farther the more
 * lit and loud it is), and comes for it; it gives up when the knight has been unseen or out of its reach for three
 * seconds, or is 26 m off, and goes back to where it was. Purified, it runs from the knight for four seconds, then
 * stands still.
 */
export const wolfBrain: Brain = (world, self, memory): PlayerInput => {
  const at = self.transform!.position;
  memory.home ??= [...at];
  const rot = component<Rot>(self, ROT);
  // (A knight riding is where its mount is, and seen there.)
  const near = knightsOf(world)
    .map((k) => {
      const p = groundOf(world, k)!;
      return { k, p, d: flat(at, p) };
    })
    .sort((a, b) => a.d - b.d)[0];
  if (rot?.purified) {
    memory.fled = ((memory.fled as number | undefined) ?? 0) + 1;
    if (!near || (memory.fled as number) > 240) return {};
    return { move: vec3.scale(toward(at, near.p), -1), run: true };
  }
  if (near && near.d < presence(near.k, world).reach && sees(world, self, carrierOf(world, near.k)))
    [memory.hunting, memory.lost] = [true, 0];
  else if (memory.hunting) {
    memory.lost = ((memory.lost as number | undefined) ?? 0) + 1;
    if (!near || (memory.lost as number) > 180 || near.d > 26) memory.hunting = false;
  }
  if (!memory.hunting || !near) {
    const home = memory.home as Vec3;
    return flat(at, home) < 1 ? {} : { move: toward(at, home) };
  }
  if (near.d < 0.9) return { face: toward(at, near.p) };
  return { move: toward(at, near.p), run: near.d > 3 };
};

/**
 * (The forest's F7, decision 0032: "packs that circle") A WOLF OF A PACK: once it notices a knight (as a wolf of the Rot
 * does), it circles it `PACK.radius` m off, going round, and darts in for `PACK.dart` steps once every `PACK.every`
 * (each wolf at its own time, by its id), then back to its circle; purified, it runs off as any wolf.
 */
export const PACK = { radius: 6, round: 0.7, every: 300, dart: 70 } as const;
export const packBrain: Brain = (world, self, memory): PlayerInput => {
  const lone = wolfBrain(world, self, memory);
  const rot = component<Rot>(self, ROT);
  if (rot?.purified || !memory.hunting) return lone;
  const at = self.transform!.position;
  const near = knightsOf(world)
    .map((k) => ({ k, p: groundOf(world, k)! }))
    .sort((a, b) => flat(at, a.p) - flat(at, b.p))[0];
  if (!near) return lone;
  // (Circling it, it keeps it: its circle is outside a quiet knight's reach.)
  if (flat(at, near.p) < PACK.radius + 4) memory.lost = 0;
  const phase = (world.tick + self.id * 97) % PACK.every;
  if (phase < PACK.dart) return { move: toward(at, near.p), run: true };
  // Round its circle: towards a point `round` rad ahead of where it is, R / cos(round) out (chasing a point on the
  // circle itself, it settles R cos(round) in: 4.6 m for 6, measured).
  const r = [at[0] - near.p[0], at[2] - near.p[2]];
  const a = Math.atan2(r[1]!, r[0]!) + PACK.round;
  const out = PACK.radius / Math.cos(PACK.round);
  const goal: Vec3 = [near.p[0] + Math.cos(a) * out, at[1], near.p[2] + Math.sin(a) * out];
  return { move: toward(at, goal), run: true };
};

/** THE FOX: after its knight (2.5 m behind it); on the knight's order, to 4 m ahead of where the knight looks, and stays. */
export const foxBrain: Brain = (world, self, memory): PlayerInput => {
  const at = self.transform!.position;
  const leader = knightsOf(world).find((k) => k.character!.player === 1) as Entity | undefined;
  const there = leader && groundOf(world, leader);
  if (!leader || !there) return {};
  if (pressed(world, leader.character!.player, ORDER)) {
    memory.stay = memory.stay ? undefined : vec3.add(there, vec3.scale(leader.character!.facing, 4));
  }
  const stay = memory.stay as Vec3 | undefined;
  const goal = stay ?? there;
  const d = flat(at, goal);
  if (d < (stay ? 0.3 : 2.5)) return {};
  return { move: toward(at, goal), run: d > 3.5 };
};

/** The forest's brains, by the names its creatures' `brain` components give. */
export const FOREST_BRAINS: Readonly<Record<string, Brain>> = {
  [WOLF_BRAIN]: wolfBrain,
  [FOX_BRAIN]: foxBrain,
  [PACK_BRAIN]: packBrain,
};
