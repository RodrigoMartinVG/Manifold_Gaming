import { beforeAll, describe, expect, test } from 'vitest';
import { approx, quat } from '@manifold/common';
import { levelOfWorld } from './building';
import { buildLevel, LEVEL_FORMAT, levelFromText, levelToText, LINES, pieceKind, pieceOf, type KitPieces } from './level';
import { initPhysics } from './physics';
import { addResourceMaker } from './resources';
import { World } from './world';

beforeAll(initPhysics);

const TEXT = `# Manifold level 1
# A comment: a whole line that starts with #.
title A small yard
spawn 0 1 6
facing 0 0 -1
box 0 0.5 -2   1 0.5 1   color #8a6a42
box -4 0.62 1.5  1 0.1 2.2  rotate x 18  color #6f6a62
sensor goal  0 1.8 -2  1 0.8 1
sensor fall  0 -6 0    60 3 60  rotate y 45
`;

describe('levels as data (stage 2a)', () => {
  test('a level is read from its text, and written back the same', () => {
    const level = levelFromText(TEXT);
    expect(level.title).toBe('A small yard');
    expect(level.spawn).toEqual([0, 1, 6]);
    expect(level.boxes).toHaveLength(2);
    expect(level.boxes[0]!.color).toBe(0x8a6a42);
    expect(level.boxes[1]!.turn).toEqual({ axis: 'x', degrees: 18 });
    expect(level.sensors.map((s) => s.kind)).toEqual(['goal', 'fall']);
    expect(levelFromText(levelToText(level))).toEqual(level);
  });

  test('a line that is not understood says which one, and why', () => {
    const bad = (line: string) => () => levelFromText(`# Manifold level 1\ntitle x\n${line}\n`);
    expect(bad('box 0 0 0  1 1')).toThrow(/line 3: a number is missing/);
    expect(bad('box 0 0 0  1 1 1  rotate w 10')).toThrow(/line 3: "w" is not an axis/);
    expect(bad('box 0 0 0  1 1 1  color red')).toThrow(/line 3: "red" is not a color/);
    expect(bad('sensor 0 0 0  1 1 1')).toThrow(/line 3: a zone needs what it is for/);
    expect(bad('tree 1 2 3')).toThrow(/line 3: "tree" is not understood/);
    expect(() => levelFromText('title x')).toThrow(/line 1: it must start with/);
    // (A format newer than the engine's: the next one, whichever that is.)
    expect(() => levelFromText(`# Manifold level ${LEVEL_FORMAT + 1}\n`)).toThrow(new RegExp(`format ${LEVEL_FORMAT + 1}`));
  });

  test('what the format does not say is an error too (closing phase 2: before, these were read)', () => {
    const bad = (lines: string) => () => levelFromText(`# Manifold level 1\ntitle x\n${lines}\n`);
    // A box of no size, or turned inside out.
    expect(bad('box 0 0 0  0 1 1')).toThrow(/line 3: a half size must be more than 0/);
    expect(bad('sensor goal 0 0 0  1 -1 1')).toThrow(/line 3: a half size must be more than 0/);
    // Twice on a line, or twice in a level: the first was silently lost.
    expect(bad('box 0 0 0  1 1 1  rotate x 10  rotate y 20')).toThrow(/line 3: "rotate" twice on one line/);
    expect(bad('spawn 0 1 0\nspawn 0 2 0')).toThrow(/line 4: "spawn" twice in a level \(the first, on line 3\)/);
    expect(bad('title y')).toThrow(/line 3: "title" twice/);
    // A direction that is none, and numbers that are not decimal.
    expect(bad('facing 0 0 0')).toThrow(/line 3: facing needs a direction/);
    expect(bad('box 0x10 0 0  1 1 1')).toThrow(/line 3: "0x10" is not a number/);
    expect(bad('box Infinity 0 0  1 1 1')).toThrow(/line 3: "Infinity" is not a number/);
    expect(() => levelFromText('# Manifold level 01\n')).toThrow(/line 1: it must start with/);
    // What a program writes is still read: an exponent, a sign.
    expect(levelFromText('# Manifold level 1\nbox 1e-7 +2 -.5  1 1 1\n').boxes[0]!.center).toEqual([1e-7, 2, -0.5]);
  });

  test('built into a world: its boxes as fixed bodies that are seen, its zones as sensors that are not', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText(TEXT));
    const entities = [...world.entities.values()];
    expect(entities.filter((e) => e.body?.type === 'fixed' && e.appearance)).toHaveLength(2);
    const zones = entities.filter((e) => e.sensor);
    expect(zones.map((z) => z.sensor!.kind)).toEqual(['goal', 'fall']);
    expect(zones.every((z) => !z.appearance && !z.body)).toBe(true);
    // The ramp's 18°, with our own sine and cosine: the numbers the course used to have by hand.
    const ramp = entities[1]!.transform!.rotation;
    expect(approx.angleBetween(ramp, [0.15643446504023087, 0, 0, 0.9876883405951378])).toBeLessThan(1e-12);
    world.dispose();
  });
});

