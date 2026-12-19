// Verlet cloth for capes. The top row is pinned to points on the wearer's shoulders,
// the rest swings with gravity, drag and a slow gusty wind, and is pushed out of a few
// body spheres so it drapes over the back instead of through it.

import * as THREE from 'three';

export class Cloth {
  // anchors(i, out): writes the world position of top-row particle i into `out`.
  constructor({ nx, ny, width, length, material, anchors, colliders, gravity = 9.8, drag = 0.985, stiffness = 1, wind = 1 }) {
    this.nx = nx;
    this.ny = ny;
    this.width = width;
    this.length = length;
    this.anchors = anchors;
    this.colliders = colliders; // () => [{ c: Vector3, r }]
    this.gravity = gravity;
    this.drag = drag;
    this.stiffness = stiffness;
    this.windAmt = wind;
    this.n = nx * ny;
    this.pos = new Float32Array(this.n * 3);
    this.prev = new Float32Array(this.n * 3);
    this.restX = width / (nx - 1);
    this.restY = length / (ny - 1);
    this.time = 0;
    this.extraForce = new THREE.Vector3();

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(new Float32Array(this.n * 3), 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    const uv = new Float32Array(this.n * 2);
    const idx = [];
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        uv[i * 2] = x / (nx - 1);
        uv[i * 2 + 1] = 1 - y / (ny - 1);
        if (x < nx - 1 && y < ny - 1) {
          const a = i;
          const b = i + 1;
          const c = i + nx;
          const d = i + nx + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.geo = geo;
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    if (material.map || material.alphaMap) {
      this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: material.map,
        alphaTest: material.alphaTest || 0.5,
      });
    }
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this.reset();
  }

  reset() {
    const a = this._a;
    const b = this._b;
    for (let x = 0; x < this.nx; x++) {
      this.anchors(x, a);
      for (let y = 0; y < this.ny; y++) {
        const i = (y * this.nx + x) * 3;
        this.pos[i] = a.x;
        this.pos[i + 1] = a.y - y * this.restY;
        this.pos[i + 2] = a.z;
      }
    }
    // Hang it once behind the body so the first frame isn't a collapse.
    this.anchors(Math.floor(this.nx / 2), b);
    this.prev.set(this.pos);
    for (let k = 0; k < 40; k++) this.step(1 / 60, true);
  }

  step(dt, settling = false) {
    this.time += dt;
    const { nx, ny, pos, prev } = this;
    const g = this.gravity * dt * dt;
    const wt = this.time;
    const windX = (Math.sin(wt * 0.7) * 0.6 + Math.sin(wt * 1.9 + 1.3) * 0.3) * this.windAmt;
    const windZ = (Math.cos(wt * 0.5) * 0.4 + 0.25) * this.windAmt;
    const ex = this.extraForce;
    // Integrate.
    for (let y = 1; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = (y * nx + x) * 3;
        const vx = (pos[i] - prev[i]) * this.drag;
        const vy = (pos[i + 1] - prev[i + 1]) * this.drag;
        const vz = (pos[i + 2] - prev[i + 2]) * this.drag;
        prev[i] = pos[i];
        prev[i + 1] = pos[i + 1];
        prev[i + 2] = pos[i + 2];
        const flutter = Math.sin(wt * 3.1 + x * 0.9 + y * 0.5) * 0.35 + 0.65;
        const k = (y / ny) * flutter * dt * dt;
        pos[i] += vx + (windX + ex.x) * k;
        pos[i + 1] += vy - g + ex.y * k;
        pos[i + 2] += vz + (windZ + ex.z) * k;
      }
    }
    // Pin top row.
    const a = this._a;
    for (let x = 0; x < nx; x++) {
      this.anchors(x, a);
      const i = x * 3;
      pos[i] = a.x;
      pos[i + 1] = a.y;
      pos[i + 2] = a.z;
      prev[i] = a.x;
      prev[i + 1] = a.y;
      prev[i + 2] = a.z;
    }
    const cols = this.colliders ? this.colliders() : [];
    const iters = settling ? 2 : 3;
    for (let it = 0; it < iters; it++) {
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          const i = y * nx + x;
          if (x < nx - 1) this._satisfy(i, i + 1, this.restX, y === 0);
          if (y < ny - 1) this._satisfy(i, i + nx, this.restY, y === 0);
          if (x < nx - 1 && y < ny - 1) this._satisfy(i, i + nx + 1, Math.hypot(this.restX, this.restY), y === 0);
          if (x > 0 && y < ny - 1) this._satisfy(i, i + nx - 1, Math.hypot(this.restX, this.restY), y === 0);
          if (y < ny - 2) this._satisfy(i, i + nx * 2, this.restY * 2, y === 0, 0.5);
        }
      }
      // Body spheres + ground.
      for (let p = nx; p < this.n; p++) {
        const i = p * 3;
        for (let c = 0; c < cols.length; c++) {
          const col = cols[c];
          const dx = pos[i] - col.c.x;
          const dy = pos[i + 1] - col.c.y;
          const dz = pos[i + 2] - col.c.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < col.r * col.r && d2 > 1e-8) {
            const d = Math.sqrt(d2);
            const push = (col.r - d) / d;
            pos[i] += dx * push;
            pos[i + 1] += dy * push;
            pos[i + 2] += dz * push;
          }
        }
        if (pos[i + 1] < 0.02) pos[i + 1] = 0.02;
      }
    }
  }

  _satisfy(a, b, rest, pinA, stiff = 1) {
    const p = this.pos;
    const ia = a * 3;
    const ib = b * 3;
    const dx = p[ib] - p[ia];
    const dy = p[ib + 1] - p[ia + 1];
    const dz = p[ib + 2] - p[ia + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    const diff = ((d - rest) / d) * this.stiffness * stiff;
    if (pinA) {
      p[ib] -= dx * diff;
      p[ib + 1] -= dy * diff;
      p[ib + 2] -= dz * diff;
    } else {
      const h = diff * 0.5;
      p[ia] += dx * h;
      p[ia + 1] += dy * h;
      p[ia + 2] += dz * h;
      p[ib] -= dx * h;
      p[ib + 1] -= dy * h;
      p[ib + 2] -= dz * h;
    }
  }

  update(dt) {
    // Fixed sub-steps keep the cloth stable through slow-mo and hitches.
    const h = 1 / 90;
    this._acc = (this._acc || 0) + Math.min(dt, 0.05);
    let n = 0;
    while (this._acc >= h && n < 6) {
      this.step(h);
      this._acc -= h;
      n++;
    }
    const attr = this.geo.attributes.position;
    attr.array.set(this.pos);
    attr.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
  }
}
