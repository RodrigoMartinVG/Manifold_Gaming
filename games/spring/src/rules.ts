import { characterParts, CHARACTER_VERSION } from '@manifold/character';
import { quat, vec3, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  component,
  dismount,
  RIDE_SYSTEM,
  WATER_SYSTEM,
  setComponent,
  STEP,
  type Cartridge,
  type Entity,
  type Event,
  type Level,
  type World,
  type ZoneKinds,
} from '@manifold/core';
import {
  BEAM_SYSTEM,
  beamPieces,
  bites,
  FOREST_BRAINS,
  FOREST_LIGHT_VERSION,
  FOREST_TERRAINS,
  FOREST_VERSION,
  FOREST_ZONES,
  makeFox,
  makeWolf,
  makeYoungStag,
  ORDER_INPUT,
  placeStag,
  plantTrees,
  ROT,
  SHIELD,
  shieldOf,
  SHINE_INPUT,
  type Rot,
  type Shield,
} from '@manifold/forest';
import { KIT, KIT_VERSION } from '@manifold/kit';
import { followPlayers, notice, SHELL_VERSION } from '@manifold/shell/run';

/**
 * The zones a level of the spring understands: the wells (where one comes back to, its light full), the goal, the
 * spring (a goal that counts only once all the Rot of the level is purified), a plate
 * (what a signal counts on), where the young stag stands (`stagling`, F6: `facing`, its x and z), where a wolf of the
 * Rot starts (`facing`: its x and z), where the fox starts, where a guardian stag stands (`turn`: degrees about the
 * vertical); and the forest's water.
 */
export const SPRING_ZONES: ZoneKinds = {
  well: {},
  goal: {},
  spring: {},
  plate: {},
  wolf: { facing: 2 },
  fox: {},
  stag: { turn: 1 },
  stagling: { facing: 2 },
  ...FOREST_ZONES,
  // (The forest's F6) Its water is a medium: its density (kg/m³), which the engine reads (one swims in it).
  water: { density: 1 },
};

/** What a level's thing that vanishes when purified affords (a veil of the Rot across a way: it opens it). */
export const VEIL = 'spring.veil';

/**
 * THE LIGHT, IN NUMBERS (the spring's design, decision 0032: the light is life, weapon and key): how much the shield
 * holds, what it spends a second while up, what it gets back a second while down, what a bite takes.
 */
export const LIGHT = { most: 100, drain: 8, refill: 4, bite: 25 } as const;

/** How the knight is doing: where it started and comes back to, when it started and finished, its times dimmed, its bites, what it purified. */
export type Knight = {
  spawn: Vec3;
  checkpoint: Vec3;
  start: number;
  finish: number;
  dimmed: number;
  bitten: number;
  purified: number;
};
const KNIGHT = 'spring.knight';
export const knight = (e: Entity) => component<Knight>(e, KNIGHT);
export const shieldOfKnight = (e: Entity) => component<Shield>(e, SHIELD);

/** The knight: the games' character, its look the forest's knight, its shield's light and its record. */
function makeKnight(world: World, player: number, at: Vec3, facing: Vec3) {
  const parts = characterParts({ player, facing, color: [0x6f8f4e, 0x4a9fd8, 0xd86a4a][(player - 1) % 3]! });
  const e = world.createEntity({
    name: player === 1 ? 'knight' : `knight_${player}`,
    transform: { position: [...at], rotation: quat.identity() },
    body: parts.body,
    // (The forest's F6) It swims.
    character: { ...parts.character, can: { ...parts.character.can, swim: true } },
    appearance: { ...parts.appearance, model: 'forest.knight' },
    game: {
      [KNIGHT]: {
        spawn: [...at],
        checkpoint: [...at],
        start: world.tick,
        finish: -1,
        dimmed: 0,
        bitten: 0,
        purified: 0,
      } satisfies Knight,
    },
  });
  setComponent(e, SHIELD, shieldOf(LIGHT.most, LIGHT.drain));
}

/** Whether all the Rot of the level is purified. */
export const allPurified = (world: World) =>
  [...world.entities.values()].every((e) => {
    const r = component<Rot>(e, ROT);
    return !r || r.purified;
  });

/**
 * A KNIGHT DIMMED (its light gone under a bite, its breath out, the water it cannot swim): off what it rides, back at
 * its last well, its light and breath full, counted.
 */
function dim(world: World, k: Entity, say: string) {
  const run = knight(k);
  const s = shieldOfKnight(k);
  if (!run || !s) return;
  dismount(world, k);
  run.dimmed++;
  s.light = s.most;
  world.place(k, run.checkpoint);
  delete k.character!.breath;
  notice(world, k.character!.player, say);
}

/** The first bot's player number (the wolves and the fox drive characters too; players who join are 2, 3…). */
const BOTS = 100;

/**
 * THE VERSION OF ITS RULES (decision 0033's parts): it goes up when they change what a replay gives.
 *
 *   1  the forest's F5d: the light as life, the wolves' bites, the wells, the veils, the spring once all is purified
 *   2  the forest's F6: the knight swims (its breath out, it is dimmed), rides the young stag; water a medium
 */
export const SPRING_VERSION = 2;

/**
 * THE SPRING'S RULES (the forest's F5d, decision 0032): a level of the valley at dusk from its file, with the kit's
 * walls for its ruins and the valley's trees; the shield's light (the forest's beam, a system of its library) and
 * what the level says its things are for (mirrors, crystals, the Rot); the wolves, the fox and the stags where its
 * zones say; the knight at its start (each player who joins, beside the first).
 *
 * The light is life, weapon and key: the shield spends it while up and gets it back while down; a bite takes some,
 * and one with less left than that dims the knight, back at its last well with its light full. A well fills it.
 * What the light purifies is told, and a veil of the Rot vanishes when purified (the way it closed opens). The spring,
 * a goal, counts only once all the Rot of the level is purified. Headless: what it keeps is the world's.
 */
