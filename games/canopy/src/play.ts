import type { Vec3 } from '@manifold/common';
import { drive } from '@manifold/shell/drive';
import { CANOPY_CARTRIDGE, canopyDone } from './cartridge';
import { CANOPY_LEVELS } from './levels';

/**
 * A LEVEL OF THE CANOPY, PLAYED (the forest's F4d): as a player does, from what the level says. Up a pillar if it
 * starts on the ground (pushing into its bark until over its top, then onto the crown beside it); then crown to crown:
 * to the edge facing the liana, a run and a held jump to its line, pumped (pushing the way it swings) until it is
 * higher than the next crown and going towards it, let go, steered onto the crown. Or, where no liana hangs from a
 * crown towards the next, a glide: a run off the edge and the jump held, steering towards it, let go over it.
 */
export function playCanopy(id: string) {
  const level = CANOPY_LEVELS[id]!;
  const d = drive(CANOPY_CARTRIDGE, `canopy.level ${id}`, { done: (s, me) => canopyDone(s.world, me) !== null });
  const { at, step, done, me } = d;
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
  const way = (from: readonly number[], to: readonly number[]): Vec3 => {
    const d = flat(from, to);
    return d < 1e-6 ? [0, 0, 0] : [(to[0]! - from[0]!) / d, 0, (to[2]! - from[2]!) / d];
  };
  /** Steering towards (x, z), running, until within `near` m or `limit` steps. */
  const toward = (p: readonly number[], near: number, limit = 1200, run = true) => {
    for (let i = 0; i < limit && !done(); i++) {
      if (flat(at(), p) < near) return true;
      tick({ move: way(at(), p), ...(run ? { run: true } : {}) });
    }
    return flat(at(), p) < near;
  };
  for (let i = 0; i < 30; i++) tick({});
  const crowns = level.kits.filter((k) => k.piece === 'crown').map((k) => k.center);
  const pillar = level.kits.find((k) => k.piece === 'pillar')?.center;
  const lianas = level.sensors.filter((s) => s.kind === 'liana').map((s) => s.center);
  // Up the pillar, onto the first crown.
  if (pillar) {
    const first = crowns[0]!;
    const into = way(pillar, first);
    toward([pillar[0] - into[0] * 1.9, 0, pillar[2] - into[2] * 1.9], 0.3);
    for (let i = 0; i < 1500 && at()[1] < pillar[1] + 0.5; i++) tick({ move: way(at(), pillar) });
    toward(first, 1.5, 600, false);
  }
  for (let k = 1; k < crowns.length && !done(); k++) {
    const [from, to] = [crowns[k - 1]!, crowns[k]!];
    const dir = way(from, to);
    const liana = lianas.find((l) => flat(l, from) < 11 && (l[0] - from[0]) * dir[0] + (l[2] - from[2]) * dir[2] > 0);
    // Back from the edge for a run, then to the edge and off it.
    toward([from[0] - dir[0] * 2, 0, from[2] - dir[2] * 2], 0.4, 400, false);
    for (let i = 0; i < 40; i++) tick({ move: dir, run: true });
    if (liana) {
      for (let i = 0; i < 300 && !me().character!.swing && !done(); i++) tick({ move: dir, run: true, jump: true });
      for (let i = 0; i < 1500 && me().character!.swing && !done(); i++) {
        const sw = me().character!.swing!;
        const ahead = (at()[0] - liana[0]) * dir[0] + (at()[2] - liana[2]) * dir[2];
        const forward = sw.velocity[0] * dir[0] + sw.velocity[2] * dir[2];
        if (forward > 2 && ahead > 2 && at()[1] > to[1] + 0.5 && sw.velocity[1] > -1) tick({ jump: true, move: dir });
        else tick({ move: forward >= 0 ? dir : [-dir[0], 0, -dir[2]] });
      }
    } else
      for (let i = 0; i < 400 && !done(); i++) {
        // (The forest's F10d) Over the crown, the glide let go, to drop onto it: where the air holds a glider up, it
        // went on 7 m over the next crown, and past it.
        const over = flat(at(), to) < 3 && at()[1] > to[1] + 1.5;
        tick({ move: way(at(), to), run: true, ...(over ? {} : { jump: true }) });
        if (i > 10 && me().character!.grounded) break;
      }
    // Onto the next crown.
    toward(to, 1, 600);
  }
  for (let i = 0; i < 60 && !done(); i++) tick({});
  return { ...d, steps, most };
}
