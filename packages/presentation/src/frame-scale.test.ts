import { describe, expect, test } from 'vitest';
import type { Entity } from '@manifold/core';
import { frameScale } from './camera';

const body = (shape: object) => ({ body: { type: 'character', shape } }) as unknown as Entity;

/** HOW BIG A BODY IS FRAMED (the forest's F9, decision 0037; the F1 audit's camera): by its height, never too small. */
describe('the camera frames a body by its height (the forest’s F9)', () => {
  test('the mannequin as ever; a stag a little farther; a fairy closer, never under 0.6 of the mannequin’s', () => {
    expect(frameScale(body({ kind: 'capsule', halfHeight: 0.5, radius: 0.3 }))).toBe(1);
    expect(frameScale(body({ kind: 'capsule', halfHeight: 0.3, radius: 0.55 }))).toBeCloseTo(1.7 / 1.6, 9);
    expect(frameScale(body({ kind: 'capsule', halfHeight: 0.15, radius: 0.15 }))).toBe(0.6);
    expect(frameScale(undefined)).toBe(1);
  });
});
