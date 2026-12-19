// Verlet cloth for capes. The top row is pinned to points on the wearer's shoulders,
// the rest swings with gravity, drag and a slow gusty wind, and is pushed out of the
// wearer's body so it drapes over the back instead of through it.
//
// colliders() returns any mix of
//   { c: Vector3, r }                 sphere
//   { a: Vector3, b: Vector3, r }     capsule (limbs)
//   { inv: Matrix4, m: Matrix4, h: Vector3 }   box, centred in its own frame (torso);
//                                     particles are pushed out sideways or front/back,
//                                     never up or down, so it cannot fling the hem.

import * as THREE from 'three';

export class Cloth {
  // anchors(i, out): writes the world position of top-row particle i into `out`.
  // Optional tuning (defaults keep the original behaviour):
  //   weight      extra gravity toward the hem (0.6 = the bottom row is 60 % heavier), so it
  //               lags and swings like heavy wool instead of floating
  //   ripple      time scale of the billow ripples / gust flutter (<1 = slower, broader folds)
  //   rippleAmp   size of those ripples
  //   iterations  constraint passes per step (more = less stretchy)
  constructor({ nx, ny, width, length, material, anchors, colliders, gravity = 9.8, drag = 0.985, stiffness = 1, wind = 1, billow = 0, backOnly = false, weight = 0, ripple = 1, rippleAmp = 1, iterations = 3 }) {
    this.weight = weight;
    this.ripple = ripple;
    this.rippleAmp = rippleAmp;
    this.iterations = iterations;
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
    this.backOnly = backOnly;
    // billow: a strong gusting wind from in front of the wearer that throws the cloth
    // out behind and to the side, with ripples running down it (m/s^2 at the hem).
    this.billow = billow;
    this.billowMul = 1;
    this._back = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this.n = nx * ny;
    this.pos = new Float32Array(this.n * 3);
    this.prev = new Float32Array(this.n * 3);
    this.restX = width / (nx - 1);
    this.restY = length / (ny - 1);
    this.restDiag = Math.hypot(this.restX, this.restY);
    this.restY2 = this.restY * 2;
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
    this._l = new THREE.Vector3();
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
    // Billow frame: "back" points from the ends of the pin line to its middle (behind the
    // wearer), "side" along the pin line.
    let B = 0;
    const bk = this._back;
    const sd = this._side;
    if (this.billow > 0) {
      const a = this._a;
      const b = this._b;
      this.anchors(0, a);
      this.anchors(nx - 1, b);
      sd.subVectors(b, a).setY(0);
      const mid = this._l;
      this.anchors(Math.floor(nx / 2), mid);
      bk.copy(mid).sub(a.add(b).multiplyScalar(0.5)).setY(0);
      if (bk.lengthSq() < 1e-6) bk.set(-sd.z, 0, sd.x);
      bk.normalize();
      sd.normalize();
      const rw = wt * this.ripple;
      const gust = 0.62 + 0.28 * Math.sin(rw * 1.3) + 0.16 * Math.sin(rw * 3.7 + 0.6) + 0.1 * Math.sin(rw * 0.37);
      B = this.billow * this.billowMul * gust;
    }
    // Integrate.
    const rt = wt * this.ripple;
    for (let y = 1; y < ny; y++) {
      const gy = g * (1 + this.weight * (y / (ny - 1)));
      for (let x = 0; x < nx; x++) {
        const i = (y * nx + x) * 3;
        const vx = (pos[i] - prev[i]) * this.drag;
        const vy = (pos[i + 1] - prev[i + 1]) * this.drag;
        const vz = (pos[i + 2] - prev[i + 2]) * this.drag;
        prev[i] = pos[i];
        prev[i + 1] = pos[i + 1];
        prev[i + 2] = pos[i + 2];
        const flutter = Math.sin(rt * 3.1 + x * 0.9 + y * 0.5) * 0.35 * this.rippleAmp + (1 - 0.35 * this.rippleAmp);
        const k = (y / ny) * flutter * dt * dt;
        pos[i] += vx + (windX + ex.x) * k;
        pos[i + 1] += vy - gy + ex.y * k;
        pos[i + 2] += vz + (windZ + ex.z) * k;
        if (B > 0) {
          const v = y / (ny - 1);
          // Ripples travelling down the cloth and across it; edges whip more than the middle.
          const edge = Math.abs(x / (nx - 1) - 0.5) * 2;
          const wave = (Math.sin(rt * 7.2 - y * 0.75 + x * 0.42) * (0.55 + 0.45 * edge) + 0.45 * Math.sin(rt * 11.3 - y * 1.3 - x * 0.8)) * this.rippleAmp;
          const push = B * (0.35 + 0.65 * v) * dt * dt;
          const fb = 1 + 0.55 * wave;
          const fs = 0.32 * Math.sin(rt * 0.83 + 0.4) + 0.25 * wave * edge;
          pos[i] += (bk.x * fb + sd.x * fs) * push;
          pos[i + 1] += (0.22 + 0.3 * wave * v) * push;
          pos[i + 2] += (bk.z * fb + sd.z * fs) * push;
        }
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
    const iters = settling ? 2 : this.iterations;
    for (let it = 0; it < iters; it++) {
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          const i = y * nx + x;
          if (x < nx - 1) this._satisfy(i, i + 1, this.restX, y === 0);
          if (y < ny - 1) this._satisfy(i, i + nx, this.restY, y === 0);
          if (x < nx - 1 && y < ny - 1) this._satisfy(i, i + nx + 1, this.restDiag, y === 0);
          if (x > 0 && y < ny - 1) this._satisfy(i, i + nx - 1, this.restDiag, y === 0);
          if (y < ny - 2) this._satisfy(i, i + nx * 2, this.restY2, y === 0, 0.5);
        }
      }
      // Body + ground.
      const L = this._l;
      for (let p = nx; p < this.n; p++) {
        const i = p * 3;
        for (let c = 0; c < cols.length; c++) {
          const col = cols[c];
          if (col.plane) {
            // Back-only half-space: keep cape particles behind the wearer's torso (-Z in joint frame).
            L.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(col.inv);
            if (L.z > col.zMax && L.y >= col.yMin && L.y <= col.yMax && (!col.xSpan || Math.abs(L.x) <= col.xSpan)) {
              L.z = col.zMax;
              L.applyMatrix4(col.m);
              pos[i] = L.x;
              pos[i + 1] = L.y;
              pos[i + 2] = L.z;
              if (it === iters - 1) {
                // Dampen forward velocity so it doesn't rebound back through the chest next step.
                prev[i] = prev[i] * 0.4 + pos[i] * 0.6;
                prev[i + 2] = prev[i + 2] * 0.4 + pos[i + 2] * 0.6;
              }
            }
            continue;
          }
          if (col.h) {
            L.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(col.inv);
            const h = col.h;
            const ox = h.x - Math.abs(L.x);
            const oy = h.y - Math.abs(L.y);
            const oz = h.z - Math.abs(L.z);
            if (ox > 0 && oy > 0 && oz > 0) {
              if (this.backOnly) {
                // Never push a back-cape out through the front (+Z) of the chest/hips.
                if (ox < (L.z + h.z) && L.z < 0) L.x = Math.sign(L.x || 1) * h.x;
                else L.z = -h.z;
              } else if (ox < oz) {
                L.x = Math.sign(L.x || 1) * h.x;
              } else {
                L.z = Math.sign(L.z || -1) * h.z;
              }
              L.applyMatrix4(col.m);
              pos[i] = L.x;
              pos[i + 1] = L.y;
              pos[i + 2] = L.z;
            }
            continue;
          }
          let cx;
          let cy;
          let cz;
          if (col.a) {
            // Closest point on the segment a-b.
            const ax = col.a.x;
            const ay = col.a.y;
            const az = col.a.z;
            const ex = col.b.x - ax;
            const ey = col.b.y - ay;
            const ez = col.b.z - az;
            const ll = ex * ex + ey * ey + ez * ez || 1e-8;
            let t = ((pos[i] - ax) * ex + (pos[i + 1] - ay) * ey + (pos[i + 2] - az) * ez) / ll;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            cx = ax + ex * t;
            cy = ay + ey * t;
            cz = az + ez * t;
          } else {
            cx = col.c.x;
            cy = col.c.y;
            cz = col.c.z;
          }
          const dx = pos[i] - cx;
          const dy = pos[i + 1] - cy;
          const dz = pos[i + 2] - cz;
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

// Several cloths worn by one actor (cape + tabard), driven as one.
export class ClothSet {
  constructor(list) {
    this.list = list;
    this.mesh = new THREE.Group();
    for (const c of list) this.mesh.add(c.mesh);
  }

  update(dt) {
    for (const c of this.list) c.update(dt);
  }

  reset() {
    for (const c of this.list) c.reset();
  }
}
