import * as THREE from 'three';

/**
 * THE VIEW'S OWN SHADERS (stage R4, the forest's F3a): every line of GLSL the engine writes, in one module. Three's
 * materials draw everything else; these are the sky, the particles and the finished image's passes of our own.
 * When the renderer goes to WebGPU (three's own renderer first, decision 0035's F3), this is the one module that
 * changes, and the pieces that use it keep their contract. Every one clamps what can go negative before a power,
 * and a power is written as products where it can be (the forest's demo blacked out the screen with a NaN).
 */

/**
 * THE SKY'S DOME (stage 5a): a sphere round the camera, painted from inside by `skyAt`'s look. Up, from
 * the horizon's color to the zenith's (quickly near the horizon, as a real sky); down, the ground's; the
 * sun's glow round it and its disc, the moon's, and the stars, each a cell of a grid of directions that
 * a hash lights or not (they stay where they are as the camera turns).
 *
 * As cheap as it can be (stage 5b: on the CPU's WebGL, the browser tests', the first one, worked out
 * pixel by pixel and drawn under everything, about halved the frames a second). What changes slowly
 * across the sky is worked out at the dome's corners (64 × 48) and blended between them; a pixel does
 * only what is sharp, and only where it can be: near the sun, near the moon, the stars at night. And
 * it is drawn after everything solid, at the far plane: the depth test leaves out every pixel
 * something already covers.
 */
export const SKY_VERTEX = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 ground;
  uniform vec3 sunColor;
  uniform vec3 sun;
  uniform vec3 moon;
  uniform float sunGlow;
  varying vec3 vDirection;
  varying vec3 vColor;
  varying float vSun;
  varying float vMoon;
  void main() {
    vec3 d = normalize(position);
    vDirection = position;
    // What changes slowly across the sky, worked out at the dome's corners: from the horizon's color to
    // the zenith's (quickly near the horizon), the ground's under it with a soft edge, and the sun's
    // wide glow. And how near each corner is to the sun and the moon, for the pixels to know whether
    // there is more to do.
    float up = d.y;
    vec3 color = mix(horizon, zenith, sqrt(clamp(up, 0.0, 1.0)));
    float s = max(dot(d, sun), 0.0);
    float s2 = s * s;
    color += sunColor * 0.3 * s2 * s2 * s2 * sunGlow;
    vColor = mix(color, ground, smoothstep(0.0, -0.06, up));
    vSun = dot(d, sun);
    vMoon = dot(d, moon);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    // At the far plane: behind whatever is drawn.
    gl_Position.z = gl_Position.w;
  }
`;

export const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 sunColor;
  uniform vec3 sun;
  uniform vec3 moon;
  uniform float sunGlow;
  uniform float moonGlow;
  uniform float stars;
  varying vec3 vDirection;
  varying vec3 vColor;
  varying float vSun;
  varying float vMoon;
  // A hash of a point (Dave Hoskins's "hash13", without a sine: the same on every GPU's precision).
  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  void main() {
    vec3 color = vColor;
    // Near the sun: its tight glow and its disc, 2.4° across (the real one is half a degree: larger, to
    // be seen). Powers as products: a power is a logarithm and an exponential.
    if (sunGlow > 0.0 && vSun > 0.92) {
      float s = max(dot(normalize(vDirection), sun), 0.0);
      float s2 = s * s;
      float s6 = s2 * s2 * s2;
      float s12 = s6 * s6;
      float s24 = s12 * s12;
      color += sunColor * 0.6 * s24 * s24 * s24 * s12 * s6 * sunGlow;
      color = mix(color, sunColor * 1.5 + 0.2, smoothstep(0.99974, 0.99982, s) * sunGlow);
    }
    // Near the moon: a pale disc 2° across and a faint halo, as it clears the horizon.
    if (moonGlow > 0.0 && vMoon > 0.92) {
      float m = dot(normalize(vDirection), moon);
      float m2 = m * m;
      float m6 = m2 * m2 * m2;
      float m12 = m6 * m6;
      color += vec3(0.6, 0.66, 0.8) * 0.12 * m12 * m12 * m12 * m12 * m12 * moonGlow;
      color = mix(color, vec3(0.86, 0.88, 0.94), smoothstep(0.99981, 0.99988, m) * moonGlow);
    }
    // At night, the stars: a few cells of a grid of directions, each its own brightness, fainter near the horizon.
    if (stars > 0.0 && vDirection.y > 0.0) {
      vec3 d = normalize(vDirection);
      vec3 p = d * 170.0;
      vec3 cell = floor(p);
      float h = hash(cell);
      if (h > 0.986) {
        vec3 at = cell + 0.5 + (vec3(hash(cell + 1.7), hash(cell + 3.1), hash(cell + 5.3)) - 0.5) * 0.6;
        float b = smoothstep(0.4, 0.0, length(p - at)) * (0.35 + 0.65 * (h - 0.986) / 0.014);
        color += vec3(0.9, 0.92, 1.0) * b * stars * smoothstep(0.0, 0.2, d.y);
      }
    }
    // A dither of half a step: an 8-bit gradient this smooth would show bands.
    color += (hash(vec3(gl_FragCoord.xy, 7.0)) - 0.5) / 255.0;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export const PARTICLE_VERTEX = /* glsl */ `
