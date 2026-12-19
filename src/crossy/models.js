// Every model in the road scene. People and props are voxels (1 voxel = 1/16 tile); the two
// cars are low-poly extrusions so their wedge and wind-cheating lines read as cars, not stacks.
// All models face +z (people) or +x (cars) with their origin at ground centre.

import * as THREE from 'three';
import { Vox, MAT, voxMesh } from './voxel.js';

const U = 1 / 16;

// ------------------------------------------------------------------ people

// The hero: white tee, sky-blue shorts, bare feet, dark brown hair. Chibi head like the 2D sprite.
export function heroModel() {
  const root = new THREE.Group();
  const v = new Vox(U, 11);
  const SKIN = 0xf1c7a1;
  const SKIN_D = 0xd9a884;
  const SHIRT = 0xf3f2ee;
  const SHORTS = 0x6fbfec;
  const HAIR = 0x3b2a20;
  // Feet + legs (bare).
  v.pair(1, 0, -2, 3, 1, 5, SKIN_D);
  v.pair(1, 1, -1.5, 3, 3, 3, SKIN);
  // Shorts with a darker hem.
  v.box(-4.5, 4, -2, 9, 3, 4, SHORTS);
  v.box(-4.6, 4, -2.1, 9.2, 0.6, 4.2, 0x4f9fd0, 0.02);
  // Tee + short sleeves.
  v.box(-4.5, 7, -2, 9, 5, 4, SHIRT, 0.02);
  v.box(-2, 11.4, 2, 4, 0.6, 0.2, 0xdedbd2, 0.0); // collar
  v.pair(4.5, 9.5, -1.5, 2, 2.5, 3, SHIRT, 0.02);
  v.pair(4.6, 6.5, -1.2, 1.8, 3, 2.4, SKIN);
  // Head.
  v.box(-4.5, 12, -3.5, 9, 7, 7, SKIN, 0.02);
  // Hair: cap, back, side tufts, fringe.
  v.box(-5, 18, -4, 10, 2, 8, HAIR);
  v.box(-5, 13, -4, 10, 5, 2, HAIR);
  v.pair(4, 14.5, -4, 1, 3.5, 6, HAIR);
  v.box(-4.6, 17, 3.4, 9.2, 1.2, 1, HAIR);
  v.box(-4.6, 16, 3.4, 3, 1.2, 1, HAIR);
  v.box(1.8, 16.2, 3.4, 2.4, 1, 1, HAIR);
  // Face.
  v.pair(1.6, 14.2, 3.5, 1, 2, 0.3, 0x1b1b22, 0);
  v.pair(2.8, 13.2, 3.5, 1.2, 0.8, 0.2, 0xf09a8c, 0);
  v.box(-0.8, 12.9, 3.5, 1.6, 0.5, 0.2, 0xb8705e, 0);
  const body = voxMesh(v);
  root.add(body);
  root.userData.height = 20 * U;
  return root;
}

