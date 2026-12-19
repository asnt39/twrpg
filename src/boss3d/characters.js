// Code-built fallback models: a jointed dark-fantasy knight for the hero and an armored,
// crowned, horned demon king with a tattered cloth cape. Used whenever
// assets/models/hero.glb / demonlord.glb are missing.

import * as THREE from 'three';
import { Rig } from './rig.js';
import { PoseAnimator, compileClips } from './anim.js';
import { Cloth } from './cloth.js';
import {
  HERO_SPEC, HERO_CLIPS, HERO_GAIT, HERO_STANCE,
  BOSS_SPEC, BOSS_CLIPS, BOSS_GAIT, BOSS_STANCE,
} from './clips.js';

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Tapered limb along -Y from the joint.
function limb(len, r0, r1, mat, { sx = 1, sz = 1, y0 = 0, seg = 12, z = 0 } = {}) {
  const g = new THREE.CylinderGeometry(r0, r1, len, seg, 2);
  g.translate(0, -len / 2 - y0, 0);
  g.scale(sx, 1, sz);
  const m = mesh(g, mat);
  m.position.z = z;
  return m;
}

function lathe(profile, mat, { segs = 28, sx = 1, sz = 1, y = 0, phiStart = 0, phiLength = Math.PI * 2 } = {}) {
  const pts = profile.map(([r, yy]) => new THREE.Vector2(r, yy));
  const g = new THREE.LatheGeometry(pts, segs, phiStart, phiLength);
  g.scale(sx, 1, sz);
  g.translate(0, y, 0);
  return mesh(g, mat);
}

function sphere(r, mat, { sx = 1, sy = 1, sz = 1, seg = 16 } = {}) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(8, seg >> 1));
  g.scale(sx, sy, sz);
  return mesh(g, mat);
}

function dome(r, mat, { theta = Math.PI / 2, seg = 18 } = {}) {
  const g = new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, theta);
  return mesh(g, mat);
}

function cone(r, h, mat, seg = 8) {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(0, h / 2, 0);
  return mesh(g, mat);
}

function box(w, h, d, mat) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat);
}

// Tube with a radius that tapers along a curve (horns).
function taperedTube(points, r0, r1, mat, tubular = 20, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos = [];
  const idx = [];
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    const p = curve.getPointAt(t);
    const r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(p.x + r * (c * N.x + s * B.x), p.y + r * (c * N.y + s * B.y), p.z + r * (c * N.z + s * B.z));
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return mesh(g, mat);
}

// Blade from an outline (blade grows along +Y in the shape), turned so it runs along +Z
// with the edge vertical and the flat facing ±X.
function bladeGeo(outline, thick) {
  const shape = new THREE.Shape();
  outline.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: true, bevelThickness: thick * 0.45, bevelSize: thick * 0.5, bevelSegments: 1, steps: 1,
  });
  g.translate(0, 0, -thick / 2);
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

function addSockets(weapon, baseZ, tipZ) {
  const base = new THREE.Object3D();
  base.position.set(0, 0, baseZ);
  const tip = new THREE.Object3D();
  tip.position.set(0, 0, tipZ);
  weapon.add(base, tip);
  return { base, tip };
}

// ------------------------------------------------------------------ materials

