import * as THREE from 'three';
import { component, type Entity, type World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import spring from '../assets/spring.glb?url';
import made from '../assets/spring.json' with { type: 'json' };
import { ROT, type Rot } from './beam';
import { CREATURE, type Creature } from './creatures';

/**
 * THE CREATURES, DRAWN (the forest's F5c, decision 0032: "a body of its own size, its legs kinematic from its state"):
 * each creature its model (`art/spring.py`: a node, its four legs and its tail its children), where its body is
 * between the last two steps, turned to where it looks; its legs swing by the distance it really walked, a trot (the
 * front left with the back right), one stride every `STRIDE` leg lengths, wider the faster it goes; its tail wags.
 * A wolf the Rot is on is dark, its eyes violet, and goes back to its grey as it is cleaned.
 */
export const STRIDE = 2.6;
const SWING = 0.6;
const DARK = new THREE.Color(0x1c1822);
const VIOLET = new THREE.Color(0xa070ff);

type Drawn = {
  root: THREE.Object3D;
  legs: { node: THREE.Object3D; offset: number }[];
  tail: THREE.Object3D | null;
  tinted: { material: THREE.MeshStandardMaterial; color: THREE.Color; glow: THREE.Color }[];
  kind: Creature['kind'];
  phase: number;
  /** Where it was drawn last (x, z), and where its body was at the step before the last. */
  last: THREE.Vector3 | null;
  before: THREE.Vector3;
};

export function mountCreatures(page: GamePage): Piece {
  const { scene } = page.stage;
  let templates: Map<string, THREE.Object3D> | null = null;
  let world: World | null = null;
  const drawn = new Map<number, Drawn>();
  const at = new THREE.Vector3();
  const now = new THREE.Vector3();

  const forget = (id: number) => {
    const d = drawn.get(id);
    if (!d) return;
    scene.remove(d.root);
    for (const t of d.tinted) t.material.dispose();
    drawn.delete(id);
  };
  const clear = () => {
    for (const id of [...drawn.keys()]) forget(id);
  };
  const make = (e: Entity, kind: Creature['kind']): Drawn | null => {
    const template = templates?.get(kind);
    if (!template) return null;
    const root = template.clone(true);
    const tinted: Drawn['tinted'] = [];
    // Its own materials (a wolf's darkness is its own), each remembering its color and its glow.
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
      const material = o.material.clone();
      o.material = material;
      tinted.push({ material, color: material.color.clone(), glow: material.emissive.clone() });
    });
    const legs = (['fl', 'br', 'fr', 'bl'] as const).flatMap((k, i) => {
      const node = root.getObjectByName(`${kind}_leg_${k}`);
      return node ? [{ node, offset: i < 2 ? 0 : Math.PI }] : [];
    });
    scene.add(root);
    const p = e.transform!.position;
    return {
      root,
      legs,
      tail: root.getObjectByName(`${kind}_tail`) ?? null,
      tinted,
      kind,
      phase: 0,
      last: null,
      before: new THREE.Vector3(...p),
    };
  };

  page.assets.use(
    spring,
    (gltf) => {
      templates = new Map();
      for (const kind of Object.keys(made.creatures)) {
        const node = gltf.scene.getObjectByName(kind);
        if (node) templates.set(kind, node);
      }
    },
    (error) => console.warn('the creatures did not load', error),
  );

  return {
    welcome() {
      clear();
    },
    beforeStep() {
      // Where each body is before the step: what the drawing goes from, towards where the step leaves it.
      if (!world) return;
      for (const [id, d] of drawn) {
        const e = world.entities.get(id);
        if (e?.transform) d.before.set(...e.transform.position);
      }
    },
    frame({ world: w, alpha, dt, now: time }) {
      if (w !== world) {
        clear();
        world = w;
      }
      const seen = new Set<number>();
      for (const e of w.entities.values()) {
        const kind = component<Creature>(e, CREATURE)?.kind;
        if (!kind || !e.transform || !e.character || !e.body) continue;
        let d = drawn.get(e.id);
        if (!d || d.kind !== kind) {
          forget(e.id);
          const fresh = make(e, kind);
          if (!fresh) continue;
          drawn.set(e.id, (d = fresh));
        }
        seen.add(e.id);
        const shape = e.body.shape;
        const foot = shape.kind === 'capsule' ? shape.halfHeight + shape.radius : 0;
        now.set(...e.transform.position);
        at.lerpVectors(d.before, now, alpha);
        d.root.position.set(at.x, at.y - foot, at.z);
        const f = e.character.facing;
        d.root.rotation.set(0, Math.atan2(-f[0], -f[2]), 0);
        // The legs: the phase goes on with the distance it really walked, the swing wider the faster it goes.
        const moved = d.last ? Math.hypot(at.x - d.last.x, at.z - d.last.z) : 0;
        d.last = (d.last ?? new THREE.Vector3()).copy(at);
        const info = made.creatures[kind];
        d.phase += (moved / (STRIDE * info.leg)) * 2 * Math.PI;
        const speed = dt > 0 ? moved / dt : 0;
        const swing = SWING * Math.min(1, speed / 2);
        for (const leg of d.legs) leg.node.rotation.x = swing * Math.sin(d.phase + leg.offset);
        if (d.tail) {
          d.tail.rotation.y = 0.25 * Math.sin(time / 180);
          d.tail.rotation.x = Math.min(0.5, speed / 12);
        }
        // The Rot on it: dark, its eyes violet, back to its own as it is cleaned.
        const rot = component<Rot>(e, ROT);
        const dark = rot && !rot.purified ? Math.min(1, 0.25 + rot.amount) : 0;
        for (const t of d.tinted) {
          t.material.color.copy(t.color).lerp(DARK, dark * 0.85);
          if (t.glow.r + t.glow.g + t.glow.b > 0) t.material.emissive.copy(t.glow).lerp(VIOLET, dark);
        }
      }
      for (const id of [...drawn.keys()]) if (!seen.has(id)) forget(id);
    },
    stop: clear,
  };
}