// 완드래곤: dry, slouching, hands in a dark green hoodie whose hood has two bone nubs and a
// row of small spines down the back. Taller than the hero.
export function wandragonModel() {
  const root = new THREE.Group();
  const v = new Vox(U, 23);
  const HOOD = 0x2e5a3c;
  const HOOD_D = 0x234630;
  const BONE = 0xe6dbc0;
  const PANTS = 0x1e1f24;
  const SHOE = 0xeeeeea;
  const SKIN = 0xe9bd98;
  v.pair(1, 0, -2.5, 3.4, 1.6, 6, SHOE, 0.02);
  v.pair(0.6, 0, -2.6, 3.8, 0.5, 6.2, 0xbdbdb6, 0);
  v.pair(1, 1.6, -1.8, 3, 6.4, 3.6, PANTS);
  // Hoodie body, kangaroo pocket, cuffs disappearing into it.
  v.box(-5, 8, -2.6, 10, 8, 5.2, HOOD);
  v.box(-3.5, 9, 2.6, 7, 3, 0.6, HOOD_D);
  v.pair(5, 9.5, -1.8, 2, 6, 3.4, HOOD);
  v.pair(3.4, 9.2, 1.6, 2.2, 1.6, 1.6, HOOD_D);
  // Drawstrings.
  v.pair(1.2, 12.6, 2.6, 0.6, 3, 0.4, 0xd8d4c8, 0);
  // Head inside the hood.
  v.box(-4, 16, -3, 8, 7, 6.4, SKIN, 0.02);
  // Hood shell.
  v.box(-5, 16, -4, 10, 8.5, 1.6, HOOD);
  v.pair(4, 16, -4, 1.2, 8.5, 7.6, HOOD);
  v.box(-5, 23, -4, 10, 1.6, 7.8, HOOD);
  v.box(-4, 22.2, 3.2, 8, 1, 0.8, HOOD_D);
  // Bone nubs + spines.
  v.pair(2.2, 24.4, -0.6, 1.6, 1.8, 1.6, BONE, 0.02);
  v.pair(2.5, 26.1, -0.3, 1, 1, 1, BONE, 0.02);
  for (let i = 0; i < 4; i++) v.cbox(0, 21.5 - i * 3, -4.9 - (i === 0 ? 0 : 0.2), 1.4, 1.4, 1.2, BONE, 0.02);
  // Face: flat eyes (unimpressed), fringe.
  v.box(-3.6, 21.2, 3.2, 7.2, 1, 0.4, 0x2b2420);
  v.pair(1.2, 19, 3.2, 1.6, 0.8, 0.3, 0x15151a, 0);
  v.pair(1.0, 19.9, 3.2, 2.0, 0.4, 0.3, 0x2b2420, 0);
  v.box(-1, 17.2, 3.2, 2, 0.4, 0.3, 0x9a5a4a, 0);
  root.add(voxMesh(v));
  root.userData.height = 27 * U;
  return root;
}

