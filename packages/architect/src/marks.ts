import * as THREE from 'three';
import type { Vec3 } from '@manifold/common';
import type { Event, World } from '@manifold/core';
import type { GamePage, ParticleSpec, Piece, Stop } from '@manifold/presentation';
import { STRUCTURE_RESOURCE } from './mesh';

/**
 * WHAT A FIGHT LEAVES ON A STRUCTURE (the forge's S3b, decision 0038; the research's "gibs and permanence": leftovers make
 * past fights visible): where a shot strikes a structure's face, a mark that stays (a hole, its rim, by the shot), and
 * what the face gives off by what it is made of: stone (and brick, concrete, plaster, rock, tiles) a puff of its dust
 * and chips, wood splinters, metal sparks; where a blast goes off over it, a scorch that stays. The faces are the
 * architect's, so it knows what each is made of (the presentation's own sparks know a body's material, and a structure
 * is one body of many surfaces).
 *
 * The marks: one draw (an instanced square), `MARKS.most` of them, the oldest let go first; each a little off its face,
 * turned to it, never written into the depth (no fighting with the face). Only the view: the world knows nothing of them.
 */
export const MARKS = { most: 240, hole: 0.1, pellet: 0.06, scorch: 0.65 } as const;

/** What a surface is, for what it gives off when struck. */
export function familyOf(surface: string): 'stone' | 'wood' | 'metal' {
  if (['timber', 'trim'].includes(surface)) return 'wood';
  if (['metal', 'rust', 'grate', 'door', 'platform'].includes(surface)) return 'metal';
  return 'stone';
}

const DUST: readonly Stop[] = [
  [0, 0.42, 0.39, 0.34, 0],
  [0.1, 0.42, 0.39, 0.34, 0.55],
  [1, 0.38, 0.36, 0.32, 0],
];
const CHIPS: readonly Stop[] = [
  [0, 0.5, 0.47, 0.42, 1],
  [1, 0.35, 0.33, 0.3, 1],
];
const SPLINTERS: readonly Stop[] = [
  [0, 0.55, 0.36, 0.2, 1],
  [1, 0.35, 0.22, 0.12, 1],
];
const SAWDUST: readonly Stop[] = [
  [0, 0.5, 0.36, 0.22, 0],
  [0.1, 0.5, 0.36, 0.22, 0.35],
  [1, 0.45, 0.32, 0.2, 0],
];
const SPARKS: readonly Stop[] = [
  [0, 4, 3, 1.5, 1],
  [0.6, 2, 0.8, 0.2, 1],
  [1, 0.6, 0.2, 0.05, 0],
];

