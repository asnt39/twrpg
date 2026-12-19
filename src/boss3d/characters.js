// Code-built fallback models: a jointed dark-fantasy knight for the hero and an armored,
// crowned, horned demon king with a tattered cloth cape. Used whenever
// assets/models/hero.glb / demonlord.glb are missing.

import * as THREE from 'three';
import { Rig } from './rig.js';
import { PoseAnimator, compileClips } from './anim.js';
import { Cloth, ClothSet } from './cloth.js';
import { toCreasedNormals, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
  bossMaterials(m, tex);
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
//
// Read as forged plate, not moulded plastic: smooth hammered-steel shells and bevelled cut
// plates layered over a ring-mail under-layer, held by straps and rivets. The silhouette is tall and narrow-waisted under a broad, asymmetric mantle of
// shoulder plates and a standing collar, and the only warm light on him comes from the
// seams: eyes, the slits between the waist lames, the heart under the keel and the blade.

const CREASE = (32 * Math.PI) / 180;

function creased(m, angle = CREASE) {
  const g = toCreasedNormals(m.geometry, angle);
  m.geometry.dispose();
  m.geometry = g;
  return m;
}

// Lathe with few segments; a vertex sits on +Z so the front carries a ridge.
function shell(profile, mat, { segs = 10, sx = 1, sz = 1, y = 0, phiStart = 0, phiLength = Math.PI * 2 } = {}) {
  return lathe(profile, mat, { segs: Math.round(segs * 1.7), sx, sz, y, phiStart, phiLength });
}

// Resample a closed outline so long edges carry vertices (needed to bend it).
function densify(outline, step = 0.035) {
  const out = [];
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % outline.length];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 0; k < n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return out;
}

// A bevelled plate cut from an outline (x across, y up), outer face looking along +Z,
// wrapped around a vertical cylinder of radius R. flare pushes the lower edge outward.
function plate(outline, mat, { R = 0, thick = 0.022, bevel = 0.012, flare = 0 } = {}) {
  const pts = densify(outline);
  const shape = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1, curveSegments: 1,
  });
  g.translate(0, 0, -thick);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i) - Math.min(0, y) * flare;
    if (R > 0) {
      const a = x / R;
      const r = R + z;
      p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r - R);
    } else p.setZ(i, z);
  }
  return creased(mesh(g, mat), (40 * Math.PI) / 180);
}

// Four-sided spike (pyramid), point along +Y.
function spike(r, h, mat) {
  return creased(cone(r, h, mat, 4), 0.1);
}

export function bossMaterials(mat, tex) {
  if (mat.bossPlate) return mat;
  const t = tex.forged || tex.metal;
  // Forged gunmetal: the same hammered steel as the rest of the arena, a little blacker.
  mat.bossPlate = new THREE.MeshStandardMaterial({
    color: 0x6e6f78, metalness: 0.92, roughness: 1, map: t.map, roughnessMap: t.roughnessMap,
    normalMap: t.normalMap, normalScale: new THREE.Vector2(0.6, 0.6),
  });
  // Ring mail under the plates: darker, rougher, fine pattern.
  const m = tex.mail || t;
  mat.bossUnder = new THREE.MeshStandardMaterial({
    color: 0xb4b4bc, metalness: 0.85, roughness: 1, map: m.map, roughnessMap: m.roughnessMap,
    normalMap: m.normalMap, normalScale: new THREE.Vector2(1.0, 1.0),
  });
  mat.bossTrim = new THREE.MeshStandardMaterial({
    color: 0x5e4528, metalness: 1, roughness: 1, roughnessMap: t.roughnessMap, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.4, 0.4),
  });
  mat.bossStrap = new THREE.MeshStandardMaterial({ color: 0x2a1d17, metalness: 0, roughness: 0.8, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.5, 0.5) });
  mat.ember = new THREE.MeshStandardMaterial({ color: 0x120202, emissive: new THREE.Color(1, 0.28, 0.07), emissiveIntensity: 2.2, roughness: 1, metalness: 0 });
  mat.tabard = new THREE.MeshStandardMaterial({
    color: 0x8a2a24, metalness: 0, roughness: 1, map: tex.clothBoss.map, normalMap: tex.clothBoss.normalMap,
    roughnessMap: tex.clothBoss.roughnessMap, side: THREE.DoubleSide, alphaTest: 0.5,
  });
  mat.bossCape = new THREE.MeshStandardMaterial({
    color: 0x8a2622, metalness: 0, roughness: 1, map: tex.clothBoss.map, normalMap: tex.clothBoss.normalMap,
    roughnessMap: tex.clothBoss.roughnessMap, side: THREE.DoubleSide, alphaTest: 0.5,
  });
  return mat;
}

