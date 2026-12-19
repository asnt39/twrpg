// The road the hero has to cross: a fixed, hand-tuned run of rows. Row r sits at world z = -r
// (forward is -z), column c at x = c. Grass rows are a step higher than the road, with a kerb
// between them. Scenery is merged per row into one voxel mesh.

import * as THREE from 'three';
import { Vox, MAT, voxMesh, rng } from './voxel.js';
import { treeVox, bushVox, rockVox, flowerVox, signVox, railVox } from './models.js';

export const COLS = 6; // playable columns: -COLS..COLS
export const VIEW_COLS = 18; // drawn columns either side
const U = 16; // voxels per tile

// type: grass | road | air | shoulder.  Road / air lanes carry traffic settings.
export const ROWS = [
  { r: -5, type: 'grass' },
  { r: -4, type: 'grass' },
  { r: -3, type: 'grass' },
  { r: -2, type: 'grass' },
  { r: -1, type: 'grass' },
  { r: 0, type: 'grass', checkpoint: true },
  { r: 1, type: 'grass' },
  { r: 2, type: 'road', dir: 1, speed: 3.2, gap: [8.0, 13.5] },
  { r: 3, type: 'road', dir: -1, speed: 4.2, gap: [7.2, 12.8] },
  { r: 4, type: 'grass', checkpoint: true },
  { r: 5, type: 'road', dir: 1, speed: 4.8, gap: [8.0, 14.2] },
  { r: 6, type: 'air', dir: -1, speed: 15, every: [4.0, 5.8] },
  { r: 7, type: 'road', dir: -1, speed: 3.6, gap: [7.2, 12.0] },
  { r: 8, type: 'grass', checkpoint: true },
  { r: 9, type: 'road', dir: 1, speed: 5.4, gap: [8.7, 15.0] },
  { r: 10, type: 'road', dir: -1, speed: 4.4, gap: [7.2, 12.8] },
  { r: 11, type: 'air', dir: 1, speed: 17, every: [3.8, 5.4] },
  { r: 12, type: 'road', dir: 1, speed: 3.8, gap: [7.2, 12.0] },
  { r: 13, type: 'grass', checkpoint: true },
  { r: 14, type: 'air', dir: -1, speed: 16, every: [3.6, 5.2] },
  { r: 15, type: 'road', dir: -1, speed: 6, gap: [9.4, 15.0] },
  { r: 16, type: 'air', dir: 1, speed: 18, every: [3.8, 5.2] },
  { r: 17, type: 'road', dir: 1, speed: 4.2, gap: [7.2, 12.0] },
  { r: 18, type: 'grass', checkpoint: true },
  { r: 19, type: 'road', dir: -1, speed: 5.0, gap: [8.4, 14.0] },
  { r: 20, type: 'air', dir: 1, speed: 16, every: [3.8, 5.4] },
  { r: 21, type: 'road', dir: 1, speed: 4.6, gap: [7.6, 13.0] },
  { r: 22, type: 'road', dir: -1, speed: 5.8, gap: [9.0, 15.0] },
  { r: 23, type: 'grass', checkpoint: true },
  { r: 24, type: 'air', dir: -1, speed: 18, every: [3.6, 5.0] },
  { r: 25, type: 'road', dir: 1, speed: 5.2, gap: [8.0, 13.6] },
  { r: 26, type: 'shoulder', checkpoint: true },
  { r: 27, type: 'shoulder' },
  { r: 28, type: 'shoulder' },
  { r: 29, type: 'shoulder' },
  { r: 30, type: 'grass' },
  { r: 31, type: 'grass' },
];
export const FIRST_ROW = ROWS[0].r;
export const LAST_ROW = ROWS[ROWS.length - 1].r;
export const SHOULDER_ROW = ROWS.find((x) => x.type === 'shoulder').r;
export const rowAt = (r) => ROWS.find((x) => x.r === r) || null;
export const isLane = (row) => row && (row.type === 'road' || row.type === 'air');

export const GRASS_Y = 0;
export const ROAD_Y = -0.1;
export const SHOULDER_Y = -0.06;

// Solid scenery inside the playable columns: "r,c" -> true. Trees and rocks block hops.
export const blocked = new Set();

