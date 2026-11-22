import { quat, vec3, type Quat, type Vec3 } from '@manifold/common';
import {
  aimOf,
  castHit,
  component,
  countOf,
  eyeHeightOf,
  isDown,
  MOST_BACK,
  NO_INPUT,
  pressed,
  shotDice,
  spread,
  upAt,
  type Entity,
  type Event,
  type InputAction,
  type World,
} from '@manifold/core';

/**
 * FIREARMS FROM TABLES (the forge's S3, decision 0038: "arms 2", mechanism and policy): how a weapon fires is one of a
 * few mechanisms the library gives, and its numbers are the game's (an `Armory`, a table by name). Beside the arms of
 * phase 5 (`weapons.ts`, the wall's and the fortress's, untouched: their replays keep every bit), for the games that
 * give their weapons as data. Every weapon has its fire and, if it says so, an **alternate fire** (Unreal's lesson: a
 * second job, or the same at another cost):
 *
 *   - `hitscan`: rays at once from the eyes, `pellets` of them within `spread` degrees, `damage` each, to `reach`; a
 *     `burst` fires so many, `gap` steps apart, for one press;
 *   - `melee`: a ball of `radius` swept from the eyes to `reach`, hurting the first it meets;
 *   - `slam`: held, it charges (`charge` steps to full); let go, everything within `radius` in front is hurt and thrown,
 *     `least` of it with no charge at all;
 *   - (the forge's S5) `projectile`: one the engine flies (its projectiles' phase), from the eyes at `speed`, `radius`
 *     wide, `damage` to what it strikes first, for `life` steps; slow enough, it can be stepped out of. (S6) It may blow
 *     where it strikes (`blast`: a rocket), bounce off what has no health and burst at its fuse (`bounce`, `fuse`: a
 *     grenade), be lobbed (`lift`).
 *
 * (The forge's S5) And a weapon that must **spin** first (a rotary: `spin`, steps from still to full and back; it fires
 * only at full, and its alternate button spins it without firing, ready), and one that **heats** (`heat`: each shot adds,
 * every step cools; at its most it is hot and fires no more until it has cooled to `back`).
 *
 * And what a weapon is carried with: its ammunition (`ammo`, a kind the game names; none, a melee's), a magazine it
 * reloads from what is carried (`holds`, `steps`), or loads one by one (`oneByOne`: a shotgun's shells, a reload a shot
 * stops), the steps it takes to raise it. The page sees the world's events: `fired` (its kind the weapon's name, `:alt`
 * for the alternate), `shot` (each ray), sounds.
 */
export type Fire =
  | {
      readonly kind: 'hitscan';
      readonly damage: number;
      readonly reach: number;
      readonly spread: number;
      readonly pellets?: number;
      readonly burst?: number;
      readonly gap?: number;
    }
  | { readonly kind: 'melee'; readonly damage: number; readonly reach: number; readonly radius: number }
  | {
      readonly kind: 'slam';
      readonly damage: number;
      readonly radius: number;
      readonly strength: number;
      readonly charge: number;
      readonly least: number;
    }
  | {
      readonly kind: 'projectile';
      readonly damage: number;
      readonly speed: number;
      readonly radius: number;
      readonly life: number;
      readonly gravity?: boolean;
      /**
       * How it is drawn while it flies (a sphere): its color and its size (m); (the forge's S6) or a model of the game's,
       * its nose along its way (a rocket).
       */
      readonly look?: { readonly color: number; readonly size: number; readonly model?: string };
      /** (The forge's S6) Thrown a little up besides (m/s, along the up where it is fired): a grenade's lob. */
      readonly lift?: number;
      /**
       * (The forge's S6) Where it strikes (or bursts), a blast: all within `radius` thrown (`strength` at its middle) and
       * hurt by their share of `damage`, its maker too (a rocket's jump), unless something that does not move shelters.
       */
      readonly blast?: { readonly radius: number; readonly strength: number; readonly damage: number };
      /** (The forge's S6) It bounces off what has no health (the engine's `bounce`: shares of its speed kept). */
      readonly bounce?: { readonly normal: number; readonly along: number };
      /** (The forge's S6) It bursts when its `life` is out (a grenade's fuse), not gone silently. */
      readonly fuse?: boolean;
    };

/** A fire and its rhythm: the steps before the next, and what it spends of the weapon's ammunition (1, if not said). */
export type Firing = Fire & { readonly every: number; readonly spends?: number };

