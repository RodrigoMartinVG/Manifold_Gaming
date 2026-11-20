import { beforeAll, describe, expect, test } from 'vitest';
import { component, initPhysics } from '@manifold/core';
import { ROT, SHINE, type Rot } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { SPRING_CARTRIDGE } from './cartridge';
import { knight, LIGHT, shieldOfKnight } from './rules';

beforeAll(initPhysics);

const level = (id: string) => drive(SPRING_CARTRIDGE, `spring.level ${id}`, { think: true });

/** THE SPRING'S RULES (the forest's F5d): the light as life, the bites, the wells, the veils. */
describe('the spring’s rules (the forest’s F5d)', () => {
  test('the light comes back while the shield is down, and is spent while it is up', () => {
    const d = level('light');
    const shield = () => shieldOfKnight(d.me())!;
    // (It starts in a well, which fills it on the first steps.)
    for (let i = 0; i < 10; i++) d.step({});
    shield().light = 50;
    for (let i = 0; i < 60; i++) d.step({});
    expect(shield().light).toBeCloseTo(50 + LIGHT.refill, 6);
    for (let i = 0; i < 60; i++) d.step({ [SHINE]: true });
    expect(shield().light).toBeCloseTo(50 + LIGHT.refill - LIGHT.drain, 6);
    d.world().dispose();
  });

  test('a bite takes light; one with less left than a bite dims the knight, back at its well, its light full', () => {
    const d = level('light');
    const run = () => knight(d.me())!;
    const shield = () => shieldOfKnight(d.me())!;
    // Beside the wolf inside the mouth: it comes, and bites.
    d.world().place(d.me(), [166.5, 12, -35]);
    for (let i = 0; i < 240 && run().bitten === 0; i++) d.step({});
    expect(run().bitten).toBe(1);
    expect(run().dimmed).toBe(0);
    expect(shield().light).toBeLessThan(LIGHT.most - LIGHT.bite + 1);
    shield().light = LIGHT.bite - 1;
    for (let i = 0; i < 240 && run().dimmed === 0; i++) d.step({});
    expect(run().dimmed).toBe(1);
    expect(shield().light).toBeGreaterThan(LIGHT.most - 1);
    // (Its last well: where the first half starts, below the spring.)
    expect(Math.hypot(d.at()[0] + 8, d.at()[2] + 140)).toBeLessThan(0.5);
    d.world().dispose();
  });

  test('a well fills the shield and is where the knight comes back', () => {
    const d = level('light');
    shieldOfKnight(d.me())!.light = 20;
    d.world().place(d.me(), [166, 12, -30]);
    for (let i = 0; i < 5; i++) d.step({});
    expect(shieldOfKnight(d.me())!.light).toBeGreaterThan(LIGHT.most - 1);
    expect(knight(d.me())!.checkpoint).toEqual([166, 12, -30]);
    d.world().dispose();
  });

  test('(the forest’s F10d) the spring is a well in the middle of the first half: it fills the shield, and the level goes on', () => {
    const d = level('light');
    shieldOfKnight(d.me())!.light = 20;
    d.world().place(d.me(), [0, 13, -165]);
    for (let i = 0; i < 30; i++) d.step({});
    expect(shieldOfKnight(d.me())!.light).toBeGreaterThan(LIGHT.most - 1);
    expect(knight(d.me())!.checkpoint).toEqual([0, 12.5, -165]);
    expect(knight(d.me())!.finish).toBe(-1);
    d.world().dispose();
  });

  test('a veil of the Rot, purified, is gone: the way it closed is open', () => {
    const d = level('light');
    const veil = d.named('veil');
    const r = component<Rot>(veil, ROT)!;
    d.step({});
    expect(d.world().entities.has(veil.id)).toBe(true);
    [r.amount, r.purified] = [0, true];
    d.step({});
    expect(d.world().entities.has(veil.id)).toBe(false);
    d.world().dispose();
  });
});
