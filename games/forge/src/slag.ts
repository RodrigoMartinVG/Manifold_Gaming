import { quat, vec3, type Vec3 } from '@manifold/common';
import { component, setComponent, type Entity, type Event, type World } from '@manifold/core';
import { BESTIARY, foeOf, makeCrawler, type Foe } from './bestiary';

/**
 * WHAT THE SLAG DOES (the forge's S6, decision 0038), beside its brains: each its numbers, its state plain data in its
 * components (hashed, replayed), its time the world's step.
 *
 *   - **The slag walker** struck down melts into a puddle where it fell (`forge.melt`), and stands again `rise` steps
 *     later, whole, unless it is finished: by the blow that brought it down, if that was a blast or the hammer, or, while
 *     it lies, by a blast that reaches it or the hammer swung at it. Finished, it splashes (`broke`) and is gone; only
 *     then is it counted felled.
 *   - **The nest**, awake (its target within its `wake` and seen from its mouth, or hurt), sends out a crawler every
 *     `every` steps, awake already, while fewer than `most` of its own stand and it has sent fewer than `brood`.
 *   - **The spitter's glob** leaves a burning puddle where it lands (on the floor under where it struck): a zone of `acid`
 *     that hurts what lives in it, the slag aside, `ACID.damage` every `ACID.every` steps, for `ACID.steps`.
 */
export const MELT = 'forge.melt';
export const NEST = 'forge.nest';
export const ACID_KEY = 'forge.acid';
type Melt = { since: number; by: number | null };
/** The last blow a walker took, and from whom (the forge's filter writes it: what finishes a walker is how it fell). */
type Blow = { kind: string; from: number | null };
export const BLOW = 'forge.blow';
type Nest = { next: number; sent: number; awake: boolean };
type Acid = { until: number };
export const meltOf = (e: Entity) => component<Melt>(e, MELT);
export const nestOf = (e: Entity) => component<Nest>(e, NEST);

/**
 * A puddle of burning slag: its half size (m: the zone stands a body's height over the puddle, which is its floor, so
 * that whoever stands in it has its middle in it), how long it lasts, its bite and how often.
 */
export const ACID = { half: [0.85, 1, 0.85] as Vec3, steps: 240, every: 30, damage: 5 } as const;
/**
 * How near a melted walker a blast's middle (m), or the hammer's swing (its way from the eyes to its end, if it did not
 * strike the walker itself), finishes it.
 */
export const FINISH = { blast: 2.5, hammer: 0.9 } as const;
/** The blows that finish a walker as they bring it down: blasts and the hammer. */
const FINISHING = /^(hammer|slam|barrel|drone|launcher)/;

const isSlag = (e: Entity | undefined) => {
  const kind = e && foeOf(e)?.kind;
  return kind === 'crawler' || kind === 'spitter' || kind === 'walker' || kind === 'nest';
};

/** How far a point is from a segment. */
function fromSegment(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = vec3.sub(b, a);
  const t = Math.max(0, Math.min(1, vec3.dot(vec3.sub(p, a), ab) / Math.max(1e-9, vec3.dot(ab, ab))));
  return vec3.length(vec3.sub(p, vec3.add(a, vec3.scale(ab, t))));
}

/**
 * THE SLAG'S STEP: the walkers' melting, rising and finishing, the nests' broods, the spitters' puddles. Returns how many
 * walkers `me` finished (for its tally: a walker is felled only when finished) and how many crawlers the nests sent (more
 * foes in the level).
 */
