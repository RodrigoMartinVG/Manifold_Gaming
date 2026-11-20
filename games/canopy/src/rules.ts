import { characterParts, CHARACTER_VERSION, PLATFORMER } from '@manifold/character';
import { quat, vec3, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  component,
  heightAt,
  type Cartridge,
  type Entity,
  type Event,
  type Level,
  type World,
  type ZoneKinds,
} from '@manifold/core';
import { BARK, CANOPY_KIT, FOREST_TERRAINS, FOREST_VERSION, FOREST_ZONES, plantTrees, VALLEY } from '@manifold/forest';
import { followPlayers, notice, SHELL_VERSION } from '@manifold/shell/run';

/** The zones a level of the canopy understands: the crowns it comes back to, the lianas (a zone at each anchor, its line's `length`), the goal. */
export const CANOPY_ZONES: ZoneKinds = { checkpoint: {}, goal: {}, liana: { length: 1 }, ...FOREST_ZONES };

/** How a climber is doing: where it started, the crown it comes back to (`crowned`: it reached one), when it started and finished, its falls. */
export type Climber = { spawn: Vec3; checkpoint: Vec3; crowned: boolean; start: number; finish: number; falls: number };
const CLIMBER = 'canopy.climber';
export const climber = (e: Entity) => component<Climber>(e, CLIMBER);

/**
 * The climber: the games' character as the platformer's (its arc, walls and ledges, 5c), and the canopy's verbs: it
 * swings from lianas, it climbs only bark (decision 0032: climbing by material), it glides.
 */
function makeClimber(world: World, player: number, at: Vec3, facing: Vec3) {
  const parts = characterParts({ player, facing, color: [0x6f8f4e, 0x4a9fd8, 0xd86a4a][(player - 1) % 3]! });
  world.createEntity({
    name: player === 1 ? 'climber' : `climber_${player}`,
    transform: { position: [...at], rotation: quat.identity() },
    body: parts.body,
    character: {
      ...parts.character,
      movement: { ...parts.character.movement, arc: { ...PLATFORMER.movement.arc }, wall: { ...PLATFORMER.movement.wall } },
      can: { ...parts.character.can, ...PLATFORMER.can, swing: true, climb: true, climbable: true, glide: true },
    },
    appearance: { ...parts.appearance, model: 'forest.knight' },
    game: {
      [CLIMBER]: {
        spawn: [...at],
        checkpoint: [...at],
        crowned: false,
        start: world.tick,
        finish: -1,
        falls: 0,
      } satisfies Climber,
    },
  });
}

/**
 * THE VERSION OF ITS RULES (decision 0033's parts): it goes up when they change what a replay gives.
 *
 *   1  the forest's F4d: the crowns, the lianas, the falls
 */
export const CANOPY_VERSION = 1;

/** The prevailing wind over the valley, from the east (m/s): it climbs the west slope, the old forest's, and lifts a glider there. */
export const WIND: [number, number, number] = [-5, 0, 0];

/**
 * THE CANOPY'S RULES (the forest's F4d, decision 0032): a level of crowns over the old forest, from its file, with the
 * canopy's kit and the valley's trees; a liana at each `liana` zone (an anchor, its line as long as the zone says);
 * the climber at its start (each player who joins, beside the first). A fall lands on the real ground 20 m below, and
 * puts it back on its last crown at once (0032: a fall is never a long climb back); before any crown, the ground is
 * where it starts. Headless: what it keeps is the world's.
 */
export function createCanopy(levels: Readonly<Record<string, Level>>): Cartridge {
  const names = Object.keys(levels);
  return {
    id: 'canopy',
    title: 'The canopy',
    versions: { canopy: CANOPY_VERSION, ...SHELL_VERSION, ...CHARACTER_VERSION, ...FOREST_VERSION },
    zones: CANOPY_ZONES,
    kit: CANOPY_KIT,
    terrains: FOREST_TERRAINS,
    wind: WIND,
    onDeclare(registry) {
      registry.declareVariable({
        name: 'canopy.level',
        description: 'Which level of the canopy is built: one of `games/canopy/levels/`.',
        scope: 'startup',
        type: { kind: 'option', options: names },
        default: names.includes('first') ? 'first' : names[0]!,
      });
    },
    onStart(world, registry) {
      world.addMaterial('bark', BARK);
      const level = levels[String(registry.value('canopy.level'))]!;
      // The crowns are bark (the kit's pieces take the level's material: the canopy gives its own to all of them).
      buildLevel(world, { ...level, kits: level.kits.map((k) => ({ ...k, material: 'bark' })) });
      plantTrees(world);
      for (const zone of [...world.with('sensor')])
        if (zone.sensor.kind === 'liana') world.give(zone, 'anchor', { length: zone.sensor.params.length?.[0] ?? 10 });
      makeClimber(world, 1, level.spawn, level.facing);
    },
    onStep(world, events: readonly Event[]) {
      followPlayers(world, {
        spawn: (first) => (first && climber(first)?.spawn) ?? [0, 1, 0],
        make: (p, at, first) => makeClimber(world, p, at, first?.character?.facing ?? [0, 0, -1]),
      });
      for (const e of world.with('character')) {
        const run = climber(e);
        if (!run?.crowned || !e.transform) continue;
        const [x, y, z] = e.transform.position;
        // On the real ground, after a crown: back to it.
        if (y < heightAt(VALLEY, x, z) + 1.5) {
          world.place(e, run.checkpoint);
          run.falls++;
          notice(world, e.character.player, 'canopy.fell');
        }
      }
      for (const ev of events) {
        if (ev.type !== 'sensorEntered') continue;
        const zone = world.entities.get(ev.sensor);
        const e = world.entities.get(ev.entity);
        const run = e && climber(e);
        const player = e?.character?.player;
        if (!zone?.sensor || !zone.transform || !e || !run || player === undefined) continue;
        if (zone.sensor.kind === 'checkpoint' && !(run.crowned && vec3.equals(run.checkpoint, zone.transform.position))) {
          run.checkpoint = [...zone.transform.position];
          run.crowned = true;
          notice(world, player, 'canopy.crown');
        }
        if (zone.sensor.kind === 'goal' && run.finish < 0) run.finish = world.tick;
      }
    },
  };
}
