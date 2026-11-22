import * as THREE from 'three';
import type { Entity, World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';

/**
 * THE WATER, SEEN (the forge's S6: La cisterna's water, which falls a stage at each pump): only the view's.
 *
 *   - **its surface**: a sheet of dark green water at each water zone's top, wherever the zone is now (its mechanism moves
 *     it: the sheet goes down with it), its light slowly moving (two layers of ripples drifting apart), seen from above
 *     and from under;
 *   - **under it**: with the eyes under a surface, the screen tinted green and dim (`.mg-under`, `data-under`); the
 *     delver's breath is the HUD's (`forgeHud`);
 *   - **its falling**: while a sheet goes down, foam rising along it (`data-draining`).
 */
const SHEET = { color: 0x16302c, opacity: 0.88 } as const;

type Sheet = { zone: Entity; mesh: THREE.Mesh; top: number };

export function mountWater(page: GamePage): Piece {
  const { scene, camera } = page.stage;
  let world: World | null = null;
  let sheets: Sheet[] = [];
  // Its ripples: a picture of soft pale glints of different sizes (a fixed pattern: the same on every page), drifting.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 160; k++) {
    const x = (k * 97) % 256;
    const y = (k * 61 + 37) % 256;
    const r = 3 + ((k * 13) % 11);
    const a = 0.08 + ((k * 7) % 10) / 60;
    for (const [dx, dy] of [
      [0, 0],
      [256, 0],
      [-256, 0],
      [0, 256],
      [0, -256],
    ]) {
      const glint = g.createRadialGradient(x + dx!, y + dy!, 0, x + dx!, y + dy!, r);
      glint.addColorStop(0, `rgba(170,230,210,${a})`);
      glint.addColorStop(1, 'rgba(170,230,210,0)');
      g.fillStyle = glint;
      g.save();
      g.translate(x + dx!, y + dy!);
      g.scale(2.2, 0.7);
      g.translate(-(x + dx!), -(y + dy!));
      g.fillRect(x + dx! - r, y + dy! - r, 2 * r, 2 * r);
      g.restore();
    }
  }
  const ripples = new THREE.CanvasTexture(canvas);
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({
    color: SHEET.color,
    emissive: 0xffffff,
    emissiveMap: ripples,
    emissiveIntensity: 0.5,
    roughness: 0.22,
    metalness: 0.25,
    transparent: true,
    opacity: SHEET.opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Under it: the screen tinted.
  const under = document.createElement('div');
  Object.assign(under.style, {
    position: 'absolute',
    inset: '0',
    background: 'radial-gradient(ellipse at center, rgba(30,90,80,0.35), rgba(8,30,28,0.75))',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  under.className = 'mg-under';
  under.hidden = true;
  page.container.append(under);

  const clear = () => {
    for (const s of sheets) {
      scene.remove(s.mesh);
      s.mesh.geometry.dispose();
    }
    sheets = [];
  };
  const collect = (w: World) => {
    clear();
    for (const zone of w.with('sensor')) {
      if (zone.sensor.kind !== 'water' || !zone.transform) continue;
      const h = zone.sensor.half;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * h[0], 2 * h[2]), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 3;
      scene.add(mesh);
      sheets.push({ zone, mesh, top: zone.transform.position[1] + h[1] });
      ripples.repeat.set(Math.max(1, h[0] / 5), Math.max(1, h[2] / 5));
    }
  };

  let clock = 0;
  const eyeAt = new THREE.Vector3();
  return {
    welcome() {
      clear();
      world = null;
    },
    frame({ world: w, dt }) {
      if (w !== world) {
        world = w;
        collect(w);
      }
      clock += dt;
      ripples.offset.set((clock * 0.015) % 1, (clock * 0.01) % 1);
      material.emissiveIntensity = 0.45 + 0.08 * Math.sin(clock * 0.7);
      // (Where the eyes are in the world: the camera may hang from a rig.)
      const eye = camera.getWorldPosition(eyeAt);
      let wet = false;
      let draining = false;
      for (const s of sheets) {
        const t = s.zone.transform!.position;
        const h = s.zone.sensor!.half;
        const top = t[1] + h[1];
        // Falling: foam along it (puffs rising off it), a rush heard.
        if (top < s.top - 1e-4) {
          draining = true;
          if (Math.random() < dt * 30)
            page.particles.covers.spawn({
              kind: 'puff',
              at: new THREE.Vector3(t[0] + (Math.random() - 0.5) * 2 * h[0], top + 0.05, t[2] + (Math.random() - 0.5) * 2 * h[2]),
              velocity: new THREE.Vector3(0, 0.4, 0),
              life: 0.9,
              size: [0.3, 0.9],
              stops: [
                [0, 0.85, 0.95, 0.9, 0],
                [0.2, 0.8, 0.9, 0.85, 0.35],
                [1, 0.7, 0.8, 0.75, 0],
              ],
              gravity: 0,
              drag: 1,
              spin: 0,
            });
        }
        s.top = top;
        s.mesh.position.set(t[0], top, t[2]);
        if (Math.abs(eye.x - t[0]) <= h[0] && Math.abs(eye.z - t[2]) <= h[2] && eye.y < top && eye.y > t[1] - h[1]) wet = true;
      }
      under.hidden = !wet;
      page.container.dataset.under = wet ? 'yes' : 'no';
      page.container.dataset.draining = draining ? 'yes' : 'no';
    },
    stop() {
      clear();
      under.remove();
      ripples.dispose();
      material.dispose();
    },
  };
}
