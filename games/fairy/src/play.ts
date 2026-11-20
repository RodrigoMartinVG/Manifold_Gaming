import type { Vec3 } from '@manifold/common';
import { FLY, heightAt } from '@manifold/core';
import { VALLEY } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { FAIRY_CARTRIDGE, fairyDone } from './cartridge';
import { flight, lanternsOf } from './rules';

/**
 * A LEVEL OF THE FAIRY, PLAYED (the forest's F9): as a player does, from what the level says. For each lantern still
 * out, nearest first: up off the ground with a jump, then wing beats (a press each, as a player taps) whenever she is
 * under the height she keeps (a little over the ground below her and over the lantern), steering towards it, her wings
 * folded to drop into it when she is over it, round what blocks her way (a trunk); then, its light lit, down under it, waiting until her light is full again
 * before the next. (Beating whenever she fell a little, a headwind's lift took her ever higher, over the lantern.)
 * Never a free move: she flies by the engine's flight, in the game's breeze.
 */
export function playFairy(id: string) {
  const d = drive(FAIRY_CARTRIDGE, `fairy.level ${id}`, { think: true, done: (s, me) => fairyDone(s.world, me) !== null });
  const { at, step, done, me, world } = d;
  let steps = 0;
  let most = 0;
  let last: Vec3 = [...at()];
  const tick = (input: Record<string, unknown>) => {
    const lost = flight(me())!.lost;
    step(input as never);
    steps++;
    // (Put back at her lantern is the rules', not a jump in her place.)
    if (flight(me())!.lost === lost) most = Math.max(most, Math.hypot(at()[0] - last[0], at()[2] - last[2]));
    last = [...at()];
  };
  const flat = (a: readonly number[], b: readonly number[]) => Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!);
  const way = (from: readonly number[], to: readonly number[]): Vec3 => {
    const l = flat(from, to);
    return l < 1e-6 ? [0, 0, 0] : [(to[0]! - from[0]!) / l, 0, (to[2]! - from[2]!) / l];
  };
  const c = () => me().character!;
  const fuel = () => c().fuel ?? FLY.most;
  /** Her light back up to `amount`, on the ground under a light. */
  const rest = (amount: number) => {
    for (let i = 0; i < 1200 && fuel() < amount && !done(); i++) tick({});
  };
  /** Flying to a lantern: beats to keep over the ground and its height, towards it, until she is in it (or it is lit). */
  const to = (lamp: { lamp: { out?: boolean }; transform?: { position: Vec3 } }) => {
    const target = lamp.transform!.position;
    let since = 99;
    if (c().grounded) {
      tick({ jump: true });
      tick({});
    }
    let best = Infinity;
    let stuck = 0;
    let round = 0;
    for (let i = 0; i < 3600 && lamp.lamp.out && !done(); i++) {
      const p = at();
      const d = flat(p, target);
      // Blocked (a trunk in her straight line): no nearer in a second, and she goes round it for a while.
      if (d < best - 0.3 || d < 3) [best, stuck] = [Math.min(best, d), 0];
      else if (++stuck > 60) [stuck, round, best] = [0, 50, d];
      const ground = heightAt(VALLEY, p[0], p[2]);
      // The height she keeps: 2 m over the ground below her, and the lantern's, a little over it until she is near, then
      // its own.
      const keep = d < 3 ? Math.max(ground + 0.8, target[1]) : Math.max(ground + 2, target[1] + Math.min(1.5, d / 10));
      const vy = c().velocity[1];
      // A beat under that height (or falling fast just over it); well over it, or over the lantern near it, her wings
      // folded to drop (a jump and a crosswind's lift took her 6 m over the first lantern, hovering).
      const beat =
        since >= 6 && fuel() > (c().movement.fly?.beat ?? FLY.beat) && (p[1] < keep || (vy < -2.5 && p[1] < keep + 1.5));
      const drop = !beat && (p[1] > keep + 2 || (d < 5 && p[1] > target[1] + 0.8));
      since = beat ? 0 : since + 1;
      const ahead = way(p, target);
      const move: Vec3 = round-- > 0 ? [ahead[2], 0, -ahead[0]] : ahead;
      tick({ move, ...(beat ? { jump: true } : {}), ...(drop ? { crouch: true } : {}) });
    }
  };

  for (let i = 0; i < 30; i++) tick({});
  for (let k = 0; k < 10 && !done(); k++) {
    const out = lanternsOf(world())
      .filter((l) => l.lamp.out)
      .sort((a, b) => flat(at(), a.transform!.position) - flat(at(), b.transform!.position));
    if (!out.length) break;
    rest(0.95);
    to(out[0]!);
    // Down under it, as its light fills hers.
    for (let i = 0; i < 300 && !c().grounded && !done(); i++) tick({});
  }
  for (let i = 0; i < 60 && !done(); i++) tick({});
  return { ...d, steps, most };
}
