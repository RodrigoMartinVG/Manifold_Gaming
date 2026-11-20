import { terrainNavOf } from '@manifold/bots';
import type { Vec3 } from '@manifold/common';
import { component, type Entity } from '@manifold/core';
import { BEAM, BURST, BURST_INPUT_NAME, MOTH, ROT, SHINE, WOLF, type Rot } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { NIGHT_CARTRIDGE, nightDone } from './cartridge';
import { beaconLit, beaconsOf, knight as knightOf, nestsOf, shieldOfKnight } from './rules';

/**
 * A LEVEL OF THE NIGHT, PLAYED (the forest's F7): as a player does, from what the level says, its bots thinking as a
 * page hosting the match has them. Walking (running is loud) along the terrain navigation's way to each nest, the
 * light aimed (where it looks and how high: its pitch) at whatever comes first, a moth over it or a wolf circling, and
 * a burst when moths crowd it; then the light on the nest until it is clean; its light let come back between one
 * objective and the next; last, the light on each beacon's crystal.
 */
export function playNight(id: string) {
  const d = drive(NIGHT_CARTRIDGE, `night.level ${id}`, {
    think: true,
    done: (s, me) => nightDone(s.world, me) !== null,
  });
  const { at, step, done, me, world } = d;
  let steps = 0;
  let most = 0;
  let last: Vec3 = [...at()];
  const tick = (input: Record<string, unknown>) => {
    step(input as never);
    steps++;
    most = Math.max(most, Math.hypot(at()[0] - last[0], at()[2] - last[2]));
    last = [...at()];
  };
  const flat = (a: readonly number[], b: readonly number[]) => Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!);
  const far = (a: readonly number[], b: readonly number[]) => Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!);
  const way = (from: readonly number[], to: readonly number[]): Vec3 => {
    const l = flat(from, to);
    return l < 1e-6 ? [0, 0, 0] : [(to[0]! - from[0]!) / l, 0, (to[2]! - from[2]!) / l];
  };
  const shield = () => shieldOfKnight(me())!;
  const rotten = (e: Entity) => {
    const r = component<Rot>(e, ROT);
    return r !== undefined && !r.purified;
  };
  /** Where it looks and how high it aims to put the cone's middle on a point (a quarter turn a unit of pitch). */
  const aim = (p: readonly number[]) => {
    const from = [at()[0], at()[1] + 0.3, at()[2]];
    const elevation = (Math.atan2(p[1]! - from[1]!, Math.max(0.5, flat(from, p))) * 180) / Math.PI;
    return { face: way(at(), p), pitch: Math.max(-1, Math.min(1, (elevation + BEAM.tilt) / 90)) };
  };
  /** Whether it sees a point: nothing between its eyes and it. */
  const sees = (p: readonly number[]) => {
    const eye: Vec3 = [at()[0], at()[1] + 0.3, at()[2]];
    const to: Vec3 = [p[0]! - eye[0], p[1]! - eye[1], p[2]! - eye[2]];
    const l = Math.hypot(...to);
    if (l < 0.5) return true;
    const hit = world().castRay(eye, [to[0] / l, to[1] / l, to[2] / l], l - 0.5, { skip: me().id, dynamic: false });
    return !hit;
  };
  const moths = () => [...world().entities.values()].filter((e) => component(e, MOTH) && rotten(e));
  /** What comes for it: moths within 10 m, wolves that hunt it or are within 9; the nearest first. */
  const threats = () =>
    [
      ...moths().filter((m) => far(at(), m.transform!.position) < 10 && sees(m.transform!.position)),
      ...[...world().with('character')].filter(
        (w) =>
          component(w, WOLF) && rotten(w) && (d.bots.memoryOf(w.id)?.hunting === true || flat(at(), w.transform!.position) < 9),
      ),
    ].sort((a, b) => far(at(), a.transform!.position) - far(at(), b.transform!.position));
  /** One step of a fight: a burst if moths crowd it or a wolf darts in, else the light on the nearest threat (or `target`), walking towards `goal` if far. */
  const fightStep = (target: Entity | null, goal?: readonly number[], near = 8) => {
    const close = moths().filter((m) => far(at(), m.transform!.position) < BURST.radius - 1.5);
    const darting = threats().filter((w) => component(w, WOLF) && flat(at(), w.transform!.position) < 3).length;
    const s = shield();
    let move = goal && flat(at(), goal) > near ? way(at(), goal) : ([0, 0, 0] as Vec3);
    if ((close.length >= 2 || darting > 0) && s.burst === undefined && s.light >= BURST.cost) {
      tick({ [BURST_INPUT_NAME]: true, move });
      return;
    }
    // A crowd it cannot burst yet: away from it, keeping its light for the burst.
    if (close.length >= 2) {
      const c = close.reduce((a, m) => [a[0] + m.transform!.position[0], 0, a[2] + m.transform!.position[2]] as Vec3, [
        0, 0, 0,
      ] as Vec3);
      move = way([c[0] / close.length, 0, c[2] / close.length], at());
    }
    // The beam on what is far enough for its cone to catch (nearer, the burst's), while light is left over the burst's.
    const t = threats().find((x) => far(at(), x.transform!.position) > 1.5) ?? target;
    const spare = s.burst === undefined || s.light > BURST.cost + 10;
    if (!t || !spare) {
      tick({ move });
      return;
    }
    tick({ ...aim(t.transform!.position), move, ...(s.light > 2 ? { [SHINE]: true } : {}) });
  };
  /** Walking to (x, z) along the terrain's way, fighting what comes. */
  const nav = terrainNavOf(world(), {
    body: { radius: 0.3, halfHeight: 0.5, stepUp: 0.35, jumpUp: 0, jumpAcross: 0, speed: 4, climbSpeed: 0, gravity: 9.81 },
    avoid: ['water'],
  });
  const dimmed = () => knightOf(me())!.dimmed;
  /** Whether from a place on the ground one sees `target` (nothing else first on the way to its middle). */
  const seenFrom = (q: readonly number[], target: Entity) => {
    const eye: Vec3 = [q[0]!, nav!.heightAt(q[0]!, q[2]!) + 1.1, q[2]!];
    const p = target.transform!.position;
    const to: Vec3 = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
    const l = Math.hypot(...to);
    const hit = world().castRay(eye, [to[0] / l, to[1] / l, to[2] / l], l + 1, { dynamic: false });
    return hit?.entity === target.id;
  };
  /** A point it can stand on beside `p` (a nest or a crystal is solid): within `r` of it, seeing it, the nearest to the knight. */
  const beside = (p: readonly number[], r: number, target?: Entity): readonly number[] => {
    if (!nav || (nav.walkable(p[0]!, p[2]!) && !target)) return p;
    const around = [r, r * 0.7, r * 0.45].flatMap((rr) =>
      Array.from({ length: 16 }, (_, k) => {
        const a = (k * Math.PI) / 8;
        return [p[0]! + Math.cos(a) * rr, p[1]!, p[2]! + Math.sin(a) * rr];
      }),
    );
    const ok = around.filter((q) => nav.walkable(q[0]!, q[2]!) && (!target || seenFrom(q, target)));
    return ok.sort((a, b) => flat(at(), a) - flat(at(), b))[0] ?? p;
  };
  const toward = (to: readonly number[], near = 0.5, target?: Entity) => {
    const p = beside(to, Math.max(1.5, near - 1), target);
    // (Its way planned again if it is dimmed on it: it is back at its beacon.)
    for (let tries = 0; tries < 6 && !done() && flat(at(), p) > near; tries++) {
      const was = dimmed();
      const path = nav?.path([...at()], [p[0]!, p[1] ?? 0, p[2]!]) ?? [p];
      for (const q of [...path.slice(1), p]) {
        for (let i = 0; i < 1800 && !done() && dimmed() === was && flat(at(), q) > (q === p ? near : 1); i++) {
          if (threats().length) fightStep(null, q, 0);
          else tick({ move: way(at(), q) });
        }
        if (dimmed() !== was) break;
      }
    }
  };
  /** Its light back up to `amount` before going on (the shield down), fighting only what comes. */
  const rest = (amount: number) => {
    for (let i = 0; i < 1800 && shield().light < amount && !done(); i++) {
      if (threats().some((t) => far(at(), t.transform!.position) < 6)) fightStep(null);
      else tick({});
    }
  };
  /** The light on a thing of the Rot (a nest) from `near` m until it is clean, fighting what comes first. */
  const clean = (e: Entity, near = 8) => {
    const spot = beside(e.transform!.position, near, e);
    toward(spot, 0.6);
    for (let i = 0; i < 3600 && rotten(e) && !done(); i++) {
      // Its light low: down, back up, and on (the light is its life too).
      if (shield().light < 12) rest(70);
      fightStep(e, spot, 0.6);
    }
  };
  /** The light on a beacon's crystal until it is lit for good. */
  const light = (b: Entity) => {
    toward(beside(b.transform!.position, 6, b), 0.6);
    for (let i = 0; i < 1200 && !beaconLit(world(), b) && !done(); i++) {
      if (threats().length) fightStep(null);
      else tick({ ...aim(b.transform!.position), ...(shield().light > 2 ? { [SHINE]: true } : {}) });
    }
  };

  for (let i = 0; i < 30; i++) tick({});
  // Every nest, nearest first; then every beacon.
  for (let k = 0; k < 4 && !done(); k++) {
    const left = nestsOf(world())
      .filter(rotten)
      .sort((a, b) => flat(at(), a.transform!.position) - flat(at(), b.transform!.position));
    if (!left.length) break;
    rest(85);
    clean(left[0]!);
  }
  rest(60);
  for (const b of beaconsOf(world())) if (!beaconLit(world(), b)) light(b);
  for (let i = 0; i < 120 && !done(); i++) fightStep(null);
  return { ...d, steps, most };
}
