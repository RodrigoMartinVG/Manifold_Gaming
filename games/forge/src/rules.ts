import { ARCHITECT_VERSION, buildMovers } from '@manifold/architect';
import { ARMS_VERSION, firearms, firearmsInputs, giveFirearm, LOADOUT, loadout, loadoutOf } from '@manifold/arms';
import { characterParts, CHARACTER_VERSION, GROUNDED } from '@manifold/character';
import { quat, vec3, type Vec3 } from '@manifold/common';
import {
  buildLevel,
  component,
  isDown,
  NO_INPUT,
  setComponent,
  type Cartridge,
  type Damage,
  type Entity,
  type Event,
  type Level,
  type World,
  type ZoneKinds,
  WATER_SYSTEM,
} from '@manifold/core';
import { notice, STEPS_PER_SECOND, SHELL_VERSION } from '@manifold/shell/run';
import { AMMO_GIVEN, AMMO_KINDS, FORGE_ARMORY } from './armory';
import {
  AIM,
  BESTIARY_ARMORY,
  foeOf,
  foesIn,
  HURT_BY_SKILL,
  makeCrawler,
  makeDrone,
  makeNest,
  makeSentry,
  makeSpitter,
  makeTurret,
  makeWalker,
} from './bestiary';
import { FORGE_BRAINS } from './brains';
import { breakables, crack, isCracked, makeBarrel, makeCracked, makeCrate, rememberBreakers } from './breakables';
import { buildMachinery, machinery, MACHINERY_ZONES } from './machinery';
import { drain, mostOf, POWER_KINDS, poweredDamage, takePower } from './powers';
import { melted, rememberBlow, slag } from './slag';
import { buildWater, drown, hasWater, WATER_ZONE } from './water';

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
  // (The forge's S4) Its monsters, where they stand, looking where the zone looks: a sentry, a crawler (a pack: `count`
  // abreast), each deaf if `deaf` is 1 (it wakes only on seeing), and only on a skill of at least `skill`.
  sentry: { deaf: 1, skill: 1 },
  crawler: { count: 1, deaf: 1, skill: 1 },
  // (The forge's S4b) What breaks: a barrel that blows, a crate with what it holds (`loot`: 0 nothing, 1 rivets, 2 shells,
  // 3 health, 4 armor; `amount`).
  barrel: {},
  crate: { loot: 1, amount: 1 },
  // (The forge's S5) Its machines: a turret (on a wall or a ceiling, where its zone is), drones (`count` abreast).
  turret: { deaf: 1, skill: 1 },
  drone: { count: 1, deaf: 1, skill: 1 },
  // (The forge's S5b) Its machinery: presses, steam, belts, glass, molten metal (`machinery.ts`).
  ...MACHINERY_ZONES,
  // (The forge's S6) The slag's: spitters, slag walkers (`count` abreast), nests (on a wall, looking out from it).
  spitter: { deaf: 1, skill: 1 },
  walker: { count: 1, deaf: 1, skill: 1 },
  nest: { deaf: 1, skill: 1 },
  // (The forge's S6) A relic of power (`kind`: 1 ardor, 2 aegis, 3 fist, 4 veil, 5 suit, 6 soul, 7 pack: `powers.ts`); a
  // cracked wall (its zone the piece of wall a blast opens); water, falling as the signal of its name says (`water.ts`).
  power: { kind: 1 },
  cracked: {},
  water: WATER_ZONE,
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
  /** (The forge's S4) The skill the level is played on: 1 apprentice, 2 journeyman, 3 master. */
  skill: number;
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
 *   2  the forge's S4: its monsters (the sentry, the crawler, their aim), the skill it is played on
 *   3  the forge's S5: its machines (the turret, shut but when it fires; the drone, falling burning), the double and the
 *      rotary. What was before plays as in 2: the range's and La boca's replays changed only their versions' line
 *   4  the forge's S6: the slag's spitters, walkers and nests, the launcher, water that falls and swimming in it,
 *      drowning, cracked walls, the powers and health over 100. What was before plays as in 3: the earlier levels'
 *      replays changed only their versions' line
 */
export const FORGE_VERSION = 4;

