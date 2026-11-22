import type { Armory } from '@manifold/arms';

/**
 * THE FORGE'S ARMORY (the forge's S3, decision 0038): its weapons as data, the arms library's mechanisms with the forge's
 * numbers. Health in multiples of the scattergun's close blast (about 80: decision 0038's bestiary), so each weapon's
 * numbers say what it is for:
 *
 *   - **the hammer** (martillo neumático): a blow at arm's length, 45, two a second at most; held and let go, a slam that
 *     throws back all round (up to 90 at its centre, a second's charge to full, a third with none). It spends nothing.
 *   - **the riveter** (remachadora): a rivet, true to 0.6°, 20, five a second; three at once (a burst a fifteenth of a
 *     second apart, wider, for three rivets). A magazine of 12, reloaded in a second and a sixth.
 *   - **the scattergun** (escopeta): eight pellets of 10 within 6°, once a second (80 up close, a few far); a slug, one
 *     of 60, true to 0.3° to 70 m (for what stands far). Six shells, loaded one by one (half a second each: a shot stops
 *     the reload with what is in).
 *   - (S5) **the double** (la doble): both barrels at once, twenty pellets of 8 within 11° (160 up close: a brute's
 *     answer), then broken open and loaded two at a time (five sixths of a second); one barrel alone, ten within 7°.
 *   - (S5) **the rotary** (la rotativa): rivets poured, fifteen a second of 7 within 3°, once it has spun up (half a
 *     second held; its alternate spins it without firing, ready); it heats, and some four seconds' pouring makes it hot
 *     until it has cooled a while (two seconds and a half).
 *
 *   - (S6) **the launcher** (el lanzador): a rocket of 40 that blows where it strikes (100 at its middle, less to 3.5 m;
 *     at one's own feet, a jump that costs half its share: the forge's filter), at 20 m/s, under once a second; its
 *     alternate a grenade, lobbed, that bounces off what does not live and bursts at once on what does, or at its fuse,
 *     two seconds on. Both spend a rocket from what is carried (no magazine).
 *
 * Rivets, shells and rockets are its ammunition here; cells come with the arc (S7).
 */
export const FORGE_ARMORY: Armory = {
  hammer: {
    ammo: null,
    raise: 12,
    fire: { kind: 'melee', damage: 45, reach: 1.8, radius: 0.35, every: 30 },
    alt: { kind: 'slam', damage: 90, radius: 3, strength: 700, charge: 60, least: 0.33, every: 45 },
  },
  riveter: {
    ammo: 'rivets',
    raise: 12,
    magazine: { holds: 12, steps: 70 },
    fire: { kind: 'hitscan', damage: 20, reach: 70, spread: 0.6, every: 12 },
    alt: { kind: 'hitscan', damage: 20, reach: 70, spread: 1.6, burst: 3, gap: 4, spends: 3, every: 36 },
  },
  scattergun: {
    ammo: 'shells',
    raise: 18,
    magazine: { holds: 6, steps: 30, oneByOne: true },
    fire: { kind: 'hitscan', damage: 10, reach: 32, spread: 6, pellets: 8, every: 55 },
    alt: { kind: 'hitscan', damage: 60, reach: 70, spread: 0.3, every: 70 },
  },
  double: {
    ammo: 'shells',
    raise: 20,
    magazine: { holds: 2, steps: 50 },
    fire: { kind: 'hitscan', damage: 8, reach: 28, spread: 11, pellets: 20, spends: 2, every: 30 },
    alt: { kind: 'hitscan', damage: 8, reach: 30, spread: 7, pellets: 10, every: 22 },
  },
  rotary: {
    ammo: 'rivets',
    raise: 24,
    auto: true,
    spin: { up: 30, down: 50 },
    heat: { per: 1, cool: 0.12, most: 30, back: 12 },
    fire: { kind: 'hitscan', damage: 7, reach: 60, spread: 3, every: 4 },
  },
  launcher: {
    ammo: 'rockets',
    raise: 22,
    fire: {
      kind: 'projectile',
      damage: 40,
      speed: 20,
      radius: 0.12,
      life: 180,
      look: { color: 0xffb060, size: 0.2, model: 'forge.rocket' },
      blast: { radius: 3.5, strength: 900, damage: 100 },
      every: 50,
    },
    alt: {
      kind: 'projectile',
      damage: 0,
      speed: 10,
      radius: 0.1,
      life: 120,
      gravity: true,
      lift: 3,
      bounce: { normal: 0.45, along: 0.7 },
      fuse: true,
      look: { color: 0x5a6a3a, size: 0.2, model: 'forge.grenade' },
      blast: { radius: 3.5, strength: 900, damage: 100 },
      every: 40,
    },
  },
};

/** The ammunition's kinds, by an `ammo` zone's `kind` (1 rivets, 2 shells…), and the most of each one carries. */
export const AMMO_KINDS = ['rivets', 'shells', 'rockets', 'cells'] as const;
export const AMMO_MOST: Readonly<Record<string, number>> = { rivets: 200, shells: 50, rockets: 30, cells: 200 };
/** What a weapon taken brings of its ammunition. */
export const AMMO_GIVEN: Readonly<Record<string, number>> = { riveter: 24, scattergun: 8, double: 6, rotary: 60, launcher: 5 };
