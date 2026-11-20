import { sinCosDegrees, vec3, type Vec3 } from '@manifold/common';
import { component, isDown, setComponent, STEP, type Entity, type InputAction, type System, type World } from '@manifold/core';

/**
 * THE SHIELD'S LIGHT (the forest's F5, decision 0032: "the shield's light: a beam that reveals, freezes, lights, cleans";
 * born as a module, decision 0036): while a character holds its shield up (`forest.shine`), a cone of rays leaves it
 * along where it looks. What the rays meet:
 *
 * - **the Rot** (`forest.rot`, on a stone, a wolf): cleaned, its amount falling by `clean` a second under `full` of the
 *   cone's rays or more, a part of that under fewer (one ray, half), and at 0 it is purified: the shadow leaves it
 *   (nothing is killed, 0032);
 * - **a mirror** (`forest.mirror`): the ray goes on reflected, d ← d − 2 (d · n) n, as many as `bounces` times;
 * - **a crystal** (`forest.crystal`): lit, its signal on while the beam is on it (a door, a lift: the signals of 3c).
 *
 * The rays are the world's (`castRay`), their directions the engine's trigonometry (`sinCosDegrees`): the same in every
 * browser. A system of the forest's library, put after the light and before the signals (it sets the crystals'
 * signals for this step), which a game declares (`Cartridge.systems`).
 */
export const SHIELD = 'forest.shield';

/**
 * THE VERSION OF THE LIGHT'S RULES AND THE CREATURES' (decision 0033's parts): the beam, its components, the bites.
 * A game that uses them names it in its `versions`; it goes up when they change what a replay gives.
 *
 *   1  the forest's F5: the shield's light, mirrors, crystals, the Rot; the wolves' bites
 */
export const FOREST_LIGHT_VERSION = { 'forest.light': 1 } as const;
export const ROT = 'forest.rot';
export const MIRROR = 'forest.mirror';
export const CRYSTAL = 'forest.crystal';
export const SHINE = 'forest.shine';

/**
 * The beam's reach (m), the cone's half-angle (degrees), its tilt down (degrees), its rays, its bounces, how fast it
 * cleans (amount a second) and under how many rays at once it cleans that fast (a wolf, 0.8 m across, takes one ray
 * at 10 m and two at 5: the full speed must not need the whole cone on something small).
 */
export const BEAM = { range: 14, half: 9, tilt: 5, rays: 9, bounces: 2, clean: 1, full: 2 } as const;

/**
 * A character's shield: whether its light is up at this step (the view draws it), and how much light it holds (`light`,
 * of `most`) and spends a second while up (`drain`: 0, it never runs out). What fills it again, and what it costs to be
 * bitten, is a game's (decision 0032: in the spring the light is life, weapon and key).
 */
export type Shield = { on: boolean; light: number; most: number; drain: number };
/** The Rot on something: how much of it is left (1: all), whether it was purified, and whether its game said so. */
export type Rot = { amount: number; purified: boolean; told: boolean };
/** A crystal: the signal its light turns on, and whether the beam is on it. */
export type Crystal = { signal: string; lit: boolean };

/** The input that holds the shield up (a game declares it among its actions). */
export const SHINE_INPUT: InputAction = {
  name: SHINE,
  kind: 'button',
  description: 'the shield held up: its light, a beam that cleans the Rot, is reflected by mirrors and lights crystals',
};

/** The cone's rays from where `e` looks: the middle one, and a ring of the rest at the half-angle, all tilted down. */
function raysOf(facing: Vec3): Vec3[] {
  const up: Vec3 = [0, 1, 0];
  const [ts, tc] = sinCosDegrees(-BEAM.tilt);
  const dir = vec3.normalize(vec3.add(vec3.scale(facing, tc), vec3.scale(up, ts)));
  const right = vec3.normalize(vec3.cross(dir, up));
  const upward = vec3.cross(right, dir);
  const [hs, hc] = sinCosDegrees(BEAM.half);
  const out: Vec3[] = [dir];
  for (let k = 0; k < BEAM.rays - 1; k++) {
    const [s, c] = sinCosDegrees((360 * k) / (BEAM.rays - 1));
    out.push(
      vec3.normalize(vec3.add(vec3.scale(dir, hc), vec3.scale(vec3.add(vec3.scale(right, c), vec3.scale(upward, s)), hs))),
    );
  }
  return out;
}