// Fold a lathe's front back from x = 0 so it carries a centre ridge, then crease only that
// ridge (the rest of the shell stays smooth). k: how far back per metre of |x|.
function ridge(m, k, maxX = 0.2) {
  const p = m.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    if (z <= 0) continue;
    const x = Math.abs(p.getX(i));
    p.setZ(i, z - k * Math.min(x, maxX) * Math.min(1, z / 0.1));
  }
  m.geometry.computeVertexNormals();
  return creased(m, (14 * Math.PI) / 180);
}

// Rivet heads and other tiny studs, merged into one draw call per parent.
function studs(parent, mat, pts, r = 0.014) {
  const geos = pts.map(([x, y, z]) => {
    const g = new THREE.SphereGeometry(r, 6, 4);
    g.scale(1, 1, 0.6);
    g.translate(x, y, z);
    return g;
  });
  const m = mesh(mergeGeometries(geos), mat);
  m.castShadow = false;
  parent.add(m);
  geos.forEach((g) => g.dispose());
  return m;
}

// Rivets along an arc of a lathe surface: (radius, y) at angles, scaled like the shell.
function studRing(parent, mat, { r, y, from, to, n, sx = 1, sz = 1, size = 0.013 }) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * i) / Math.max(1, n - 1);
    pts.push([Math.sin(a) * r * sx, y, Math.cos(a) * r * sz]);
  }
  return studs(parent, mat, pts, size);
}

// Flat leather strap wrapped around a lathe-ish surface (a thin ring), with a buckle stud.
function strap(parent, mat, r, y, { sx = 1, sz = 1, w = 0.05, from = 0, to = Math.PI * 2, segs = 12 } = {}) {
  const s = lathe([[r, y + w / 2], [r + 0.008, y + w / 2], [r + 0.008, y - w / 2], [r, y - w / 2]], mat, { segs: Math.round(segs * 1.5), sx, sz, phiStart: from, phiLength: to - from });
  parent.add(s);
  return s;
}

// Thin sharp blade-shaped eye: a long sliver slanted up toward the temple, pointed at the outer end.
function eyeBlade(mat, sx) {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.lineTo(sx * 0.03, 0.012);
  sh.lineTo(sx * 0.1, 0.05);
  sh.lineTo(sx * 0.035, 0.0);
  sh.lineTo(0, -0.008);
  sh.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat);
  m.castShadow = false;
  return m;
}