export function makeMaterials(tex) {
  const m = {};
  m.steel = new THREE.MeshStandardMaterial({
    color: 0x8f949c, metalness: 0.92, roughness: 1, roughnessMap: tex.metal.roughnessMap,
    normalMap: tex.metal.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), map: tex.metal.map,
  });
  m.blackSteel = new THREE.MeshStandardMaterial({
    color: 0x55565e, metalness: 0.82, roughness: 1, roughnessMap: tex.metal.roughnessMap,
    normalMap: tex.metal.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), map: tex.metal.map,
  });
  m.gold = new THREE.MeshStandardMaterial({
    color: 0x9a7440, metalness: 1, roughness: 0.9, roughnessMap: tex.metal.roughnessMap,
    normalMap: tex.metal.normalMap, normalScale: new THREE.Vector2(0.4, 0.4),
  });
  m.leather = new THREE.MeshStandardMaterial({ color: 0x3a2a20, metalness: 0, roughness: 0.78, normalMap: tex.metal.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) });
  m.wool = new THREE.MeshStandardMaterial({
    color: 0x6b6b70, metalness: 0, roughness: 1, map: tex.clothHero.map, normalMap: tex.clothHero.normalMap,
    roughnessMap: tex.clothHero.roughnessMap, side: THREE.DoubleSide,
  });
  m.woolSolid = new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0, roughness: 0.95, side: THREE.DoubleSide, normalMap: tex.clothHero.normalMap });
  m.cape = new THREE.MeshStandardMaterial({
    color: 0x8a6c6c, metalness: 0, roughness: 1, map: tex.clothBoss.map, normalMap: tex.clothBoss.normalMap,
    roughnessMap: tex.clothBoss.roughnessMap, side: THREE.DoubleSide, alphaTest: 0.5,
  });
  m.scarf = new THREE.MeshStandardMaterial({
    color: 0x8c8378, metalness: 0, roughness: 1, map: tex.clothHero.map, normalMap: tex.clothHero.normalMap,
    roughnessMap: tex.clothHero.roughnessMap, side: THREE.DoubleSide, alphaTest: 0.5,
  });
  m.grip = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.85, metalness: 0 });
  m.heroBlade = new THREE.MeshStandardMaterial({ color: 0xd6dae0, metalness: 0.9, roughness: 0.26, emissive: 0x15181d, roughnessMap: tex.metal.roughnessMap, normalMap: tex.metal.normalMap, normalScale: new THREE.Vector2(0.15, 0.15) });
  m.bossBlade = new THREE.MeshStandardMaterial({
    color: 0x2a2a2e, metalness: 0.95, roughness: 0.9, roughnessMap: tex.metal.roughnessMap,
    normalMap: tex.metal.normalMap, normalScale: new THREE.Vector2(0.7, 0.7),
  });
  m.voidFace = new THREE.MeshBasicMaterial({ color: 0x020203 });
  m.eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.55, 0.18) });
  m.rune = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.2, 0.35, 0.12), map: tex.bladeRunes, blending: THREE.AdditiveBlending,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  return m;
}

// ------------------------------------------------------------------ hero