export function buildWorld(scene, tex) {
  const group = new THREE.Group();
  const meshes = [];
  const add = (m) => {
    group.add(m);
    meshes.push(m);
    return m;
  };
  blocked.clear();

  // --- road surfaces: one long asphalt slab per contiguous run of lanes.
  const asphalt = new THREE.MeshStandardMaterial({ map: tex.asphalt, roughness: 0.94, metalness: 0 });
  const concrete = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.9 });
  const W = VIEW_COLS * 2 + 1;
  let runStart = null;
  const runs = [];
  for (const row of ROWS) {
    if (isLane(row)) {
      if (runStart === null) runStart = row.r;
    } else if (runStart !== null) {
      runs.push([runStart, row.r - 1]);
      runStart = null;
    }
  }
  for (const [a, b] of runs) {
    const n = b - a + 1;
    const t = tex.asphalt.clone();
    t.needsUpdate = true;
    t.repeat.set(W / 3, n / 3);
    const m = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, n), asphalt.clone());
    m.material.map = t;
    m.position.set(0, ROAD_Y - 0.2, -(a + b) / 2);
    m.receiveShadow = true;
    add(m);
  }

  // --- markings, kerbs, grass, scenery (voxels, one mesh per row)
  const mark = new Vox(1 / U, 2);
  const glowMark = new Vox(1 / U, 3);
  for (const row of ROWS) {
    const z0 = -row.r; // row centre
    const v = new Vox(1 / U, 100 + row.r * 7);
    const r = rng(500 + row.r * 13);
    if (row.type === 'grass') {
      // Checkered turf with slight height wobble, one voxel tile per grid cell.
      for (let c = -VIEW_COLS; c <= VIEW_COLS; c++) {
        const even = (c + row.r) % 2 === 0;
        const out = Math.abs(c) > COLS;
        const base = out ? (even ? 0x5f9e45 : 0x5a9741) : even ? 0x79c053 : 0x72b84e;
        v.at(c, 0, z0).box(-8, -6, -8, 16, 6, 16, base, 0.03);
      }
      decorateGrass(v, row, r);
    } else if (row.type === 'shoulder') {
      const t = tex.concrete.clone();
      t.needsUpdate = true;
      t.repeat.set(W, 1);
      const m = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, 1), concrete.clone());
      m.material.map = t;
      m.position.set(0, SHOULDER_Y - 0.2, z0);
      m.receiveShadow = true;
      add(m);
    }
    if (!v.empty) add(voxMesh(v));

    // Lane paint between two lanes of the same run, kerbs where lanes meet anything else.
    if (isLane(row)) {
      const next = rowAt(row.r + 1);
      const prev = rowAt(row.r - 1);
      const zf = z0 - 0.5; // far edge of this row
      const zn = z0 + 0.5; // near edge
      if (isLane(next)) {
        const air = row.type === 'air' || next.type === 'air';
        for (let c = -VIEW_COLS; c <= VIEW_COLS; c++) {
          mark.at(c, ROAD_Y, zf).box(-5, 0, -0.5, air ? 6 : 9, 0.35, 1, air ? 0x9fd6ff : 0xf2f2ec, 0.02);
        }
      } else kerb(mark, zf, -1);
      if (!isLane(prev)) kerb(mark, zn, 1);
      if (row.type === 'air') {
        // Air lane: a thin cyan centreline of studs so it reads as a different kind of lane.
        for (let c = -VIEW_COLS; c <= VIEW_COLS; c++) glowMark.at(c, ROAD_Y, z0).box(-1, 0, -0.6, 2, 0.4, 1.2, 0x48d6ff, 0);
      }
    }
    if (row.type === 'shoulder' && row.r === SHOULDER_ROW) {
      // Solid white edge line where the road ends.
      mark.at(0, SHOULDER_Y, z0 + 0.5).box(-VIEW_COLS * U, 0, -2.4, VIEW_COLS * 2 * U, 0.4, 1.4, 0xf3f1e7, 0.01);
    }
  }
  // Guardrail behind the shoulder, rumble dots along it.
  const rail = new Vox(1 / U, 9);
  rail.at(0, SHOULDER_Y, -(SHOULDER_ROW + 3.5));
  railVox(rail, -VIEW_COLS * U, VIEW_COLS * U, 0);
  // Back rail behind the start area.
  rail.at(0, GRASS_Y, 5.5);
  railVox(rail, -VIEW_COLS * U, VIEW_COLS * U, 0);
  add(voxMesh(rail));
  add(voxMesh(mark, MAT.vox, { cast: false }));
  if (!glowMark.empty) add(voxMesh(glowMark, MAT.glow, { cast: false, recv: false }));

  // Far backdrop past the last row: a low grass bank so the road doesn't end in a void.
  const bank = new THREE.Mesh(new THREE.BoxGeometry(W + 40, 0.8, 30), new THREE.MeshStandardMaterial({ color: 0x5f9e45, roughness: 1 }));
  bank.position.set(0, -0.4, -LAST_ROW - 15.5);
  bank.receiveShadow = true;
  add(bank);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W + 40, 0.8, 30), new THREE.MeshStandardMaterial({ color: 0x5f9e45, roughness: 1 }));
  back.position.set(0, -0.4, -FIRST_ROW + 15.5);
  back.receiveShadow = true;
  add(back);

  scene.add(group);
  return {
    group,
    dispose() {
      scene.remove(group);
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material && o.material !== MAT.vox && o.material !== MAT.glow) {
          if (o.material.map && o.material.map !== tex.asphalt && o.material.map !== tex.concrete) o.material.map.dispose();
          o.material.dispose();
        }
      });
    },
  };
}