describe('zones (stage 2a)', () => {
  test('a turned zone notices a body in its corner, where the same zone unturned would not reach (stage 2.5b)', () => {
    // A long thin zone (4 m by 0.5 m) turned 45° around y: its far corner is near (1.4, 0, 1.4).
    // A body there is inside it; the zone unturned only reaches 0.25 m along z. (First, the box along
    // the world's axes that holds the zone: it must hold all of it.)
    const world = new World({ seed: 1 });
    world.createEntity({
      transform: { position: [0, 1, 0], rotation: quat.fromDegrees([0, 1, 0], -45) },
      sensor: { kind: 'z', half: [2, 0.5, 0.25] },
    });
    const ball = world.createEntity({
      transform: { position: [1.3, 1, 1.3], rotation: quat.identity() },
      body: { type: 'kinematic', shape: { kind: 'ball', radius: 0.1 } },
    });
    world.step();
    expect(world.stepEvents).toContainEqual({ type: 'sensorEntered', sensor: 1, entity: ball.id });
    world.dispose();
  });

  test('a ball falling through a zone: it came in, and then it left, once each', () => {
    const world = new World({ seed: 1 });
    const zone = world.createEntity({
      transform: { position: [0, 3, 0], rotation: quat.identity() },
      sensor: { kind: 'z', half: [1, 0.5, 1] },
    });
    const ball = world.createEntity({
      transform: { position: [0, 6, 0], rotation: quat.identity() },
      body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.2 } },
    });
    const seen: string[] = [];
    for (let i = 0; i < 90; i++) {
      world.step();
      for (const ev of world.stepEvents)
        if (ev.type === 'sensorEntered' || ev.type === 'sensorLeft')
          seen.push(`${ev.type} ${ev.sensor} ${ev.entity} at ${world.tick}`);
    }
    expect(seen).toHaveLength(2);
    expect(seen[0]).toMatch(new RegExp(`^sensorEntered ${zone.id} ${ball.id} `));
    expect(seen[1]).toMatch(new RegExp(`^sensorLeft ${zone.id} ${ball.id} `));
    expect(zone.sensor!.inside).toEqual([]);
    world.dispose();
  });

  test('a turned zone notices by its own axes; and someone removed inside it simply is not there any more', () => {
    const world = new World({ seed: 1, gravity: { kind: 'uniform', vector: [0, 0, 0] } });
    // A thin, long zone along x, turned 45° around y: (1.4, 0, 1.4) is inside it, (2, 0, 0) is not.
    const zone = world.createEntity({
      transform: { position: [0, 0, 0], rotation: quat.fromDegrees([0, 1, 0], -45) },
      sensor: { kind: 'z', half: [3, 1, 0.3] },
    });
    const inside = world.createEntity({
      transform: { position: [1.4, 0, 1.4], rotation: quat.identity() },
      body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.1 } },
    });
    world.createEntity({
      transform: { position: [2, 0, 0], rotation: quat.identity() },
      body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.1 } },
    });
    world.step();
    expect(zone.sensor!.inside).toEqual([inside.id]);
    world.removeEntity(inside.id);
    world.step();
    expect(zone.sensor!.inside).toEqual([]);
    expect(world.stepEvents.filter((e) => e.type === 'sensorLeft')).toEqual([]);
    world.dispose();
  });

  test('a body asleep is read once when it falls asleep, and again when something wakes it (stage 2.5b)', () => {
    const world = new World({ seed: 1 });
    world.createEntity({
      transform: { position: [0, -0.5, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [10, 0.5, 10] } },
    });
    const cube = world.createEntity({
      transform: { position: [0, 0.6, 0], rotation: quat.identity() },
      body: { type: 'dynamic', shape: { kind: 'box', halfExtents: [0.25, 0.25, 0.25] } },
    });
    // Resting on the floor, it falls asleep: its velocities, read when it did, are exactly zero.
    for (let i = 0; i < 300; i++) world.step();
    expect(cube.body!.linearVelocity).toEqual([0, 0, 0]);
    const resting = [...cube.transform!.position];
    for (let i = 0; i < 30; i++) world.step();
    expect(cube.transform!.position).toEqual(resting);
    // Put up high, it wakes, falls, and its components follow it again.
    world.place(cube, [0, 5, 0]);
    for (let i = 0; i < 20; i++) world.step();
    expect(cube.transform!.position[1]).toBeLessThan(4.9);
    expect(cube.body!.linearVelocity[1]).toBeLessThan(-1);
    world.dispose();
  });

  test('placing an entity: it is there at once, stopped, without crossing what is in between', () => {
    const world = new World({ seed: 1 });
    const ball = world.createEntity({
      transform: { position: [0, 5, 0], rotation: quat.identity() },
      body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.2 } },
    });
    for (let i = 0; i < 30; i++) world.step();
    world.place(ball, [3, 8, -2]);
    expect(ball.transform!.position).toEqual([3, 8, -2]);
    expect(ball.body!.linearVelocity).toEqual([0, 0, 0]);
    world.step();
    expect(ball.transform!.position[0]).toBeCloseTo(3, 5);
    expect(ball.transform!.position[1]).toBeGreaterThan(7.9);
    world.dispose();
  });

  test('a character put just above the floor computes its next step from there, not from where it was: it does not sink', () => {
    const world = new World({ seed: 1 });
    world.createEntity({
      transform: { position: [0, -0.5, 0], rotation: quat.identity() },
      body: { type: 'fixed', shape: { kind: 'box', halfExtents: [30, 0.5, 30] } },
    });
    const hero = world.createEntity({
      transform: { position: [0, 3, 0], rotation: quat.identity() },
      body: { type: 'character', shape: { kind: 'capsule', halfHeight: 0.5, radius: 0.3 } },
      character: { player: 1 },
    });
    for (let i = 0; i < 180; i++) world.step();
    const resting = hero.transform!.position[1];
    // High in the air, falling, and then put 1 mm above where it rests.
    world.place(hero, [0, 10, 0]);
    for (let i = 0; i < 20; i++) world.step();
    world.place(hero, [5, resting + 0.001, 0]);
    // Measured: computed from the air, the first step took it 2.7 mm down (one step of gravity, through
    // the floor), and it came out 0.1 mm per step. Now it stays where it rests (±0.1 mm).
    for (let i = 0; i < 10; i++) {
      world.step();
      expect(hero.transform!.position[1], `step ${i + 1}`).toBeGreaterThan(resting - 0.0001);
    }
    world.dispose();
  });
});

