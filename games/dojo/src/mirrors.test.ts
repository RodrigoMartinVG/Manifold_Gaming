import { beforeAll, describe, expect, test } from 'vitest';
import { component, initPhysics } from '@manifold/core';
import { CRYSTAL, ROT, SHIELD, SHINE, type Crystal, type Rot } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { DojoCartridge } from './cartridge';
import { ROOMS } from './rooms';

beforeAll(initPhysics);

/** The mirrors, played: the knight on the mark in lane `x`, looking along −Z, its shield up for `steps` steps. */
function shineFrom(x: number, steps = 30) {
  const d = drive(DojoCartridge, ROOMS.mirrors!.text);
  d.session.registry.run(`dojo.goto ${x} 1 12`, 'console');
  for (let i = 0; i < 60; i++) d.step();
  for (let i = 0; i < steps; i++) d.step({ [SHINE]: true });
  const lit = [...d.world().entities.values()]
    .filter((e) => component<Crystal>(e, CRYSTAL)?.lit)
    .map((e) => e.name)
    .sort();
  return { ...d, lit };
}

/**
 * THE MIRRORS (the forest's F10a, decision 0032: a room for each mechanism, opened by its measure): the forest's shield
 * light (its F5) in the Dojo, each lane's crystal lit, or not, as its room says.
 */
describe('the mirrors (the forest’s F10a)', () => {
  test('its reach: crystals 10 and 13 m ahead light, and their lamps; one 16 m ahead does not', () => {
    for (const [x, name, lit] of [
      [-9, 'crystal_10', true],
      [-5, 'crystal_13', true],
      [-1, 'crystal_16', false],
    ] as const) {
      const s = shineFrom(x);
      expect(s.lit, name).toEqual(lit ? [name] : []);
      expect(s.named(name.replace('crystal', 'lamp')).lamp!.on).toBe(lit);
      s.world().dispose();
    }
  });

  test('a mirror sends the light to a crystal to the side; two take it round two corners (and only to their own)', () => {
    const one = shineFrom(5);
    expect(one.lit).toEqual(['crystal_mirror']);
    one.world().dispose();
    const two = shineFrom(12);
    expect(two.lit).toEqual(['crystal_periscope']);
    two.world().dispose();
  });

  test('the stone of the Rot, 6 m ahead, is purified under the light in two seconds', () => {
    const s = shineFrom(-13, 0);
    const rot = component<Rot>(s.named('rot'), ROT)!;
    expect(rot.purified).toBe(false);
    let steps = 0;
    while (!rot.purified && steps < 600) {
      s.step({ [SHINE]: true });
      steps++;
    }
    expect(steps / 60).toBeCloseTo(2, 1);
    s.world().dispose();
  });

  test('without `dojo.shield`, no light; with it, each player who joins holds one too', () => {
    const off = drive(DojoCartridge, 'seed 5\ndojo.level mirrors');
    off.session.registry.run('dojo.goto -9 1 12', 'console');
    for (let i = 0; i < 90; i++) off.step({ [SHINE]: true });
    expect(component<Crystal>(off.named('crystal_10'), CRYSTAL)!.lit).toBe(false);
    off.world().dispose();
    const on = drive(DojoCartridge, ROOMS.mirrors!.text);
    on.session.registry.run('players.join 2', 'console');
    for (let i = 0; i < 3; i++) on.step();
    const second = [...on.world().with('character')].find((e) => e.character.player === 2)!;
    expect(component(second, SHIELD)).toBeDefined();
    on.world().dispose();
  });
});
