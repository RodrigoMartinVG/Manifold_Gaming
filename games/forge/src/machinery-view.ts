import * as THREE from 'three';
import { quat } from '@manifold/common';
import type { Entity, World } from '@manifold/core';
import type { GamePage, Piece, Stop } from '@manifold/presentation';
import { STEAM } from './machinery';

/**
 * THE MACHINERY, SEEN (the forge's S5b): what the forge's view adds to its machinery, only the view's (the presses' heads
 * and the panes are the presentation's bodies, drawn with their models).
 *
 *   - **steam**: while a vent blows, white puffs rise out of it and spread; while it hisses, a thin wisp (the tell);
 *   - **belts**: slats across each belt, moving along it at its speed;
 *   - **molten metal**: a glowing surface over it, its light slowly flowing, embers rising off it now and then.
 */
const STEAM_STOPS: readonly Stop[] = [
  [0, 0.92, 0.92, 0.9, 0],
  [0.12, 0.9, 0.9, 0.88, 0.5],
  [1, 0.8, 0.8, 0.8, 0],
];
const EMBER_STOPS: readonly Stop[] = [
  [0, 1, 0.75, 0.3, 1],
  [0.6, 1, 0.4, 0.1, 0.8],
  [1, 0.6, 0.15, 0.05, 0],
];
/** A belt's slats: how far apart (m), how thick, how many at most on one belt. */
const SLATS = { gap: 0.5, thick: 0.06, most: 64 } as const;

type Belt = { zone: Entity; mesh: THREE.InstancedMesh; count: number };

