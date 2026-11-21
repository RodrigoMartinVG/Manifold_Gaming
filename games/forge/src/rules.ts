import { ARCHITECT_VERSION, buildMovers } from '@manifold/architect';
import { ARMS_VERSION, firearms, firearmsInputs, giveFirearm, LOADOUT, loadout, loadoutOf } from '@manifold/arms';
import { characterParts, CHARACTER_VERSION, GROUNDED } from '@manifold/character';
import { quat, vec3, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  component,
  type Cartridge,
  type Damage,
  type Entity,
  type Event,
  type Level,
  type World,
  type ZoneKinds,
} from '@manifold/core';
import { notice, STEPS_PER_SECOND, SHELL_VERSION } from '@manifold/shell/run';
import { AMMO_GIVEN, AMMO_KINDS, AMMO_MOST, FORGE_ARMORY } from './armory';

/**
 * The zones a level of the forge understands (the forge's S3, decision 0038): where the delver comes back to, where one
 * falls, its way out (`goal`); a weapon on its rack (`kind`, the armory's order: 1 the hammer, 2 the riveter, 3 the
 * scattergun), a key (`color`: 1 red, 2 blue, 3 yellow: it turns on the level's signal `key_red`… its doors read),
 * health and armor (`amount`), ammunition (`kind`: 1 rivets, 2 shells, 3 rockets, 4 cells; `amount`), a secret (counted,
 * for the tally); a target (`dummy`: a figure of the range that stands up again); a place the level's signals read.
 */
export const FORGE_ZONES: ZoneKinds = {
  checkpoint: {},
  fall: {},
  goal: {},
  weapon: { kind: 1 },
  key: { color: 1 },
  health: { amount: 1 },
  armor: { amount: 1 },
  ammo: { kind: 1, amount: 1 },
  secret: {},
  dummy: {},
  area: {},
};

/** The keys' colors, by a key zone's `color`: the signal each turns on is `key_<color>`. */
export const KEY_COLORS = ['red', 'blue', 'yellow'] as const;

/**
 * How the delver is doing on a level: which level it is, where it comes back to, when it started and got out (−1: not
 * yet), how many times it went down, its armor (0 to 100: a hit takes a third from it while it lasts), its keys (a bit
 * each), and for the tally: secrets found of how many, foes brought down of how many, targets struck.
 */
export type Delve = {
  place: number;
  spawn: Vec3;
  checkpoint: Vec3;
  start: number;
  finish: number;
  downs: number;
  armor: number;
  keys: number;
  secrets: number;
  secretsHere: number;
  felled: number;
  foesHere: number;
  struck: number;
};
const DELVE = 'forge.delve';
export const delveOf = (e: Entity) => component<Delve>(e, DELVE);
/** A target of the range: a figure that takes what it is hit with and stands again. */
const TARGET = 'forge.target';

/**
 * ITS NUMBERS: how long the delver is down before it is back at its checkpoint (s); its health; its armor's most and the
 * share of a hit it takes; how long a target stays down before it stands again (s); what the delver starts each level
 * with (the hammer and the riveter, 36 rivets).
 */
export const FORGE_TUNING = Object.freeze({
  back: 3,
  health: 100,
  armor: { most: 100, takes: 1 / 3 },
  target: { health: 80, back: 1.5 },
  start: { weapons: ['hammer', 'riveter'], ammo: { rivets: 36 } },
});

/**
 * THE VERSION OF ITS RULES: it goes up when they change what a replay gives; its replays are then recorded again.
 *
 *   1  the forge's S3: born
 */
export const FORGE_VERSION = 1;

/** The delver: the games' character, its grounded jump, its health, and its loadout. */
function delver(world: World, at: Vec3, facing: Vec3, place: number, secretsHere: number, foesHere: number) {
  const parts = characterParts({ player: 1, facing, color: 0x93d9c9 });
  return world.createEntity({
    name: 'delver',
    transform: { position: [...at], rotation: quat.identity() },
    body: parts.body,
    character: { ...parts.character, movement: { ...parts.character.movement, arc: { ...GROUNDED.movement.arc } } },
    appearance: parts.appearance,
    health: { most: FORGE_TUNING.health },
    game: {
      [DELVE]: {
        place,
        spawn: [...at],
        checkpoint: [...at],
        start: world.tick,
        finish: -1,
        downs: 0,
        armor: 0,
        keys: 0,
        secrets: 0,
        secretsHere,
        felled: 0,
        foesHere,
        struck: 0,
      } satisfies Delve,
      [LOADOUT]: loadout(FORGE_ARMORY, FORGE_TUNING.start.weapons, { ...FORGE_TUNING.start.ammo }),
    },
  });
}

