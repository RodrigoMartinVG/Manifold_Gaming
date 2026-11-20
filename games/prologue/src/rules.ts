import { characterParts, CHARACTER_VERSION } from '@manifold/character';
import { quat, vec3, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  component,
  heightAt,
  setComponent,
  STEP,
  type Cartridge,
  type Entity,
  type Event,
  type Level,
  type World,
  type ZoneKinds,
} from '@manifold/core';
import { FOREST_TERRAINS, FOREST_VERSION, FOREST_ZONES, placeStag, plantTrees, VALLEY } from '@manifold/forest';
import { followPlayers, notice, SHELL_VERSION } from '@manifold/shell/run';

/** The zones the prologue understands: where one comes back to, the motes to gather, the spring; and the forest's water. */
export const PROLOGUE_ZONES: ZoneKinds = { checkpoint: {}, mote: {}, goal: {}, ...FOREST_ZONES };

/** How the knight is doing: where it started and comes back to, when it started and reached the spring (−1: not yet), the motes. */
export type Walker = { spawn: Vec3; checkpoint: Vec3; start: number; finish: number; motes: number };
const WALKER = 'prologue.walker';
export const walker = (e: Entity) => component<Walker>(e, WALKER);

/**
 * THE LIGHT THAT LEADS: where it floats (its route's points, x and z: over the ground, `HOVER` m up), at most
 * `SPEED` m/s, only while the knight is within `NEAR` m of it (it waits for it); at the clearing (its third
 * point) it waits too until the three motes are gathered. Its route was walked by the navigation over terrain,
 * every stretch of it (games/prologue/src/prologue.test.ts).
 */
export const ROUTE: readonly (readonly [number, number])[] = [
  [30, 216],
  [14, 4],
  [8, 0],
  [-20, 0],
  [-18, -60],
  [-12, -120],
  [-3, -152],
  [-1, -160],
];
export const LIGHT = { speed: 5, near: 11, hover: 1.7, waitsAt: 1 } as const;
export type Guide = { next: number };
const GUIDE = 'prologue.guide';
export const guide = (e: Entity) => component<Guide>(e, GUIDE);

/** The knight: the games' character, its look the forest's knight (decision 0032), and its walker. */
function knight(world: World, player: number, at: Vec3, facing: Vec3) {
  const parts = characterParts({ player, facing, color: [0x6f8f4e, 0x4a9fd8, 0xd86a4a][(player - 1) % 3]! });
  world.createEntity({
    name: player === 1 ? 'knight' : `knight_${player}`,
    transform: { position: [...at], rotation: quat.identity() },
    body: parts.body,
    character: parts.character,
    appearance: { ...parts.appearance, model: 'forest.knight' },
    game: { [WALKER]: { spawn: [...at], checkpoint: [...at], start: world.tick, finish: -1, motes: 0 } satisfies Walker },
  });
}

const motes = (world: World) => [...world.with('sensor')].filter((e) => e.sensor.kind === 'mote');

/**
 * THE VERSION OF ITS RULES (decision 0033's parts): it goes up when they change what a replay gives.
 *
 *   1  the forest's F3e: the light, the motes, the spring
 */
export const PROLOGUE_VERSION = 1;

/**
 * THE PROLOGUE'S RULES (the forest's F3e): the valley at dusk from its level, its trees and its two stags; the knight
 * at the entrance (each player who joins, beside the first); the light that leads it, waiting for it; three motes
 * at the clearing; a checkpoint the knight comes back to if it falls in the lake; the spring ends it. Headless:
 * what it keeps is the world's (hashed, in snapshots, in replays).
 */
export function createPrologue(levels: Readonly<Record<string, Level>>): Cartridge {
  const level = levels['bridge']!;
  return {
    id: 'prologue',
    title: 'The bridge',
    versions: { prologue: PROLOGUE_VERSION, ...SHELL_VERSION, ...CHARACTER_VERSION, ...FOREST_VERSION },
    zones: PROLOGUE_ZONES,
    terrains: FOREST_TERRAINS,
    onStart(world) {
      buildLevel(world, level);
      plantTrees(world);
      // The two guardians, either side of the spring, looking at it.
      placeStag(world, -16, -166, 60);
      placeStag(world, 17, -163, -60);
      for (const mote of motes(world)) {
        world.give(mote, 'appearance', { shape: 'sphere', size: [0.3, 0.3, 0.3], color: 0xfff0b0 });
        world.give(mote, 'spin', { angularVelocity: [0, 2, 0] });
      }
      const [x, z] = ROUTE[0]!;
      const light = world.createEntity({
        name: 'light',
        transform: { position: [x, heightAt(VALLEY, x, z) + LIGHT.hover, z], rotation: quat.identity() },
        lamp: { radius: 9, intensity: 1.3, signal: null },
        appearance: { shape: 'sphere', size: [0.35, 0.35, 0.35], color: 0xffd27a },
      });
      setComponent(light, GUIDE, { next: 1 } satisfies Guide);
      knight(world, 1, level.spawn, level.facing);
    },
    onStep(world, events: readonly Event[]) {
      followPlayers(world, {
        spawn: (first) => (first && walker(first)?.spawn) ?? [0, 1, 0],
        make: (p, at, first) => knight(world, p, at, first?.character?.facing ?? [0, 0, -1]),
      });
      lead(world);
      for (const ev of events) {
        if (ev.type !== 'sensorEntered') continue;
        const zone = world.entities.get(ev.sensor);
        const e = world.entities.get(ev.entity);
        const run = e && walker(e);
        const player = e?.character?.player;
        if (!zone?.sensor || !zone.transform || !e || !run || player === undefined) continue;
        switch (zone.sensor.kind) {
          case 'water':
            world.place(e, run.checkpoint);
            notice(world, player, 'prologue.water');
            break;
          case 'checkpoint':
            if (!vec3.equals(run.checkpoint, zone.transform.position)) {
              run.checkpoint = [...zone.transform.position];
              notice(world, player, 'prologue.checkpoint');
            }
            break;
          case 'mote':
            world.removeEntity(zone.id);
            run.motes++;
            notice(world, player, 'prologue.mote', [run.motes, motes(world).length]);
            break;
          case 'goal':
            if (run.finish < 0) run.finish = world.tick;
            break;
        }
      }
    },
  };
}

/** The light, a step on: towards its next point while the knight is near (and, at the clearing, the motes gathered). */
function lead(world: World) {
  const light = world.named('light');
  const g = light && guide(light);
  const hero = [...world.with('character')].find((e) => e.character.player === 1);
  if (!light?.transform || !g || !hero?.transform || g.next >= ROUTE.length) return;
  const at = light.transform.position;
  const me = hero.transform.position;
  if ((me[0] - at[0]) * (me[0] - at[0]) + (me[2] - at[2]) * (me[2] - at[2]) > LIGHT.near * LIGHT.near) return;
  if (g.next > LIGHT.waitsAt && motes(world).length > 0) return;
  const [tx, tz] = ROUTE[g.next]!;
  const dx = tx - at[0];
  const dz = tz - at[2];
  const d = Math.sqrt(dx * dx + dz * dz);
  const most = LIGHT.speed * STEP;
  const [x, z] = d <= most ? [tx, tz] : [at[0] + (dx / d) * most, at[2] + (dz / d) * most];
  light.transform.position = [x, heightAt(VALLEY, x, z) + LIGHT.hover, z];
  if (d <= most) g.next++;
}
