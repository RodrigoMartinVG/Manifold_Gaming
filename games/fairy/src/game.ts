import { STEP, FLY } from '@manifold/core';
import forest from '@manifold/forest/assets';
import { mountCover } from '@manifold/forest/cover';
import { mountFairy } from '@manifold/forest/fairy-view';
import { FOREST_LOOK, FOREST_MODELS } from '@manifold/forest/look';
import { mountSwarm } from '@manifold/forest/swarm-view';
import { mountTrees } from '@manifold/forest/view';
import { timeIn, type Hud, type Theme, type Voice, type Words } from '@manifold/presentation';
import type { Game } from '@manifold/shell';
import { FAIRY_CARTRIDGE, FAIRY_LEVEL_LIST, fairyDone } from './cartridge';
import { flight, lanternsLeft } from './rules';

/** ITS WORDS (decision 0019): the thread's lines and what it says on the way. */
export const FAIRY_WORDS = {
  es: {
    'fairy.title': 'El hada',
    'fairy.tagline':
      'Una chispa de la luz del manantial, con alas: vuela de luz en luz y encendé las linternas antes de la noche.',
    'fairy.level.lanterns': 'Las linternas',
    'fairy.level.wind': 'Contra el viento',
    'fairy.level.moths': 'Las polillas',
    'fairy.who.spring': 'El manantial',
    'fairy.open.1': 'De la luz del manantial salió una chispa, y la chispa tenía alas.',
    'fairy.open.2':
      'Volá con Espacio: cada aleteo gasta tu luz. Con C plegás las alas y caés. En lo oscuro tu luz se apaga; cerca de una luz, vuelve.',
    'fairy.end.1': 'La última linterna se enciende. El valle queda salpicado de luces, del manantial al puente.',
    'fairy.end.2': 'Ahora la noche tiene por dónde pasar sin perderse. Y la chispa vuelve al agua, tibia.',
    'fairy.hud.time': 'Tiempo',
    'fairy.hud.light': 'Luz',
    'fairy.hud.lanterns': 'Linternas',
    'fairy.hud.lost': 'Vueltas',
    'fairy.lit': {
      by: 0,
      '=0': 'Una linterna encendida: la última',
      one: 'Una linterna encendida: falta {0}',
      other: 'Una linterna encendida: faltan {0}',
    },
    'fairy.stung': 'Una polilla: tu luz baja',
    'fairy.stranded': 'Sin luz para volar: de vuelta a la última linterna',
    'fairy.water': 'El agua apaga las alas: de vuelta a la última linterna',
  },
  en: {
    'fairy.title': 'The fairy',
    'fairy.tagline': 'A spark of the spring’s light, with wings: fly from light to light and light the lanterns before night.',
    'fairy.level.lanterns': 'The lanterns',
    'fairy.level.wind': 'Against the wind',
    'fairy.level.moths': 'The moths',
    'fairy.who.spring': 'The spring',
    'fairy.open.1': 'Out of the spring’s light came a spark, and the spark had wings.',
    'fairy.open.2':
      'Fly with Space: every wing beat spends your light. With C you fold your wings and fall. In the dark your light fades; near a light, it comes back.',
    'fairy.end.1': 'The last lantern lights. The valley is dotted with lights, from the spring to the bridge.',
    'fairy.end.2': 'Now the night has a way through without getting lost. And the spark goes back into the water, warm.',
    'fairy.hud.time': 'Time',
    'fairy.hud.light': 'Light',
    'fairy.hud.lanterns': 'Lanterns',
    'fairy.hud.lost': 'Back',
    'fairy.lit': { by: 0, '=0': 'a lantern lit: the last', other: 'a lantern lit: {0} left' },
    'fairy.stung': 'a moth: your light drops',
    'fairy.stranded': 'no light to fly on: back to the last lantern',
    'fairy.water': 'water puts out wings: back to the last lantern',
  },
} as const satisfies Words;

/** What its HUD shows: the time, her light (as much of it as is left), the lanterns still out, her times put back. */
export const fairyHud: Hud = ({ world, hero, say, language }) => {
  const run = hero && flight(hero);
  const c = hero?.character;
  if (!run || !c) return [];
  const seconds = ((run.finish >= 0 ? run.finish : world.tick) - run.start) * STEP;
  const most = c.movement.fly?.most ?? FLY.most;
  return [
    { label: say('fairy.hud.time'), value: timeIn(language, seconds) },
    { label: say('fairy.hud.light'), value: `${Math.round((100 * (c.fuel ?? most)) / most)}` },
    { label: say('fairy.hud.lanterns'), value: String(lanternsLeft(world)) },
    { label: say('fairy.hud.lost'), value: String(run.lost) },
  ];
};

const rest = (beats: number): null[] => Array<null>(beats).fill(null);

/** ITS MUSIC (decision 0027): night, but light. A high line in the spring's key that rises, over a slow drone; at the end, the spring's chord. */
const DRONE: Voice = { wave: 'sine', gain: 0.1, notes: [0, ...rest(15), 4, ...rest(15)], length: 14 };
const SPARK: Voice = {
  wave: 'triangle',
  gain: 0.035,
  octave: 2,
  notes: [0, null, 2, null, 4, ...rest(5), 7, ...rest(6)],
  length: 2,
};
export const FAIRY_THEME: Theme = {
  tempo: 80,
  root: 38,
  scale: [0, 2, 3, 5, 7, 10],
  moods: {
    flight: { voices: [DRONE, SPARK] },
    home: {
      voices: [
        { wave: 'sine', gain: 0.12, notes: [0, ...rest(31)], length: 24 },
        { wave: 'triangle', gain: 0.04, octave: 1, notes: [4, ...rest(31)], length: 20 },
      ],
    },
  },
  mood: (_, hero) => (hero && (flight(hero)?.finish ?? -1) >= 0 ? 'home' : 'flight'),
};

/** The fairy, as the shell takes it. */
export const FAIRY: Game = {
  id: 'fairy',
  cartridge: FAIRY_CARTRIDGE,
  words: FAIRY_WORDS,
  title: 'fairy.title',
  tagline: 'fairy.tagline',
  levels: FAIRY_LEVEL_LIST,
  view: 'view.camera follow',
  done: fairyDone,
  thread: {
    opening: [
      { who: 'fairy.who.spring', say: 'fairy.open.1' },
      { who: 'fairy.who.spring', say: 'fairy.open.2' },
    ],
    ending: [
      { who: 'fairy.who.spring', say: 'fairy.end.1' },
      { who: 'fairy.who.spring', say: 'fairy.end.2' },
    ],
  },
  credits: [forest],
  music: FAIRY_THEME,
  hud: fairyHud,
  look: FOREST_LOOK,
  models: FOREST_MODELS,
  pieces: [mountTrees, mountCover, mountFairy, mountSwarm],
};
