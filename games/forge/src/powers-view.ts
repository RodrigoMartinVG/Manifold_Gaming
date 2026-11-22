import * as THREE from 'three';
import type { World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import { has, POWER_KINDS, powersOf, type PowerKind } from './powers';

/**
 * THE POWERS, SEEN (the forge's S6): only the view's.
 *
 *   - **the relics** (their models the presentation's, `art/relics.py`, turning: the rules' spin): each in a halo of its
 *     own color, bobbing and breathing;
 *   - **a power on the delver**: the edges of the screen tinted its color while it lasts (ardor red, the aegis gold, the
 *     veil grey, the suit green), pulsing in its last three seconds (`data-powers`: which).
 */
const COLORS: Readonly<Record<PowerKind, number>> = {
  ardor: 0xff4a1a,
  aegis: 0xffd040,
  fist: 0xff3a3a,
  veil: 0x9fb4d8,
  suit: 0x4affa0,
  soul: 0xc8e4ff,
  pack: 0xd8a860,
};
const TIMED = ['ardor', 'aegis', 'veil', 'suit'] as const;

export function mountPowers(page: GamePage): Piece {
  const { scene } = page.stage;
  let world: World | null = null;
  // A halo: a soft round light, drawn over what is behind it; one material a color.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  const materials = new Map<PowerKind, THREE.SpriteMaterial>(
    POWER_KINDS.map((k) => [
      k,
      new THREE.SpriteMaterial({ map: texture, color: COLORS[k], blending: THREE.AdditiveBlending, depthWrite: false }),
    ]),
  );
  const halos = new Map<number, THREE.Sprite>();
  // The screen's edges, tinted.
  const edge = document.createElement('div');
  Object.assign(edge.style, { position: 'absolute', inset: '0', pointerEvents: 'none' } satisfies Partial<CSSStyleDeclaration>);
  edge.className = 'mg-power';
  edge.hidden = true;
  page.container.append(edge);

  const clear = () => {
    for (const s of halos.values()) scene.remove(s);
    halos.clear();
  };
  let clock = 0;
  return {
    welcome() {
      clear();
      world = null;
    },
    frame({ world: w, dt }) {
      if (w !== world) {
        clear();
        world = w;
      }
      clock += dt;
      // The relics lying about.
      const seen = new Set<number>();
      for (const zone of w.with('sensor')) {
        if (zone.sensor.kind !== 'power' || !zone.transform) continue;
        seen.add(zone.id);
        const kind = POWER_KINDS[(zone.sensor.params.kind?.[0] ?? 1) - 1] ?? 'ardor';
        let s = halos.get(zone.id);
        if (!s) {
          s = new THREE.Sprite(materials.get(kind)!);
          s.renderOrder = 2;
          scene.add(s);
          halos.set(zone.id, s);
        }
        const p = zone.transform.position;
        s.position.set(p[0], p[1] + 0.05 * Math.sin(clock * 2 + zone.id), p[2]);
        const size = 0.9 + 0.12 * Math.sin(clock * 3 + zone.id);
        s.scale.set(size, size, size);
      }
      for (const [id, s] of halos)
        if (!seen.has(id)) {
          scene.remove(s);
          halos.delete(id);
        }
      // A timed power on the delver: the screen's edges its color (the last taken, if several), pulsing at its end.
      const me = page.player();
      const powers = me && powersOf(me);
      const on = TIMED.filter((k) => has(w, me, k));
      page.container.dataset.powers = on.join(' ');
      if (!powers || on.length === 0) {
        edge.hidden = true;
        return;
      }
      const kind = on.reduce((a, b) => ((powers.until[a] ?? 0) >= (powers.until[b] ?? 0) ? a : b));
      const left = ((powers.until[kind] ?? 0) - w.tick) / 60;
      const pulse = left < 3 ? 0.5 + 0.5 * Math.sin(clock * 10) : 1;
      const c = new THREE.Color(COLORS[kind]);
      const rgba = (a: number) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
      edge.style.background = `radial-gradient(ellipse at center, ${rgba(0)} 55%, ${rgba(0.42 * pulse)} 100%)`;
      edge.hidden = false;
    },
    stop() {
      clear();
      edge.remove();
      texture.dispose();
      for (const m of materials.values()) m.dispose();
    },
  };
}