// 오로팜 out of his armour: ash-pale skin, long black hair, two dark curved horns, pointed
// ears, a stern face (low inner brows, narrow slanted eyes), a torn black undershirt, dark
// trousers, bare feet. eyesOpen picks burning eyes or a closed line.
export function orofamModel({ eyesOpen = false } = {}) {
  const root = new THREE.Group();
  const v = new Vox(U, 41);
  const SKIN = 0xc4b8c8;
  const SKIN_D = 0xa395a9;
  const SKIN_S = 0x8e8096;
  const HAIR = 0x16131b;
  const HAIR_H = 0x2a2533;
  const HORN = 0x2a2330;
  const HORN_T = 0x6b5f72;
  const SHIRT = 0x1d1a22;
  const SHIRT_H = 0x2c2833;
  const PANTS = 0x2b2a33;
  const WOUND = 0x6e1b1d;
  // Feet + trousers.
  v.pair(1.2, 0, -2.4, 3.4, 1.2, 5.6, SKIN_D);
  v.pair(1, 1.2, -2, 3.6, 10, 4, PANTS);
  v.pair(1.1, 5, 2, 3.4, 0.6, 0.2, 0x3a3944, 0);
  v.box(-5, 10.6, -2.4, 10, 1.4, 4.8, 0x16151a, 0.02); // belt
  v.box(-1, 10.8, 2.4, 2, 1, 0.3, 0x6b5f72, 0); // buckle
  // Torso (undershirt), seams, tears showing skin and a wound.
  v.box(-5.4, 12, -2.6, 10.8, 9, 5.2, SHIRT);
  v.box(-5.5, 19.6, -2.7, 11, 0.6, 5.4, SHIRT_H, 0);
  v.box(-0.3, 12, 2.6, 0.6, 7.6, 0.2, SHIRT_H, 0);
  v.box(1.4, 14, 2.6, 2.6, 2, 0.3, SKIN, 0);
  v.box(-3.8, 17.2, 2.6, 2, 1.4, 0.3, SKIN, 0);
  v.box(1.8, 14.3, 2.75, 1.6, 0.9, 0.25, WOUND, 0);
  v.box(-5.6, 13, -1, 0.3, 3, 2, SKIN, 0);
  // Collarbone notch.
  v.box(-1.6, 20.2, 2.6, 3.2, 0.8, 0.2, SKIN, 0);
  // Arms: shoulders bare (sleeveless), forearm wrapped.
  v.pair(5.4, 12.4, -1.6, 2.8, 8.6, 3.2, SKIN);
  v.pair(5.3, 13.2, -1.7, 3.0, 2.6, 3.4, 0xb9b2a6, 0.02);
  v.pair(5.3, 14.4, -1.75, 3.0, 0.4, 3.5, 0x9c9588, 0);
  v.box(5.6, 17.4, 1.5, 1.4, 1, 0.3, WOUND, 0);
  v.pair(5.6, 11.2, -1.2, 2.4, 1.2, 2.6, SKIN_D); // hands
  // Neck + head.
  v.box(-1.6, 21, -1.4, 3.2, 1.4, 2.8, SKIN_D);
  v.box(-4, 22.2, -3.2, 8, 8, 6.8, SKIN, 0.02);
  // Jaw shading + cheekbones.
  v.box(-4.05, 22.2, 0.6, 0.3, 3, 3, SKIN_S, 0);
  v.box(3.75, 22.2, 0.6, 0.3, 3, 3, SKIN_S, 0);
  v.box(-3.4, 22.2, 3.55, 6.8, 0.5, 0.15, SKIN_D, 0);
  // Pointed ears through the hair.
  for (const sx of [1, -1]) {
    const e = (x, y, z, w, hh, d, c) => v.box(sx > 0 ? x : -x - w, y, z, w, hh, d, c, 0.02);
    e(4.6, 24.6, -0.6, 1.0, 2.2, 1.6, SKIN);
    e(5.5, 25.8, -0.9, 1.0, 1.4, 1.0, SKIN);
    e(6.3, 26.8, -1.1, 0.8, 0.9, 0.7, SKIN_D);
  }
  // Long hair: crown, back curtain to mid-back, side locks, parted fringe with a sheen.
  v.box(-4.6, 29, -3.8, 9.2, 2, 7.6, HAIR);
  v.box(-4.2, 30.6, -3.2, 8.4, 0.8, 6.4, HAIR_H, 0);
  v.box(-4.6, 14, -4.6, 9.2, 16, 2, HAIR);
  v.pair(3.8, 20, -3.8, 1.2, 9.5, 4.6, HAIR);
  v.pair(3.8, 18.6, 0.6, 1.0, 9.6, 2.6, HAIR);
  v.box(-4.2, 28, 3.4, 3.6, 1.8, 0.8, HAIR);
  v.box(-4.2, 26.8, 3.4, 1.4, 1.4, 0.8, HAIR);
  v.box(1.0, 27.6, 3.4, 3.2, 2.2, 0.8, HAIR);
  v.box(2.8, 26.2, 3.4, 1.4, 1.6, 0.8, HAIR);
  v.box(-0.6, 28.9, 3.4, 1.6, 1.1, 0.8, HAIR);
  v.box(0.2, 28.4, 3.6, 1.4, 0.4, 0.7, HAIR_H, 0);
  // Horns: step out then up and slightly back, lighter tips.
  for (const sx of [1, -1]) {
    const h = (x, y, z, w, hh, d, c) => v.box(sx > 0 ? x : -x - w, y, z, w, hh, d, c, 0.02);
    h(3.4, 29.6, -1, 2.6, 2.2, 2.6, HORN);
    h(5.6, 30.8, -1.2, 2.2, 2, 2.4, HORN);
    h(6.9, 32.4, -1.6, 1.9, 2.4, 2.0, HORN);
    h(7.3, 34.6, -2.2, 1.5, 2.2, 1.5, HORN_T);
    h(7.1, 36.6, -2.8, 1.1, 1.4, 1.1, HORN_T);
    h(4.0, 31.7, 1.3, 1.0, 0.5, 0.4, 0x45394c);
  }
  // Face: stern brows (inner ends low), eye sockets, nose, mouth with downturned corners.
  for (const sx of [1, -1]) {
    const f = (x, y, w, hh, c, z = 3.55, d = 0.25) => v.box(sx > 0 ? x : -x - w, y, z, w, hh, d, c, 0);
    f(0.7, 26.3, 1.2, 0.55, 0x1b1620);
    f(1.8, 26.6, 1.2, 0.55, 0x1b1620);
    f(2.9, 26.9, 1.0, 0.55, 0x1b1620);
    f(0.8, 25.0, 2.9, 1.2, SKIN_S, 3.5, 0.2); // socket shadow
  }
  v.box(-0.45, 23.9, 3.55, 0.9, 1.8, 0.45, SKIN_D, 0);
  v.box(-0.45, 23.8, 3.95, 0.9, 0.4, 0.1, SKIN_S, 0);
  v.box(-1.3, 22.95, 3.55, 2.6, 0.35, 0.25, 0x4f3a47, 0);
  v.pair(1.3, 22.75, 3.55, 0.45, 0.35, 0.25, 0x4f3a47, 0);
  v.box(2.0, 24.2, 3.55, 1.2, 1.0, 0.2, 0x9a7f98, 0); // bruise
  v.box(-3.3, 23.4, 3.55, 0.8, 0.4, 0.15, WOUND, 0); // split lip / cut
  root.add(voxMesh(v));
  // Eyes: separate so they can switch. Narrow, slanted up at the outer corner.
  const e = new Vox(U, 3);
  if (eyesOpen) {
    for (const sx of [1, -1]) {
      const f = (x, y, w, hh, c, z = 3.62) => e.box(sx > 0 ? x : -x - w, y, z, w, hh, 0.22, c, 0);
      f(0.9, 25.3, 1.1, 0.7, 0xc81e16);
      f(2.0, 25.45, 1.0, 0.75, 0xff3b22);
      f(3.0, 25.7, 0.6, 0.55, 0xc81e16);
      f(1.85, 25.3, 0.35, 0.9, 0xffe2b0, 3.68); // slit pupil glint
    }
  } else {
    for (const sx of [1, -1]) {
      const f = (x, y, w, hh) => e.box(sx > 0 ? x : -x - w, y, 3.62, w, hh, 0.22, 0x2b2028, 0);
      f(0.9, 25.35, 1.1, 0.35);
      f(2.0, 25.45, 1.0, 0.35);
      f(3.0, 25.65, 0.6, 0.35);
    }
  }
  const eyes = voxMesh(e, eyesOpen ? MAT.glow : MAT.vox, { cast: false });
  root.add(eyes);
  root.userData.height = 37 * U;
  return root;
}

