import { quat, vec3, type Vec3 } from '@manifold/common';
import { component, setComponent, STEP, type Entity, type World } from '@manifold/core';

/**
 * THE WORKSHOPS' MACHINERY (the forge's S5b, decision 0038: "crushers, conveyors, glass, steam"; and the foundry's metal),
 * each where its zone is, its time the world's step (so the same in every copy, and in a replay):
 *
 *   - **a press** (`press`: its zone the column it comes down in; `period`, `phase` in steps): its head, a kinematic block
 *     as wide as the zone, rises, waits up, hisses (`forge.press`, the tell), slams down in a fifth of a second, holds,
 *     and rises again. Coming down, what has health under it is crushed.
 *   - **steam** (`steam`: `period`, `on`, `phase`): hissing first (`forge.hiss`), then blowing for `on` steps of each
 *     `period`; what has health in it is scalded while it blows.
 *   - **a belt** (`belt`: `speed`, m/s, along where its zone looks): who stands on it is carried (the engine's `carry`).
 *   - **glass** (`glass`: the pane, its zone's box): a pane that stops what goes through it and is seen through, and
 *     breaks at a shot (the presentation's shards, `forge.glass` heard).
 *   - **molten metal** (`molten`): what has health in it burns, fast.
 *   - **a drawbridge** (`bridge`: its zone the place it lowers to; `side` its hinge, 1 at its −x end, 2 +x, 3 −z, 4 +z;
 *     `seconds`): stowed standing up on its hinge, it lowers when the signal of its zone's name is on (the engine's door
 *     mechanism, turning it a quarter about its hinge: heard as it starts).
 *
 * The press's head and the glass are the world's bodies; their state plain data in their components.
 */
export const MACHINERY_ZONES = {
  press: { period: 1, phase: 1 },
  steam: { period: 1, on: 1, phase: 1 },
  belt: { speed: 1 },
  glass: {},
  molten: {},
  bridge: { side: 1, seconds: 1 },
} as const;

/**
 * A press's rhythm: its slam (steps), how long it holds down, the share of its period it rises in, how long before its
 * slam it hisses; its head's half width and thickness (m: its model's, `art/foundry.py`, so a press's zone is that wide);
 * what it does to what it catches. Steam's scald, every `every` steps; molten
 * metal's burn, the same.
 */
export const PRESS = { slam: 12, hold: 24, rise: 0.35, hiss: 30, half: 1.2, thick: 0.6, damage: 400 } as const;
export const STEAM = { every: 10, damage: 6, hiss: 20 } as const;
export const MOLTEN = { every: 6, damage: 15 } as const;
export const GLASS = { health: 8, color: 0x9fc4d8, opacity: 0.32 } as const;

type Press = { zone: number; top: number; bottom: number; period: number; phase: number };
const PRESS_KEY = 'forge.press';
const GLASS_KEY = 'forge.glass';
export const pressOf = (e: Entity) => component<Press>(e, PRESS_KEY);

/** Where a press's head is (its middle's height) at a step: its cycle, from its rise. */
export function pressHeight(p: Press, tick: number): number {
  const t = (((tick + p.phase) % p.period) + p.period) % p.period;
  const rise = Math.floor(p.period * PRESS.rise);
  const slamAt = p.period - PRESS.slam - PRESS.hold;
  const span = p.top - p.bottom;
  if (t < rise) return p.bottom + (span * t) / rise;
  if (t < slamAt) return p.top;
  if (t < slamAt + PRESS.slam) {
    const u = (t - slamAt) / PRESS.slam;
    return p.top - span * u * u;
  }
  return p.bottom;
}

/** Whether a press is coming down or down (from its slam to its rise): what is under it then is crushed. */
const slamming = (p: Press, tick: number) => {
  const t = (((tick + p.phase) % p.period) + p.period) % p.period;
  return t >= p.period - PRESS.slam - PRESS.hold;
};

