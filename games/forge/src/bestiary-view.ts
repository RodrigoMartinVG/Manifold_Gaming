import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { Entity, World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import foundry from '../assets/foundry.glb?url';
import made from '../assets/foundry.json' with { type: 'json' };
import { BESTIARY, foeOf } from './bestiary';
import { AIMING } from './rules';

/**
 * THE BESTIARY, DRAWN (the forge's S4b): what the forge's view adds to its monsters, only the view's.
 *
 *   - **The crawler** (`art/foundry.py`, one mesh on seven bones): its body where its body is between the last two steps, turned toward where it
 *     looks (at most `TURN` a second); its six legs swing by the distance it really walked, three at a time (the front
 *     and back of one side with the middle of the other: a stride every `STRIDE` reaches), each lifted as it comes
 *     forward; in the air its legs reach forward and its nose follows its rise and fall; struck, its fire flares; down,
 *     it rolls over, curls its legs and its fire goes out.
 *   - **The sentry** (its model the presentation's, `art/sentry.py`): while it aims (the world's `forge.aiming`, granted
 *     at most two at once), a flare grows at its eye through its wind-up, flickering: what the player sees before the
 *     burst, as it is heard (`forge.aim`).
 */
export const STRIDE = 2.2;
const TURN = (720 * Math.PI) / 180;
const SWING = 0.5;
const LIFT = 0.45;
/** Its eye from its body's middle: up, and forward along where it looks (the model's `eye`, `art/sentry.py`). */
const EYE = { up: 0.645, ahead: 0.17 } as const;
/** The tripod: each leg's phase (the front and back of a side with the middle of the other). */
const LEG_PHASE: Readonly<Record<string, number>> = { l1: 0, r2: 0, l3: 0, r1: Math.PI, l2: Math.PI, r3: Math.PI };
/** What a crawler's crust takes on, struck (its emissive at the flash's height). */
const WARM = new THREE.Color(0.22, 0.07, 0.02);

type Crawler = {
  root: THREE.Object3D;
  /** Its legs' bones, each with its turn at rest (what the view's turn is put before). */
  legs: { node: THREE.Object3D; rest: THREE.Quaternion; side: number; offset: number }[];
  glowing: { material: THREE.MeshStandardMaterial; glow: THREE.Color }[];
  materials: THREE.MeshStandardMaterial[];
  phase: number;
  turn: number;
  flash: number;
  last: THREE.Vector3 | null;
  before: THREE.Vector3;
};

export function mountBestiary(page: GamePage): Piece {
  const { scene } = page.stage;
  let template: THREE.Object3D | null = null;
  let world: World | null = null;
  const crawlers = new Map<number, Crawler>();
  const at = new THREE.Vector3();
  const now = new THREE.Vector3();
  const turn = new THREE.Euler();

  // The sentry's flare: one glowing sprite a sentry aiming (a soft round light, drawn over what is behind it).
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

  const forget = (id: number) => {
    const d = crawlers.get(id);
    if (!d) return;
    scene.remove(d.root);
    for (const m of d.materials) m.dispose();
    crawlers.delete(id);
  };
  const dropFlare = (id: number) => {
    const s = flares.get(id);
    if (!s) return;
    scene.remove(s);
    flares.delete(id);
  };
  const clear = () => {
    for (const id of [...crawlers.keys()]) forget(id);
    for (const id of [...flares.keys()]) dropFlare(id);
  };
  const make = (e: Entity): Crawler | null => {
    if (!template) return null;
    // (Its skeleton its own: a skinned mesh's copy must be bound to the copy's bones.)
    const root = cloneSkeleton(template);
    const materials: THREE.MeshStandardMaterial[] = [];
    const glowing: Crawler['glowing'] = [];
    // Its own materials (its flash and its fire going out are its own), each remembering its glow.
    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    root.traverse((o) => {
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
    const legs = Object.keys(made.crawler.hips).flatMap((key) => {
      const node = root.getObjectByName(`crawler_leg_${key}`);
      return node
        ? [{ node, rest: node.quaternion.clone(), side: key.startsWith('l') ? -1 : 1, offset: LEG_PHASE[key] ?? 0 }]
        : [];
    });
    scene.add(root);
    const f = e.character!.facing;
    return {
      root,
      legs,
      glowing,
      materials,
      phase: 0,
      turn: Math.atan2(-f[0], -f[2]),
      flash: 0,
      last: null,
      before: new THREE.Vector3(...e.transform!.position),
    };
  };

  page.assets.use(
    foundry,
    (gltf) => {
      template = gltf.scene.getObjectByName('crawler') ?? null;
    },
    (error) => console.warn('the crawler did not load', error),
  );

  return {
    welcome() {
      clear();
    },
    beforeStep() {
      if (!world) return;
      for (const [id, d] of crawlers) {
        const e = world.entities.get(id);
        if (e?.transform) d.before.set(...e.transform.position);
      }
    },
    event(ev, w) {
      if (ev.type !== 'hurt') return;
      const d = crawlers.get(ev.target);
      if (d && w.entities.get(ev.target)) d.flash = 1;
    },
    frame({ world: w, alpha, dt, now: time }) {
      if (w !== world) {
        clear();
        world = w;
      }
      const seen = new Set<number>();
      const aiming = new Set<number>();
      for (const e of w.entities.values()) {
        const foe = foeOf(e);
        if (!foe || !e.transform || !e.character) continue;
        if (foe.kind === 'sentry') {
          const since = (e.game?.[AIMING] as { since: number } | undefined)?.since;
          if (since === undefined || (e.health && e.health.down >= 0)) continue;
          aiming.add(e.id);
          let s = flares.get(e.id);
          if (!s) {
            s = new THREE.Sprite(flareMaterial);
            s.renderOrder = 2;
            scene.add(s);
            flares.set(e.id, s);
          }
          const f = e.character.facing;
          const p = e.transform.position;
          s.position.set(p[0] + f[0] * EYE.ahead, p[1] + EYE.up, p[2] + f[2] * EYE.ahead);
          // Through its wind-up, it grows; it flickers as it holds.
          const through = Math.min(1, (w.tick - since + alpha) / Math.max(1, BESTIARY.sentry.windup));
          const size = (0.12 + 0.3 * through) * (0.9 + 0.1 * Math.sin(time / 30));
          s.scale.set(size, size, size);
          continue;
        }
        if (foe.kind !== 'crawler' || !e.body) continue;
        let d = crawlers.get(e.id);
        if (!d) {
          const fresh = make(e);
          if (!fresh) continue;
          crawlers.set(e.id, (d = fresh));
        }
        seen.add(e.id);
        const shape = e.body.shape;
        const foot = shape.kind === 'capsule' ? shape.halfHeight + shape.radius : 0;
        now.set(...e.transform.position);
        at.lerpVectors(d.before, now, alpha);
        const down = e.health && e.health.down >= 0 ? (w.tick - e.health.down + alpha) / 60 : -1;
        d.root.position.set(at.x, at.y - foot - (down >= 0 ? Math.min(1, down * 4) * 0.12 : 0), at.z);
        // Toward where it looks, at most TURN a second.
        const f = e.character.facing;
        const want = Math.atan2(-f[0], -f[2]);
        let by = want - d.turn;
        by = Math.atan2(Math.sin(by), Math.cos(by));
        d.turn += Math.max(-TURN * dt, Math.min(TURN * dt, by));
        const grounded = e.character.grounded;
        const vy = e.character.velocity?.[1] ?? 0;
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
          if (down >= 0) {
            // Curled under it, slowly.
            turn.set(0, 0, -leg.side * 0.9 * Math.min(1, down * 2));
          } else if (!grounded) {
            // Reaching forward as it leaps.
            turn.set(0, leg.side * 0.35, leg.side * 0.3);
          } else {
            const a = d.phase + leg.offset;
            turn.set(0, leg.side * swing * Math.sin(a), leg.side * LIFT * Math.min(1, speed / 3) * Math.max(0, Math.cos(a)));
          }
          // (In the body's frame: after its turn at rest.)
          leg.node.quaternion.setFromEuler(turn).multiply(leg.rest);
        }
        // Its fire: flaring when struck, going out once it is down.
        d.flash = Math.max(0, d.flash - dt * 7);
        const fire = down >= 0 ? Math.max(0, 1 - down / 1.5) : 0.85 + 0.15 * Math.sin(time / 140 + e.id);
        // (Its fire flares by half again; what does not glow warms a little: a hit seen, not a white shape.)
        for (const { material, glow } of d.glowing) {
          if (glow.r + glow.g + glow.b > 0) material.emissive.copy(glow).multiplyScalar(fire * (1 + 1.5 * d.flash));
          else material.emissive.copy(WARM).multiplyScalar(d.flash);
        }
      }
      for (const id of [...crawlers.keys()]) if (!seen.has(id)) forget(id);
      for (const id of [...flares.keys()]) if (!aiming.has(id)) dropFlare(id);
      page.container.dataset.aiming = String(aiming.size);
    },
    stop() {
      clear();
      flareTexture.dispose();
      flareMaterial.dispose();
    },
  };
}