attribute vec3 offset;
attribute vec4 tint;
attribute vec4 shape; // size, turn, kind, seed
attribute vec3 streak;
varying vec2 vUv;
varying vec4 vTint;
varying float vKind;
varying float vSeed;
#include <fog_pars_vertex>
void main() {
  vUv = position.xy + 0.5;
  vTint = tint;
  vKind = shape.z;
  vSeed = shape.w;
  vec4 mvPosition;
  if (shape.z > 2.5) {
    // Flat on the ground.
    float c = cos(shape.y), s = sin(shape.y);
    vec2 p = mat2(c, s, -s, c) * position.xy * shape.x;
    mvPosition = modelViewMatrix * vec4(offset + vec3(p.x, 0.0, p.y), 1.0);
  } else {
    mvPosition = modelViewMatrix * vec4(offset, 1.0);
    vec2 corner;
    if (shape.z > 0.5 && shape.z < 1.5) {
      // A streak: along its velocity as the screen sees it.
      vec4 end = modelViewMatrix * vec4(offset - streak, 1.0);
      vec2 d = mvPosition.xy - end.xy;
      float len = length(d);
      vec2 along = len > 1e-5 ? d / len : vec2(1.0, 0.0);
      vec2 across = vec2(-along.y, along.x);
      corner = along * position.x * (shape.x + len) + across * position.y * shape.x;
      mvPosition.xy -= d * 0.5;
    } else {
      float c = cos(shape.y), s = sin(shape.y);
      corner = mat2(c, s, -s, c) * position.xy * shape.x;
    }
    mvPosition.xy += corner;
  }
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

export const PARTICLE_FRAGMENT = /* glsl */ `
uniform vec3 light;
varying vec2 vUv;
varying vec4 vTint;
varying float vKind;
varying float vSeed;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a;
  vec3 color = vTint.rgb;
  if (vKind < 0.5 || vKind > 3.5) {
    // A puff (or a scorch): a soft disc, its edge ragged by noise.
    float n = 0.65 * noise(p * 2.3 + vSeed * 17.0) + 0.35 * noise(p * 5.1 + vSeed * 29.0);
    a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.7);
    // Denser towards its middle: a little darker there, not a flat disc.
    color *= mix(0.75, 1.0, smoothstep(0.0, 0.8, r + 0.3 * n));
  } else if (vKind < 1.5) {
    a = smoothstep(1.0, 0.0, abs(p.y)) * smoothstep(1.0, 0.5, abs(p.x));
  } else if (vKind < 2.5) {
    float angle = atan(p.y, p.x);
    float rays = pow(abs(cos(angle * 2.5 + vSeed * 6.28)), 16.0) * exp(-r * 2.2);
    a = clamp(exp(-r * r * 7.0) + 0.8 * rays, 0.0, 1.0);
  } else {
    // A ring: a band near its edge.
    a = smoothstep(0.22, 0.0, abs(r - 0.78)) * smoothstep(1.0, 0.95, r);
  }
  #ifdef COVERS
  color *= light;
  #endif
  gl_FragColor = vec4(color, vTint.a * a);
  if (gl_FragColor.a < 0.003) discard;
  #ifdef USE_FOG
  #ifdef FOG_EXP2
  float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  #ifdef COVERS
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
  #else
  // Light in fog fades out; it does not turn into fog.
  gl_FragColor.a *= 1.0 - fogFactor;
  #endif
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * WHAT CANNOT BE A COLOUR, MADE ONE (stage 5.5a), between the scene and the glow: a NaN, a colour below 0 or
 * an infinity. A shader that takes a power of something negative gives a NaN, and the glow, which blurs
 * the bright over its neighbours, spreads it until the screen is black (the forest's demo did, decision
 * 0032); a NaN becomes black here, a negative 0, an infinity the brightest a half float holds. (`isnan` is
 * GLSL ES 3.0's: three draws with WebGL 2.)
 */
export const SANITIZE_SHADER = {
  name: 'SanitizeShader',
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    float clean(float x) { return isnan(x) ? 0.0 : clamp(x, 0.0, 65504.0); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      gl_FragColor = vec4(clean(c.r), clean(c.g), clean(c.b), c.a);
    }`,
};

