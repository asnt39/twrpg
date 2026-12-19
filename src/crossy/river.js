// The river: flowing water and lily pads that drift sideways. Row r of type 'river' has a flow
// direction and speed; its pads carry the hero along. Water is a scrolling textured plane per row
// plus drifting foam flecks; pads, their wake rings and the foam are instanced (one draw call each).

import * as THREE from 'three';
import { ROWS, VIEW_COLS, WATER_Y, PAD_Y } from './world.js';
import { Vox, rng } from './voxel.js';

export const SPAN = 20; // pads live in x ∈ [-SPAN, SPAN) and wrap around
export const PAD_HALF = 0.82; // landing tolerance either side of a pad's centre
const FLECKS = 16;

// One oval lily pad: rx 0.85 x rz 0.44, two voxels thick, a wedge cut out, darker veins.
function padVox() {
  const U = 16;
  const v = new Vox(1 / U, 41);
  const rx = 13.6;
  const rz = 7.0;
  const notchZ = 0.9;
  for (let iz = -8; iz < 8; iz++) {
    const zc = iz + 0.5;
    const k = 1 - (zc * zc) / (rz * rz);
    if (k <= 0) continue;
    const half = rx * Math.sqrt(k);
    for (let ix = -14; ix < 14; ix++) {
      const xc = ix + 0.5;
      if (Math.abs(xc) > half) continue;
      // Wedge notch on the +x side, like a real lotus leaf.
      if (xc > 3 && Math.abs(zc) < (xc - 3) * 0.28 + 0.2 && Math.abs(zc) < notchZ + (xc - 3) * 0.16) continue;
      const rim = Math.abs(xc) > half - 1.6 || Math.abs(zc) > Math.sqrt(Math.max(0, k)) * rz - 1.3;
      const vein = Math.abs(zc) < 0.7 || Math.abs(xc - zc * 1.6) < 0.7;
      const col = rim ? 0x56b84f : vein ? 0x2f8a3e : 0x3fa046;
      v.box(ix, 0, iz, 1, 2, 1, col, 0.07);
    }
  }
  // Small pink bud off-centre (instanced with every pad, tints with the colour jitter).
  v.box(-5, 2, -2, 2, 1, 2, 0xf6a9c4, 0.02);
  v.box(-4.5, 3, -1.5, 1, 1, 1, 0xffe08a, 0);
  return v.geometry();
}

