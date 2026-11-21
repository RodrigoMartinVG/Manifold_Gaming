import * as THREE from 'three';
import type { Vec3 } from '@manifold/common';
import type { Entity, World } from '@manifold/core';
import {
  bakedMask,
  bakeLighting,
  DRAWN_INTENSITY,
  LAMP_LIGHT,
  MOST_LIGHTS,
  type BakedMask,
  type GamePage,
  type Piece,
} from '@manifold/presentation';
import surfacesFile from '../assets/surfaces.glb?url';
import made from '../assets/surfaces.json' with { type: 'json' };
import { facesOf, triangulate, type Face } from './faces';
import type { BakeAsk } from './bake-worker';
import { frameOf, lightUv, type BakedLamp, type BakedSky, type Layout } from './light';
import { readStructure } from './map';
import { moversOf, structuresIn, type MoverBox } from './movers';
import { drawnFaces } from './trims';

/**
 * A STRUCTURE, DRAWN (the shooter's S1, S2): its faces, the same ones its mesh collides with, in one mesh a surface; and
 * its movers (doors' leaves, lifts' platforms) where the simulation has them, between its last two steps.
 *
 * - **Pictures by the world's meters** (S1): every face mapped by where it is (`uvOf`), a wall along it and up, a floor
 *   by x and z; a picture covers its surface's `tile` (`art/surfaces.py`: colour, relief, roughness, metal, glow) and
 *   runs on across faces, from one room into the next.
 * - **Light that stays** (S2): when a structure appears, its still lamps, the sun and the sky are worked out into its
 *   faces (`bakeLight`), into an atlas each face has a patch of (its second picture coordinates); its materials take their
 *   still light from it, and of the scene's real lights only what moves (`bakeLighting`: a mask each frame says which
 *   of the pool's lights are lamps the atlas has).
 */
export const SURFACE_COLORS: Readonly<Record<string, number>> = {
  stone: 0x8a8378,
  flagstone: 0x6f675c,
  plaster: 0xb7ad9c,
  brick: 0x8c4f3c,
  metal: 0x6d7378,
  rust: 0x7d4a2e,
  grate: 0x4e5357,
  timber: 0x6b4b31,
  concrete: 0x8f8e88,
  tiles: 0x9aa3a0,
  rock: 0x5f574d,
  slag: 0x3a2b26,
  door: 0x5d6166,
  platform: 0x575c61,
};

/** What the script made of each surface: the size its picture covers (m), its roughness, its metal, whether it glows. */
export const SURFACES: Readonly<Record<string, { tile: number; roughness: number; metalness: number; glow: boolean }>> = (
  made as { surfaces: Record<string, { tile: number; roughness: number; metalness: number; glow: boolean }> }
).surfaces;

/** A surface's colour when its pictures are not there: its own, or a grey of its own made from its name. */
export function surfaceColor(surface: string): number {
  const own = SURFACE_COLORS[surface];
  if (own !== undefined) return own;
  let h = 0;
  for (let i = 0; i < surface.length; i++) h = (h * 31 + surface.charCodeAt(i)) >>> 0;
  const v = 0x60 + (h % 0x40);
  return (v << 16) | (v << 8) | v;
}

/** A point's place on a face, in meters along the face's frame (`frameOf`): along it, and up it. */
export function uvOf(p: Vec3, n: Vec3): [number, number] {
  const { t, b } = frameOf(n);
  return [p[0] * t[0] + p[1] * t[1] + p[2] * t[2], p[0] * b[0] + p[1] * b[1] + p[2] * b[2]];
}

/**
 * Faces as one geometry: each triangle's corners, its face's normal and frame (the relief's tangent), its picture's
 * coordinates (its meters over its surface's tile: up the picture is up the face, three reading pictures from their top)
 * and, with an atlas, its light's.
 */
