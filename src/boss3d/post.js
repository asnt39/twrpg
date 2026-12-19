// Post chain: scene (HDR, optional MSAA) -> restrained bloom (only things brighter
// than white: blade glows, fire, sparks) -> tone mapping / sRGB -> a film pass with
// vignette, fine grain and a chromatic split that only shows on big impacts.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const FilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.035 },
    uSplit: { value: 0 },
    uHurt: { value: 0 },
    uFade: { value: 0 },
    uDesat: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uGrain;
    uniform float uSplit; uniform float uHurt; uniform float uFade; uniform float uDesat;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 7.13) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      vec3 col;
      if (uSplit > 0.0005) {
        vec2 o = c * uSplit;
        col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }
      // Lift the shadows a hair toward teal, keep highlights warm.
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * vec3(0.92, 1.0, 1.06), (1.0 - smoothstep(0.0, 0.35, l)) * 0.6);
      col = mix(col, vec3(l), uDesat);
      float v = smoothstep(0.85, 0.25, length(c * vec2(1.15, 1.0)));
      col *= mix(1.0 - uVignette, 1.0, v);
      // Hurt: the edges bleed red.
      float edge = 1.0 - v;
      col = mix(col, vec3(0.35, 0.0, 0.0), edge * uHurt * 0.8);
      col += (hash(vUv * 1000.0) - 0.5) * uGrain;
      col *= 1.0 - uFade;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function buildComposer(renderer, scene, camera, quality, opts = {}) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: quality === 'high' ? 4 : 0,
  });
  const composer = new EffectComposer(renderer, rt);
  const render = new RenderPass(scene, camera);
  composer.addPass(render);
  const bw = opts.halfBloom ? Math.max(1, size.x >> 1) : size.x;
  const bh = opts.halfBloom ? Math.max(1, size.y >> 1) : size.y;
  const bloom = new UnrealBloomPass(new THREE.Vector2(bw, bh), 0.5, 0.55, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const film = new ShaderPass(FilmShader);
  composer.addPass(film);
  return { composer, bloom, film };
}