describe('moving platforms (stage 2d)', () => {
  test('a box that moves or spins: read, written back the same, built as a kinematic body', () => {
    const text =
      '# Manifold level 1\ntitle P\nbox 0 0.15 0  1.5 0.15 1.5  move 4 0 0 2  color #8a6a42\nbox 5 0.2 0  1 0.2 1  spin y 90\n';
    const level = levelFromText(text);
    expect(level.boxes[0]!.move).toEqual({ by: [4, 0, 0], seconds: 2 });
    expect(level.boxes[1]!.spin).toEqual({ axis: 'y', degrees: 90 });
    expect(levelFromText(levelToText(level))).toEqual(level);
    expect(() => levelFromText('# Manifold level 1\nbox 0 0 0  1 1 1  move 1 0 0 0\n')).toThrow(
      /line 2: a movement takes some time/,
    );
    const world = new World({ seed: 1 });
    buildLevel(world, level);
    const [moving, spinning] = [...world.entities.values()];
    expect(moving!.body!.type).toBe('kinematic');
    expect(moving!.mover).toEqual({ from: [0, 0.15, 0], to: [4, 0.15, 0], seconds: 2 });
    expect(spinning!.spin!.angularVelocity[1]).toBeCloseTo(Math.PI / 2, 12);
    world.dispose();
  });

  test('it goes and comes back where it should, trip after trip, without drifting', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText('# Manifold level 1\nbox 0 0.15 0  1.5 0.15 1.5  move 4 0 0 2\n'));
    const platform = [...world.entities.values()][0]!;
    const at = (steps: number) => {
      for (let i = 0; i < steps; i++) world.step();
      return platform.transform!.position[0];
    };
    expect(at(120)).toBeCloseTo(4, 3); // there, after 2 s
    expect(at(120)).toBeCloseTo(0, 3); // and back, after 4 s
    expect(at(60 * 40)).toBeCloseTo(0, 3); // ten more round trips later, in the same place
    world.dispose();
  });
});

describe('the level format, version 2 (stage 3b)', () => {
  const V2 = `# Manifold level 2
title Everything format 2 says
spawn 0 1 6
facing 0 0 -1
material oil  friction 0.02  bounce 0  density 900  drag 0.4
box 0 -0.5 0  10 0.5 10  grid  name floor
box 0 0.1 -4  2 0.1 2  material ice  color #c8dde6  name rink
box 3 0.1 -4  1 0.1 1  material oil  hidden
box 0 1 -8  2 1 0.2  group 2 3  meets 1
sensor current  0 1 -12  4 1 2  flow 3 0 0  name stream
sensor fog  0 2 -20  4 2 4  rotate y 30  opacity 0.2  color 0.8 0.8 0.9
`;

  test('names, materials, how a box is drawn, its groups, and what a zone carries: read, and written back the same', () => {
    const level = levelFromText(V2);
    expect(level.materials).toEqual({ oil: { friction: 0.02, bounce: 0, density: 900, drag: 0.4 } });
    const [floor, rink, slick, wall] = level.boxes;
    expect([floor!.name, floor!.look]).toEqual(['floor', 'grid']);
    expect([rink!.name, rink!.material, rink!.color]).toEqual(['rink', 'ice', 0xc8dde6]);
    expect([slick!.material, slick!.look]).toEqual(['oil', 'hidden']);
    // Groups 2 and 3 (bits 1 and 2), meeting only group 1; a box that says nothing, all of them.
    expect(wall!.groups).toEqual({ member: 0b110, filter: 0b1 });
    expect(floor!.groups).toBeNull();
    const [stream, fog] = level.sensors;
    expect([stream!.name, stream!.params]).toEqual(['stream', { flow: [3, 0, 0] }]);
    // A parameter's name may be any word (a fog's `color` is three numbers: the format does not read it).
    expect(fog!.params).toEqual({ opacity: [0.2], color: [0.8, 0.8, 0.9] });
    expect(levelFromText(levelToText(level))).toEqual(level);
  });

  test('a level of format 1 is still read, as what it says; what only format 2 says is an error in it, with its line', () => {
    const level = levelFromText(TEXT);
    expect(level.boxes.map((b) => [b.name, b.look, b.material, b.groups])).toEqual([
      [null, 'solid', null, null],
      [null, 'solid', null, null],
    ]);
    expect(level.sensors[0]!.params).toEqual({});
    const v1 = (line: string) => () => levelFromText(`# Manifold level 1\ntitle x\n${line}\n`);
    expect(v1('box 0 0 0  1 1 1  name a')).toThrow(/line 3: "name" is format 2: this level says format 1/);
    expect(v1('box 0 0 0  1 1 1  material ice')).toThrow(/line 3: "material" is format 2/);
    expect(v1('box 0 0 0  1 1 1  grid')).toThrow(/line 3: "grid" is format 2/);
    expect(v1('material oil friction 0 bounce 0 density 1 drag 0')).toThrow(/line 3: "material" is format 2/);
    expect(v1('sensor current 0 0 0  1 1 1  flow 1 0 0')).toThrow(/line 3: "flow": a zone carries what it says from format 2 on/);
    expect(() => levelFromText(`# Manifold level ${LEVEL_FORMAT + 1}\n`)).toThrow(
      new RegExp(`line 1: a level of format ${LEVEL_FORMAT + 1}: this engine reads formats 1 to ${LEVEL_FORMAT}`),
    );
  });

  test('what format 2 does not allow says which line, and why', () => {
    const bad = (lines: string) => () => levelFromText(`# Manifold level 2\ntitle x\n${lines}\n`);
    // Materials: one the level does not have (declared below counts), the engine's again, incomplete, impossible.
    expect(bad('box 0 0 0  1 1 1  material lava')).toThrow(/line 3: no material "lava"/);
    expect(() =>
      levelFromText(`# Manifold level 2\nbox 0 0 0  1 1 1  material oil\nmaterial oil  friction 0 bounce 0 density 900 drag 0\n`),
    ).not.toThrow();
    expect(bad('material ice  friction 0 bounce 0 density 900 drag 0')).toThrow(/line 3: "ice" is the engine's/);
    expect(bad('material oil  friction 0.1 bounce 0')).toThrow(/line 3: a material needs its density, drag/);
    expect(bad('material oil  friction 0.1 bounce 2 density 1 drag 0')).toThrow(
      /line 3: the material "oil": its bounce goes from 0 to 1/,
    );
    expect(bad('material oil  friction 0.1 bounce 0 density 0 drag 0')).toThrow(/its density must be more than 0/);
    expect(bad('material oil  friction 0 bounce 0 density 1 drag 0\nmaterial oil  friction 0 bounce 0 density 1 drag 0')).toThrow(
      /line 4: the material "oil" twice \(the first, on line 3\)/,
    );
    // Names: one word, once in a level, for a box or a zone.
    expect(bad('box 0 0 0  1 1 1  name Door')).toThrow(/line 3: "Door" is not a name/);
    expect(bad('box 0 0 0  1 1 1  name door\nsensor goal 0 0 0  1 1 1  name door')).toThrow(
      /line 4: the name "door" twice in a level \(the first, on line 3\)/,
    );
    // How it is drawn: a grid or hidden, not both, and with no color of its own.
    expect(bad('box 0 0 0  1 1 1  grid hidden')).toThrow(/line 3: a box is drawn as a grid or not at all/);
    expect(bad('box 0 0 0  1 1 1  hidden  color #ffffff')).toThrow(/line 3: a hidden box has no color of its own/);
    // Groups: 1 to 16, each once, at least one.
    expect(bad('box 0 0 0  1 1 1  group 17')).toThrow(/line 3: 17 is not a collision group/);
    expect(bad('box 0 0 0  1 1 1  group 2 2')).toThrow(/line 3: the group 2 twice/);
    expect(bad('box 0 0 0  1 1 1  meets')).toThrow(/line 3: "meets" needs which groups/);
    // A zone's parameter: a word with its numbers, not one of the format's own words.
    expect(bad('sensor goal 0 0 0  1 1 1  flow')).toThrow(/line 3: "flow" needs its numbers/);
    expect(bad('sensor goal 0 0 0  1 1 1  material 1')).toThrow(/line 3: "material" is not something a zone carries/);
  });

  test("given the game's zones, a zone it does not have, or a parameter missing, extra or of another size, is an error with its line", () => {
    const zones = { goal: {}, current: { flow: 3 } };
    const read = (line: string) => () => levelFromText(`# Manifold level 2\n${line}\n`, { zones });
    expect(read('sensor current 0 0 0  1 1 1  flow 3 0 0')).not.toThrow();
    expect(read('sensor chekpoint 0 0 0  1 1 1')).toThrow(/line 2: "chekpoint" is not a zone of this game \(goal, current\)/);
    expect(read('sensor current 0 0 0  1 1 1')).toThrow(/line 2: a current needs its flow \(3 numbers\)/);
    expect(read('sensor current 0 0 0  1 1 1  flow 3 0')).toThrow(/line 2: "flow" takes 3 numbers/);
    expect(read('sensor current 0 0 0  1 1 1  flow 3 0 0  speed 2')).toThrow(/line 2: a current carries no "speed" \(flow\)/);
    expect(read('sensor goal 0 0 0  1 1 1  flow 3 0 0')).toThrow(/line 2: a goal carries no "flow" \(it carries nothing\)/);
  });

  test('built into a world: its materials, its names, its bodies made of them, drawn as they say, and its zones with what they carry', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText(V2));
    expect(world.materials.oil).toEqual({ friction: 0.02, bounce: 0, density: 900, drag: 0.4 });
    const floor = world.named('floor')!;
    expect(floor.appearance).toEqual({ shape: 'grid', size: [20, 1, 20], color: 0x262a33 });
    // Made of ice: its friction and bounce, ice's.
    const rink = world.named('rink')!;
    expect([rink.body!.material, rink.body!.friction, rink.body!.restitution]).toEqual(['ice', 0.05, 0.05]);
    // Hidden: a body, and nothing drawn.
    const slick = [...world.entities.values()].find((e) => e.body?.material === 'oil')!;
    expect([slick.body!.friction, slick.appearance]).toEqual([0.02, undefined]);
    expect([...world.entities.values()].find((e) => e.body?.groups)!.body!.groups).toEqual({ member: 0b110, filter: 0b1 });
    expect(world.named('stream')!.sensor!.params).toEqual({ flow: [3, 0, 0] });
    world.dispose();
  });
});

