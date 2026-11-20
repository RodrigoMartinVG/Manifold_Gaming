import { beforeAll, describe, expect, test } from 'vitest';
import { quat, vec3, type Vec3 } from '@manifold/common';
import { initPhysics, stateHash, World, type EntityId, type System } from '@manifold/core';
import { fieldFrom, hills } from '@manifold/dojo/terrain';
import { chain, pendulum } from '../site/src/probes/joints';
import { measure, ms, record, time } from './measure';

/**
 * A SWARM THAT FLIES, AND THE LIANA'S PENDULUM (the forest's F0d, decision 0032). The swarm: `n` flyers, each a
 * ball the physics moves, steered at every step by a system of the step's own (R2: after the characters, before
 * the physics) as flocks are, by sums and square roots only: apart from those within 1.5 m, along with those within
 * 6 m, towards their middle, round a ring 20 m across 8 m over the hills, and held up against gravity. What a step
 * costs with 50 of them and with 200, against the same world without them. And the liana's cost: the pendulum the
 * simulation will compute, against a chain of ten Rapier joints, impulse and multibody (the site's probe).
 */

beforeAll(initPhysics);

const h = hills(7);

function swarm(n: number) {
  const world = new World({ seed: 1 });
  world.createEntity({
    transform: { position: [0, 0, 0], rotation: quat.identity() },
    body: { type: 'fixed', shape: fieldFrom(64, 64, h, true) },
  });
  const flyers: EntityId[] = [];
  const steer: System = {
    name: 'swarm',
    after: 'characters',
    run: (w) => {
      const all = flyers.map((id) => w.entities.get(id)!);
      const g = w.gravity.vector;
      for (const e of all) {
        const p = e.transform!.position;
        const v = e.body!.linearVelocity;
        let away: Vec3 = [0, 0, 0];
        let along: Vec3 = [0, 0, 0];
        let middle: Vec3 = [0, 0, 0];
        let near = 0;
        for (const o of all) {
          if (o === e) continue;
          const d = vec3.sub(o.transform!.position, p);
          const dd = vec3.dot(d, d);
          if (dd > 36) continue;
          near++;
          along = vec3.add(along, o.body!.linearVelocity);
          middle = vec3.add(middle, d);
          if (dd < 2.25) away = vec3.sub(away, vec3.scale(d, 1 / Math.max(dd, 0.01)));
        }
        // Round the ring: towards the point of it ahead, at 6 m/s.
        const r = Math.sqrt(p[0] * p[0] + p[2] * p[2]) || 1;
        const ahead: Vec3 = [-p[2] / r, 0, p[0] / r];
        const onRing: Vec3 = [(10 * p[0]) / r - p[0], h(p[0], p[2]) + 8 - p[1], (10 * p[2]) / r - p[2]];
        const want = vec3.add(vec3.scale(ahead, 6), vec3.scale(onRing, 0.8));
        let a = vec3.scale(vec3.sub(want, v), 2);
        if (near)
          a = vec3.add(a, vec3.add(vec3.scale(vec3.sub(vec3.scale(along, 1 / near), v), 0.5), vec3.scale(middle, 0.3 / near)));
        a = vec3.add(a, vec3.scale(away, 4));
        w.push(e, vec3.scale(vec3.sub(a, g), 1 / 60));
      }
    },
  };
  world.attach({ systems: [steer] });
  for (let k = 0; k < n; k++) {
    const turn = (k * 360) / n;
    const x = 10 * Math.cos((turn * Math.PI) / 180);
    const z = 10 * Math.sin((turn * Math.PI) / 180);
    const e = world.createEntity({
      transform: { position: [x, h(x, z) + 8 + (k % 5) * 0.4, z], rotation: quat.identity() },
      body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.25 } },
    });
    flyers.push(e.id);
  }
  // Two seconds in, the flock formed.
  for (let i = 0; i < 120; i++) world.step();
  return world;
}

describe('a swarm that flies, and the liana’s pendulum (the forest’s F0d)', () => {
  test('a step with 50 flyers and with 200, against the same world without them; the same hash twice', () => {
    const w = { none: swarm(0), fifty: swarm(50), more: swarm(200) };
    const steps = 30;
    const stepping = (k: keyof typeof w) => () =>
      time(() => {
        for (let i = 0; i < steps; i++) w[k].step();
      }) / steps;
    const t = measure('none', { none: stepping('none'), fifty: stepping('fifty'), more: stepping('more') });
    // The same steps from the same start: the same world (sums and square roots only).
    const [a, b] = [swarm(50), swarm(50)];
    for (let i = 0; i < 120; i++) [a, b].forEach((x) => x.step());
    expect(stateHash(a)).toBe(stateHash(b));
    // And it flies: its flyers, on average, 5 to 11 m over the hills (the ring's 8), none on the ground.
    const over = [...a.with('body')]
      .filter((e) => e.body.type === 'dynamic')
      .map((e) => e.transform!.position[1] - h(e.transform!.position[0], e.transform!.position[2]));
    const mean = over.reduce((x, y) => x + y, 0) / over.length;
    expect(mean).toBeGreaterThan(5);
    expect(mean).toBeLessThan(11);
    expect(Math.min(...over)).toBeGreaterThan(1);
    const message = `a step: ${ms(t.ms.none)} without flyers, ${ms(t.ms.fifty)} with 50, ${ms(t.ms.more)} with 200`;
    console.log(message);
    record('flyers', { noneMs: t.ms.none, fiftyMs: t.ms.fifty, moreMs: t.ms.more });
    // 0032's target for the step: 1.5 ms on average. Fifty flyers are a small part of it.
    expect(t.ms.fifty, message).toBeLessThan(1.5);
    for (const world of [...Object.values(w), a!, b!]) world.dispose();
  }, 300_000);

  test('the liana: the pendulum computed, against a chain of ten joints (impulse, multibody)', () => {
    const t = measure('pendulum', {
      pendulum: () => time(() => void pendulum(600)) / 600,
      impulse: () => time(() => void chain('impulse', 600)) / 600,
      multibody: () => time(() => void chain('multibody', 600)) / 600,
    });
    const message = `a step: the pendulum ${(t.ms.pendulum * 1000).toFixed(3)} µs; ten joints ${(t.ms.impulse * 1000).toFixed(0)} µs impulse, ${(t.ms.multibody * 1000).toFixed(0)} µs multibody`;
    console.log(message);
    record('liana', { pendulumUs: t.ms.pendulum * 1000, impulseUs: t.ms.impulse * 1000, multibodyUs: t.ms.multibody * 1000 });
    expect(t.ms.pendulum, message).toBeLessThan(t.ms.impulse / 100);
  }, 300_000);
});