/** A mark's picture, drawn once: a hole (a dark pit, a lighter rim, scratches round it), or a scorch (a soft dark round). */
function picture(kind: 'hole' | 'scorch'): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const middle = size / 2;
  if (kind === 'hole') {
    const rim = c.createRadialGradient(middle, middle, 2, middle, middle, middle);
    // Its pit black, its rim the struck face's broken edge (pale: what was under the face's skin), soot round it.
    rim.addColorStop(0, 'rgba(0,0,0,1)');
    rim.addColorStop(0.3, 'rgba(6,5,4,1)');
    rim.addColorStop(0.38, 'rgba(150,140,124,0.85)');
    rim.addColorStop(0.52, 'rgba(90,84,74,0.5)');
    rim.addColorStop(0.7, 'rgba(14,12,10,0.45)');
    rim.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rim;
    c.fillRect(0, 0, size, size);
    c.strokeStyle = 'rgba(20,18,16,0.5)';
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + 0.4;
      c.beginPath();
      c.moveTo(middle + Math.cos(a) * 9, middle + Math.sin(a) * 9);
      c.lineTo(middle + Math.cos(a) * (16 + (k % 3) * 4), middle + Math.sin(a) * (16 + (k % 3) * 4));
      c.stroke();
    }
  } else {
    const soot = c.createRadialGradient(middle, middle, 0, middle, middle, middle);
    soot.addColorStop(0, 'rgba(6,5,4,0.9)');
    soot.addColorStop(0.5, 'rgba(12,10,8,0.55)');
    soot.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = soot;
    c.fillRect(0, 0, size, size);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function mountMarks(page: GamePage): Piece {
  const { scene } = page.stage;
  const square = new THREE.PlaneGeometry(1, 1);
  const material = (kind: 'hole' | 'scorch') =>
    new THREE.MeshBasicMaterial({
      map: picture(kind),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      fog: true,
    });
  const make = (kind: 'hole' | 'scorch', most: number) => {
    const mesh = new THREE.InstancedMesh(square, material(kind), most);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.name = `architect.marks.${kind}`;
    scene.add(mesh);
    return { mesh, next: 0, most };
  };
  const holes = make('hole', MARKS.most);
  const scorches = make('scorch', 32);
  const raycaster = new THREE.Raycaster();
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const roll = new THREE.Quaternion();
  const facing = new THREE.Vector3(0, 0, 1);
  let world: World | null = null;

  const put = (into: typeof holes, at: THREE.Vector3, normal: THREE.Vector3, size: number) => {
    turn.setFromUnitVectors(facing, normal);
    roll.setFromAxisAngle(facing, Math.random() * Math.PI * 2);
    turn.multiply(roll);
    matrix.compose(at.clone().addScaledVector(normal, 0.004), turn, new THREE.Vector3(size, size, size));
    into.mesh.setMatrixAt(into.next, matrix);
    into.next = (into.next + 1) % into.most;
    into.mesh.count = Math.min(into.most, into.mesh.count + 1);
    into.mesh.instanceMatrix.needsUpdate = true;
    // For the browser tests: how many marks it has made.
    page.container.dataset.marks = String(Number(page.container.dataset.marks ?? 0) + 1);
  };
  const isStructure = (w: World, id: number | null) => {
    if (id === null) return false;
    const shape = w.entities.get(id)?.body?.shape;
    return (
      shape?.kind === 'mesh' &&
      typeof shape.triangles === 'string' &&
      w.resourceOf(shape.triangles).recipe.kind === STRUCTURE_RESOURCE
    );
  };
  /** The surface the drawn structure has where a ray from `from` along `way` first meets it (its mesh's name says it). */
  const surfaceAt = (from: THREE.Vector3, way: THREE.Vector3, reach: number): string | null => {
    raycaster.set(from, way);
    raycaster.far = reach;
    const meshes: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.parent?.type === 'Group' && o.name.includes('.') && !o.name.startsWith('architect.'))
        meshes.push(o);
    });
    const hit = raycaster.intersectObjects(meshes, false)[0];
    return hit ? hit.object.name.slice(hit.object.name.lastIndexOf('.') + 1) : null;
  };
  const spray = (at: THREE.Vector3, normal: THREE.Vector3, family: 'stone' | 'wood' | 'metal', strong: boolean) => {
    const out: ParticleSpec[] = [];
    const n = strong ? 6 : 3;
    const away = () =>
      normal
        .clone()
        .multiplyScalar(1 + Math.random() * 2)
        .add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(1.6));
    if (family === 'metal')
      for (let i = 0; i < n + 3; i++)
        page.particles.adds.spawn({
          kind: 'spark',
          at: at.clone(),
          velocity: away().multiplyScalar(2.2),
          life: 0.25 + Math.random() * 0.2,
          size: [0.02, 0.01],
          stops: SPARKS,
          gravity: 9,
          drag: 1,
          stretch: 0.03,
        });
    else
      for (let i = 0; i < n; i++)
        out.push({
          kind: 'spark',
          at: at.clone(),
          velocity: away().multiplyScalar(1.4),
          life: 0.4 + Math.random() * 0.3,
          size: [0.025, 0.02],
          stops: family === 'wood' ? SPLINTERS : CHIPS,
          gravity: 9.8,
          drag: 0.5,
          stretch: 0.01,
        });
    if (family !== 'metal')
      out.push({
        kind: 'puff',
        at: at.clone().addScaledVector(normal, 0.05),
        velocity: normal
          .clone()
          .multiplyScalar(0.6)
          .add(new THREE.Vector3(0, 0.25, 0)),
        life: 0.6 + Math.random() * 0.4,
        size: [0.08, strong ? 0.45 : 0.3],
        stops: family === 'wood' ? SAWDUST : DUST,
        drag: 3,
        gravity: -0.15,
        spin: Math.random() * 2 - 1,
      });
    for (const p of out) page.particles.covers.spawn(p);
  };

  return {
    frame({ world: w }) {
      if (w === world) return;
      world = w;
      holes.mesh.count = scorches.mesh.count = 0;
      holes.next = scorches.next = 0;
    },
    event(ev: Event, w: World) {
      if (ev.type === 'shot' && (ev.hit === null || isStructure(w, ev.hit))) {
        const start = new THREE.Vector3(...ev.start);
        const way = new THREE.Vector3(...ev.end).sub(start);
        const reach = way.length();
        if (reach < 1e-6) return;
        way.divideScalar(reach);
        // Where it struck, and the face's normal there: a ray through the world (the drawn copy's), to the shot's end and a hair on.
        const hit = w.castRay(ev.start, way.toArray() as Vec3, reach + 0.05, {
          skip: ev.from,
          characters: false,
          dynamic: false,
        });
        if (!hit || !isStructure(w, hit.entity)) return;
        const at = new THREE.Vector3(...hit.point);
        const normal = new THREE.Vector3(...hit.normal);
        if (normal.lengthSq() < 0.5) return;
        const melee = ev.kind.startsWith('hammer');
        if (!melee)
          put(holes, at, normal, ev.kind.startsWith('scattergun') && !ev.kind.endsWith(':alt') ? MARKS.pellet : MARKS.hole);
        const surface = surfaceAt(start, way, reach + 0.1);
        spray(at, normal, familyOf(surface ?? 'stone'), melee || ev.kind.endsWith(':alt'));
      } else if (ev.type === 'blast') {
        // A scorch on what is under it, if a structure's face is near enough below.
        const down = w.castRay(ev.at, [0, -1, 0], ev.radius, { characters: false, dynamic: false });
        if (down && isStructure(w, down.entity))
          put(
            scorches,
            new THREE.Vector3(...down.point),
            new THREE.Vector3(...down.normal),
            Math.max(0.6, ev.radius * MARKS.scorch),
          );
      }
    },
    stop() {
      for (const m of [holes, scorches]) {
        scene.remove(m.mesh);
        (m.mesh.material as THREE.MeshBasicMaterial).map?.dispose();
        (m.mesh.material as THREE.Material).dispose();
        m.mesh.dispose();
      }
      square.dispose();
    },
  };
}
