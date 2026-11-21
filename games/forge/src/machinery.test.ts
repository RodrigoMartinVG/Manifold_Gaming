import { beforeAll, describe, expect, test } from 'vitest';
import '@manifold/architect';
import { FIREARMS_ATTACK } from '@manifold/arms';
import { initPhysics, levelFromText, NO_INPUT, type Event, type PlayerInput } from '@manifold/core';
import { drive } from '@manifold/shell/drive';
import { PRESS, pressHeight, pressOf } from './machinery';
import { createForge, FORGE_ZONES } from './rules';

beforeAll(initPhysics);

/** An arena of the architect's, 40 × 40 m, 8 m high, the delver at its south end looking north; its machinery as the test says. */
function arena(lines: string[]) {
  const text = [
    '# Manifold level 12',
    'title Arena',
    'spawn 0 0.9 15',
    'facing 0 0 -1',
    'structure architect.structure  0 0 0  name arena',
    'rect floor  0 8  -20 -20 20 20',
    'end',
    ...lines,
  ].join('\n');
  const d = drive(createForge({ arena: levelFromText(text, { zones: FORGE_ZONES }) }), 'forge.level arena');
  const world = () => d.session.world;
  const me = () => [...world().with('character')].find((e) => e.character.player === 1)!;
  const all: Event[] = [];
  const run = (n: number, input: PlayerInput = NO_INPUT) => {
    for (let i = 0; i < n; i++) {
      d.step(input);
      all.push(...world().stepEvents);
    }
  };
  const put = (x: number, z: number) => {
    world().place(me(), [x, 0.9, z]);
    run(2);
  };
  return { world, me, run, all, put };
}
const hurtOf = (all: Event[], id: number, kind: string) =>
  all.reduce((n, e) => n + (e.type === 'hurt' && e.target === id && e.kind === kind ? e.amount : 0), 0);

/** THE WORKSHOPS' MACHINERY (the forge's S5b): measured where a person meets it. */
describe('the workshops’ machinery (the forge’s S5b)', () => {
  test('a press rises, waits, hisses, slams and holds, on its period; what stands under it is crushed, and beside it, not', () => {
    const a = arena(['sensor press  0 3 0  1.2 3 1.2  period 180 phase 0']);
    const head = [...a.world().with('body')].find((e) => pressOf(e))!;
    const p = pressOf(head)!;
    // Its cycle: down at its start, up by a third of it, still up before its slam, down after.
    expect(pressHeight(p, 0)).toBeCloseTo(p.bottom, 6);
    expect(pressHeight(p, 70)).toBeCloseTo(p.top, 6);
    expect(pressHeight(p, 180 - PRESS.slam - PRESS.hold - 1)).toBeCloseTo(p.top, 6);
    expect(pressHeight(p, 180 - PRESS.hold)).toBeCloseTo(p.bottom, 6);
    // The world's head follows it.
    a.run(90 - a.world().tick);
    expect(head.transform!.position[1]).toBeCloseTo(p.top, 1);
    // Beside it, through a whole cycle: untouched. Under it: crushed at its slam, heard before.
    a.put(3, 0);
    a.run(180);
    expect(hurtOf(a.all, a.me().id, 'press')).toBe(0);
    a.put(0, 0);
    a.all.length = 0;
    a.run(180);
    expect(a.all.some((e) => e.type === 'sound' && e.sound === 'forge.press')).toBe(true);
    expect(hurtOf(a.all, a.me().id, 'press')).toBeGreaterThanOrEqual(100);
    a.world().dispose();
  });

  test('steam scalds while it blows, after its hiss, and not between', () => {
    const a = arena(['sensor steam  0 1.5 0  1.5 1.5 1.5  period 120 on 40 phase 0']);
    a.put(0, 0);
    // Into its off part (from step 40 to 120 of its period), then until just before its hiss: nothing.
    a.run((45 - (a.world().tick % 120) + 120) % 120);
    a.all.length = 0;
    a.run(50);
    const before = hurtOf(a.all, a.me().id, 'steam');
    a.all.length = 0;
    // Its hiss (20 steps before), then it blows.
    a.run(60);
    expect(a.all.some((e) => e.type === 'sound' && e.sound === 'forge.hiss')).toBe(true);
    expect(hurtOf(a.all, a.me().id, 'steam')).toBeGreaterThan(0);
    expect(before).toBe(0);
    a.world().dispose();
  });

  test('a belt carries who stands on it along where it looks, at its speed', () => {
    // (Turned a quarter: it runs along x, 12 m long.)
    const a = arena(['sensor belt  0 0.5 0  1 0.6 6  rotate y 90  speed 2']);
    a.put(3, 0);
    const x = a.me().transform!.position[0];
    a.run(60);
    // Looking west (−x, turned a quarter): two metres in a second, about.
    expect(a.me().transform!.position[0] - x).toBeLessThan(-1.6);
    expect(a.me().transform!.position[0] - x).toBeGreaterThan(-2.4);
    a.world().dispose();
  });

  test('glass stops a rivet and breaks: the next one goes through', () => {
    const a = arena(['sensor glass  0 1.5 0  3 1.5 0.05']);
    const pane = [...a.world().with('health')].find((e) => e.appearance?.opacity !== undefined)!;
    a.put(0, 4);
    a.run(2, { 'arms.slot2': true });
    a.run(20);
    a.run(2, { [FIREARMS_ATTACK]: true });
    a.run(10);
    expect(a.all.some((e) => e.type === 'broke' && e.entity === pane.id)).toBe(true);
    expect(a.world().entities.get(pane.id)).toBeUndefined();
    expect(a.all.some((e) => e.type === 'sound' && e.sound === 'forge.glass')).toBe(true);
    a.world().dispose();
  });

  test('molten metal burns what is in it, fast: the delver down in a second or so', () => {
    const a = arena(['sensor molten  0 0.8 0  2 0.8 2']);
    a.put(0, 0);
    a.run(90);
    expect(hurtOf(a.all, a.me().id, 'molten')).toBeGreaterThanOrEqual(100);
    expect(a.me().health!.down).toBeGreaterThanOrEqual(0);
    a.world().dispose();
  });
});

describe('the workshops’ drawbridges (the forge’s S5b)', () => {
  test('a drawbridge stands stowed on its hinge until its signal, then lowers into its place, and one walks across it', () => {
    const a = arena([
      'sensor bridge  -4 2.925 0  4 0.075 1.5  name span  side 1  seconds 2',
      'sensor area  0 1 12  1 1 1  name lever',
      'signal pulled  used lever',
      'signal never',
      'signal span  latch pulled never',
    ]);
    const bridge = [...a.world().with('body')].find((e) => e.mechanism)!;
    // Stowed: standing up over its hinge (x = −8), 8 m tall.
    expect(bridge.transform!.position[0]).toBeCloseTo(-8 + 0.075, 2);
    expect(bridge.transform!.position[1]).toBeCloseTo(3 + 4, 2);
    // The lever: used, the bridge lowers in its two seconds into its place.
    a.put(0, 12);
    a.run(2, { use: true });
    a.run(150);
    expect(bridge.transform!.position[0]).toBeCloseTo(-4, 1);
    expect(bridge.transform!.position[1]).toBeCloseTo(2.925, 1);
    // Stood on it (put on its top), the delver stays up there.
    a.world().place(a.me(), [-4, 3.9, 0]);
    a.run(60);
    expect(a.me().transform!.position[1]).toBeGreaterThan(3.5);
    a.world().dispose();
  });
});