export function slag(world: World, events: readonly Event[], me: Entity | undefined): { felled: number; sent: number } {
  let felled = 0;
  let sent = 0;
  const finish = (e: Entity, by: number | null) => {
    world.emit({
      type: 'broke',
      entity: e.id,
      at: [...e.transform!.position],
      by: by ?? e.id,
      energy: 20,
      seed: world.tick * 7 + e.id,
    });
    world.removeEntity(e.id);
    if (me && by === me.id) felled++;
  };
  // The walkers brought down (and not yet melted): finished at once if the blow was a blast or the hammer, melted
  // otherwise (the blow as the forge's filter wrote it on them: `blow`).
  for (const e of [...world.with('character')]) {
    if (foeOf(e)?.kind !== 'walker' || !e.health || e.health.down < 0 || meltOf(e)) continue;
    const blow = component<Blow>(e, BLOW);
    if (FINISHING.test(blow?.kind ?? '')) finish(e, blow?.from ?? null);
    else setComponent(e, MELT, { since: e.health.down, by: blow?.from ?? null } satisfies Melt);
  }
  // Those lying melted: finished by a blast that reaches them or the hammer swung at them; or standing again.
  for (const e of [...world.with('character')]) {
    const melt = meltOf(e);
    if (!melt || !e.transform || (e.health?.down ?? -1) < 0) continue;
    const at = e.transform.position;
    const low: Vec3 = [at[0], at[1] - 0.6, at[2]];
    let by: number | null | undefined;
    for (const ev of events) {
      if (ev.type === 'blast' && vec3.length(vec3.sub(ev.at, low)) < FINISH.blast) by = ev.by;
      else if (
        ev.type === 'shot' &&
        /^hammer/.test(ev.kind) &&
        (ev.hit === e.id || fromSegment(low, ev.start, ev.end) < FINISH.hammer)
      )
        by = ev.from;
      if (by !== undefined) break;
    }
    if (by !== undefined) finish(e, by ?? melt.by);
    else if (world.tick - melt.since >= BESTIARY.walker.rise) {
      delete e.game![MELT];
      world.revive(e.id);
      world.emit({
        type: 'sound',
        sound: 'forge.rise',
        source: e.id,
        at: [...at],
        surface: null,
        speed: 0,
        energy: 0,
        radius: 18,
      });
    }
  }
  // The nests: awake on seeing their target near, or hurt; then a crawler every so often, while their brood allows.
  const n = BESTIARY.nest;
  let player = 0;
  for (const c of world.with('character')) player = Math.max(player, c.character.player);
  for (const e of [...world.with('character')]) {
    if (foeOf(e)?.kind !== 'nest' || (e.health?.down ?? -1) >= 0 || !e.transform) continue;
    const nest = nestOf(e) ?? setComponent(e, NEST, { next: 0, sent: 0, awake: false } satisfies Nest);
    const mouth = vec3.add(e.transform.position, vec3.scale(e.character.facing, 0.6));
    if (!nest.awake) {
      const hurt = events.some((ev) => ev.type === 'hurt' && ev.target === e.id);
      const chest = me && (me.health?.down ?? -1) < 0 ? vec3.add(me.transform!.position, [0, 0.3, 0]) : null;
      const to = chest && vec3.sub(chest, mouth);
      const d = to ? vec3.length(to) : Infinity;
      const seen =
        chest !== null &&
        d < n.sight &&
        !world.castRay(mouth, vec3.scale(to!, 1 / d), d - 0.3, { skip: e.id, characters: false });
      if (hurt || seen) {
        nest.awake = true;
        nest.next = world.tick + n.react;
      }
    }
    if (!nest.awake || world.tick < nest.next || nest.sent >= n.brood) continue;
    nest.next = world.tick + n.every;
    const standing = [...world.with('character')].filter((c) => foeOf(c)?.from === e.id && (c.health?.down ?? -1) < 0).length;
    if (standing >= n.most) continue;
    const crawler = makeCrawler(world, ++player, vec3.add(mouth, [0, -0.1, 0]), [...e.character.facing], false);
    const foe = foeOf(crawler)!;
    foe.woke = true;
    foe.from = e.id;
    nest.sent++;
    sent++;
    world.emit({ type: 'sound', sound: 'forge.birth', source: e.id, at: mouth, surface: null, speed: 0, energy: 0, radius: 20 });
  }
  // The spitters' globs: a burning puddle on the floor under where each struck.
  for (const ev of events) {
    if (ev.type !== 'impact' || ev.kind !== 'spitter_glob') continue;
    const floor = world.castRay(vec3.add(ev.at, [0, 0.3, 0]), [0, -1, 0], 4, { characters: false, dynamic: false });
    if (!floor) continue;
    const at: Vec3 = [floor.point[0], floor.point[1] + ACID.half[1], floor.point[2]];
    const puddle = world.createEntity({
      transform: { position: at, rotation: quat.identity() },
      sensor: { kind: 'acid', half: [...ACID.half], params: {} },
    });
    setComponent(puddle, ACID_KEY, { until: world.tick + ACID.steps } satisfies Acid);
  }
  // The puddles' bite; gone when they are out.
  for (const z of [...world.with('sensor')]) {
    const acid = component<Acid>(z, ACID_KEY);
    if (!acid) continue;
    if (world.tick >= acid.until) {
      world.removeEntity(z.id);
      continue;
    }
    if (world.tick % ACID.every !== 0) continue;
    for (const id of z.sensor.inside) {
      const e = world.entities.get(id);
      if (e?.health && !isSlag(e)) world.hurt(id, ACID.damage, { from: null, kind: 'acid' });
    }
  }
  return { felled, sent };
}

/** (For the tally and the carrying off) a walker lying melted: down, but not gone. */
export const melted = (e: Entity) => meltOf(e) !== undefined;
export type { Foe };

/** (The forge's filter) Writes on a walker the blow it takes, and from whom. */
export function rememberBlow(target: Entity | undefined, kind: string, from: number | null) {
  if (target && foeOf(target)?.kind === 'walker') setComponent(target, BLOW, { kind, from } satisfies Blow);
}
