import { beforeAll, describe, expect, test } from 'vitest';
import { initPhysics, registryFor, Session, type Entity } from '@manifold/core';
import { ENGINE_WORDS, missingKeys, sayer } from '@manifold/presentation';
import { DojoCartridge } from './cartridge';
import { DOJO_WORDS, dojoHud } from './interface';
import { ROOMS } from './rooms';
import { downFor, HERO } from './rules';
// Their source, as text (Vite reads it): to find the keys they use.
import rulesSource from './rules.ts?raw';
import interfaceSource from './interface.ts?raw';

beforeAll(initPhysics);

describe("the Dojo's interface (stage 3i)", () => {
  test('its words: the same keys in Spanish and in English, and every key its notices and its interface use', () => {
    expect(missingKeys(DOJO_WORDS)).toEqual([]);
    // What the rules tell (`notice(player, 'dojo.…'`, also in a choice: `? 'dojo.seen' : 'dojo.lost'`) and
    // what the interface says (`say('dojo.…'`, `words('dojo.…'`).
    const told = [...rulesSource.matchAll(/notice\(\s*player,\s*([^,)]+)/g)].flatMap((m) =>
      [...m[1]!.matchAll(/'(dojo\.[a-z.]+)'/g)].map((k) => k[1]!),
    );
    const said = [...interfaceSource.matchAll(/(?:say|words)\('(dojo\.[a-z.]+)'/g)].map((m) => m[1]!);
    const keys = new Set([...told, ...said]);
    expect(told.length).toBeGreaterThanOrEqual(6);
    expect(said.length).toBeGreaterThanOrEqual(7);
    expect([...keys].filter((k) => !(k in DOJO_WORDS.es) || !(k in DOJO_WORDS.en))).toEqual([]);
  });

  test('its notices say how many in whole sentences: "1 tomada, queda 1", never "1 tomadas, quedan 1"', () => {
    const es = sayer([DOJO_WORDS, ENGINE_WORDS], 'es');
    const en = sayer([DOJO_WORDS, ENGINE_WORDS], 'en');
    expect(es('dojo.star', [1, 2])).toBe('Una estrella: 1 tomada, quedan 2');
    expect(es('dojo.star', [2, 1])).toBe('Una estrella: 2 tomadas, queda 1');
    expect(es('dojo.star', [1, 1])).toBe('Una estrella: 1 tomada, queda 1');
    expect(es('dojo.star', [3, 0])).toBe('Una estrella: la última, ya son 3');
    expect(es('dojo.star', [1, 0])).toBe('Una estrella: la última, y era la única');
    expect(en('dojo.star', [1, 2])).toBe('a star: 1 taken, 2 left');
    expect(en('dojo.star', [3, 0])).toBe('a star: the last, 3 in all');
    expect(es('dojo.goal', [12.345, 1, 1])).toBe('La meta: 12,35 s, 1 caída, 1 estrella');
    expect(es('dojo.goal', [12.345, 0, 3])).toBe('La meta: 12,35 s, 0 caídas, 3 estrellas');
    expect(en('dojo.goal', [9, 1, 2])).toBe('the goal: 9.00 s, 1 fall, 2 stars');
    expect(en('dojo.goal', [9, 2, 1])).toBe('the goal: 9.00 s, 2 falls, 1 star');
  });

  test("its HUD, in a level with a goal: the time, the falls, the stars; in Spanish, as the site's", () => {
    const registry = registryFor(DojoCartridge);
    registry.run(ROOMS.circuit!.text, 'recipe');
    const session = new Session(DojoCartridge, { registry });
    for (let i = 0; i < 90; i++) session.step();
    const hero = [...session.world.entities.values()].find((e) => e.character?.player === 1) as Entity;
    const say = sayer([DOJO_WORDS, ENGINE_WORDS], 'es');
    expect(dojoHud({ world: session.world, hero, say, language: 'es' })).toEqual([
      { label: 'Tiempo', value: '0:01,5' },
      { label: 'Caídas', value: '0' },
      { label: 'Estrellas', value: '0 de 3' },
    ]);
    // Without a goal (the Dojo's floor and cube), none.
    const plain = new Session(DojoCartridge, { registry: registryFor(DojoCartridge) });
    expect(dojoHud({ world: plain.world, hero: undefined, say, language: 'es' })).toEqual([]);
    session.world.dispose();
    plain.world.dispose();
  });

  test('while the throw is held, the HUD shows how charged it is (stage 4b), in any room', () => {
    const registry = registryFor(DojoCartridge);
    registry.run('dojo.level moves', 'recipe');
    const session = new Session(DojoCartridge, { registry });
    for (let i = 0; i < 30; i++) session.step();
    const hero = [...session.world.entities.values()].find((e) => e.character?.player === 1)!;
    const say = sayer([DOJO_WORDS, ENGINE_WORDS], 'es');
    expect(dojoHud({ world: session.world, hero, say, language: 'es' })).toEqual([]);
    // Held half a second (30 steps: 29 of the 59 that fill it), half full; a second, full.
    for (let i = 0; i < 30; i++) {
      session.setInput(1, { 'dojo.throw': true });
      session.step();
    }
    expect(dojoHud({ world: session.world, hero, say, language: 'es' })).toEqual([{ label: 'Fuerza', value: '▮▮▮▮▮▯▯▯▯▯' }]);
    for (let i = 0; i < 40; i++) {
      session.setInput(1, { 'dojo.throw': true });
      session.step();
    }
    expect(dojoHud({ world: session.world, hero, say, language: 'es' })[0]!.value).toBe('▮▮▮▮▮▮▮▮▮▮');
    session.world.dispose();
  });

  test('hurt, the HUD shows its health; down, how long until it is back; back, whole, nothing (the arena found it)', () => {
    const registry = registryFor(DojoCartridge);
    registry.run('dojo.level moves', 'recipe');
    const session = new Session(DojoCartridge, { registry });
    for (let i = 0; i < 30; i++) session.step();
    const hero = [...session.world.entities.values()].find((e) => e.character?.player === 1)!;
    const es = sayer([DOJO_WORDS, ENGINE_WORDS], 'es');
    const hud = (say = es) => dojoHud({ world: session.world, hero, say, language: 'es' });
    expect(hud()).toEqual([]);
    session.world.hurt(hero.id, 30.5);
    expect(hud()).toEqual([{ label: 'Vida', value: '70 de 100' }]);
    session.world.hurt(hero.id, 100);
    session.step();
    // Down three seconds (a player's: `downFor`), counted down in whole seconds, and never zero.
    expect(downFor(hero)).toBe(HERO.back);
    expect(hud()).toEqual([{ label: 'Caído', value: 'volvés en 3 s' }]);
    for (let i = 0; i < 70; i++) session.step();
    expect(hud()).toEqual([{ label: 'Caído', value: 'volvés en 2 s' }]);
    expect(hud(sayer([DOJO_WORDS, ENGINE_WORDS], 'en'))).toEqual([{ label: 'Down', value: 'back in 2 s' }]);
    for (let i = 0; i < 108; i++) session.step();
    expect(hud()).toEqual([{ label: 'Caído', value: 'volvés en 1 s' }]);
    session.step();
    expect(hero.health!.down).toBe(-1);
    expect(hud()).toEqual([]);
    session.world.dispose();
  });

  test('its HUD (the forest’s F10a): under the water, the breath left; flying, the light left; ten marks each', () => {
    const say = sayer([DOJO_WORDS, ENGINE_WORDS], 'es');
    const rows = (room: string, act: (s: Session, hero: Entity) => void) => {
      const registry = registryFor(DojoCartridge);
      registry.run(ROOMS[room]!.text, 'recipe');
      const session = new Session(DojoCartridge, { registry });
      session.step();
      const hero = [...session.world.entities.values()].find((e) => e.character?.player === 1) as Entity;
      act(session, hero);
      const shown = dojoHud({ world: session.world, hero, say, language: 'es' });
      session.world.dispose();
      return shown;
    };
    // Half its breath gone, under the water.
    expect(rows('pool', (_s, hero) => (hero.character!.breath = 10))).toEqual([{ label: 'Aliento', value: '▮▮▮▮▮▯▯▯▯▯' }]);
    // On the tower, its light full; nothing of breath on dry land.
    expect(rows('flight', () => {})).toEqual([{ label: 'Luz', value: '▮▮▮▮▮▮▮▮▮▮' }]);
    // In a room where it neither swims nor flies, neither.
    expect(rows('gym', () => {})).toEqual([]);
  });
});