describe('the level format, version 3: signals and mechanisms (stage 3c)', () => {
  const V3 = `# Manifold level 3
title Signals
box 0 -0.5 0  10 0.5 10
box 3 1.1 -4  0.6 1.1 0.06  door -0.6 0 0 y 90 1 gate  color #8a6a42  name the_door
box -3 0.15 -4  1 0.15 1  lift 0 4 0 3 lift_up  name the_lift
sensor plate   -3 0.5 -1  1 0.5 1  name plate
sensor top     -3 4.5 -4  1 0.5 1  name top
sensor button  2 1 -2  0.5 1 0.5  name button
signal pressed  used button
signal gate     toggle pressed
signal called   zone plate
signal sent     zone top
signal lift_up  latch called sent
signal lights
signal dark     not lights
signal both     all gate lights
signal either   any gate lights
`;

  test('signals and the mechanisms that follow them: read, and written back the same', () => {
    const level = levelFromText(V3);
    expect(level.signals.map((g) => [g.name, g.op, g.reads.join(' ')])).toEqual([
      ['pressed', 'used', 'button'],
      ['gate', 'toggle', 'pressed'],
      ['called', 'zone', 'plate'],
      ['sent', 'zone', 'top'],
      ['lift_up', 'latch', 'called sent'],
      ['lights', 'input', ''],
      ['dark', 'not', 'lights'],
      ['both', 'all', 'gate lights'],
      ['either', 'any', 'gate lights'],
    ]);
    expect(level.boxes[1]!.door).toEqual({ hinge: [-0.6, 0, 0], turn: { axis: 'y', degrees: 90 }, seconds: 1, signal: 'gate' });
    expect(level.boxes[2]!.lift).toEqual({ by: [0, 4, 0], seconds: 3, signal: 'lift_up' });
    expect(levelFromText(levelToText(level))).toEqual(level);
  });

  test('what format 3 does not allow says which line, and why: a cycle cannot even be written', () => {
    const bad = (lines: string) => () =>
      levelFromText(`# Manifold level 3\nsensor plate 0 0 0  1 1 1  name plate\nsignal on zone plate\n${lines}\n`);
    // A signal reads only those declared above it: itself, or one below, is refused.
    expect(bad('signal a not a')).toThrow(/line 4: "a" is not a signal declared above/);
    expect(bad('signal a not b\nsignal b not a')).toThrow(/line 4: "b" is not a signal declared above/);
    expect(bad('signal a zone nowhere')).toThrow(/line 4: no zone named "nowhere"/);
    expect(bad('signal a latch on')).toThrow(/line 4: a latch reads 2/);
    expect(bad('signal a sometimes on')).toThrow(/line 4: "sometimes" is not what a signal can be/);
    expect(bad('signal on not on')).toThrow(/line 4: the signal "on" twice \(the first, on line 3\)/);
    // A mechanism follows a signal the level has, and moves one way only.
    expect(bad('box 0 0 0  1 1 1  lift 0 2 0 2 nothing')).toThrow(/line 4: no signal "nothing" in the level/);
    expect(bad('box 0 0 0  1 1 1  lift 0 2 0 0 on')).toThrow(/line 4: a mechanism takes some time/);
    expect(bad('box 0 0 0  1 1 1  lift 0 2 0 2 on  move 1 0 0 2')).toThrow(/line 4: a box moves one way: move and lift together/);
    // A level of format 2 does not know them.
    expect(() => levelFromText('# Manifold level 2\nsignal a\n')).toThrow(
      /line 2: "signal" is format 3: this level says format 2/,
    );
    expect(() => levelFromText('# Manifold level 2\nbox 0 0 0  1 1 1  door 0 0 0 y 90 1 a\n')).toThrow(
      /line 2: "door" is format 3/,
    );
  });

  test('built into a world: its signals in their order, its mechanisms kinematic, a door around its hinge in the world', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText(V3));
    expect(world.signals.map((g) => g.name)).toEqual([
      'pressed',
      'gate',
      'called',
      'sent',
      'lift_up',
      'lights',
      'dark',
      'both',
      'either',
    ]);
    const door = world.named('the_door')!;
    expect(door.body!.type).toBe('kinematic');
    expect(door.mechanism).toMatchObject({
      signal: 'gate',
      seconds: 1,
      door: { hinge: [2.4, 1.1, -4], axis: [0, 1, 0], degrees: 90 },
    });
    expect(world.named('the_lift')!.mechanism).toMatchObject({ signal: 'lift_up', lift: { by: [0, 4, 0] }, toward: 0, from: 0 });
    world.dispose();
  });
});