export function createSpring(levels: Readonly<Record<string, Level>>): Cartridge {
  const names = Object.keys(levels);
  return {
    id: 'spring',
    title: 'The spring',
    versions: {
      spring: SPRING_VERSION,
      ...SHELL_VERSION,
      ...CHARACTER_VERSION,
      ...FOREST_VERSION,
      ...FOREST_LIGHT_VERSION,
      ...KIT_VERSION,
    },
    zones: SPRING_ZONES,
    kit: KIT,
    terrains: FOREST_TERRAINS,
    systems: [BEAM_SYSTEM, RIDE_SYSTEM, WATER_SYSTEM],
    inputs: [SHINE_INPUT, ORDER_INPUT],
    brains: FOREST_BRAINS,
    onDeclare(registry) {
      registry.declareVariable({
        name: 'spring.level',
        description: 'Which level of the spring is built: one of `games/spring/levels/`.',
        scope: 'startup',
        type: { kind: 'option', options: names },
        default: names.includes('spring') ? 'spring' : names[0]!,
      });
    },
    onStart(world, registry) {
      const level = levels[String(registry.value('spring.level'))]!;
      buildLevel(world, level);
      plantTrees(world);
      beamPieces(world);
      let bot = BOTS;
      for (const zone of [...world.with('sensor')]) {
        const at = zone.transform!.position;
        const p = zone.sensor.params;
        if (zone.sensor.kind === 'wolf') {
          const f = p.facing ?? [0, 1];
          makeWolf(world, bot++, at, [f[0]!, 0, f[1]!]);
        } else if (zone.sensor.kind === 'fox') makeFox(world, bot++, at);
        else if (zone.sensor.kind === 'stagling') {
          const f = p.facing ?? [0, -1];
          makeYoungStag(world, bot++, at, [f[0]!, 0, f[1]!]);
        } else if (zone.sensor.kind === 'water') {
          // Drawn as the water it is, its top its surface.
          const half = zone.sensor.half;
          world.give(zone, 'appearance', {
            shape: 'box',
            size: [2 * half[0], 2 * half[1], 2 * half[2]],
            color: 0x2f5f7f,
            opacity: 0.6,
          });
        } else if (zone.sensor.kind === 'stag') placeStag(world, at[0], at[2], p.turn?.[0] ?? 0);
      }
      makeKnight(world, 1, level.spawn, level.facing);
    },
    onStep(world, events: readonly Event[]) {
      followPlayers(world, {
        // (Not the bots', nor a mount: the young stag has no brain, and is nobody's character.)
        ours: (e) => !e.brain && !e.mount,
        spawn: (first) => (first && knight(first)?.spawn) ?? [0, 1, 0],
        make: (p, at, first) => makeKnight(world, p, at, first?.character?.facing ?? [0, 0, -1]),
      });
      // The light: back while the shield is down.
      for (const e of world.with('character')) {
        const s = shieldOfKnight(e);
        if (s && !s.on) s.light = Math.min(s.most, s.light + LIGHT.refill * STEP);
      }
      // The bites: each takes light; one with less left than it dims the knight.
      for (const { knight: k } of bites(world)) {
        const s = shieldOfKnight(k);
        const run = knight(k);
        if (!s || !run) continue;
        run.bitten++;
        if (s.light < LIGHT.bite) dim(world, k, 'spring.dimmed');
        else {
          s.light -= LIGHT.bite;
          notice(world, k.character!.player, 'spring.bitten');
        }
      }
      // (The forest's F6) Its breath out under the water: dimmed, as by a bite.
      for (const k of [...world.with('character')]) if (k.character.breath === 0 && knight(k)) dim(world, k, 'spring.drowned');
      // What was purified: told once; a veil vanishes.
      for (const e of [...world.entities.values()]) {
        const r = component<Rot>(e, ROT);
        if (!r?.purified || r.told) continue;
        r.told = true;
        for (const k of world.with('character')) {
          const run = knight(k);
          if (run) run.purified++;
        }
        notice(world, 1, e.affords?.includes(VEIL) ? 'spring.veil' : e.character ? 'spring.wolf' : 'spring.purified');
        if (e.affords?.includes(VEIL)) world.removeEntity(e.id);
      }
      for (const ev of events) {
        if (ev.type !== 'sensorEntered') continue;
        const zone = world.entities.get(ev.sensor);
        // (The forest's F6) A mount ridden that comes in brings its rider in.
        const came = world.entities.get(ev.entity);
        const e = came?.mount?.rider != null ? world.entities.get(came.mount.rider) : came;
        const run = e && knight(e);
        const player = e?.character?.player;
        if (!zone?.sensor || !zone.transform || !e || !run || player === undefined) continue;
        switch (zone.sensor.kind) {
          case 'water':
            // (The forest's F6) One that swims swims; one that cannot is sent back.
            if (!e.character?.can.swim) dim(world, e, 'spring.water');
            break;
          case 'well': {
            const s = shieldOfKnight(e);
            if (s) s.light = s.most;
            if (!vec3.equals(run.checkpoint, zone.transform.position)) {
              run.checkpoint = [...zone.transform.position];
              notice(world, player, 'spring.well');
            }
            break;
          }
          case 'goal':
            if (run.finish < 0) run.finish = world.tick;
            break;
          case 'spring':
            if (run.finish >= 0) break;
            if (allPurified(world)) run.finish = world.tick;
            else notice(world, player, 'spring.notyet');
            break;
        }
      }
    },
  };
}