export function buildHero(mat) {
  const rig = new Rig(HERO_SPEC);
  const j = rig.j;
  const S = HERO_SPEC;

  // Hips: belt + short skirt of padded tassets.
  j.hips.add(lathe([[0.17, 0.08], [0.19, 0.0], [0.24, -0.2], [0.25, -0.24]], mat.woolSolid, { sx: 1.05, sz: 0.85 }));
  const belt = mesh(new THREE.TorusGeometry(0.17, 0.022, 6, 24), mat.leather);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.08, 0.86, 1);
  belt.position.y = 0.06;
  j.hips.add(belt);
  const buckle = box(0.05, 0.045, 0.02, mat.gold);
  buckle.position.set(0, 0.06, 0.16);
  j.hips.add(buckle);
  // Waist and chest: gambeson with a steel breastplate on top.
  j.spine.add(limb(0.22, 0.16, 0.165, mat.woolSolid, { y0: -0.22, sx: 1.1, sz: 0.85 }));
  j.chest.add(lathe([[0.15, -0.02], [0.19, 0.1], [0.205, 0.2], [0.185, 0.28], [0.12, 0.33], [0.06, 0.34]], mat.woolSolid, { sx: 1.12, sz: 0.82 }));
  j.chest.add(lathe([[0.15, 0.02], [0.2, 0.12], [0.212, 0.21], [0.19, 0.28], [0.13, 0.32]], mat.steel, { sx: 1.1, sz: 0.86, phiStart: -Math.PI / 2 + 0.25, phiLength: Math.PI - 0.5 }));
  const gorget = lathe([[0.09, 0.0], [0.11, 0.04], [0.1, 0.09]], mat.steel, { y: 0.3 });
  j.chest.add(gorget);
  // Head: hood over a dark void where the face would be.
  const face = sphere(0.1, mat.voidFace, { sy: 1.15, sz: 0.9 });
  face.position.set(0, 0.11, 0.02);
  j.head.add(face);
  const hood = lathe([[0.12, -0.06], [0.145, 0.04], [0.15, 0.12], [0.13, 0.2], [0.08, 0.26], [0.0, 0.28]], mat.wool, { sx: 1.02, sz: 1.12, phiStart: Math.PI * 0.18, phiLength: Math.PI * 1.64 });
  hood.position.z = -0.01;
  j.head.add(hood);
  const hoodTail = cone(0.07, 0.22, mat.wool, 10);
  hoodTail.rotation.x = -2.2;
  hoodTail.position.set(0, 0.16, -0.12);
  j.head.add(hoodTail);
  const cowl = lathe([[0.2, -0.04], [0.16, 0.02], [0.12, 0.08]], mat.wool, { y: 0.29, sx: 1.1, sz: 1.0 });
  j.chest.add(cowl);

  // Arms.
  const pauldronL = dome(0.11, mat.steel);
  pauldronL.scale.set(1.0, 0.8, 1.1);
  pauldronL.position.set(0.03, -0.02, 0);
  pauldronL.rotation.z = -0.35;
  j.uArmL.add(pauldronL);
  const pauldronL2 = dome(0.1, mat.steel);
  pauldronL2.scale.set(0.95, 0.6, 1.0);
  pauldronL2.position.set(0.04, -0.07, 0);
  pauldronL2.rotation.z = -0.5;
  j.uArmL.add(pauldronL2);
  const pauldronR = dome(0.095, mat.leather);
  pauldronR.scale.set(1, 0.75, 1.05);
  pauldronR.position.set(-0.02, -0.02, 0);
  pauldronR.rotation.z = 0.3;
  j.uArmR.add(pauldronR);
  for (const side of ['L', 'R']) {
    j['uArm' + side].add(limb(S.uArm, 0.058, 0.05, mat.woolSolid));
    j['fArm' + side].add(limb(0.13, 0.045, 0.04, mat.woolSolid));
    j['fArm' + side].add(limb(0.15, 0.05, 0.043, mat.steel, { y0: 0.1 }));
    const elbow = sphere(0.045, mat.steel);
    j['fArm' + side].add(elbow);
    const glove = box(0.07, 0.1, 0.085, mat.leather);
    glove.position.y = -0.045;
    j['hand' + side].add(glove);
    const cuff = lathe([[0.04, 0.0], [0.055, 0.04]], mat.leather, { y: -0.01, segs: 14 });
    j['hand' + side].add(cuff);
    // Legs: trousers, knee cop, tall boots.
    j['thigh' + side].add(limb(S.thigh, 0.085, 0.066, mat.woolSolid, { sz: 1.05 }));
    const knee = sphere(0.055, mat.steel, { sz: 0.8 });
    knee.position.set(0, 0.0, 0.035);
    j['shin' + side].add(knee);
    j['shin' + side].add(limb(S.shin - 0.06, 0.062, 0.05, mat.leather, { y0: 0.06 }));
    const boot = box(0.085, 0.07, 0.2, mat.leather);
    boot.position.set(0, -0.03, 0.05);
    j['foot' + side].add(boot);
    const toe = sphere(0.043, mat.leather, { sx: 1, sy: 0.8, sz: 1.2 });
    toe.position.set(0, -0.035, 0.14);
    j['foot' + side].add(toe);
  }

  // Longsword: guard, grip, pommel, fullered blade.
  const w = rig.weapon;
  const L = 0.98;
  const blade = mesh(bladeGeo([[-0.024, 0], [-0.02, L * 0.82], [0, L], [0.02, L * 0.82], [0.024, 0]], 0.008), mat.heroBlade);
  blade.position.z = 0.09;
  w.add(blade);
  const guard = box(0.024, 0.22, 0.026, mat.steel);
  guard.position.z = 0.075;
  w.add(guard);
  const grip = limb(0.19, 0.016, 0.016, mat.grip, { seg: 8 });
  grip.rotation.x = Math.PI / 2;
  grip.position.z = 0.065;
  w.add(grip);
  const pommel = sphere(0.026, mat.steel);
  pommel.position.z = -0.14;
  w.add(pommel);
  rig.gripL.position.set(0, 0, -0.1);
  const sockets = addSockets(w, 0.12, 0.09 + L);

  // Short tattered mantle over the shoulders.
  const anchors = (i, out) => {
    const t = i / 6;
    out.set(-0.2 + t * 0.4, 0.31 - Math.abs(t - 0.5) * 0.06, -0.13 - (1 - Math.abs(t - 0.5) * 2) * 0.02);
    j.chest.localToWorld(out);
  };
  const cols = [
    { j: j.chest, o: new THREE.Vector3(0, 0.16, -0.02), r: 0.23 },
    { j: j.spine, o: new THREE.Vector3(0, 0.08, 0), r: 0.21 },
    { j: j.hips, o: new THREE.Vector3(0, -0.06, -0.02), r: 0.23 },
    { j: j.thighL, o: new THREE.Vector3(0, -0.22, 0), r: 0.11 },
    { j: j.thighR, o: new THREE.Vector3(0, -0.22, 0), r: 0.11 },
  ].map((c) => ({ ...c, c: new THREE.Vector3() }));
  const colliders = () => {
    for (const c of cols) c.c.copy(c.o).applyMatrix4(c.j.matrixWorld);
    return cols;
  };
  const clips = compileClips(HERO_CLIPS, HERO_STANCE, HERO_SPEC);
  const anim = new PoseAnimator(rig, clips, HERO_GAIT);
  anim.play('Idle', { fade: 0 });
  anim.update(0);
  const cloth = new Cloth({ nx: 7, ny: 11, width: 0.42, length: 0.92, material: mat.scarf, anchors, colliders, drag: 0.975, wind: 0.6 });

  return { rig, anim, cloth, sockets, height: 1.8, radius: 0.38 };
}

