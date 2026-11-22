import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { Entity, World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import foundry from '../assets/foundry.glb?url';
import made from '../assets/foundry.json' with { type: 'json' };
import { BESTIARY, foeOf, type FoeKind } from './bestiary';
import { AIMING } from './rules';
import { meltOf } from './slag';

/**
 * THE BESTIARY, DRAWN (the forge's S4b, S5): what the forge's view adds to its monsters, only the view's.
 *
 *   - **The crawler** (`art/foundry.py`, one mesh on seven bones): its body where its body is between the last two steps,
 *     turned toward where it looks (at most `TURN` a second); its six legs swing by the distance it really walked, three
 *     at a time (the front and back of one side with the middle of the other: a stride every `STRIDE` reaches), each
 *     lifted as it comes forward; in the air its legs reach forward and its nose follows its rise and fall; struck, its
 *     fire flares; down, it rolls over, curls its legs and its fire goes out.
 *   - **The sentry** (its model the presentation's, `art/sentry.py`): while it aims (the world's `forge.aiming`, granted
 *     at most two at once), a flare grows at its eye through its wind-up, flickering: what the player sees before the
 *     burst, as it is heard (`forge.aim`).
 *   - (S5) **The turret** (`art/foundry.py`): its bracket turned to the wall it was put on (where it first faced, behind
 *     it), its head to where it looks, its gun to where it aims; its shells swing open through its wind-up (granted its
 *     aim: open, it can be hurt) and shut when it lets go; its sensor and its gun's slit glow, brighter open.
 *   - (S5) **The drone** (`art/foundry.py`): where its body is between the last two steps, turned to where it looks,
 *     leaning into how it moves; its rotors spinning; its charge brightening through its wind-up. Broken, it falls with
 *     its rotors slowing, tumbling, burning (a flare on it) until it bursts.
 *   - (S6) **The spitter** (`art/foundry.py`): gliding where its body is, turned to where it looks, its body heaving as it
 *     goes; through its wind-up (granted) it rears back, its jaw drops and its sac swells, glowing; as it spits, its head
 *     snaps forward and its sac empties; down, it sinks into its slick and its fire goes out.
 *   - (S6) **The nest** (`art/foundry.py`): on its wall, looking out; it breathes (its mouth and its glow), and as a
 *     crawler comes out of it its mouth gapes; broken, its fire dies.
 *   - (S6) **The slag walker** (its model the presentation's, `art/walker.py`): melted (`forge.melt`), it is gone into its
 *     puddle (its model hidden), a glowing pool where it fell that bubbles, brighter as it is about to rise; rising, its
 *     pool flares.
 */
export const STRIDE = 2.2;
const TURN = (720 * Math.PI) / 180;
const SWING = 0.5;
const LIFT = 0.45;
/** Its eye from its body's middle: up, and forward along where it looks (the model's `eye`, `art/sentry.py`). */
const EYE = { up: 0.645, ahead: 0.17 } as const;
/** The tripod: each leg's phase (the front and back of a side with the middle of the other). */
const LEG_PHASE: Readonly<Record<string, number>> = { l1: 0, r2: 0, l3: 0, r1: Math.PI, l2: Math.PI, r3: Math.PI };
/** What a monster's body takes on, struck (its emissive at the flash's height). */
const WARM = new THREE.Color(0.22, 0.07, 0.02);
/** (S5) How far a turret's shells swing open (radians), and how quickly they shut (a second's share a step). */
const SHELL_OPEN = (68 * Math.PI) / 180;
/** (S5) A drone's rotors' turn a second (radians), and how far it leans for each m/s it moves. */
const ROTOR = 50;
const LEAN = 0.07;

type Drawn = {
  kind: FoeKind;
  root: THREE.Object3D;
  glowing: { material: THREE.MeshStandardMaterial; glow: THREE.Color }[];
  materials: THREE.MeshStandardMaterial[];
  turn: number;
  flash: number;
  last: THREE.Vector3 | null;
  before: THREE.Vector3;
  /** The crawler's legs' bones, each with its turn at rest (what the view's turn is put before), and its stride's phase. */
  legs: { node: THREE.Object3D; rest: THREE.Quaternion; side: number; offset: number }[];
  phase: number;
  /** (S5) A turret's parts, where it first faced (its wall behind it), how open its shells are (0 to 1). */
  parts: Record<string, THREE.Object3D>;
  wall: number;
  open: number;
  /** (S5) A drone's rotors' turn, its tumble once broken. */
  spin: number;
  tumble: number;
  /** (S6) A spitter's spit (1 as it spits, down to 0), a nest's birth (the same); a spitter's sac, how full. */
  spat: number;
  sac: number;
};

export function mountBestiary(page: GamePage): Piece {
  const { scene } = page.stage;
  const templates = new Map<FoeKind, THREE.Object3D>();
  let world: World | null = null;
  const drawn = new Map<number, Drawn>();
  const at = new THREE.Vector3();
  const now = new THREE.Vector3();
  const turn = new THREE.Euler();

  // A flare: a soft round light, drawn over what is behind it (the sentry's eye aiming; a drone burning).
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,240,200,1)');
  gradient.addColorStop(0.25, 'rgba(255,170,70,0.9)');
  gradient.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const flareTexture = new THREE.CanvasTexture(canvas);
  flareTexture.colorSpace = THREE.SRGBColorSpace;
  const flareMaterial = new THREE.SpriteMaterial({
    map: flareTexture,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const flares = new Map<number, THREE.Sprite>();
  const flareAt = (id: number) => {
    let s = flares.get(id);
    if (!s) {
      s = new THREE.Sprite(flareMaterial);
      s.renderOrder = 2;
      scene.add(s);
      flares.set(id, s);
    }
    return s;
  };

  const forget = (id: number) => {
    const d = drawn.get(id);
    if (!d) return;
    scene.remove(d.root);
    for (const m of d.materials) m.dispose();
    drawn.delete(id);
  };
  const dropFlare = (id: number) => {
    const s = flares.get(id);
    if (!s) return;
    scene.remove(s);
    flares.delete(id);
  };
  const clear = () => {
    for (const id of [...drawn.keys()]) forget(id);
    for (const id of [...flares.keys()]) dropFlare(id);
  };
  const make = (e: Entity, kind: FoeKind): Drawn | null => {
    const template = templates.get(kind);
    if (!template) return null;
    // (Its skeleton its own: a skinned mesh's copy must be bound to the copy's bones.)
    const root = cloneSkeleton(template);
    const materials: THREE.MeshStandardMaterial[] = [];
    const glowing: Drawn['glowing'] = [];
    // Its own materials (its flash and its glow are its own), each remembering its glow.
    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const parts: Record<string, THREE.Object3D> = {};
    root.traverse((o) => {
      if (o.name.startsWith(`${kind}_`)) parts[o.name.slice(kind.length + 1)] = o;
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
      let material = own.get(o.material);
      if (!material) {
        material = o.material.clone();
        own.set(o.material, material);
        materials.push(material);
        glowing.push({ material, glow: material.emissive.clone() });
      }
      o.material = material;
      o.castShadow = true;
    });
    const legs =
      kind === 'crawler'
        ? Object.keys(made.crawler.hips).flatMap((key) => {
            const node = root.getObjectByName(`crawler_leg_${key}`);
            return node
              ? [{ node, rest: node.quaternion.clone(), side: key.startsWith('l') ? -1 : 1, offset: LEG_PHASE[key] ?? 0 }]
              : [];
          })
        : [];
    scene.add(root);
    const f = e.character!.facing;
    const facing = Math.atan2(-f[0], -f[2]);
    return {
      kind,
      root,
      glowing,
      materials,
      turn: facing,
      flash: 0,
      last: null,
      before: new THREE.Vector3(...e.transform!.position),
      legs,
      phase: 0,
      parts,
      wall: facing,
      open: 0,
      spin: 0,
      tumble: 0,
      spat: 0,
      sac: 0,
    };
  };

  // (S6) A walker's pool, while it lies melted: a disc of glowing slag at its feet, its own material (its glow its own).
  const poolShape = new THREE.CircleGeometry(0.75, 20);
  poolShape.rotateX(-Math.PI / 2);
  const pools = new Map<number, THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>>();
  const dropPool = (id: number) => {
    const p = pools.get(id);
    if (!p) return;
    scene.remove(p);
    p.material.dispose();
    pools.delete(id);
  };
  /** The presentation's object for an entity (what it drew with its model), found by the id it carries. */
  const objectOf = (id: number): THREE.Object3D | undefined => {
    for (const o of scene.children) if (o.userData.entity === id) return o;
    return undefined;
  };

  page.assets.use(
    foundry,
    (gltf) => {
      for (const kind of ['crawler', 'turret', 'drone', 'spitter', 'nest'] as const) {
        const node = gltf.scene.getObjectByName(kind);
        if (node) templates.set(kind, node);
      }
    },
    (error) => console.warn('the foundry did not load', error),
  );

  /** Toward where it looks, at most TURN a second. */
  const turnToward = (d: Drawn, e: Entity, dt: number) => {
    const f = e.character!.facing;
    let by = Math.atan2(-f[0], -f[2]) - d.turn;
    by = Math.atan2(Math.sin(by), Math.cos(by));
    d.turn += Math.max(-TURN * dt, Math.min(TURN * dt, by));
  };
  /** Its glow times `glow`, flaring when struck; what does not glow warms a little (a hit seen, not a white shape). */
  const shine = (d: Drawn, glow: number, dt: number) => {
    d.flash = Math.max(0, d.flash - dt * 7);
    for (const { material, glow: own } of d.glowing) {
      if (own.r + own.g + own.b > 0) material.emissive.copy(own).multiplyScalar(glow * (1 + 1.5 * d.flash));
      else material.emissive.copy(WARM).multiplyScalar(d.flash);
    }
  };

  /** THE CRAWLER, a frame. */
  const crawler = (d: Drawn, e: Entity, w: World, alpha: number, dt: number, time: number) => {
    const shape = e.body!.shape;
    const foot = shape.kind === 'capsule' ? shape.halfHeight + shape.radius : 0;
    now.set(...e.transform!.position);
    at.lerpVectors(d.before, now, alpha);
    const down = e.health && e.health.down >= 0 ? (w.tick - e.health.down + alpha) / 60 : -1;
    d.root.position.set(at.x, at.y - foot - (down >= 0 ? Math.min(1, down * 4) * 0.12 : 0), at.z);
    turnToward(d, e, dt);
    const grounded = e.character!.grounded;
    const vy = e.character!.velocity?.[1] ?? 0;
    // Down: it rolls over on its side; in the air, its nose follows its rise and fall.
    const roll = down >= 0 ? Math.min(1, down * 3) * 2.4 : 0;
    const nose = !grounded && down < 0 ? Math.max(-0.5, Math.min(0.5, vy * 0.07)) : 0;
    d.root.rotation.set(nose, d.turn, roll, 'YXZ');
    // Its legs: the phase on with the distance it really walked, three at a time, each lifted coming forward.
    const moved = d.last ? Math.hypot(at.x - d.last.x, at.z - d.last.z) : 0;
    d.last = (d.last ?? new THREE.Vector3()).copy(at);
    d.phase += (moved / (STRIDE * made.crawler.reach)) * 2 * Math.PI;
    const speed = dt > 0 ? moved / dt : 0;
    const swing = SWING * Math.min(1, speed / 3);
    for (const leg of d.legs) {
      if (down >= 0) turn.set(0, 0, -leg.side * 0.9 * Math.min(1, down * 2));
      else if (!grounded) turn.set(0, leg.side * 0.35, leg.side * 0.3);
      else {
        const a = d.phase + leg.offset;
        turn.set(0, leg.side * swing * Math.sin(a), leg.side * LIFT * Math.min(1, speed / 3) * Math.max(0, Math.cos(a)));
      }
      // (In the body's frame: after its turn at rest.)
      leg.node.quaternion.setFromEuler(turn).multiply(leg.rest);
    }
    shine(d, down >= 0 ? Math.max(0, 1 - down / 1.5) : 0.85 + 0.15 * Math.sin(time / 140 + e.id), dt);
  };

  /** (S5) THE TURRET, a frame. */
  const turret = (d: Drawn, e: Entity, w: World, alpha: number, dt: number) => {
    d.root.position.set(...e.transform!.position);
    turnToward(d, e, dt);
    // Its bracket to the wall behind where it first faced; its head to where it looks; its gun to where it aims.
    d.parts.mount?.rotation.set(0, d.wall, 0);
    d.parts.head?.rotation.set(0, d.turn, 0);
    d.parts.gun?.rotation.set(((e.character!.pitch ?? 0) * Math.PI) / 180, 0, 0);
    // Its shells: opening through its wind-up while its aim is granted; shutting, a third of a second.
    const since = (e.game?.[AIMING] as { since: number } | undefined)?.since;
    const opening = since !== undefined ? Math.min(1, (w.tick - since + alpha) / Math.max(1, BESTIARY.turret.windup)) : 0;
    d.open = since !== undefined ? Math.max(d.open, opening) : Math.max(0, d.open - dt * 3);
    const eased = d.open * d.open * (3 - 2 * d.open);
    d.parts.shell_l?.rotation.set(0, eased * SHELL_OPEN, 0);
    d.parts.shell_r?.rotation.set(0, -eased * SHELL_OPEN, 0);
    shine(d, 0.6 + 0.8 * eased, dt);
    return since !== undefined;
  };

  /** (S5) THE DRONE, a frame. */
  const drone = (d: Drawn, e: Entity, w: World, alpha: number, dt: number, time: number) => {
    now.set(...e.transform!.position);
    at.lerpVectors(d.before, now, alpha);
    d.root.position.copy(at);
    turnToward(d, e, dt);
    const down = e.health && e.health.down >= 0 ? (w.tick - e.health.down + alpha) / 60 : -1;
    // Leaning into how it moves: forward (along where it looks) and to its side.
    const v = e.character!.velocity ?? [0, 0, 0];
    const ahead = -Math.sin(d.turn) * v[0] - Math.cos(d.turn) * v[2];
    const side = Math.cos(d.turn) * v[0] - Math.sin(d.turn) * v[2];
    if (down >= 0) d.tumble += dt * 4;
    d.root.rotation.set(-LEAN * ahead + d.tumble * 0.7, d.turn, -LEAN * side + d.tumble, 'YXZ');
    // Its rotors: spinning, slowing to nothing once it is broken.
    d.spin += dt * ROTOR * (down >= 0 ? Math.max(0, 1 - down) : 1);
    for (let k = 1; k <= 4; k++) d.parts[`rotor_${k}`]?.rotation.set(0, (k % 2 === 0 ? 1 : -1) * d.spin, 0);
    // Its charge: brighter through its wind-up.
    const since = (e.game?.[AIMING] as { since: number } | undefined)?.since;
    const charge = since !== undefined ? Math.min(1, (w.tick - since + alpha) / Math.max(1, BESTIARY.drone.windup)) : 0;
    shine(d, down >= 0 ? 0.2 : 0.7 + 1.6 * charge, dt);
    // Burning as it falls.
    if (down >= 0) {
      const s = flareAt(e.id);
      s.position.copy(at);
      const size = 0.5 + 0.15 * Math.sin(time / 40 + e.id);
      s.scale.set(size, size, size);
    }
    return down >= 0;
  };

  /** (S6) THE SPITTER, a frame. */
  const spitter = (d: Drawn, e: Entity, w: World, alpha: number, dt: number, time: number) => {
    const shape = e.body!.shape;
    const foot = shape.kind === 'capsule' ? shape.halfHeight + shape.radius : 0;
    now.set(...e.transform!.position);
    at.lerpVectors(d.before, now, alpha);
    const down = e.health && e.health.down >= 0 ? (w.tick - e.health.down + alpha) / 60 : -1;
    const sunk = down >= 0 ? Math.min(1, down * 1.5) : 0;
    d.root.position.set(at.x, at.y - foot - sunk * 0.35, at.z);
    turnToward(d, e, dt);
    // Its body heaves as it glides (by how far it went).
    const moved = d.last ? Math.hypot(at.x - d.last.x, at.z - d.last.z) : 0;
    d.last = (d.last ?? new THREE.Vector3()).copy(at);
    d.phase += moved * 6;
    const heave = Math.sin(d.phase) * Math.min(1, dt > 0 ? moved / dt / 2 : 0);
    d.root.rotation.set(0, d.turn, 0, 'YXZ');
    d.root.scale.set(1 + 0.04 * heave, (1 - 0.6 * sunk) * (1 - 0.04 * heave), 1 + 0.04 * heave);
    // Its wind-up: rearing back, its jaw dropping, its sac swelling; its spit: a snap forward, its sac emptied.
    const since = (e.game?.[AIMING] as { since: number } | undefined)?.since;
    const through = since !== undefined ? Math.min(1, (w.tick - since + alpha) / Math.max(1, BESTIARY.spitter.windup)) : 0;
    d.spat = Math.max(0, d.spat - dt * 3);
    d.sac = since !== undefined ? Math.max(d.sac, through) : Math.max(0, d.sac - dt * 0.8);
    const sway = 0.04 * Math.sin(time / 300 + e.id);
    d.parts.neck?.rotation.set(0.55 * through - 0.5 * d.spat + sway, 0, 0);
    d.parts.jaw?.rotation.set(-0.6 * Math.max(through, d.spat), 0, 0);
    const sac = 1 + 0.35 * d.sac - 0.25 * d.spat + 0.03 * Math.sin(time / 180 + e.id);
    d.parts.sac?.scale.set(sac, sac, sac);
    shine(d, down >= 0 ? Math.max(0, 1 - down / 1.5) : 0.8 + 0.9 * Math.max(d.sac, d.spat), dt);
    return since !== undefined;
  };

  /** (S6) THE NEST, a frame. */
  const nest = (d: Drawn, e: Entity, w: World, alpha: number, dt: number, time: number) => {
    d.root.position.set(...e.transform!.position);
    d.root.rotation.set(0, d.wall, 0);
    const down = e.health && e.health.down >= 0 ? (w.tick - e.health.down + alpha) / 60 : -1;
    d.spat = Math.max(0, d.spat - dt * 1.5);
    const breath = 0.5 + 0.5 * Math.sin(time / 400 + e.id);
    const gape = down >= 0 ? 0 : 0.85 + 0.1 * breath + 0.6 * d.spat;
    d.parts.mouth?.scale.set(gape, gape, 1);
    shine(d, down >= 0 ? Math.max(0, 1 - down) : 0.6 + 0.4 * breath + 1.5 * d.spat, dt);
  };

  /** (S6) A WALKER MELTED, a frame: its model hidden, its pool at its feet, bubbling, flaring as it is about to rise. */
  const melted = (e: Entity, w: World, alpha: number, time: number) => {
    const melt = meltOf(e);
    if (!melt || !e.health || e.health.down < 0) return false;
    const object = objectOf(e.id);
    const since = (w.tick - melt.since + alpha) / 60;
    // (Through its first half second it slumps away; then it is only its pool.)
    if (object) object.visible = since < 0.45;
    let pool = pools.get(e.id);
    if (!pool) {
      pool = new THREE.Mesh(
        poolShape,
        new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0xff5a10, emissiveIntensity: 1, roughness: 0.35 }),
      );
      pool.renderOrder = 1;
      scene.add(pool);
      pools.set(e.id, pool);
    }
    const shape = e.body!.shape;
    const foot = shape.kind === 'capsule' ? shape.halfHeight + shape.radius : 0.8;
    const p = e.transform!.position;
    pool.position.set(p[0], p[1] - foot + 0.02, p[2]);
    const grown = Math.min(1, since * 2.5);
    const left = BESTIARY.walker.rise / 60 - since;
    const stir = left < 1 ? 1 + 2 * (1 - Math.max(0, left)) : 1;
    pool.scale.setScalar(0.3 + 0.7 * grown + 0.05 * Math.sin(time / 120 + e.id) * stir);
    pool.material.emissiveIntensity = (0.9 + 0.3 * Math.sin(time / 90 + e.id)) * stir;
    // Its bubbles: now and then, more as it stirs.
    if (Math.random() < 0.06 * stir)
      page.particles.adds.spawn({
        kind: 'spark',
        at: new THREE.Vector3(p[0] + (Math.random() - 0.5) * 1.1, p[1] - foot + 0.05, p[2] + (Math.random() - 0.5) * 1.1),
        velocity: new THREE.Vector3(0, 0.6 + Math.random() * 0.6, 0),
        life: 0.5,
        size: [0.05, 0.01],
        stops: [
          [0, 1, 0.7, 0.3, 1],
          [1, 0.8, 0.2, 0.05, 0],
        ],
        gravity: 0.5,
        drag: 0.5,
        stretch: 0,
      });
    return true;
  };

  return {
    welcome() {
      clear();
      for (const id of [...pools.keys()]) dropPool(id);
    },
    beforeStep() {
      if (!world) return;
      for (const [id, d] of drawn) {
        const e = world.entities.get(id);
        if (e?.transform) d.before.set(...e.transform.position);
      }
    },
    event(ev, w) {
      // (S6) A spitter spitting; a nest giving birth (heard at it).
      if (ev.type === 'fired') {
        const d = drawn.get(ev.from);
        if (d?.kind === 'spitter') d.spat = 1;
        return;
      }
      if (ev.type === 'sound' && ev.sound === 'forge.birth') {
        const d = drawn.get(ev.source);
        if (d) d.spat = 1;
        return;
      }
      if (ev.type !== 'hurt') return;
      const d = drawn.get(ev.target);
      if (d && w.entities.get(ev.target)) d.flash = 1;
    },
    frame({ world: w, alpha, dt, now: time }) {
      if (w !== world) {
        clear();
        world = w;
      }
      const seen = new Set<number>();
      const lit = new Set<number>();
      let aiming = 0;
      const pooled = new Set<number>();
      for (const e of w.entities.values()) {
        const foe = foeOf(e);
        if (!foe || !e.transform || !e.character) continue;
        if (foe.kind === 'walker') {
          if (melted(e, w, alpha, time)) pooled.add(e.id);
          else {
            const object = objectOf(e.id);
            if (object && !object.visible) object.visible = true;
          }
          continue;
        }
        if (foe.kind === 'sentry') {
          const since = (e.game?.[AIMING] as { since: number } | undefined)?.since;
          if (since === undefined || (e.health && e.health.down >= 0)) continue;
          aiming++;
          lit.add(e.id);
          const s = flareAt(e.id);
          const f = e.character.facing;
          const p = e.transform.position;
          s.position.set(p[0] + f[0] * EYE.ahead, p[1] + EYE.up, p[2] + f[2] * EYE.ahead);
          // Through its wind-up, it grows; it flickers as it holds.
          const through = Math.min(1, (w.tick - since + alpha) / Math.max(1, BESTIARY.sentry.windup));
          const size = (0.12 + 0.3 * through) * (0.9 + 0.1 * Math.sin(time / 30));
          s.scale.set(size, size, size);
          continue;
        }
        if (!e.body) continue;
        let d = drawn.get(e.id);
        if (!d) {
          const fresh = make(e, foe.kind);
          if (!fresh) continue;
          drawn.set(e.id, (d = fresh));
        }
        seen.add(e.id);
        if (foe.kind === 'crawler') crawler(d, e, w, alpha, dt, time);
        else if (foe.kind === 'turret') {
          if (turret(d, e, w, alpha, dt)) aiming++;
        } else if (foe.kind === 'drone') {
          if (drone(d, e, w, alpha, dt, time)) lit.add(e.id);
          else if (e.game?.[AIMING]) aiming++;
        } else if (foe.kind === 'spitter') {
          if (spitter(d, e, w, alpha, dt, time)) aiming++;
        } else if (foe.kind === 'nest') nest(d, e, w, alpha, dt, time);
      }
      for (const id of [...pools.keys()]) if (!pooled.has(id)) dropPool(id);
      for (const id of [...drawn.keys()]) if (!seen.has(id)) forget(id);
      for (const id of [...flares.keys()]) if (!lit.has(id)) dropFlare(id);
      page.container.dataset.aiming = String(aiming);
    },
    stop() {
      clear();
      for (const id of [...pools.keys()]) dropPool(id);
      poolShape.dispose();
      flareTexture.dispose();
      flareMaterial.dispose();
    },
  };
}