export interface Firearm {
  readonly ammo: string | null;
  readonly magazine?: { readonly holds: number; readonly steps: number; readonly oneByOne?: boolean };
  readonly fire: Firing;
  readonly alt?: Firing;
  /** Steps to raise it into the hands. */
  readonly raise: number;
  /** Fires while the button is held, not once a press. */
  readonly auto?: boolean;
  /** (S5) Spun up before it fires: steps from still to full spin (`up`) and from full to still (`down`). */
  readonly spin?: { readonly up: number; readonly down: number };
  /** (S5) It heats: `per` a shot, `cool` less a step; at `most` it is hot, until it has cooled to `back`. */
  readonly heat?: { readonly per: number; readonly cool: number; readonly most: number; readonly back: number };
}

/** A game's weapons, by name, in the order of its slots (1, 2, 3…). */
export type Armory = Readonly<Record<string, Firearm>>;

/** WHAT A CHARACTER CARRIES (a game's component, plain data): its weapons, its ammunition, what each holds loaded. */
export type Loadout = {
  /** The weapon in its hands (its name; '' none). */
  held: string;
  /** The one it held before (`arms.last` goes back to it). */
  last: string;
  owned: string[];
  ammo: Record<string, number>;
  loaded: Record<string, number>;
  /** The step it may fire again from. */
  ready: number;
  /** The step its reload (or its next shell) is in; −1, none under way. */
  reload: number;
  /** A burst under way: shots left (0, none), the step of the next, whether it is the alternate's. */
  burst: number;
  burstNext: number;
  burstAlt: boolean;
  /** The step a slam began charging; −1, none. */
  charge: number;
  /** (S5) How far the weapon in its hands has spun up (steps of its `spin.up`); absent until one that spins is held. */
  spin?: number;
  /** (S5) Each weapon's heat, and those hot (they fire no more until cooled to their `back`); absent until one heats. */
  heat?: Record<string, number>;
  hot?: string[];
};
export const LOADOUT = 'arms.loadout';
export const loadoutOf = (e: Entity) => component<Loadout>(e, LOADOUT);

/** The alternate fire's button; the last weapon's; a reload's is `arms.reload` (shared with phase 5's). */
export const ALT = 'arms.alt';
export const LAST = 'arms.last';
export const FIREARMS_RELOAD = 'arms.reload';
export const FIREARMS_ATTACK = 'arms.attack';

/** The inputs a game with firearms declares: fire, the alternate, reload, the last weapon, and a slot for each weapon. */
export function firearmsInputs(armory: Armory): InputAction[] {
  return [
    { name: FIREARMS_ATTACK, kind: 'button', description: 'the weapon in the hands fires (the forge’s S3)' },
    { name: ALT, kind: 'button', description: 'the weapon in the hands fires its other way: its alternate fire' },
    { name: FIREARMS_RELOAD, kind: 'button', description: 'the weapon in the hands is reloaded from what is carried' },
    { name: LAST, kind: 'button', description: 'back to the weapon held before' },
    ...Object.keys(armory).map((_, k) => ({
      name: `arms.slot${k + 1}`,
      kind: 'button' as const,
      description: `the ${k + 1}th weapon of the armory, if carried`,
    })),
  ];
}

/** A loadout with these weapons (each loaded, its magazine full), these ammunitions, the first in its hands. */
export function loadout(armory: Armory, owned: readonly string[], ammo: Record<string, number>): Loadout {
  const l: Loadout = {
    held: owned[0] ?? '',
    last: '',
    owned: [],
    ammo: { ...ammo },
    loaded: {},
    ready: 0,
    reload: -1,
    burst: 0,
    burstNext: 0,
    burstAlt: false,
    charge: -1,
  };
  for (const name of owned) giveFirearm(l, armory, name, 0);
  l.held = owned[0] ?? '';
  return l;
}

/** A weapon taken: kept (in the hands, if it is new), its magazine filled, and `ammo` more of what it fires. */
export function giveFirearm(l: Loadout, armory: Armory, name: string, ammo: number, tick = 0): boolean {
  const gun = armory[name];
  if (!gun) throw new Error(`no weapon "${name}" in the armory (${Object.keys(armory).join(', ')})`);
  const fresh = !l.owned.includes(name);
  if (fresh) {
    // In the armory's order: its slot is its place there.
    l.owned = Object.keys(armory).filter((n) => n === name || l.owned.includes(n));
    if (l.held) l.last = l.held;
    l.held = name;
    l.ready = Math.max(l.ready, tick + gun.raise);
    l.reload = -1;
    l.burst = 0;
    l.charge = -1;
    if (gun.magazine) l.loaded[name] = gun.magazine.holds;
  }
  if (gun.ammo) l.ammo[gun.ammo] = (l.ammo[gun.ammo] ?? 0) + ammo;
  return fresh;
}

