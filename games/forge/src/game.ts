import { mountMarks, mountStructures } from '@manifold/architect/view';
import surfaces from '@manifold/architect/assets';
import characters from '@manifold/character/assets';
import firearmsList from '../assets/assets.json' with { type: 'json' };
import { ALT, FIREARMS_ATTACK, FIREARMS_RELOAD, LAST, loadoutOf } from '@manifold/arms';
import { STEP, type Entity, type World } from '@manifold/core';
import { timeIn, type Feel, type Hud, type Theme, type Tool, type ToolPart, type Words } from '@manifold/presentation';
import type { Game } from '@manifold/shell';
import { FORGE_ARMORY } from './armory';
import { FORGE_CARTRIDGE, FORGE_LEVEL_LIST, forgeDone } from './cartridge';
import { mountBestiary } from './bestiary-view';
import { mountForgeFeel } from './feel';
import { delveOf } from './rules';

/**
 * ITS WORDS (decision 0019). The forge-city of a guild that is gone, under a mountain; its machines still keep it, and
 * living slag climbs out of its first furnace. The delver goes down into it, level by level, to put out the Heart. The
 * range first: where its arms are learnt.
 */
export const FORGE_WORDS = {
  es: {
    'forge.title': 'La forja',
    'forge.tagline': 'Bajá por la ciudad-fragua bajo la montaña y apagá el Corazón.',
    'forge.level.range': 'El polígono',
    'forge.level.pithead': 'La boca',
    'forge.who.foreman': 'La capataz',
    'forge.open.1':
      'Los Fundidores se fueron hace mucho. Sus máquinas siguen cuidando la forja, y algo despertó en su primer horno.',
    'forge.open.2': 'Antes de bajar, el polígono: probá el martillo, la remachadora, y la escopeta de la armería.',
    'forge.end.1': 'Sabés usar tus armas. Abajo te espera la boca de la mina.',
    'forge.end.2': 'Lo demás todavía se está forjando.',
    'forge.hud.time': 'Tiempo',
    'forge.hud.health': 'Salud',
    'forge.hud.armor': 'Armadura',
    'forge.hud.weapon': 'Arma',
    'forge.hud.keys': 'Llaves',
    'forge.hud.struck': 'Blancos',
    'forge.weapon.hammer': 'martillo',
    'forge.weapon.riveter': 'remachadora',
    'forge.weapon.scattergun': 'escopeta',
    'forge.reloading': 'recargando…',
    'forge.down': 'Caíste: de vuelta en tres segundos',
    'forge.out': '¡Salida!',
    'forge.key': { by: 0, '=0': 'La llave roja', '=1': 'La llave azul', other: 'La llave amarilla' },
    'forge.health': 'Salud',
    'forge.armor': 'Armadura',
    'forge.ammo': 'Munición',
    'forge.secret': '¡Un secreto!',
    'forge.tally.secrets': { by: 0, '=0': 'Secretos: ninguno de {1}', other: 'Secretos: {0} de {1}' },
    'forge.tally.struck': { by: 0, other: 'Blancos acertados: {0}' },
    'forge.tally.felled': { by: 0, other: 'Enemigos: {0} de {1}' },
    'shell.stars': { by: 0, '=0': 'Caíste alguna vez', other: 'Sin caer' },
    'shell.falls': { by: 0, '=0': 'Nunca caíste', one: 'Caíste una vez', other: 'Caíste {0} veces' },
  },
  en: {
    'forge.title': 'The forge',
    'forge.tagline': 'Go down through the forge-city under the mountain and put out the Heart.',
    'forge.level.range': 'The range',
    'forge.level.pithead': 'The pithead',
    'forge.who.foreman': 'The forewoman',
    'forge.open.1': 'The founders left long ago. Their machines still keep the forge, and something woke in its first furnace.',
    'forge.open.2': 'Before going down, the range: try the hammer, the riveter, and the armory’s scattergun.',
    'forge.end.1': 'You know your arms. Below, the mouth of the mine waits.',
    'forge.end.2': 'The rest is still being forged.',
    'forge.hud.time': 'Time',
    'forge.hud.health': 'Health',
    'forge.hud.armor': 'Armor',
    'forge.hud.weapon': 'Weapon',
    'forge.hud.keys': 'Keys',
    'forge.hud.struck': 'Targets',
    'forge.weapon.hammer': 'hammer',
    'forge.weapon.riveter': 'riveter',
    'forge.weapon.scattergun': 'scattergun',
    'forge.reloading': 'reloading…',
    'forge.down': 'down: back in three seconds',
    'forge.out': 'way out!',
    'forge.key': { by: 0, '=0': 'the red key', '=1': 'the blue key', other: 'the yellow key' },
    'forge.health': 'health',
    'forge.armor': 'armor',
    'forge.ammo': 'ammunition',
    'forge.secret': 'a secret!',
    'forge.tally.secrets': { by: 0, '=0': 'Secrets: none of {1}', other: 'Secrets: {0} of {1}' },
    'forge.tally.struck': { by: 0, other: 'Targets struck: {0}' },
    'forge.tally.felled': { by: 0, other: 'Foes: {0} of {1}' },
    'shell.stars': { by: 0, '=0': 'Went down', other: 'Never down' },
    'shell.falls': { by: 0, '=0': 'Never down', one: 'Down once', other: 'Down {0} times' },
  },
} as const satisfies Words;

