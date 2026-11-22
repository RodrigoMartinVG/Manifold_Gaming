import { gravityAt } from '../gravity';
import { castHit } from '../hits';
import { STEP, type World } from '../world';
import { vec3 } from '@manifold/common';

/**
 * READING BACK every moving body's pose and velocities. And, for what the physics moves, a hit, heard
 * (stage 3f): how much its velocity changed in the step beyond what gravity gave it is what something
 * did to it; half its mass times that change squared, the energy of the hit. From what the world
 * already has (the velocity before, the one after): the same in every copy, and after a snapshot.
 */
/** What a projectile that bounces weighs, for how loud its bounce is (kg: a grenade's). */
const BOUNCED = 0.4;

/**
 * PROJECTILES SYSTEM (stage 4c): each one moves a segment of ray, its velocity for a step (bent by
 * the gravity if it says so), swept with its radius against the characters as they are now and the
 * world (`castHit`, its shooter left out): so a fast one crosses nothing between two steps. What it
 * strikes first, if it has health, it hurts (a character's part by name), and it is gone (`impact`).
 * Out of steps, it is gone too. (The forge's S6) One may bounce off what has no health instead (a grenade), and burst
 * when its steps are out (its fuse).
 */
export function fly(world: World) {
  for (const e of [...world.with('projectile')]) {
    const p = e.projectile;
    if (!p || !e.transform) continue;
    const at = e.transform.position;
    if (p.gravity) p.velocity = vec3.add(p.velocity, vec3.scale(gravityAt(world.gravity, at), STEP));
    const move = vec3.scale(p.velocity, STEP);
    const length = vec3.length(move);
    if (length > 0) {
      const hit = castHit(world, at, vec3.scale(move, 1 / length), length, {
        ...(p.from === null ? {} : { skip: p.from }),
        radius: p.radius,
      });
      const struck = hit ? world.entities.get(hit.entity) : undefined;
      // (The forge's S6) One that bounces, off what has no health: its speed into the surface turned back out (`normal`
      // of it kept), along it slowed (`along` kept), from where it touched, a hair out. The rest of this step's way is not
      // flown (a sixtieth of a second).
      const n = hit && hit.kind === 'world' ? hit.normal : null;
      if (hit && p.bounce && !struck?.health && n && (n[0] !== 0 || n[1] !== 0 || n[2] !== 0)) {
        const into = vec3.scale(n, vec3.dot(p.velocity, n));
        p.velocity = vec3.sub(vec3.scale(vec3.sub(p.velocity, into), p.bounce.along), vec3.scale(into, p.bounce.normal));
        e.transform.position = vec3.add(vec3.add(at, vec3.scale(move, hit.distance / length)), vec3.scale(n, 0.002));
        // Heard as a hit on what it bounced off, of a thing of `BOUNCED` kg at its speed into it.
        const speed = vec3.length(into);
        world.emit({
          type: 'sound',
          sound: 'hit',
          source: e.id,
          at: [...e.transform.position],
          surface: struck?.body?.material ?? null,
          speed,
          energy: 0.5 * BOUNCED * speed * speed,
          radius: 10,
        });
      } else if (hit) {
        if (struck?.health)
          world.hurt(hit.entity, p.damage, { from: p.from, part: hit.kind === 'character' ? hit.part : null, kind: p.kind });
        world.emit({
          type: 'impact',
          projectile: e.id,
          at: hit.point,
          hit: hit.entity,
          kind: p.kind,
          // (Stage 5g) Which way it went, and who fired it: what a game does where it struck (a rocket blows).
          velocity: [...p.velocity],
          from: p.from,
        });
        world.removeEntity(e.id);
        continue;
      } else e.transform.position = vec3.add(at, move);
    }
    if (--p.life <= 0) {
      // (The forge's S6) A fuse out: it bursts where it is.
      if (p.burst)
        world.emit({
          type: 'impact',
          projectile: e.id,
          at: [...e.transform.position],
          hit: null,
          kind: p.kind,
          velocity: [...p.velocity],
          from: p.from,
        });
      world.removeEntity(e.id);
    }
  }
}