describe('the level format, version 4: the light (stage 3d)', () => {
  const V4 = `# Manifold level 4
title Dark
ambient 0.1
lamp 0 3 0  6 1  signal lights  name lamp
lamp 5 2 5  3 0.5
watcher 0 2 -10  20 90 0.3  rotate y 180  name eye
sensor fog  -5 1 0  1.5 1 1.5  opacity 2
signal lights
signal spotted  seen eye
`;

  test('the ambient, lamps, watchers, and what a watcher sees as a signal: read, and written back the same', () => {
    const level = levelFromText(V4);
    expect(level.ambient).toBe(0.1);
    expect(level.lamps).toEqual([
      { name: 'lamp', center: [0, 3, 0], radius: 6, intensity: 1, signal: 'lights', breaks: null, model: null },
      { name: null, center: [5, 2, 5], radius: 3, intensity: 0.5, signal: null, breaks: null, model: null },
    ]);
    expect(level.watchers).toEqual([
      { name: 'eye', center: [0, 2, -10], turn: { axis: 'y', degrees: 180 }, range: 20, degrees: 90, threshold: 0.3 },
    ]);
    expect(level.signals.at(-1)).toEqual({ name: 'spotted', op: 'seen', reads: ['eye'] });
    expect(levelFromText(levelToText(level))).toEqual(level);
  });

  test('what format 4 does not allow says which line, and why', () => {
    const bad = (lines: string) => () => levelFromText(`# Manifold level 4\n${lines}\n`);
    expect(bad('ambient -1')).toThrow(/line 2: the ambient light is 0 or more/);
    expect(bad('ambient 0.1\nambient 0.2')).toThrow(/line 3: "ambient" twice in a level \(the first, on line 2\)/);
    expect(bad('lamp 0 3 0  0 1')).toThrow(/line 2: a lamp's radius must be more than 0/);
    expect(bad('lamp 0 3 0  6 1  signal nothing')).toThrow(/line 2: no signal "nothing" in the level/);
    expect(bad('lamp 0 3 0  6 1  rotate y 90')).toThrow(
      /line 2: "rotate" is not understood here \(signal, name, breaks, model, affords\)/,
    );
    expect(bad('watcher 0 2 0  10 400 0.3')).toThrow(/line 2: a watcher's field of view is more than 0 degrees, and 360 at most/);
    expect(bad('signal spotted seen nobody')).toThrow(/line 2: no watcher named "nobody" in the level/);
    expect(() => levelFromText('# Manifold level 3\nlamp 0 3 0  6 1\n')).toThrow(
      /line 2: "lamp" is format 4: this level says format 3/,
    );
  });

  test('built into a world: its ambient, its lamps (drawn, and on unless they follow a signal), its watchers with their cone', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText(V4));
    expect(world.ambient).toBe(0.1);
    expect(world.named('lamp')!.lamp).toEqual({ radius: 6, intensity: 1, signal: 'lights', on: false });
    const eye = world.named('eye')!;
    // Half of 90°, 45°: its cosine, √2 / 2, with our own (the same bits everywhere).
    expect(eye.watcher!.cone).toBeCloseTo(Math.SQRT1_2, 15);
    expect(eye.watcher!.sees).toEqual([]);
    world.dispose();
  });
});

