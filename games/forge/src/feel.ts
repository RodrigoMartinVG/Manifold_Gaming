import * as THREE from 'three';
import type { Event, World } from '@manifold/core';
import type { GamePage, Piece } from '@manifold/presentation';
import { foeOf } from './bestiary';
import { delverIn } from './rules';

/**
 * THE FORGE'S FEEL (the forge's S3b, decision 0038; the research's essentials): what its page adds to the presentation's
 * own flash, kick, sparks and hurt glow, only the view's:
 *
 *   - **casings:** every rivet throws its casing out to the right of the eyes, and the scattergun's shell comes out when
 *     the pump goes back; brass, they tumble, bounce twice on what is under them and stay there (`CASINGS.most`, the
 *     oldest let go first);
 *   - **where a hit came from:** a red mark at the edge of the screen, turned toward whoever hurt the delver (ahead, at
 *     the top; behind, at the bottom), stronger the harder the hit, fading in a second (`data-hurt-from`: its turn);
 *   - **quicksave and quickload:** F5 keeps this moment (the console's `snapshot`), F9 goes back to it;
 *   - **(S4b) hit stop:** the picture held a moment (the page's `hitStop`, never the step) when the delver lands a heavy
 *     hit (`HIT_STOP.heavy` or more in one step: the hammer's blow, the scattergun's blast up close) and a little longer
 *     when it fells a foe (`data-hit-stops`: how many).
 */
export const CASINGS = { most: 48, rest: 0.35, gravity: 9.8 } as const;
/** The hit stop: what one step's hits must add up to (`heavy`), and how long the picture holds (ms): a heavy hit, a foe felled. */
export const HIT_STOP = { heavy: 30, hit: 20, felled: 35 } as const;

interface Casing {
  index: number;
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  turn: THREE.Euler;
  floor: number;
  bounces: number;
}

