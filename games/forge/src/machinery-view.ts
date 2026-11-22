import * as THREE from 'three';
import { quat } from '@manifold/common';
import type { Entity, World } from '@manifold/core';
import type { GamePage, Piece, Stop } from '@manifold/presentation';
import { isCracked } from './breakables';
import { STEAM } from './machinery';
import { ACID } from './slag';

/**
 * THE MACHINERY, SEEN (the forge's S5b): what the forge's view adds to its machinery, only the view's (the presses' heads
 * and the panes are the presentation's bodies, drawn with their models).
 *
 *   - **steam**: while a vent blows, white puffs rise out of it and spread; while it hisses, a thin wisp (the tell);
 *   - **belts**: slats across each belt, moving along it at its speed;
 *   - **molten metal**: a glowing surface over it, its light slowly flowing, embers rising off it now and then;
 *   - (S6) **burning slag** (a spitter's puddle, `acid`): a glowing pool on the floor, bubbling, fading as it runs out;
 *   - (S6) **a cracked wall**: its stone, its cracks dark with a little fire in them (the tell: a blast opens it).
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

  // (S6) The puddles of burning slag: a disc each, its own material (its glow fading).
  const puddleShape = new THREE.CircleGeometry(ACID.half[0], 18);
  puddleShape.rotateX(-Math.PI / 2);
  const puddles = new Map<number, THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>>();
  // Its look: a dark crust, bright where it cracks and at its rim (a fixed pattern: the same on every page).
  const puddleCanvas = document.createElement('canvas');
  puddleCanvas.width = puddleCanvas.height = 128;
  const pc = puddleCanvas.getContext('2d')!;
  const rim = pc.createRadialGradient(64, 64, 20, 64, 64, 64);
  rim.addColorStop(0, 'rgba(90,30,8,1)');
  rim.addColorStop(0.75, 'rgba(160,50,10,1)');
  rim.addColorStop(0.9, 'rgba(255,150,50,1)');
  rim.addColorStop(1, 'rgba(255,120,30,0)');
  pc.fillStyle = rim;
  pc.fillRect(0, 0, 128, 128);
  pc.strokeStyle = 'rgba(255,190,90,0.9)';
  pc.lineWidth = 2;
  for (let k = 0; k < 9; k++) {
    let x = 64;
    let y = 64;
    pc.beginPath();
    pc.moveTo(x, y);
    for (let j = 0; j < 5; j++) {
      x += Math.cos(k * 0.7 + j * 0.5) * 10;
      y += Math.sin(k * 0.7 + j * 0.9) * 10;
      pc.lineTo(x, y);
    }
    pc.stroke();
  }
  const puddleTexture = new THREE.CanvasTexture(puddleCanvas);
  puddleTexture.colorSpace = THREE.SRGBColorSpace;
  // (S6) The cracked walls: stone, its cracks drawn on it (a fixed pattern: the same on every page).
  const crackCanvas = document.createElement('canvas');
  crackCanvas.width = crackCanvas.height = 256;
  const c = crackCanvas.getContext('2d')!;
  c.fillStyle = '#6a625a';
  c.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 140; k++) {
    c.fillStyle = k % 2 ? 'rgba(40,36,32,0.25)' : 'rgba(150,140,128,0.2)';
    c.fillRect((k * 61) % 256, (k * 97) % 256, 6 + (k % 9) * 3, 4 + (k % 5) * 3);
  }
  const crackGlow = document.createElement('canvas');
  crackGlow.width = crackGlow.height = 256;
  const cg = crackGlow.getContext('2d')!;
  cg.fillStyle = '#000';
  cg.fillRect(0, 0, 256, 256);
  const strokes = (ctx: CanvasRenderingContext2D, style: string, width: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      let x = 128 + ((k * 43) % 60) - 30;
      let y = 128 + ((k * 29) % 50) - 25;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 7; j++) {
        x += Math.cos(k * 1.1 + j * 0.7) * 22;
        y += Math.sin(k * 1.1 + j * 0.9) * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  };
  strokes(c, '#1a1612', 5);
  strokes(cg, '#ff6a1a', 2);
  const crackTexture = new THREE.CanvasTexture(crackCanvas);
  crackTexture.colorSpace = THREE.SRGBColorSpace;
  const crackGlowTexture = new THREE.CanvasTexture(crackGlow);
  const crackMaterial = new THREE.MeshStandardMaterial({
    map: crackTexture,
    emissive: 0xffffff,
    emissiveMap: crackGlowTexture,
    emissiveIntensity: 0.8,
    roughness: 0.9,
  });
  const cracked = new Map<number, THREE.Mesh>();

  const clear = () => {
    for (const p of puddles.values()) {
      scene.remove(p);
      p.material.dispose();
    }
    puddles.clear();
    for (const m of cracked.values()) {
      scene.remove(m);
      m.geometry.dispose();
    }
    cracked.clear();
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
      // (S6) The puddles of burning slag: made as they come, gone as they go, fading in their last second.
      const live = new Set<number>();
      for (const zone of w.with('sensor')) {
        if (zone.sensor.kind !== 'acid' || !zone.transform) continue;
        live.add(zone.id);
        let p = puddles.get(zone.id);
        if (!p) {
          p = new THREE.Mesh(
            puddleShape,
            new THREE.MeshStandardMaterial({
              color: 0x1a0c06,
              emissive: 0xffffff,
              emissiveMap: puddleTexture,
              emissiveIntensity: 0.8,
              roughness: 0.4,
              transparent: true,
              depthWrite: false,
            }),
          );
          p.renderOrder = 1;
          scene.add(p);
          puddles.set(zone.id, p);
        }
        const z = zone.transform.position;
        p.position.set(z[0], z[1] - zone.sensor.half[1] + 0.02, z[2]);
        const until = (zone.game?.['forge.acid'] as { until: number } | undefined)?.until ?? w.tick;
        const left = Math.max(0, (until - w.tick - alpha) / 60);
        const fade = Math.min(1, left);
        p.scale.setScalar(Math.min(1, (ACID.steps / 60 - left) * 4) * (0.9 + 0.1 * fade));
        p.material.emissiveIntensity = (0.7 + 0.2 * Math.sin(clock * 6 + zone.id)) * fade;
        p.material.opacity = Math.min(1, fade * 1.5);
        if (Math.random() < dt * 4 * fade)
          page.particles.adds.spawn({
            kind: 'spark',
            at: new THREE.Vector3(z[0] + (Math.random() - 0.5) * 1.6, p.position.y + 0.03, z[2] + (Math.random() - 0.5) * 1.6),
            velocity: new THREE.Vector3(0, 0.8 + Math.random() * 0.5, 0),
            life: 0.5,
            size: [0.04, 0.01],
            stops: EMBER_STOPS,
            gravity: 0.6,
            drag: 0.5,
            stretch: 0,
          });
      }
      for (const [id, p] of puddles)
        if (!live.has(id)) {
          scene.remove(p);
          p.material.dispose();
          puddles.delete(id);
        }
      // (S6) The cracked walls standing: drawn where their bodies are; gone with them.
      const standing = new Set<number>();
      for (const e of w.with('health')) {
        if (!isCracked(e) || !e.transform || !e.body || e.health.down >= 0) continue;
        standing.add(e.id);
        if (!cracked.has(e.id)) {
          const half = (e.body.shape as { halfExtents: readonly number[] }).halfExtents;
          const m = new THREE.Mesh(new THREE.BoxGeometry(2 * half[0]!, 2 * half[1]!, 2 * half[2]!), crackMaterial);
          m.position.set(...e.transform.position);
          m.quaternion.set(...e.transform.rotation);
          m.receiveShadow = true;
          scene.add(m);
          cracked.set(e.id, m);
        }
      }
      for (const [id, m] of cracked)
        if (!standing.has(id)) {
          scene.remove(m);
          m.geometry.dispose();
          cracked.delete(id);
        }
      crackMaterial.emissiveIntensity = 0.6 + 0.25 * Math.sin(clock * 1.3);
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
      puddleShape.dispose();
      puddleTexture.dispose();
      crackTexture.dispose();
      crackGlowTexture.dispose();
      crackMaterial.dispose();
      moltenTexture.dispose();
      moltenMaterial.dispose();
    },
  };
}