/** A target of the range, where its zone is, looking where the zone looks. */
function target(world: World, zone: Entity) {
  const facing = quat.rotate(zone.transform!.rotation, [0, 0, -1]);
  const parts = characterParts({ player: 0, facing, color: 0xb0623a });
  world.createEntity({
    transform: { position: [...zone.transform!.position], rotation: zone.transform!.rotation },
    body: parts.body,
    character: parts.character,
    appearance: parts.appearance,
    health: { most: FORGE_TUNING.target.health },
    game: { [TARGET]: { home: [...zone.transform!.position] } },
  });
}

/** The delver of player 1. */
export const delverIn = (world: World) => [...world.with('character')].find((e) => e.character.player === 1 && delveOf(e));

/** THE FORGE'S DAMAGE: the delver's armor takes a third of a hit while it lasts. */
function forgeDamage(world: World, d: Damage): number {
  const target = world.entities.get(d.target);
  const h = target && delveOf(target);
  if (!h || h.armor <= 0 || d.amount <= 0) return d.amount;
  const taken = Math.min(h.armor, Math.round(d.amount * FORGE_TUNING.armor.takes));
  h.armor -= taken;
  return d.amount - taken;
}

/**
 * THE FORGE'S RULES (the forge's S3): a level from its file, its structures' doors and lifts made from their lines; the
 * delver at its start with its loadout; the range's targets. A weapon taken is raised; ammunition, health, armor and keys
 * taken; secrets found and targets struck counted. Down, the delver is back at its checkpoint three seconds later; a
 * target stands again a second and a half after it fell. The way out (`goal`) ends the level. What fires is the arms
 * library's firearms, with the forge's armory.
 */
