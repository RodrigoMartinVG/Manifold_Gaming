import { describe, expect, test } from 'vitest';
import { facesOf, subtract, triangulate, type Face } from './faces';
import { readStructure } from './map';
import { meshNumbers, trianglesOf } from './mesh';

const read = (text: string) => readStructure(text.trim().split('\n'));

/** Every edge of a mesh and how many triangles have it; each used once each way when the mesh is closed and oriented. */
function edgeUses(faces: readonly Face[]) {
  const { triangles } = trianglesOf(faces);
  const uses = new Map<string, number>();
  for (const [a, b, c] of triangles)
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const)
      uses.set(`${p}>${q}`, (uses.get(`${p}>${q}`) ?? 0) + 1);
  return uses;
}
/** Whether a mesh is closed and oriented: every directed edge once, and its reverse once (no hole, no T, no flip). */
function closed(faces: readonly Face[]) {
  const uses = edgeUses(faces);
  const bad = [...uses].filter(([k, n]) => {
    const [p, q] = k.split('>');
    return n !== 1 || uses.get(`${q}>${p}`) !== 1;
  });
  return bad.length === 0;
}
const area = (faces: readonly Face[], kind: string) =>
  faces
    .filter((f) => f.kind === kind)
    .reduce((sum, f) => {
      // A flat polygon's area: half its Newell normal's length (the faces are flat).
      let [x, y, z] = [0, 0, 0];
      for (let i = 0; i < f.points.length; i++) {
        const a = f.points[i]!;
        const b = f.points[(i + 1) % f.points.length]!;
        x += (a[1] - b[1]) * (a[2] + b[2]);
        y += (a[2] - b[2]) * (a[0] + b[0]);
        z += (a[0] - b[0]) * (a[1] + b[1]);
      }
      return sum + Math.sqrt(x * x + y * y + z * z) / 2;
    }, 0);

