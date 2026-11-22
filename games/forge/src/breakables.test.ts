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

/** (The forge's S6) THE LAUNCHER, AND THE CRACKED WALLS ONLY A BLAST OPENS. */
describe('the launcher and the cracked walls (the forge’s S6)', () => {
  test('taken, the launcher brings five rockets; a rocket at a cracked wall opens it, rivets do not', () => {
    const a = arena(['sensor weapon  0 1.4 8  1.2 0.7 1.2  kind 6', 'sensor cracked  0 1.5 -2  2 1.5 0.3']);
    a.run(5);
    for (let i = 0; i < 30; i++) a.step({ move: [0, 0, -1] });
    a.run(30);
    const l = loadoutOf(a.me())!;
    expect(l.held).toBe('launcher');
    expect(l.ammo.rockets).toBe(5);
    const wall = [...a.world().with('health')].find((e) => e.body?.material === 'stone')!;
    // Rivets: nothing.
    a.step({ 'arms.slot2': true });
    a.run(20);
    for (let k = 0; k < 4; k++) {
      a.step({ [FIREARMS_ATTACK]: true });
      a.run(13);
    }
    expect(wall.health!.points).toBe(60);
    // A rocket: open.
    a.step({ 'arms.slot6': true });
    a.run(30);
    a.step({ [FIREARMS_ATTACK]: true });
    a.run(30);
    expect(a.world().entities.get(wall.id)).toBeUndefined();
    expect(a.all.some((e) => e.type === 'broke' && e.entity === wall.id)).toBe(true);
    expect(l.ammo.rockets).toBe(4);
    a.world().dispose();
  });

  test('a rocket at one’s own feet throws one up, and costs half its share', () => {
    const a = arena(['sensor weapon  0 1.4 8  1.2 0.7 1.2  kind 6']);
    a.run(5);
    for (let i = 0; i < 30; i++) a.step({ move: [0, 0, -1] });
    a.run(30);
    a.all.length = 0;
    a.step({ [FIREARMS_ATTACK]: true, pitch: -1 });
    let up = 0;
    for (let i = 0; i < 8; i++) {
      a.step({ pitch: -1 });
      up = Math.max(up, a.me().character!.velocity[1]);
    }
    expect(up).toBeGreaterThan(4);
    const hurt = a.all.filter((e) => e.type === 'hurt' && e.target === a.me().id);
    expect(hurt).toHaveLength(1);
    // Its share near all of the blast's 100, halved.
    expect(hurt[0]!.type === 'hurt' && hurt[0]!.amount).toBeLessThanOrEqual(50);
    expect(hurt[0]!.type === 'hurt' && hurt[0]!.amount).toBeGreaterThan(30);
    a.world().dispose();
  });
});
