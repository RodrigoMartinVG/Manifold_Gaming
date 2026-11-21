import { beforeAll, describe, expect, test } from 'vitest';
import '@manifold/architect';
import { FIREARMS_ATTACK, loadoutOf } from '@manifold/arms';
import { initPhysics, levelFromText, NO_INPUT, type Event, type PlayerInput } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { createForge, FORGE_ZONES } from './rules';

beforeAll(initPhysics);

/** An arena of the architect's, the delver at its south end looking north; what is in it as the test says. */
function arena(things: string[]) {
  const text = [
    '# Manifold level 12',
    'title Arena',
    'spawn 0 0.9 10',
    'facing 0 0 -1',
    'structure architect.structure  0 0 0  name arena',
    'rect floor  0 8  -20 -20 20 20',
    'end',
    ...things,
  ].join('\n');
  const d = drive(createForge({ arena: levelFromText(text, { zones: FORGE_ZONES }) }), 'forge.level arena', { think: true });
  const all: Event[] = [];
  const step = (input: PlayerInput = NO_INPUT) => {
    d.step(input);
    all.push(...d.world().stepEvents);
  };
  const run = (n: number, input: PlayerInput = NO_INPUT) => {
    for (let i = 0; i < n; i++) step(input);
  };
  return { ...d, all, step, run };
}
/** The pitch that aims from the eyes at a point `ahead` m on, `drop` m under the eyes. */
const pitchAt = (ahead: number, drop: number) => -Math.atan2(drop, ahead) / (Math.PI / 2);

/** WHAT BREAKS (the forge's S4b): barrels that blow and set each other off, crates that leave what they held. */
describe('barrels and crates (the forge’s S4b)', () => {
  test('a barrel shot down blows a tenth of a second later; the one beside it goes off after it; a sentry caught in it falls', () => {
    const a = arena([
      'sensor barrel  0 0.45 2  0.3 0.3 0.3',
      'sensor barrel  2.5 0.45 2  0.3 0.3 0.3',
      'sensor sentry  3.5 0.9 0  0.3 0.3 0.3  deaf 1  skill 1',
    ]);
    a.run(20);
    a.step({ 'arms.slot2': true });
    a.run(20);
    // Rivets at the first barrel, 8 m ahead, its middle 1 m under the eyes.
    for (let k = 0; k < 3; k++) {
      a.step({ [FIREARMS_ATTACK]: true, pitch: pitchAt(8, 1) });
      a.run(14, { pitch: pitchAt(8, 1) });
    }
    a.run(30);
    const blasts = a.all.filter((e) => e.type === 'blast');
    expect(blasts.length).toBe(2);
    expect(a.all.filter((e) => e.type === 'broke').length).toBe(2);
    // The sentry: brought down by the second barrel, the delver's to count.
    expect(a.all.some((e) => e.type === 'down' && e.from === a.me().id)).toBe(true);
    a.world().dispose();
  });

  test('a crate broken by the hammer leaves its shells where it stood, and they are taken', () => {
    const a = arena(['sensor crate  0 0.4 8.4  0.3 0.3 0.3  loot 2 amount 12']);
    a.run(20);
    expect(loadoutOf(a.me())!.ammo.shells ?? 0).toBe(0);
    for (let k = 0; k < 2; k++) {
      a.step({ [FIREARMS_ATTACK]: true, pitch: pitchAt(1.6, 1) });
      a.run(32, { pitch: pitchAt(1.6, 1) });
    }
    expect(a.all.some((e) => e.type === 'broke')).toBe(true);
    for (let i = 0; i < 60; i++) a.step({ move: [0, 0, -1] });
    expect(loadoutOf(a.me())!.ammo.shells).toBe(12);
    a.world().dispose();
  });
});