/** The delver: the games' character, its grounded jump, its health, and its loadout; (S6) swimming, where there is water. */
function delver(
  world: World,
  at: Vec3,
  facing: Vec3,
  place: number,
  secretsHere: number,
  foesHere: number,
  skill: number,
  swim: boolean,
) {
  const parts = characterParts({ player: 1, facing, color: 0x93d9c9 });
  return world.createEntity({
    name: 'delver',
    transform: { position: [...at], rotation: quat.identity() },
    body: parts.body,
    character: {
      ...parts.character,
      movement: { ...parts.character.movement, arc: { ...GROUNDED.movement.arc } },
      ...(swim ? { can: { ...parts.character.can, swim: true } } : {}),
    },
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
        skill,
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

/**
 * THE FORGE'S DAMAGE: a hit on the delver is as hard as its skill says (`HURT_BY_SKILL`), and its armor takes a third of
 * it while it lasts.
 */
function forgeDamage(world: World, d: Damage): number {
  const target = world.entities.get(d.target);
  // (S6) A cracked wall takes only a blast (`crack`): a shot or a blow, nothing. A walker remembers how it was struck.
  if (target && isCracked(target)) return d.kind === 'blast' ? d.amount : 0;
  rememberBlow(target, d.kind, d.from);
  // (S6) The powers first (the aegis, the suit; ardor, the fist), then the rest on what is left.
  const me = delverIn(world);
  d = { ...d, amount: poweredDamage(world, d, me) };
  // (S6) One's own rocket: half its share (a rocket's jump costs, a little).
  if (d.from === d.target && d.kind.startsWith('launcher')) d.amount = Math.round(d.amount / 2);
  // (S5) A turret shut: its armour takes it all (heard: a clank where it was struck, once a step).
  if (target && foeOf(target)?.kind === 'turret' && !target.game?.[AIMING]) {
    if (world.stepEvents.every((ev) => ev.type !== 'sound' || ev.source !== target.id || ev.sound !== 'forge.clank'))
      world.emit({
        type: 'sound',
        sound: 'forge.clank',
        source: target.id,
        at: [...target.transform!.position],
        surface: 'metal',
        speed: 0,
        energy: 1,
        radius: 20,
      });
    return 0;
  }
  const h = target && delveOf(target);
  if (!h || d.amount <= 0) return d.amount;
  const amount = Math.round(d.amount * (HURT_BY_SKILL[h.skill] ?? 1));
  if (h.armor <= 0) return amount;
  const taken = Math.min(h.armor, Math.round(amount * FORGE_TUNING.armor.takes));
  h.armor -= taken;
  return amount - taken;
}

/** (S5) A drone's burst where it lands: how far, how hard it throws, how much at its middle. */
export const MACHINE_BLAST = { radius: 2.5, strength: 300, damage: 20 } as const;

/** The forge's weapons and its bestiary's, for the firearms' step. */
const ALL_ARMS = { ...FORGE_ARMORY, ...BESTIARY_ARMORY };
/** A monster aiming (its wind-up under way, `forge.aim` held): seen (its eye lit) and heard. */
export const AIMING = 'forge.aiming';

/**
 * THE FORGE'S RULES (the forge's S3): a level from its file, its structures' doors and lifts made from their lines; the
 * delver at its start with its loadout; the range's targets. A weapon taken is raised; ammunition, health, armor and keys
 * taken; secrets found and targets struck counted. Down, the delver is back at its checkpoint three seconds later; a
 * target stands again a second and a half after it fell. The way out (`goal`) ends the level. What fires is the arms
 * library's firearms, with the forge's armory.
 */
export function createForge(levels: Readonly<Record<string, Level>>, order: readonly string[] = []): Cartridge {
  // Its levels in the order they are played (`order`), then any other (a test's arena) by name: the first is the one built
  // when none is asked for, and a delve's `place` is its level's in that order (by name, the range lost both once La boca
  // came before it in the alphabet).
  const names = [...order.filter((n) => n in levels), ...Object.keys(levels).filter((n) => !order.includes(n))];
  return {
    id: 'forge',
    title: 'The forge',
    versions: { forge: FORGE_VERSION, ...SHELL_VERSION, ...ARMS_VERSION, ...CHARACTER_VERSION, ...ARCHITECT_VERSION },
    zones: FORGE_ZONES,
    // (S6) Water that holds up what floats (the engine's module): nothing in a level without water, so no earlier hash
    // changed.
    systems: [WATER_SYSTEM],
    brains: FORGE_BRAINS,
    inputs: [
      ...firearmsInputs(FORGE_ARMORY),
      { name: AIM, kind: 'button', description: 'a monster aims, its wind-up before it fires: seen and heard (the forge’s S4)' },
    ],
    filterDamage: forgeDamage,
    onDeclare(registry) {
      registry.declareVariable({
        name: 'forge.skill',
        description:
          'The skill the forge is played on (the forge’s S4): 1 apprentice, 2 journeyman, 3 master. Which monsters stand, and how hard their hits are.',
        scope: 'startup',
        type: { kind: 'option', options: ['1', '2', '3'] },
        default: '2',
      });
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
      buildMachinery(world);
      buildWater(world);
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
        // (S6) A relic of power, turning in the air: its model by its kind (`art/relics.py`).
        if (kind === 'power') {
          const power = POWER_KINDS[(zone.sensor.params.kind?.[0] ?? 1) - 1] ?? 'ardor';
          world.give(zone, 'appearance', { shape: 'box', size: [0.35, 0.35, 0.35], color: 0xffd27a, model: `forge.${power}` });
          world.give(zone, 'spin', { angularVelocity: [0, 1.2, 0] });
        }
        if (kind === 'cracked') makeCracked(world, zone);
      }
      // (The forge's S4b) Its barrels and crates, where their zones are.
      for (const zone of [...world.with('sensor')]) {
        if (zone.sensor.kind === 'barrel') makeBarrel(world, zone.transform!.position);
        if (zone.sensor.kind === 'crate')
          makeCrate(world, zone.transform!.position, zone.sensor.params.loot?.[0] ?? 0, zone.sensor.params.amount?.[0] ?? 10);
      }
      // (The forge's S4) Its monsters, each where its zone is, on the skill they ask for at least.
      const skill = Number(registry.value('forge.skill'));
      let player = 100;
      let foes = 0;
      for (const zone of [...world.with('sensor')]) {
        const kind = zone.sensor.kind;
        const make = {
          sentry: makeSentry,
          crawler: makeCrawler,
          turret: makeTurret,
          drone: makeDrone,
          spitter: makeSpitter,
          walker: makeWalker,
          nest: makeNest,
        }[kind as string];
        if (!make) continue;
        if ((zone.sensor.params.skill?.[0] ?? 1) > skill) continue;
        const facing = quat.rotate(zone.transform!.rotation, [0, 0, -1]);
        const deaf = (zone.sensor.params.deaf?.[0] ?? 0) === 1;
        const count = kind === 'crawler' || kind === 'drone' || kind === 'walker' ? (zone.sensor.params.count?.[0] ?? 1) : 1;
        const across: Vec3 = [-facing[2], 0, facing[0]];
        for (let k = 0; k < count; k++) {
          const at = vec3.add(zone.transform!.position, vec3.scale(across, (k - (count - 1) / 2) * 1.2));
          make(world, player++, at, facing, deaf);
          foes++;
        }
      }
      delver(world, level.spawn, level.facing, Math.max(0, names.indexOf(name)), secretsHere, foes, skill, hasWater(world));
    },
    onStep(world, events: readonly Event[]) {
      firearms(world, events, ALL_ARMS);
      rememberBreakers(world, events);
      breakables(world);
      machinery(world);
      // (The forge's S4) A monster aiming: its wind-up, kept while it holds `forge.aim`, heard as it begins; at most two at
      // once (the research's attack tokens: those already aiming first, then by who asked first, by id), the world's word
      // on it, so that two brains thinking at the same step cannot both take the last one.
      const foes = foesIn(world);
      const holding = (e: Entity) => isDown(world.inputs.get(e.character!.player) ?? NO_INPUT, AIM);
      for (const e of foes) if (!holding(e) && e.game?.[AIMING]) delete e.game[AIMING];
      let tokens = 2 - foes.filter((e) => e.game?.[AIMING]).length;
      for (const e of foes) {
        if (!holding(e) || e.game?.[AIMING] || tokens <= 0) continue;
        tokens--;
        setComponent(e, AIMING, { since: world.tick });
        world.emit({
          type: 'sound',
          sound: 'forge.aim',
          source: e.id,
          at: [...e.transform!.position],
          surface: null,
          speed: 0,
          energy: 0,
          radius: 18,
        });
      }
      // (S5) The machines broken: a turret bursts in pieces the step after it fell (that step, it is still there to be
      // counted felled: bursting at once, it was gone before the tally read its fall); a drone falls burning (it hovers no
      // more) and bursts where it lands, or a second and a half on, hurting round it a little.
      for (const e of [...world.with('character')]) {
        const kind = foeOf(e)?.kind;
        if ((kind !== 'turret' && kind !== 'drone') || !e.health || e.health.down < 0 || e.health.down === world.tick) continue;
        if (kind === 'drone' && e.character.can.hover) {
          e.character.can.hover = false;
          continue;
        }
        if (kind === 'drone' && !e.character.grounded && world.tick - e.health.down < 90) continue;
        const at: Vec3 = [...e.transform!.position];
        world.emit({
          type: 'broke',
          entity: e.id,
          at,
          by: e.id,
          energy: kind === 'drone' ? 40 : 60,
          seed: world.tick * 13 + e.id,
        });
        world.removeEntity(e.id);
        if (kind === 'drone')
          for (const { entity, share } of world.explode(at, MACHINE_BLAST.radius, MACHINE_BLAST.strength, null))
            if (world.entities.get(entity)?.health)
              world.hurt(entity, Math.round(MACHINE_BLAST.damage * share), { from: null, kind: 'drone' });
      }
      // (S6) The cracked walls the blasts reached; the slag's own (its walkers melting, rising, finished; its nests'
      // broods; its puddles), after every hurt of the step.
      crack(world, events);
      const me = delverIn(world);
      const h = me && delveOf(me);
      const { felled, sent } = slag(world, events, me);
      if (h && h.finish < 0) h.felled += felled;
      if (h) h.foesHere += sent;
      // The fallen carried off three seconds after they fell (not a walker lying melted: it may rise).
      for (const e of [...world.with('character')])
        if (foeOf(e) && !melted(e) && e.health && e.health.down >= 0 && world.tick - e.health.down >= 3 * STEPS_PER_SECOND)
          world.removeEntity(e.id);
      if (!me || !h) return;
      const l = loadoutOf(me)!;
      // (S6) Its health over 100 drains back; out of breath under water, it drowns.
      drain(world, me);
      drown(world, me);
      // Down: three seconds, then back at its checkpoint, on its feet.
      if (me.health && me.health.down >= 0 && world.tick - me.health.down >= Math.round(FORGE_TUNING.back * STEPS_PER_SECOND)) {
        world.revive(me.id, h.checkpoint);
        h.downs++;
      }
      for (const ev of events) {
        if (ev.type === 'down' && ev.target === me.id) notice(world, 1, 'forge.down');
        else if (
          ev.type === 'down' &&
          ev.from === me.id &&
          foeOf(world.entities.get(ev.target) ?? ({} as Entity)) &&
          // (S6) A walker is felled when it is finished, not when it melts (`slag`).
          foeOf(world.entities.get(ev.target)!)!.kind !== 'walker' &&
          h.finish < 0
        )
          h.felled++;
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
            if (ammo) l.ammo[ammo] = Math.min(mostOf(me, ammo), l.ammo[ammo] ?? 0);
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
            const most = mostOf(me, ammo);
            if ((l.ammo[ammo] ?? 0) < most) {
              l.ammo[ammo] = Math.min(most, (l.ammo[ammo] ?? 0) + (zone.sensor!.params.amount?.[0] ?? 10));
              take('forge.ammo');
            }
          } else if (kind === 'power') {
            // (S6) A relic of power.
            const power = POWER_KINDS[(zone.sensor!.params.kind?.[0] ?? 1) - 1] ?? 'ardor';
            takePower(world, me, power, l.ammo);
            take(`forge.power.${power}`);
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
