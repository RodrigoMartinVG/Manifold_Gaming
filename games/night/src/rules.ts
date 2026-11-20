import { characterParts, CHARACTER_VERSION } from '@manifold/character';
import { quat, vec3, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  component,
  dismount,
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
  BURST_INPUT,
  CRYSTAL,
  FOREST_BRAINS,
  FOREST_LIGHT_VERSION,
  FOREST_TERRAINS,
  FOREST_VERSION,
  FOREST_ZONES,
  makeNest,
  makeWolf,
  NEST,
  plantTrees,
  ROT,
  SHIELD,
  shieldOf,
  SHINE_INPUT,
  stings,
  SWARM_SYSTEM,
  type Crystal,
  type Rot,
  type Shield,
} from '@manifold/forest';
import { followPlayers, notice, SHELL_VERSION } from '@manifold/shell/run';

/** The zones a level of the night understands: the well it starts at, where a wolf of the Rot or of a pack starts (`facing`: x and z); the forest's water. */
export const NIGHT_ZONES: ZoneKinds = { well: {}, wolf: { facing: 2 }, pack: { facing: 2 }, ...FOREST_ZONES };

/** What a level's thing that is a nest of the Rot affords: the Rot on it, three times a stone's, and its moths. */
export const NEST_WORD = 'night.nest';
/** A nest: a moth every `every` steps, `most` of them flying at once, the Rot on it `amount` (a stone's is 1). */
export const NESTS = { every: 75, most: 6, amount: 3 } as const;

/**
 * THE LIGHT, IN NUMBERS (the night's design): as the spring's (its shield 100, spent at 8 a second up, back at 4 down,
 * a bite 25), and a moth's sting 4 (at most one a moth every 1.5 s: six in a closed hall at 6 every 40 steps took
 * 54 a second, measured).
 */
export const LIGHT = { most: 100, drain: 8, refill: 4, bite: 25, sting: 4 } as const;

/** How the knight is doing: where it started and comes back to, when it started and finished, its times dimmed, the beacons it lit, the nests purified. */
export type Knight = {
  spawn: Vec3;
  checkpoint: Vec3;
  start: number;
  finish: number;
  dimmed: number;
  beacons: number;
  nests: number;
};
const KNIGHT = 'night.knight';
export const knight = (e: Entity) => component<Knight>(e, KNIGHT);
export const shieldOfKnight = (e: Entity) => component<Shield>(e, SHIELD);

function makeKnight(world: World, player: number, at: Vec3, facing: Vec3) {
  const parts = characterParts({ player, facing, color: [0x6f8f4e, 0x4a9fd8, 0xd86a4a][(player - 1) % 3]! });
  const e = world.createEntity({
    name: player === 1 ? 'knight' : `knight_${player}`,
    transform: { position: [...at], rotation: quat.identity() },
    body: parts.body,
    character: { ...parts.character, can: { ...parts.character.can, swim: true } },
    appearance: { ...parts.appearance, model: 'forest.knight' },
    game: {
      [KNIGHT]: {
        spawn: [...at],
        checkpoint: [...at],
        start: world.tick,
        finish: -1,
        dimmed: 0,
        beacons: 0,
        nests: 0,
      } satisfies Knight,
    },
  });
  setComponent(e, SHIELD, shieldOf(LIGHT.most, LIGHT.drain));
}

/** The nests of the world, and those still with the Rot on them. */
export const nestsOf = (world: World) => [...world.entities.values()].filter((e) => component(e, NEST));
export const nestsLeft = (world: World) => nestsOf(world).filter((e) => !component<Rot>(e, ROT)?.purified).length;
/** The beacons of the world (crystals whose names start with `beacon`), and whether each is lit for good (its latch, `<name>_on`). */
export const beaconsOf = (world: World) =>
  [...world.entities.values()].filter((e) => component<Crystal>(e, CRYSTAL) && e.name?.startsWith('beacon'));
export const beaconLit = (world: World, e: Entity) => world.signal(`${e.name}_on`) > 0;

/** A knight dimmed (its light gone under a bite or a sting): off what it rides, back at its last beacon, its light full, counted. */
function dim(world: World, k: Entity, say: string) {
  const run = knight(k);
  const s = shieldOfKnight(k);
  if (!run || !s) return;
  dismount(world, k);
  run.dimmed++;
  s.light = s.most;
  world.place(k, run.checkpoint);
  notice(world, k.character!.player, say);
}

/** What a hurt costs: its light, or dimmed if it has less left than that. */
function hurt(world: World, k: Entity, cost: number, say: string) {
  const s = shieldOfKnight(k);
  if (!s || !knight(k)) return;
  if (s.light < cost) dim(world, k, 'night.dimmed');
  else {
    s.light -= cost;
    notice(world, k.character!.player, say);
  }
}

/** The first bot's player number. */
const BOTS = 100;

/**
 * THE VERSION OF ITS RULES (decision 0033's parts): it goes up when they change what a replay gives.
 *
 *   1  the forest's F7: the nests, the beacons, the stings and bites, a region taken back
 */