describe('format 10 (stage 5a): the sky', () => {
  test('its hour: read, written back the same, and kept by the world for the drawing (and given back as a level)', () => {
    const level = levelFromText('# Manifold level 10\ntitle Dusk\nambient 0.3\nsky 19.5\n');
    expect([level.ambient, level.sky]).toEqual([0.3, 19.5]);
    expect(levelToText(level)).toContain('\nambient 0.3\nsky 19.5\n');
    expect(levelFromText(levelToText(level))).toEqual(level);
    const world = new World({ seed: 1 });
    buildLevel(world, level);
    expect(world.origin!.sky).toBe(19.5);
    expect(levelOfWorld(world).sky).toBe(19.5);
    world.dispose();
  });

  test('without one, none: the world’s origin is as it was before format 10 (so are the hashes of the levels before it)', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText('# Manifold level 9\ntitle Day\n'));
    expect(Object.keys(world.origin!)).toEqual(['title', 'spawn', 'facing', 'ambient']);
    expect(levelOfWorld(world).sky).toBeNull();
    world.dispose();
  });

  test('what it does not allow says which line, and why', () => {
    const bad = (lines: string) => () => levelFromText(`# Manifold level 10\n${lines}\n`);
    expect(bad('sky 25')).toThrow(/line 2: the sky's hour is from 0 to 24/);
    expect(bad('sky -1')).toThrow(/line 2: the sky's hour is from 0 to 24/);
    expect(bad('sky 6\nsky 7')).toThrow(/line 3: "sky" twice in a level \(the first, on line 2\)/);
    expect(() => levelFromText('# Manifold level 9\nsky 19.5\n')).toThrow(/line 2: "sky" is format 10: this level says format 9/);
  });
});