describe('the architect: rooms of air and solids, one mesh (the shooter’s S1)', () => {
  test('a room alone is a closed box seen from inside: its floor, its ceiling, four walls, every normal toward its air', () => {
    const faces = facesOf(read('rect hall  0 4  0 0 10 6'));
    expect(faces.map((f) => f.kind).sort()).toEqual(['ceil', 'floor', 'wall', 'wall', 'wall', 'wall']);
    expect(area(faces, 'floor')).toBeCloseTo(60);
    expect(area(faces, 'wall')).toBeCloseTo(2 * (10 + 6) * 4);
    // Toward its air: from each face's first corner, a step along its normal is inside the room.
    for (const f of faces) {
      const [x, y, z] = f.points[0]!.map((v, k) => v + f.normal[k]! * 0.01);
      expect(x).toBeGreaterThan(-0.001);
      expect(x).toBeLessThan(10.001);
      expect(y).toBeGreaterThan(-0.001);
      expect(y).toBeLessThan(4.001);
      expect(z).toBeGreaterThan(-0.001);
      expect(z).toBeLessThan(6.001);
    }
    expect(closed(faces)).toBe(true);
  });

  test('two rooms side by side share their air: a step up shows a riser under it, a lower ceiling a lintel over it', () => {
    const faces = facesOf(read(['rect hall  0 6  0 0 10 10', 'rect hall_step  1 4  10 2 14 8'].join('\n')));
    // On the hall's east edge, where the step meets it (z 2 to 8): its riser 0 to 1, its lintel 4 to 6; the rest whole.
    const east = faces.filter((f) => f.owner === 'hall' && f.kind === 'wall' && f.normal[0] === -1);
    const spans = east.map((f) => {
      const ys = f.points.map((p) => p[1]);
      const zs = f.points.map((p) => p[2]);
      return [Math.min(...zs), Math.max(...zs), Math.min(...ys), Math.max(...ys)];
    });
    expect(spans).toContainEqual([2, 8, 0, 1]);
    expect(spans).toContainEqual([2, 8, 4, 6]);
    expect(spans).toContainEqual([0, 2, 0, 6]);
    expect(spans).toContainEqual([8, 10, 0, 6]);
    // The step has no wall where it meets the hall: its air is all within the hall's there.
    expect(faces.filter((f) => f.owner === 'hall_step' && f.kind === 'wall' && f.normal[0] === 1)).toEqual([]);
    expect(closed(faces)).toBe(true);
  });

  test('a window between two rooms: a sill and a lintel each side, and the whole stays closed', () => {
    const faces = facesOf(
      read(['rect west  0 5  0 0 10 10', 'rect window  1.2 2.4  10 4 10.4 6', 'rect east  0 5  10.4 0 20 10'].join('\n')),
    );
    expect(closed(faces)).toBe(true);
    const sill = faces.filter((f) => f.kind === 'wall' && f.points.every((p) => p[1] <= 1.2) && f.points.some((p) => p[2] === 4));
    expect(sill.length).toBeGreaterThan(0);
  });

  test('room over room: a hall under a gallery, matter between them (none is refused), each a closed box of its own', () => {
    expect(() => read(['rect hall  0 3  0 0 8 8', 'rect gallery  3 6  0 0 8 8'].join('\n'))).toThrow(/leave matter between them/);
    const faces = facesOf(read(['rect hall  0 3  0 0 8 8', 'rect gallery  3.3 6  0 0 8 8'].join('\n')));
    expect(faces.filter((f) => f.kind === 'ceil' && f.owner === 'hall').length).toBe(1);
    expect(faces.filter((f) => f.kind === 'floor' && f.owner === 'gallery').length).toBe(1);
    expect(closed(faces)).toBe(true);
  });

  test('stairs: steps of air between two floors, each riser at most the 0.35 m a character steps up, its last onto the landing', () => {
    const s = read(['rect low  0 6  0 0 6 6', 'stairs up  0 3 +3  6 1 12 5  11 +x', 'rect landing  3 6  12 0 18 6'].join('\n'));
    const steps = s.sectors.filter((r) => r.name.startsWith('up_'));
    expect(steps.length).toBe(11);
    const floors = [0, ...steps.map((r) => r.floor), 3];
    for (let i = 1; i < floors.length; i++) {
      expect(floors[i]! - floors[i - 1]!).toBeGreaterThan(0);
      expect(floors[i]! - floors[i - 1]!).toBeLessThanOrEqual(0.35);
    }
    expect(steps.every((r) => r.ceil === r.floor + 3)).toBe(true);
    expect(closed(facesOf(s))).toBe(true);
  });

  test('angled walls and a polygon’s corner on its neighbor’s edge: split there, so the mesh stays closed (no T)', () => {
    const faces = facesOf(
      read(
        [
          'sector octagon  0 6  4 0  8 0  12 4  12 8  8 12  4 12  0 8  0 4',
          // A passage meets the octagon's east edge in its middle: its corners lie on that edge, which is split there.
          'rect passage  0.5 3  12 5 16 7',
          'rect beyond  0 6  16 3 22 9',
        ].join('\n'),
      ),
    );
    expect(closed(faces)).toBe(true);
    expect(area(faces, 'floor')).toBeCloseTo(12 * 12 - 4 * 8 + 4 * 2 + 6 * 6);
  });

  test('under the sky: no ceiling; two open yards share all their air up to the taller one’s walls', () => {
    const faces = facesOf(read(['rect yard  0 10  0 0 20 20  sky', 'rect court  0 6  20 5 30 15  sky'].join('\n')));
    expect(faces.filter((f) => f.kind === 'ceil')).toEqual([]);
    // Nothing stands on their shared edge.
    expect(faces.filter((f) => f.kind === 'wall' && f.points.every((p) => p[0] === 20 && p[2] >= 5 && p[2] <= 15))).toEqual([]);
  });

  test('a door: no ceiling over its way (its leaf rises there), its lintels in the rooms; a lift: no floor (its platform is)', () => {
    const s = read(
      [
        'rect a  0 5  0 0 6 6',
        'door gate  0 3  6 2 6.4 4  signal gate_open  seconds 1.5',
        'rect b  0 5  6.4 0 12 6',
        'lift cage  0 4 8  12 1 15 5  signal cage_down',
        'rect top  4 8  15 0 21 6',
      ].join('\n'),
    );
    const gate = s.sectors.find((r) => r.name === 'gate')!;
    expect(gate.mover).toEqual({ kind: 'door', signal: 'gate_open', seconds: 1.5, surface: 'door' });
    const faces = facesOf(s);
    expect(faces.some((f) => f.owner === 'gate' && f.kind === 'ceil')).toBe(false);
    expect(faces.some((f) => f.owner === 'cage' && f.kind === 'floor')).toBe(false);
    // Over the doorway, room a's lintel from 3 to 5.
    expect(
      faces.some(
        (f) =>
          f.owner === 'a' &&
          f.kind === 'wall' &&
          f.points.every((p) => p[0] === 6 && p[1] >= 3) &&
          f.points.some((p) => p[1] === 5),
      ),
    ).toBe(true);
    // The shaft's wall under the upper room's floor, facing into the shaft: 0 to 4 on its east edge.
    expect(
      faces.some((f) => f.owner === 'cage' && f.kind === 'wall' && f.normal[0] === -1 && f.points.some((p) => p[1] === 4)),
    ).toBe(true);
  });

  test('solids: a block, a prism, a ramp; each closed from outside, a ramp’s top sloping up along it', () => {
    const s = read(
      [
        'rect hall  0 8  -10 -10 10 10',
        'block pier  0 1.2  -1 -4 1 4  surface metal  top grate',
        'solid pillar  0 8  5 5  6 5  6 6  5 6',
        'ramp bank  -8 -2 -6 4  0 1.5 +z',
      ].join('\n'),
    );
    const faces = facesOf(s);
    for (const name of ['pier', 'pillar', 'bank']) expect(closed(faces.filter((f) => f.owner === name))).toBe(true);
    const pierTop = faces.find((f) => f.owner === 'pier' && f.normal[1] === 1)!;
    expect(pierTop.surface).toBe('grate');
    const rampTop = faces.find((f) => f.owner === 'bank' && f.normal[1] > 0.5 && f.normal[1] < 1)!;
    expect(rampTop.normal[2]).toBeLessThan(0);
    expect(Math.max(...rampTop.points.map((p) => p[1]))).toBe(1.5);
  });

  test('what is read wrong is said, with its line', () => {
    expect(() => read('rect hall  0 4  0 0 0 6')).toThrow(/line 1 \(rect\): a rectangle has an area/);
    expect(() => read('rect hall  4 4  0 0 1 1')).toThrow(/ceiling \(4\) is not over its floor/);
    expect(() => read('sector bow  0 4  0 0  2 2  2 0  0 2')).toThrow(/not simple/);
    expect(() => read(['rect a  0 4  0 0 1 1', 'rect a  0 4  1 0 2 1'].join('\n'))).toThrow(/"a" is said twice/);
    expect(() => read('rect a  0 4  0 0 1 1  shiny')).toThrow(/"shiny" is not one of its options/);
    expect(() => read('cube a 1')).toThrow(/"cube" is not a structure's line/);
  });

  test('pieces of a span, and ears of a polygon with corners in a straight line (each a corner of its triangles)', () => {
    expect(subtract([0, 6], [[1, 4]])).toEqual([
      [0, 1],
      [4, 6],
    ]);
    expect(subtract([0, 6], [[-1, 9]])).toEqual([]);
    expect(subtract([0, 6], [])).toEqual([[0, 6]]);
    const square: [number, number, number][] = [
      [0, 0, 0],
      [0, 0, 2],
      [1, 0, 2],
      [2, 0, 2],
      [2, 0, 0],
    ];
    const t = triangulate(square, [0, 1, 0]);
    expect(t.length).toBe(3);
    expect(new Set(t.flat())).toEqual(new Set([0, 1, 2, 3, 4]));
  });

  test('the mesh’s numbers: its corners shared, then its triangles; the same lines, the same bits', () => {
    const lines = 'rect hall  0 4  0 0 10 6';
    const m = trianglesOf(facesOf(read(lines)));
    expect(m.corners.length).toBe(8);
    expect(m.triangles.length).toBe(12);
    const n = meshNumbers(m);
    expect([n[0], n[1]]).toEqual([8, 12]);
    expect(n.length).toBe(2 + 8 * 3 + 12 * 3);
    expect(meshNumbers(trianglesOf(facesOf(read(lines))))).toEqual(n);
  });
});

describe('the trims (the forge’s S2)', () => {
  test('a skirting at the foot of each wall that stands on its floor, a cornice under each ceiling; none on a riser, none under the sky', async () => {
    const { trimsOf } = await import('./trims');
    const s = read(['rect hall  0 4  0 0 10 6', 'rect step  0.25 4  10 2 12 4', 'rect yard  0 6  -10 0 0 6  sky'].join('\n'));
    const faces = facesOf(s);
    const trims = trimsOf(s, faces);
    // The hall's front faces (four a strip): skirtings along its walls on the floor, cornices under its ceiling.
    const fronts = trims.filter(
      (f) => f.owner === 'hall.trim' && f.normal[1] === 0 && Math.abs(f.points[0]![1] - f.points[2]![1]) > 0.1,
    );
    expect(fronts.some((f) => Math.min(...f.points.map((p) => p[1])) === 0)).toBe(true);
    expect(fronts.some((f) => Math.max(...f.points.map((p) => p[1])) === 4)).toBe(true);
    // The step's riser (0.25 m, the hall's lower wall there) has none; the yard, under the sky, no cornice.
    expect(trims.some((f) => f.owner === 'yard.trim' && Math.max(...f.points.map((p) => p[1])) === 6)).toBe(false);
    expect(trims.every((f) => f.surface === 'trim')).toBe(true);
  });
});
