import characters from '@manifold/character/assets';
import { STEP } from '@manifold/core';
import forest from '@manifold/forest/assets';
import { mountCover } from '@manifold/forest/cover';
import { FOREST_LOOK, FOREST_MODELS } from '@manifold/forest/look';
import { mountTrees } from '@manifold/forest/view';
import { timeIn, type Hud, type Theme, type Voice, type Words } from '@manifold/presentation';
import type { Game } from '@manifold/shell';
import { PROLOGUE_CARTRIDGE, PROLOGUE_LEVEL_LIST, prologueDone } from './cartridge';
import { walker } from './rules';

/** ITS WORDS (decision 0019), the thread's lines and what it says on the way. */
export const PROLOGUE_WORDS = {
  es: {
    'prologue.title': 'El puente',
    'prologue.tagline': 'Seguí la luz a través del valle, al atardecer, hasta el manantial.',
    'prologue.level': 'El puente',
    'prologue.who.voice': 'Una voz',
    'prologue.who.stag': 'El guardián',
    'prologue.open.1': 'Una luz cruzó el borde del valle y te esperó, flotando.',
    'prologue.open.2': 'Tu escudo es viejo, y tiene un hueco en el medio. La luz parece saberlo.',
    'prologue.end.1': 'El agua del manantial casi no brilla. Algo, abajo, se la está comiendo.',
    'prologue.end.2': 'Bajo la cabeza hacia vos: el hueco de tu escudo es para una luz como esta. El valle te va a necesitar.',
    'prologue.hud.time': 'Tiempo',
    'prologue.hud.motes': 'Motas',
    'prologue.checkpoint': 'El camino te recuerda aquí',
    'prologue.water': 'El lago es hondo: de vuelta al camino',
    'prologue.mote': {
      by: 1,
      '=0': { by: 0, one: 'Una mota de luz: la última, y la luz sigue', other: 'Una mota de luz: la última, y la luz sigue' },
      one: { by: 0, one: 'Una mota de luz: {0}, falta {1}', other: 'Una mota de luz: {0}, falta {1}' },
      other: { by: 0, one: 'Una mota de luz: {0}, faltan {1}', other: 'Una mota de luz: {0}, faltan {1}' },
    },
  },
  en: {
    'prologue.title': 'The bridge',
    'prologue.tagline': 'Follow the light across the valley, at dusk, to the spring.',
    'prologue.level': 'The bridge',
    'prologue.who.voice': 'A voice',
    'prologue.who.stag': 'The guardian',
    'prologue.open.1': 'A light crossed the valley’s rim and waited for you, floating.',
    'prologue.open.2': 'Your shield is old, and has a hollow at its middle. The light seems to know it.',
    'prologue.end.1': 'The spring’s water barely shines. Something, below, is eating its light.',
    'prologue.end.2': 'It lowers its head to you: the hollow in your shield is for a light like this. The valley will need you.',
    'prologue.hud.time': 'Time',
    'prologue.hud.motes': 'Motes',
    'prologue.checkpoint': 'the path remembers you here',
    'prologue.water': 'the lake is deep: back to the path',
    'prologue.mote': { by: 1, '=0': 'a mote of light: the last, and the light goes on', other: 'a mote of light: {0}, {1} left' },
  },
} as const satisfies Words;

/** What its HUD shows: the time, the motes gathered. */
export const prologueHud: Hud = ({ world, hero, say, language }) => {
  const run = hero && walker(hero);
  if (!run) return [];
  const seconds = ((run.finish >= 0 ? run.finish : world.tick) - run.start) * STEP;
  return [
    { label: say('prologue.hud.time'), value: timeIn(language, seconds) },
    { label: say('prologue.hud.motes'), value: `${run.motes}/3` },
  ];
};

const rest = (beats: number): null[] => Array<null>(beats).fill(null);

/**
 * ITS MUSIC (decision 0027): dusk in the valley. A low drone in D minor pentatonic that turns every 16 beats, a few
 * high notes over it, mostly silence; at the spring, a held chord.
 */
const DRONE: Voice = { wave: 'sine', gain: 0.14, notes: [0, ...rest(15), 3, ...rest(15)], length: 14 };
const HIGH: Voice = {
  wave: 'triangle',
  gain: 0.04,
  octave: 2,
  notes: [...rest(6), 4, ...rest(9), 2, ...rest(7), 3, ...rest(7)],
  length: 5,
};
export const PROLOGUE_THEME: Theme = {
  tempo: 50,
  root: 38,
  scale: [0, 3, 5, 7, 10],
  moods: {
    walk: { voices: [DRONE, HIGH] },
    spring: {
      voices: [
        { wave: 'sine', gain: 0.14, notes: [0, ...rest(31)], length: 24 },
        { wave: 'triangle', gain: 0.045, octave: 1, notes: [3, ...rest(31)], length: 20 },
        { wave: 'sine', gain: 0.03, octave: 2, notes: [0, ...rest(31)], length: 16 },
      ],
    },
  },
  mood: (_, hero) => (hero && (walker(hero)?.finish ?? -1) >= 0 ? 'spring' : 'walk'),
};

/** The prologue, as the shell takes it. */
export const PROLOGUE: Game = {
  id: 'prologue',
  cartridge: PROLOGUE_CARTRIDGE,
  words: PROLOGUE_WORDS,
  title: 'prologue.title',
  tagline: 'prologue.tagline',
  levels: PROLOGUE_LEVEL_LIST,
  view: 'view.camera follow',
  done: prologueDone,
  thread: {
    opening: [
      { who: 'prologue.who.voice', say: 'prologue.open.1' },
      { who: 'prologue.who.voice', say: 'prologue.open.2' },
    ],
    ending: [
      { who: 'prologue.who.stag', say: 'prologue.end.1' },
      { who: 'prologue.who.stag', say: 'prologue.end.2' },
    ],
  },
  credits: [forest, characters],
  music: PROLOGUE_THEME,
  hud: prologueHud,
  look: FOREST_LOOK,
  models: FOREST_MODELS,
  pieces: [mountTrees, mountCover],
};
