import { beforeAll, describe, expect, test } from 'vitest';
import { component, initPhysics } from '@manifold/core';
import { MOTH, NEST, ROT, SHINE, type Rot } from '@manifold/forest';
import { drive } from '@manifold/shell/drive';
import { NIGHT_CARTRIDGE } from './cartridge';
import { beaconLit, knight, LIGHT, nestsLeft, shieldOfKnight } from './rules';

beforeAll(initPhysics);

const level = (id: string) => drive(NIGHT_CARTRIDGE, `night.level ${id}`, { think: true });

/** THE NIGHT'S RULES (the forest's F7): nests from what the level says, stings, beacons as checkpoints, a region taken back. */
describe('the night’s rules (the forest’s F7)', () => {
  test('what affords a nest is one: three times a stone’s Rot, and its moths come out', () => {
    const d = level('bridge');
    const nest = d.named('nest');
    expect(component(nest, NEST)).toBeDefined();
    expect(component<Rot>(nest, ROT)!.amount).toBe(3);
    for (let i = 0; i < 200; i++) d.step({});
    expect([...d.world().entities.values()].filter((e) => component(e, MOTH)).length).toBeGreaterThan(1);
    d.world().dispose();
  });

  test('a moth’s sting takes light; with less than a sting left the knight is dimmed, back at its last beacon', () => {
    const d = level('bridge');
    // Beside the nest, its light up: they come.
    d.world().place(d.me(), [-12, 9, -8]);
    const shield = () => shieldOfKnight(d.me())!;
    for (let i = 0; i < 900 && shield().light >= 100 - LIGHT.sting + 1e-9; i++) d.step({});
    expect(shield().light).toBeLessThan(100);
    shield().light = LIGHT.sting - 1;
    for (let i = 0; i < 900 && knight(d.me())!.dimmed === 0; i++) d.step({});
    expect(knight(d.me())!.dimmed).toBe(1);
    expect(Math.hypot(d.at()[0] - 20, d.at()[2] - 30)).toBeLessThan(0.5);
    d.world().dispose();
  });

  test('a beacon lit is where the knight comes back to; the region is taken back once its nests are clean and its beacons lit', () => {
    const d = level('bridge');
    const beacon = d.named('beacon_1');
    d.world().place(d.me(), [8, 9, -6]);
    for (let i = 0; i < 30; i++) d.step({ face: [0, 0, -1] });
    for (let i = 0; i < 120 && !beaconLit(d.world(), beacon); i++) d.step({ face: [0, 0, -1], [SHINE]: true, pitch: 0.05 });
    expect(beaconLit(d.world(), beacon)).toBe(true);
    d.step({});
    expect(knight(d.me())!.checkpoint[2]).toBeLessThan(-10);
    expect(knight(d.me())!.finish).toBe(-1);
    // The nest cleaned: taken back.
    const r = component<Rot>(d.named('nest'), ROT)!;
    [r.amount, r.purified] = [0, true];
    d.step({});
    expect(nestsLeft(d.world())).toBe(0);
    expect(knight(d.me())!.finish).toBeGreaterThan(0);
    d.world().dispose();
  });
});
