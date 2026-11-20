import RAPIER from '@dimforge/rapier3d-deterministic-compat';

/**
 * THE PENDULUM BESIDE A CHAIN OF JOINTS (the forest's F0d, decision 0032: "F0 measures a chain beside the pendulum,
 * for the record"). The liana is a pendulum the simulation computes, a hold |p − a| ≤ L on the character, and not
 * a chain of Rapier's joints: joints are the physics' own state, which the reconciliation of 0016 does not
 * re-simulate, and whether they give the same bits in every browser nobody had measured. Here both, outside the
 * engine (it has no joints, and the site may use Rapier as the book does): a chain of ten links of 0.5 m hung
 * from a fixed point, held level and let go, with impulse joints and with a multibody, and a point on a string of
 * 5 m let go from level too. Each stepped `steps` times at 60 per second, and its hash at the end: the browser
 * tests compare the three with Node's in every browser. Call `initPhysics()` from the core first (the same Rapier).
 */
export const CHAIN = { links: 10, length: 0.5, steps: 600 } as const;

export type Joints = 'impulse' | 'multibody';

/** An FNV-1a hash of these numbers' 64 bits each, as 8 hex digits. */
function hashOf(numbers: readonly number[]): string {
  const bytes = new Uint8Array(new Float64Array(numbers).buffer);
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** The chain, stepped: its links' places and turns at the end, and how far the farthest pair of neighbors ended from its 0.5 m (m). */
export function chain(joints: Joints, steps: number = CHAIN.steps): { numbers: number[]; stretch: number } {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const { links, length } = CHAIN;
  const anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 10, 0));
  const bodies: RAPIER.RigidBody[] = [];
  let parent = anchor;
  for (let k = 1; k <= links; k++) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(k * length, 10, 0));
    world.createCollider(RAPIER.ColliderDesc.ball(0.05).setDensity(1000).setCollisionGroups(0x00010000), body);
    // The first hangs from the fixed point itself; each other from halfway to the one before.
    const data =
      k === 1
        ? RAPIER.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: -length, y: 0, z: 0 })
        : RAPIER.JointData.spherical({ x: length / 2, y: 0, z: 0 }, { x: -length / 2, y: 0, z: 0 });
    if (joints === 'impulse') world.createImpulseJoint(data, parent, body, true);
    else world.createMultibodyJoint(data, parent, body, true);
    bodies.push(body);
    parent = body;
  }
  for (let n = 0; n < steps; n++) world.step();
  const numbers: number[] = [];
  let stretch = 0;
  let last = anchor.translation();
  for (const b of bodies) {
    const p = b.translation();
    const r = b.rotation();
    numbers.push(p.x, p.y, p.z, r.x, r.y, r.z, r.w);
    stretch = Math.max(stretch, Math.abs(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) - length));
    last = p;
  }
  world.free();
  return { numbers, stretch };
}

/** The chain's hash after `CHAIN.steps`. */
export const chainProbe = (joints: Joints) => hashOf(chain(joints).numbers);

/**
 * THE PENDULUM AS THE LIANA WILL BE (0032): each step the point falls (v ← v + g Δt, p ← p + v Δt); past the
 * string's length it is put back on the sphere, p ← a + L n with n = (p − a) / |p − a|, and its velocity loses
 * its outward part, v ← v − max(0, v · n) n. A square root and no trigonometry: the same bits everywhere, by
 * construction. Back, its place and velocity at the end.
 */
export function pendulum(steps: number = CHAIN.steps): number[] {
  const a: [number, number, number] = [0, 10, 0];
  const length = CHAIN.links * CHAIN.length;
  const p: [number, number, number] = [length, 10, 0];
  const v: [number, number, number] = [0, 0, 0];
  const dt = 1 / 60;
  for (let n = 0; n < steps; n++) {
    v[1] -= 9.81 * dt;
    for (const k of [0, 1, 2] as const) p[k] += v[k] * dt;
    const d: [number, number, number] = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const r = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    if (r > length) {
      const n: [number, number, number] = [d[0] / r, d[1] / r, d[2] / r];
      for (const k of [0, 1, 2] as const) p[k] = a[k] + length * n[k];
      const out = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
      if (out > 0) for (const k of [0, 1, 2] as const) v[k] -= out * n[k];
    }
  }
  return [...p, ...v];
}

/** The pendulum's hash after `CHAIN.steps`. */
export const pendulumProbe = () => hashOf(pendulum());
