import { describe, expect, test } from 'vitest';
import type { Vec3 } from '@manifold/common';
import { facesOf } from './faces';
import { bakeLight, frameOf, hemisphere, layoutLight, lightUv, Rays } from './light';
import { readStructure } from './map';

const read = (text: string) => readStructure(text.trim().split('\n'));

/** The light at a world point of one face (the texel its point falls in). */
function lightAt(baked: ReturnType<typeof bakeLight>, faces: ReturnType<typeof facesOf>, face: number, p: Vec3) {
  const chart = baked.layout.charts[face]!;
  const [u, v] = lightUv(baked.layout, chart, p);
  const x = Math.floor(u * baked.layout.width);
  const y = Math.floor(v * baked.layout.height);
  const t = (y * baked.layout.width + x) * 4;
  void faces;
  return [baked.light[t]!, baked.light[t + 1]!, baked.light[t + 2]!];
}
const sum = (c: number[]) => c[0]! + c[1]! + c[2]!;

/** LIGHT THAT STAYS (the forge's S2): the atlas, the rays, and the light each face's texels get. */
describe('light that stays (the forge’s S2)', () => {
  test('a face’s frame: a floor along +x and up −z, a wall along it to the right and up, each a right-handed frame with its normal', () => {
    const clean = (v: Vec3) => v.map((x) => x + 0);
    const floor = frameOf([0, 1, 0]);
    expect([clean(floor.t), clean(floor.b)]).toEqual([
      [1, 0, 0],
      [0, 0, -1],
    ]);
    const wall = frameOf([0, 0, 1]);
    expect(clean(wall.t)).toEqual([1, 0, 0]);
    expect(clean(wall.b.map((v) => Math.round(v)) as Vec3)).toEqual([0, 1, 0]);
  });

  test('the atlas: every face a patch of its own, none overlapping, inside the atlas, a texel round each', () => {
    const faces = facesOf(read(['rect hall  0 4  0 0 10 6', 'rect side  0 3  10 1 14 5'].join('\n')));
    const layout = layoutLight(faces, 0.25, 256);
    for (const c of layout.charts) {
      expect(c.x + c.w).toBeLessThanOrEqual(layout.width);
      expect(c.y + c.h).toBeLessThanOrEqual(layout.height);
    }
    for (const a of layout.charts)
      for (const b of layout.charts)
        if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    // The hall's floor, 10 × 6 m: 40 × 24 texels and one round.
    const floor = layout.charts[faces.findIndex((f) => f.owner === 'hall' && f.kind === 'floor')]!;
    expect([floor.w, floor.h]).toEqual([42, 26]);
  });

  test('rays through a mesh: met by a wall, not past its end; the half sphere’s directions all up, spread', () => {
    const rays = new Rays([
      [
        [0, 0, -1],
        [0, 0, 1],
        [0, 2, 0],
      ],
    ]);
    expect(rays.blocked([-1, 0.5, 0], [1, 0, 0], 5)).toBe(true);
    expect(rays.blocked([-1, 0.5, 0], [1, 0, 0], 0.5)).toBe(false);
    expect(rays.blocked([-1, 3, 0], [1, 0, 0], 5)).toBe(false);
    const dirs = hemisphere(16);
    expect(dirs.every((d) => d[2] > 0 && Math.abs(Math.hypot(...d) - 1) < 1e-9)).toBe(true);
  });

  test('a lamp lights the floor under it more than the far corner, and a wall between keeps its light off (a shadow)', () => {
    const s = read(['rect hall  0 4  0 0 20 10', 'block screen  0 3  9.8 0 10.2 7'].join('\n'));
    const faces = facesOf(s);
    const baked = bakeLight(s, faces, [{ at: [5, 3, 5], radius: 30, color: [10, 10, 10] }], { sun: null, fill: null });
    const floor = faces.findIndex((f) => f.kind === 'floor');
    const under = sum(lightAt(baked, faces, floor, [5, 0, 5]));
    const far = sum(lightAt(baked, faces, floor, [9, 0, 9.5]));
    const behind = sum(lightAt(baked, faces, floor, [12, 0, 3]));
    expect(under).toBeGreaterThan(far);
    // Behind the screen (x 12, z 3: the lamp's light crosses it), only the room's glow and what its faces send back:
    // less than half of what the same point gets with no screen.
    const open = read('rect hall  0 4  0 0 20 10');
    const openFaces = facesOf(open);
    const unscreened = bakeLight(open, openFaces, [{ at: [5, 3, 5], radius: 30, color: [10, 10, 10] }], {
      sun: null,
      fill: null,
    });
    const there = sum(
      lightAt(
        unscreened,
        openFaces,
        openFaces.findIndex((f) => f.kind === 'floor'),
        [12, 0, 3],
      ),
    );
    expect(behind).toBeLessThan(there / 2);
    expect(baked.rays).toBeGreaterThan(0);
  });

  test('under the sky the fill reaches the floor; in a room beside, with a ceiling, it does not', () => {
    const s = read(['rect yard  0 6  0 0 10 10  sky', 'rect room  0 3  10 0 20 10'].join('\n'));
    const faces = facesOf(s);
    const sky = { sun: null, fill: { sky: [1, 1, 1] as Vec3, ground: [0.2, 0.2, 0.2] as Vec3 } };
    const baked = bakeLight(s, faces, [], sky);
    const yard = sum(
      lightAt(
        baked,
        faces,
        faces.findIndex((f) => f.owner === 'yard' && f.kind === 'floor'),
        [5, 0, 5],
      ),
    );
    const room = sum(
      lightAt(
        baked,
        faces,
        faces.findIndex((f) => f.owner === 'room' && f.kind === 'floor'),
        [17, 0, 5],
      ),
    );
    expect(yard).toBeGreaterThan(1);
    expect(room).toBeLessThan(yard / 4);
  });

  test('the corners’ shade: a floor at a wall’s foot gets less of its room’s glow than the floor in the middle', () => {
    const s = read('rect hall  0 4  0 0 10 10  light 0.5');
    const faces = facesOf(s);
    const baked = bakeLight(s, faces, [], { sun: null, fill: null });
    const floor = faces.findIndex((f) => f.kind === 'floor');
    const middle = sum(lightAt(baked, faces, floor, [5, 0, 5]));
    const corner = sum(lightAt(baked, faces, floor, [0.1, 0, 0.1]));
    expect(corner).toBeLessThan(middle * 0.85);
    expect(middle).toBeCloseTo(1.5, 1);
  });
});
