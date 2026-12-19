// Draw-call diet. The built-in characters are made of dozens of small parts and the arena of
// dozens of blocks; on a tablet every draw call counts twice (colour + shadow pass).
// Parts that never move relative to each other are baked into one geometry per material.
// The originals stay in the hierarchy (sockets and IK targets may hang off them) but are
// taken off every render layer.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _inv = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const KEEP = ['position', 'normal', 'uv'];

function prepare(src, matrix) {
  const geo = src.index ? src.toNonIndexed() : src.clone();
  for (const k of Object.keys(geo.attributes)) if (!KEEP.includes(k)) geo.deleteAttribute(k);
  geo.morphAttributes = {};
  geo.clearGroups();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  geo.applyMatrix4(matrix);
  // A mirrored part flips its winding; put it back so front faces stay front.
  if (matrix.determinant() < 0) {
    for (const k of KEEP) {
      const a = geo.attributes[k];
      const n = a.itemSize;
      for (let t = 0; t + 2 < a.count; t += 3) {
        for (let c = 0; c < n; c++) {
          const i1 = (t + 1) * n + c;
          const i2 = (t + 2) * n + c;
          const tmp = a.array[i1];
          a.array[i1] = a.array[i2];
          a.array[i2] = tmp;
        }
      }
    }
  }
  return geo;
}

function mergeable(o) {
  return o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.renderOrder === 0 && !o.userData.noMerge && !Array.isArray(o.material) && !o.material.vertexColors;
}

// Merge `meshes` into new meshes parented to `anchor`, one per material + shadow flags.
function bake(anchor, meshes) {
  const groups = new Map();
  for (const m of meshes) {
    const key = `${m.material.uuid}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  let saved = 0;
  _inv.copy(anchor.matrixWorld).invert();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => prepare(m.geometry, _m.multiplyMatrices(_inv, m.matrixWorld)));
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const out = new THREE.Mesh(merged, list[0].material);
    out.castShadow = list[0].castShadow;
    out.receiveShadow = list[0].receiveShadow;
    out.customDepthMaterial = list[0].customDepthMaterial;
    out.name = `merged:${list[0].material.name || list[0].material.type}`;
    anchor.add(out);
    for (const m of list) m.layers.disableAll();
    saved += list.length - 1;
  }
  return saved;
}

// Characters: one bake per joint (and per weapon group), so the parts still follow their bone.
export function mergeRig(rig) {
  rig.root.updateMatrixWorld(true);
  const anchors = new Set(Object.values(rig.j));
  if (rig.weapon) anchors.add(rig.weapon);
  if (rig.body) anchors.add(rig.body);
  let saved = 0;
  for (const anchor of anchors) {
    const found = [];
    const walk = (o) => {
      for (const c of o.children) {
        if (anchors.has(c)) continue;
        if (mergeable(c)) found.push(c);
        walk(c);
      }
    };
    walk(anchor);
    saved += bake(anchor, found);
  }
  return saved;
}

// Static scenery: everything tagged userData.static, baked in world space under one group.
export function mergeStatic(scene) {
  scene.updateMatrixWorld(true);
  const found = [];
  scene.traverse((o) => {
    if (o.userData.static && mergeable(o)) found.push(o);
  });
  const group = new THREE.Group();
  group.name = 'static-merged';
  scene.add(group);
  group.updateMatrixWorld(true);
  return bake(group, found);
}