// What the hero used on him, set down next to him (small voxel props).
export function itemProp(id) {
  const v = new Vox(U, 77);
  switch (id) {
    case 'village_pig':
      v.box(-5, 2, -3, 10, 6, 6, 0xf2a7b5);
      v.box(5, 3, -2, 3, 4, 4, 0xf2a7b5);
      v.box(7.6, 3.6, -1.2, 1.2, 2, 2.4, 0xe08797, 0);
      v.box(6, 5.6, 1.4, 0.8, 0.8, 0.4, 0x1b1b22, 0);
      v.box(6, 5.6, -1.8, 0.8, 0.8, 0.4, 0x1b1b22, 0);
      v.pair(2.6, 0, -2.4, 2, 2, 2, 0xe39aa9);
      v.box(-3.6, 0, -2.4, 2, 2, 2, 0xe39aa9);
      v.box(-3.6, 0, 0.4, 2, 2, 2, 0xe39aa9);
      v.box(5.4, 7, -2.6, 1.6, 1.6, 1, 0xe08797);
      v.box(5.4, 7, 1.6, 1.6, 1.6, 1, 0xe08797);
      break;
    case 'haybale':
      v.box(-5, 0, -4, 10, 6, 8, 0xe3c766);
      v.box(-5.2, 1.6, -4.2, 10.4, 0.8, 8.4, 0xb8963c, 0);
      v.box(-5.2, 4, -4.2, 10.4, 0.8, 8.4, 0xb8963c, 0);
      break;
    case 'beehive':
      v.box(-3, 0, -3, 6, 2, 6, 0xd9a032);
      v.box(-3.5, 2, -3.5, 7, 2, 7, 0xe8b33c);
      v.box(-3, 4, -3, 6, 2, 6, 0xd9a032);
      v.box(-2, 6, -2, 4, 1.5, 4, 0xe8b33c);
      v.box(-1, 1, 3.4, 2, 2, 0.4, 0x3a2a12, 0);
      break;
    case 'iron_pot':
    case 'bucket':
      v.box(-4, 0, -4, 8, 6, 8, id === 'bucket' ? 0x8aa0b4 : 0x3d3e44);
      v.box(-4.4, 5.4, -4.4, 8.8, 1, 8.8, id === 'bucket' ? 0x9db2c4 : 0x55565c);
      v.pair(4.4, 3, -1, 1.4, 1.2, 2, 0x2a2b30);
      break;
    case 'dentures':
      v.box(-3, 0, -2, 6, 1.6, 4, 0xe98a9a);
      v.box(-2.6, 1.6, -1.6, 5.2, 1.2, 3.4, 0xf8f6ee);
      v.box(-3, 2.8, -2, 6, 1.6, 4, 0xe98a9a);
      break;
    case 'iron_sword':
      v.box(-8, 0, -0.6, 12, 1, 1.2, 0xc9ced6);
      v.box(4, 0, -2, 1, 1.2, 4, 0x8a6a3a);
      v.box(5, 0, -0.6, 3, 1.2, 1.2, 0x6b4a2f);
      break;
    case 'normal_hat':
      v.box(-4, 0, -4, 8, 0.8, 8, 0x8a5c33);
      v.box(-2.5, 0.8, -2.5, 5, 3, 5, 0x9a6b3f);
      break;
    case 'normal_shoes':
      v.pair(0.6, 0, -2, 2.6, 2, 5, 0x6b4a32);
      break;
    default:
      return null;
  }
  return voxMesh(v);
}