describe('format 8 (stage 4d, decision 0024): routes, and what things are for', () => {
  const V8 = `# Manifold level 8
box 0 -0.5 0  6 0.5 6
box 2 0.5 0  1 0.5 0.2  affords cover  name wall
box 1 0.2 3  0.2 0.2 0.2  dynamic  affords throw kick
sensor goal  0 1 -4  1 1 1  affords weak
lamp 0 3 0  5 1  affords weak
watcher 0 2 4  8 60 0.4  affords cover
route rounds loop  -4 0 4  4 0 4  4 0 -4
route there  0 0 0  0 0 -3
`;

  test('read: a route’s name, round or not, its points; what each thing is for; and written back the same', () => {
    const level = levelFromText(V8);
    expect(level.routes).toEqual([
      {
        name: 'rounds',
        loop: true,
        points: [
          [-4, 0, 4],
          [4, 0, 4],
          [4, 0, -4],
        ],
      },
      {
        name: 'there',
        loop: false,
        points: [
          [0, 0, 0],
          [0, 0, -3],
        ],
      },
    ]);
    expect(level.boxes.map((b) => b.affords)).toEqual([undefined, ['cover'], ['throw', 'kick']]);
    expect(level.sensors[0]!.affords).toEqual(['weak']);
    expect(level.lamps[0]!.affords).toEqual(['weak']);
    expect(level.watchers[0]!.affords).toEqual(['cover']);
    expect(levelFromText(levelToText(level))).toEqual(level);
  });

  test('built: a route is an entity with its name and its points; what a thing is for, on its entity; written back from the world', () => {
    const world = new World({ seed: 1 });
    const level = levelFromText(V8);
    buildLevel(world, level);
    expect(world.named('rounds')!.route).toEqual({
      points: [
        [-4, 0, 4],
        [4, 0, 4],
        [4, 0, -4],
      ],
      loop: true,
    });
    expect(world.named('wall')!.affords).toEqual(['cover']);
    // Nothing said, nothing there.
    expect([...world.entities.values()].filter((e) => e.affords).length).toBe(5);
    const back = levelOfWorld(world);
    expect(back.routes).toEqual(level.routes);
    expect(levelFromText(levelToText(back)).boxes.map((b) => b.affords)).toEqual(level.boxes.map((b) => b.affords));
    world.dispose();
  });

  test('what it does not allow says which line, and why; a route, or what a thing is for, in a level of format 7', () => {
    const bad = (line: string) => () => levelFromText(`# Manifold level 8\nbox 0 -0.5 0  6 0.5 6\n${line}\n`);
    expect(bad('route a  0 0 0')).toThrow(/line 3: a route needs two points or more/);
    expect(bad('route a  0 0 0  1 1')).toThrow(/line 3: a route's points are three numbers each/);
    expect(bad('route a loop')).toThrow(/line 3: a route needs two points/);
    expect(bad('route A  0 0 0  1 0 0')).toThrow(/line 3: "A" is not a name/);
    expect(bad('box 0 0 0  1 1 1  affords')).toThrow(
      /line 3: "affords" needs what it is for \(cover, throw, kick, weak, or a game's own/,
    );
    expect(bad('box 0 0 0  1 1 1  affords cover cover')).toThrow(/line 3: "cover" twice/);
    expect(bad('box 0 0 0  1 1 1  affords fly')).toThrow(/"affords" needs what it is for/);
    // (Stage 5.5e) A game's own, with its owner, is understood; read back as it was written.
    const own = levelFromText('# Manifold level 8\nbox 0 0 0  1 1 1  affords cover forest.perch\n');
    expect(own.boxes[0]!.affords).toEqual(['cover', 'forest.perch']);
    expect(levelFromText(levelToText(own))).toEqual(own);
    const v7 = (line: string) => () => levelFromText(`# Manifold level 7\n${line}\n`);
    expect(v7('route a  0 0 0  1 0 0')).toThrow(/line 2: "route" is format 8/);
    expect(v7('box 0 0 0  1 1 1  affords cover')).toThrow(/line 2: "affords" is format 8/);
  });
});

describe('the story’s pieces (stage 4f, format 8): objectives that chain, short scenes', () => {
  const STORY = `# Manifold level 8
box 0 -0.5 0  6 0.5 6
sensor plate  3 0.5 0  0.5 0.5 0.5  name a
sensor plate  -3 0.5 0  0.5 0.5 0.5  name b
signal on_a  zone a
signal on_b  zone b
objective second when on_b say dojo.story.b
objective first when on_a say dojo.story.a then second
scene hello when on_a  master:dojo.story.hello  you:dojo.story.yes
`;

  test('read and written back the same; a scene’s lines, who says which key; what is wrong says its line', () => {
    const level = levelFromText(STORY);
    expect(level.objectives).toEqual([
      { name: 'second', when: 'on_b', say: 'dojo.story.b', then: null },
      { name: 'first', when: 'on_a', say: 'dojo.story.a', then: 'second' },
    ]);
    expect(level.scenes[0]!.lines).toEqual([
      { who: 'master', say: 'dojo.story.hello' },
      { who: 'you', say: 'dojo.story.yes' },
    ]);
    expect(levelFromText(levelToText(level))).toEqual(level);
    const bad = (line: string) => () => levelFromText(`${STORY}${line}\n`);
    expect(bad('objective third when nothing say dojo.x')).toThrow(/no signal "nothing"/);
    expect(bad('objective third when on_a say dojo.x then fourth')).toThrow(/no objective named "fourth"/);
    expect(bad('objective third on_a say dojo.x')).toThrow(/`when <signal>`/);
    expect(bad('scene bye when on_a master')).toThrow(/who:key/);
    expect(bad('scene bye when on_a')).toThrow(/a line at least/);
  });

  test('built and played: the first one nothing leads to is the one to do; done on its signal, the next; a scene plays once', () => {
    const world = new World({ seed: 1 });
    buildLevel(world, levelFromText(STORY));
    expect(world.named('first')!.objective!.state).toBe('active');
    expect(world.named('second')!.objective!.state).toBe('waiting');
    const ball = (at: [number, number, number]) =>
      world.createEntity({
        transform: { position: at, rotation: quat.identity() },
        body: { type: 'dynamic', shape: { kind: 'ball', radius: 0.2 } },
      });
    const events: string[] = [];
    const step = (n: number) => {
      for (let i = 0; i < n; i++) {
        world.step();
        for (const e of world.stepEvents) {
          if (e.type === 'objective') events.push(`${e.name} ${e.state}`);
          if (e.type === 'scene') events.push(`scene ${e.name} ${e.lines.length}`);
        }
      }
    };
    step(5);
    // Out of order: the second's plate first does nothing (it is not the one to do).
    ball([-3, 0.3, 0]);
    step(30);
    expect(events).toEqual([]);
    ball([3, 0.3, 0]);
    step(30);
    // The first is done and the second becomes the one to do; and it is already on: done the step after.
    expect(events).toEqual(['first done', 'second active', 'scene hello 2', 'second done']);
    step(60);
    expect(events.filter((e) => e.startsWith('scene'))).toHaveLength(1);
    world.dispose();
  });
});

describe('the level format, version 9: a game’s kit of pieces (stage 4.5e, decision 0026)', () => {
  // A kit of two pieces, as a game gives it: a wall with a doorway, and a ramp turned within its piece.
  const KIT = {
    door: {
      boxes: [
        { center: [-0.75, 1.5, 0] as [number, number, number], half: [0.25, 1.5, 0.15] as [number, number, number] },
        { center: [0.75, 1.5, 0] as [number, number, number], half: [0.25, 1.5, 0.15] as [number, number, number] },
        { center: [0, 2.6, 0] as [number, number, number], half: [0.5, 0.4, 0.15] as [number, number, number] },
      ],
      size: [2, 3, 0.3] as [number, number, number],
      model: 'kit.door',
    },
    ramp: {
      boxes: [
        {
          center: [0, 0.4, 0] as [number, number, number],
          half: [1, 0.1, 2] as [number, number, number],
          turn: { axis: 'x' as const, degrees: 14 },
        },
      ],
      size: [2, 1.2, 4] as [number, number, number],
      model: 'kit.ramp',
    },
  };
  const TEXT =
    '# Manifold level 9\nbox 0 -0.5 0  10 0.5 10\nkit door  0 0 -3  rotate y 90  name gate\nkit ramp  4 0 0  material wood\n';

  test('a kit line: which piece, where, turned, named; written back as it was read', () => {
    const level = levelFromText(TEXT, { kit: KIT });
    expect(level.kits).toEqual([
      { name: 'gate', piece: 'door', center: [0, 0, -3], turn: { axis: 'y', degrees: 90 }, material: null },
      { name: null, piece: 'ramp', center: [4, 0, 0], turn: null, material: 'wood' },
    ]);
    expect(levelFromText(levelToText(level), { kit: KIT })).toEqual(level);
  });

  test('a piece the game’s kit does not have is an error with its line; an older format, too', () => {
    expect(() => levelFromText('# Manifold level 9\nkit tower 0 0 0\n', { kit: KIT })).toThrow(
      /line 2.*not a piece of this game's kit/,
    );
    expect(() => levelFromText('# Manifold level 8\nkit door 0 0 0\n', { kit: KIT })).toThrow(/format 9/);
  });

  test('built: one body that never moves, the piece’s boxes as one compound (turned within it), drawn with its model; and back', () => {
    const world = new World({ seed: 1 });
    world.kit = KIT;
    buildLevel(world, levelFromText(TEXT, { kit: KIT }));
    const gate = world.named('gate')!;
    expect(gate.body!.type).toBe('fixed');
    expect(gate.body!.shape.kind).toBe('compound');
    expect(gate.body!.shape.kind === 'compound' && gate.body!.shape.parts).toHaveLength(3);
    expect(gate.appearance).toMatchObject({ model: 'kit.door' });
    const ramp = [...world.entities.values()].find((e) => e.appearance?.model === 'kit.ramp')!;
    const part =
      ramp.body!.shape.kind === 'compound' && typeof ramp.body!.shape.parts !== 'string' ? ramp.body!.shape.parts[0]! : null;
    expect(part?.rotation).toEqual(quat.fromDegrees([1, 0, 0], 14));
    expect(ramp.body!.material).toBe('wood');
    // A ray down onto the ramp's middle meets it turned: its normal leans 14° (cos 14° = 0.970).
    world.step();
    const hit = world.castRay([4, 3, 0], [0, -1, 0], 5)!;
    expect(hit.normal[1]).toBeCloseTo(Math.cos((14 * Math.PI) / 180), 3);
    // Written back as the level said it.
    expect(levelToText(levelOfWorld(world))).toBe(levelToText(levelFromText(TEXT, { kit: KIT })));
    world.dispose();
  });
});

/**
 * EACH KIND OF LINE IN ONE PLACE (stage 5.5e): `LINES` says, for each word, the format since which it is
 * read, how it is read, written and built, and (for what builds pieces) how one is made, moved, kept and
 * followed. Before, a kind was told apart in six places, and they had drifted: the list of kinds an
 * unknown line was told of had no `kit`, the words a line takes were said for some kinds and not others,
 * and a kit piece's material was not checked as a box's was.
 */
describe('the kinds of lines, each in one place (stage 5.5e)', () => {
  const KIT: KitPieces = {
    post: { boxes: [{ center: [0, 1, 0], half: [0.1, 1, 0.1] }], size: [0.2, 2, 0.2], model: 'test.post' },
  };
  /** (Format 11) A small terrain of the generator's. */
  const TERRAINS = { hills: { cells: 8, size: 16, seed: 1, octaves: [{ across: 8, height: 1 }] } };
  /** (Format 12) A toy library's structure: whatever its lines, one triangle, its front up. */
  addResourceMaker('toy.triangle', () => Float32Array.from([3, 1, -1, -30, -1, 1, -30, -1, 0, -30, 1, 0, 1, 2]));
  const EVERY = `# Manifold level ${LEVEL_FORMAT}
title Every  kind
spawn 0 1 0
facing 0 0 -1
ambient 0.5
sky 12
material oil  friction 0.02  bounce 0  density 900  drag 0.4
terrain hills  0 -20 0  name ground
structure toy.triangle  0 0 0  name hold
room one
end
box 0 -0.5 0  10 0.5 10  material oil  name floor
kit post  2 0 2  name post_a
map -5 0 -5  1 2  g goal
#.g
end
sensor goal  0 1 -3  1 1 1  name goal_a
lamp 0 3 0  5 1  name lamp_a
watcher 0 2 -8  10 60 0.4  name eye
signal on  zone goal_a
route rounds  0 0 0  1 0 0
objective win when on say test.win
scene hi when on  a:test.hi
`;

  test('a level with a line of every kind: read, written back the same, built, each piece kept as its own', () => {
    // Every kind the registry has is in it (a new kind without a line here fails this test).
    const words = new Set(
      EVERY.split('\n')
        .slice(1)
        .map((l) => l.split(/\s+/)[0]!)
        .filter((w) => w in LINES),
    );
    expect([...words].sort()).toEqual(Object.keys(LINES).sort());
    const level = levelFromText(EVERY, { kit: KIT, terrains: TERRAINS });
    // The title as written, its spaces too.
    expect(level.title).toBe('Every  kind');
    expect(levelFromText(levelToText(level), { kit: KIT, terrains: TERRAINS })).toEqual(level);
    const world = new World({ seed: 1 }).attach({ kit: KIT, terrains: TERRAINS });
    buildLevel(world, level);
    const kinds = new Set([...world.entities.values()].flatMap((e) => (e.source ? [pieceOf(e.source).word] : [])));
    expect([...kinds].sort()).toEqual(
      Object.keys(LINES)
        .filter((w) => pieceKind(w))
        .sort(),
    );
    // Written back from the world, read again: the same world.
    const again = new World({ seed: 1 }).attach({ kit: KIT, terrains: TERRAINS });
    buildLevel(again, levelFromText(levelToText(levelOfWorld(world)), { kit: KIT, terrains: TERRAINS }));
    expect(levelToText(levelOfWorld(again))).toBe(levelToText(levelOfWorld(world)));
    world.dispose();
    again.dispose();
  });

  test('a line of no kind is told every kind there is, the kit’s too', () => {
    const wrong = () => levelFromText(`# Manifold level ${LEVEL_FORMAT}\nriver 0 0 0`);
    expect(wrong).toThrow(`"river" is not understood (${Object.keys(LINES).join(', ')})`);
    expect(wrong).toThrow(/ kit,/);
  });

  test('a word a line does not take: it is told the words it takes, for every kind', () => {
    const lines: [string, string][] = [
      ['box 0 0 0  1 1 1  colour #ffffff', 'color'],
      ['lamp 0 3 0  5 1  colour #ffffff', 'signal'],
      ['watcher 0 2 0  10 60 0.4  colour #ffffff', 'rotate'],
      ['kit post  0 0 0  colour #ffffff', 'material'],
    ];
    for (const [line, takes] of lines)
      expect(() => levelFromText(`# Manifold level ${LEVEL_FORMAT}\n${line}`, { kit: KIT }), line).toThrow(
        new RegExp(`"colour" is not understood here \\(.*\\b${takes}\\b.*\\)`),
      );
  });

  test('a kit piece’s material is checked as a box’s', () => {
    for (const line of ['box 0 0 0  1 1 1  material Oil', 'kit post  0 0 0  material Oil'])
      expect(() => levelFromText(`# Manifold level ${LEVEL_FORMAT}\n${line}`, { kit: KIT }), line).toThrow(
        `level, line 2: "Oil" is not a material's name`,
      );
  });
});
