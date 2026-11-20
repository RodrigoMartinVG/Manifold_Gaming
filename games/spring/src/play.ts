import { terrainNavOf } from '@manifold/bots';
import type { Vec3 } from '@manifold/common';
import { component, type Entity } from '@manifold/core';
import { BEAM, ORDER, ROT, SHINE, WOLF, type Rot } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { SPRING_CARTRIDGE, springDone } from './cartridge';
import { shieldOfKnight } from './rules';

/**
 * A LEVEL OF THE SPRING, PLAYED (the forest's F5d): as a player does, from what the level says, its bots thinking as
 * a page hosting the match has them. Walking near the Rot (running is loud); the light held up on the Rot from a few
 * meters, and on every wolf of the Rot that comes, aimed at it until it is purified, waiting for the light to come
 * back when there is little left. (The forest's F10d) Its two halves, each its encounters in order and the valley
 * between them, run across until 30 m short: the light (in the spring its three stones, then its wolf, then into the
 * spring; in the ruins the light on the mirror under the gate's crystal, the wolf inside, the fox ordered onto the
 * plate and the door it holds open; in the cave the wolf at its mouth, the veil, the two behind it) and the return (in
 * the lake swum out and dived to the stone of the Rot on its bottom; on the young stag, the grove's step leapt; the ride
 * back to the spring along the navigation's way, at a gallop).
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
    const was = me().character!.riding;
    step(input as never);
    steps++;
    // (Getting on or off puts the knight on the seat or beside its mount: that move is riding's, not a jump in its place.)
    if (me().character!.riding === was) most = Math.max(most, Math.hypot(at()[0] - last[0], at()[2] - last[2]));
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
  /** Walking (or swimming, or riding) to (x, z), meeting what comes on the way: whether it got within `near`. */
  const toward = (p: readonly number[], near = 0.5, limit = 2400, run = false) => {
    for (let i = 0; i < limit && !done(); i++) {
      if (coming()) fight();
      if (flat(at(), p) < near) return true;
      tick({ move: way(at(), p), ...(run ? { run: true } : {}) });
    }
    return flat(at(), p) < near;
  };
  /** Onto the young stag: beside it, `use`. */
  const mount = () => {
    const stag = named('young_stag');
    toward(stag.transform!.position, 1.3);
    tick({ use: true });
    tick({});
    return me().character!.riding !== undefined;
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

  /** The wolves of the Rot within `r` m of (x, z). */
  const wolvesNear = (x: number, z: number, r: number) => wolves().filter((w) => flat(w.transform!.position, [x, 0, z]) < r);
  /**
   * Across the valley to (x, z) along the navigation's way over its ground (its walls are the level's to go round,
   * by `through`), meeting what comes; running (loud) until 30 m short, then walking.
   */
  const travel = (
    x: number,
    z: number,
    through: readonly (readonly number[])[] = [],
    body?: NonNullable<Parameters<typeof terrainNavOf>[1]>['body'],
  ) => {
    for (const p of through) toward(p, 0.8, 2400, flat(at(), [x, 0, z]) > 30);
    const nav = terrainNavOf(world(), { ...(body ? { body } : {}), avoid: ['water'] });
    const path = nav?.path([...at()], [x, at()[1], z]) ?? [[x, 0, z]];
    for (const p of path) toward(p, 1.5, 2400, flat(at(), [x, 0, z]) > 30);
    toward([x, 0, z], 0.5);
  };
  /** The young stag's body, for the navigation's way at a gallop. */
  const STAG = { radius: 0.55, halfHeight: 0.3, stepUp: 0.35, jumpUp: 0, jumpAcross: 0, speed: 11, climbSpeed: 0, gravity: 9.81 };

  /** THE DARK SPRING: its three stones, its wolf, and into it (a well: its light back). */
  const spring = () => {
    for (const name of ['stone_west', 'stone_east', 'stone_north']) clean(named(name));
    rest(80);
    for (const w of wolvesNear(0, -165, 60)) purify(w, 11);
    toward(named('spring').transform!.position, 0.5);
  };
  /** THE RUINS: the light on the mirror under the gate's crystal, the wolf inside, the fox onto the plate, the door. */
  const ruins = () => {
    const mirror = named('mirror').transform!.position;
    toward([mirror[0], 0, mirror[2] + 5], 0.25);
    for (let i = 0; i < 300 && world().signal('gate_open') === 0 && !done(); i++) tick({ face: [0, 0, -1], [SHINE]: true });
    for (let i = 0; i < 80; i++) tick({});
    // Through the gate, the wolf inside purified from it.
    toward([135, 0, -24.5], 0.4);
    const inside = wolvesNear(140, -34, 8)[0];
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
    toward(named('room').transform!.position, 0.5);
  };
  /** THE CAVE: the wolf at its mouth, from outside; inside, the light back at the well; the veil; the wolves behind it. */
  const cave = () => {
    toward([157, 0, -30], 0.4);
    const first = wolvesNear(168, -35, 6)[0];
    if (first) purify(first, 13);
    toward(named('inside').transform!.position, 0.5);
    rest(100);
    const veil = named('veil');
    toward([166.5, 0, -24], 0.3);
    purify(veil, 6);
    fight();
    rest(80);
    toward([174.5, 0, -24], 0.4);
    for (const w of wolvesNear(180, -30, 10)) purify(w, 12);
    toward(named('shard').transform!.position, 0.5);
  };
  /** THE LAKE: out into the water and across it, swimming hard, to above the stone of the Rot; down to it; the light on it; back to the shore. */
  const lake = () => {
    const veil = named('veil');
    const v = veil.transform!.position;
    toward([v[0] + 3.5, 0, v[2]], 0.3, 3000, true);
    for (let i = 0; i < 300 && at()[1] > v[1] + 0.4 && !done(); i++) tick({ crouch: true, face: [-1, 0, 0] });
    for (let i = 0; i < 600 && world().entities.has(veil.id) && !done(); i++)
      tick({ crouch: true, face: [-1, 0, 0], [SHINE]: true });
    // Up, and back to the shore it came from, swimming hard.
    for (let i = 0; i < 120 && !done(); i++) tick({ jump: i % 2 === 0, face: [1, 0, 0] });
    toward([-50, 0, 110], 0.8, 3000, true);
  };
  /** THE YOUNG STAG: on it; to the grove's step, and over it with a leap; into the grove. */
  const stag = () => {
    mount();
    const step = named('step').transform!.position;
    toward([step[0], 0, step[2] + 6], 0.4);
    for (let i = 0; i < 30; i++) tick({ face: [0, 0, -1] });
    for (let i = 0; i < 300 && at()[2] > step[2] + 1.9 && !done(); i++) tick({ move: [0, 0, -1] });
    for (let i = 0; i < 20; i++) tick({ move: [0, 0, -1], jump: true });
    toward(named('grove').transform!.position, 0.5);
  };
  /** THE RIDE BACK: out of the grove over its step, round its west wall, the navigation's way to the spring at a gallop. */
  const ride = () => {
    const step = named('step').transform!.position;
    toward([step[0], 0, step[2] - 6], 0.4);
    for (let i = 0; i < 30; i++) tick({ face: [0, 0, 1] });
    for (let i = 0; i < 300 && at()[2] < step[2] - 1.9 && !done(); i++) tick({ move: [0, 0, 1] });
    for (let i = 0; i < 20; i++) tick({ move: [0, 0, 1], jump: true });
    for (let i = 0; i < 40; i++) tick({ move: [0, 0, 1], run: true });
    const goal = named('spring').transform!.position;
    travel(
      goal[0],
      goal[2],
      [
        [4, 0, -14],
        [4, 0, -42],
      ],
      STAG,
    );
    toward(goal, 0.5, 600, true);
  };

  for (let i = 0; i < 30; i++) tick({});
  if (id === 'light') {
    spring();
    // East across the valley to the ruins' well.
    const ruinsWell = named('ruins').transform!.position;
    travel(ruinsWell[0], ruinsWell[2]);
    ruins();
    // Out of the shard's room by its door, through the courtyard and its gate, round the ruins to the cave's mouth.
    travel(154, -30, [
      [144.5, 0, -30],
      [141, 0, -30],
      [135, 0, -26],
      [135, 0, -18],
      [153, 0, -18],
    ]);
    cave();
  } else if (id === 'return') {
    lake();
    // Up the valley to the clearing.
    const clearing = named('clearing').transform!.position;
    travel(clearing[0], clearing[2]);
    stag();
    ride();
  }
  for (let i = 0; i < 60 && !done(); i++) tick({});
  return { ...d, steps, most };
}