export function mountForgeFeel(page: GamePage): Piece {
  const { scene, camera } = page.stage;
  // A casing: a short brass tube; a shell: a red one with its brass head (one mesh each, instanced).
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.9, roughness: 0.35 });
  const red = new THREE.MeshStandardMaterial({ color: 0x8a2a20, roughness: 0.6 });
  const rivetCasing = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 8), brass, CASINGS.most);
  const shellCasing = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 10), red, CASINGS.most);
  for (const m of [rivetCasing, shellCasing]) {
    m.count = 0;
    m.frustumCulled = false;
    scene.add(m);
  }
  const live = new Map<THREE.InstancedMesh, Casing[]>([
    [rivetCasing, []],
    [shellCasing, []],
  ]);
  const next = new Map<THREE.InstancedMesh, number>([
    [rivetCasing, 0],
    [shellCasing, 0],
  ]);
  const pending: { at: number; mesh: THREE.InstancedMesh }[] = [];
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  let world: World | null = null;
  let clock = 0;

  const eject = (w: World, mesh: THREE.InstancedMesh) => {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const at = camera.position.clone().addScaledVector(right, 0.14).addScaledVector(ahead, 0.35).addScaledVector(up, -0.1);
    const below = w.castRay(at.toArray() as [number, number, number], [0, -1, 0], 4, { characters: false, dynamic: false });
    const index = next.get(mesh)!;
    next.set(mesh, (index + 1) % CASINGS.most);
    const list = live.get(mesh)!.filter((c) => c.index !== index);
    list.push({
      index,
      at,
      velocity: right
        .clone()
        .multiplyScalar(1.6 + Math.random() * 0.6)
        .addScaledVector(up, 1.2 + Math.random() * 0.6)
        .addScaledVector(ahead, 0.2),
      spin: new THREE.Vector3(Math.random() * 20 - 10, Math.random() * 20 - 10, Math.random() * 20 - 10),
      turn: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      floor: below ? below.point[1] + 0.006 : at.y - 1.6,
      bounces: 0,
    });
    live.set(mesh, list);
    mesh.count = Math.min(CASINGS.most, Math.max(mesh.count, index + 1));
    // For the browser tests: how many casings it has thrown.
    page.container.dataset.casings = String(Number(page.container.dataset.casings ?? 0) + 1);
  };

  // Where a hit came from: a mark at the screen's edge, turned toward it.
  const from = document.createElement('div');
  from.className = 'mg-hurt-from';
  Object.assign(from.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '0',
    height: '0',
    pointerEvents: 'none',
    opacity: '0',
    transition: 'opacity 0.12s',
  });
  const arc = document.createElement('div');
  Object.assign(arc.style, {
    position: 'absolute',
    left: '-90px',
    top: '-38vh',
    width: '180px',
    height: '26px',
    borderRadius: '50% 50% 0 0',
    borderTop: '6px solid rgba(220,40,30,0.9)',
    filter: 'blur(1px)',
  });
  from.append(arc);
  page.container.append(from);
  let shown = 0;
  /** The delver's hits this step (the hit stop's sum), and which step that is. */
  let struck = { tick: -1, sum: 0 };
  let stops = 0;
  const stop = (ms: number) => {
    page.hitStop(ms);
    page.container.dataset.hitStops = String(++stops);
  };

  const key = (e: KeyboardEvent) => {
    if (e.code === 'F5' || e.code === 'F9') {
      e.preventDefault();
      page.registry.run(e.code === 'F5' ? 'snapshot' : 'snapshot load', 'console');
      page.container.dataset.quick = e.code === 'F5' ? 'saved' : 'loaded';
    }
  };
  window.addEventListener('keydown', key);

  return {
    event(ev: Event, w: World) {
      const me = delverIn(w);
      if (!me) return;
      if (ev.type === 'fired' && ev.from === me.id) {
        if (ev.kind.startsWith('riveter')) eject(w, rivetCasing);
        // (The scattergun's shell, as its pump goes back: a third of a second on.)
        if (ev.kind.startsWith('scattergun')) pending.push({ at: clock + 0.3, mesh: shellCasing });
      }
      if (ev.type === 'hurt' && ev.from === me.id && ev.target !== me.id) {
        if (struck.tick !== w.tick) struck = { tick: w.tick, sum: 0 };
        const was = struck.sum;
        struck.sum += ev.amount;
        if (was < HIT_STOP.heavy && struck.sum >= HIT_STOP.heavy) stop(HIT_STOP.hit);
      }
      if (ev.type === 'down' && ev.from === me.id && ev.target !== me.id) {
        const target = w.entities.get(ev.target);
        if (target && foeOf(target)) stop(HIT_STOP.felled);
      }
      if (ev.type === 'hurt' && ev.target === me.id && ev.from !== null && ev.from !== me.id) {
        const source = w.entities.get(ev.from)?.transform?.position;
        if (!source) return;
        const to = new THREE.Vector3(...source).sub(camera.position);
        const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        ahead.y = 0;
        to.y = 0;
        if (to.lengthSq() < 1e-6 || ahead.lengthSq() < 1e-6) return;
        // Its turn from ahead (clockwise, seen from above: a hit from the right turns it right).
        const turn = Math.atan2(ahead.x * to.z - ahead.z * to.x, ahead.x * to.x + ahead.z * to.z);
        from.style.transform = `rotate(${turn}rad)`;
        shown = Math.min(1, 0.4 + ev.amount / 40);
        from.style.opacity = shown.toFixed(2);
        page.container.dataset.hurtFrom = ((turn * 180) / Math.PI).toFixed(0);
      }
    },
    frame({ world: w, dt }) {
      clock += dt;
      if (w !== world) {
        world = w;
        for (const m of [rivetCasing, shellCasing]) {
          m.count = 0;
          live.set(m, []);
          next.set(m, 0);
        }
        pending.length = 0;
      }
      for (const p of [...pending])
        if (clock >= p.at) {
          eject(w, p.mesh);
          pending.splice(pending.indexOf(p), 1);
        }
      for (const [mesh, list] of live) {
        for (const c of list) {
          if (c.bounces < 3) {
            c.velocity.y -= CASINGS.gravity * dt;
            c.at.addScaledVector(c.velocity, dt);
            c.turn.x += c.spin.x * dt;
            c.turn.y += c.spin.y * dt;
            c.turn.z += c.spin.z * dt;
            if (c.at.y <= c.floor && c.velocity.y < 0) {
              c.at.y = c.floor;
              c.bounces++;
              c.velocity.y = -c.velocity.y * CASINGS.rest;
              c.velocity.x *= 0.5;
              c.velocity.z *= 0.5;
              c.spin.multiplyScalar(0.4);
              // At rest, lying on its side.
              if (c.bounces >= 3) c.turn.set(Math.PI / 2, c.turn.y, 0);
            }
          }
          mesh.setMatrixAt(c.index, matrix.compose(c.at, q.setFromEuler(c.turn), one));
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (shown > 0) {
        shown = Math.max(0, shown - dt);
        from.style.opacity = shown.toFixed(2);
      }
    },
    stop() {
      window.removeEventListener('keydown', key);
      from.remove();
      for (const m of [rivetCasing, shellCasing]) {
        scene.remove(m);
        m.geometry.dispose();
        m.dispose();
      }
      brass.dispose();
      red.dispose();
    },
  };
}
