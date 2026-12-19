// Particles for the road scene: soft puffs (wind off the trucks, landing dust, smoke) as one
// Points cloud, and tumbling voxel debris as one InstancedMesh with per-instance colour.

import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

export class CrossyFX {
  constructor(scene, dot, quality) {
    this.scene = scene;
    const max = quality === 'low' ? 260 : 480;
    this.max = max;
    this.p = [];
    this._pPool = [];
    this._lastPuff = -1;
    this._lastDebris = -1;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTex: { value: dot }, uScale: { value: 100 } },
      vertexShader: /* glsl */ `
        attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vCol;
        void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uScale; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; varying vec4 vCol;
        void main(){ float a = texture2D(uTex, gl_PointCoord).a * vCol.a; if (a < 0.01) discard; gl_FragColor = vec4(vCol.rgb, a); }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);

    // Debris cubes.
    this.dmax = 160;
    this.d = [];
    this._dPool = [];
    this.cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2 }), this.dmax);
    this.cubes.castShadow = true;
    this.cubes.count = 0;
    this.cubes.frustumCulled = false;
    for (let i = 0; i < this.dmax; i++) this.cubes.setColorAt(i, _c.set(0xffffff));
    scene.add(this.cubes);
  }

  // World units -> pixels for point sprites (orthographic: constant).
  setPointScale(pxPerUnit) {
    this.mat.uniforms.uScale.value = pxPerUnit;
  }

  puff(o) {
    const q = this.p.length >= this.max ? this.p.shift() : (this._pPool.pop() || {});
    q.x = o.x; q.y = o.y; q.z = o.z;
    q.vx = o.vx || 0; q.vy = o.vy || 0; q.vz = o.vz || 0;
    q.life = o.life; q.t = 0; q.s0 = o.s0; q.s1 = o.s1;
    q.r = o.r; q.g = o.g; q.b = o.b; q.a = o.a ?? 0.6;
    q.grav = o.grav || 0; q.drag = o.drag ?? 2;
    this.p.push(q);
  }

  wind(x, y, z, dir, speed, hot = false) {
    this.puff({
      x, y, z, vx: dir * (0.6 + Math.random() * 0.8) - dir * speed * 0.05, vy: Math.random() * 0.2, vz: (Math.random() - 0.5) * 0.4,
      life: 0.35 + Math.random() * 0.25, s0: 0.12, s1: 0.32,
      r: hot ? 1.0 : 0.95, g: hot ? 0.75 : 0.97, b: hot ? 0.85 : 1.0, a: hot ? 0.45 : 0.32, drag: 3,
    });
  }

  dust(x, y, z, n = 6, color = [0.92, 0.9, 0.84]) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.6 + Math.random() * 0.9;
      this.puff({ x, y: y + 0.03, z, vx: Math.cos(a) * sp, vy: 0.3 + Math.random() * 0.4, vz: Math.sin(a) * sp, life: 0.3 + Math.random() * 0.2, s0: 0.1, s1: 0.22, r: color[0], g: color[1], b: color[2], a: 0.55, drag: 5 });
    }
  }

  smoke(x, y, z, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.puff({ x: x + Math.cos(a) * 0.2, y, z: z + Math.sin(a) * 0.2, vx: Math.cos(a) * 1.2, vy: 0.8 + Math.random(), vz: Math.sin(a) * 1.2, life: 0.8 + Math.random() * 0.6, s0: 0.25, s1: 0.8, r: 0.35, g: 0.34, b: 0.36, a: 0.5, drag: 2 });
    }
  }

  sparkle(x, y, z, n = 14, col = [1, 0.95, 0.7]) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.puff({ x: x + Math.cos(a) * 0.5, y: y + Math.random() * 1.2, z: z + Math.sin(a) * 0.5, vx: 0, vy: 0.6 + Math.random() * 0.8, vz: 0, life: 0.6 + Math.random() * 0.5, s0: 0.12, s1: 0.0, r: col[0], g: col[1], b: col[2], a: 0.9, drag: 1 });
    }
  }

  // Voxel chunks: { x, y, z, vx, vy, vz, size, color }
  debris(x, y, z, n, colors, dir = 0, force = 6) {
    for (let i = 0; i < n; i++) {
      const b = this.d.length >= this.dmax ? this.d.shift() : (this._dPool.pop() || {});
      const a = Math.random() * Math.PI * 2;
      const sp = force * (0.3 + Math.random());
      b.x = x; b.y = y + Math.random() * 0.8; b.z = z;
      b.vx = Math.cos(a) * sp * 0.6 + dir * force; b.vy = 2 + Math.random() * force; b.vz = Math.sin(a) * sp * 0.6;
      b.rx = Math.random() * 6; b.ry = Math.random() * 6; b.wx = (Math.random() - 0.5) * 20; b.wy = (Math.random() - 0.5) * 20;
      b.s = 0.06 + Math.random() * 0.1; b.c = colors[Math.floor(Math.random() * colors.length)]; b.t = 0; b.life = 2 + Math.random();
      this.d.push(b);
    }
  }

  update(dt) {
    // Puffs.
    const arr = this.p;
    let w = 0;
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      q.t += dt;
      if (q.t >= q.life) {
        this._pPool.push(q);
        continue;
      }
      const k = Math.exp(-q.drag * dt);
      q.vx *= k;
      q.vy = q.vy * k - q.grav * dt;
      q.vz *= k;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      arr[w++] = q;
    }
    arr.length = w;
    if (w > 0 || this._lastPuff !== 0) {
      this._lastPuff = w;
      const pos = this.pos;
      const col = this.col;
      const size = this.size;
      for (let i = 0; i < w; i++) {
        const q = arr[i];
        const u = q.t / q.life;
        pos[i * 3] = q.x;
        pos[i * 3 + 1] = q.y;
        pos[i * 3 + 2] = q.z;
        col[i * 4] = q.r;
        col[i * 4 + 1] = q.g;
        col[i * 4 + 2] = q.b;
        col[i * 4 + 3] = q.a * (1 - u) * Math.min(1, u * 8);
        size[i] = q.s0 + (q.s1 - q.s0) * u;
      }
      const g = this.points.geometry;
      g.setDrawRange(0, w);
      g.attributes.position.needsUpdate = true;
      g.attributes.aCol.needsUpdate = true;
      g.attributes.aSize.needsUpdate = true;
    }

    // Debris: gravity, bounce, settle, shrink out.
    let n = 0;
    const d = this.d;
    let wd = 0;
    for (let i = 0; i < d.length; i++) {
      const b = d[i];
      b.t += dt;
      if (b.t > b.life) {
        this._dPool.push(b);
        continue;
      }
      b.vy -= 22 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.y < b.s / 2 - 0.1) {
        b.y = b.s / 2 - 0.1;
        b.vy *= -0.35;
        b.vx *= 0.6;
        b.vz *= 0.6;
        b.wx *= 0.6;
        b.wy *= 0.6;
      }
      b.rx += b.wx * dt;
      b.ry += b.wy * dt;
      const sc = b.s * Math.min(1, (b.life - b.t) * 3);
      _m.compose(_p.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(b.rx, b.ry, 0)), _s.set(sc, sc, sc));
      this.cubes.setMatrixAt(n, _m);
      this.cubes.setColorAt(n, _c.set(b.c));
      n++;
      d[wd++] = b;
    }
    d.length = wd;
    if (n > 0 || this._lastDebris !== 0) {
      this._lastDebris = n;
      this.cubes.count = n;
      this.cubes.instanceMatrix.needsUpdate = true;
      if (this.cubes.instanceColor) this.cubes.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.points, this.cubes);
    this.points.geometry.dispose();
    this.mat.dispose();
    this.cubes.geometry.dispose();
    this.cubes.material.dispose();
    this.cubes.dispose();
  }
}
