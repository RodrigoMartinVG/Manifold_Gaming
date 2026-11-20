import characters from '@manifold/character/assets';
import { STEP } from '@manifold/core';
import { ORDER, presence, SHINE } from '@manifold/forest';
import forest from '@manifold/forest/assets';
import { mountBeam } from '@manifold/forest/beam-view';
import { mountCover } from '@manifold/forest/cover';
import { mountCreatures } from '@manifold/forest/creatures-view';
import { FOREST_LOOK, FOREST_MODELS } from '@manifold/forest/look';
import { mountTrees } from '@manifold/forest/view';
import kit from '@manifold/kit/assets';
import { KIT_MODELS } from '@manifold/kit/models';
import { timeIn, type Hud, type Theme, type Voice, type Words } from '@manifold/presentation';
import type { Game } from '@manifold/shell';
import { SPRING_CARTRIDGE, SPRING_LEVEL_LIST, springDone } from './cartridge';
import { knight, shieldOfKnight } from './rules';

/** ITS WORDS (decision 0019): the thread's lines and what it says on the way. */
export const SPRING_WORDS = {
  es: {
    'spring.title': 'El manantial',
    'spring.tagline':
      'Al atardecer, con la luz del escudo: limpiá la podredumbre, que nada muera, y encontrá la primera astilla.',
    'spring.level.spring': 'El manantial apagado',
    'spring.level.ruins': 'Las ruinas',
    'spring.level.cave': 'La cueva',
    'spring.level.lake': 'El lago',
    'spring.level.stag': 'El ciervo joven',
    'spring.level.return': 'La vuelta',
    'spring.who.stag': 'El guardián',
    'spring.open.1': 'El manantial se apagó. Una sombra se le pegó a las piedras y se come su luz.',
    'spring.open.2':
      'Levantá el escudo (F): su luz limpia la sombra. Pero gasta, y se ve de lejos. Bajo, vuelve. Al zorro le pedís con Z.',
    'spring.end.1': 'Las astillas vuelven al agua, y el manantial se enciende otra vez: la luz sube por las raíces.',
    'spring.end.2': 'Pero la sombra no se fue. Esta noche sale de las cuevas, con hambre. Descansá: vas a necesitar toda tu luz.',
    'spring.hud.time': 'Tiempo',
    'spring.hud.light': 'Luz',
    'spring.hud.seen': 'Te notan a',
    'spring.hud.dimmed': 'Apagones',
    'spring.hud.breath': 'Aire',
    'spring.purified': 'La sombra se fue de la piedra',
    'spring.wolf': 'La sombra se fue: es un lobo otra vez, y se va',
    'spring.veil': 'La sombra se fue, y el paso está abierto',
    'spring.bitten': 'Una mordida: tu luz baja',
    'spring.dimmed': 'Sin luz para aguantarla: de vuelta a la última fuente',
    'spring.well': 'Una fuente de luz: tu escudo se llena, y acá volvés',
    'spring.water': 'El lago es hondo: de vuelta a la última fuente',
    'spring.drowned': 'Sin aire: de vuelta a la última fuente',
    'spring.notyet': 'El manantial no te recibe: queda sombra cerca',
  },
  en: {
    'spring.title': 'The spring',
    'spring.tagline': 'At dusk, with the shield’s light: clean the Rot, let nothing die, and find the first shard.',
    'spring.level.spring': 'The dark spring',
    'spring.level.ruins': 'The ruins',
    'spring.level.cave': 'The cave',
    'spring.level.lake': 'The lake',
    'spring.level.stag': 'The young stag',
    'spring.level.return': 'The return',
    'spring.who.stag': 'The guardian',
    'spring.open.1': 'The spring has gone dark. A shadow clings to its stones and eats its light.',
    'spring.open.2':
      'Raise the shield (F): its light cleans the shadow. But it spends, and it is seen from far. Lowered, it comes back. Ask the fox with Z.',
    'spring.end.1': 'A shard of light, warm, fits the hollow in your shield, and the shield shines brighter.',
    'spring.end.2':
      'There are more shards in the lake, and at the bottom of the cave. And tonight the shadow will come out. Rest.',
    'spring.hud.time': 'Time',
    'spring.hud.light': 'Light',
    'spring.hud.seen': 'Noticed at',
    'spring.hud.dimmed': 'Dimmed',
    'spring.hud.breath': 'Air',
    'spring.purified': 'the shadow left the stone',
    'spring.wolf': 'the shadow left: it is a wolf again, and it goes',
    'spring.veil': 'the shadow left, and the way is open',
    'spring.bitten': 'a bite: your light drops',
    'spring.dimmed': 'no light to bear it: back to the last well',
    'spring.well': 'a well of light: your shield fills, and you come back here',
    'spring.water': 'the lake is deep: back to the last well',
    'spring.drowned': 'out of air: back to the last well',
    'spring.notyet': 'the spring does not take you in: there is shadow near',
  },
} as const satisfies Words;

