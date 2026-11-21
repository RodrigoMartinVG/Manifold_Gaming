import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { bakedLightsChunk, bakedMask } from './shaders';

/**
 * LIGHT THAT STAYS (the forge's S2): a material whose still light is its light map keeps, of three's lights, only what
 * its mask lets through. Three's chunk is changed by finding five lines in it; another three without them is said at
 * once, here, not as a level drawn twice as bright.
 */
describe('light that stays: three’s lights, masked (the forge’s S2)', () => {
  test('three’s lights’ chunk takes the five masks: each point light’s, the sun’s, the ambient’s, the probes’, the fill’s', () => {
    const chunk = bakedLightsChunk(THREE.ShaderChunk.lights_fragment_begin);
    expect(chunk).toContain('directLight.color *= mgDynamic[ i ];');
    expect(chunk).toContain('directLight.color *= mgSun;');
    expect(chunk).toContain('vec3 irradiance = mgSky * getAmbientLightIrradiance( ambientLightColor );');
    expect(chunk).toContain('irradiance += mgSky * getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );');
    // Inside the point lights' loop (unrolled by three: `[ i ]` becomes each light's number).
    const loop = chunk.slice(chunk.indexOf('for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ )'));
    expect(loop.indexOf('mgDynamic[ i ]')).toBeLessThan(loop.indexOf('#pragma unroll_loop_end'));
  });

  test('a chunk without them is refused, with what is missing; a new mask lets every point light through and nothing still', () => {
    expect(() => bakedLightsChunk('void main() {}')).toThrow(/three's lights are not as they were: no "getPointLightInfo/);
    const mask = bakedMask(6);
    expect(mask.mgDynamic.value).toEqual([1, 1, 1, 1, 1, 1]);
    expect([mask.mgSun.value, mask.mgSky.value]).toEqual([0, 0]);
  });
});