// His helm, lying on its side on the shoulder: dark plate, broken crown spikes, dead eye slit.
export function helmModel() {
  const v = new Vox(U, 7);
  const M = 0x2a2830;
  const M2 = 0x3a3742;
  v.box(-4.5, 0, -4.5, 9, 8, 9, M);
  v.box(-4.8, 3, 4.4, 9.6, 1.2, 0.6, 0x090809, 0);
  v.box(-4.8, 4.5, 4.4, 9.6, 3, 0.4, M2);
  for (let i = -2; i <= 2; i++) v.cbox(i * 2, 8, 0, 1.2, 1.5 + (i % 2 === 0 ? 2 : 0.8), 1.2, 0x4a4552);
  v.pair(4.5, 5, -1, 2.4, 1.6, 2, M);
  v.pair(6.6, 6, -1, 1.4, 2.6, 1.6, M2);
  const m = voxMesh(v);
  return m;
}

// A loose pauldron plate.
export function plateModel() {
  const v = new Vox(U, 9);
  v.box(-5, 0, -4, 10, 1.6, 8, 0x2c2a32);
  v.box(-4, 1.6, -3, 8, 1.2, 6, 0x37343e);
  v.box(-4.8, 0.2, 3.6, 9.6, 1, 0.6, 0x5a1612, 0);
  return voxMesh(v);
}

// ------------------------------------------------------------------ scenery

export function treeVox(v, x, z, h, seed) {
  // h: trunk height in voxels. Canopy: two stacked blocks, a lighter top.
  const t = 2 + (seed % 3);
  v.box(x - 2, 0, z - 2, 4, h, 4, 0x6b4a2f);
  const w = 12 + (seed % 2) * 2;
  v.box(x - w / 2, h, z - w / 2, w, 7 + (seed % 3), w, 0x3f8f3a);
  v.box(x - w / 2 + 2, h + 7 + (seed % 3), z - w / 2 + 2, w - 4, 4 + t, w - 4, 0x58aa45);
  v.box(x - w / 2 + 1, h + 2, z + w / 2 - 0.4, 3, 2, 0.6, 0x7cc35a, 0); // leaf highlight
}

export function bushVox(v, x, z, seed) {
  v.box(x - 5, 0, z - 4, 10, 5 + (seed % 2), 8, 0x3c8a38);
  v.box(x - 3, 5, z - 3, 6, 2, 5, 0x55a645);
  if (seed % 3 === 0) {
    v.box(x - 4, 3.5, z + 4, 1.2, 1.2, 0.4, 0xe25a6c, 0);
    v.box(x + 2, 5.2, z + 1, 1.2, 1.2, 1.2, 0xffe070, 0);
  }
}

