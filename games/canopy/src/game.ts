import characters from '@manifold/character/assets';
import { STEP } from '@manifold/core';
import forest from '@manifold/forest/assets';
import { mountCover } from '@manifold/forest/cover';
import { FOREST_LOOK, FOREST_MODELS } from '@manifold/forest/look';
import { mountTrees } from '@manifold/forest/view';
import { timeIn, type Hud, type Theme, type Voice, type Words } from '@manifold/presentation';
import type { Game } from '@manifold/shell';
import { CANOPY_CARTRIDGE, CANOPY_LEVEL_LIST, canopyDone } from './cartridge';
import { climber } from './rules';

/** ITS WORDS (decision 0019). */
export const CANOPY_WORDS = {
  es: {
    'canopy.title': 'La copa',
    'canopy.tagline': 'A la mañana, de copa en copa sobre el bosque viejo, colgado de las lianas.',
    'canopy.level.first': 'Las primeras lianas',
    'canopy.level.current': 'La corriente',
    'canopy.level.owl': 'El árbol del búho',
    'canopy.who.owl': 'El búho',
    'canopy.open.1': 'Arriba de los árboles viejos, una jaula. Adentro, alguien te mira con ojos enormes.',
    'canopy.open.2': 'Subí por la corteza, colgate de las lianas. Abajo está el suelo, lejos.',
    'canopy.end.1': 'La jaula se abre. El búho sacude las plumas y mira hacia el norte.',
    'canopy.end.2': 'Desde acá se ve: la sombra sale de las cuevas y se come la luz del manantial. Esta tarde, bajá a verla.',
    'canopy.hud.time': 'Tiempo',
    'canopy.hud.falls': 'Caídas',
    'canopy.crown': 'Una copa: acá volvés si caés',
    'canopy.fell': 'Caíste al suelo: de vuelta a la última copa',
  },
  en: {
    'canopy.title': 'The canopy',
    'canopy.tagline': 'In the morning, crown to crown over the old forest, hanging from the lianas.',
    'canopy.level.first': 'The first lianas',
    'canopy.level.current': 'The current',
    'canopy.level.owl': 'The owl’s tree',
    'canopy.who.owl': 'The owl',
    'canopy.open.1': 'Above the old trees, a cage. Inside, someone looks at you with enormous eyes.',
    'canopy.open.2': 'Climb the bark, hang from the lianas. The ground is below, far.',
    'canopy.end.1': 'The cage opens. The owl shakes its feathers and looks north.',
    'canopy.end.2':
      'From up here you see it: the shadow comes out of the caves and eats the spring’s light. This evening, go down and see.',
    'canopy.hud.time': 'Time',
    'canopy.hud.falls': 'Falls',
    'canopy.crown': 'a crown: you come back here if you fall',
    'canopy.fell': 'you fell to the ground: back to the last crown',
  },
} as const satisfies Words;

/** What its HUD shows: the time on this level, its falls. */
export const canopyHud: Hud = ({ world, hero, say, language }) => {
  const run = hero && climber(hero);
  if (!run) return [];
  const seconds = ((run.finish >= 0 ? run.finish : world.tick) - run.start) * STEP;
  return [
    { label: say('canopy.hud.time'), value: timeIn(language, seconds) },
    { label: say('canopy.hud.falls'), value: String(run.falls) },
  ];
};

const rest = (beats: number): null[] => Array<null>(beats).fill(null);

/** ITS MUSIC (decision 0027): the morning. Brighter than the prologue's dusk, G major pentatonic, a lilt in threes. */
const LILT: Voice = {
  wave: 'triangle',
  gain: 0.05,
  octave: 2,
  notes: [0, null, 2, 4, null, null, 2, null, 7, ...rest(15)],
  length: 3,
};
const GROUND: Voice = { wave: 'sine', gain: 0.12, notes: [0, ...rest(11), 4, ...rest(11)], length: 10 };
export const CANOPY_THEME: Theme = {
  tempo: 66,
  root: 43,
  scale: [0, 2, 4, 7, 9],
  moods: {
    climb: { voices: [GROUND, LILT] },
    top: { voices: [GROUND, LILT, { wave: 'sine', gain: 0.03, octave: 3, notes: [4, ...rest(11), 7, ...rest(11)], length: 6 }] },
  },
  mood: (_, hero) => (hero && (climber(hero)?.finish ?? -1) >= 0 ? 'top' : 'climb'),
};

/** The canopy, as the shell takes it. */
export const CANOPY: Game = {
  id: 'canopy',
  cartridge: CANOPY_CARTRIDGE,
  words: CANOPY_WORDS,
  title: 'canopy.title',
  tagline: 'canopy.tagline',
  levels: CANOPY_LEVEL_LIST,
  view: 'view.camera follow',
  done: canopyDone,
  thread: {
    opening: [
      { who: 'canopy.who.owl', say: 'canopy.open.1' },
      { who: 'canopy.who.owl', say: 'canopy.open.2' },
    ],
    ending: [
      { who: 'canopy.who.owl', say: 'canopy.end.1' },
      { who: 'canopy.who.owl', say: 'canopy.end.2' },
    ],
  },
  credits: [forest, characters],
  music: CANOPY_THEME,
  hud: canopyHud,
  look: FOREST_LOOK,
  models: FOREST_MODELS,
  pieces: [mountTrees, mountCover],
};
