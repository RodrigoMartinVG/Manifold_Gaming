import * as THREE from 'three';
import type { World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';

/**
 * WHAT ONE USES, SEEN (the forge's S5, after the author's first try: "el botón que abre la puerta no se ve"): every zone a
 * `used` signal reads (where the delver presses its use key) gets a button on the wall nearest it, an iron plate with a
 * band of warning and a glowing knob in a halo; while the delver stands in the zone, a word at the bottom of the screen
 * says the key (`forge.use`); pressed, the knob flashes. Only the view's: the zone and its signal are the level's.
 */
const PANEL = { side: 0.42, reach: 2.5, flash: 0.45 } as const;

type Button = {
  zone: number;
  signal: string;
  group: THREE.Group;
  knob: THREE.MeshStandardMaterial;
  halo: THREE.Sprite;
  flash: number;
};

export function mountButtons(page: GamePage): Piece {
  const { scene } = page.stage;
  let world: World | null = null;
  let buttons: Button[] = [];
  const plate = new THREE.BoxGeometry(PANEL.side, PANEL.side, 0.05);
  const band = new THREE.BoxGeometry(PANEL.side + 0.04, 0.05, 0.055);
  const knobShape = new THREE.CylinderGeometry(0.07, 0.085, 0.07, 16);
  knobShape.rotateX(Math.PI / 2);
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5, metalness: 0.7 });
  const warning = new THREE.MeshStandardMaterial({ color: 0xd8a020, roughness: 0.6 });
  // Its halo: a soft round light, drawn over what is behind it.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,230,160,0.95)');
  gradient.addColorStop(0.3, 'rgba(255,170,60,0.55)');
  gradient.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const haloTexture = new THREE.CanvasTexture(canvas);
  haloTexture.colorSpace = THREE.SRGBColorSpace;
  const haloMaterial = new THREE.SpriteMaterial({ map: haloTexture, blending: THREE.AdditiveBlending, depthWrite: false });
  // The word saying the key, at the bottom of the screen.
  const prompt = document.createElement('div');
  Object.assign(prompt.style, {
    position: 'absolute',
    left: '50%',
    bottom: '24%',
    transform: 'translateX(-50%)',
    padding: '6px 14px',
    borderRadius: '4px',
    background: 'rgba(0,0,0,0.6)',
    color: '#ffd27a',
    font: '600 16px system-ui, sans-serif',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  prompt.className = 'mg-use';
  prompt.hidden = true;
  page.container.append(prompt);

  const clear = () => {
    for (const b of buttons) {
      scene.remove(b.group);
      b.knob.dispose();
    }
    buttons = [];
  };
  const collect = (w: World) => {
    clear();
    for (const signal of w.signals) {
      if (signal.op !== 'used') continue;
      for (const name of signal.reads) {
        const zone = w.named(name);
        if (!zone?.transform) continue;
        const at = zone.transform.position;
        // The wall nearest it, along the ground (what is not moved: a door is not a wall).
        const from: [number, number, number] = [at[0], at[1] + 0.1, at[2]];
        let best: { point: readonly number[]; normal: readonly number[]; distance: number } | null = null;
        const ways: [number, number, number][] = [
          [1, 0, 0],
          [-1, 0, 0],
          [0, 0, 1],
          [0, 0, -1],
        ];
        for (const way of ways) {
          const hit = w.castRay(from, way, PANEL.reach, { characters: false });
          if (hit && (!best || hit.distance < best.distance)) best = hit;
        }
        const group = new THREE.Group();
        const knob = new THREE.MeshStandardMaterial({
          color: 0x8a2a10,
          emissive: 0xff8a2a,
          emissiveIntensity: 1.6,
          roughness: 0.4,
        });
        group.add(new THREE.Mesh(plate, iron));
        const top = new THREE.Mesh(band, warning);
        top.position.y = PANEL.side / 2 - 0.02;
        const bottom = new THREE.Mesh(band, warning);
        bottom.position.y = -PANEL.side / 2 + 0.02;
        const knobMesh = new THREE.Mesh(knobShape, knob);
        knobMesh.position.z = 0.06;
        group.add(top, bottom, knobMesh);
        const halo = new THREE.Sprite(haloMaterial);
        halo.position.z = 0.12;
        halo.renderOrder = 2;
        group.add(halo);
        if (best) {
          group.position.set(best.point[0]! + best.normal[0]! * 0.03, from[1], best.point[2]! + best.normal[2]! * 0.03);
          group.lookAt(group.position.x + best.normal[0]!, group.position.y, group.position.z + best.normal[2]!);
        } else group.position.set(...from);
        scene.add(group);
        buttons.push({ zone: zone.id, signal: signal.name, group, knob, halo, flash: 0 });
      }
    }
  };

  let clock = 0;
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
      const me = page.player();
      let near = false;
      for (const b of buttons) {
        // Pressed (its signal on, the step it was used): a flash.
        if (w.signal(b.signal) !== 0) b.flash = PANEL.flash;
        b.flash = Math.max(0, b.flash - dt);
        const pulse = 0.85 + 0.15 * Math.sin(clock * 4);
        const lit = b.flash > 0 ? 3 : 1.6 * pulse;
        b.knob.emissiveIntensity = lit;
        const size = (b.flash > 0 ? 0.7 : 0.45) * pulse;
        b.halo.scale.set(size, size, size);
        const zone = w.entities.get(b.zone);
        if (me && zone?.sensor?.inside.includes(me.id)) near = true;
      }
      if (near) prompt.textContent = page.words('forge.use');
      prompt.hidden = !near;
      page.container.dataset.use = near ? 'near' : 'far';
    },
    stop() {
      clear();
      prompt.remove();
      plate.dispose();
      band.dispose();
      knobShape.dispose();
      iron.dispose();
      warning.dispose();
      haloTexture.dispose();
      haloMaterial.dispose();
    },
  };
}