export function rockVox(v, x, z) {
  v.box(x - 3, 0, z - 2, 6, 3, 5, 0x8e8b86);
  v.box(x - 2, 3, z - 1, 4, 1.5, 3, 0xa5a29b);
}

export function flowerVox(v, x, z, c) {
  v.box(x, 0, z, 0.6, 1.6, 0.6, 0x3d7a30, 0);
  v.box(x - 0.5, 1.6, z - 0.5, 1.6, 1, 1.6, c, 0.02);
}

// Yellow diamond warning sign on a pole (faces +z).
export function signVox(v, x, z, plate = 0xf2c230) {
  v.box(x - 0.6, 0, z - 0.6, 1.2, 15, 1.2, 0x8a8f96);
  v.box(x - 4, 15, z - 0.4, 8, 8, 0.8, plate);
  v.box(x - 3.2, 15.8, z + 0.4, 6.4, 6.4, 0.2, 0x1d1d1f, 0);
  v.box(x - 2.6, 16.4, z + 0.5, 5.2, 5.2, 0.2, plate, 0);
  v.box(x - 0.5, 17.4, z + 0.6, 1, 3, 0.2, 0x1d1d1f, 0);
  v.box(x - 0.5, 16.6, z + 0.6, 1, 0.6, 0.2, 0x1d1d1f, 0);
}

// Guardrail run along x from x0 to x1 (voxel units), posts every tile.
export function railVox(v, x0, x1, z) {
  for (let x = x0; x <= x1; x += 16) v.box(x - 1, 0, z - 1, 2, 9, 2, 0x6e737a);
  v.box(x0 - 1, 5, z + 1, x1 - x0 + 2, 3, 0.8, 0xc9cdd2, 0.02);
  v.box(x0 - 1, 5.6, z + 1.8, x1 - x0 + 2, 1.8, 0.4, 0xe2e5e8, 0.01);
  v.box(x0 - 1, 2.5, z + 1, x1 - x0 + 2, 1, 0.6, 0x9aa0a6, 0.02);
}

// ------------------------------------------------------------------ cars

function extrudeProfile(pts, depth, bevel = 0.02) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 1,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  g.computeVertexNormals();
  return g;
}

function wheel(r, w, rubber, hub) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), rubber);
  tire.rotation.x = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, w + 0.012, 6), hub);
  cap.rotation.x = Math.PI / 2;
  g.add(cap);
  // A spoke bar so the spin reads.
  const bar = new THREE.Mesh(new THREE.BoxGeometry(r * 1.3, r * 0.18, w + 0.02), rubber);
  g.add(bar);
  return g;
}

// Shared car materials, made once.
let CAR = null;
export function carMaterials(tex) {
  if (CAR) return CAR;
  CAR = {
    steel: new THREE.MeshStandardMaterial({ color: 0xc3c6c9, metalness: 0.88, roughness: 0.42, map: tex.brushed, flatShading: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1f2a35, metalness: 0.7, roughness: 0.08, flatShading: true, envMapIntensity: 1.6 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x26282b, metalness: 0.2, roughness: 0.7, flatShading: true }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.9 }),
    hub: new THREE.MeshStandardMaterial({ color: 0x3b3e42, metalness: 0.6, roughness: 0.45, flatShading: true }),
    lightW: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.2, 3.0), toneMapped: false }),
    lightR: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.15, 0.12), toneMapped: false }),
    paint: new THREE.MeshPhysicalMaterial({ color: 0xc4121b, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, flatShading: true }),
    hover: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.6, 3.2), toneMapped: false }),
    thrust: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.32, 0.62), toneMapped: false, transparent: true, opacity: 0.75, depthWrite: false }),
  };
  return CAR;
}