// ------------------------------------------------------------------ demon king

export function buildBoss(mat) {
  const rig = new Rig(BOSS_SPEC);
  const j = rig.j;
  const S = BOSS_SPEC;
  const A = mat.blackSteel;
  const G = mat.gold;

  // Fauld: three overlapping lames flaring down from the waist.
  for (let k = 0; k < 3; k++) {
    const y = 0.06 - k * 0.13;
    j.hips.add(lathe([[0.33 + k * 0.035, y + 0.02], [0.36 + k * 0.04, y - 0.06], [0.4 + k * 0.045, y - 0.16]], A, { sx: 1.08, sz: 0.86, segs: 30 }));
  }
  const beltG = mesh(new THREE.TorusGeometry(0.33, 0.025, 6, 30), G);
  beltG.rotation.x = Math.PI / 2;
  beltG.scale.set(1.08, 0.86, 1);
  beltG.position.y = 0.09;
  j.hips.add(beltG);
  // Loin plate hanging in front (rigid, swings with hips).
  const loin = box(0.26, 0.5, 0.03, A);
  loin.position.set(0, -0.32, 0.33);
  loin.rotation.x = -0.12;
  j.hips.add(loin);
  // Abdomen lames.
  for (let k = 0; k < 3; k++) {
    j.spine.add(lathe([[0.29, 0.02 + k * 0.11], [0.31, 0.08 + k * 0.11], [0.3, 0.13 + k * 0.11]], A, { sx: 1.12, sz: 0.82, segs: 30 }));
  }
  // Cuirass with a keel ridge and gold trim.
  j.chest.add(lathe([[0.3, -0.02], [0.37, 0.1], [0.41, 0.26], [0.4, 0.42], [0.32, 0.54], [0.18, 0.6]], A, { sx: 1.14, sz: 0.8, segs: 36 }));
  const ridge = box(0.035, 0.5, 0.05, A);
  ridge.position.set(0, 0.26, 0.32);
  ridge.rotation.x = -0.08;
  j.chest.add(ridge);
  for (const [y, r] of [[0.0, 0.31], [0.55, 0.22]]) {
    const t = mesh(new THREE.TorusGeometry(r, 0.02, 6, 32), G);
    t.rotation.x = Math.PI / 2;
    t.scale.set(1.14, 0.8, 1);
    t.position.y = y;
    j.chest.add(t);
  }
  // Gorget.
  j.chest.add(lathe([[0.22, 0.52], [0.2, 0.62], [0.16, 0.72]], A, { sx: 1.05, sz: 0.95, segs: 24 }));
  j.neck.add(limb(0.18, 0.12, 0.12, A, { y0: -0.18 }));

  // Great helm, eye slit, burning eyes, crown of thorns and horns.
  const helm = lathe([[0.15, -0.04], [0.19, 0.04], [0.205, 0.17], [0.2, 0.27], [0.16, 0.36], [0.07, 0.41], [0.0, 0.42]], A, { sx: 1.0, sz: 1.12, segs: 30 });
  j.head.add(helm);
  const face = box(0.28, 0.05, 0.05, mat.voidFace);
  face.position.set(0, 0.175, 0.205);
  j.head.add(face);
  const keel = box(0.03, 0.32, 0.04, A);
  keel.position.set(0, 0.17, 0.215);
  j.head.add(keel);
  const eyes = [];
  for (const x of [-0.065, 0.065]) {
    const e = sphere(0.02, mat.eye, { sx: 1.6, sy: 0.6, sz: 0.6 });
    e.position.set(x, 0.177, 0.232);
    e.castShadow = false;
    j.head.add(e);
    eyes.push(e);
  }
  const band = mesh(new THREE.TorusGeometry(0.205, 0.022, 6, 30), G);
  band.rotation.x = Math.PI / 2;
  band.scale.set(1, 1.12, 1);
  band.position.y = 0.3;
  j.head.add(band);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    const h = k % 2 === 0 ? 0.3 + (k % 4) * 0.04 : 0.15;
    const sp = cone(0.03, h, A, 5);
    sp.position.set(Math.sin(a) * 0.2, 0.3, Math.cos(a) * 0.225);
    sp.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3);
    j.head.add(sp);
  }
  for (const sx of [-1, 1]) {
    const pts = [
      new THREE.Vector3(sx * 0.17, 0.24, -0.02),
      new THREE.Vector3(sx * 0.33, 0.3, -0.08),
      new THREE.Vector3(sx * 0.44, 0.48, -0.24),
      new THREE.Vector3(sx * 0.42, 0.72, -0.44),
      new THREE.Vector3(sx * 0.34, 0.86, -0.62),
    ];
    j.head.add(taperedTube(pts, 0.055, 0.006, A, 24, 9));
  }

  // Pauldrons: stacked lames with spikes; couters, vambraces, gauntlets.
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? 1 : -1;
    const ua = j['uArm' + side];
    for (let k = 0; k < 3; k++) {
      const p = dome(0.27 - k * 0.03, A, { theta: Math.PI * 0.55 });
      p.scale.set(1.0, 0.75, 1.1);
      p.position.set(sx * (0.04 + k * 0.02), 0.06 - k * 0.1, 0);
      p.rotation.z = -sx * (0.45 + k * 0.12);
      ua.add(p);
    }
    const rim = mesh(new THREE.TorusGeometry(0.255, 0.016, 5, 24, Math.PI * 1.1), G);
    rim.position.set(sx * 0.05, 0.035, 0);
    rim.rotation.set(Math.PI / 2, 0, sx > 0 ? -0.5 : Math.PI + 0.5);
    ua.add(rim);
    for (let k = 0; k < 3; k++) {
      const sp = cone(0.035, 0.22 - k * 0.04, A, 5);
      sp.position.set(sx * (0.1 + k * 0.05), 0.16 - k * 0.05, -0.08 + k * 0.08);
      sp.rotation.z = -sx * (0.5 + k * 0.25);
      ua.add(sp);
    }
    ua.add(limb(S.uArm, 0.135, 0.115, A));
    // Rerebrace plate over the bicep.
    const rere = lathe([[0.15, 0.0], [0.155, -0.18], [0.13, -0.34]], A, { segs: 14, phiStart: sx > 0 ? -0.3 : Math.PI * 0.6, phiLength: Math.PI * 1.3 });
    rere.position.y = -0.08;
    ua.add(rere);
    const fa = j['fArm' + side];
    const couter = sphere(0.13, A, { sz: 1.15 });
    fa.add(couter);
    const elbowSpike = cone(0.03, 0.16, A, 5);
    elbowSpike.rotation.x = -Math.PI / 2 - 0.2;
    elbowSpike.position.z = -0.06;
    fa.add(elbowSpike);
    fa.add(limb(S.fArm - 0.04, 0.115, 0.095, A, { y0: 0.04 }));
    const cuff = lathe([[0.1, 0.06], [0.155, -0.08]], A, { y: -S.fArm + 0.06, segs: 18 });
    fa.add(cuff);
    const gaunt = box(0.15, 0.19, 0.17, A);
    gaunt.position.y = -0.07;
    j['hand' + side].add(gaunt);
    const knuck = box(0.13, 0.04, 0.15, G);
    knuck.position.y = -0.14;
    j['hand' + side].add(knuck);

    // Legs.
    const th = j['thigh' + side];
    th.add(limb(S.thigh, 0.205, 0.16, A, { sz: 1.08 }));
    const tasset = lathe([[0.25, 0.0], [0.27, -0.24], [0.255, -0.46]], A, { segs: 12, phiStart: -0.9 + (sx > 0 ? 0.6 : -0.6), phiLength: 1.8 });
    tasset.position.y = 0.02;
    th.add(tasset);
    const sh = j['shin' + side];
    const poleyn = sphere(0.155, A, { sz: 0.95 });
    poleyn.position.z = 0.06;
    sh.add(poleyn);
    const kneeSpike = cone(0.035, 0.16, A, 5);
    kneeSpike.rotation.x = Math.PI / 2 - 0.3;
    kneeSpike.position.set(0, 0.02, 0.12);
    sh.add(kneeSpike);
    sh.add(limb(S.shin - 0.06, 0.15, 0.105, A, { y0: 0.06 }));
    // Greave flare at the ankle.
    const greave = lathe([[0.11, 0.0], [0.14, -0.12]], A, { y: -S.shin + 0.16, segs: 16 });
    sh.add(greave);
    const ft = j['foot' + side];
    const sab = box(0.21, 0.13, 0.38, A);
    sab.position.set(0, -0.05, 0.08);
    ft.add(sab);
    const toe = cone(0.07, 0.18, A, 6);
    toe.rotation.x = Math.PI / 2;
    toe.scale.set(1.1, 1, 0.6);
    toe.position.set(0, -0.07, 0.24);
    ft.add(toe);
  }

  // Greatsword: wide serrated blade, thorned guard, long two-hand grip.
  const w = rig.weapon;
  const L = 2.3;
  const outline = [];
  const half = (y) => {
    const t = y / L;
    if (t > 0.86) return 0.13 * (1 - (t - 0.86) / 0.14);
    return 0.135 - t * 0.02;
  };
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const y = (i / steps) * L;
    let x = half(y);
    const t = y / L;
    if (t > 0.08 && t < 0.42 && i % 2 === 1) x -= 0.03;
    if (t > 0.6 && t < 0.7 && i % 3 === 0) x -= 0.02;
    outline.push([-x, y]);
  }
  for (let i = steps; i >= 0; i--) {
    const y = (i / steps) * L;
    let x = half(y);
    const t = y / L;
    if (t > 0.12 && t < 0.46 && i % 2 === 0) x -= 0.028;
    outline.push([x, y]);
  }
  const blade = mesh(bladeGeo(outline, 0.03), mat.bossBlade);
  blade.position.z = 0.14;
  w.add(blade);
  for (const sx of [-1, 1]) {
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.06, L * 0.78), mat.rune);
    rune.rotation.set(-Math.PI / 2, 0, 0);
    rune.rotation.y = sx * Math.PI / 2;
    rune.position.set(sx * 0.031, 0, 0.14 + L * 0.42);
    rune.renderOrder = 2;
    w.add(rune);
  }
  const guard = box(0.06, 0.66, 0.09, A);
  guard.position.z = 0.1;
  w.add(guard);
  for (const sy of [-1, 1]) {
    const thorn = cone(0.035, 0.22, A, 5);
    thorn.position.set(0, sy * 0.32, 0.1);
    thorn.rotation.x = sy * (Math.PI / 2 + 0.6);
    w.add(thorn);
  }
  const gem = sphere(0.04, mat.eye);
  gem.position.set(0, 0, 0.1);
  gem.scale.set(1.6, 1, 1);
  w.add(gem);
  const grip = limb(0.58, 0.028, 0.028, mat.grip, { seg: 8 });
  grip.rotation.x = Math.PI / 2;
  grip.position.z = 0.06;
  w.add(grip);
  const pommel = sphere(0.055, A, { sz: 1.3 });
  pommel.position.z = -0.54;
  w.add(pommel);
  rig.gripL.position.set(0, 0, -0.26);
  const sockets = addSockets(w, 0.2, 0.14 + L);

  // Cape: pinned across the back of the pauldrons, drags along the floor.
  const NX = 12;
  const anchors = (i, out) => {
    const t = i / (NX - 1);
    const x = -0.56 + t * 1.12;
    out.set(x, 0.52 - Math.abs(t - 0.5) * 0.08, -0.3 - (1 - Math.abs(t - 0.5) * 2) * 0.04);
    j.chest.localToWorld(out);
  };
  const cols = [
    { j: j.chest, o: new THREE.Vector3(0, 0.3, -0.04), r: 0.48 },
    { j: j.spine, o: new THREE.Vector3(0, 0.15, 0), r: 0.42 },
    { j: j.hips, o: new THREE.Vector3(0, -0.12, -0.04), r: 0.46 },
    { j: j.thighL, o: new THREE.Vector3(0, -0.4, -0.02), r: 0.2 },
    { j: j.thighR, o: new THREE.Vector3(0, -0.4, -0.02), r: 0.2 },
    { j: j.shinL, o: new THREE.Vector3(0, -0.35, 0), r: 0.15 },
    { j: j.shinR, o: new THREE.Vector3(0, -0.35, 0), r: 0.15 },
  ].map((c) => ({ ...c, c: new THREE.Vector3() }));
  const colliders = () => {
    for (const c of cols) c.c.copy(c.o).applyMatrix4(c.j.matrixWorld);
    return cols;
  };
  const clips = compileClips(BOSS_CLIPS, BOSS_STANCE, BOSS_SPEC);
  const anim = new PoseAnimator(rig, clips, BOSS_GAIT);
  anim.breath = 1.4;
  anim.play('Idle', { fade: 0 });
  anim.update(0);
  const cloth = new Cloth({ nx: NX, ny: 16, width: 1.2, length: 2.55, material: mat.cape, anchors, colliders, drag: 0.982, wind: 1.1 });

  return { rig, anim, cloth, sockets, eyes, height: 3.4, radius: 0.85 };
}
