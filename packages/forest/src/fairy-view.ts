import * as THREE from 'three';
import { component, FLY, type World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import fairyGlb from '../assets/fairy.glb?url';
import { FAIRY } from './fairy';

/**
 * THE FAIRY, DRAWN (the forest's F9, decision 0037: "wings drawn in the view"): her model (`art/fairy.py`), where her
 * body is between the last two steps, turned to where she looks and tilted forward with her speed; her wings by her
 * state, as the creatures' legs are (F5): beating while she flies up or holds her height, spread while she glides down,
 * folded behind her on the ground. She glows with her light: her wings brighter the fuller it is, and a light of the
 * stage's pool round her (asked for each frame, as the flashes are: the pool keeps its number of lights).
 */
const BEAT = 38;
// (Her own light, and her wings' glow: brighter, the floor's bloom made a white blaze of her, measured in a picture.)
const GLOW = { radius: 3, intensity: 1.6, color: 0xbff0e8 } as const;

type Drawn = {
  root: THREE.Object3D;
  wings: { node: THREE.Object3D; side: number; lower: boolean }[];
  glow: THREE.MeshStandardMaterial[];
  before: THREE.Vector3;
};

export function mountFairy(page: GamePage): Piece {
  const { scene } = page.stage;
  let template: THREE.Object3D | null = null;
  let world: World | null = null;
  const drawn = new Map<number, Drawn>();
  const at = new THREE.Vector3();
  const now = new THREE.Vector3();

  const forget = (id: number) => {
    const d = drawn.get(id);
    if (!d) return;
    scene.remove(d.root);
    for (const m of d.glow) m.dispose();
    drawn.delete(id);
  };
  const clear = () => {
    for (const id of [...drawn.keys()]) forget(id);
  };

  page.assets.use(
    fairyGlb,
    (gltf) => {
      template = gltf.scene.getObjectByName('fairy') ?? null;
    },
    (error) => console.warn('the fairy did not load', error),
  );

  return {
    welcome() {
      clear();
    },
    beforeStep() {
      if (!world) return;
      for (const [id, d] of drawn) {
        const e = world.entities.get(id);
        if (e?.transform) d.before.set(...e.transform.position);
      }
    },
    frame({ world: w, alpha, now: time }) {
      if (w !== world) {
        clear();
        world = w;
      }
      const seen = new Set<number>();
      for (const e of w.entities.values()) {
        if (!component(e, FAIRY) || !e.transform || !e.character) continue;
        let d = drawn.get(e.id);
        if (!d) {
          if (!template) continue;
          const root = template.clone(true);
          const glow: THREE.MeshStandardMaterial[] = [];
          const wings: Drawn['wings'] = [];
          root.traverse((o) => {
            if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.name === 'wing') {
              o.material = o.material.clone();
              const m = o.material as THREE.MeshStandardMaterial;
              m.transparent = true;
              m.opacity = 0.75;
              m.side = THREE.DoubleSide;
              glow.push(m);
            }
          });
          for (const [key, side, lower] of [
            ['l', -1, false],
            ['r', 1, false],
            ['l2', -1, true],
            ['r2', 1, true],
          ] as const) {
            const node = root.getObjectByName(`fairy_wing_${key}`);
            if (node) wings.push({ node, side, lower });
          }
          scene.add(root);
          d = { root, wings, glow, before: new THREE.Vector3(...e.transform.position) };
          drawn.set(e.id, d);
        }
        seen.add(e.id);
        const c = e.character;
        const s = e.body?.shape;
        const foot = s?.kind === 'capsule' ? s.halfHeight + s.radius : 0;
        now.set(...e.transform.position);
        at.lerpVectors(d.before, now, alpha);
        d.root.position.set(at.x, at.y - foot, at.z);
        const v = c.velocity;
        const speed = Math.hypot(v[0], v[2]);
        d.root.rotation.set(-Math.min(0.5, speed / 14), Math.atan2(-c.facing[0], -c.facing[2]), 0, 'YXZ');
        // Her wings: beating, spread or folded, by what she does.
        const flying = c.mode === 'fly';
        const beating = flying && v[1] > -1.5;
        for (const wing of d.wings) {
          const back = wing.lower ? 0.35 : 0.25;
          const angle = !flying
            ? 1.25 // folded behind her
            : beating
              ? back + 0.75 * Math.sin(time / (1000 / BEAT) + (wing.lower ? 0.6 : 0))
              : 0.1 + 0.05 * Math.sin(time / 400); // spread, gliding
          wing.node.rotation.set(0, -wing.side * angle, wing.side * (flying ? 0.15 : 0.4));
        }
        // Her glow, as full as her light.
        const fuel = (c.fuel ?? FLY.most) / (c.movement.fly?.most ?? FLY.most);
        for (const m of d.glow) m.emissiveIntensity = 0.15 + 0.5 * fuel;
        page.stage.lights.ask({
          key: `fairy ${e.id}`,
          at: [at.x, at.y + 0.1, at.z],
          radius: GLOW.radius,
          intensity: GLOW.intensity * fuel,
          color: GLOW.color,
          decay: 2,
          priority: 1,
        });
      }
      for (const id of [...drawn.keys()]) if (!seen.has(id)) forget(id);
    },
    stop: clear,
  };
}
