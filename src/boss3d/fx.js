// Combat effects: ribbon sword trails, spark streaks, dust and ichor puffs, impact
// flashes, shockwave rings, dark crescents, rune circles, floor cracks, blade fire.
// Everything is pooled and lights are pre-allocated (adding lights at runtime would
// recompile every shader mid-fight).

import * as THREE from 'three';
import { runeCircleTex, crackTex, bloodTex } from './textures.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _rh = new THREE.Vector3();
const _crOut = new THREE.Vector3();
const _flashCol = new THREE.Color();
const _ringCol = new THREE.Color();

// ------------------------------------------------------------------ ribbon trail

export class Trail {
  constructor(scene, { color, coreColor = null, life = 0.14, max = 90, intensity = 1, baseFade = 0.15, additive = true, wobble = 0 }) {
    this.life = life;
    this.max = max;
    this.base = [];
    this.tip = [];
    this.age = [];
    this.raw = []; // last raw samples for spline subdivision
    this._vecPool = [];
    this._rawPool = [];
    this._lastCount = -1;
    this.emitting = false;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 2 * 3);
    this.alpha = new Float32Array(max * 2);
    this.side = new Float32Array(max * 2);
    for (let i = 0; i < max; i++) {
      this.side[i * 2] = 0;
      this.side[i * 2 + 1] = 1;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSide', new THREE.BufferAttribute(this.side, 1));
    const idx = [];
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    this.geo = geo;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uColor: { value: color.clone() },
        uCore: { value: (coreColor || color).clone() },
        uInt: { value: intensity },
        uBaseFade: { value: baseFade },
        uWobble: { value: wobble },
        uTime: { value: 0 },
        uAdditive: { value: additive ? 1 : 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aAlpha; attribute float aSide;
        varying float vA; varying float vS; varying vec3 vW;
        void main() {
          vA = aAlpha; vS = aSide;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform vec3 uCore; uniform float uInt; uniform float uBaseFade;
        uniform float uWobble; uniform float uTime; uniform float uAdditive;
        varying float vA; varying float vS; varying vec3 vW;
        void main() {
          float n = 0.0;
          if (uWobble > 0.0) {
            n = (sin(vW.x * 7.0 + vW.y * 5.0 + uTime * 18.0) * 0.5 + sin(vW.z * 9.0 - vW.y * 6.0 - uTime * 13.0) * 0.5) * uWobble;
          }
          float edge = smoothstep(uBaseFade, 1.0, clamp(vS + n * (1.0 - vS), 0.0, 1.0));
          float core = pow(smoothstep(0.62, 1.0, vS), 4.0);
          float a = vA * vA * edge * (0.6 + 0.4 * vA);
          vec3 c = mix(uColor, uCore, core) * (uAdditive > 0.5 ? (0.35 + core * 1.75) : 1.0);
          gl_FragColor = uAdditive > 0.5 ? vec4(c * a * uInt, 1.0) : vec4(c, a * uInt);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 5 : 4;
    scene.add(this.mesh);
  }

  _takeVec(src) {
    const v = this._vecPool.pop() || new THREE.Vector3();
    return v.copy(src);
  }

  _push(b, t) {
    if (this.base.length >= this.max) {
      this._vecPool.push(this.base.shift(), this.tip.shift());
      this.age.shift();
    }
    this.base.push(this._takeVec(b));
    this.tip.push(this._takeVec(t));
    this.age.push(0);
  }

  sample(baseW, tipW) {
    if (!this.emitting) {
      while (this.raw.length) this._rawPool.push(this.raw.pop());
      return;
    }
    const raw = this.raw;
    let slot;
    if (raw.length >= 3) slot = raw.shift();
    else slot = this._rawPool.pop() || { b: new THREE.Vector3(), t: new THREE.Vector3() };
    slot.b.copy(baseW);
    slot.t.copy(tipW);
    raw.push(slot);
    if (raw.length >= 2) {
      // Catmull-Rom between the last two raw samples keeps fast arcs round.
      const p1 = raw[raw.length - 2];
      const p2 = raw[raw.length - 1];
      const p0 = raw.length >= 3 ? raw[raw.length - 3] : p1;
      const p3b = _v.copy(p2.b).multiplyScalar(2).sub(p1.b);
      const p3t = _v2.copy(p2.t).multiplyScalar(2).sub(p1.t);
      const steps = 5;
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        const bOut = cr(this._vecPool.pop() || new THREE.Vector3(), p0.b, p1.b, p2.b, p3b, u);
        const tOut = cr(_crOut, p0.t, p1.t, p2.t, p3t, u);
        if (this.base.length >= this.max) {
          this._vecPool.push(this.base.shift(), this.tip.shift());
          this.age.shift();
        }
        this.base.push(bOut);
        this.tip.push(this._takeVec(tOut));
        this.age.push(0);
      }
    } else {
      this._push(baseW, tipW);
    }
  }

  update(dt) {
    for (let i = 0; i < this.age.length; i++) this.age[i] += dt;
    while (this.age.length && this.age[0] > this.life) {
      this.age.shift();
      this._vecPool.push(this.base.shift(), this.tip.shift());
    }
    const n = this.base.length;
    this.mat.uniforms.uTime.value += dt;
    if (n === 0 && this._lastCount === 0) return;
    this._lastCount = n;
    const pos = this.pos;
    const alpha = this.alpha;
    const invLife = 1 / this.life;
    for (let i = 0; i < n; i++) {
      const b = this.base[i];
      const t = this.tip[i];
      const j = i * 6;
      pos[j] = b.x;
      pos[j + 1] = b.y;
      pos[j + 2] = b.z;
      pos[j + 3] = t.x;
      pos[j + 4] = t.y;
      pos[j + 5] = t.z;
      const a = Math.max(0, 1 - this.age[i] * invLife);
      alpha[i * 2] = a;
      alpha[i * 2 + 1] = a;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
  }

  clear() {
    while (this.base.length) this._vecPool.push(this.base.pop());
    while (this.tip.length) this._vecPool.push(this.tip.pop());
    this.age.length = 0;
    while (this.raw.length) this._rawPool.push(this.raw.pop());
  }
}

function cr(out, p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return out.set(
    0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  );
}

// ------------------------------------------------------------------ puff particles

class PuffPool {
  constructor(scene, tex, max, additive) {
    this.max = max;
    this.n = 0;
    this.p = [];
    this._lastCount = -1;
    this._pool = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTex: { value: tex }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 aCol; attribute float aSize; uniform float uPx;
        varying vec4 vCol;
        void main() {
          vCol = aCol;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPx * 600.0 / max(0.3, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; varying vec4 vCol;
        void main() {
          float a = texture2D(uTex, gl_PointCoord).a * vCol.a;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vCol.rgb, a);
        }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 4;
    scene.add(this.points);
  }

  emit(o) {
    const q = this.p.length >= this.max ? this.p.shift() : (this._pool.pop() || {});
    q.x = o.x; q.y = o.y; q.z = o.z;
    q.vx = o.vx || 0; q.vy = o.vy || 0; q.vz = o.vz || 0;
    q.life = o.life; q.t = 0; q.s0 = o.s0; q.s1 = o.s1;
    q.r = o.r; q.g = o.g; q.b = o.b; q.a = o.a ?? 1;
    q.grav = o.grav || 0; q.drag = o.drag ?? 1.5;
    this.p.push(q);
  }

  update(dt) {
    const arr = this.p;
    let w = 0;
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      q.t += dt;
      if (q.t >= q.life) {
        this._pool.push(q);
        continue;
      }
      const k = Math.exp(-q.drag * dt);
      q.vx *= k;
      q.vy = q.vy * k - q.grav * dt;
      q.vz *= k;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.y < 0.02) {
        q.y = 0.02;
        q.vy = Math.abs(q.vy) * 0.2;
      }
      arr[w++] = q;
    }
    arr.length = w;
    if (w === 0 && this._lastCount === 0) return;
    this._lastCount = w;
    const pos = this.pos;
    const col = this.col;
    const size = this.size;
    for (let i = 0; i < w; i++) {
      const q = arr[i];
      const u = q.t / q.life;
      pos[i * 3] = q.x;
      pos[i * 3 + 1] = q.y;
      pos[i * 3 + 2] = q.z;
      const fade = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
      col[i * 4] = q.r;
      col[i * 4 + 1] = q.g;
      col[i * 4 + 2] = q.b;
      col[i * 4 + 3] = q.a * Math.max(0, fade);
      size[i] = q.s0 + (q.s1 - q.s0) * u;
    }
    this.geo.setDrawRange(0, w);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aCol.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }

  clear() {
    while (this.p.length) this._pool.push(this.p.pop());
  }
}

// ------------------------------------------------------------------ spark streaks

class SparkPool {
  constructor(scene, max = 320) {
    this.max = max;
    this.p = [];
    this._lastCount = -1;
    this._pool = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 2 * 3);
    this.col = new Float32Array(max * 2 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 7;
    scene.add(this.lines);
  }

  emit(x, y, z, vx, vy, vz, life, heat = 1) {
    const s = this.p.length >= this.max ? this.p.shift() : (this._pool.pop() || {});
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.life = life; s.t = 0; s.heat = heat;
    this.p.push(s);
  }

  update(dt) {
    const arr = this.p;
    let w = 0;
    const k = Math.exp(-2.2 * dt);
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      s.t += dt;
      if (s.t >= s.life) {
        this._pool.push(s);
        continue;
      }
      s.vy -= 9.8 * dt;
      s.vx *= k;
      s.vz *= k;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.02) {
        s.y = 0.02;
        s.vy = -s.vy * 0.35;
        s.vx *= 0.6;
        s.vz *= 0.6;
      }
      arr[w++] = s;
    }
    arr.length = w;
    if (w === 0 && this._lastCount === 0) return;
    this._lastCount = w;
    const pos = this.pos;
    const col = this.col;
    const len = 0.028;
    for (let i = 0; i < w; i++) {
      const s = arr[i];
      const u = s.t / s.life;
      const j = i * 6;
      pos[j] = s.x;
      pos[j + 1] = s.y;
      pos[j + 2] = s.z;
      pos[j + 3] = s.x - s.vx * len;
      pos[j + 4] = s.y - s.vy * len;
      pos[j + 5] = s.z - s.vz * len;
      // White-hot to orange to dull red as they cool.
      const h = (1 - u) * s.heat;
      const r = 3.5 * h + 0.4;
      const g = 2.2 * h * h + 0.1;
      const b = 1.2 * h * h * h;
      col[j] = r;
      col[j + 1] = g;
      col[j + 2] = b;
      col[j + 3] = r * 0.4;
      col[j + 4] = g * 0.25;
      col[j + 5] = b * 0.1;
    }
    this.geo.setDrawRange(0, w * 2);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  clear() {
    while (this.p.length) this._pool.push(this.p.pop());
  }
}

// ------------------------------------------------------------------ effects hub

export class FX {
  constructor(scene, dotTex, quality) {
    this.scene = scene;
    this.q = quality;
    this.dust = new PuffPool(scene, dotTex, quality === 'high' ? 500 : 260, false);
    this.glow = new PuffPool(scene, dotTex, quality === 'high' ? 600 : 320, true);
    this.sparks = new SparkPool(scene, quality === 'high' ? 360 : 200);
    this.heroTrail = new Trail(scene, { color: new THREE.Color(0.75, 0.85, 1.0), coreColor: new THREE.Color(1.6, 1.8, 2.2), life: 0.14, intensity: 0.95, baseFade: 0.3 });
    this.bossTrail = new Trail(scene, {
      color: new THREE.Color(1.5, 0.12, 0.08),
      coreColor: new THREE.Color(2.9, 1.15, 0.45),
      life: 0.28, max: 110, intensity: 1.35, baseFade: 0.06, wobble: 0.14,
    });
    this.bossTrailDark = new Trail(scene, {
      color: new THREE.Color(0.08, 0.01, 0.04),
      coreColor: new THREE.Color(0.32, 0.03, 0.08),
      life: 0.34, max: 110, intensity: 0.72, baseFade: 0.04, additive: false, wobble: 0.18,
    });
    this.dotTex = dotTex;

    // Pre-allocated flash lights.
    this.flashLights = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffb070, 0, 9, 2);
      scene.add(l);
      this.flashLights.push({ l, t: 0, dur: 1, peak: 0 });
    }
    // Billboard flashes.
    this.flashes = [];
    const flashMat = new THREE.SpriteMaterial({ map: dotTex, color: new THREE.Color(4, 3, 2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Sprite(flashMat.clone());
      s.visible = false;
      s.renderOrder = 8;
      scene.add(s);
      this.flashes.push({ s, t: 0, dur: 0.1, size: 1 });
    }

    // Shockwave rings.
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.86, 1, 72, 1);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uA: { value: 0 }, uCol: { value: new THREE.Color(2.0, 0.5, 0.18) } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uA; uniform vec3 uCol; varying vec2 vUv;
          void main(){ float r = length(vUv - 0.5) * 2.0; float e = smoothstep(0.86, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r));
            gl_FragColor = vec4(uCol * e * uA, 1.0); }`,
      }));
      m.visible = false;
      m.renderOrder = 6;
      scene.add(m);
      this.rings.push({ m, t: 0, dur: 0.7, r0: 0.5, r1: 10, active: false });
    }

    // Floor cracks (shared geometry).
    this.cracks = [];
    const ct = [crackTex(256, 404), crackTex(256, 505)];
    const crackGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(crackGeo, new THREE.MeshBasicMaterial({
        color: 0x000000, alphaMap: ct[i % 2], transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4,
      }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.008;
      m.visible = false;
      scene.add(m);
      this.cracks.push({ m, t: 0, dur: 9 });
    }

    // Persistent blood decals on the arena floor (pooled, shared geometry).
    this.bloods = [];
    const bt = [bloodTex(256, 601), bloodTex(256, 709), bloodTex(256, 823)];
    const bloodGeo = new THREE.PlaneGeometry(1, 1);
    const bloodCount = quality === 'high' ? 36 : 22;
    for (let i = 0; i < bloodCount; i++) {
      const m = new THREE.Mesh(bloodGeo, new THREE.MeshBasicMaterial({
        color: 0x5c0808, alphaMap: bt[i % bt.length], transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3,
      }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.009;
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
      this.bloods.push({ m, t: 999, dur: 45, peak: 0.75 });
    }

    // Rune circles (shared unit geometry scaled per radius).
    this.runeTex = runeCircleTex(256);
    this.runeGeo = new THREE.PlaneGeometry(2, 2);
    this.runes = [];

    // Dark crescents (projectile visuals). Built on demand, pooled.
    this.crescents = [];
  }

  setPixelRatio(px) {
    this.dust.mat.uniforms.uPx.value = px;
    this.glow.mat.uniforms.uPx.value = px;
  }

  flashLight(pos, color, peak, dur) {
    const f = this.flashLights.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
    f.l.position.copy(pos);
    f.l.color.set(color);
    f.peak = peak;
    f.t = 0;
    f.dur = dur;
  }

  flash(pos, size, color, dur = 0.09) {
    const f = this.flashes.find((x) => !x.s.visible) || this.flashes[0];
    f.s.visible = true;
    f.s.position.copy(pos);
    f.s.material.color.copy(color);
    f.size = size;
    f.t = 0;
    f.dur = dur;
    f.s.scale.setScalar(size);
  }

  // Metal on metal: the parry burst.
  parrySparks(pos, normal, big = true) {
    const n = big ? (this.q === 'high' ? 70 : 44) : 18;
    for (let i = 0; i < n; i++) {
      const d = _randHemi(normal, 0.85);
      const sp = (big ? 6 : 3.5) + Math.random() * (big ? 9 : 4);
      this.sparks.emit(pos.x, pos.y, pos.z, d.x * sp, d.y * sp + 1.5, d.z * sp, 0.25 + Math.random() * 0.45, 1);
    }
    for (let i = 0; i < (big ? 10 : 4); i++) {
      const d = _randHemi(normal, 1);
      this.glow.emit({ x: pos.x, y: pos.y, z: pos.z, vx: d.x * 2, vy: d.y * 2, vz: d.z * 2, life: 0.18 + Math.random() * 0.1, s0: 0.12, s1: 0.02, r: 3, g: 1.8, b: 0.9, drag: 6 });
    }
    this.flash(pos, big ? 1.1 : 0.5, _flashCol.setRGB(2.6, 2.0, 1.4), big ? 0.08 : 0.05);
    this.flashLight(pos, 0xffc080, big ? 22 : 8, big ? 0.2 : 0.1);
  }

  blockSparks(pos, normal) {
    this.parrySparks(pos, normal, false);
  }

  // Blade into armor/flesh. Boss bleeds noticeably less than the hero; both leave floor stains.
  hitBurst(pos, dir, kind = 'boss', heavy = false) {
    const dark = kind === 'boss';
    const n = dark ? (heavy ? 11 : 6) : (heavy ? 28 : 16);
    for (let i = 0; i < n; i++) {
      const d = _randHemi(dir, dark ? 0.55 : 0.65);
      const sp = (dark ? 1.2 : 1.7) + Math.random() * (heavy ? (dark ? 3.4 : 5.2) : (dark ? 2.2 : 3.4));
      this.dust.emit({
        x: pos.x, y: pos.y, z: pos.z, vx: d.x * sp, vy: d.y * sp + (dark ? 0.7 : 1.15), vz: d.z * sp,
        life: 0.35 + Math.random() * 0.4, s0: (dark ? 0.04 : 0.055) + Math.random() * 0.035, s1: dark ? 0.09 : 0.13,
        r: dark ? 0.14 : 0.44, g: dark ? 0.012 : 0.02, b: dark ? 0.018 : 0.02, a: 0.95, grav: 9.5, drag: 1.2,
      });
    }
    this.blood(pos, dir, kind, heavy);
    for (let i = 0; i < (heavy ? 14 : 6); i++) {
      const d = _randHemi(dir, 0.9);
      const sp = 3 + Math.random() * 6;
      this.sparks.emit(pos.x, pos.y, pos.z, d.x * sp, d.y * sp + 1, d.z * sp, 0.15 + Math.random() * 0.2, 0.7);
    }
    if (kind === 'boss') {
      // Embers knocked out of the cursed armour: fast, shrinking, gone quickly.
      for (let i = 0; i < 4; i++) {
        const d = _randHemi(dir, 0.8);
        const sp = 3 + Math.random() * 3;
        this.glow.emit({ x: pos.x, y: pos.y, z: pos.z, vx: d.x * sp, vy: d.y * sp + 0.5, vz: d.z * sp, life: 0.22 + Math.random() * 0.1, s0: 0.07, s1: 0.01, r: 1.8, g: 0.25, b: 0.08, drag: 4 });
      }
    }
  }

  blood(pos, dir, kind = 'boss', heavy = false) {
    const dark = kind === 'boss';
    const stains = dark ? (heavy ? 2 : 1) : (heavy ? 3 : 2);
    const dx = dir ? dir.x : 0;
    const dz = dir ? dir.z : 0;
    const dl = Math.hypot(dx, dz) || 1;
    const nx = dx / dl;
    const nz = dz / dl;
    for (let i = 0; i < stains; i++) {
      const b = this.bloods.find((x) => !x.m.visible) || this.bloods.reduce((a, c) => (a.t > c.t ? a : c));
      const spread = i === 0 ? 0.25 : 0.6 + Math.random() * 0.95;
      const sx = pos.x + nx * spread + (Math.random() - 0.5) * 0.45;
      const sz = pos.z + nz * spread + (Math.random() - 0.5) * 0.45;
      const base = dark ? (heavy ? 0.82 : 0.52) : (heavy ? 1.25 : 0.82);
      const size = base * (i === 0 ? 1 : 0.65 + Math.random() * 0.35) * (0.85 + Math.random() * 0.35);
      b.t = 0;
      b.dur = 45;
      b.peak = dark ? (heavy ? 0.68 : 0.52) : (heavy ? 0.88 : 0.76);
      b.m.visible = true;
      b.m.position.set(sx, 0.009 + (i % 3) * 0.0004, sz);
      b.m.scale.set(size, size * (0.78 + Math.random() * 0.45), 1);
      b.m.rotation.z = Math.random() * Math.PI * 2;
      b.m.material.color.setHex(dark ? 0x2c0508 : 0x5c0808);
      b.m.material.opacity = b.peak;
    }
  }

  dustBurst(pos, count, spread = 1, size = 0.5, color = [0.22, 0.2, 0.18], up = 0.6) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.6 + Math.random() * 1.8) * spread;
      this.dust.emit({
        x: pos.x + Math.cos(a) * 0.2, y: pos.y + 0.05, z: pos.z + Math.sin(a) * 0.2,
        vx: Math.cos(a) * sp, vy: Math.random() * up + 0.1, vz: Math.sin(a) * sp,
        life: 0.7 + Math.random() * 0.8, s0: size * 0.4, s1: size * (1.1 + Math.random() * 0.6),
        r: color[0], g: color[1], b: color[2], a: 0.5, drag: 2.4,
      });
    }
  }

  ring(pos, r1, dur, color = new THREE.Color(2.0, 0.5, 0.18)) {
    const r = this.rings.find((x) => !x.active) || this.rings[0];
    r.active = true;
    r.t = 0;
    r.dur = dur;
    r.r1 = r1;
    r.m.position.set(pos.x, 0.05, pos.z);
    r.m.material.uniforms.uCol.value.copy(color);
    r.m.visible = true;
    return r;
  }

  crack(pos, size, rot = Math.random() * 6.28) {
    const c = this.cracks.reduce((a, b) => (a.t > b.t ? a : b));
    c.t = 0;
    c.m.visible = true;
    c.m.position.set(pos.x, 0.008, pos.z);
    c.m.scale.set(size, size, 1);
    c.m.rotation.z = rot;
    c.m.material.opacity = 0.85;
  }

  // Rune circle that charges and then detonates; returns a handle.
  rune(pos, radius, delay) {
    const m = new THREE.Mesh(this.runeGeo, new THREE.MeshBasicMaterial({
      map: this.runeTex, color: new THREE.Color(0, 0, 0), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -5,
    }));
    m.material.alphaMap = this.runeTex;
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.012, pos.z);
    m.scale.set(radius, radius, 1);
    m.renderOrder = 3;
    this.scene.add(m);
    const h = { m, t: 0, delay, radius, pos: pos.clone(), done: false, exploded: false };
    this.runes.push(h);
    return h;
  }

  explode(pos, radius) {
    for (let i = 0; i < (this.q === 'high' ? 34 : 20); i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * radius * 0.7;
      this.glow.emit({
        x: pos.x + Math.cos(a) * r, y: 0.1, z: pos.z + Math.sin(a) * r,
        vx: Math.cos(a) * 0.6, vy: 3 + Math.random() * 6, vz: Math.sin(a) * 0.6,
        life: 0.45 + Math.random() * 0.4, s0: 0.5, s1: 0.1, r: 2.6, g: 0.4, b: 0.12, drag: 2.5,
      });
      this.dust.emit({
        x: pos.x + Math.cos(a) * r, y: 0.2, z: pos.z + Math.sin(a) * r,
        vx: Math.cos(a) * 1.2, vy: 1.5 + Math.random() * 2.5, vz: Math.sin(a) * 1.2,
        life: 1.2 + Math.random() * 0.8, s0: 0.4, s1: 1.4, r: 0.06, g: 0.03, b: 0.03, a: 0.7, drag: 1.6,
      });
    }
    for (let i = 0; i < 14; i++) {
      const d = _randHemi(_up, 0.7);
      const sp = 4 + Math.random() * 7;
      this.sparks.emit(pos.x, 0.2, pos.z, d.x * sp, d.y * sp, d.z * sp, 0.3 + Math.random() * 0.3, 0.8);
    }
    this.flash(_v.set(pos.x, 0.8, pos.z), radius * 1.6, _flashCol.setRGB(2.2, 0.45, 0.15), 0.14);
    this.flashLight(_v.set(pos.x, 1.2, pos.z), 0xff4a20, 28, 0.3);
    this.ring(pos, radius * 1.25, 0.35, _ringCol.setRGB(2.4, 0.4, 0.12));
    this.crack(pos, radius * 1.4);
  }

  // Flames licking along the demon king's blade (warm orange-red in phase 1, darker crimson-violet in phase 2).
  bladeFire(base, tip, rate, dt, p2 = 1) {
    const n = Math.floor(rate * dt + Math.random());
    const dark = p2 >= 0.5;
    for (let i = 0; i < n; i++) {
      const u = Math.pow(Math.random(), 0.72);
      _v.lerpVectors(base, tip, u);
      this.glow.emit({
        x: _v.x + (Math.random() - 0.5) * 0.06, y: _v.y + (Math.random() - 0.5) * 0.06, z: _v.z + (Math.random() - 0.5) * 0.06,
        vx: (Math.random() - 0.5) * 0.3,
        vy: dark ? 1.0 + Math.random() * 0.9 : 0.85 + Math.random() * 0.75,
        vz: (Math.random() - 0.5) * 0.3,
        life: dark ? 0.28 + Math.random() * 0.26 : 0.24 + Math.random() * 0.22,
        s0: dark ? 0.18 + Math.random() * 0.06 : 0.13 + Math.random() * 0.05,
        s1: dark ? 0.03 : 0.02,
        r: dark ? 2.4 : 2.6,
        g: dark ? 0.18 : 0.58 + Math.random() * 0.25,
        b: dark ? 0.36 : 0.12,
        drag: 1.5,
      });
      if (Math.random() < (dark ? 0.38 : 0.22)) {
        this.dust.emit({
          x: _v.x, y: _v.y + 0.05, z: _v.z, vx: 0, vy: 1.1, vz: 0,
          life: 0.6, s0: 0.1, s1: 0.32,
          r: 0.03, g: dark ? 0.0 : 0.015, b: dark ? 0.02 : 0.01, a: 0.6, drag: 1,
        });
      }
    }
  }

  // Heat leaking from the joints: tiny embers that rise and drift, the odd spark that
  // spits out, and thin dark smoke. points: [{ p: Vector3 world, r, heat }].
  smoulder(points, rate, dt) {
    for (const s of points) {
      const n = Math.floor(rate * s.heat * dt + Math.random());
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const x = s.p.x + Math.cos(a) * s.r;
        const z = s.p.z + Math.sin(a) * s.r;
        const y = s.p.y + (Math.random() - 0.5) * 0.05;
        const out = 0.15 + Math.random() * 0.25;
        this.glow.emit({
          x, y, z, vx: Math.cos(a) * out + (Math.random() - 0.5) * 0.2, vy: 0.35 + Math.random() * 0.7, vz: Math.sin(a) * out + (Math.random() - 0.5) * 0.2,
          life: 0.7 + Math.random() * 1.0, s0: 0.055 + Math.random() * 0.05, s1: 0.008,
          r: 2.4, g: 0.55 + Math.random() * 0.4, b: 0.12, drag: 1.1,
        });
        if (Math.random() < 0.45) {
          this.dust.emit({
            x, y: y + 0.04, z, vx: Math.cos(a) * 0.08, vy: 0.3 + Math.random() * 0.3, vz: Math.sin(a) * 0.08,
            life: 1.4 + Math.random() * 1.2, s0: 0.1, s1: 0.5, r: 0.05, g: 0.04, b: 0.04, a: 0.3, drag: 0.8,
          });
        }
        // Heat bloom hugging the seam: a big, dim, slow glow that softens the hard line.
        if (Math.random() < 0.35) {
          this.glow.emit({
            x: s.p.x, y: s.p.y, z: s.p.z, vx: 0, vy: 0.12, vz: 0,
            life: 0.5 + Math.random() * 0.4, s0: s.r * 2.2, s1: s.r * 2.8, r: 0.55, g: 0.14, b: 0.035, drag: 2,
          });
        }
        if (Math.random() < 0.05) {
          this.sparks.emit(x, y, z, Math.cos(a) * 1.4, 0.8 + Math.random() * 1.2, Math.sin(a) * 1.4, 0.35 + Math.random() * 0.3, 0.8);
        }
      }
    }
  }

  // Viewer lab: the demon king's blade is never cold. Embers drift up off the edge and a dim
  // heat halo hugs it; charge (0..1, rises into each strike) feeds both, and phase 2 (p2 0..1)
  // turns it crimson, thicker, and adds the dark fire on top.
  bladeAura(base, tip, charge, p2, dt, emitFire = true) {
    const rate = (10 + 40 * charge) * (1 + 1.6 * p2);
    const n = Math.floor(rate * dt + Math.random());
    for (let i = 0; i < n; i++) {
      const u = 0.15 + Math.random() * 0.85;
      _v.lerpVectors(base, tip, u);
      const violet = p2 > 0.3 && Math.random() < 0.3 * p2;
      this.glow.emit({
        x: _v.x + (Math.random() - 0.5) * 0.05, y: _v.y + (Math.random() - 0.5) * 0.05, z: _v.z + (Math.random() - 0.5) * 0.05,
        vx: (Math.random() - 0.5) * 0.4, vy: 0.5 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 0.4,
        life: 0.35 + Math.random() * 0.35, s0: 0.06 + 0.05 * p2 + 0.04 * charge, s1: 0.01,
        r: violet ? 2.0 : 2.4 + 0.2 * p2, g: violet ? 0.15 : 0.7 - 0.4 * p2, b: violet ? 0.5 : 0.16, drag: 1.6,
      });
      if (Math.random() < 0.06 + 0.1 * charge) {
        this.sparks.emit(_v.x, _v.y, _v.z, (Math.random() - 0.5) * 2.2, 0.6 + Math.random() * 1.6, (Math.random() - 0.5) * 2.2, 0.2 + Math.random() * 0.2, 0.8 + 0.3 * p2);
      }
    }
    const hn = Math.floor((6 + 10 * charge) * (1 + p2) * dt + Math.random());
    for (let i = 0; i < hn; i++) {
      _v.lerpVectors(base, tip, 0.1 + Math.random() * 0.9);
      this.glow.emit({
        x: _v.x, y: _v.y, z: _v.z, vx: 0, vy: 0.15, vz: 0,
        life: 0.25 + Math.random() * 0.1, s0: 0.2 + 0.12 * p2, s1: 0.3 + 0.15 * p2,
        r: 0.5 * (1 + 0.7 * charge), g: 0.11 * (1 + 0.4 * charge) * (1 - 0.4 * p2), b: 0.04 + 0.06 * p2, drag: 3,
      });
    }
    if (emitFire) {
      const fireRate = p2 > 0.5 ? (48 + 72 * charge) * p2 : (30 + 42 * charge);
      this.bladeFire(base, tip, fireRate, dt, p2);
    }
  }

  // Viewer lab: inward-sucking dark violet wisps & smoke just before a blink vanish.
  blinkGather(pos, dt) {
    const n = Math.floor(42 * dt + Math.random());
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const rad = 0.9 + Math.random() * 1.2;
      const sx = pos.x + Math.cos(a) * rad;
      const sy = 0.4 + Math.random() * 2.2;
      const sz = pos.z + Math.sin(a) * rad;
      const inv = 1 / Math.max(0.4, rad);
      const sp = 3.2 + Math.random() * 2.4;
      const vx = (pos.x - sx) * inv * sp;
      const vy = (1.4 - sy) * inv * sp * 0.7;
      const vz = (pos.z - sz) * inv * sp;
      this.glow.emit({
        x: sx, y: sy, z: sz, vx, vy, vz,
        life: 0.28 + Math.random() * 0.16, s0: 0.14, s1: 0.03,
        r: 1.5, g: 0.18, b: 2.3, drag: 1.1,
      });
      if (Math.random() < 0.45) {
        this.dust.emit({
          x: sx, y: sy, z: sz, vx: vx * 0.8, vy: vy * 0.8, vz: vz * 0.8,
          life: 0.36 + Math.random() * 0.18, s0: 0.26, s1: 0.08,
          r: 0.09, g: 0.03, b: 0.14, a: 0.65, drag: 1.2,
        });
      }
    }
  }

  // Viewer lab: sharp red cross-shaped glint flare + radiating horizontal/vertical streaks.
  crossGlint(pos) {
    this.flash(pos, 2.2, _flashCol.setRGB(6, 0.55, 0.25), 0.28);
    this.flashLight(pos, 0xff2410, 22, 0.38);
    for (let i = 0; i < 20; i++) {
      const horiz = i < 12;
      const sign = i % 2 === 0 ? 1 : -1;
      const sp = 4.5 + Math.random() * 7.5;
      if (horiz) {
        this.sparks.emit(pos.x, pos.y, pos.z, sign * sp, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.6, 0.16 + Math.random() * 0.14, 1.3);
      } else {
        this.sparks.emit(pos.x, pos.y, pos.z, (Math.random() - 0.5) * 0.5, sign * sp * 0.8, (Math.random() - 0.5) * 0.5, 0.14 + Math.random() * 0.12, 1.3);
      }
    }
  }

  // Viewer lab: continuous spark stream, embers, and thin dark smoke from a blade dragging the floor.
  floorScrape(pos, forward, dt) {
    const fxD = forward ? forward.x : 0;
    const fzD = forward ? forward.z : 1;
    const n = Math.floor(65 * dt + Math.random());
    for (let i = 0; i < n; i++) {
      const back = -1.8 - Math.random() * 3.6;
      const side = (Math.random() - 0.5) * 2.4;
      const vx = fxD * back - fzD * side;
      const vz = fzD * back + fxD * side;
      this.sparks.emit(pos.x, 0.08, pos.z, vx, 1.2 + Math.random() * 2.8, vz, 0.22 + Math.random() * 0.2, 1.15);
      if (Math.random() < 0.55) {
        this.glow.emit({
          x: pos.x + (Math.random() - 0.5) * 0.2, y: 0.08, z: pos.z + (Math.random() - 0.5) * 0.2,
          vx: vx * 0.35, vy: 0.6 + Math.random() * 1.4, vz: vz * 0.35,
          life: 0.32 + Math.random() * 0.24, s0: 0.18, s1: 0.04,
          r: 2.6, g: 0.38, b: 0.1, drag: 1.8,
        });
      }
      if (Math.random() < 0.35) {
        this.dust.emit({
          x: pos.x, y: 0.12, z: pos.z,
          vx: vx * 0.2, vy: 0.5 + Math.random() * 0.8, vz: vz * 0.2,
          life: 0.65 + Math.random() * 0.4, s0: 0.16, s1: 0.48,
          r: 0.07, g: 0.04, b: 0.04, a: 0.45, drag: 1.5,
        });
      }
    }
  }

  // Embers & shadow flecks shed along the demon king's swinging blade.
  bossSwingSparks(base, tip, phase2 = false) {
    for (let i = 0; i < (phase2 ? 4 : 2); i++) {
      const u = 0.35 + Math.random() * 0.65;
      _v.lerpVectors(base, tip, u);
      this.sparks.emit(
        _v.x, _v.y, _v.z,
        (Math.random() - 0.5) * 4.5, 0.8 + Math.random() * 2.5, (Math.random() - 0.5) * 4.5,
        0.22 + Math.random() * 0.26, phase2 ? 1.15 : 0.9,
      );
      this.glow.emit({
        x: _v.x, y: _v.y, z: _v.z,
        vx: (Math.random() - 0.5) * 1.4, vy: 0.6 + Math.random() * 1.3, vz: (Math.random() - 0.5) * 1.4,
        life: 0.28 + Math.random() * 0.24, s0: phase2 ? 0.2 : 0.14, s1: 0.02,
        r: phase2 ? 2.4 : 1.7, g: phase2 ? 0.18 : 0.14, b: phase2 ? 0.36 : 0.08, drag: 2.2,
      });
    }
  }

  // Rising golden-white motes as the fallen hero dissolves into light.
  dissolveLight(points, count) {
    for (let i = 0; i < count; i++) {
      const p = points[Math.floor(Math.random() * points.length)];
      const ox = (Math.random() - 0.5) * 0.55;
      const oz = (Math.random() - 0.5) * 0.55;
      this.glow.emit({
        x: p.x + ox, y: Math.max(0.06, p.y + (Math.random() - 0.5) * 0.25), z: p.z + oz,
        vx: ox * 0.7 + (Math.random() - 0.5) * 0.35, vy: 1.0 + Math.random() * 2.6, vz: oz * 0.7 + (Math.random() - 0.5) * 0.35,
        life: 0.9 + Math.random() * 1.1, s0: 0.09 + Math.random() * 0.1, s1: 0.01,
        r: 2.4, g: 2.15 + Math.random() * 0.35, b: 1.45 + Math.random() * 0.5, drag: 0.85,
      });
      if (Math.random() < 0.35) {
        this.sparks.emit(
          p.x + ox, Math.max(0.08, p.y), p.z + oz,
          ox * 1.2, 1.8 + Math.random() * 2.4, oz * 1.2,
          0.45 + Math.random() * 0.45, 0.95,
        );
      }
    }
  }

  // Ash peeling off a dying body.
  ashFrom(points, count) {
    for (let i = 0; i < count; i++) {
      const p = points[Math.floor(Math.random() * points.length)];
      this.dust.emit({
        x: p.x + (Math.random() - 0.5) * 0.5, y: p.y + (Math.random() - 0.5) * 0.4, z: p.z + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * 0.4, vy: 0.6 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.4,
        life: 1.6 + Math.random() * 1.4, s0: 0.12, s1: 0.4, r: 0.08, g: 0.07, b: 0.07, a: 0.8, drag: 0.6,
      });
      if (Math.random() < 0.5) {
        this.glow.emit({
          x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 0.5, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 0.5,
          life: 1 + Math.random(), s0: 0.06, s1: 0.01, r: 2.6, g: 0.7, b: 0.2, drag: 0.5,
        });
      }
    }
  }

  // Crescent visual for a dark wave; vertical rotates it onto its side.
  crescent(vertical) {
    let c = this.crescents.find((x) => !x.g.visible);
    if (!c) {
      const g = new THREE.Group();
      const arc = (inner, outer, mat) => {
        const geo = new THREE.RingGeometry(inner, outer, 40, 1, Math.PI * 0.18, Math.PI * 0.64);
        // Arc bulges toward +Z (travel direction), front edge at the origin.
        geo.rotateX(-Math.PI / 2);
        geo.rotateY(Math.PI);
        geo.translate(0, 0, -1.9);
        return new THREE.Mesh(geo, mat);
      };
      // Dark blade of shadow; only the leading edge burns.
      const core = arc(1.35, 2.02, new THREE.MeshBasicMaterial({ color: 0x070103, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
      const rim = arc(2.0, 2.14, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.08, 0.06), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85 }));
      const inner = arc(2.02, 2.06, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.32, 0.16), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      core.renderOrder = 5;
      rim.renderOrder = 6;
      inner.renderOrder = 6;
      g.add(core, rim, inner);
      g.renderOrder = 6;
      this.scene.add(g);
      c = { g };
      this.crescents.push(c);
    }
    c.g.visible = true;
    c.vertical = vertical;
    return c;
  }

  update(dt) {
    this.dust.update(dt);
    this.glow.update(dt);
    this.sparks.update(dt);
    this.heroTrail.update(dt);
    this.bossTrail.update(dt);
    this.bossTrailDark.update(dt);
    for (const f of this.flashLights) {
      f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      f.l.intensity = f.peak * Math.pow(1 - u, 2);
    }
    for (const f of this.flashes) {
      if (!f.s.visible) continue;
      f.t += dt;
      const u = f.t / f.dur;
      if (u >= 1) {
        f.s.visible = false;
        continue;
      }
      f.s.material.opacity = 1 - u;
      f.s.scale.setScalar(f.size * (1 + u * 0.4));
    }
    for (const r of this.rings) {
      if (!r.active) continue;
      r.t += dt;
      const u = r.t / r.dur;
      if (u >= 1) {
        r.active = false;
        r.m.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - u, 2);
      const rad = r.r0 + (r.r1 - r.r0) * e;
      r.m.scale.set(rad, 1, rad);
      r.m.material.uniforms.uA.value = (1 - u) * 1.4;
      r.radius = rad;
    }
    for (const c of this.cracks) {
      if (!c.m.visible) continue;
      c.t += dt;
      if (c.t > c.dur) {
        c.m.visible = false;
        continue;
      }
      c.m.material.opacity = 0.85 * Math.min(1, (c.dur - c.t) / 2);
    }
    for (const b of this.bloods) {
      if (!b.m.visible) continue;
      b.t += dt;
      if (b.t > b.dur) {
        b.m.visible = false;
        continue;
      }
      b.m.material.opacity = b.peak * Math.min(1, (b.dur - b.t) / 6);
    }
  }

  clearAll() {
    this.dust.clear();
    this.glow.clear();
    this.sparks.clear();
    this.heroTrail.clear();
    this.bossTrail.clear();
    this.bossTrailDark.clear();
    for (const r of this.runes) {
      this.scene.remove(r.m);
      r.m.material.dispose();
    }
    this.runes.length = 0;
    for (const c of this.crescents) c.g.visible = false;
    for (const c of this.cracks) c.m.visible = false;
    for (const b of this.bloods) {
      b.m.visible = false;
      b.t = 999;
    }
    for (const r of this.rings) {
      r.active = false;
      r.m.visible = false;
    }
  }
}

function _randHemi(n, spread) {
  _rh.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
  if (_rh.dot(n) < 0) _rh.multiplyScalar(-1);
  return _rh.lerp(n, 1 - spread).normalize();
}

export function randHemi(n, spread) {
  return _randHemi(n, spread).clone();
}