/** The machinery of a level, made where its zones are (after its level is built): the presses' heads and the panes. */
export function buildMachinery(world: World) {
  for (const zone of [...world.with('sensor')]) {
    const { kind, half, params } = zone.sensor;
    const at = zone.transform!.position;
    if (kind === 'press') {
      if (half[0] !== PRESS.half || half[2] !== PRESS.half)
        throw new Error(`a press's zone is ${PRESS.half * 2} m square (its half ${PRESS.half} along x and z), as its head is`);
      const p: Press = {
        zone: zone.id,
        top: at[1] + half[1] - PRESS.thick / 2,
        bottom: at[1] - half[1] + PRESS.thick / 2 + 0.05,
        period: Math.max(PRESS.slam + PRESS.hold + 30, params.period?.[0] ?? 180),
        phase: params.phase?.[0] ?? 0,
      };
      const head = world.createEntity({
        transform: { position: [at[0], pressHeight(p, world.tick), at[2]], rotation: quat.identity() },
        body: { type: 'kinematic', shape: { kind: 'box', halfExtents: [half[0], PRESS.thick / 2, half[2]] }, material: 'metal' },
        appearance: { shape: 'box', size: [half[0] * 2, PRESS.thick, half[2] * 2], color: 0x4a4e54, model: 'forge.press' },
      });
      setComponent(head, PRESS_KEY, p);
    }
    if (kind === 'bridge') {
      if (!zone.name) throw new Error('a bridge follows the signal of its zone’s name: it needs one (`name …`)');
      // Its hinge on its top edge at its `side`'s end; stowed turned a quarter up about it (its far end over its hinge).
      const side = params.side?.[0] ?? 1;
      const [hx, hy, hz] = half;
      const hinge: Vec3 =
        side === 1
          ? [at[0] - hx, at[1] + hy, at[2]]
          : side === 2
            ? [at[0] + hx, at[1] + hy, at[2]]
            : side === 3
              ? [at[0], at[1] + hy, at[2] - hz]
              : [at[0], at[1] + hy, at[2] + hz];
      const axis: Vec3 = side <= 2 ? [0, 0, 1] : [1, 0, 0];
      const stow = side === 1 || side === 4 ? 90 : -90;
      const up = quat.fromDegrees(axis, stow);
      world.createEntity({
        transform: { position: vec3.add(hinge, quat.rotate(up, vec3.sub(at, hinge))), rotation: up },
        body: { type: 'kinematic', shape: { kind: 'box', halfExtents: [...half] }, material: 'metal' },
        appearance: { shape: 'box', size: vec3.scale(half, 2), color: 0x5a5f63 },
        mechanism: { signal: zone.name, seconds: params.seconds?.[0] ?? 3, door: { hinge, axis, degrees: -stow } },
      });
    }
    if (kind === 'glass') {
      const pane = world.createEntity({
        transform: { position: [...at], rotation: [...zone.transform!.rotation] },
        body: { type: 'fixed', shape: { kind: 'box', halfExtents: [...half] }, material: 'glass' },
        appearance: { shape: 'box', size: vec3.scale(half, 2), color: GLASS.color, opacity: GLASS.opacity },
        health: { most: GLASS.health },
      });
      setComponent(pane, GLASS_KEY, { zone: zone.id });
    }
  }
}

/** Hurts what has health among those in a zone (by `from`: nobody's), of `kind`. */
function hurtIn(world: World, zone: Entity, damage: number, kind: string, below = Infinity) {
  for (const id of [...zone.sensor!.inside]) {
    const e = world.entities.get(id);
    if (!e?.health || e.health.down >= 0 || !e.transform || e.transform.position[1] >= below) continue;
    world.hurt(id, damage, { from: null, kind });
  }
}

/** THE MACHINERY'S STEP: the presses moved and crushing, steam hissing and blowing, belts carrying, metal burning, panes broken. */
export function machinery(world: World) {
  const tick = world.tick;
  for (const e of [...world.with('body')]) {
    const p = pressOf(e);
    if (!p || !e.transform) continue;
    // To where its cycle has it at the next step (its place a function of the step: it never drifts).
    e.body.linearVelocity = [0, (pressHeight(p, tick + 1) - e.transform.position[1]) / STEP, 0];
    const t = (((tick + p.phase) % p.period) + p.period) % p.period;
    if (t === p.period - PRESS.slam - PRESS.hold - PRESS.hiss) sound(world, e, 'forge.press', 18);
    const zone = world.entities.get(p.zone);
    // Coming down: what is under its head, and lower than a body's height over the floor, is crushed.
    if (zone?.sensor && slamming(p, tick)) {
      const underside = e.transform.position[1] - PRESS.thick / 2;
      if (underside < p.bottom - PRESS.thick / 2 + 1.8) hurtIn(world, zone, PRESS.damage, 'press', underside);
    }
  }
  for (const zone of world.with('sensor')) {
    const { kind, params } = zone.sensor;
    if (kind === 'steam') {
      const period = Math.max(2, params.period?.[0] ?? 120);
      const t = (tick + (params.phase?.[0] ?? 0)) % period;
      const on = params.on?.[0] ?? 40;
      if (t === period - STEAM.hiss) sound(world, zone, 'forge.hiss', 14);
      if (t < on && t % STEAM.every === 0) hurtIn(world, zone, STEAM.damage, 'steam');
    } else if (kind === 'belt') {
      const way = quat.rotate(zone.transform!.rotation, [0, 0, -1]);
      const v: Vec3 = vec3.scale(way, params.speed?.[0] ?? 1);
      for (const id of zone.sensor.inside) {
        const c = world.entities.get(id)?.character;
        if (c?.grounded) c.carry = vec3.add(c.carry, v);
      }
    } else if (kind === 'molten' && tick % MOLTEN.every === 0) hurtIn(world, zone, MOLTEN.damage, 'molten');
  }
  // A pane broken: in shards, heard, gone.
  for (const e of [...world.with('health')]) {
    if (e.health.down < 0 || !component(e, GLASS_KEY) || !e.transform) continue;
    world.emit({ type: 'broke', entity: e.id, at: [...e.transform.position], by: e.id, energy: 15, seed: tick * 7 + e.id });
    sound(world, e, 'forge.glass', 20);
    world.removeEntity(e.id);
  }
}

function sound(world: World, e: Entity, name: `${string}.${string}`, radius: number) {
  world.emit({
    type: 'sound',
    sound: name,
    source: e.id,
    at: [...e.transform!.position],
    surface: null,
    speed: 0,
    energy: 1,
    radius,
  });
}
