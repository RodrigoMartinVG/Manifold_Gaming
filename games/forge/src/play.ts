import { vec3, type Vec3 } from '@manifold/common';
import { ALT, FIREARMS_ATTACK, loadoutOf } from '@manifold/arms';
import type { PlayerInput } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { FORGE_CARTRIDGE, FORGE_LEVEL_LIST, forgeDone } from './cartridge';
import { FORGE_ARMORY } from './armory';
import { foeOf, foesIn } from './bestiary';
import { cooled } from './brains';
import { pressHeight, pressOf } from './machinery';
import { AIMING, delveOf } from './rules';
import { meltOf } from './slag';

/** How high the eyes are over a character's middle (the mannequin's, where a first-person camera is). */
const EYES = 0.62;

/**
 * A LEVEL OF THE FORGE, PLAYED (the forge's S3): its delver driven as a person would: steering toward points, aiming
 * from its eyes at a point (where to face, and the pitch), firing when its weapon is ready. What it took, by its delve
 * and its loadout; and its inputs, for its reference replay.
 */
export function levelOf(index: number) {
  const d = drive(FORGE_CARTRIDGE, FORGE_LEVEL_LIST[index]!.recipe, {
    done: (s, me) => forgeDone(s.world, me) !== null,
    think: true,
  });
  const { me, at, step, world } = d;
  const h = () => delveOf(me())!;
  const l = () => loadoutOf(me())!;
  const eye = (): Vec3 => vec3.add(at(), [0, EYES, 0]);
  /** The aim at a point from its eyes: where to face (flat), and the pitch (a quarter turn a unit). */
  const aimAt = (to: Vec3): PlayerInput => {
    const v = vec3.sub(to, eye());
    const d = Math.hypot(v[0], v[2]);
    return { face: [v[0] / d, 0, v[2] / d], pitch: (Math.atan2(v[1], d) * 180) / Math.PI / 90 };
  };
  /** Toward (x, z), every step, until within `near`. */
  const toward = (x: number, z: number, near = 0.3, extra: PlayerInput = {}, most = 900) => {
    for (let i = 0; i < most; i++) {
      const p = at();
      const far = Math.hypot(x - p[0], z - p[2]);
      if (far < near) return true;
      step({ move: [(x - p[0]) / far, 0, (z - p[2]) / far], ...extra });
    }
    return false;
  };
  const wait = (n: number, input: PlayerInput = {}) => {
    for (let i = 0; i < n; i++) step(input);
  };
  /** The targets standing, nearest first. */
  const targets = () =>
    [...world().with('health')]
      .filter((e) => e.game?.['forge.target'] && e.health.down < 0)
      .sort((a, b) => vec3.length(vec3.sub(a.transform!.position, at())) - vec3.length(vec3.sub(b.transform!.position, at())));
  /** Fires at a point, `shots` times, as its weapon is ready (the alternate, if asked), aiming at it each step. */
  const fireAt = (to: () => Vec3, shots: number, alt = false) => {
    for (let k = 0, i = 0; k < shots && i < 600; i++) {
      const aim = aimAt(to());
      const ready = world().tick >= l().ready && l().reload < 0;
      step({ ...aim, ...(ready ? { [alt ? ALT : FIREARMS_ATTACK]: true } : {}) });
      if (ready) k++;
      step(aim);
    }
  };
  /**
   * The monsters standing that its eyes see (nothing that does not move between), nearest first, within `reach`; (S5) a
   * turret only while it is open (shut, its armour takes it all: a person waits for it to open).
   */
  const visibleFoes = (reach = 34) =>
    foesIn(world())
      .filter((e) => foeOf(e)!.kind !== 'turret' || e.game?.[AIMING] !== undefined)
      // (S6) Not the slag cooled under the water (it waits: a person leaves it be).
      .filter((e) => !cooled(world(), e, foeOf(e)!.kind))
      .map((e) => ({ e, chest: vec3.add(e.transform!.position, [0, foeOf(e)!.kind === 'crawler' ? 0.1 : 0.25, 0]) as Vec3 }))
      .filter(({ chest }) => {
        const from = eye();
        const to = vec3.sub(chest, from);
        const dist = vec3.length(to);
        if (dist > reach) return false;
        const hit = world().castRay(from, vec3.scale(to, 1 / dist), dist, { skip: me().id, characters: false });
        return !hit || hit.distance > dist - 0.3;
      })
      .sort((a, b) => vec3.length(vec3.sub(a.chest, eye())) - vec3.length(vec3.sub(b.chest, eye())));
  /** (S5) Whether it stands on a belt (in a belt's zone). */
  const onBelt = () => [...world().with('sensor')].some((z) => z.sensor.kind === 'belt' && z.sensor.inside.includes(me().id));
  /**
   * FIGHTS while it sees a monster (or `most` steps): aims at the nearest one's chest every step and fires when its
   * weapon is ready: the scattergun up close (if it has shells), else the riveter (if it has rivets), else the hammer.
   */
  const fight = (most = 900) => {
    const spot = at();
    for (let i = 0; i < most; i++) {
      const seen = visibleFoes();
      if (!seen.length) return i;
      // (S5) On a belt, it holds its place while it fights (still, the belt would carry it under a press).
      const here = at();
      const off = Math.hypot(spot[0] - here[0], spot[2] - here[2]);
      const hold: PlayerInput = onBelt() && off > 0.15 ? { move: [(spot[0] - here[0]) / off, 0, (spot[2] - here[2]) / off] } : {};
      const { chest } = seen[0]!;
      const d = vec3.length(vec3.sub(chest, eye()));
      const shells = (l().ammo.shells ?? 0) + (l().loaded.scattergun ?? 0) + (l().loaded.double ?? 0);
      const rivets = (l().ammo.rivets ?? 0) + (l().loaded.riveter ?? 0);
      const owns = (w: string) => l().owned.includes(w);
      // (S6) The slag (a walker, a nest, a spitter) at a safe distance: a rocket (a walker's blast finishes it).
      const kind = foeOf(seen[0]!.e)!.kind;
      const slag = kind === 'walker' || kind === 'nest' || kind === 'spitter';
      // (S5) The double up close, the rotary between (not hot), the scattergun close, the riveter far, else the hammer.
      const want =
        slag && d > 5 && d < 30 && owns('launcher') && (l().ammo.rockets ?? 0) > 0
          ? 'launcher'
          : d < 6 && owns('double') && shells > 1
            ? 'double'
            : d < 7 && owns('scattergun') && shells > 0
              ? 'scattergun'
              : d < 22 && owns('rotary') && rivets > 20 && !l().hot?.includes('rotary')
                ? 'rotary'
                : rivets > 0
                  ? 'riveter'
                  : owns('scattergun') && shells > 0
                    ? 'scattergun'
                    : 'hammer';
      // (S5) Far, with no rivets: the scattergun's slug (its alternate: one heavy shot, true).
      const slug = want === 'scattergun' && d >= 9;
      const slot = Object.keys(FORGE_ARMORY).indexOf(want) + 1;
      if (l().held !== want) {
        step({ ...hold, ...aimAt(chest), [`arms.slot${slot}`]: true });
        continue;
      }
      // (S5) The rotary held down (it spins while held, and pours once spun).
      if (want === 'rotary') {
        step({ ...hold, ...aimAt(chest), [FIREARMS_ATTACK]: true });
        continue;
      }
      const ready = world().tick >= l().ready && (l().reload < 0 || want === 'scattergun');
      step({ ...hold, ...aimAt(chest), ...(ready ? { [slug ? ALT : FIREARMS_ATTACK]: true } : {}) });
      step({ ...hold, ...aimAt(chest) });
    }
    return most;
  };
  /** Toward (x, z) as `toward` does, stopping to fight whatever it sees on the way; whether it got there. */
  const go = (x: number, z: number, near = 0.3, most = 1200) => {
    const trail: Vec3[] = [];
    for (let i = 0; i < most; i++) {
      if (visibleFoes(26).length) fight();
      const p = at();
      const far = Math.hypot(x - p[0], z - p[2]);
      if (far < near) return true;
      // (S6) Swimming and held where it is (a bank before it): it hops out, the jump held all the way up. (Out of the
      // water, as before: the earlier levels' runs are the same inputs.)
      trail.push([...p]);
      const back = trail.length > 20 ? trail.shift()! : null;
      const stuck = back !== null && Math.hypot(p[0] - back[0], p[2] - back[2]) < 0.3;
      const hop: PlayerInput = me().character!.mode === 'swim' ? { run: true, jump: stuck && i % 30 < 26 } : {};
      step({ move: [(x - p[0]) / far, 0, (z - p[2]) / far], ...hop });
    }
    return false;
  };
  /**
   * (S5) Waits by a press until it is up and has a while before its slam (`clear` steps at least), so that what passes
   * under it now gets through; the press nearest (x, z). Waiting, it holds its place (a belt would carry it under).
   */
  const pressUp = (x: number, z: number, clear = 40) => {
    const press = [...world().with('body')]
      .filter((e) => pressOf(e))
      .sort(
        (a, b) =>
          Math.hypot(a.transform!.position[0] - x, a.transform!.position[2] - z) -
          Math.hypot(b.transform!.position[0] - x, b.transform!.position[2] - z),
      )[0];
    const p = press && pressOf(press);
    if (!p) return;
    const spot = at();
    for (let i = 0; i < 300; i++) {
      const t = world().tick;
      const up = (k: number) => pressHeight(p, t + k) >= p.top - 0.01;
      if (up(0) && up(clear)) return;
      const here = at();
      const off = Math.hypot(spot[0] - here[0], spot[2] - here[2]);
      step(off > 0.1 ? { move: [(spot[0] - here[0]) / off, 0, (spot[2] - here[2]) / off] } : {});
    }
  };
  /**
   * (S6) FINISHES the walkers lying melted within `reach` (they rise again, else): to each one, the hammer in its hands,
   * swung at it where it lies until it is gone.
   */
  const finish = (reach = 14) => {
    for (let n = 0; n < 6; n++) {
      const lying = [...world().with('character')]
        .filter((e) => meltOf(e) && (e.health?.down ?? -1) >= 0)
        .map((e) => ({ e, d: vec3.length(vec3.sub(e.transform!.position, at())) }))
        .filter(({ d }) => d < reach)
        .sort((a, b) => a.d - b.d)[0];
      if (!lying) return;
      const id = lying.e.id;
      const where = () => world().entities.get(id)?.transform?.position;
      for (let i = 0; i < 400 && where(); i++) {
        const p = where()!;
        const here = at();
        const far = Math.hypot(p[0] - here[0], p[2] - here[2]);
        if (l().held !== 'hammer') {
          step({ 'arms.slot1': true });
          continue;
        }
        if (far > 1.3) {
          step({ move: [(p[0] - here[0]) / far, 0, (p[2] - here[2]) / far], ...aimAt([p[0], p[1] - 0.5, p[2]]) });
          continue;
        }
        const ready = world().tick >= l().ready;
        step({ ...aimAt([p[0], p[1] - 0.4, p[2]]), ...(ready ? { [FIREARMS_ATTACK]: true } : {}) });
      }
    }
  };
  /** (S6) Whether it swims (its mode). */
  const swimming = () => me().character!.mode === 'swim';
  /**
   * (S6) SWIMS toward (x, z), hard (as fast as it swims), fighting what it sees; under water if asked (`dive`: crouched,
   * down; else it keeps to the surface, rising if it is under); at the end, if asked, it hops out onto what is there.
   */
  const swim = (x: number, z: number, o: { near?: number; dive?: boolean; out?: boolean; most?: number } = {}): Vec3 => {
    const near = o.near ?? 0.6;
    // (Its steps counted in the world's, fights included: at most `most`.)
    const until = world().tick + (o.most ?? 1500);
    for (let i = 0; world().tick < until; i++) {
      if (!o.dive && visibleFoes(26).length) fight(60);
      const p = at();
      const far = Math.hypot(x - p[0], z - p[2]);
      if (far < near) break;
      // Out of the water onto what it swam to: there.
      if (o.out && i > 10 && !swimming() && me().character!.grounded) break;
      const under = (me().character!.breath ?? 99) < 19.9;
      // Hopping out: the jump held all the way up (let go rising, a jump is short: it would not clear the bank), and let
      // go now and then to hop again if it fell back.
      const hop = o.out && far < 3 && i % 30 < 26;
      step({
        move: [(x - p[0]) / far, 0, (z - p[2]) / far],
        run: true,
        ...(o.dive ? { crouch: true } : under || hop ? { jump: true } : {}),
      });
    }
    return at();
  };
  /** (S6) Presses `use` where it stands, and waits a moment. */
  const use = (then = 20) => {
    step({ use: true });
    wait(then);
  };
  return { ...d, h, l, aimAt, toward, wait, targets, fireAt, eye, visibleFoes, fight, go, pressUp, finish, swimming, swim, use };
}
