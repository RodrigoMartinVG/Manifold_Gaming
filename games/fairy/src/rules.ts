import { quat, vec3, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  component,
  FLY,
  setComponent,
  type Cartridge,
  type Entity,
  type Event,
  type Level,
  type World,
  type ZoneKinds,
} from '@manifold/core';
import {
  FOREST_LIGHT_VERSION,
  FOREST_TERRAINS,
  FOREST_VERSION,
  FOREST_ZONES,
  makeFairy,
  makeNest,
  plantTrees,
  ROT,
  stings,
  SWARM_SYSTEM,
  type Rot,
} from '@manifold/forest';
import { followPlayers, notice, SHELL_VERSION } from '@manifold/shell/run';

/** The zones a level of the fairy understands: the well she starts at, the lanterns to light; the forest's water. */
export const FAIRY_ZONES: ZoneKinds = { well: {}, lantern: {}, ...FOREST_ZONES };

/** What a level's thing that is a nest of the Rot affords (its moths hunt light). */
export const NEST_WORD = 'fairy.nest';

/**
 * THE FAIRY'S NUMBERS (her design, decision 0037): a lantern's light (how far it reaches, how bright), what a moth's
 * sting takes of her light, and how long she may stand on the ground with no light before she is back at her last
 * lantern (s).
 */
export const LANTERN = { radius: 9, intensity: 1.3, height: 0.7 } as const;
export const STING = 0.08;
export const STRANDED = 2;

/** How the fairy is doing: where she started and comes back to, when she started and finished, the lanterns she lit, her times put back. */
export type Flight = {
  spawn: Vec3;
  checkpoint: Vec3;
  start: number;
  finish: number;
  lit: number;
  lost: number;
  /** Steps she has stood on the ground with no light. */
  dark: number;
};
const FLIGHT = 'fairy.flight';
export const flight = (e: Entity) => component<Flight>(e, FLIGHT);

function makeOne(world: World, player: number, at: Vec3, facing: Vec3) {
  const e = makeFairy(world, player, at, facing, player === 1 ? 'fairy' : `fairy_${player}`);
  setComponent(e, FLIGHT, {
    spawn: [...at],
    checkpoint: [...at],
    start: world.tick,
    finish: -1,
    lit: 0,
    lost: 0,
    dark: 0,
  } satisfies Flight);
}

/** The lanterns of the world (their lamps, by the zone each stands in), and those still out. */
export const lanternsOf = (world: World) => [...world.with('lamp')].filter((l) => l.name?.startsWith('lantern_'));
export const lanternsLeft = (world: World) => lanternsOf(world).filter((l) => l.lamp.out === true).length;

/** Back at her last lantern, her light full, counted. */
function back(world: World, e: Entity, say: string) {
  const run = flight(e);
  if (!run) return;
  run.lost++;
  run.dark = 0;
  world.place(e, run.checkpoint);
  e.character!.fuel = e.character!.movement.fly?.most ?? FLY.most;
  notice(world, e.character!.player, say);
}

/**
 * THE VERSION OF ITS RULES (decision 0033's parts): it goes up when they change what a replay gives.
 *
 *   1  the forest's F9: the lanterns, the stings, put back with no light
 */
export const FAIRY_VERSION = 1;

/** The breeze from the east over the valley (m/s): the game's, as the canopy's is, so the same in its three levels. */
export const BREEZE: [number, number, number] = [-2.5, 0, 0];

/**
 * THE FAIRY'S RULES (the forest's F9, decisions 0032 and 0037): a level of the valley from its file, its trees, the
 * Rot's swarms where it has nests; the fairy at its start (each player who joins, beside the first), flying on her
 * light (the engine's `fly`), in the breeze from the east.
 *
 * A lantern is a lamp put out until she reaches it: lit, it fills her light and is where she comes back to. Standing on
 * the ground with no light for `STRANDED` seconds, or in the water, she is back at her last lantern. A moth's sting
 * takes some of her light. The level is done when every lantern is lit.
 */