/** What one shot of a weapon may be fired from: its magazine, or what is carried. */
const roundsOf = (l: Loadout, armory: Armory, name: string) => {
  const gun = armory[name];
  if (!gun || !gun.ammo) return Infinity;
  return gun.magazine ? (l.loaded[name] ?? 0) : (l.ammo[gun.ammo] ?? 0);
};

/** How far a reload is heard (m), and a dry click. */
const RELOAD_HEARD = 10;

/**
 * THE FIREARMS' STEP (a game puts it among its systems with its armory: `(world, events) => firearms(world, events,
 * ARMORY)`): for every character with a loadout, on its feet, what its player asks of it: a slot or the last weapon
 * (raised in its steps), a reload (a magazine's, or shell by shell), a burst under way, a slam charging, a shot.
 */
export function firearms(world: World, events: readonly Event[], armory: Armory) {
  blasts(world, events, armory);
  for (const e of world.with('character')) {
    const l = loadoutOf(e);
    const c = e.character;
    if (!l || !e.transform || (e.health?.down ?? -1) >= 0) continue;
    const input = world.inputs.get(c.player) ?? NO_INPUT;
    const up = upAt(world, e.transform.position);
    const eye = vec3.add(e.transform.position, vec3.scale(up, e.body ? eyeHeightOf(c, e.body) : 0.62));
    const sound = (name: `${string}.${string}`, energy = 0, radius = RELOAD_HEARD) =>
      world.emit({ type: 'sound', sound: name, source: e.id, at: [...eye], surface: null, speed: 0, energy, radius });
    const raise = (name: string) => {
      if (name === l.held || !l.owned.includes(name)) return;
      l.last = l.held;
      l.held = name;
      l.ready = Math.max(l.ready, world.tick + (armory[name]?.raise ?? 0));
      l.reload = -1;
      l.burst = 0;
      l.charge = -1;
      if (l.spin !== undefined) l.spin = 0;
      sound('arms.raise', 0, 6);
    };
    Object.keys(armory).forEach((name, k) => {
      if (pressed(world, c.player, `arms.slot${k + 1}`)) raise(name);
    });
    if (pressed(world, c.player, LAST) && l.last) raise(l.last);
    // (S5) What heats cools, whatever is in the hands; a hot one cooled to its `back` fires again.
    if (l.heat)
      for (const name of Object.keys(l.heat)) {
        const h = armory[name]?.heat;
        if (!h) continue;
        l.heat[name] = Math.max(0, l.heat[name]! - h.cool);
        if (l.hot?.includes(name) && l.heat[name]! <= h.back) l.hot = l.hot.filter((n) => n !== name);
      }
    const gun = armory[l.held];
    if (!gun) continue;
    // (S5) Spinning up while its fire or its alternate is held, down while neither is (its shots' rhythm aside).
    if (gun.spin) {
      const asked = isDown(input, FIREARMS_ATTACK) || isDown(input, ALT);
      const was = l.spin ?? 0;
      l.spin = asked ? Math.min(gun.spin.up, was + 1) : Math.max(0, was - gun.spin.up / gun.spin.down);
      if (asked && was === 0) sound('arms.spin', 0, 14);
    }
    const magazine = gun.magazine;
    // A reload under way: at its step, the magazine filled (or one shell in, and the next begun while there is room).
    if (l.reload >= 0 && world.tick >= l.reload && magazine && gun.ammo) {
      const room = magazine.holds - (l.loaded[l.held] ?? 0);
      const take = Math.min(magazine.oneByOne ? 1 : room, l.ammo[gun.ammo] ?? 0);
      l.loaded[l.held] = (l.loaded[l.held] ?? 0) + take;
      l.ammo[gun.ammo] = (l.ammo[gun.ammo] ?? 0) - take;
      sound('arms.reload', 1);
      l.reload = magazine.oneByOne && room - take > 0 && (l.ammo[gun.ammo] ?? 0) > 0 ? world.tick + magazine.steps : -1;
    }
    const reload = () => {
      if (!magazine || !gun.ammo || l.reload >= 0 || (l.ammo[gun.ammo] ?? 0) <= 0 || (l.loaded[l.held] ?? 0) >= magazine.holds)
        return false;
      l.reload = world.tick + magazine.steps;
      l.burst = 0;
      sound('arms.reload', 0);
      return true;
    };
    if (pressed(world, c.player, FIREARMS_RELOAD)) reload();
    const { ahead } = aimOf(c, up);
    const back = countOf(input, 'back', MOST_BACK);
    // A burst under way: its next shot, at its step.
    if (l.burst > 0 && world.tick >= l.burstNext) {
      const firing = l.burstAlt ? gun.alt! : gun.fire;
      shoot(world, e, firing, l.held, l.burstAlt, eye, ahead, up, back);
      l.burst--;
      l.burstNext = world.tick + ((firing as { gap?: number }).gap ?? 3);
    }
    // A slam: charging while its button is held; let go, it lands.
    const slamming = (alt: boolean) => (alt ? gun.alt : gun.fire)?.kind === 'slam';
    for (const alt of [false, true]) {
      if (!slamming(alt)) continue;
      const held = isDown(input, alt ? ALT : FIREARMS_ATTACK);
      if (held && l.charge < 0 && world.tick >= l.ready) {
        l.charge = world.tick;
        sound('arms.charge', 0, 8);
      } else if (!held && l.charge >= 0) {
        const firing = (alt ? gun.alt : gun.fire)!;
        const share = Math.min(1, (world.tick - l.charge) / (firing as { charge: number }).charge);
        l.charge = -1;
        l.ready = world.tick + firing.every;
        world.emit({ type: 'fired', from: e.id, at: [...eye], direction: [...ahead], kind: alt ? `${l.held}:alt` : l.held });
        slam(world, e, firing as Extract<Fire, { kind: 'slam' }>, share, eye, ahead);
      }
    }
    // A shot: its button pressed (held, for what fires while held), the weapon ready, nothing else under way.
    for (const alt of [false, true]) {
      const firing = alt ? gun.alt : gun.fire;
      if (!firing || firing.kind === 'slam' || l.burst > 0 || l.charge >= 0) continue;
      const button = alt ? ALT : FIREARMS_ATTACK;
      const wants = gun.auto && !alt ? isDown(input, button) : pressed(world, c.player, button);
      if (!wants || world.tick < l.ready) continue;
      // (S5) One that spins fires only at full spin; one hot, not at all (a hiss, once a second).
      if (gun.spin && (l.spin ?? 0) < gun.spin.up) continue;
      if (l.hot?.includes(l.held)) {
        if (world.tick % 60 === 0) sound('arms.hot', 0, 8);
        continue;
      }
      // A reload shell by shell is stopped by a shot (with one in); a magazine's is not.
      if (l.reload >= 0) {
        if (magazine?.oneByOne && (l.loaded[l.held] ?? 0) > 0) l.reload = -1;
        else continue;
      }
      const spends = firing.spends ?? 1;
      if (gun.ammo && roundsOf(l, armory, l.held) < spends) {
        if (!reload()) sound('arms.empty', 0, 4);
        l.ready = world.tick + 12;
        continue;
      }
      if (gun.ammo) {
        if (magazine) l.loaded[l.held] = (l.loaded[l.held] ?? 0) - spends;
        else l.ammo[gun.ammo] = (l.ammo[gun.ammo] ?? 0) - spends;
      }
      l.ready = world.tick + firing.every;
      if (gun.heat) {
        l.heat ??= {};
        l.heat[l.held] = (l.heat[l.held] ?? 0) + gun.heat.per;
        if (l.heat[l.held]! >= gun.heat.most && !l.hot?.includes(l.held)) {
          l.hot = [...(l.hot ?? []), l.held];
          sound('arms.hot', 1, 12);
        }
      }
      world.emit({ type: 'fired', from: e.id, at: [...eye], direction: [...ahead], kind: alt ? `${l.held}:alt` : l.held });
      shoot(world, e, firing, l.held, alt, eye, ahead, up, back);
      const burst = firing.kind === 'hitscan' ? (firing.burst ?? 1) : 1;
      if (burst > 1) {
        l.burst = burst - 1;
        l.burstNext = world.tick + (firing.kind === 'hitscan' ? (firing.gap ?? 3) : 3);
        l.burstAlt = alt;
      }
      break;
    }
  }
}