/** The keys' marks on the HUD, by color: red, blue, yellow. */
const KEY_MARKS = ['🟥', '🟦', '🟨'];

/** What its HUD shows: the time, the delver's health and armor, the weapon and what it holds, the keys, targets struck. */
export const forgeHud: Hud = ({ world, hero, say, language }) => {
  const h = hero && delveOf(hero);
  const l = hero && loadoutOf(hero);
  if (!h || !l) return [];
  const seconds = ((h.finish >= 0 ? h.finish : world.tick) - h.start) * STEP;
  const gun = FORGE_ARMORY[l.held];
  const keys = KEY_MARKS.filter((_, k) => h.keys & (1 << k)).join('');
  const ammo = gun?.ammo
    ? l.reload >= 0 && !gun.magazine?.oneByOne
      ? ` ${say('forge.reloading')}`
      : gun.magazine
        ? ` ${l.loaded[l.held] ?? 0}/${l.ammo[gun.ammo] ?? 0}`
        : ` ${l.ammo[gun.ammo] ?? 0}`
    : '';
  return [
    { label: say('forge.hud.time'), value: timeIn(language, seconds) },
    { label: say('forge.hud.health'), value: String(Math.ceil(hero.health?.points ?? 0)) },
    ...(h.armor > 0 ? [{ label: say('forge.hud.armor'), value: String(h.armor) }] : []),
    ...(gun ? [{ label: say('forge.hud.weapon'), value: `${say(`forge.weapon.${l.held}`)}${ammo}` }] : []),
    ...(keys ? [{ label: say('forge.hud.keys'), value: keys }] : []),
    ...(h.struck > 0 ? [{ label: say('forge.hud.struck'), value: String(h.struck) }] : []),
  ];
};

/**
 * HOW EACH WEAPON LOOKS IN THE HANDS (the forge's S3b): its model by `art/firearms.py` as it is held, the delver's
 * gloved hands on it (`forge.<weapon>_view`), the box it fits (firearms.json), where its grips are from its back end.
 */
const LOOKS: Readonly<Record<string, Tool>> = {
  hammer: { size: [0.14, 0.19, 0.95], color: 0x5a5f63, grips: [0.075, 0.355], lift: 25, sweep: null, model: 'forge.hammer_view' },
  riveter: { size: [0.07, 0.2, 0.42], color: 0x2f3439, grips: [0.15, 0.18], lift: 0, sweep: null, model: 'forge.riveter_view' },
  scattergun: {
    size: [0.09, 0.2, 1.1],
    color: 0x2f3439,
    grips: [0.22, 0.67],
    lift: 0,
    sweep: null,
    model: 'forge.scattergun_view',
  },
};

/** Smooth 0 → 1 → 0 over [from, to]. */
const hump = (share: number, from: number, to: number) => {
  if (share <= from || share >= to) return 0;
  const t = (share - from) / (to - from);
  return Math.sin(Math.PI * t) ** 2;
};
/**
 * WHAT THE DELVER HOLDS, AND HOW ITS PARTS ARE (the forge's S3b), from its loadout and the world's step: the weapon's
 * look; reloading, held low; a slam charging, raised; and its moving parts: the scattergun's pump slid back and forward
 * in the middle of its rhythm after a shot, a shell pushed in through each one of a reload; the hammer's piston drawn
 * back as it charges and its head swung down in a blow; the riveter's bolt kicked back for three steps of each rivet.
 */
