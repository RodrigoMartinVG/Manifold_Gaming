import * as THREE from 'three';
import { vec3, type Vec3 } from '@manifold/common';
import type { GamePage, Piece } from './page';

/**
 * WHAT HANGS FROM AN ANCHOR, DRAWN (the forest's F4, decision 0032: "what hangs and is drawn, the liana's curve, is
 * the view's"): each anchor's line, straight down its length while nothing holds it, or from the anchor to the hands
 * of the character swinging from it, sagging a little in the middle (a quadratic curve, its middle `SAG` of its
 * length lower than the straight line). One line segments object for every anchor: one draw.
 */
const SAG = 0.06;
const POINTS = 9;

export function mountAnchors(page: GamePage): Piece {
  const { scene } = page.stage;
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.LineBasicMaterial({ color: 0x5a6b3a });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  scene.add(lines);
  return {
    frame({ world }) {
      const points: number[] = [];
      const held = new Map<number, Vec3>();
      for (const e of world.with('character')) {
        const sw = e.character.swing;
        if (sw && e.transform) held.set(sw.anchor, vec3.add(e.transform.position, [0, 0.5, 0]));
      }
      for (const e of world.with('anchor')) {
        if (!e.transform) continue;
        const a = e.transform.position;
        const end = held.get(e.id) ?? vec3.add(a, [0, -e.anchor.length, 0]);
        const sag = held.has(e.id) ? SAG * vec3.length(vec3.sub(end, a)) : 0;
        const mid = vec3.add(vec3.scale(vec3.add(a, end), 0.5), [0, -sag, 0]);
        let last = a;
        for (let k = 1; k <= POINTS; k++) {
          const t = k / POINTS;
          const p = vec3.add(
            vec3.add(vec3.scale(a, (1 - t) * (1 - t)), vec3.scale(mid, 2 * t * (1 - t))),
            vec3.scale(end, t * t),
          );
          points.push(...last, ...p);
          last = p;
        }
      }
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      geometry.computeBoundingSphere();
    },
    stop() {
      scene.remove(lines);
      geometry.dispose();
      material.dispose();
    },
  };
}