/** One shot of a fire: its rays, or its swing. */
function shoot(
  world: World,
  e: Entity,
  firing: Firing,
  name: string,
  alt: boolean,
  eye: Vec3,
  ahead: Vec3,
  up: Vec3,
  back: number,
) {
  const kind = alt ? `${name}:alt` : name;
  if (firing.kind === 'hitscan') {
    const dice = shotDice(world, e.character!.player);
    for (let k = 0; k < (firing.pellets ?? 1); k++) {
      const direction = spread(ahead, up, firing.spread, dice);
      const hit = castHit(world, eye, direction, firing.reach, { back, skip: e.id });
      if (hit && world.entities.get(hit.entity)?.health)
        world.hurt(hit.entity, firing.damage, { from: e.id, part: hit.kind === 'character' ? hit.part : null, kind });
      world.emit({
        type: 'shot',
        from: e.id,
        start: eye,
        end: hit ? hit.point : vec3.add(eye, vec3.scale(direction, firing.reach)),
        hit: hit?.entity ?? null,
        kind,
      });
    }
  } else if (firing.kind === 'projectile') {
    // (S5) Flown by the engine from a little ahead of the eyes (its shooter left out of what it strikes).
    const size = firing.look?.size ?? firing.radius * 2;
    const velocity = vec3.scale(ahead, firing.speed);
    const model = firing.look?.model;
    world.createEntity({
      transform: { position: vec3.add(eye, vec3.scale(ahead, 0.3)), rotation: model ? along(ahead, up) : quat.identity() },
      projectile: {
        from: e.id,
        velocity: firing.lift ? vec3.add(velocity, vec3.scale(up, firing.lift)) : velocity,
        radius: firing.radius,
        damage: firing.damage,
        kind,
        gravity: firing.gravity ?? false,
        life: firing.life,
        ...(firing.bounce ? { bounce: { normal: firing.bounce.normal, along: firing.bounce.along } } : {}),
        ...(firing.fuse ? { burst: true } : {}),
      },
      appearance: {
        shape: 'sphere',
        size: [size, size, size],
        color: firing.look?.color ?? 0xffa040,
        ...(model ? { model } : {}),
      },
    });
  } else if (firing.kind === 'melee') {
    const hit = castHit(world, eye, ahead, firing.reach, { back, skip: e.id, radius: firing.radius });
    if (hit && world.entities.get(hit.entity)?.health)
      world.hurt(hit.entity, firing.damage, { from: e.id, part: hit.kind === 'character' ? hit.part : null, kind });
    world.emit({
      type: 'shot',
      from: e.id,
      start: eye,
      end: hit ? hit.point : vec3.add(eye, vec3.scale(ahead, firing.reach)),
      hit: hit?.entity ?? null,
      kind,
    });
  }
}

