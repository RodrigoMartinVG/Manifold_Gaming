import * as THREE from 'three';
import { component, type World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import { BEAM, CRYSTAL, ROT, SHIELD, type Crystal, type Rot, type Shield } from './beam';
import { CREATURE } from './creatures';

/**
 * THE SHIELD'S LIGHT, DRAWN (the forest's F5b): what the simulation's beam is, seen.
 *
 * - **The beam:** a cone of light, as long as its reach and as wide as its half-angle, from every shield held up; and
 *   for this page's player, a spotlight along it (one, always in the scene and dark when the shield is down: a light
 *   added or taken away would make three.js build its shaders again).
 * - **The Rot** on what is not a creature (the creatures' view darkens those): a shadow round it, as thick as what is
 *   left of it, gone when it is purified.
 * - **A crystal** the beam is on: a glow round it.
 */
export function mountBeam(page: GamePage): Piece {
  const { scene } = page.stage;
  const cones = new Map<number, THREE.Mesh>();
  const shadows = new Map<number, THREE.Mesh>();
  const glows = new Map<number, THREE.Mesh>();
  const radius = BEAM.range * Math.tan((BEAM.half * Math.PI) / 180);
  // A cone along its +Y, its tip at its origin: turned so +Y is where the beam goes. Its light fades along it, from
  // the shield to its reach (a color per vertex, black at the far end: added to the picture, black adds nothing);
  // even, seen from behind along its axis, its layers made a bright disc. A haze: what reads as light is the
  // spotlight's patch on the ground and on what it meets.
  const coneGeometry = new THREE.ConeGeometry(radius, BEAM.range, 24, 4, true);
  coneGeometry.translate(0, -BEAM.range / 2, 0);
  coneGeometry.rotateX(Math.PI);
  const ys = coneGeometry.getAttribute('position');
  const fade: number[] = [];
  for (let i = 0; i < ys.count; i++) {
    const k = Math.max(0, 1 - ys.getY(i) / BEAM.range) ** 1.6;
    fade.push(k, k, k);
  }
  coneGeometry.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3));
  const coneMaterial = new THREE.MeshBasicMaterial({
    color: 0xfff1c4,
    vertexColors: true,
    transparent: true,
    opacity: 0.07,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sphere = new THREE.SphereGeometry(1, 16, 12);
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x140f1c, transparent: true, depthWrite: false });
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: 0x9fe8e8,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spot = new THREE.SpotLight(0xfff1c4, 0, BEAM.range * 1.6, (BEAM.half * 2.2 * Math.PI) / 180, 0.4, 1.2);
  scene.add(spot, spot.target);
  const up = new THREE.Vector3(0, 1, 0);
  const way = new THREE.Vector3();
  const from = new THREE.Vector3();
  let world: World | null = null;

  const drop = (map: Map<number, THREE.Mesh>, id: number) => {
    const m = map.get(id);
    if (!m) return;
    scene.remove(m);
    if (map === shadows) (m.material as THREE.Material).dispose();
    map.delete(id);
  };
  const clear = () => {
    for (const map of [cones, shadows, glows]) for (const id of [...map.keys()]) drop(map, id);
  };
  const mesh = (map: Map<number, THREE.Mesh>, id: number, make: () => THREE.Mesh) => {
    let m = map.get(id);
    if (!m) {
      m = make();
      m.frustumCulled = false;
      scene.add(m);
      map.set(id, m);
    }
    return m;
  };

  return {
    welcome() {
      clear();
    },
    frame({ world: w, hero }) {
      if (w !== world) {
        clear();
        world = w;
      }
      const seen = new Set<number>();
      let lit = false;
      for (const e of w.entities.values()) {
        const shield = component<Shield>(e, SHIELD);
        const rot = component<Rot>(e, ROT);
        const crystal = component<Crystal>(e, CRYSTAL);
        if (!e.transform) continue;
        const p = e.transform.position;
        if (shield?.on && e.character) {
          // Where it goes: where it looks, tilted down as the simulation's rays are, and with its aim (F7).
          const f = e.character.facing;
          const tilt = ((BEAM.tilt - e.character.pitch) * Math.PI) / 180;
          way.set(f[0] * Math.cos(tilt), -Math.sin(tilt), f[2] * Math.cos(tilt)).normalize();
          from.set(p[0] + f[0] * 0.35, p[1] + 0.3, p[2] + f[2] * 0.35);
          const cone = mesh(cones, e.id, () => new THREE.Mesh(coneGeometry, coneMaterial));
          cone.position.copy(from);
          cone.quaternion.setFromUnitVectors(up, way);
          seen.add(e.id);
          if (e === hero) {
            spot.position.copy(from);
            spot.target.position.copy(from).addScaledVector(way, BEAM.range);
            lit = true;
          }
        }
        if (rot && !component(e, CREATURE)) {
          const s = e.body?.shape;
          const size = s?.kind === 'box' ? Math.max(...s.halfExtents) * 1.45 : 1;
          const shadow = mesh(shadows, e.id, () => new THREE.Mesh(sphere, shadowMaterial.clone()));
          shadow.position.set(...p);
          shadow.scale.setScalar(size * (0.9 + 0.2 * rot.amount));
          (shadow.material as THREE.MeshBasicMaterial).opacity = 0.7 * rot.amount;
          shadow.visible = rot.amount > 0;
          seen.add(-e.id - 1);
        }
        if (crystal) {
          const glow = mesh(glows, e.id, () => new THREE.Mesh(sphere, glowMaterial));
          glow.position.set(...p);
          glow.scale.setScalar(0.9);
          glow.visible = crystal.lit;
        }
      }
      spot.intensity = lit ? 40 : 0;
      for (const id of [...cones.keys()]) if (!seen.has(id)) drop(cones, id);
      for (const id of [...shadows.keys()]) if (!seen.has(-id - 1)) drop(shadows, id);
      for (const id of [...glows.keys()]) if (!w.entities.has(id)) drop(glows, id);
    },
    stop() {
      clear();
      scene.remove(spot, spot.target);
      spot.dispose();
      coneGeometry.dispose();
      coneMaterial.dispose();
      sphere.dispose();
      shadowMaterial.dispose();
      glowMaterial.dispose();
    },
  };
}