export const NIGHT_VERSION = 1;

/**
 * THE NIGHT'S RULES (the forest's F7, decision 0032: "levels to advance, never waves in an open field: the valley taken
 * back region by region, a beacon at each one as checkpoint and key, the Rot's nests as objectives"): a region of the
 * valley at night from its file, its trees; the shield's light (and its burst) and the Rot's swarms, systems of the
 * forest's library; what the level says its things are for (crystals, nests); wolves alone or in packs where its zones
 * say; the knight at its start.
 *
 * A moth's sting and a wolf's bite take light, and one with less left than that dims the knight back at its last
 * beacon. A beacon lit (the shield's light on its crystal: its lamp lit for good, a latch) is where the knight comes
 * back to, its light full. The region is taken back, the level done, once every nest is purified and every beacon lit.
 */
export function createNight(levels: Readonly<Record<string, Level>>): Cartridge {
  const names = Object.keys(levels);
  return {
    id: 'night',
    title: 'The night',
    versions: {
      night: NIGHT_VERSION,
      ...SHELL_VERSION,
      ...CHARACTER_VERSION,
      ...FOREST_VERSION,
      ...FOREST_LIGHT_VERSION,
    },
    zones: NIGHT_ZONES,
    terrains: FOREST_TERRAINS,
    systems: [SWARM_SYSTEM, BEAM_SYSTEM],
    inputs: [SHINE_INPUT, BURST_INPUT],
    brains: FOREST_BRAINS,
    onDeclare(registry) {
      registry.declareVariable({
        name: 'night.level',
        description: 'Which level of the night is built: one of `games/night/levels/`.',
        scope: 'startup',
        type: { kind: 'option', options: names },
        default: names.includes('bridge') ? 'bridge' : names[0]!,
      });
    },
    onStart(world, registry) {
      const level = levels[String(registry.value('night.level'))]!;
      buildLevel(world, level);
      plantTrees(world);
      beamPieces(world);
      for (const e of world.entities.values())
        if (e.affords?.includes(NEST_WORD)) {
          setComponent(e, ROT, { amount: NESTS.amount, purified: false, told: false } satisfies Rot);
          makeNest(e, NESTS.every, NESTS.most);
        }
      let bot = BOTS;
      for (const zone of [...world.with('sensor')]) {
        const kind = zone.sensor.kind;
        if (kind !== 'wolf' && kind !== 'pack') continue;
        const f = zone.sensor.params.facing ?? [0, 1];
        makeWolf(world, bot++, zone.transform!.position, [f[0]!, 0, f[1]!], kind === 'pack');
      }
      makeKnight(world, 1, level.spawn, level.facing);
    },
    onStep(world, events: readonly Event[]) {
      followPlayers(world, {
        ours: (e) => !e.brain && !e.mount,
        spawn: (first) => (first && knight(first)?.spawn) ?? [0, 1, 0],
        make: (p, at, first) => makeKnight(world, p, at, first?.character?.facing ?? [0, 0, -1]),
      });
      for (const e of world.with('character')) {
        const s = shieldOfKnight(e);
        if (s && !s.on) s.light = Math.min(s.most, s.light + LIGHT.refill * STEP);
      }
      for (const { knight: k } of bites(world)) hurt(world, k, LIGHT.bite, 'night.bitten');
      for (const { knight: k } of stings(world)) hurt(world, k, LIGHT.sting, 'night.stung');
      // What was purified: a nest told (and counted); the moths leave by themselves.
      for (const e of nestsOf(world)) {
        const r = component<Rot>(e, ROT)!;
        if (!r.purified || r.told) continue;
        r.told = true;
        for (const k of world.with('character')) {
          const run = knight(k);
          if (run) run.nests++;
        }
        notice(world, 1, 'night.nest');
      }
      // A beacon lit: told, counted, the knights' checkpoint, their light full.
      for (const ev of events) {
        if (ev.type !== 'signalChanged' || ev.value <= 0 || !ev.signal.endsWith('_on')) continue;
        const beacon = world.named(ev.signal.slice(0, -3));
        if (!beacon?.transform) continue;
        for (const k of world.with('character')) {
          const run = knight(k);
          const s = shieldOfKnight(k);
          if (!run || !s) continue;
          run.beacons++;
          run.checkpoint = vec3.add(beacon.transform.position, [1.2, 0.4, 1.2]);
          s.light = s.most;
        }
        notice(world, 1, 'night.beacon');
      }
      // The region taken back.
      if (nestsLeft(world) === 0 && beaconsOf(world).every((b) => beaconLit(world, b)))
        for (const k of world.with('character')) {
          const run = knight(k);
          if (run && run.finish < 0) run.finish = world.tick;
        }
      for (const ev of events) {
        if (ev.type !== 'sensorEntered') continue;
        const zone = world.entities.get(ev.sensor);
        const e = world.entities.get(ev.entity);
        const run = e && knight(e);
        if (!zone?.sensor || !e || !run) continue;
        if (zone.sensor.kind === 'water') dim(world, e, 'night.water');
      }
    },
  };
}