export function geometryOf(faces: readonly Face[], light?: { layout: Layout; index: readonly number[] }): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const tangent: number[] = [];
  const uv: number[] = [];
  const uv1: number[] = [];
  faces.forEach((f, k) => {
    const tile = SURFACES[f.surface]?.tile ?? 2;
    const { t } = frameOf(f.normal);
    const chart = light ? light.layout.charts[light.index[k]!]! : null;
    for (const tri of triangulate(f.points, f.normal))
      for (const i of tri) {
        const p = f.points[i]!;
        position.push(...p);
        normal.push(...f.normal);
        tangent.push(...t, 1);
        const [s, w] = uvOf(p, f.normal);
        uv.push(s / tile, -w / tile);
        if (chart) uv1.push(...lightUv(light!.layout, chart, p));
      }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('tangent', new THREE.Float32BufferAttribute(tangent, 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (light) g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
  g.computeBoundingSphere();
  return g;
}

/** A box's faces, around its middle, seen from outside (a mover's leaf or platform). */
export function boxFaces(half: Vec3, surface: string): Face[] {
  const [x, y, z] = half;
  const c = (sx: number, sy: number, sz: number): Vec3 => [sx * x, sy * y, sz * z];
  const quads: [Vec3, Vec3[]][] = [
    [
      [1, 0, 0],
      [c(1, -1, 1), c(1, -1, -1), c(1, 1, -1), c(1, 1, 1)],
    ],
    [
      [-1, 0, 0],
      [c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)],
    ],
    [
      [0, 1, 0],
      [c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)],
    ],
    [
      [0, -1, 0],
      [c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)],
    ],
    [
      [0, 0, 1],
      [c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)],
    ],
    [
      [0, 0, -1],
      [c(1, -1, -1), c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1)],
    ],
  ];
  return quads.map(([normal, points]) => ({ points, normal, surface, kind: 'solid' as const, owner: surface }));
}

/** A surface's pictures, as the script made them: its colour, its relief, its glow. */
type Pictures = { map: THREE.Texture | null; normalMap: THREE.Texture | null; emissiveMap: THREE.Texture | null };

/** The still lamps of a world, as the drawing lights them (one that follows a signal, or breaks, is not still: it is drawn live). */
export function stillLamps(world: World): { lamps: BakedLamp[]; keys: Set<string> } {
  const lamps: BakedLamp[] = [];
  const keys = new Set<string>();
  const color = new THREE.Color(LAMP_LIGHT);
  for (const e of world.with('lamp')) {
    if (!e.transform || e.breakable || e.lamp.signal || !e.lamp.on || e.lamp.intensity <= 0) continue;
    const i = e.lamp.intensity * DRAWN_INTENSITY;
    lamps.push({ at: [...e.transform.position], radius: e.lamp.radius, color: [color.r * i, color.g * i, color.b * i] });
    keys.add(`lamp:${e.id}`);
  }
  return { lamps, keys };
}

/** The scene's sky as it lights now: its sun (the brightest directional light, toward it) and its fill. */
function skyOf(scene: THREE.Scene): BakedSky {
  let sun: THREE.DirectionalLight | null = null;
  let fill: THREE.HemisphereLight | null = null;
  scene.traverse((o) => {
    if (o instanceof THREE.DirectionalLight && o.intensity > 0 && (!sun || o.intensity > sun.intensity)) sun = o;
    if (o instanceof THREE.HemisphereLight && o.intensity > 0) fill = o;
  });
  const s = sun as THREE.DirectionalLight | null;
  const f = fill as THREE.HemisphereLight | null;
  const rgb = (c: THREE.Color, k: number): Vec3 => [c.r * k, c.g * k, c.b * k];
  return {
    sun: s
      ? { toward: s.position.clone().sub(s.target.position).normalize().toArray() as Vec3, color: rgb(s.color, s.intensity) }
      : null,
    fill: f ? { sky: rgb(f.color, f.intensity), ground: rgb(f.groundColor, f.intensity) } : null,
  };
}
const skyKey = (s: BakedSky) => JSON.stringify(s, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));