export class River {
  constructor(scene, tex, fx, audio) {
    this.scene = scene;
    this.fx = fx;
    this.audio = audio;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.lanes = [];
    this.t = 0;
    const W = VIEW_COLS * 2 + 1;

    let total = 0;
    let flecks = 0;
    const r0 = rng(2024);
    for (const row of ROWS) {
      if (row.type !== 'river') continue;
      const n = row.pads;
      const pitch = (SPAN * 2) / n;
      const lane = { row, r: row.r, z: -row.r, dir: row.dir, speed: row.speed, pitch, pads: [], phase: r0() * pitch, tex: null };
      for (let i = 0; i < n; i++) lane.pads.push({ x: 0, base: i * pitch, lane, tint: 0.88 + r0() * 0.22 });
      this.lanes.push(lane);
      total += n;
      flecks += FLECKS;
      // Water surface for this row.
      const t = tex.water.clone();
      t.needsUpdate = true;
      t.repeat.set(W / 5, 0.25);
      lane.tex0 = r0();
      t.offset.set(lane.tex0, r0());
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(W + 40, 1.04).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ map: t, roughness: 0.28, metalness: 0.05, emissive: 0x0b2a46, emissiveIntensity: 0.55 })
      );
      m.position.set(0, WATER_Y, lane.z);
      m.receiveShadow = true;
      this.group.add(m);
      lane.tex = t;
    }
    this.total = total;
    if (!total) return;

    // Pads.
    this.padMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    this.padMesh = new THREE.InstancedMesh(padVox(), this.padMat, total);
    this.padMesh.castShadow = true;
    this.padMesh.receiveShadow = true;
    this.padMesh.frustumCulled = false;
    this.group.add(this.padMesh);
    // Wake rings under each pad (soft, light, no alpha tricks beyond the shared blob map).
    const ringGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.ringMesh = new THREE.InstancedMesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xdff6ff, alphaMap: tex.blob, transparent: true, opacity: 0.55, depthWrite: false }),
      total
    );
    this.ringMesh.frustumCulled = false;
    this.ringMesh.renderOrder = 1;
    this.group.add(this.ringMesh);
    // Foam flecks drifting with the current.
    this.foamMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.5, 0.025, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xe9f8ff, toneMapped: false }),
      flecks
    );
    this.foamMesh.frustumCulled = false;
    this.group.add(this.foamMesh);
    this.flecks = [];
    for (const lane of this.lanes) {
      for (let i = 0; i < FLECKS; i++) {
        this.flecks.push({ lane, x: (r0() * 2 - 1) * SPAN, dz: (r0() - 0.5) * 0.8, len: 0.5 + r0() * 0.9, sp: 0.8 + r0() * 0.5 });
      }
    }
    // Tint each pad once.
    const c = new THREE.Color();
    let k = 0;
    for (const lane of this.lanes) for (const p of lane.pads) this.padMesh.setColorAt(k++, c.setScalar(p.tint));
    this.padMesh.instanceColor.needsUpdate = true;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3(1, 1, 1);
    this._p = new THREE.Vector3();
    this._e = new THREE.Euler();
    this.update(0, 0);
  }

  update(dt, t) {
    this.t = t;
    if (!this.total) return;
    let k = 0;
    for (const lane of this.lanes) {
      const adv = lane.dir * lane.speed * t + lane.phase;
      // Texture crawls with the current (negative offset = content moves +x).
      lane.tex.offset.x = lane.tex0 - (lane.dir * lane.speed * t) / 5;
      for (const p of lane.pads) {
        const x = ((p.base + adv + SPAN) % (SPAN * 2) + SPAN * 2) % (SPAN * 2) - SPAN;
        p.x = x;
        const bob = Math.sin(t * 2.1 + p.base * 1.7) * 0.012;
        const sway = Math.sin(t * 1.3 + p.base) * 0.05;
        this._p.set(x, PAD_Y - 0.125 + bob, lane.z);
        this._q.setFromEuler(this._e.set(0, sway, Math.sin(t * 1.7 + p.base * 0.7) * 0.012));
        this._m.compose(this._p, this._q, this._s);
        this.padMesh.setMatrixAt(k, this._m);
        const ring = 1.25 + Math.sin(t * 2.6 + p.base) * 0.08;
        this._p.set(x, WATER_Y + 0.012, lane.z);
        this._m.compose(this._p, this._q.identity(), this._s.set(2.5 * ring, 1, 1.3 * ring));
        this.ringMesh.setMatrixAt(k, this._m);
        this._s.set(1, 1, 1);
        k++;
      }
    }
    this.padMesh.instanceMatrix.needsUpdate = true;
    this.ringMesh.instanceMatrix.needsUpdate = true;
    let f = 0;
    for (const fl of this.flecks) {
      const lane = fl.lane;
      fl.x += lane.dir * lane.speed * fl.sp * dt;
      if (fl.x > SPAN) fl.x -= SPAN * 2;
      else if (fl.x < -SPAN) fl.x += SPAN * 2;
      this._p.set(fl.x, WATER_Y + 0.02, lane.z + fl.dz);
      this._m.compose(this._p, this._q.identity(), this._s.set(fl.len, 1, 1));
      this.foamMesh.setMatrixAt(f++, this._m);
      this._s.set(1, 1, 1);
    }
    this.foamMesh.instanceMatrix.needsUpdate = true;
  }

  // The pad of lane `row` under x, or null (open water).
  padAt(row, x) {
    let best = null;
    let bd = PAD_HALF;
    for (const lane of this.lanes) {
      if (lane.r !== row) continue;
      for (const p of lane.pads) {
        const d = Math.abs(p.x - x);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
    }
    return best;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
      if (o.dispose && o.isInstancedMesh) o.dispose();
    });
  }
}
