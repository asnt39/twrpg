// The arena the demon king threw together: a round slab of old flagstones on a rock
// spire over a fog-filled drop, ringed by broken pillars and iron braziers, under a
// cold moon. Phase 2 pulls every light toward blood red.

import * as THREE from 'three';
import { mergeStatic } from './merge.js';
import { floorSet, pillarSet, rockSet, sealTex, softDotTex } from './textures.js';
import { mulberry32 } from './noise.js';

export const ARENA_R = 14; // floor radius
export const WALK_R = 13.1; // the player and boss stay inside this

function shadowed(m, cast = true, recv = true) {
  m.castShadow = cast;
  m.receiveShadow = recv;
  m.userData.static = true; // merged by material at the end of buildEnvironment
  return m;
}

// Chips a cylinder: pushes vertices in/out with noise and saws the top into a break.
function brokenCylinder(r, h, seed, broken) {
  const rand = mulberry32(seed);
  const g = new THREE.CylinderGeometry(r, r * 1.04, h, 20, 14, false);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const breakA = rand() * Math.PI * 2;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.x, v.z);
    const t = (v.y + h / 2) / h;
    const n = Math.sin(a * 5 + seed) * 0.5 + Math.sin(a * 11 + t * 9 + seed * 2) * 0.3 + (rand() - 0.5) * 0.4;
    const flute = Math.pow(Math.abs(Math.cos(a * 8)), 6) * -0.04;
    const k = 1 + n * 0.025 + flute;
    v.x *= k;
    v.z *= k;
    if (broken && t > 0.82) {
      // Slanted, jagged fracture.
      const slope = Math.cos(a - breakA) * h * 0.12;
      const jag = (rand() - 0.5) * h * 0.06;
      v.y = Math.min(v.y, h / 2 - h * 0.1 + slope + jag);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x020306) },
      uHorizon: { value: new THREE.Color(0x1d2733) },
      uMoonDir: { value: new THREE.Vector3(-0.35, 0.55, -0.76).normalize() },
      uMoonCol: { value: new THREE.Color(1.6, 1.7, 1.9) },
      uRed: { value: 0 },
      uTime: { value: 0 },
      uBolt: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uMoonDir; uniform vec3 uMoonCol;
      uniform float uRed; uniform float uTime; uniform float uBolt;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
        float b = fract(sin(dot(i + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5453);
        float c = fract(sin(dot(i + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5453);
        float d = fract(sin(dot(i + vec2(1, 1), vec2(127.1, 311.7))) * 43758.5453);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.02; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);
        vec3 col = mix(uHorizon, uTop, smoothstep(-0.05, 0.6, h));
        col = mix(col, uHorizon * 0.6, smoothstep(0.0, -0.3, h));
        // Moon: hard disc, soft halo, faint mottling.
        float md = dot(d, uMoonDir);
        float disc = smoothstep(0.99965, 0.99985, md);
        float halo = pow(max(md, 0.0), 180.0) * 0.5 + pow(max(md, 0.0), 12.0) * 0.08;
        float mott = 0.85 + 0.15 * hash(floor(d * 900.0));
        vec3 moon = uMoonCol * (disc * 2.8 * mott + halo);
        moon = mix(moon, moon * vec3(1.85, 0.3, 0.22), uRed);
        col += moon;
        // Drifting storm clouds catching moonlight or blood-red glow.
        if (h > -0.05) {
          vec2 cuv = d.xz / (h + 0.24) * 0.9;
          float c1 = fbm(cuv + vec2(uTime * 0.025, uTime * 0.014));
          float c2 = fbm(cuv * 1.9 - vec2(uTime * 0.018, -uTime * 0.012) + c1 * 0.8);
          float cl = smoothstep(0.42, 0.85, c2) * smoothstep(-0.05, 0.25, h) * (1.0 - smoothstep(0.75, 1.0, h) * 0.45);
          vec3 cloudCol = mix(vec3(0.07, 0.10, 0.14), vec3(0.24, 0.04, 0.04), uRed);
          vec3 cloudRim = mix(vec3(0.22, 0.28, 0.38), vec3(0.75, 0.12, 0.08), uRed);
          col = mix(col, cloudCol + cloudRim * pow(max(md, 0.0), 6.0), cl * 0.72);
          // Occasional distant lightning flash inside the clouds.
          col += mix(vec3(0.55, 0.7, 1.0), vec3(1.2, 0.22, 0.14), uRed) * uBolt * cl * 0.75;
        }
        // Sparse stars, high up only.
        float s = hash(floor(d * 420.0));
        col += vec3(0.6, 0.65, 0.8) * step(0.9975, s) * smoothstep(0.15, 0.6, h) * (0.4 + 0.6 * sin(uTime * 2.0 + s * 90.0));
        col = mix(col, col * vec3(1.5, 0.45, 0.4) + vec3(0.03, 0.0, 0.0), uRed * 0.85);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// Drifting embers (additive) and ash flakes.
function makeParticles(count, opts) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const rand = mulberry32(opts.seed);
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * opts.radius;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = rand() * opts.height;
    pos[i * 3 + 2] = Math.sin(a) * r;
    seed[i] = rand();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uHeight: { value: opts.height },
      uRise: { value: opts.rise },
      uSize: { value: opts.size },
      uColor: { value: opts.color.clone() },
      uColor2: { value: (opts.color2 || opts.color).clone() },
      uTex: { value: opts.tex },
      uPx: { value: 1 },
      uAlpha: { value: opts.alpha ?? 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime; uniform float uHeight; uniform float uRise; uniform float uSize; uniform float uPx;
      varying float vSeed; varying float vFade;
      void main() {
        vec3 p = position;
        float t = uTime * (0.6 + aSeed * 0.8);
        p.y = mod(p.y + t * uRise, uHeight);
        p.x += sin(t * 0.9 + aSeed * 40.0) * 0.6 + sin(t * 0.37 + aSeed * 13.0) * 1.2;
        p.z += cos(t * 0.7 + aSeed * 31.0) * 0.6;
        vFade = smoothstep(0.0, 0.12, p.y / uHeight) * (1.0 - smoothstep(0.75, 1.0, p.y / uHeight));
        vSeed = aSeed;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * uPx * (0.5 + aSeed) / max(0.5, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform vec3 uColor; uniform vec3 uColor2; uniform float uTime; uniform float uAlpha;
      varying float vSeed; varying float vFade;
      void main() {
        vec4 tx = texture2D(uTex, gl_PointCoord);
        float flick = 0.55 + 0.45 * sin(uTime * (3.0 + vSeed * 7.0) + vSeed * 60.0);
        vec3 c = mix(uColor, uColor2, vSeed);
        gl_FragColor = vec4(c * flick, tx.a * vFade * uAlpha);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// Low mist creeping over the rim and boiling up from the drop.
function mistMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uColor: { value: color.clone() }, uAlpha: { value: 0.5 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vW;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform float uAlpha;
      varying vec2 vUv; varying vec3 vW;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
      void main() {
        vec2 p = vW.xz * 0.12;
        float f = fbm(p + vec2(uTime * 0.03, uTime * 0.017));
        f = fbm(p * 1.7 + f * 1.4 - vec2(uTime * 0.02, 0.0));
        float r = length(vW.xz);
        float ring = smoothstep(9.0, 14.5, r) * (1.0 - smoothstep(30.0, 46.0, r));
        float a = smoothstep(0.38, 0.82, f) * ring * uAlpha;
        gl_FragColor = vec4(uColor * (0.6 + f * 0.6), a);
      }`,
  });
}

export function buildEnvironment(scene, renderer, opts) {
  const q = opts.quality; // 'high' | 'low'
  const env = { lights: {}, braziers: [], updaters: [], phase: 0 };
  const texSize = q === 'high' ? 1024 : 512;

  // --- fog + sky
  const fogColor = new THREE.Color(0x121a22);
  scene.fog = new THREE.FogExp2(fogColor.clone(), 0.026);
  scene.background = fogColor.clone();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMaterial());
  sky.renderOrder = -10;
  scene.add(sky);
  env.sky = sky;

  // --- image-based light: a tiny procedural sky + fire glow baked to PMREM, so the
  // metal has something to reflect.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMaterial());
  envSky.material.uniforms.uHorizon.value.set(0x56677c);
  envSky.material.uniforms.uTop.value.set(0x1a2532);
  // A broad moon blob so armour picks up a readable cold highlight.
  const envMoon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4.3, 5) }));
  envMoon.position.set(-3.5, 5.5, -7.6);
  envScene.add(envMoon);
  envScene.add(envSky);
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.8), side: THREE.DoubleSide });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), glowMat);
    s.position.set(Math.cos(a) * 8, -0.5, Math.sin(a) * 8);
    envScene.add(s);
  }
  const floorGlow = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshBasicMaterial({ color: 0x0b0a0a }));
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -2;
  envScene.add(floorGlow);
  env.envMap = pmrem.fromScene(envScene, 0.04).texture;
  scene.environment = env.envMap;
  scene.environmentIntensity = 0.9;
  pmrem.dispose();
  const disposed = new Set();
  envScene.traverse((o) => {
    if (o.geometry && !disposed.has(o.geometry)) { disposed.add(o.geometry); o.geometry.dispose(); }
    if (o.material && !disposed.has(o.material)) { disposed.add(o.material); o.material.dispose(); }
  });

  // --- lights
  const hemi = new THREE.HemisphereLight(0x5e7590, 0x16100d, 0.8);
  scene.add(hemi);
  env.lights.hemi = hemi;
  const moon = new THREE.DirectionalLight(0xa8bddc, 2.4);
  moon.position.set(-9, 22, -14);
  moon.target.position.set(0, 0, 0);
  moon.castShadow = true;
  const sm = q === 'high' ? 2048 : 1024;
  moon.shadow.mapSize.set(sm, sm);
  const sc = moon.shadow.camera;
  sc.left = -17;
  sc.right = 17;
  sc.top = 17;
  sc.bottom = -17;
  sc.near = 4;
  sc.far = 60;
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.035;
  moon.shadow.radius = 3;
  scene.add(moon, moon.target);
  env.lights.moon = moon;
  // Warm rim from behind the demon king's side of the arena.
  const rim = new THREE.DirectionalLight(0xff8a4a, 0.55);
  rim.position.set(6, 6, 18);
  scene.add(rim);
  env.lights.rim = rim;
  // Cold back light: the camera usually looks from the hero toward the king, so this
  // cuts his silhouette out of the dark.
  const back = new THREE.DirectionalLight(0x8aa6d8, 1.3);
  back.position.set(-8, 9, 24);
  scene.add(back);
  env.lights.back = back;

  // --- textures
  const floorT = floorSet(texSize, 5);
  const pillarT = pillarSet(texSize / 2, texSize);
  const rockT = rockSet(texSize / 2);
  env.textures = { floorT, pillarT, rockT };

  // --- floor slab + spire
  const floorMat = new THREE.MeshStandardMaterial({
    ...floorT, color: 0xe2e0dc, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(0.85, 0.85), envMapIntensity: 0.55,
  });
  // Vertex-colour AO: darker at the rim, a scuffed lighter disc where duels happen.
  const floorGeo = new THREE.RingGeometry(0.01, ARENA_R, 96, 24);
  {
    const p = floorGeo.attributes.position;
    const cols = new Float32Array(p.count * 3);
    const rnd = mulberry32(5);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const r = Math.hypot(x, y) / ARENA_R;
      const a = Math.atan2(y, x);
      let c = 1 - Math.pow(r, 6) * 0.55 + Math.sin(a * 3 + r * 7) * 0.04 + (rnd() - 0.5) * 0.05;
      c *= 0.95 + 0.05 * Math.cos(r * 12.0);
      cols[i * 3] = c;
      cols[i * 3 + 1] = c;
      cols[i * 3 + 2] = c;
    }
    floorGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    // Planar UVs in metres / tile size.
    const uv = floorGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (ARENA_R * 2) + 0.5, p.getY(i) / (ARENA_R * 2) + 0.5);
  }
  floorMat.vertexColors = true;
  const floor = shadowed(new THREE.Mesh(floorGeo, floorMat), false, true);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  env.floor = floor;

  // Carved seal (grooves) + its phase-2 glow.
  const seal = sealTex(texSize);
  const sealGroove = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 64),
    new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: seal, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  sealGroove.rotation.x = -Math.PI / 2;
  sealGroove.position.y = 0.004;
  scene.add(sealGroove);
  const sealGlow = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 64),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0), alphaMap: seal, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
  );
  sealGlow.rotation.x = -Math.PI / 2;
  sealGlow.position.y = 0.006;
  scene.add(sealGlow);
  env.sealGlow = sealGlow;

  // Rock spire under the slab: a jagged cone falling away into the fog.
  const rockMat = new THREE.MeshStandardMaterial({ ...rockT, color: 0x9a9590, roughness: 1, metalness: 0 });
  rockMat.map.repeat.set(6, 2);
  rockMat.normalMap.repeat.set(6, 2);
  rockMat.roughnessMap.repeat.set(6, 2);
  const spireGeo = new THREE.CylinderGeometry(ARENA_R + 0.2, 4, 40, 48, 20, true);
  {
    const p = spireGeo.attributes.position;
    const v = new THREE.Vector3();
    const rnd = mulberry32(9);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const a = Math.atan2(v.x, v.z);
      const t = (v.y + 20) / 40;
      const n = 1 + (Math.sin(a * 7 + t * 13) * 0.08 + Math.sin(a * 19 + t * 31) * 0.04 + (rnd() - 0.5) * 0.06) * (1 - t * 0.6);
      v.x *= n;
      v.z *= n;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    spireGeo.computeVertexNormals();
  }
  const spire = shadowed(new THREE.Mesh(spireGeo, rockMat), false, true);
  spire.position.y = -20.02;
  scene.add(spire);

  // Rim: a curb of heavy blocks with gaps where it has fallen into the drop.
  const curbMat = new THREE.MeshStandardMaterial({ ...pillarT, color: 0xa8a29a, roughness: 1, metalness: 0 });
  const rnd = mulberry32(17);
  const curbs = 56;
  for (let k = 0; k < curbs; k++) {
    if (rnd() < 0.16) continue;
    const a = (k / curbs) * Math.PI * 2;
    const hgt = 0.35 + rnd() * 0.5;
    const blk = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.45, hgt, 0.9), curbMat));
    blk.position.set(Math.cos(a) * (ARENA_R - 0.25), hgt / 2 - 0.05, Math.sin(a) * (ARENA_R - 0.25));
    blk.rotation.set((rnd() - 0.5) * 0.12, -a + Math.PI / 2 + (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.12);
    scene.add(blk);
  }

  // Pillars on the rim; some whole with capitals, most broken.
  const pillarMat = new THREE.MeshStandardMaterial({ ...pillarT, color: 0xb2aca4, roughness: 1, metalness: 0 });
  for (const k of ['map', 'normalMap', 'roughnessMap']) {
    pillarMat[k] = pillarMat[k].clone();
    pillarMat[k].repeat.set(1, 2);
    pillarMat[k].needsUpdate = true;
  }
  const pillarCount = 10;
  env.pillars = [];
  for (let k = 0; k < pillarCount; k++) {
    const a = (k / pillarCount) * Math.PI * 2 + 0.17;
    const whole = k % 4 === 1;
    const h = whole ? 11 + rnd() * 2 : 3 + rnd() * 6.5;
    const R = 15.4;
    const x = Math.cos(a) * R;
    const z = Math.sin(a) * R;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const plinth = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 2.1), curbMat));
    plinth.position.y = 0.3;
    g.add(plinth);
    const shaft = shadowed(new THREE.Mesh(brokenCylinder(0.72, h, k * 13 + 1, !whole), pillarMat));
    shaft.position.y = 0.6 + h / 2;
    g.add(shaft);
    if (whole) {
      const cap = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 2.0), curbMat));
      cap.position.y = 0.6 + h + 0.3;
      g.add(cap);
    }
    g.rotation.y = rnd() * Math.PI;
    g.rotation.z = (rnd() - 0.5) * 0.04;
    scene.add(g);
    env.pillars.push({ x, z, r: 1.05 });
    // A fallen drum beside some broken ones.
    if (!whole && rnd() < 0.6) {
      const drum = shadowed(new THREE.Mesh(brokenCylinder(0.7, 1.6 + rnd(), k * 7 + 3, false), pillarMat));
      const da = a + (rnd() - 0.5) * 0.12;
      drum.position.set(Math.cos(da) * 16.6, 0.5, Math.sin(da) * 16.6);
      drum.rotation.set(Math.PI / 2, rnd() * Math.PI, 0.3);
      scene.add(drum);
    }
  }

  // Distant ruins: silhouettes the fog turns into layers of depth.
  const ruinMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 1, metalness: 0 });
  for (let k = 0; k < 18; k++) {
    const a = rnd() * Math.PI * 2;
    const r = 40 + rnd() * 55;
    const w = 2.5 + rnd() * 4;
    const h = 16 + rnd() * 42;
    // Broken towers and a few lone arches; the fog flattens them into layers.
    if (rnd() < 0.25) {
      const span = w * 2.2;
      const leg = new THREE.BoxGeometry(w * 0.55, h, w * 0.7);
      const g = new THREE.Group();
      const l1 = new THREE.Mesh(leg, ruinMat);
      const l2 = new THREE.Mesh(leg, ruinMat);
      l1.userData.static = true;
      l2.userData.static = true;
      l1.position.x = -span / 2;
      l2.position.x = span / 2;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(span * 0.7, w * 0.5, w * 0.7), ruinMat);
      lintel.position.set(-span * 0.12, h / 2 - w * 0.2, 0);
      lintel.rotation.z = 0.08;
      lintel.userData.static = true;
      g.add(l1, l2, lintel);
      g.position.set(Math.cos(a) * r, -18 + h / 2 + rnd() * 6, Math.sin(a) * r);
      g.rotation.y = rnd() * 3;
      scene.add(g);
    } else {
      const m = new THREE.Mesh(brokenCylinder(w / 2, h, 300 + k, true), ruinMat);
      m.userData.static = true;
      m.position.set(Math.cos(a) * r, -18 + h / 2 + rnd() * 6, Math.sin(a) * r);
      m.rotation.y = rnd() * 3;
      scene.add(m);
    }
  }

  // --- braziers: iron bowls on tripods, flame cards, flickering lights
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2522, metalness: 0.85, roughness: 0.55, normalMap: opts.metalNormal || null });
  const dot = softDotTex(64);
  env.dotTex = dot;
  const brR = 11.6;
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const x = Math.cos(a) * brR;
    const z = Math.sin(a) * brR;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    for (let l = 0; l < 3; l++) {
      const la = (l / 3) * Math.PI * 2;
      const leg = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.25, 6), iron));
      leg.position.set(Math.cos(la) * 0.32, 0.6, Math.sin(la) * 0.32);
      leg.rotation.set(Math.sin(la) * 0.25, 0, -Math.cos(la) * 0.25);
      g.add(leg);
    }
    const bowl = shadowed(new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.05, 0), new THREE.Vector2(0.4, 0.08), new THREE.Vector2(0.55, 0.3), new THREE.Vector2(0.5, 0.34)], 18), iron));
    bowl.position.y = 1.15;
    g.add(bowl);
    const coals = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.9, 0.2) }));
    coals.rotation.x = -Math.PI / 2;
    coals.position.y = 1.42;
    g.add(coals);
    scene.add(g);
    const light = new THREE.PointLight(0xff8a3c, 22, 16, 2);
    light.position.set(x, 2.1, z);
    scene.add(light);
    // Flames: a small particle fountain (additive).
    const flame = makeParticles(q === 'high' ? 60 : 36, {
      seed: 100 + k, radius: 0.32, height: 1.25, rise: 1.3, size: 150, tex: dot,
      color: new THREE.Color(3.2, 1.0, 0.25), color2: new THREE.Color(2.0, 0.35, 0.08), additive: true,
    });
    flame.position.set(x, 1.38, z);
    scene.add(flame);
    env.braziers.push({ x, z, light, flame, coals, base: 22, seed: k * 1.7 });
    env.pillars.push({ x, z, r: 0.6 });
  }

  // --- floating embers + ash
  const embers = makeParticles(q === 'high' ? 620 : 320, {
    seed: 7, radius: 22, height: 15, rise: 0.78, size: 54, tex: dot,
    color: new THREE.Color(3.2, 0.95, 0.25), color2: new THREE.Color(2.2, 0.3, 0.1), additive: true,
  });
  scene.add(embers);
  env.embers = embers;
  const ash = makeParticles(q === 'high' ? 480 : 240, {
    seed: 8, radius: 20, height: 13, rise: -0.32, size: 46, tex: dot,
    color: new THREE.Color(0.38, 0.38, 0.42), color2: new THREE.Color(0.2, 0.19, 0.22), additive: false, alpha: 0.62,
  });
  scene.add(ash);
  env.ash = ash;

  // --- subtle vertical atmospheric shafts ringing the arena
  const shaftGeo = new THREE.CylinderGeometry(1.1, 2.2, 22, 16, 1, true);
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(0x4c6890) }, uAlpha: { value: 0.09 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uAlpha; uniform float uTime;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float fres = pow(1.0 - abs(dot(vN, vV)), 1.6);
        float vert = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float pulse = 0.78 + 0.22 * sin(uTime * 1.1 + vUv.x * 12.56);
        gl_FragColor = vec4(uColor * vert * (1.0 - fres * 0.5) * uAlpha * pulse, 1.0);
      }`,
  });
  env.shaftMat = shaftMat;
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const sh = new THREE.Mesh(shaftGeo, shaftMat);
    sh.position.set(Math.cos(a) * 18.5, 10.5, Math.sin(a) * 18.5);
    sh.renderOrder = 2;
    scene.add(sh);
  }

  // --- mist planes around and below the rim
  const mistColor = new THREE.Color(0x2a3440);
  const mist = [];
  for (const [y, s, al] of [[-1.5, 100, 0.55], [-5, 120, 0.7], [0.25, 80, 0.22]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mistMaterial(mistColor));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.material.uniforms.uAlpha.value = al;
    m.renderOrder = 1;
    scene.add(m);
    mist.push(m);
  }
  env.mist = mist;

  // --- palettes for the phase blend
  env.pal = {
    fog: [new THREE.Color(0x121a22), new THREE.Color(0x1e0807)],
    hemiSky: [new THREE.Color(0x5e7590), new THREE.Color(0x6a2420)],
    hemiGround: [new THREE.Color(0x120d0b), new THREE.Color(0x160504)],
    moon: [new THREE.Color(0xa8bddc), new THREE.Color(0xd04030)],
    brazier: [new THREE.Color(0xff8a3c), new THREE.Color(0xff3a1a)],
    mist: [new THREE.Color(0x2a3440), new THREE.Color(0x3a1010)],
    back: [new THREE.Color(0x8aa6d8), new THREE.Color(0xc03018)],
    moonI: [2.4, 1.7],
    hemiI: [0.8, 0.6],
    fogD: [0.026, 0.032],
  };
  env.flare = 0; // brief brightening (roar, explosions)
  env.sealScale = 1;

  env.setPixelRatio = (px) => {
    for (const p of [embers, ash, ...env.braziers.map((b) => b.flame)]) p.material.uniforms.uPx.value = px;
  };

  env.update = (dt, time) => {
    const k = env.phase;
    const P = env.pal;
    const lerpC = (out, pair) => out.copy(pair[0]).lerp(pair[1], k);
    lerpC(scene.fog.color, P.fog);
    scene.background.copy(scene.fog.color);
    scene.fog.density = P.fogD[0] + (P.fogD[1] - P.fogD[0]) * k;
    lerpC(hemi.color, P.hemiSky);
    lerpC(hemi.groundColor, P.hemiGround);
    hemi.intensity = P.hemiI[0] + (P.hemiI[1] - P.hemiI[0]) * k;
    lerpC(moon.color, P.moon);
    moon.intensity = P.moonI[0] + (P.moonI[1] - P.moonI[0]) * k;
    lerpC(env.lights.back.color, P.back);
    sky.material.uniforms.uRed.value = k;
    sky.material.uniforms.uTime.value = time;
    // Rare distant sky lightning (more frequent in phase 2).
    if ((env._bolt || 0) <= 0.01 && Math.random() < dt * (0.08 + k * 0.28)) env._bolt = 0.9;
    env._bolt = Math.max(0, (env._bolt || 0) - dt * 3.8);
    sky.material.uniforms.uBolt.value = env._bolt;
    if (env.shaftMat) {
      env.shaftMat.uniforms.uTime.value = time;
      env.shaftMat.uniforms.uAlpha.value = 0.09 + k * 0.06 + env.flare * 0.08;
      env.shaftMat.uniforms.uColor.value.setRGB(0.3 + k * 0.65, 0.4 - k * 0.28, 0.56 - k * 0.46);
    }
    for (const m of mist) {
      m.material.uniforms.uTime.value = time;
      lerpC(m.material.uniforms.uColor.value, P.mist);
    }
    env.flare *= Math.exp(-dt * 3);
    for (const b of env.braziers) {
      // Layered flicker: slow breathing + fast licks + rare gutters.
      const s = b.seed;
      const f = 0.82 + Math.sin(time * 2.1 + s) * 0.06 + Math.sin(time * 7.3 + s * 3) * 0.06 + Math.sin(time * 17.9 + s * 5) * 0.04 + (Math.random() - 0.5) * 0.06;
      b.light.intensity = b.base * f * (1 + k * 0.35 + env.flare * 0.8);
      lerpC(b.light.color, P.brazier);
      b.light.position.x = b.x + Math.sin(time * 5.1 + s) * 0.05;
      b.light.position.z = b.z + Math.cos(time * 4.3 + s) * 0.05;
      b.flame.material.uniforms.uTime.value = time;
      b.coals.material.color.setRGB(3.2 * f, (0.9 - k * 0.4) * f, 0.2 * f);
    }
    embers.material.uniforms.uTime.value = time;
    embers.material.uniforms.uColor.value.setRGB(3.0, 0.9 - k * 0.45, 0.25 - k * 0.12);
    ash.material.uniforms.uTime.value = time;
    // Seal glows when the demon king is angry.
    const glow = (k * (0.55 + 0.25 * Math.sin(time * 1.6)) + env.flare * 0.6) * (env.sealScale ?? 1);
    env.sealGlow.material.color.setRGB(2.4 * glow, 0.18 * glow, 0.06 * glow);
  };

  env.mergedDrawCalls = mergeStatic(scene);
  return env;
}
