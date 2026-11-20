import characters from '@manifold/character/assets';
import { STEP } from '@manifold/core';
import { BURST_INPUT_NAME, presence, SHINE } from '@manifold/forest';
import forest from '@manifold/forest/assets';
import { mountBeam } from '@manifold/forest/beam-view';
import { mountCover } from '@manifold/forest/cover';
import { mountCreatures } from '@manifold/forest/creatures-view';
import { FOREST_LOOK, FOREST_MODELS } from '@manifold/forest/look';
import { mountSwarm } from '@manifold/forest/swarm-view';
import { mountTrees } from '@manifold/forest/view';
import { timeIn, type Hud, type Theme, type Voice, type Words } from '@manifold/presentation';
import type { Game } from '@manifold/shell';
import { NIGHT_CARTRIDGE, NIGHT_LEVEL_LIST, nightDone } from './cartridge';
import { beaconLit, beaconsOf, knight, nestsLeft, shieldOfKnight } from './rules';

/** ITS WORDS (decision 0019): the thread's lines and what it says on the way. */
export const NIGHT_WORDS = {
  es: {
    'night.title': 'La noche',
    'night.tagline': 'La podredumbre salió de las cuevas. Con la luz del escudo, recuperá el valle región por región.',
    'night.level.bridge': 'El puente de noche',
    'night.level.forest': 'El bosque viejo de noche',
    'night.level.caves': 'Las cuevas de noche',
    'night.who.owl': 'El búho',
    'night.open.1': 'Ya es de noche. La sombra subió de las cuevas, y vuela: polillas de podredumbre, nidos que las sueltan.',
    'night.open.2':
      'Limpiá cada nido con la luz del escudo (F), y encendé el faro de cada región: ahí volvés. Rodeado, un destello (Q) limpia todo lo cercano.',
    'night.end.1': 'El último faro se enciende, y la luz corre por el valle de faro en faro.',
    'night.end.2':
      'La sombra vuelve a dormir bajo el manantial. Nada murió esta noche: todo lo que tocaste volvió a ser lo que era.',
    'night.hud.time': 'Tiempo',
    'night.hud.light': 'Luz',
    'night.hud.seen': 'Te notan a',
    'night.hud.nests': 'Nidos',
    'night.hud.beacons': 'Faros',
    'night.hud.dimmed': 'Apagones',
    'night.nest': 'Un nido limpio: no suelta más polillas',
    'night.beacon': 'El faro se enciende: acá volvés',
    'night.bitten': 'Una mordida: tu luz baja',
    'night.stung': 'Una polilla: tu luz baja',
    'night.dimmed': 'Sin luz para aguantarla: de vuelta al último faro',
    'night.water': 'De vuelta al último faro',
  },
  en: {
    'night.title': 'The night',
    'night.tagline': 'The Rot came up out of the caves. With the shield’s light, take the valley back region by region.',
    'night.level.bridge': 'The bridge at night',
    'night.level.forest': 'The old forest at night',
    'night.level.caves': 'The caves at night',
    'night.who.owl': 'The owl',
    'night.open.1': 'It is night. The shadow came up out of the caves, and it flies: moths of the Rot, nests that let them out.',
    'night.open.2':
      'Clean every nest with the shield’s light (F), and light each region’s beacon: you come back there. Surrounded, a burst (Q) cleans all that is near.',
    'night.end.1': 'The last beacon lights, and the light runs through the valley from beacon to beacon.',
    'night.end.2': 'The shadow sleeps again under the spring. Nothing died tonight: all you touched is what it was again.',
    'night.hud.time': 'Time',
    'night.hud.light': 'Light',
    'night.hud.seen': 'Noticed at',
    'night.hud.nests': 'Nests',
    'night.hud.beacons': 'Beacons',
    'night.hud.dimmed': 'Dimmed',
    'night.nest': 'a nest clean: it lets out no more moths',
    'night.beacon': 'the beacon lights: you come back here',
    'night.bitten': 'a bite: your light drops',
    'night.stung': 'a moth: your light drops',
    'night.dimmed': 'no light to bear it: back to the last beacon',
    'night.water': 'back to the last beacon',
  },
} as const satisfies Words;

/** What its HUD shows: the time, the light, how far the knight is noticed, the nests left, the beacons lit, its times dimmed. */
export const nightHud: Hud = ({ world, hero, say, language }) => {
  const run = hero && knight(hero);
  const shield = hero && shieldOfKnight(hero);
  if (!run || !shield) return [];
  const seconds = ((run.finish >= 0 ? run.finish : world.tick) - run.start) * STEP;
  const beacons = beaconsOf(world);
  return [
    { label: say('night.hud.time'), value: timeIn(language, seconds) },
    { label: say('night.hud.light'), value: `${Math.round(shield.light)}` },
    { label: say('night.hud.seen'), value: `${Math.round(presence(hero, world).reach)} m` },
    { label: say('night.hud.nests'), value: String(nestsLeft(world)) },
    { label: say('night.hud.beacons'), value: `${beacons.filter((b) => beaconLit(world, b)).length}/${beacons.length}` },
    { label: say('night.hud.dimmed'), value: String(run.dimmed) },
  ];
};

const rest = (beats: number): null[] => Array<null>(beats).fill(null);

/** ITS MUSIC (decision 0027): the night. A low pulse in D minor, quicker than the dusk's, a high line that comes and goes; at the end, the spring's chord. */
const PULSE: Voice = { wave: 'sine', gain: 0.12, notes: [0, null, null, null, 0, ...rest(3), 3, ...rest(7)], length: 4 };
const HIGH: Voice = { wave: 'triangle', gain: 0.03, octave: 2, notes: [...rest(8), 4, ...rest(5), 2, ...rest(9)], length: 4 };
export const NIGHT_THEME: Theme = {
  tempo: 72,
  root: 38,
  scale: [0, 3, 5, 7, 10],
  moods: {
    night: { voices: [PULSE, HIGH] },
    dawn: {
      voices: [
        { wave: 'sine', gain: 0.13, notes: [0, ...rest(31)], length: 24 },
        { wave: 'triangle', gain: 0.04, octave: 1, notes: [4, ...rest(31)], length: 20 },
      ],
    },
  },
  mood: (_, hero) => (hero && (knight(hero)?.finish ?? -1) >= 0 ? 'dawn' : 'night'),
};

/** The night, as the shell takes it. */
export const NIGHT: Game = {
  id: 'night',
  cartridge: NIGHT_CARTRIDGE,
  words: NIGHT_WORDS,
  title: 'night.title',
  tagline: 'night.tagline',
  levels: NIGHT_LEVEL_LIST,
  // A shooter: the mouse aims, where it looks and how high (the light against what flies).
  view: 'view.camera aim',
  done: nightDone,
  thread: {
    opening: [
      { who: 'night.who.owl', say: 'night.open.1' },
      { who: 'night.who.owl', say: 'night.open.2' },
    ],
    ending: [
      { who: 'night.who.owl', say: 'night.end.1' },
      { who: 'night.who.owl', say: 'night.end.2' },
    ],
  },
  credits: [forest, characters],
  music: NIGHT_THEME,
  hud: nightHud,
  look: FOREST_LOOK,
  models: FOREST_MODELS,
  pieces: [mountTrees, mountCover, mountCreatures, mountSwarm, mountBeam],
  // Its buttons: the shield's light, held (F, or the left shoulder); the burst (Q, or X).
  buttons: [
    { action: SHINE, keys: ['KeyF'], pad: 4 },
    { action: BURST_INPUT_NAME, keys: ['KeyQ'], pad: 2 },
  ],
};
