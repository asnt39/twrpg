// Voxel geometry builder: boxes in "voxel units" merged into one BufferGeometry with vertex
// colours, so a whole character or a whole row of scenery is a single draw call.
// Each box gets a tiny colour jitter and per-face shading (top bright, sides a touch darker,
// bottom dark) so the cubes stay readable even where the light is flat.

import * as THREE from 'three';

const FACES = [
  // dir, corners (unit cube), shade
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], k: 0.9 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], k: 0.86 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], k: 1.0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], k: 0.62 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], k: 0.95 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], k: 0.82 },
];

// Deterministic small PRNG so scenery looks the same every run.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _c = new THREE.Color();

export class Vox {
  // unit: world size of one voxel. offset: added to every box (world units, after scaling).
  constructor(unit = 1 / 16, seed = 1) {
    this.u = unit;
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.idx = [];
    this.r = rng(seed);
    this.ox = 0;
    this.oy = 0;
    this.oz = 0;
  }

  at(x, y, z) {
    this.ox = x;
    this.oy = y;
    this.oz = z;
    return this;
  }

  // Box with min corner (x, y, z) and size (w, h, d), all in voxel units.
  box(x, y, z, w, h, d, color, jitter = 0.05, faces = null) {
    const u = this.u;
    _c.set(color);
    const j = 1 + (this.r() - 0.5) * 2 * jitter;
    const r = _c.r * j;
    const g = _c.g * j;
    const b = _c.b * j;
    for (let f = 0; f < 6; f++) {
      if (faces && !faces[f]) continue;
      const F = FACES[f];
      const base = this.pos.length / 3;
      for (const c of F.c) {
        this.pos.push(this.ox + (x + c[0] * w) * u, this.oy + (y + c[1] * h) * u, this.oz + (z + c[2] * d) * u);
        this.nor.push(F.n[0], F.n[1], F.n[2]);
        this.col.push(r * F.k, g * F.k, b * F.k);
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return this;
  }

  // Box centred on x/z (bottom at y), handy for symmetric parts.
  cbox(cx, y, cz, w, h, d, color, jitter) {
    return this.box(cx - w / 2, y, cz - d / 2, w, h, d, color, jitter);
  }

  // Mirror a part on x (for left/right limbs).
  pair(x, y, z, w, h, d, color, jitter) {
    this.box(x, y, z, w, h, d, color, jitter);
    return this.box(-x - w, y, z, w, h, d, color, jitter);
  }

  get empty() {
    return this.idx.length === 0;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// Shared materials (one per look, reused by every voxel mesh).
export const MAT = {
  vox: null,
  glow: null,
};

export function initMaterials() {
  MAT.vox = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.0 });
  // Lights, eyes, signals: unlit, slightly over-bright.
  MAT.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  return MAT;
}

export function voxMesh(v, mat = MAT.vox, { cast = true, recv = true } = {}) {
  const m = new THREE.Mesh(v.geometry(), mat);
  m.castShadow = cast;
  m.receiveShadow = recv;
  return m;
}
