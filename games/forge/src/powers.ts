import { component, setComponent, type Damage, type Entity, type World } from '@manifold/core';
import { STEPS_PER_SECOND } from '@manifold/shell/run';
import { AMMO_MOST } from './armory';

/**
 * THE POWERS (the forge's S6, decision 0038: "power-ups and health over 100", the research's third essential), each a
 * relic on a level (a `power` zone, its `kind`), taken by walking into it:
 *
 *   1. **Ardor**: three times the damage, 20 s.
 *   2. **Égida** (aegis): nothing hurts, 20 s.
 *   3. **Puño** (fist): the hammer five times as strong, for the rest of the level; and health full.
 *   4. **Velo** (veil): half seen, 20 s: the monsters see half as far, and their aim is worse (their brains).
 *   5. **Traje** (suit): no harm from molten metal, steam or burning slag, and breath under water, 30 s.
 *   6. **Alma** (soul): 100 more health, up to 200, draining back to 100, a point a second.
 *   7. **Mochila** (pack): twice the ammunition carried, for the rest of the level, and some of each.
 *
 * What the delver has lives in its own component (`forge.powers`, made when it takes its first: a level without one has
 * no such component, and its replays not a bit changed): until which step each timed one lasts, and the two kept.
 */
export const POWER_KINDS = ['ardor', 'aegis', 'fist', 'veil', 'suit', 'soul', 'pack'] as const;
export type PowerKind = (typeof POWER_KINDS)[number];
export const POWERS = Object.freeze({
  ardor: { seconds: 20, times: 3 },
  aegis: { seconds: 20 },
  fist: { times: 5 },
  veil: { seconds: 20, sight: 0.5, miss: 1.4 },
  suit: { seconds: 30 },
  soul: { more: 100, most: 200 },
  pack: { times: 2, gives: { rivets: 50, shells: 12, rockets: 5 } as Readonly<Record<string, number>> },
});
/** How health over its most drains: a point every so many steps. */
export const DRAIN = STEPS_PER_SECOND;
/** What the suit keeps off: molten metal, steam, burning slag, drowning. */
const SUIT_KEEPS = new Set(['molten', 'steam', 'acid', 'drown']);

export type Powers = { until: Partial<Record<'ardor' | 'aegis' | 'veil' | 'suit', number>>; fist?: boolean; pack?: boolean };
const POWERS_KEY = 'forge.powers';
export const powersOf = (e: Entity) => component<Powers>(e, POWERS_KEY);
/** Whether `e` has this timed power at this step. */
export const has = (world: World, e: Entity | undefined, kind: 'ardor' | 'aegis' | 'veil' | 'suit') =>
  e !== undefined && (powersOf(e)?.until[kind] ?? -1) > world.tick;
/** The most of an ammunition `e` carries (twice, with the pack). */
export const mostOf = (e: Entity, ammo: string) => (AMMO_MOST[ammo] ?? Infinity) * (powersOf(e)?.pack ? POWERS.pack.times : 1);

/** A power taken: kept in its component (made if it is the first), and what it does at once (health, ammunition). */
export function takePower(world: World, e: Entity, kind: PowerKind, ammo: Record<string, number>) {
  const p: Powers = powersOf(e) ?? setComponent<Powers>(e, POWERS_KEY, { until: {} });
  if (kind === 'ardor' || kind === 'aegis' || kind === 'veil' || kind === 'suit')
    p.until[kind] = world.tick + POWERS[kind].seconds * STEPS_PER_SECOND;
  else if (kind === 'fist') {
    p.fist = true;
    if (e.health) e.health.points = Math.max(e.health.points, e.health.most);
  } else if (kind === 'soul') {
    if (e.health) e.health.points = Math.min(POWERS.soul.most, e.health.points + POWERS.soul.more);
  } else {
    p.pack = true;
    for (const [k, more] of Object.entries(POWERS.pack.gives)) ammo[k] = Math.min(mostOf(e, k), (ammo[k] ?? 0) + more);
  }
}

/**
 * WHAT THE POWERS DO TO A HIT (in the forge's filter, before its skill and armor): the aegis takes all of it, the suit what
 * it keeps off (both on the delver); ardor three times what the delver does, the fist five times its hammer's.
 */
export function poweredDamage(world: World, d: Damage, delver: Entity | undefined): number {
  if (!delver) return d.amount;
  if (d.target === delver.id) {
    if (has(world, delver, 'aegis')) return 0;
    if (has(world, delver, 'suit') && SUIT_KEEPS.has(d.kind)) return 0;
    return d.amount;
  }
  if (d.from !== delver.id) return d.amount;
  let amount = d.amount;
  if (powersOf(delver)?.fist && /^(hammer|slam)/.test(d.kind)) amount *= POWERS.fist.times;
  if (has(world, delver, 'ardor')) amount *= POWERS.ardor.times;
  return amount;
}

/** Health over its most drains back to it, a point at a time (the soul's). */
export function drain(world: World, e: Entity) {
  const h = e.health;
  if (h && h.down < 0 && h.points > h.most && world.tick % DRAIN === 0) h.points = Math.max(h.most, h.points - 1);
}