export function mountStructures(page: GamePage): Piece {
  const { scene } = page.stage;
  const pictures = new Map<string, Pictures>();
  let picturesIn = false;
  const mask: BakedMask = bakedMask(MOST_LIGHTS);
  let bakedKeys = new Set<string>();
  page.assets.use(
    surfacesFile,
    (gltf) => {
      gltf.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (!(o as THREE.Mesh).isMesh || !m) return;
        for (const t of [m.map, m.normalMap, m.emissiveMap]) {
          if (!t) continue;
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = page.stage.quality.anisotropy;
          t.needsUpdate = true;
        }
        pictures.set(o.name, { map: m.map, normalMap: m.normalMap, emissiveMap: m.emissiveMap });
      });
      picturesIn = true;
      drawn = '';
    },
    (error) => console.warn('the architect’s surfaces did not load', error),
  );

  /** A surface's material: its pictures (once loaded), its roughness and metal, its glow; with an atlas, its still light. */
  const materialOf = (surface: string, lightMap: THREE.Texture | null) => {
    const own = SURFACES[surface];
    const p = pictures.get(surface);
    const m = new THREE.MeshStandardMaterial({
      color: p?.map ? 0xffffff : surfaceColor(surface),
      map: p?.map ?? null,
      normalMap: p?.normalMap ?? null,
      roughness: own?.roughness ?? 0.9,
      metalness: own?.metalness ?? 0,
      emissive: p?.emissiveMap ? 0xffffff : 0x000000,
      emissiveMap: p?.emissiveMap ?? null,
      emissiveIntensity: p?.emissiveMap ? 2.5 : 0,
    });
    if (lightMap) {
      m.lightMap = lightMap;
      m.lightMapIntensity = 1;
      bakeLighting(m, mask);
    }
    return m;
  };
  const groups: THREE.Group[] = [];
  const owned: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const movers = new Map<number, { mesh: THREE.Mesh; was: THREE.Vector3; box: MoverBox }>();
  let world: World | null = null;
  let drawn = '';
  let waited = 0;
  // The worker that works the light out, made when a structure first asks; each ask numbered (an answer to an old one
  // is let go).
  let baker: Worker | null = null;
  let asks = 0;
  /**
   * (The forge's S4b) A new world's steps held while its light is worked out (`page.prepare`: its clock and its monsters
   * wait for it), given back when the last of its structures' light comes; how many are still to come.
   */
  let holding: (() => void) | null = null;
  let pending = 0;
  const release = () => {
    holding?.();
    holding = null;
  };

  const clear = () => {
    for (const g of groups) {
      scene.remove(g);
      g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    groups.length = 0;
    for (const { mesh } of movers.values()) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    movers.clear();
    for (const m of owned) m.dispose();
    owned.length = 0;
    for (const t of textures) t.dispose();
    textures.length = 0;
  };
  /** The world's structures, each a group of one mesh a surface, its light worked out into an atlas; its movers, by their names. */
  /** One structure's meshes, a surface each, with or without its light (its atlas, once worked out). */
  const meshesOf = (
    group: THREE.Group,
    name: string,
    faces: readonly Face[],
    light: { layout: Layout; map: THREE.Texture } | null,
  ) => {
    for (const child of [...group.children]) {
      group.remove(child);
      (child as THREE.Mesh).geometry.dispose();
    }
    const bySurface = new Map<string, number[]>();
    faces.forEach((f, k) => bySurface.set(f.surface, [...(bySurface.get(f.surface) ?? []), k]));
    for (const [surface, ks] of bySurface) {
      const material = materialOf(surface, light?.map ?? null);
      owned.push(material);
      const mesh = new THREE.Mesh(
        geometryOf(
          ks.map((k) => faces[k]!),
          light ? { layout: light.layout, index: ks } : undefined,
        ),
        material,
      );
      mesh.name = `${name}.${surface}`;
      group.add(mesh);
    }
  };
  /**
   * The world's structures, each a group of one mesh a surface, drawn at once with the scene's lights; its still light
   * asked of the worker, and put in when it comes (if the world is still the one it was asked for). Its movers, by name.
   */
  const collect = (w: World) => {
    clear();
    world = w;
    const asked = ++asks;
    page.container.dataset.baked = 'no';
    pending = structuresIn(w).length;
    if (pending === 0) release();
    const still = stillLamps(w);
    bakedKeys = new Set();
    const sky = skyOf(scene);
    for (const { entity, structure, lines } of structuresIn(w)) {
      const at = entity.transform!.position;
      const group = new THREE.Group();
      group.position.set(...at);
      const faces = drawnFaces(structure, facesOf(structure));
      const name = entity.name ?? 'structure';
      meshesOf(group, name, faces, null);
      scene.add(group);
      groups.push(group);
      for (const box of moversOf(structure, at)) {
        const e = w.named(box.name);
        if (!e) continue;
        const material = materialOf(box.surface, null);
        owned.push(material);
        const mesh = new THREE.Mesh(geometryOf(boxFaces(box.half, box.surface)), material);
        mesh.name = box.name;
        scene.add(mesh);
        movers.set(e.id, { mesh, was: new THREE.Vector3(...e.transform!.position), box });
      }
      if (!baker) {
        baker = new Worker(new URL('./bake-worker.ts', import.meta.url), { type: 'module' });
        // (A worker that fails gives the steps back: the level plays with its lamps alone.)
        baker.addEventListener('error', release);
      }
      const ask: BakeAsk = { id: asked, lines: [...lines], at: [...at], lamps: still.lamps, sky };
      const answer = (e: MessageEvent<{ id: number; layout: Layout; light: Float32Array; rays: number; ms: number }>) => {
        if (e.data.id !== asked) return;
        baker!.removeEventListener('message', answer);
        if (asks !== asked) return;
        const { layout, light } = e.data;
        const map = new THREE.DataTexture(halfFloats(light), layout.width, layout.height, THREE.RGBAFormat, THREE.HalfFloatType);
        map.channel = 1;
        map.magFilter = THREE.LinearFilter;
        map.minFilter = THREE.LinearFilter;
        map.colorSpace = THREE.LinearSRGBColorSpace;
        map.needsUpdate = true;
        textures.push(map);
        meshesOf(group, name, faces, { layout, map });
        bakedKeys = still.keys;
        page.container.dataset.bakeMs = e.data.ms.toFixed(0);
        page.container.dataset.bakeRays = String(e.data.rays);
        page.container.dataset.baked = 'yes';
        if (--pending <= 0) release();
      };
      baker.addEventListener('message', answer);
      baker.postMessage(ask);
    }
    drawn = signature(w);
  };
  const signature = (w: World) =>
    `${picturesIn} ${skyKey(skyOf(scene))} ` +
    structuresIn(w)
      .map(({ entity }) => `${entity.id}:${(entity.body!.shape as { triangles: string }).triangles}`)
      .join(' ');

  return {
    beforeStep() {
      if (!world) return;
      for (const [id, m] of movers) {
        const e: Entity | undefined = world.entities.get(id);
        if (e?.transform) m.was.set(...e.transform.position);
      }
    },
    frame({ world: w, alpha }) {
      // (Its first frames: the lights' piece sets the sky's light; the light is worked out once it has.)
      if (w !== world) {
        waited = 0;
        // (A level started again keeps the light it had: nothing to wait for.)
        if (!holding && structuresIn(w).length > 0 && signature(w) !== drawn) holding = page.prepare();
      }
      if (waited < 2) {
        waited++;
        world = w;
        return;
      }
      if (signature(w) !== drawn) collect(w);
      else if (pending <= 0) release();
      // Which of the pool's real lights the atlas already has (a still lamp): those, masked; the rest light the faces.
      const lit = page.stage.lights.lit;
      for (let i = 0; i < mask.mgDynamic.value.length; i++) mask.mgDynamic.value[i] = lit[i] && bakedKeys.has(lit[i]!) ? 0 : 1;
      for (const [id, m] of movers) {
        const e = w.entities.get(id);
        if (!e?.transform) continue;
        m.mesh.position.copy(m.was).lerp(new THREE.Vector3(...e.transform.position), alpha);
      }
    },
    stop() {
      clear();
      release();
      baker?.terminate();
      baker = null;
    },
  };
}

/** Floats as half floats (three's half-float texture data). */
function halfFloats(data: Float32Array): Uint16Array {
  const out = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = THREE.DataUtils.toHalfFloat(Math.min(data[i]!, 65000));
  return out;
}

/** (For a test's sake) a structure's lines drawn as one geometry a surface, without a page or light. */
export function surfacesOf(lines: readonly string[]): Map<string, THREE.BufferGeometry> {
  const bySurface = new Map<string, Face[]>();
  for (const f of facesOf(readStructure(lines))) bySurface.set(f.surface, [...(bySurface.get(f.surface) ?? []), f]);
  return new Map([...bySurface].map(([s, faces]) => [s, geometryOf(faces)]));
}

export { familyOf, MARKS, mountMarks } from './marks';