// Angular stainless wedge pickup, 2.8 tiles long, faces +x.
export function truckModel(tex) {
  const M = carMaterials(tex);
  const root = new THREE.Group();
  const L = 1.4;
  const roof = (x) => (x >= -0.1 ? 0.55 + ((1.42 - x) / 1.52) * 0.45 : 1.0 - ((-0.1 - x) / 1.3) * 0.2);
  const bodyPts = [[-L, 0.3], [L, 0.3], [1.42, 0.55], [-0.1, 1.0], [-L, 0.8]];
  const body = new THREE.Mesh(extrudeProfile(bodyPts, 0.94, 0.012), M.steel);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);
  // Glass: windshield + roof strip (narrower than the body so pillars show), side windows.
  const gTop = [[0.95, roof(0.95) + 0.012], [-0.1, 1.012], [-0.7, roof(-0.7) + 0.012], [-0.7, roof(-0.7) - 0.05], [0.95, roof(0.95) - 0.05]];
  root.add(new THREE.Mesh(extrudeProfile(gTop, 0.8, 0), M.glass));
  const gSide = [[0.86, roof(0.86) - 0.04], [-0.08, 0.955], [-0.68, roof(-0.68) - 0.04], [-0.68, 0.7], [0.86, 0.66]];
  root.add(new THREE.Mesh(extrudeProfile(gSide, 0.952, 0), M.glass));
  // Black lower cladding + arches.
  const clad = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.14, 0.97), M.trim);
  clad.position.y = 0.3;
  clad.castShadow = true;
  root.add(clad);
  for (const x of [-0.95, 0.95]) {
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.975), M.trim);
    arch.position.set(x, 0.42, 0);
    root.add(arch);
  }
  // Light bars: full-width white across the nose, red across the tail.
  const fb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.9), M.lightW);
  fb.position.set(1.415, 0.548, 0);
  root.add(fb);
  const rb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.9), M.lightR);
  rb.position.set(-1.405, 0.74, 0);
  root.add(rb);
  // Wheels.
  root.userData.wheels = [];
  for (const x of [-0.95, 0.95]) {
    for (const z of [-0.43, 0.43]) {
      const w = wheel(0.22, 0.16, M.rubber, M.hub);
      w.position.set(x, 0.22, z);
      root.add(w);
      root.userData.wheels.push(w);
    }
  }
  root.userData.len = 2.85;
  root.userData.wheelR = 0.22;
  return root;
}

// Low red sports car that hovers: wheels folded flat into glowing hover pads, rear thrusters.
export function roadsterModel(tex) {
  const M = carMaterials(tex);
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    extrudeProfile([[-1.1, 0.06], [1.08, 0.06], [1.14, 0.17], [0.9, 0.28], [0.32, 0.34], [0.02, 0.52], [-0.48, 0.52], [-0.86, 0.38], [-1.12, 0.36]], 0.96, 0.04),
    M.paint,
  );
  body.castShadow = true;
  root.add(body);
  const canopy = new THREE.Mesh(extrudeProfile([[0.3, 0.34], [0.03, 0.5], [-0.44, 0.5], [-0.62, 0.38]], 0.72, 0.02), M.glass);
  canopy.position.y = 0.025;
  root.add(canopy);
  // Black splitter + rear diffuser.
  const sp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.98), M.trim);
  sp.position.set(1.02, 0.07, 0);
  root.add(sp);
  const df = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.9), M.trim);
  df.position.set(-1.08, 0.1, 0);
  root.add(df);
  // Lights.
  for (const z of [-0.34, 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.18), M.lightW);
    hl.position.set(1.11, 0.19, z);
    root.add(hl);
  }
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.86), M.lightR);
  tl.position.set(-1.13, 0.3, 0);
  root.add(tl);
  // Hover pads (where the wheels were).
  root.userData.pads = [];
  for (const x of [-0.7, 0.72]) {
    for (const z of [-0.4, 0.4]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 16), M.rubber);
      pad.position.set(x, 0.03, z);
      root.add(pad);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 20), M.hover);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, -0.005, z);
      root.add(ring);
      root.userData.pads.push(ring);
    }
  }
  // Thruster cones.
  root.userData.thrust = [];
  for (const z of [-0.24, 0.24]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.38, 10, 1, true), M.thrust);
    c.rotation.z = Math.PI / 2;
    c.position.set(-1.31, 0.22, z);
    root.add(c);
    root.userData.thrust.push(c);
  }
  root.userData.len = 2.3;
  return root;
}
