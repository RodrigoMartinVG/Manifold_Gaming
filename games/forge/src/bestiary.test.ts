import { beforeAll, describe, expect, test } from 'vitest';
import '@manifold/architect';
import { FIREARMS_ATTACK } from '@manifold/arms';
import { initPhysics, levelFromText, NO_INPUT, type Entity, type Event, type PlayerInput } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { foesIn } from './bestiary';
import { createForge, delveOf, FORGE_ZONES } from './rules';

beforeAll(initPhysics);

/** An arena of the architect's, 40 × 40 m, the delver at its south end looking north; its monsters as the test says. */
function arena(monsters: string[], skill = '2') {
  const text = [
    '# Manifold level 12',
    'title Arena',
    'spawn 0 0.9 15',
    'facing 0 0 -1',
    'structure architect.structure  0 0 0  name arena',
    'rect floor  0 8  -20 -20 20 20',
    'end',
    ...monsters,
  ].join('\n');
  const cartridge = createForge({ arena: levelFromText(text, { zones: FORGE_ZONES }) });
  // (Its monsters thinking every step, as a host's bots do on a page.)
  const d = drive(cartridge, `forge.skill ${skill}\nforge.level arena`, { think: true });
  const { session } = d;
  const world = () => session.world;
  const me = () => [...world().with('character')].find((e) => e.character.player === 1)!;
  const all: Event[] = [];
  const step = (input: PlayerInput = NO_INPUT) => {
    d.step(input);
    all.push(...world().stepEvents);
  };
  const run = (n: number, input: PlayerInput = NO_INPUT) => {
    for (let i = 0; i < n; i++) step(input);
  };
  return { session, world, me, step, run, all };
}
const hurtOn = (all: Event[], id: number) => all.filter((e) => e.type === 'hurt' && e.target === id);

/** THE BESTIARY'S FIRST TWO (the forge's S4): the sentry and the crawler, measured where a person meets them. */
describe('the forge’s bestiary: the sentry and the crawler (the forge’s S4)', () => {
  test('a sentry wakes on seeing the delver, takes a moment, aims where it is seen and heard, then fires its burst', () => {
    const a = arena(['sensor sentry  0 0.9 2  0.3 0.3 0.3  rotate y 180  deaf 0  skill 1']);
    const sentry = foesIn(a.world())[0]!;
    let aimedAt = -1;
    let firedAt = -1;
    for (let i = 0; i < 200 && firedAt < 0; i++) {
      a.step();
      if (aimedAt < 0 && sentry.game?.['forge.aiming']) aimedAt = i;
      if (a.all.some((e) => e.type === 'fired' && e.from === sentry.id)) firedAt = i;
    }
    // Reaction then wind-up: no shot before 40 steps, its aim seen for its wind-up first.
    expect(aimedAt).toBeGreaterThan(15);
    expect(firedAt - aimedAt).toBeGreaterThanOrEqual(24);
    expect(a.all.some((e) => e.type === 'sound' && e.sound === 'forge.aim' && e.source === sentry.id)).toBe(true);
    a.run(300);
    expect(hurtOn(a.all, a.me().id).length).toBeGreaterThan(0);
    a.world().dispose();
  });

  test('three sentries: at most two aim at once (their tokens)', () => {
    const a = arena([
      'sensor sentry  -4 0.9 0  0.3 0.3 0.3  rotate y 180  deaf 0  skill 1',
      'sensor sentry  0 0.9 0  0.3 0.3 0.3  rotate y 180  deaf 0  skill 1',
      'sensor sentry  4 0.9 0  0.3 0.3 0.3  rotate y 180  deaf 0  skill 1',
    ]);
    let most = 0;
    for (let i = 0; i < 400; i++) {
      a.step();
      most = Math.max(most, foesIn(a.world()).filter((e) => e.game?.['forge.aiming']).length);
    }
    expect(most).toBe(2);
    a.world().dispose();
  });

  test('a deaf sentry looking away stays put through a shot; one that is not deaf comes round', () => {
    const a = arena([
      'sensor sentry  -6 0.9 0  0.3 0.3 0.3  deaf 1  skill 1',
      'sensor sentry  6 0.9 0  0.3 0.3 0.3  deaf 0  skill 1',
    ]);
    const [deaf, hearing] = foesIn(a.world()).sort((x, y) => x.transform!.position[0] - y.transform!.position[0]) as [
      Entity,
      Entity,
    ];
    a.run(10);
    a.step({ 'arms.slot2': true });
    a.run(20);
    a.step({ [FIREARMS_ATTACK]: true, pitch: 0.4 });
    a.run(120);
    // The deaf one still looks north (away, −z); the other turned to the delver, south.
    expect(deaf.character!.facing[2]).toBeLessThan(-0.9);
    expect(hearing.character!.facing[2]).toBeGreaterThan(0.5);
    a.world().dispose();
  });

  test('a pack of crawlers comes, leaps the last metres and bites', () => {
    const a = arena(['sensor crawler  0 0.6 0  0.3 0.3 0.3  rotate y 180  count 3  deaf 0  skill 1']);
    const pack = foesIn(a.world());
    expect(pack).toHaveLength(3);
    // (How high any of them got on its way in: a leap lifts it off the floor, its middle about 0.5 m up when it stands.)
    let highest = 0;
    for (let i = 0; i < 240; i++) {
      a.step();
      for (const c of pack) highest = Math.max(highest, c.transform!.position[1]);
    }
    expect(a.all.some((e) => e.type === 'fired' && e.kind === 'crawler_bite')).toBe(true);
    expect(hurtOn(a.all, a.me().id).length).toBeGreaterThan(0);
    expect(highest).toBeGreaterThan(0.8);
    a.world().dispose();
  });

  test('infighting: a sentry struck by another’s burst turns on it', () => {
    // A sentry looking at the delver, another in its line looking away (deaf: it neither sees nor hears the delver).
    const a = arena([
      'sensor sentry  0 0.9 -8  0.3 0.3 0.3  rotate y 180  deaf 0  skill 1',
      'sensor sentry  0 0.9 -4  0.3 0.3 0.3  deaf 1  skill 1',
    ]);
    const [back, front] = [...foesIn(a.world())].sort((x, y) => x.transform!.position[2] - y.transform!.position[2]) as [
      Entity,
      Entity,
    ];
    a.run(500);
    expect(hurtOn(a.all, front.id).some((e) => e.type === 'hurt' && e.from === back.id)).toBe(true);
    expect(hurtOn(a.all, back.id).some((e) => e.type === 'hurt' && e.from === front.id)).toBe(true);
    a.world().dispose();
  });

  test('the skill: a monster of the master’s skill stands only there; a hit on the delver is harder there', () => {
    const zones = [
      'sensor sentry  0 0.9 0  0.3 0.3 0.3  deaf 0  skill 1',
      'sensor sentry  4 0.9 0  0.3 0.3 0.3  deaf 0  skill 3',
    ];
    const journeyman = arena(zones, '2');
    expect(foesIn(journeyman.world())).toHaveLength(1);
    expect(delveOf(journeyman.me())!.skill).toBe(2);
    journeyman.world().dispose();
    const master = arena(zones, '3');
    expect(foesIn(master.world())).toHaveLength(2);
    master.world().hurt(master.me().id, 20, { kind: 'test' });
    expect(master.me().health!.points).toBe(100 - 27);
    master.world().dispose();
  });
});
