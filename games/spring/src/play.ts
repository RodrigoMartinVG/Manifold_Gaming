import type { Vec3 } from '@manifold/common';
import { component, type Entity } from '@manifold/core';
import { BEAM, ORDER, ROT, SHINE, WOLF, type Rot } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { SPRING_CARTRIDGE, springDone } from './cartridge';
import { shieldOfKnight } from './rules';

/**
 * A LEVEL OF THE SPRING, PLAYED (the forest's F5d): as a player does, from what the level says, its bots thinking as
 * a page hosting the match has them. Walking, not running (running is loud); the light held up on the Rot from a few
 * meters, and on every wolf of the Rot that comes, aimed at it until it is purified, waiting for the light to come
 * back when there is little left. Each level's own moves: in the spring its three stones, then its wolf, then into
 * the spring; in the ruins the light on the mirror under the gate's crystal, the wolf inside, the fox ordered onto
 * the plate and the door it holds open; in the cave the wolf at its mouth, the veil, the two behind it.
 */
export function playSpring(id: string) {
  const d = drive(SPRING_CARTRIDGE, `spring.level ${id}`, {
    think: true,
    done: (s, me) => springDone(s.world, me) !== null,
  });
  const { at, step, done, me, world, named } = d;
  let steps = 0;
  let most = 0;
  let last: Vec3 = [...at()];
  const tick = (input: Record<string, unknown>) => {
    step(input as never);
    steps++;
    most = Math.max(most, Math.hypot(at()[0] - last[0], at()[2] - last[2]));
    last = [...at()];
  };
  const flat = (a: readonly number[], b: readonly number[]) => Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!);
  const way = (from: readonly number[], to: readonly number[]): Vec3 => {
    const l = flat(from, to);
    return l < 1e-6 ? [0, 0, 0] : [(to[0]! - from[0]!) / l, 0, (to[2]! - from[2]!) / l];
  };
  const light = () => shieldOfKnight(me())!.light;
  const rotten = (e: Entity) => {
    const r = component<Rot>(e, ROT);
    return r !== undefined && !r.purified;
  };
  const wolves = () => [...world().with('character')].filter((e) => component(e, WOLF) && rotten(e));
  /** A wolf of the Rot that comes for the knight (its memory says it hunts) or is within 9 m. */
  const coming = () =>
    wolves()
      .filter((w) => d.bots.memoryOf(w.id)?.hunting === true || flat(at(), w.transform!.position) < 9)
      .sort((a, b) => flat(at(), a.transform!.position) - flat(at(), b.transform!.position))[0];

  /** The light on `e` until it is purified (or gone): walking to within the beam's reach first, aiming at it every step. */
  const purify = (e: Entity, from = BEAM.range - 2) => {
    for (let i = 0; i < 1800 && !done(); i++) {
      if (!world().entities.has(e.id) || !rotten(e)) return true;
      const to = e.transform!.position;
      const l = flat(at(), to);
      const face = way(at(), to);
      if (l > from) tick({ move: face });
      else if (light() < 1) tick({ face });
      else tick({ face, [SHINE]: true });
    }
    return !world().entities.has(e.id) || !rotten(e);
  };
  /** Any wolf that comes, purified. */
  const fight = () => {
    for (let w = coming(); w && !done(); w = coming()) purify(w);
  };
  /** Walking to (x, z), meeting what comes on the way: whether it got within `near`. */
  const toward = (p: readonly number[], near = 0.5, limit = 2400) => {
    for (let i = 0; i < limit && !done(); i++) {
      if (coming()) fight();
      if (flat(at(), p) < near) return true;
      tick({ move: way(at(), p) });
    }
    return flat(at(), p) < near;
  };
  /** Back up to `amount` of light, standing still (the shield down). */
  const rest = (amount: number) => {
    for (let i = 0; i < 1800 && light() < amount && !done(); i++) {
      if (coming()) fight();
      tick({});
    }
  };
  /** To `distance` m short of a thing of the Rot (on the line from here), and the light on it until purified. */
  const clean = (e: Entity, distance = 5) => {
    const to = e.transform!.position;
    const back = way(to, at());
    toward([to[0] + back[0] * distance, 0, to[2] + back[2] * distance], 0.4);
    rest(40);
    purify(e, distance + 1);
  };

  for (let i = 0; i < 30; i++) tick({});
  if (id === 'spring') {
    for (const name of ['stone_west', 'stone_east', 'stone_north']) clean(named(name));
    rest(80);
    for (const w of wolves()) purify(w, 11);
    toward(named('spring').transform!.position, 0.5);
  } else if (id === 'ruins') {
    // Under the mirror, the light on it: up to the crystal over the wall, and the gate opens.
    const mirror = named('mirror').transform!.position;
    toward([mirror[0], 0, mirror[2] + 5], 0.25);
    for (let i = 0; i < 300 && world().signal('gate_open') === 0 && !done(); i++) tick({ face: [0, 0, -1], [SHINE]: true });
    for (let i = 0; i < 80; i++) tick({});
    // Through the gate, the wolf inside purified from it.
    toward([135, 0, -24.5], 0.4);
    const inside = wolves().sort((a, b) => flat(at(), a.transform!.position) - flat(at(), b.transform!.position))[0];
    if (inside) purify(inside, 12);
    // The fox onto the plate: 4 m ahead of the knight looking at it.
    const plate = named('room_plate').transform!.position;
    toward([plate[0], 0, plate[2] + 4], 0.25);
    for (let i = 0; i < 20; i++) tick({ face: [0, 0, -1] });
    tick({ face: [0, 0, -1], [ORDER]: true });
    for (let i = 0; i < 600 && world().signal('room_open') === 0 && !done(); i++) tick({});
    for (let i = 0; i < 60; i++) tick({});
    // Through the door it holds open, into the shard's room.
    toward([140.5, 0, -30], 0.4);
    toward(named('shard').transform!.position, 0.5);
  } else if (id === 'cave') {
    // The wolf at its mouth, from outside; inside, the light back at the well; the veil; the wolves behind it.
    toward([157, 0, -30], 0.4);
    const first = wolves().sort((a, b) => flat(at(), a.transform!.position) - flat(at(), b.transform!.position))[0];
    if (first) purify(first, 13);
    toward(named('inside').transform!.position, 0.5);
    rest(100);
    const veil = named('veil');
    toward([166.5, 0, -24], 0.3);
    purify(veil, 6);
    fight();
    rest(80);
    toward([174.5, 0, -24], 0.4);
    for (const w of wolves()) purify(w, 12);
    toward(named('shard').transform!.position, 0.5);
  }
  for (let i = 0; i < 60 && !done(); i++) tick({});
  return { ...d, steps, most };
}