export function createFairy(levels: Readonly<Record<string, Level>>): Cartridge {
  const names = Object.keys(levels);
  return {
    id: 'fairy',
    title: 'The fairy',
    versions: { fairy: FAIRY_VERSION, ...SHELL_VERSION, ...FOREST_VERSION, ...FOREST_LIGHT_VERSION },
    zones: FAIRY_ZONES,
    terrains: FOREST_TERRAINS,
    wind: BREEZE,
    systems: [SWARM_SYSTEM],
    onDeclare(registry) {
      registry.declareVariable({
        name: 'fairy.level',
        description: 'Which level of the fairy is built: one of `games/fairy/levels/`.',
        scope: 'startup',
        type: { kind: 'option', options: names },
        default: names.includes('lanterns') ? 'lanterns' : names[0]!,
      });
    },
    onStart(world, registry) {
      const level = levels[String(registry.value('fairy.level'))]!;
      buildLevel(world, level);
      plantTrees(world);
      for (const e of [...world.entities.values()])
        if (e.affords?.includes(NEST_WORD)) {
          setComponent(e, ROT, { amount: 3, purified: false, told: false } satisfies Rot);
          makeNest(e, 80, 5);
        }
      // Each lantern zone, a lamp put out over it.
      for (const zone of [...world.with('sensor')]) {
        if (zone.sensor.kind !== 'lantern' || !zone.transform || !zone.name) continue;
        const name = zone.name;
        world.rename(zone, `${name}_zone`);
        const lamp = world.createEntity({
          name,
          transform: { position: vec3.add(zone.transform.position, [0, LANTERN.height, 0]), rotation: quat.identity() },
          lamp: { radius: LANTERN.radius, intensity: LANTERN.intensity, signal: null },
          appearance: { shape: 'sphere', size: [0.25, 0.25, 0.25], color: 0x4a5560 },
        });
        // Put out until she reaches it (a lamp a hand put out gives no light: stage 5e).
        lamp.lamp!.out = true;
      }
      makeOne(world, 1, level.spawn, level.facing);
    },
    onStep(world, events: readonly Event[]) {
      followPlayers(world, {
        ours: (e) => !e.brain && !e.mount,
        spawn: (first) => (first && flight(first)?.spawn) ?? [0, 1, 0],
        make: (p, at, first) => makeOne(world, p, at, first?.character?.facing ?? [0, 0, -1]),
      });
      for (const { knight: k } of stings(world)) {
        const c = k.character!;
        if (c.fuel === undefined) continue;
        c.fuel = Math.max(0, c.fuel - STING);
        notice(world, c.player, 'fairy.stung');
      }
      for (const e of world.with('character')) {
        const run = flight(e);
        if (!run) continue;
        // On the ground with no light to fly on: a while, and she is back at her last lantern.
        run.dark =
          e.character.grounded && (e.character.fuel ?? 1) < (e.character.movement.fly?.beat ?? FLY.beat) ? run.dark + 1 : 0;
        if (run.dark > STRANDED * 60) back(world, e, 'fairy.stranded');
      }
      for (const ev of events) {
        if (ev.type !== 'sensorEntered') continue;
        const zone = world.entities.get(ev.sensor);
        const e = world.entities.get(ev.entity);
        const run = e && flight(e);
        if (!zone?.sensor || !zone.transform || !e || !run) continue;
        if (zone.sensor.kind === 'water') back(world, e, 'fairy.water');
        if (zone.sensor.kind !== 'lantern') continue;
        const lamp = world.named(zone.name!.replace(/_zone$/, ''));
        if (lamp?.lamp?.out) {
          lamp.lamp.out = false;
          run.lit++;
          notice(world, e.character!.player, 'fairy.lit', [lanternsLeft(world)]);
        }
        run.checkpoint = [...zone.transform.position];
      }
      if (lanternsLeft(world) === 0)
        for (const e of world.with('character')) {
          const run = flight(e);
          if (run && run.finish < 0) run.finish = world.tick;
        }
    },
  };
}
