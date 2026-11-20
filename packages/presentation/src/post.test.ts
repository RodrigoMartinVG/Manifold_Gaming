import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { describe, expect, test } from 'vitest';
import { createPostChain, CountedRenderPass, FinishPass } from './post';
import { SANITIZE_SHADER } from './shaders';
import { FLOOR } from './quality';
import { ATMOSPHERE } from './stage';

/** What the chain asks of a renderer, without a GPU: its size, its ratio, how many samples it can take. */
const renderer = (maxSamples = 8) => ({
  getSize: (v: THREE.Vector2) => v.set(640, 360),
  getPixelRatio: () => 1,
  capabilities: { maxSamples } as THREE.WebGLRenderer['capabilities'],
});
const chain = (maxSamples?: number, o: { samples?: number; fxaa?: boolean } = {}) =>
  createPostChain(renderer(maxSamples), new THREE.Scene(), new THREE.PerspectiveCamera(), {
    ...ATMOSPHERE,
    samples: o.samples ?? 4,
    fxaa: o.fxaa ?? FLOOR.fxaa,
  });

describe('the finished image’s passes (stage 5j; made sound in 5.5a)', () => {
  test('three’s composer, as it comes, draws the scene with one sample a pixel: no anti-aliasing (5j to 5.5a)', () => {
    const plain = new EffectComposer(renderer() as unknown as THREE.WebGLRenderer);
    expect(plain.renderTarget1.samples).toBe(0);
  });

  test('the scene alone drawn with samples (as many as the GPU takes, at most the tier’s), into half floats; the chain’s targets with none (F1)', () => {
    const { composer, scene } = chain();
    // From 5.5a to F1 both of the composer's targets took the samples, and every pass after the scene paid their resolve.
    expect([composer.renderTarget1.samples, composer.renderTarget2.samples]).toEqual([0, 0]);
    expect(composer.renderTarget1.texture.type).toBe(THREE.HalfFloatType);
    expect(scene.samples).toBe(4);
    expect(chain(2).scene.samples).toBe(2);
    expect(chain(0).scene.samples).toBe(0);
    expect(chain(8, { samples: 0 }).scene.samples).toBe(0);
  });

  test('with FXAA (the floor’s, F1), the finished image is smoothed in one pass, after the tone', () => {
    expect(chain(8, { samples: 0, fxaa: true }).composer.passes.at(-1)?.constructor.name).toBe('FXAAPass');
    expect(chain(8, { samples: 4, fxaa: false }).composer.passes.at(-1)).toBeInstanceOf(FinishPass);
  });

  test('what cannot be a colour is made one before the glow spreads it; the vignette never goes below 0', () => {
    const { composer, vignette } = chain(8, { fxaa: false });
    const kinds = composer.passes.map((p) =>
      p instanceof CountedRenderPass
        ? 'scene'
        : p instanceof UnrealBloomPass
          ? 'glow'
          : p === vignette
            ? 'finish'
            : p instanceof ShaderPass && (p.material as THREE.ShaderMaterial).fragmentShader === SANITIZE_SHADER.fragmentShader
              ? 'sanitize'
              : p.constructor.name,
    );
    // (F3a) The vignette and the output in one pass: four passes over the screen where there were five.
    expect(kinds).toEqual(['scene', 'sanitize', 'glow', 'finish']);
    // The vignette before the tone, as it was applied before it, and towards 1 − darkness.
    const shader = vignette.material.fragmentShader;
    expect(shader.indexOf('1.0 - darkness')).toBeGreaterThan(0);
    expect(shader.indexOf('1.0 - darkness')).toBeLessThan(shader.indexOf('ToneMapping( gl_FragColor.rgb )'));
    expect(SANITIZE_SHADER.fragmentShader).toMatch(/isnan/);
    expect(vignette.uniforms.darkness!.value).toBeLessThanOrEqual(1);
    expect(new FinishPass({ offset: 1, darkness: 1.4 }).uniforms.darkness!.value).toBe(1);
    expect(ATMOSPHERE.vignette.darkness).toBeLessThanOrEqual(1);
  });
});