/** What the beam of `e` meets this step: how many rays each Rot was struck by, and the crystals lit. */
export function shine(world: World, e: Entity): { rot: Map<number, number>; lit: Set<number> } {
  const rot = new Map<number, number>();
  const lit = new Set<number>();
  const c = e.character;
  if (!c || !e.transform) return { rot, lit };
  const from = vec3.add(vec3.add(e.transform.position, [0, 0.3, 0]), vec3.scale(c.facing, 0.35));
  for (const ray of raysOf(c.facing)) {
    let at = from;
    let d = ray;
    let left: number = BEAM.range;
    for (let bounce = 0; bounce <= BEAM.bounces && left > 0; bounce++) {
      // (Riding, its mount is not in its light's way.)
      const hit = world.castRay(at, d, left, { skip: e.id, ...(c.riding ? { besides: c.riding.mount } : {}) });
      if (!hit) break;
      const other = world.entities.get(hit.entity);
      if (!other) break;
      if (component<Rot>(other, ROT)) rot.set(other.id, (rot.get(other.id) ?? 0) + 1);
      if (component<Crystal>(other, CRYSTAL)) lit.add(other.id);
      if (!component(other, MIRROR)) break;
      // Reflected: on along d − 2 (d · n) n, from a hair off the mirror.
      d = vec3.sub(d, vec3.scale(hit.normal, 2 * vec3.dot(d, hit.normal)));
      at = vec3.add(hit.point, vec3.scale(hit.normal, 0.01));
      left -= hit.distance;
    }
  }
  return { rot, lit };
}

/** THE BEAM'S SYSTEM: every shield's light, what it cleans, the crystals it lights and their signals. */
export const BEAM_SYSTEM: System = {
  name: 'forest.beam',
  after: 'light',
  run(world) {
    const lit = new Set<number>();
    const struck = new Map<number, number>();
    for (const e of world.with('character')) {
      const shield = component<Shield>(e, SHIELD);
      if (!shield) continue;
      shield.on = isDown(world.inputs.get(e.character.player) ?? {}, SHINE) && (e.health?.down ?? -1) < 0 && shield.light > 0;
      if (!shield.on) continue;
      shield.light = Math.max(0, shield.light - shield.drain * STEP);
      const met = shine(world, e);
      for (const [id, n] of met.rot) struck.set(id, (struck.get(id) ?? 0) + n);
      for (const id of met.lit) lit.add(id);
    }
    for (const [id, n] of struck) {
      const r = component<Rot>(world.entities.get(id)!, ROT)!;
      if (r.purified) continue;
      r.amount = Math.max(0, r.amount - BEAM.clean * STEP * Math.min(1, n / BEAM.full));
      if (r.amount === 0) r.purified = true;
    }
    for (const e of world.entities.values()) {
      const crystal = component<Crystal>(e, CRYSTAL);
      if (!crystal) continue;
      crystal.lit = lit.has(e.id);
      const wire = world.signals.find((s) => s.name === crystal.signal);
      if (wire?.op === 'input') world.setSignal(crystal.signal, crystal.lit ? 1 : 0);
    }
  },
};

/**
 * WHAT A LEVEL SAYS ITS THINGS ARE FOR, AS THE BEAM'S COMPONENTS (decision 0024's affordances, a game's own words): a
 * line that `affords forest.mirror` reflects the beam, `forest.crystal` is lit by it and turns on the signal of its
 * own name (an input signal the level declares: `signal <name>`), `forest.rot` has the Rot on it. Called once its
 * level is built.
 */
export function beamPieces(world: World) {
  for (const e of world.entities.values()) {
    const a = e.affords;
    if (!a) continue;
    if (a.includes(MIRROR)) setComponent(e, MIRROR, {});
    if (a.includes(CRYSTAL)) setComponent(e, CRYSTAL, { signal: e.name ?? '', lit: false } satisfies Crystal);
    if (a.includes(ROT)) setComponent(e, ROT, { amount: 1, purified: false, told: false } satisfies Rot);
  }
}

/** A knight's shield, its light full: `most`, spending `drain` a second while up. */
export const shieldOf = (most: number, drain: number): Shield => ({ on: false, light: most, most, drain });

/**
 * HOW FAR A CHARACTER IS NOTICED (the spring's design: how lit and loud the knight is, always on screen): `lit`, 1
 * with its shield's light up, else 0; `loud`, how fast it goes against its run (half of it crouched; riding, its
 * mount's, given the world); `reach`, the meters at which a creature notices it, `PRESENCE.quiet` plus `lit` and
 * `loud` each their part. What the creatures' brains read and the game's HUD shows.
 */
export const PRESENCE = { quiet: 5, lit: 12, loud: 6 } as const;
export function presence(e: Entity, world?: World): { lit: number; loud: number; reach: number } {
  const c = e.character;
  if (!c || !e.transform) return { lit: 0, loud: 0, reach: 0 };
  const lit = component<Shield>(e, SHIELD)?.on ? 1 : 0;
  // (The forest's F6) Riding, as loud as its mount goes.
  const mount = c.riding && world ? world.entities.get(c.riding.mount)?.character : undefined;
  const v = (mount ?? c).velocity;
  const speed = Math.sqrt(v[0] * v[0] + v[2] * v[2]);
  const run = (mount ?? c).movement.walk.run;
  const loud = Math.min(1, speed / run) * (c.mode === 'crouch' ? 0.5 : 1);
  return { lit, loud, reach: PRESENCE.quiet + PRESENCE.lit * lit + PRESENCE.loud * loud };
}