// Kerb stones along x at world z, side = which way the road is (for the bevel).
function kerb(v, z, side) {
  for (let c = -VIEW_COLS; c <= VIEW_COLS; c++) {
    const light = (c & 1) === 0;
    v.at(c, ROAD_Y, z).box(-8, 0, side > 0 ? -2 : 0, 16, 1.9, 2, light ? 0xd6d3cb : 0xb7b4ad, 0.02);
  }
}

function decorateGrass(v, row, r) {
  const rr = row.r;
  // Keep the start tile, the checkpoint lane centre and the hero's straight line mostly open;
  // put trees in the playable area only where a detour exists.
  const playableTrees = {
    '-3': [-4, 3], '-2': [5], '1': [-5, 4], '4': [-3, 5], '8': [-5, 2], '13': [4, -2], '18': [-4, 3], '23': [5, -3],
  };
  for (let c = -VIEW_COLS; c <= VIEW_COLS; c++) {
    const out = Math.abs(c) > COLS;
    const seed = Math.floor(r() * 1000);
    const inTree = (playableTrees[String(rr)] || []).includes(c);
    if (out) {
      // Dense border: trees, bushes, rocks.
      const k = r();
      if (k < 0.55) treeVox(v.at(c, 0, -rr), (r() - 0.5) * 4, (r() - 0.5) * 4, 6 + Math.floor(r() * 6), seed);
      else if (k < 0.8) bushVox(v.at(c, 0, -rr), (r() - 0.5) * 4, (r() - 0.5) * 4, seed);
      else if (k < 0.9) rockVox(v.at(c, 0, -rr), (r() - 0.5) * 6, (r() - 0.5) * 6);
    } else if (inTree) {
      treeVox(v.at(c, 0, -rr), 0, 0, 7 + (seed % 5), seed);
      blocked.add(`${rr},${c}`);
    } else if (rr < -1 && Math.abs(c) >= 3 && r() < 0.35) {
      bushVox(v.at(c, 0, -rr), 0, 0, seed);
      blocked.add(`${rr},${c}`);
    }
    // Tufts and flowers everywhere that is open.
    if (!inTree) {
      for (let k = 0; k < 2; k++) {
        if (r() < 0.45) v.at(c, 0, -rr).box((r() - 0.5) * 12, 0, (r() - 0.5) * 12, 1, 1.6 + r() * 1.2, 1, 0x4f9a36, 0.05);
      }
      if (r() < 0.12) flowerVox(v.at(c, 0, -rr), (r() - 0.5) * 10, (r() - 0.5) * 10, [0xffe070, 0xf3f3f3, 0xe25a6c, 0xb48cff][Math.floor(r() * 4)]);
    }
  }
  // Signs: warning before the first air lane and on the medians.
  if (rr === 4 || rr === 13 || rr === 18 || rr === 23) signVox(v.at(COLS + 1, 0, -rr), 0, 0);
  if (rr === 1) signVox(v.at(-COLS - 1, 0, -rr), 0, 0, 0x48a8ff);
}