export function buildBoss(mat) {
  const rig = new Rig(BOSS_SPEC);
  const j = rig.j;
  const S = BOSS_SPEC;
  const A = mat.bossPlate || mat.blackSteel;
  const U = mat.bossUnder || mat.blackSteel;
  const G = mat.bossTrim || mat.gold;
  const E = mat.ember || mat.eye;

  // ---------------------------------------------------------------- waist + hips
  j.hips.add(shell([[0.25, 0.12], [0.27, 0.07], [0.27, -0.01], [0.25, -0.05]], A, { sx: 1.15, sz: 0.82 }));
  const belt = shell([[0.272, 0.08], [0.285, 0.05], [0.285, 0.0], [0.272, -0.02]], G, { sx: 1.15, sz: 0.82, segs: 10 });
  j.hips.add(belt);
  const buckle = plate([[-0.07, 0.06], [0.07, 0.06], [0.05, -0.05], [0, -0.09], [-0.05, -0.05]], G, { R: 0.3, thick: 0.02 });
  buckle.position.set(0, 0.03, 0.24);
  j.hips.add(buckle);
  // Two short lames under the belt; the long front piece is cloth (no leg clipping).
  for (let k = 0; k < 2; k++) {
    const y = -0.04 - k * 0.09;
    j.hips.add(shell([[0.27 + k * 0.02, y], [0.3 + k * 0.025, y - 0.1]], A, { sx: 1.15, sz: 0.84 }));
  }
  j.hips.add(shell([[0.22, 0.1], [0.24, -0.2]], U, { sx: 1.1, sz: 0.8, segs: 12 }));

  // Abdomen: three narrow lames with the ember core glowing through the gaps.
  j.spine.add(shell([[0.2, -0.04], [0.2, 0.32]], E, { sx: 1.12, sz: 0.8, segs: 12 }));
  for (let k = 0; k < 3; k++) {
    const y = -0.02 + k * 0.105;
    j.spine.add(shell([[0.215, y], [0.24, y + 0.05], [0.232, y + 0.085]], A, { sx: 1.14, sz: 0.8 }));
  }

  strap(j.spine, mat.bossStrap || U, 0.245, 0.16, { sx: 1.14, sz: 0.8, w: 0.045 });
  // ---------------------------------------------------------------- cuirass
  // V-shaped: narrow at the waist, very broad high chest, ridge down the front.
  // Breastplate: a prow, not a barrel. The front folds back from a centre ridge (hard
  // edge only there), the flanks stay round.
  const cuirass = shell([[0.235, -0.03], [0.27, 0.06], [0.35, 0.18], [0.42, 0.31], [0.43, 0.41], [0.36, 0.5], [0.22, 0.56]], A, { sx: 1.16, sz: 0.72, segs: 14 });
  ridge(cuirass, 0.32, 0.2);
  j.chest.add(cuirass);
  const keel = plate([[-0.025, 0.46], [0.025, 0.46], [0.02, 0.02], [0, -0.06], [-0.02, 0.02]], A, { thick: 0.04, bevel: 0.015 });
  keel.position.set(0, 0.0, 0.3);
  keel.rotation.x = -0.12;
  j.chest.add(keel);
  // Heart: a diamond of ember under the ridge, framed by a trim.
  const heartFrame = plate([[0, 0.12], [0.08, 0], [0, -0.12], [-0.08, 0]], G, { thick: 0.015 });
  heartFrame.position.set(0, 0.26, 0.285);
  heartFrame.rotation.x = -0.18;
  j.chest.add(heartFrame);
  const heart = plate([[0, 0.085], [0.055, 0], [0, -0.085], [-0.055, 0]], E, { thick: 0.012, bevel: 0.006 });
  heart.position.set(0, 0.26, 0.302);
  heart.rotation.x = -0.18;
  heart.castShadow = false;
  j.chest.add(heart);
  // Pectoral plates sweeping up to the shoulders.
  for (const sx of [-1, 1]) {
    const pec = plate([[0, 0.12], [0.3, 0.2], [0.34, 0.05], [0.18, -0.12], [0.02, -0.08]].map(([x, y]) => [x * sx, y]), A, { R: 0.42, thick: 0.02 });
    pec.position.set(sx * 0.03, 0.34, 0.24);
    pec.rotation.x = -0.25;
    j.chest.add(pec);
  }
  // Trim along the lower edge, with a row of rivets above it.
  j.chest.add(shell([[0.24, -0.035], [0.25, -0.005]], G, { sx: 1.16, sz: 0.74, segs: 10 }));
  studRing(j.chest, G, { r: 0.262, y: 0.03, from: -1.7, to: 1.7, n: 15, sx: 1.16, sz: 0.74 });
  // Gorget: three lames fanned over the base of the neck, tying collar, chest and mantle together.
  for (let k = 0; k < 3; k++) {
    const y = 0.5 + k * 0.045;
    j.chest.add(shell([[0.3 - k * 0.03, y - 0.05], [0.3 - k * 0.03, y], [0.26 - k * 0.03, y + 0.03]], A, { sx: 1.1, sz: 0.85, segs: 9 }));
  }
  studRing(j.chest, G, { r: 0.3, y: 0.47, from: -1.4, to: 1.4, n: 9, sx: 1.1, sz: 0.85, size: 0.012 });

  // Standing collar: jagged plates rising behind the head, tallest at the back.
  const collar = [-1.15, -0.7, -0.25, 0.25, 0.7, 1.15];
  collar.forEach((a, k) => {
    const back = 1 - Math.abs(a) / 1.3;
    const h = 0.26 + back * 0.3 + (k % 2) * 0.04;
    const pl = plate([[-0.085, 0], [0.085, 0], [0.06, h * 0.55], [0.01, h], [-0.05, h * 0.6]], A, { R: 0.3, thick: 0.02 });
    const ang = Math.PI + a;
    pl.position.set(Math.sin(ang) * 0.2, 0.47, Math.cos(ang) * 0.17 - 0.02);
    pl.rotation.set(0.32, ang, 0, 'YXZ');
    j.chest.add(pl);
  });
  j.chest.add(shell([[0.2, 0.5], [0.18, 0.6], [0.15, 0.68]], U, { sx: 1.05, sz: 0.95, segs: 10 }));
  j.neck.add(limb(0.16, 0.11, 0.11, U, { y0: -0.16 }));

  // ---------------------------------------------------------------- helm + crown
  const helm = shell([[0.12, -0.08], [0.165, 0.0], [0.19, 0.12], [0.188, 0.24], [0.16, 0.33], [0.09, 0.385], [0, 0.4]], A, { segs: 12, sx: 0.95, sz: 1.16 });
  ridge(helm, 0.25, 0.12);
  j.head.add(helm);
  // Bevor: the jaw guard closes to a point under the chin.
  const bevor = plate([[-0.17, 0.02], [0.17, 0.02], [0.15, -0.09], [0, -0.21], [-0.15, -0.09]], A, { R: 0.19, thick: 0.02 });
  bevor.position.set(0, 0.12, 0.17);
  bevor.rotation.x = 0.12;
  j.head.add(bevor);
  // Visor: an angry V cut under the brow. Dark inside, the eyes burn in it.
  for (const sx of [-1, 1]) {
    const vs = new THREE.Shape();
    vs.moveTo(0, -0.012);
    vs.lineTo(sx * 0.17, 0.03);
    vs.lineTo(sx * 0.17, 0.062);
    vs.lineTo(sx * 0.05, 0.018);
    vs.lineTo(0, 0.012);
    vs.closePath();
    const v = new THREE.Mesh(new THREE.ShapeGeometry(vs), mat.voidFace);
    v.position.set(0, 0.165, 0.222);
    v.rotation.y = 0;
    v.castShadow = false;
    // Wrap onto the helm: bend each vertex back along the cylinder it sits on.
    const pv = v.geometry.attributes.position;
    for (let i = 0; i < pv.count; i++) pv.setZ(i, -Math.pow(pv.getX(i) / 0.17, 2) * 0.09);
    j.head.add(v);
  }
  const brow = plate([[-0.2, 0.05], [0, 0.0], [0.2, 0.05], [0.19, 0.0], [0, -0.06], [-0.19, 0.0]], A, { R: 0.2, thick: 0.03 });
  brow.position.set(0, 0.235, 0.205);
  brow.rotation.x = 0.1;
  j.head.add(brow);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = eyeBlade(mat.eye, sx);
    e.position.set(sx * 0.03, 0.171, 0.2235);
    e.rotation.x = 0;
    // Same wrap as the visor so it sits on the surface.
    const pe = e.geometry.attributes.position;
    for (let i = 0; i < pe.count; i++) pe.setZ(i, -Math.pow((pe.getX(i) + sx * 0.03) / 0.17, 2) * 0.09 + 0.002);
    j.head.add(e);
    eyes.push(e);
  }
  // Crown: a thin trim band and jagged iron points, tallest over the brow.
  j.head.add(shell([[0.19, 0.27], [0.2, 0.31]], G, { segs: 8, sx: 0.96, sz: 1.17 }));
  const crownN = 9;
  for (let k = 0; k < crownN; k++) {
    const a = -1.95 + (k / (crownN - 1)) * 3.9;
    const front = Math.cos(a);
    const h = 0.12 + Math.max(0, front) * 0.3 + (k % 2 === 0 ? 0.05 : -0.03);
    const sp = spike(0.032, h, A);
    sp.position.set(Math.sin(a) * 0.185, 0.29, Math.cos(a) * 0.215);
    sp.rotation.set(Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.32);
    j.head.add(sp);
  }
  // Horns: thick at the temple, sweeping out, back and up.
  for (const sx of [-1, 1]) {
    const pts = [
      new THREE.Vector3(sx * 0.15, 0.23, -0.02),
      new THREE.Vector3(sx * 0.32, 0.29, -0.08),
      new THREE.Vector3(sx * 0.47, 0.45, -0.2),
      new THREE.Vector3(sx * 0.52, 0.68, -0.34),
      new THREE.Vector3(sx * 0.46, 0.9, -0.44),
      new THREE.Vector3(sx * 0.37, 1.04, -0.48),
    ];
    j.head.add(taperedTube(pts, 0.085, 0.005, U, 28, 7));
    const ring = shell([[0.085, -0.02], [0.09, 0.02]], G, { segs: 7 });
    ring.position.copy(pts[0]).lerp(pts[1], 0.35);
    ring.rotation.z = sx * 1.25;
    j.head.add(ring);
  }

  // ---------------------------------------------------------------- arms
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? 1 : -1;
    const big = side === 'R' ? 1.14 : 0.94; // sword arm carries the heavier mantle
    const ua = j['uArm' + side];
    // Pauldron: a cap and descending lames, open on the inner side, faceted.
    const out = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const span = Math.PI * 1.35;
    const lames = side === 'R' ? 4 : 3;
    for (let k = 0; k < lames; k++) {
      const r0 = (0.16 + k * 0.035) * big;
      const r1 = (0.25 + k * 0.03) * big;
      const y = (0.16 - k * 0.095) * big;
      const lame = shell([[r0, y], [r1, y - 0.13 * big], [r1 + 0.012, y - 0.15 * big]], A, { segs: 7, phiStart: out - span / 2, phiLength: span });
      lame.position.x = sx * 0.03;
      lame.rotation.z = -sx * (0.38 + k * 0.08);
      studRing(lame, G, { r: r0 + (r1 - r0) * 0.7 + 0.006, y: y - 0.092 * big, from: out - span * 0.38, to: out + span * 0.38, n: 7, size: 0.012 });
      ua.add(lame);
    }
    const cap = shell([[0.0, 0.24 * big], [0.13 * big, 0.21 * big], [0.19 * big, 0.12 * big]], A, { segs: 7 });
    cap.position.x = sx * 0.03;
    cap.rotation.z = -sx * 0.36;
    ua.add(cap);
    const capTrim = shell([[0.25 * big, 0.04 * big], [0.262 * big, 0.015 * big]], G, { segs: 7, phiStart: out - span / 2, phiLength: span });
    capTrim.position.x = sx * 0.03;
    capTrim.rotation.z = -sx * 0.46;
    ua.add(capTrim);
    // Swept fins rising off the mantle (three on the sword side, one on the other).
    const fins = side === 'R' ? [[0.42, 0.0], [0.32, 0.13], [0.22, 0.25]] : [[0.24, 0.05]];
    fins.forEach(([h, dz]) => {
      const f = plate([[-0.07, 0], [0.07, 0], [0.03, h * 0.6], [-0.03, h], [-0.06, h * 0.45]], A, { thick: 0.02 });
      f.position.set(sx * 0.17 * big, 0.17 * big, -0.06 + dz * 0.5);
      f.rotation.set(-0.35, sx * 0.5, -sx * 0.55, 'YXZ');
      ua.add(f);
    });
    // Upper arm: slim under the mantle so the shoulder line reads.
    ua.add((limb(S.uArm, 0.11, 0.1, U, { seg: 8 })));
    strap(ua, mat.bossStrap || U, 0.112, -0.3, { w: 0.045, segs: 8 });
    const rere = shell([[0.13, -0.1], [0.135, -0.26], [0.12, -0.4]], A, { segs: 7, phiStart: out - 1.3, phiLength: 2.6 });
    ua.add(rere);

    const fa = j['fArm' + side];
    const couter = creased(mesh(new THREE.OctahedronGeometry(0.12), A));
    couter.scale.set(1, 0.85, 1.15);
    fa.add(couter);
    const elbow = spike(0.04, 0.2, A);
    elbow.rotation.x = -Math.PI / 2 - 0.25;
    elbow.position.z = -0.08;
    fa.add(elbow);
    fa.add((limb(S.fArm - 0.06, 0.1, 0.082, A, { y0: 0.06, seg: 8 })));
    fa.add(shell([[0.085, 0.07], [0.155, -0.1], [0.16, -0.12]], A, { segs: 8, y: -S.fArm + 0.08 }));
    fa.add(shell([[0.15, 0.065], [0.16, 0.045]], G, { segs: 8, y: -S.fArm - 0.06 }));
    const gaunt = creased(box(0.14, 0.18, 0.16, A));
    gaunt.position.y = -0.07;
    j['hand' + side].add(gaunt);
    const knuck = creased(box(0.12, 0.04, 0.17, G));
    knuck.position.y = -0.14;
    j['hand' + side].add(knuck);
    for (let k = -1; k <= 1; k++) {
      const c = spike(0.016, 0.07, A);
      c.position.set(-sx * 0.075, -0.13, k * 0.05);
      c.rotation.z = sx * Math.PI / 2;
      j['hand' + side].add(c);
    }

    // ---------------------------------------------------------------- legs
    const th = j['thigh' + side];
    th.add((limb(S.thigh, 0.165, 0.125, U, { sz: 1.05, seg: 8 })));
    const cuisse = plate([[-0.15, 0.0], [0.15, 0.0], [0.13, -0.42], [0, -0.52], [-0.13, -0.42]], A, { R: 0.18, thick: 0.022 });
    cuisse.position.set(0, -0.05, 0.13);
    th.add(cuisse);
    studs(th, G, [[-0.1, -0.1, 0.122], [0.1, -0.1, 0.122], [0, -0.1, 0.146], [-0.08, -0.33, 0.126], [0.08, -0.33, 0.126]]);
    strap(th, mat.bossStrap || U, 0.15, -0.62, { sz: 1.05, w: 0.05, segs: 8 });
    for (let k = 0; k < 2; k++) {
      const tas = plate([[-0.16, 0.0], [0.16, 0.0], [0.15, -0.24], [0, -0.32], [-0.15, -0.24]], A, { R: 0.24, thick: 0.02, flare: 0.25 });
      tas.position.set(sx * (0.11 + k * 0.02), 0.04 - k * 0.15, -0.01);
      tas.rotation.y = sx * Math.PI / 2;
      th.add(tas);
    }
    const sh = j['shin' + side];
    const poleyn = creased(mesh(new THREE.OctahedronGeometry(0.13), A));
    poleyn.scale.set(1, 0.95, 0.75);
    poleyn.position.z = 0.06;
    sh.add(poleyn);
    const kneeWing = plate([[-0.17, 0.04], [0.17, 0.04], [0.12, -0.06], [0, -0.02], [-0.12, -0.06]], A, { R: 0.15, thick: 0.02 });
    kneeWing.position.set(0, 0.0, 0.13);
    sh.add(kneeWing);
    const kneeSpike = spike(0.035, 0.17, A);
    kneeSpike.rotation.x = Math.PI / 2 - 0.25;
    kneeSpike.position.set(0, 0.02, 0.15);
    sh.add(kneeSpike);
    sh.add((limb(S.shin - 0.08, 0.125, 0.08, A, { y0: 0.08, seg: 8 })));
    const shinGuard = plate([[-0.08, 0.0], [0.08, 0.0], [0.06, -0.52], [0, -0.6], [-0.06, -0.52]], A, { R: 0.13, thick: 0.025 });
    shinGuard.position.set(0, -0.1, 0.1);
    shinGuard.rotation.x = 0.04;
    sh.add(shinGuard);
    studs(sh, G, [[-0.055, -0.2, 0.112], [0.055, -0.2, 0.112], [0, -0.2, 0.128], [-0.04, -0.5, 0.112], [0.04, -0.5, 0.112]]);
    strap(sh, mat.bossStrap || U, 0.105, -0.45, { w: 0.045, segs: 8 });
    sh.add(shell([[0.09, 0.02], [0.125, -0.1]], A, { segs: 8, y: -S.shin + 0.14 }));

    // Sabaton: overlapping lames running down to a long iron point.
    const ft = j['foot' + side];
    const heel = creased(box(0.16, 0.1, 0.17, A));
    heel.position.set(0, -0.05, -0.02);
    ft.add(heel);
    for (let k = 0; k < 3; k++) {
      const l = creased(box(0.155 - k * 0.012, 0.06, 0.1, A));
      l.position.set(0, -0.05 - k * 0.012, 0.08 + k * 0.075);
      l.rotation.x = 0.28;
      ft.add(l);
    }
    const toe = spike(0.07, 0.22, A);
    toe.rotation.x = Math.PI / 2;
    toe.scale.set(1, 1, 0.55);
    toe.position.set(0, -0.08, 0.28);
    ft.add(toe);
    const sole = box(0.15, 0.025, 0.42, U);
    sole.position.set(0, -0.09, 0.1);
    ft.add(sole);
    const spur = spike(0.025, 0.12, A);
    spur.rotation.x = -Math.PI / 2;
    spur.position.set(0, -0.05, -0.1);
    ft.add(spur);
  }

  // ---------------------------------------------------------------- greatsword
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
  const guard = creased(box(0.06, 0.66, 0.09, A));
  guard.position.z = 0.1;
  w.add(guard);
  for (const sy of [-1, 1]) {
    const thorn = spike(0.035, 0.24, A);
    thorn.position.set(0, sy * 0.32, 0.1);
    thorn.rotation.x = sy * (Math.PI / 2 + 0.6);
    w.add(thorn);
  }
  const gem = creased(mesh(new THREE.OctahedronGeometry(0.045), E));
  gem.position.set(0, 0, 0.1);
  gem.scale.set(1.5, 1, 1);
  w.add(gem);
  const grip = limb(0.58, 0.028, 0.028, mat.grip, { seg: 8 });
  grip.rotation.x = Math.PI / 2;
  grip.position.z = 0.06;
  w.add(grip);
  const pommel = creased(mesh(new THREE.OctahedronGeometry(0.06), A));
  pommel.scale.set(1, 1, 1.4);
  pommel.position.z = -0.54;
  w.add(pommel);
  rig.gripL.position.set(0, 0, -0.26);
  const sockets = addSockets(w, 0.2, 0.14 + L);

  // ---------------------------------------------------------------- cloth
  // Colliders follow the new body: boxes for the torso, capsules for the limbs.
  const box3 = (jt, c, h) => ({ jt, c: new THREE.Vector3(...c), h: new THREE.Vector3(...h), m: new THREE.Matrix4(), inv: new THREE.Matrix4() });
  const cap = (ja, oa, jb, ob, r) => ({ ja, oa: new THREE.Vector3(...oa), jb, ob: new THREE.Vector3(...ob), a: new THREE.Vector3(), b: new THREE.Vector3(), r });
  const boxes = [
    box3(j.chest, [0, 0.27, -0.01], [0.42, 0.3, 0.3]),
    box3(j.spine, [0, 0.15, -0.01], [0.27, 0.2, 0.22]),
    box3(j.hips, [0, -0.04, -0.01], [0.34, 0.18, 0.27]),
  ];
  const caps = [];
  for (const sd of ['L', 'R']) {
    caps.push(cap(j['thigh' + sd], [0, 0, 0], j['shin' + sd], [0, 0, 0], 0.2));
    caps.push(cap(j['shin' + sd], [0, 0, 0], j['foot' + sd], [0, 0, 0], 0.16));
    caps.push(cap(j['uArm' + sd], [0, 0.08, 0], j['fArm' + sd], [0, 0, 0], 0.22));
    // The mantle itself, so the cape drapes over it.
    const sx = sd === 'L' ? 1 : -1;
    const big = sd === 'R' ? 1.14 : 0.94;
    caps.push(cap(j['uArm' + sd], [sx * 0.08, 0.12 * big, 0], j['uArm' + sd], [sx * 0.12, -0.12 * big, 0], 0.27 * big));
  }
  const _t = new THREE.Matrix4();
  const colliders = () => {
    for (const b of boxes) {
      b.m.copy(b.jt.matrixWorld).multiply(_t.makeTranslation(b.c.x, b.c.y, b.c.z));
      b.inv.copy(b.m).invert();
    }
    for (const c of caps) {
      c.a.copy(c.oa).applyMatrix4(c.ja.matrixWorld);
      c.b.copy(c.ob).applyMatrix4(c.jb.matrixWorld);
    }
    return all;
  };
  const all = [...boxes, ...caps];

  const clips = compileClips(BOSS_CLIPS, BOSS_STANCE, BOSS_SPEC);
  const anim = new PoseAnimator(rig, clips, BOSS_GAIT);
  anim.breath = 1.4;
  anim.play('Idle', { fade: 0 });
  anim.update(0);
  rig.body.updateMatrixWorld(true);

  // Cape: pinned under the collar across the back, wider than the pins so it folds.
  // The outer pins sit on top of the shoulders so it falls over the pauldrons and the
  // back reads as one broad, heavy shape.
  const NX = 15;
  const capeAnchors = (i, o) => {
    const t = i / (NX - 1);
    const u = (t - 0.5) * 2; // -1..1
    const a = Math.abs(u);
    o.set(u * 0.62, 0.52 - a * a * 0.02, -0.32 + a * a * 0.2);
    j.chest.localToWorld(o);
  };
  const cape = new Cloth({ nx: NX, ny: 19, width: 1.9, length: 3.05, material: mat.bossCape || mat.cape, anchors: capeAnchors, colliders, drag: 0.982, wind: 1.0 });
  // Tabard: a crimson strip hanging from the belt in front.
  const TX = 5;
  const tabAnchors = (i, o) => {
    const t = i / (TX - 1);
    o.set(-0.15 + t * 0.3, -0.02, 0.27 - Math.abs(t - 0.5) * 0.06);
    j.hips.localToWorld(o);
  };
  const tabard = new Cloth({ nx: TX, ny: 10, width: 0.36, length: 1.12, material: mat.tabard || mat.cape, anchors: tabAnchors, colliders, drag: 0.975, wind: 0.5 });
  const cloth = new ClothSet([cape, tabard]);

  return { rig, anim, cloth, sockets, eyes, height: 3.4, radius: 0.85 };
}
