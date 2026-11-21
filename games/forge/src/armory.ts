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
 *
 * Rivets and shells are its ammunition here; rockets and cells come with the launcher and the arc (S6, S7).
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
};

/** The ammunition's kinds, by an `ammo` zone's `kind` (1 rivets, 2 shells…), and the most of each one carries. */
export const AMMO_KINDS = ['rivets', 'shells', 'rockets', 'cells'] as const;
export const AMMO_MOST: Readonly<Record<string, number>> = { rivets: 200, shells: 50, rockets: 30, cells: 200 };
/** What a weapon taken brings of its ammunition. */
export const AMMO_GIVEN: Readonly<Record<string, number>> = { riveter: 24, scattergun: 8 };