export function forgeTool(world: World, e: Entity): Tool | null {
  const l = loadoutOf(e);
  const look = l && LOOKS[l.held];
  const gun = l && FORGE_ARMORY[l.held];
  if (!l || !look || !gun) return null;
  // How far through its rhythm since its last shot (0 to 1; 1, long since).
  const left = l.ready - world.tick;
  const since = left > 0 ? 1 - left / gun.fire.every : 1;
  const parts: Record<string, ToolPart> = {};
  if (l.held === 'scattergun') {
    parts.pump = { along: -0.09 * hump(since, 0.2, 0.75) };
    const steps = gun.magazine?.steps ?? 30;
    const through = l.reload >= 0 ? 1 - (l.reload - world.tick) / steps : 1;
    parts.shell = l.reload >= 0 ? { along: -0.02 + 0.07 * through, up: -0.05 * (1 - through) } : { along: 0.06 };
  } else if (l.held === 'hammer') {
    const charged = l.charge >= 0 ? Math.min(1, (world.tick - l.charge) / 60) : 0;
    parts.piston = { along: -0.07 * charged };
    parts.head = { turn: -30 * hump(since, 0, 0.35) };
  } else if (l.held === 'riveter') {
    parts.bolt = { along: since < 0.25 ? -0.03 * (1 - since / 0.25) : 0 };
  }
  return {
    ...look,
    parts,
    ...(l.reload >= 0 ? { lift: l.held === 'scattergun' ? -12 : -30 } : {}),
    ...(l.charge >= 0 ? { lift: 55 } : {}),
  };
}

/**
 * HOW ITS WEAPONS FEEL (the view's `Feel`): the hammer's blow a whoosh, its slam a thump; the riveter's rivet a crack
 * (its burst, three); the scattergun's blast a boom with a hard kick, its slug a ring.
 */
export const FORGE_FEEL: Feel = Object.freeze({
  weapons: Object.freeze({
    hammer: { flash: 0, kick: 0, heard: 8, sound: 'whoosh' as const },
    'hammer:alt': { flash: 0, kick: 3, heard: 20, sound: 'thump' as const },
    riveter: { flash: 0.12, kick: 1.1, heard: 30, sound: 'crack' as const },
    'riveter:alt': { flash: 0.14, kick: 1.4, heard: 30, sound: 'tick' as const },
    scattergun: { flash: 0.36, kick: 6.5, heard: 45, sound: 'boom' as const },
    'scattergun:alt': { flash: 0.24, kick: 5, heard: 50, sound: 'ring' as const },
  }),
  projectiles: Object.freeze({}),
});

/** So many beats of silence. */
const rest = (beats: number): null[] => Array<null>(beats).fill(null);

/**
 * ITS MUSIC (decision 0027): the forge's breath, in D minor: a low drone and an anvil's ring every 16 beats, slow; on the
 * range nothing else (it is quiet: one learns).
 */
export const FORGE_THEME: Theme = {
  tempo: 64,
  root: 38,
  scale: [0, 2, 3, 5, 7, 8, 10],
  moods: {
    quiet: {
      voices: [
        { wave: 'sine', gain: 0.14, notes: [0, ...rest(15)], length: 15 },
        { wave: 'triangle', gain: 0.035, octave: 3, notes: [...rest(12), 4, ...rest(3)], length: 1 },
      ],
    },
    done: { voices: [] },
  },
  mood: (_, hero) => (hero && delveOf(hero)?.finish !== undefined && delveOf(hero)!.finish >= 0 ? 'done' : 'quiet'),
};

/** The forge, as the shell takes it: its levels in order, each done at its way out. In first person. */
export const FORGE: Game = {
  id: 'forge',
  cartridge: FORGE_CARTRIDGE,
  words: FORGE_WORDS,
  title: 'forge.title',
  tagline: 'forge.tagline',
  levels: FORGE_LEVEL_LIST,
  view: 'view.camera first',
  done: forgeDone,
  thread: {
    opening: [
      { who: 'forge.who.foreman', say: 'forge.open.1' },
      { who: 'forge.who.foreman', say: 'forge.open.2' },
    ],
    ending: [
      { who: 'forge.who.foreman', say: 'forge.end.1' },
      { who: 'forge.who.foreman', say: 'forge.end.2' },
    ],
  },
  credits: [surfaces, characters, firearmsList],
  music: FORGE_THEME,
  hud: forgeHud,
  tools: forgeTool,
  feel: FORGE_FEEL,
  // Its buttons: fire, a click or X; the alternate, the right click or Z; reload, R; the last weapon, Q; each weapon by
  // its number.
  buttons: [
    { action: FIREARMS_ATTACK, keys: ['KeyX', 'Mouse0'], pad: 5 },
    { action: ALT, keys: ['KeyZ', 'Mouse2'], pad: 4 },
    { action: FIREARMS_RELOAD, keys: ['KeyR'], pad: 2 },
    { action: LAST, keys: ['KeyQ'], pad: 3 },
    ...Object.keys(FORGE_ARMORY).map((_, k) => ({ action: `arms.slot${k + 1}`, keys: [`Digit${k + 1}`] })),
  ],
  pieces: [mountStructures, mountMarks, mountForgeFeel, mountBestiary],
};