export function mountMachinery(page: GamePage): Piece {
  const { scene } = page.stage;
  let world: World | null = null;
  let belts: Belt[] = [];
  let pools: THREE.Mesh[] = [];
  const slat = new THREE.BoxGeometry(1, 1, 1);
  const slatMaterial = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.7, metalness: 0.5 });
  // Molten metal's surface: a picture of slow cells of light, flowing (its offset moved a frame at a time).
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#a03008';
  g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 90; k++) {
    // (A fixed pattern, not random: the same picture on every page.)
    const x = (k * 53) % 128;
    const y = (k * 97 + 31) % 128;
    const r = 6 + ((k * 13) % 14);
    const spot = g.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, 'rgba(255,200,90,0.9)');
    spot.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = spot;
    for (const [dx, dy] of [
      [0, 0],
      [128, 0],
      [-128, 0],
      [0, 128],
      [0, -128],
    ])
      g.fillRect(x - r + dx!, y - r + dy!, 2 * r, 2 * r);
  }
  const moltenTexture = new THREE.CanvasTexture(canvas);
  moltenTexture.wrapS = moltenTexture.wrapT = THREE.RepeatWrapping;
  moltenTexture.colorSpace = THREE.SRGBColorSpace;
  const moltenMaterial = new THREE.MeshStandardMaterial({
    color: 0x220800,
    emissive: 0xffffff,
    emissiveMap: moltenTexture,
    emissiveIntensity: 1.6,
    roughness: 0.4,
  });

  const clear = () => {
    for (const b of belts) {
      scene.remove(b.mesh);
      b.mesh.dispose();
    }
    belts = [];
    for (const p of pools) {
      scene.remove(p);
      p.geometry.dispose();
    }
    pools = [];
  };
  const collect = (w: World) => {
    clear();
    for (const zone of w.with('sensor')) {
      const { kind, half } = zone.sensor;
      const at = zone.transform!.position;
      if (kind === 'belt') {
        const count = Math.min(SLATS.most, Math.floor((2 * half[2]) / SLATS.gap));
        const mesh = new THREE.InstancedMesh(slat, slatMaterial, count);
        mesh.frustumCulled = false;
        scene.add(mesh);
        belts.push({ zone, mesh, count });
      }
      if (kind === 'molten') {
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(half[0] * 2, half[2] * 2), moltenMaterial);
        plane.rotation.x = -Math.PI / 2;
        // At its surface: a little over its zone's bottom.
        plane.position.set(at[0], at[1] - half[1] + 0.25, at[2]);
        const r = zone.transform!.rotation;
        plane.quaternion.multiplyQuaternions(new THREE.Quaternion(r[0], r[1], r[2], r[3]), plane.quaternion);
        moltenTexture.repeat.set(Math.max(1, half[0] / 2), Math.max(1, half[2] / 2));
        scene.add(plane);
        pools.push(plane);
      }
    }
  };

  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  let clock = 0;
  return {
    welcome() {
      clear();
      world = null;
    },
    frame({ world: w, alpha, dt }) {
      if (w !== world) {
        world = w;
        collect(w);
      }
      clock += dt;
      const t = w.tick + alpha;
      // The belts' slats, moving along at their speed (their place a function of the world's time).
      for (const b of belts) {
        const { half, params } = b.zone.sensor!;
        const at = b.zone.transform!.position;
        const r = b.zone.transform!.rotation;
        q.set(r[0], r[1], r[2], r[3]);
        const speed = params.speed?.[0] ?? 1;
        const shift = ((t / 60) * speed) % SLATS.gap;
        for (let k = 0; k < b.count; k++) {
          // Along its length (its −z, where it looks), from its back end.
          const along = half[2] - SLATS.gap / 2 - k * SLATS.gap - shift;
          const wrapped = along < -half[2] ? along + b.count * SLATS.gap : along;
          // (On its bed: its zone's bottom, a slat's half thickness up.)
          const local: [number, number, number] = [0, -half[1] + SLATS.thick / 2 + 0.005, wrapped];
          const world3 = quat.rotate(r, local);
          p.set(at[0] + world3[0], at[1] + world3[1], at[2] + world3[2]);
          s.set(half[0] * 2 - 0.1, SLATS.thick, SLATS.gap * 0.55);
          matrix.compose(p, q, s);
          b.mesh.setMatrixAt(k, matrix);
        }
        b.mesh.instanceMatrix.needsUpdate = true;
      }
      // Molten metal, flowing; an ember now and then.
      moltenTexture.offset.set((clock * 0.02) % 1, (clock * 0.013) % 1);
      for (const pool of pools)
        if (Math.random() < dt * 3)
          page.particles.adds.spawn({
            kind: 'spark',
            at: pool.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0.05, (Math.random() - 0.5) * 3)),
            velocity: new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.5 + Math.random(), (Math.random() - 0.5) * 0.4),
            life: 0.8 + Math.random() * 0.6,
            size: [0.04, 0.01],
            stops: EMBER_STOPS,
            gravity: 1.2,
            drag: 0.5,
            stretch: 0.02,
          });
      // Steam: puffs while a vent blows, a wisp while it hisses.
      for (const zone of w.with('sensor')) {
        if (zone.sensor.kind !== 'steam') continue;
        const { half, params } = zone.sensor;
        const period = Math.max(2, params.period?.[0] ?? 120);
        const phase = (w.tick + (params.phase?.[0] ?? 0)) % period;
        const on = params.on?.[0] ?? 40;
        const blowing = phase < on;
        const hissing = phase >= period - STEAM.hiss;
        if (!blowing && !hissing) continue;
        const rate = blowing ? 40 : 6;
        const at = zone.transform!.position;
        for (let i = 0; i < Math.min(8, Math.ceil(rate * dt)); i++)
          page.particles.covers.spawn({
            kind: 'puff',
            at: new THREE.Vector3(
              at[0] + (Math.random() - 0.5) * half[0],
              at[1] - half[1] + 0.1,
              at[2] + (Math.random() - 0.5) * half[2],
            ),
            velocity: new THREE.Vector3(
              (Math.random() - 0.5) * 0.8,
              blowing ? 3 + Math.random() * 2 : 1,
              (Math.random() - 0.5) * 0.8,
            ),
            life: blowing ? 1.2 + Math.random() * 0.6 : 0.6,
            size: blowing ? [0.4, 1.8] : [0.15, 0.5],
            stops: STEAM_STOPS,
            gravity: -0.5,
            drag: 1.2,
            spin: (Math.random() - 0.5) * 1.5,
          });
      }
    },
    stop() {
      clear();
      slat.dispose();
      slatMaterial.dispose();
      moltenTexture.dispose();
      moltenMaterial.dispose();
    },
  };
}