/**
 * What its HUD shows (the spring's design, decision 0032: how much light there is, and how lit and loud the knight is,
 * always on screen): the time, the shield's light, how far the knight is noticed now, its times dimmed; (F6) under
 * the water, its breath.
 */
export const springHud: Hud = ({ world, hero, say, language }) => {
  const run = hero && knight(hero);
  const shield = hero && shieldOfKnight(hero);
  if (!run || !shield) return [];
  const seconds = ((run.finish >= 0 ? run.finish : world.tick) - run.start) * STEP;
  return [
    { label: say('spring.hud.time'), value: timeIn(language, seconds) },
    { label: say('spring.hud.light'), value: `${Math.round(shield.light)}` },
    { label: say('spring.hud.seen'), value: `${Math.round(presence(hero, world).reach)} m` },
    { label: say('spring.hud.dimmed'), value: String(run.dimmed) },
    // (The forest's F6) Under the water, the breath left.
    ...(hero.character?.breath !== undefined
      ? [{ label: say('spring.hud.breath'), value: `${Math.ceil(hero.character.breath)} s` }]
      : []),
  ];
};

const rest = (beats: number): null[] => Array<null>(beats).fill(null);

/**
 * ITS MUSIC (decision 0027): dusk going to night. The prologue's drone (D minor pentatonic) lower and slower, a
 * heartbeat under it while a wolf of the Rot is near, and at the end the held chord of the spring.
 */
const DRONE: Voice = { wave: 'sine', gain: 0.13, notes: [0, ...rest(15), 1, ...rest(15)], length: 14 };
const HIGH: Voice = { wave: 'triangle', gain: 0.035, octave: 2, notes: [...rest(10), 3, ...rest(13), 2, ...rest(7)], length: 5 };
export const SPRING_THEME: Theme = {
  tempo: 46,
  root: 38,
  scale: [0, 3, 5, 7, 10],
  moods: {
    dusk: { voices: [DRONE, HIGH] },
    found: {
      voices: [
        { wave: 'sine', gain: 0.14, notes: [0, ...rest(31)], length: 24 },
        { wave: 'triangle', gain: 0.045, octave: 1, notes: [4, ...rest(31)], length: 20 },
        { wave: 'sine', gain: 0.03, octave: 2, notes: [2, ...rest(31)], length: 16 },
      ],
    },
  },
  mood: (_, hero) => (hero && (knight(hero)?.finish ?? -1) >= 0 ? 'found' : 'dusk'),
};

/** The spring, as the shell takes it. */
export const SPRING: Game = {
  id: 'spring',
  cartridge: SPRING_CARTRIDGE,
  words: SPRING_WORDS,
  title: 'spring.title',
  tagline: 'spring.tagline',
  levels: SPRING_LEVEL_LIST,
  view: 'view.camera follow',
  done: springDone,
  thread: {
    opening: [
      { who: 'spring.who.stag', say: 'spring.open.1' },
      { who: 'spring.who.stag', say: 'spring.open.2' },
    ],
    ending: [
      { who: 'spring.who.stag', say: 'spring.end.1' },
      { who: 'spring.who.stag', say: 'spring.end.2' },
    ],
  },
  credits: [forest, kit, characters],
  music: SPRING_THEME,
  hud: springHud,
  look: FOREST_LOOK,
  models: { ...KIT_MODELS, ...FOREST_MODELS },
  pieces: [mountTrees, mountCover, mountCreatures, mountBeam],
  // Its buttons: the shield's light, held (F, or the left shoulder); the fox's order (Z, or X).
  buttons: [
    { action: SHINE, keys: ['KeyF'], pad: 4 },
    { action: ORDER, keys: ['KeyZ'], pad: 2 },
  ],
};
