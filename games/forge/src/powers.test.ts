import { beforeAll, describe, expect, test } from 'vitest';
import '@manifold/architect';
import { FIREARMS_ATTACK, loadoutOf } from '@manifold/arms';
import { initPhysics, levelFromText, NO_INPUT, type Event, type PlayerInput } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { foesIn } from './bestiary';
import { has, powersOf } from './powers';
import { createForge, FORGE_ZONES } from './rules';

beforeAll(initPhysics);

/** An arena of the architect's, the delver at its south end looking north, a relic of power at its feet; and more. */
function arena(power: number, things: string[] = []) {
  const text = [
    '# Manifold level 12',
    'title Arena',
    'spawn 0 0.9 15',
    'facing 0 0 -1',
    'structure architect.structure  0 0 0  name arena',
    'rect floor  0 8  -30 -30 30 30',
    'end',
    `sensor power  0 1 13  0.6 0.8 0.6  kind ${power}`,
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
  /** Walks onto the relic (2 m north), and takes it. */
  const take = () => {
    run(5);
    for (let i = 0; i < 40; i++) step({ move: [0, 0, -1] });
    run(5);
  };
  return { ...d, all, step, run, take };
}
const hurtOn = (all: Event[], id: number) =>
  all.filter((e): e is Extract<Event, { type: 'hurt' }> => e.type === 'hurt' && e.target === id);

/** THE POWERS (the forge's S6): each relic taken, and what it does while it lasts. */
describe('the forge’s powers (the forge’s S6)', () => {
  test('ardor: three times the damage for twenty seconds, then as before', () => {
    const a = arena(1, ['sensor sentry  0 0.9 0  0.3 0.3 0.3  deaf 1  skill 1']);
    a.take();
    expect(a.all.some((e) => e.type === 'notice' && e.say === 'forge.power.ardor')).toBe(true);
    const sentry = foesIn(a.world())[0]!;
    sentry.health!.most = sentry.health!.points = 1000;
    a.world().hurt(sentry.id, 20, { from: a.me().id, kind: 'riveter' });
    a.run(20 * 60);
    a.world().hurt(sentry.id, 20, { from: a.me().id, kind: 'riveter' });
    expect(sentry.health!.points).toBe(1000 - 60 - 20);
    a.world().dispose();
  });

  test('aegis: nothing hurts for twenty seconds', () => {
    const a = arena(2);
    a.take();
    expect(a.world().hurt(a.me().id, 30, { from: null, kind: 'shot' })).toBe(0);
    a.run(20 * 60 + 5);
    expect(a.world().hurt(a.me().id, 30, { from: null, kind: 'shot' })).toBe(30);
    a.world().dispose();
  });

  test('fist: the hammer five times as strong for the rest of the level, and health full', () => {
    const a = arena(3, ['sensor sentry  0 0.9 10.6  0.3 0.3 0.3  deaf 1  skill 1']);
    a.run(5);
    a.me().health!.points = 40;
    a.take();
    expect(a.me().health!.points).toBe(100);
    expect(powersOf(a.me())!.fist).toBe(true);
    const sentry = foesIn(a.world())[0]!;
    sentry.health!.most = sentry.health!.points = 1000;
    a.all.length = 0;
    a.step({ [FIREARMS_ATTACK]: true });
    a.run(5);
    expect(hurtOn(a.all, sentry.id)[0]!.amount).toBe(45 * 5);
    a.world().dispose();
  });

  test('veil: a sentry 20 m off does not see the delver for twenty seconds (half as far), and then it does', () => {
    // (Out of its sight while the relic is taken, 38 m off; then 20 m from it.)
    const a = arena(4, ['sensor sentry  0 0.9 -25  0.3 0.3 0.3  rotate y 180  deaf 1  skill 1']);
    a.take();
    expect(has(a.world(), a.me(), 'veil')).toBe(true);
    a.world().place(a.me(), [0, 0.9, -5]);
    const sentry = foesIn(a.world())[0]!;
    a.run(15 * 60);
    expect(sentry.game?.['forge.aiming']).toBeUndefined();
    expect(hurtOn(a.all, a.me().id)).toHaveLength(0);
    a.run(10 * 60);
    expect(hurtOn(a.all, a.me().id).length).toBeGreaterThan(0);
    a.world().dispose();
  });

  test('suit: no harm from molten metal, steam, burning slag or drowning for thirty seconds; a shot still hurts', () => {
    const a = arena(5);
    a.take();
    for (const kind of ['molten', 'steam', 'acid', 'drown']) expect(a.world().hurt(a.me().id, 10, { from: null, kind })).toBe(0);
    expect(a.world().hurt(a.me().id, 10, { from: null, kind: 'shot' })).toBe(10);
    a.run(30 * 60);
    expect(a.world().hurt(a.me().id, 10, { from: null, kind: 'molten' })).toBe(10);
    a.world().dispose();
  });

  test('soul: a hundred more health, up to two hundred, draining back to a hundred a point a second', () => {
    const a = arena(6);
    a.take();
    expect(a.me().health!.points).toBe(200);
    a.run(30 * 60);
    expect(a.me().health!.points).toBeGreaterThanOrEqual(169);
    expect(a.me().health!.points).toBeLessThanOrEqual(171);
    a.run(80 * 60);
    expect(a.me().health!.points).toBe(100);
    a.world().dispose();
  });

  test('pack: twice the ammunition carried for the rest of the level, and some of each', () => {
    const a = arena(7, ['sensor ammo  0 1 9  0.5 0.8 0.5  kind 2 amount 90']);
    a.take();
    const l = loadoutOf(a.me())!;
    expect(l.ammo.shells).toBe(12);
    expect(l.ammo.rockets).toBe(5);
    for (let i = 0; i < 40; i++) a.step({ move: [0, 0, -1] });
    // Ninety shells more: 102, up to its most of a hundred (fifty, twice).
    expect(l.ammo.shells).toBe(100);
    a.world().dispose();
  });

  test('a level without a relic taken has no powers at all (its delver carries no such component)', () => {
    const a = arena(1);
    a.run(5);
    expect(powersOf(a.me())).toBeUndefined();
    a.world().dispose();
  });
});