/** (S6) The turn that points a thing's nose (its −z) along `ahead`, its top as near `up` as it can be (straight up or down: any). */
function along(ahead: Vec3, up: Vec3): Quat {
  let side = vec3.cross(ahead, up);
  if (vec3.length(side) < 1e-6) side = vec3.cross(ahead, [1, 0, 0]);
  if (vec3.length(side) < 1e-6) side = vec3.cross(ahead, [0, 0, 1]);
  side = vec3.normalize(side);
  return quat.look(ahead, vec3.cross(side, ahead));
}

/** A slam landing: in front of the eyes, a blast that spares its maker; those within it hurt by their share. */
function slam(world: World, e: Entity, s: Extract<Fire, { kind: 'slam' }>, charged: number, eye: Vec3, ahead: Vec3) {
  const k = s.least + (1 - s.least) * charged;
  const at = vec3.add(eye, vec3.scale(ahead, s.radius * 0.6));
  for (const { entity, share } of world.explode(at, s.radius, s.strength * k, e.id, { spare: e.id }))
    if (world.entities.get(entity)?.health) world.hurt(entity, Math.round(s.damage * k * share), { from: e.id, kind: 'slam' });
}

/**
 * (The forge's S6) THE BLASTS OF WHAT WAS FIRED: each of this step's impacts of a projectile whose fire blows (`blast`)
 * blows there, a hair back the way it came (so the blast is not behind the face it struck: what shelters is asked from
 * where it blows, as phase 5's rockets), and each one it reached with health is hurt by its share, from who fired it,
 * of the fire's kind. Its maker too: a rocket at its feet throws it up (and costs it; how much is its game's filter).
 */
function blasts(world: World, events: readonly Event[], armory: Armory) {
  for (const ev of events) {
    if (ev.type !== 'impact') continue;
    const [name, alt] = ev.kind.split(':');
    const gun = armory[name!];
    const firing = alt === 'alt' ? gun?.alt : gun?.fire;
    if (!firing || firing.kind !== 'projectile' || !firing.blast) continue;
    const speed = vec3.length(ev.velocity);
    const at = speed > 1e-9 ? vec3.sub(ev.at, vec3.scale(ev.velocity, 0.1 / speed)) : ev.at;
    for (const { entity, share } of world.explode(at, firing.blast.radius, firing.blast.strength, ev.from))
      if (world.entities.get(entity)?.health)
        world.hurt(entity, Math.round(firing.blast.damage * share), { from: ev.from, kind: ev.kind });
  }
}