export function createForge(levels: Readonly<Record<string, Level>>): Cartridge {
  const names = Object.keys(levels);
  return {
    id: 'forge',
    title: 'The forge',
    versions: { forge: FORGE_VERSION, ...SHELL_VERSION, ...ARMS_VERSION, ...CHARACTER_VERSION, ...ARCHITECT_VERSION },
    zones: FORGE_ZONES,
    inputs: firearmsInputs(FORGE_ARMORY),
    filterDamage: forgeDamage,
    onDeclare(registry) {
      registry.declareVariable({
        name: 'forge.level',
        description: 'Which level of the forge is built: one of `games/forge/levels/`.',
        scope: 'startup',
        type: { kind: 'option', options: names },
        default: names[0]!,
      });
    },
    onStart(world, registry) {
      const name = String(registry.value('forge.level'));
      const level = levels[name]!;
      buildLevel(world, level);
      buildMovers(world);
      let secretsHere = 0;
      const weapons = Object.keys(FORGE_ARMORY);
      for (const zone of [...world.with('sensor')]) {
        const kind = zone.sensor.kind;
        if (kind === 'secret') secretsHere++;
        if (kind === 'dummy') target(world, zone);
        if (kind === 'weapon') {
          const weapon = weapons[(zone.sensor.params.kind?.[0] ?? 1) - 1] ?? 'riveter';
          world.give(zone, 'appearance', { shape: 'box', size: [0.3, 0.3, 0.7], color: 0x8a7a5a, model: `forge.${weapon}` });
          world.give(zone, 'spin', { angularVelocity: [0, 1.5, 0] });
        }
        if (kind === 'key') {
          const color = [0xd84a3a, 0x3a7ad8, 0xe0c040][(zone.sensor.params.color?.[0] ?? 1) - 1] ?? 0xd84a3a;
          world.give(zone, 'appearance', { shape: 'box', size: [0.12, 0.3, 0.06], color });
          world.give(zone, 'spin', { angularVelocity: [0, 2, 0] });
        }
        if (kind === 'health') world.give(zone, 'appearance', { shape: 'box', size: [0.3, 0.3, 0.3], color: 0xe8e8e0 });
        if (kind === 'armor') world.give(zone, 'appearance', { shape: 'box', size: [0.4, 0.4, 0.15], color: 0x6aa86a });
        if (kind === 'ammo') world.give(zone, 'appearance', { shape: 'box', size: [0.3, 0.2, 0.25], color: 0xb08a4a });
      }
      delver(world, level.spawn, level.facing, Math.max(0, names.indexOf(name)), secretsHere, 0);
    },
    onStep(world, events: readonly Event[]) {
      firearms(world, events, FORGE_ARMORY);
      const me = delverIn(world);
      const h = me && delveOf(me);
      if (!me || !h) return;
      const l = loadoutOf(me)!;
      // Down: three seconds, then back at its checkpoint, on its feet.
      if (me.health && me.health.down >= 0 && world.tick - me.health.down >= Math.round(FORGE_TUNING.back * STEPS_PER_SECOND)) {
        world.revive(me.id, h.checkpoint);
        h.downs++;
      }
      for (const ev of events) {
        if (ev.type === 'down' && ev.target === me.id) notice(world, 1, 'forge.down');
        else if (ev.type === 'hurt' && ev.from === me.id && world.entities.get(ev.target)?.game?.[TARGET]) h.struck++;
        else if (ev.type === 'sensorEntered' && ev.entity === me.id) {
          const zone = world.entities.get(ev.sensor);
          const kind = zone?.sensor?.kind;
          if (!zone || !kind || !zone.transform) continue;
          const take = (say: string, values?: readonly number[]) => {
            world.removeEntity(zone.id);
            notice(world, 1, say, values);
          };
          if (kind === 'fall') world.place(me, h.checkpoint);
          else if (kind === 'checkpoint' && !vec3.equals(h.checkpoint, zone.transform.position))
            h.checkpoint = [...zone.transform.position];
          else if (kind === 'weapon') {
            const name = Object.keys(FORGE_ARMORY)[(zone.sensor!.params.kind?.[0] ?? 1) - 1] ?? 'riveter';
            giveFirearm(l, FORGE_ARMORY, name, AMMO_GIVEN[name] ?? 0, world.tick);
            const ammo = FORGE_ARMORY[name]!.ammo;
            if (ammo) l.ammo[ammo] = Math.min(AMMO_MOST[ammo] ?? Infinity, l.ammo[ammo] ?? 0);
            take(`forge.weapon.${name}`);
          } else if (kind === 'key') {
            const color = (zone.sensor!.params.color?.[0] ?? 1) - 1;
            h.keys |= 1 << color;
            world.setSignal(`key_${KEY_COLORS[color] ?? 'red'}`, 1);
            take('forge.key', [color]);
          } else if (kind === 'health' && me.health && me.health.points < me.health.most) {
            me.health.points = Math.min(me.health.most, me.health.points + (zone.sensor!.params.amount?.[0] ?? 25));
            take('forge.health');
          } else if (kind === 'armor' && h.armor < FORGE_TUNING.armor.most) {
            h.armor = Math.min(FORGE_TUNING.armor.most, h.armor + (zone.sensor!.params.amount?.[0] ?? 50));
            take('forge.armor');
          } else if (kind === 'ammo') {
            const ammo = AMMO_KINDS[(zone.sensor!.params.kind?.[0] ?? 1) - 1] ?? 'rivets';
            const most = AMMO_MOST[ammo] ?? Infinity;
            if ((l.ammo[ammo] ?? 0) < most) {
              l.ammo[ammo] = Math.min(most, (l.ammo[ammo] ?? 0) + (zone.sensor!.params.amount?.[0] ?? 10));
              take('forge.ammo');
            }
          } else if (kind === 'secret') {
            h.secrets++;
            take('forge.secret');
          } else if (kind === 'goal' && h.finish < 0) {
            h.finish = world.tick;
            notice(world, 1, 'forge.out');
          }
        }
      }
      // The range's targets: down, they stand again where they were, whole.
      for (const e of world.with('health')) {
        const t = e.game?.[TARGET] as { home: Vec3 } | undefined;
        if (!t || e.health.down < 0 || world.tick - e.health.down < Math.round(FORGE_TUNING.target.back * STEPS_PER_SECOND))
          continue;
        world.revive(e.id, t.home);
      }
    },
  };
}
