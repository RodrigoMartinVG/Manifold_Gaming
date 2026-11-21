import { vec3, type Vec3 } from '@manifold/common';
import { ALT, FIREARMS_ATTACK, loadoutOf } from '@manifold/arms';
import type { PlayerInput } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { FORGE_CARTRIDGE, FORGE_LEVEL_LIST, forgeDone } from './cartridge';
import { FORGE_ARMORY } from './armory';
import { foeOf, foesIn } from './bestiary';
import { delveOf } from './rules';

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
  /** The monsters standing that its eyes see (nothing that does not move between), nearest first, within `reach`. */
  const visibleFoes = (reach = 34) =>
    foesIn(world())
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
  /**
   * FIGHTS while it sees a monster (or `most` steps): aims at the nearest one's chest every step and fires when its
   * weapon is ready: the scattergun up close (if it has shells), else the riveter (if it has rivets), else the hammer.
   */
  const fight = (most = 900) => {
    for (let i = 0; i < most; i++) {
      const seen = visibleFoes();
      if (!seen.length) return i;
      const { chest } = seen[0]!;
      const d = vec3.length(vec3.sub(chest, eye()));
      const shells = (l().ammo.shells ?? 0) + (l().loaded.scattergun ?? 0);
      const rivets = (l().ammo.rivets ?? 0) + (l().loaded.riveter ?? 0);
      const want = d < 7 && l().owned.includes('scattergun') && shells > 0 ? 'scattergun' : rivets > 0 ? 'riveter' : 'hammer';
      const slot = Object.keys(FORGE_ARMORY).indexOf(want) + 1;
      if (l().held !== want) {
        step({ ...aimAt(chest), [`arms.slot${slot}`]: true });
        continue;
      }
      const ready = world().tick >= l().ready && (l().reload < 0 || want === 'scattergun');
      step({ ...aimAt(chest), ...(ready ? { [FIREARMS_ATTACK]: true } : {}) });
      step(aimAt(chest));
    }
    return most;
  };
  /** Toward (x, z) as `toward` does, stopping to fight whatever it sees on the way; whether it got there. */
  const go = (x: number, z: number, near = 0.3, most = 1200) => {
    for (let i = 0; i < most; i++) {
      if (visibleFoes(26).length) fight();
      const p = at();
      const far = Math.hypot(x - p[0], z - p[2]);
      if (far < near) return true;
      step({ move: [(x - p[0]) / far, 0, (z - p[2]) / far] });
    }
    return false;
  };
  return { ...d, h, l, aimAt, toward, wait, targets, fireAt, eye, visibleFoes, fight, go };
}