/**
 * THE FINISHED IMAGE'S LAST PASS (the forest's F3a): the vignette and the output (tone mapping, the screen's colour
 * space) in one pass over the screen, where they were two: three's output shader with the vignette put in before the
 * tone, as it was applied before it (in the scene's light, after the glow). The vignette mixes towards 1 − darkness,
 * with darkness at most 1: no colour below 0 reaches the tone.
 */
export function finishShader(fragmentShader: string): string {
  const read = 'gl_FragColor = texture2D( tDiffuse, vUv );';
  if (!fragmentShader.includes(read)) throw new Error("three's output shader is not as it was: the vignette has nowhere to go");
  return fragmentShader
    .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse;\n\t\tuniform float offset;\n\t\tuniform float darkness;')
    .replace(
      read,
      `${read}\n\t\t\tvec2 corner = ( vUv - vec2( 0.5 ) ) * vec2( offset );\n\t\t\tgl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 1.0 - darkness ), dot( corner, corner ) );`,
    );
}

/**
 * LIGHT THAT STAYS (the forge's S2, decision 0038): a lit material whose still light is in its light map (each level's
 * lamps, its sun, its sky and the corners' shade, worked out into the faces when the level loads), so of the scene's
 * real lights it keeps only what moves: the point lights its mask says are dynamic (a flash, an explosion, a rocket's
 * light) and the spot lights; the lamps the map has, the sun, the sky's fill and the ambient are counted once, in the
 * map, not twice. Three's own material otherwise (its pictures, its relief, its roughness, its fog, its tone), its
 * lights' chunk with five products put in: a lamp's light in its loop times its mask, the sun's times `mgSun`, the fill
 * and the ambient times `mgSky`.
 */
export const BAKED_DECLARATIONS = /* glsl */ `
uniform float mgSun;
uniform float mgSky;
#if NUM_POINT_LIGHTS > 0
uniform float mgDynamic[ NUM_POINT_LIGHTS ];
#endif
`;

/** Three's lights' chunk with the masks put in; if it is not as it was (another three), it says so. */
export function bakedLightsChunk(chunk: string): string {
  const swaps: [string, string][] = [
    [
      'getPointLightInfo( pointLight, geometryPosition, directLight );',
      'getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= mgDynamic[ i ];',
    ],
    [
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= mgSun;',
    ],
    [
      'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );',
      'vec3 irradiance = mgSky * getAmbientLightIrradiance( ambientLightColor );',
    ],
    [
      'irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );',
      'irradiance += mgSky * getLightProbeIrradiance( lightProbe, geometryNormal );',
    ],
    [
      'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );',
      'irradiance += mgSky * getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );',
    ],
  ];
  let out = chunk;
  for (const [from, to] of swaps) {
    if (!out.includes(from)) throw new Error(`three's lights are not as they were: no "${from}" to mask`);
    out = out.replace(from, to);
  }
  return out;
}

/** What a baked material's masks are: one for each real point light (1 lights it, 0 does not), the sun's, the sky's. */
export interface BakedMask {
  readonly mgDynamic: { value: number[] };
  readonly mgSun: { value: number };
  readonly mgSky: { value: number };
}

/** A mask that lets nothing of the scene's still light in, and every point light (until told which are lamps). */
export const bakedMask = (points: number): BakedMask => ({
  mgDynamic: { value: Array.from({ length: Math.max(1, points) }, () => 1) },
  mgSun: { value: 0 },
  mgSky: { value: 0 },
});

/** Makes a standard material take its still light from its light map, through `mask` (shared by every material of a structure). */
export function bakeLighting(material: THREE.MeshStandardMaterial, mask: BakedMask) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mask);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${BAKED_DECLARATIONS}`)
      .replace('#include <lights_fragment_begin>', bakedLightsChunk(THREE.ShaderChunk.lights_fragment_begin));
  };
  material.customProgramCacheKey = () => 'mg-baked';
}
