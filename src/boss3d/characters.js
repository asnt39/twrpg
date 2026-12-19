// Code-built fallback models: a jointed dark-fantasy knight for the hero and an armored,
// crowned, horned demon king with a tattered cloth cape. Used whenever
// assets/models/hero.glb / demonlord.glb are missing.

import * as THREE from 'three';
import { Rig } from './rig.js';
import { PoseAnimator, compileClips } from './anim.js';
import { Cloth, ClothSet } from './cloth.js';
import { LAB, labCfg } from './lab.js';
import { buildHeroBody } from './heroMesh.js';
import { buildHeroArmor } from './heroArmor.js';
import { toCreasedNormals, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import {
  HERO_SPEC, HERO_CLIPS, HERO_GAIT, HERO_STANCE,
  BOSS_SPEC, BOSS_CLIPS, BOSS_CLIPS_LAB, BOSS_GAIT, BOSS_STANCE,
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
  let g = new THREE.ExtrudeGeometry(shape, {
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
  // Hero outfit matched to assets/hero/twrpg_hero_eyes_fixed_160x128.png:
  // matte cotton white tee, sky-blue shorts (#81c5f0 / #5896c6 grounded for PBR), natural skin, black hair.
  const ht = tex.heroTex;
  if (ht) {
    m.tee = new THREE.MeshStandardMaterial({
      color: 0xffffff, metalness: 0, roughness: 1,
      map: ht.tee.map, normalMap: ht.tee.normalMap, normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: ht.tee.roughnessMap, side: THREE.DoubleSide,
    });
    m.teeShadow = new THREE.MeshStandardMaterial({
      color: 0xd8dad6, metalness: 0, roughness: 0.94,
      normalMap: ht.tee.normalMap, normalScale: new THREE.Vector2(0.65, 0.65),
      side: THREE.DoubleSide,
    });
    m.teeInner = new THREE.MeshStandardMaterial({
      color: 0x3b3e44, metalness: 0, roughness: 0.98, side: THREE.DoubleSide,
    });
    m.shorts = new THREE.MeshStandardMaterial({
      color: 0xffffff, metalness: 0, roughness: 1,
      map: ht.shorts.map, normalMap: ht.shorts.normalMap, normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: ht.shorts.roughnessMap, side: THREE.DoubleSide,
    });
    m.shortsDark = new THREE.MeshStandardMaterial({
      color: 0xc2d4e2, metalness: 0, roughness: 1,
      map: ht.shorts.map, normalMap: ht.shorts.normalMap, normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: ht.shorts.roughnessMap, side: THREE.DoubleSide,
    });
    m.shortsInner = new THREE.MeshStandardMaterial({
      color: 0x1c3144, metalness: 0, roughness: 0.98, side: THREE.DoubleSide,
    });
    m.drawstring = new THREE.MeshStandardMaterial({
      color: 0xd8d5cb, metalness: 0, roughness: 0.95,
    });
    m.skin = new THREE.MeshStandardMaterial({
      color: 0xffffff, metalness: 0, roughness: 1,
      map: ht.skin.map, normalMap: ht.skin.normalMap, normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: ht.skin.roughnessMap,
    });
    m.skinShadow = new THREE.MeshStandardMaterial({
      color: 0xb68162, metalness: 0, roughness: 0.72,
    });
    m.lip = new THREE.MeshStandardMaterial({
      color: 0x9e6352, metalness: 0, roughness: 0.62,
    });
    m.hair = new THREE.MeshStandardMaterial({
      color: 0xffffff, metalness: 0.04, roughness: 1,
      map: ht.hair.map, normalMap: ht.hair.normalMap, normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: ht.hair.roughnessMap,
    });
    m.sclera = new THREE.MeshStandardMaterial({ color: 0xe6e4de, metalness: 0, roughness: 0.22 });
    m.iris = new THREE.MeshStandardMaterial({ color: 0x202638, metalness: 0.05, roughness: 0.14 });
    m.eyeGlint = new THREE.MeshBasicMaterial({ color: 0xf6f8fc });
  } else {
    m.tee = new THREE.MeshStandardMaterial({ color: 0xdcdcd6, metalness: 0, roughness: 0.92, normalMap: tex.clothHero.normalMap, normalScale: new THREE.Vector2(0.35, 0.35), side: THREE.DoubleSide });
    m.teeShadow = new THREE.MeshStandardMaterial({ color: 0xc2c4c0, metalness: 0, roughness: 0.94, side: THREE.DoubleSide });
    m.teeInner = new THREE.MeshStandardMaterial({ color: 0x3b3e44, metalness: 0, roughness: 0.98, side: THREE.DoubleSide });
    m.shorts = new THREE.MeshStandardMaterial({ color: 0x72b5e2, metalness: 0, roughness: 0.88, normalMap: tex.clothHero.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), side: THREE.DoubleSide });
    m.shortsDark = new THREE.MeshStandardMaterial({ color: 0x4b82b0, metalness: 0, roughness: 0.9, side: THREE.DoubleSide });
    m.shortsInner = new THREE.MeshStandardMaterial({ color: 0x1c3144, metalness: 0, roughness: 0.98, side: THREE.DoubleSide });
    m.drawstring = new THREE.MeshStandardMaterial({ color: 0xd8d5cb, metalness: 0, roughness: 0.95 });
    m.skin = new THREE.MeshStandardMaterial({ color: 0xdba582, metalness: 0, roughness: 0.64 });
    m.skinShadow = new THREE.MeshStandardMaterial({ color: 0xb68162, metalness: 0, roughness: 0.72 });
    m.lip = new THREE.MeshStandardMaterial({ color: 0x9e6352, metalness: 0, roughness: 0.62 });
    m.hair = new THREE.MeshStandardMaterial({ color: 0x1e1c28, metalness: 0, roughness: 0.56 });
    m.sclera = new THREE.MeshStandardMaterial({ color: 0xe6e4de, metalness: 0, roughness: 0.22 });
    m.iris = new THREE.MeshStandardMaterial({ color: 0x202638, metalness: 0.05, roughness: 0.14 });
    m.eyeGlint = new THREE.MeshBasicMaterial({ color: 0xf6f8fc });
  }
  m.heroEye = new THREE.MeshBasicMaterial({ color: 0x0f0e14 });
  // Hero knight armor materials: brushed bright silver-steel (contrasts cleanly against dark Demon Lord),
  // warm antique bronze trim, and rich saddle leather.
  m.heroPlate = new THREE.MeshStandardMaterial({
    color: 0xdce4ee, metalness: 0.72, roughness: 0.52,
    emissive: 0x121822,
    map: tex.metal.map, roughnessMap: tex.metal.roughnessMap,
    normalMap: tex.metal.normalMap, normalScale: new THREE.Vector2(0.36, 0.36),
    side: THREE.DoubleSide,
  });
  m.heroTrim = new THREE.MeshStandardMaterial({
    color: 0xd4ad62, metalness: 0.88, roughness: 0.44,
    emissive: 0x161006,
    roughnessMap: tex.metal.roughnessMap, normalMap: tex.metal.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28), side: THREE.DoubleSide,
  });
  m.heroLeather = new THREE.MeshStandardMaterial({
    color: 0x4b3122, metalness: 0.04, roughness: 0.78,
    normalMap: tex.metal.normalMap, normalScale: new THREE.Vector2(0.32, 0.32),
    side: THREE.DoubleSide,
  });
  m.heroSole = new THREE.MeshStandardMaterial({
    color: 0x1a1310, metalness: 0, roughness: 0.92,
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

  // Anatomical human base (white tee + 2D sky-blue shorts) with partial knight armor & open-face helm.
  // All rig joints, sword, and sockets stay unchanged for full combat compatibility.
  buildHeroBody(rig, mat, S, { armored: true });
  buildHeroArmor(rig, mat, S);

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

  const clips = compileClips(HERO_CLIPS, HERO_STANCE, HERO_SPEC);
  const anim = new PoseAnimator(rig, clips, HERO_GAIT);
  anim.play('Idle', { fade: 0 });
  anim.update(0);
  // No mantle: a tee and shorts have nothing to flap.
  return { rig, anim, cloth: null, sockets, height: 1.8, radius: 0.38 };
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
function plate(outline, mat, { R = 0, thick = 0.022, bevel = 0.012, flare = 0, vee = 0 } = {}) {
  const pts = densify(outline);
  const vx = Math.max(...outline.map(([x]) => Math.abs(x)));
  const shape = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  let g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1, curveSegments: 1,
  });
  g.translate(0, 0, -thick);
  // The extrusion only has vertices on the outline, so its faces are flat chords: split
  // them first or the wrap and the V ridge never reach the middle of the plate.
  if (R > 0 || vee > 0 || flare !== 0) g = new TessellateModifier(0.05, 6).modify(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i) - Math.min(0, y) * flare + (vx - Math.abs(x)) * vee;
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

// Dark violet aura on the demon king: an emissive rim at grazing angles only, so it outlines
// the silhouette (and feeds the bloom) without washing over the armour you need to read.
// Driven from index.js (fades out when he dies, swells in phase 2).
export const BOSS_AURA = {
  uAuraColor: { value: new THREE.Color(0.2, 0.03, 0.46) },
  uAuraStrength: { value: 1 },
};

function withAura(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAuraColor = BOSS_AURA.uAuraColor;
    sh.uniforms.uAuraStrength = BOSS_AURA.uAuraStrength;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uAuraColor;\nuniform float uAuraStrength;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        // Geometry normal, not the normal-mapped one: the hammered dents would otherwise
        // light up all over the plate instead of only along the silhouette.
        float auraF = 1.0 - clamp(abs(dot(nonPerturbedNormal, normalize(vViewPosition))), 0.0, 1.0);
        auraF *= auraF;
        // ^6: only the last sliver before the silhouette edge lights up.
        totalEmissiveRadiance += uAuraColor * (auraF * auraF * auraF * uAuraStrength);
      }`);
  };
  m.customProgramCacheKey = () => 'bossAura';
  return m;
}

export function bossMaterials(mat, tex) {
  if (mat.bossPlate) return mat;
  const t = tex.forged || tex.metal;
  // Forged gunmetal: the same hammered steel as the rest of the arena, a little blacker.
  mat.bossPlate = new THREE.MeshStandardMaterial({
    color: 0x6e6f78, metalness: 0.92, roughness: 1, map: t.map, roughnessMap: t.roughnessMap,
    normalMap: t.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), side: THREE.DoubleSide,
  });
  // Ring mail under the plates: darker, rougher, fine pattern.
  const m = tex.mail || t;
  mat.bossUnder = new THREE.MeshStandardMaterial({
    color: 0xb4b4bc, metalness: 0.85, roughness: 1, map: m.map, roughnessMap: m.roughnessMap,
    normalMap: m.normalMap, normalScale: new THREE.Vector2(1.0, 1.0), side: THREE.DoubleSide,
  });
  mat.bossTrim = new THREE.MeshStandardMaterial({
    color: 0x5e4528, metalness: 1, roughness: 1, roughnessMap: t.roughnessMap, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), side: THREE.DoubleSide,
  });
  mat.bossStrap = new THREE.MeshStandardMaterial({ color: 0x2a1d17, metalness: 0, roughness: 0.8, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.5, 0.5) });
  mat.ember = new THREE.MeshStandardMaterial({ color: 0x120202, emissive: new THREE.Color(1, 0.28, 0.07), emissiveIntensity: 1.1, roughness: 1, metalness: 0 });
  // The core behind the waist lames and the heart: a smoulder, not a light strip.
  mat.emberCore = new THREE.MeshStandardMaterial({ color: 0x0c0202, emissive: new THREE.Color(1, 0.24, 0.06), emissiveIntensity: 0.45, roughness: 1, metalness: 0 });
  // Joint seams: brighter than the core, flickered from the loop (see index.js).
  mat.emberSeam = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.62, 0.16) });
  mat.bossFur = new THREE.MeshStandardMaterial({
    color: 0x2a201c, metalness: 0, roughness: 1, map: tex.clothBoss.map, normalMap: tex.clothBoss.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4), roughnessMap: tex.clothBoss.roughnessMap,
  });
  mat.bossHorn = new THREE.MeshStandardMaterial({ color: 0x1b1714, metalness: 0.1, roughness: 0.5, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) });
  mat.tabard = new THREE.MeshStandardMaterial({
    color: 0x8a2a24, metalness: 0, roughness: 1, map: tex.clothBoss.map, normalMap: tex.clothBoss.normalMap,
    roughnessMap: tex.clothBoss.roughnessMap, side: THREE.DoubleSide, alphaTest: 0.5,
  });
  mat.bossCape = new THREE.MeshStandardMaterial({
    color: 0x8a2622, metalness: 0, roughness: 1, map: tex.clothBoss.map, normalMap: tex.clothBoss.normalMap,
    roughnessMap: tex.clothBoss.roughnessMap, side: THREE.DoubleSide, alphaTest: 0.5,
  });
  for (const k of ['bossPlate', 'bossUnder', 'bossTrim', 'bossStrap', 'bossFur', 'bossHorn']) withAura(mat[k]);
  if (LAB) labMaterials(mat, tex);
  return mat;
}

// Viewer-only look (see lab.js). Plate: a touch less mirror-like and a little lighter so the
// hammered relief and the edges read as worked steel instead of a dark blob; brighter, tighter
// bronze trim for contrast. Cape: less torn cloth (heavier wool) and a dark wine lining.
function labMaterials(mat, tex) {
  const P = mat.bossPlate;
  P.color.set(0x7a7b84);
  P.metalness = 0.84;
  P.roughness = 0.82;
  P.normalScale.set(0.85, 0.85);
  P.envMapIntensity = 1.2;
  const T = mat.bossTrim;
  T.color.set(0x7c5b33);
  T.roughness = 0.62;
  T.envMapIntensity = 1.3;
  mat.bossUnder.color.set(0xa4a4ac);
  const cb = tex.clothBossLab || tex.clothBoss;
  mat.bossCape.map = cb.map;
  mat.bossCape.normalMap = cb.normalMap;
  mat.bossCape.roughnessMap = cb.roughnessMap;
  mat.bossCape.normalScale = new THREE.Vector2(1.5, 1.5);
  mat.bossCape.color.set(0xb5342d);
  mat.bossCape.needsUpdate = true;
  if (mat.tabard) {
    mat.tabard.color.set(0xb03028);
    mat.tabard.needsUpdate = true;
  }
  if (mat.bossBlade) {
    mat.bossBlade.color.set(0x3b3e48);
    mat.bossBlade.metalness = 0.94;
    mat.bossBlade.roughness = 0.54;
    mat.bossBlade.envMapIntensity = 1.55;
    mat.bossBlade.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float edgeRim = pow(1.0 - clamp(abs(dot(nonPerturbedNormal, normalize(vViewPosition))), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += vec3(0.28, 0.31, 0.38) * edgeRim + vec3(0.22, 0.04, 0.03) * edgeRim * edgeRim;
        }`,
      );
    };
    mat.bossBlade.customProgramCacheKey = () => 'bossBladeLab';
    mat.bossBlade.needsUpdate = true;
  }
  // Inner layer: drawn from the same simulated sheet, pushed a few cm toward the body in the
  // vertex shader, so the cape has a visible thickness at its edges and a dark inside.
  const lin = new THREE.MeshStandardMaterial({
    color: 0x2a0d10, metalness: 0, roughness: 1, map: cb.map, normalMap: cb.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.DoubleSide, alphaTest: 0.5,
  });
  lin.userData.off = { value: 0.024 };
  lin.onBeforeCompile = (sh) => {
    sh.uniforms.uLineOff = lin.userData.off;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uLineOff;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(objectNormal) * uLineOff;');
  };
  lin.customProgramCacheKey = () => 'capeLining';
  mat.bossCapeLining = lin;
  // Thin burning veins along the horns (fed from the loop, dimmer than the eyes).
  mat.hornVein = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.24, 0.07) });
}

// Fold a lathe's front back from x = 0 so it carries a centre ridge, then crease only that
// ridge (the rest of the shell stays smooth). k: how far back per metre of |x|.
function ridge(m, k, maxX = 0.2, yFade = Infinity, crease = 14) {
  const p = m.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    if (z <= 0) continue;
    const x = Math.abs(p.getX(i));
    const f = Math.max(0, Math.min(1, (yFade - p.getY(i)) / 0.1));
    p.setZ(i, z - k * f * Math.min(x, maxX) * Math.min(1, z / 0.1));
  }
  m.geometry.computeVertexNormals();
  return creased(m, (crease * Math.PI) / 180);
}

// A gauntleted fist closed round a grip that runs along local Z at y = -hand/2.
// back: which local X side the back of the hand is on (+1 / -1).
function fist(A, G, U, back, hand) {
  const g = new THREE.Group();
  const gy = -hand * 0.5;
  // Hand body between the wrist and the grip.
  const palm = box(0.1, 0.07, 0.13, U);
  palm.position.set(0, gy + 0.06, 0);
  g.add(palm);
  // Back-of-hand plate running from the cuff down over the knuckles.
  const bp = creased(box(0.028, 0.11, 0.15, A));
  bp.position.set(back * 0.058, gy + 0.035, 0);
  bp.rotation.z = -back * 0.12;
  g.add(bp);
  // Fingers: four lames curled round the grip; the ring's gap faces the wrist.
  for (let k = 0; k < 4; k++) {
    const r = 0.046 - Math.abs(k - 1.5) * 0.003;
    const f = new THREE.Mesh(new THREE.TorusGeometry(r, 0.019, 6, 12, Math.PI * 1.55), A);
    f.castShadow = true;
    f.receiveShadow = true;
    // Mirror the finger ring gap for the left fist in LAB so both hands curl inward toward the palm.
    f.rotation.z = LAB && back > 0 ? -Math.PI * 0.275 : Math.PI * 0.725;
    f.position.set(0, gy, -0.057 + k * 0.038);
    g.add(f);
  }
  // Knuckle guard over the first finger joints.
  const kn = creased(box(0.03, 0.045, 0.155, G));
  kn.position.set(back * 0.062, gy - 0.012, 0);
  g.add(kn);
  // Thumb pressed over the index finger on the palm side.
  const th = limb(0.075, 0.02, 0.016, A, { seg: 6 });
  th.rotation.set(-Math.PI / 2 + 0.5, 0, 0);
  th.position.set(-back * 0.04, gy + 0.045, 0.04);
  g.add(th);
  return g;
}

// A hot seam where two pieces of armour meet: a thin band of the ember core, sunk into
// the gap so only the line between the plates glows. Also records where the joint
// smoulders (embers and smoke are emitted from these points, see fx.smoulder).
function seam(list, parent, mat, r, y, { sx = 1, sz = 1, w = 0.03, heat = 1 } = {}) {
  const band = lathe([[r, y + w / 2], [r, y - w / 2]], mat, { segs: 14, sx, sz });
  band.castShadow = false;
  parent.add(band);
  list.push({ jt: parent, off: new THREE.Vector3(0, y, 0), r: r * Math.max(sx, sz), heat });
  return band;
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
  sh.lineTo(sx * 0.03, 0.009);
  sh.lineTo(sx * 0.092, 0.02);
  sh.lineTo(sx * 0.04, -0.002);
  sh.lineTo(0, -0.007);
  sh.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat);
  m.castShadow = false;
  return m;
}

// A glowing vein half-sunk along the outer top of a horn (same curve and taper as taperedTube),
// running from the temple most of the way to the tip.
function hornVein(pts, r0, r1, sx, mat) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const W = new THREE.Vector3(sx * 0.25, 1, 0.3).normalize();
  const T = new THREE.Vector3();
  const D = new THREE.Vector3();
  const out = [];
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const t = 0.05 + (i / n) * 0.55;
    const p = curve.getPointAt(t);
    curve.getTangentAt(t, T);
    D.copy(W).addScaledVector(T, -W.dot(T)).normalize();
    const r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    out.push(p.addScaledVector(D, r * 0.93));
  }
  const m = taperedTube(out, 0.0045, 0.0008, mat, 32, 5);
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
  const SEAM = mat.emberSeam || E;
  const seams = [];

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
  j.spine.add(shell([[0.2, -0.04], [0.2, 0.32]], mat.emberCore || E, { sx: 1.12, sz: 0.8, segs: 12 }));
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
  const heart = plate([[0, 0.085], [0.055, 0], [0, -0.085], [-0.055, 0]], mat.emberCore || E, { thick: 0.012, bevel: 0.006 });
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
  seam(seams, j.neck, SEAM, 0.118, 0.02, { w: 0.04, heat: 0.8 });

  // ---------------------------------------------------------------- helm + crown
  // A knight's close helm: narrow and long, a ridge down the face, a low V visor and
  // breaths pierced on the right cheek. Horns sweep back off the temples, not up.
  const HX = 0.82;
  const helm = shell([[0.12, -0.1], [0.165, -0.01], [0.19, 0.12], [0.19, 0.25], [0.165, 0.35], [0.1, 0.405], [0, 0.42]], A, { segs: 12, sx: HX, sz: 1.2 });
  ridge(helm, 0.3, 0.11, 0.33);
  j.head.add(helm);
  // Front of the helm at height y, |x| from the centre (matches ridge + ellipse above).
  const faceZ = (x, y = 0.17) => {
    const r = y < 0.12 ? 0.165 + ((0.19 - 0.165) * (y + 0.01)) / 0.13 : 0.19;
    const e = Math.max(0, 1 - Math.pow(x / (r * HX), 2));
    return r * 1.2 * Math.sqrt(e) - 0.3 * Math.min(Math.abs(x), 0.11);
  };
  // Bevor: the jaw guard closes to a point under the chin.
  const bevor = plate([[-0.14, 0.02], [0.14, 0.02], [0.12, -0.1], [0, -0.23], [-0.12, -0.1]], A, { R: 0.16, thick: 0.02 });
  bevor.position.set(0, 0.12, 0.18);
  bevor.rotation.x = 0.1;
  j.head.add(bevor);
  // Breaths: a column of small slots on the right cheek.
  {
    const geos = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 2; c++) {
        const x = -(0.055 + c * 0.028);
        const y = 0.1 - r * 0.028;
        const g = new THREE.CircleGeometry(0.0075, 6);
        g.scale(1, 1.6, 1);
        g.rotateY(x / 0.16);
        g.translate(x, y, faceZ(Math.abs(x), y) + 0.004);
        geos.push(g);
      }
    }
    const holes = mesh(mergeGeometries(geos), mat.voidFace);
    holes.castShadow = false;
    j.head.add(holes);
  }
  // Visor: a low V slit under the brow. Dark inside, the eyes burn in it.
  const VW = 0.115;
  for (const sx of [-1, 1]) {
    const vs = new THREE.Shape();
    vs.moveTo(0, -0.01);
    vs.lineTo(sx * VW, 0.002);
    vs.lineTo(sx * VW, 0.02);
    vs.lineTo(sx * 0.04, 0.013);
    vs.lineTo(0, 0.01);
    vs.closePath();
    const v = new THREE.Mesh(new THREE.ShapeGeometry(vs), mat.voidFace);
    v.castShadow = false;
    const pv = v.geometry.attributes.position;
    for (let i = 0; i < pv.count; i++) pv.setZ(i, faceZ(Math.abs(pv.getX(i))) + 0.004);
    v.position.y = 0.17;
    j.head.add(v);
  }
  const brow = plate([[-0.16, 0.045], [0, 0.005], [0.16, 0.045], [0.15, 0.0], [0, -0.05], [-0.15, 0.0]], A, { R: 0.17, thick: 0.028 });
  brow.position.set(0, 0.235, faceZ(0, 0.23) - 0.012);
  brow.rotation.x = 0.1;
  j.head.add(brow);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = eyeBlade(mat.eye, sx);
    const pe = e.geometry.attributes.position;
    for (let i = 0; i < pe.count; i++) pe.setX(i, pe.getX(i) * 0.85 + sx * 0.022);
    for (let i = 0; i < pe.count; i++) pe.setZ(i, faceZ(Math.abs(pe.getX(i))) + 0.006);
    e.position.y = 0.17;
    j.head.add(e);
    eyes.push(e);
  }
  // Crown: a thin dark-bronze circlet and a few iron points, tallest over the brow.
  j.head.add(shell([[0.19, 0.28], [0.198, 0.315]], G, { segs: 8, sx: HX + 0.01, sz: 1.21 }));
  const crownN = 7;
  for (let k = 0; k < crownN; k++) {
    const a = -1.7 + (k / (crownN - 1)) * 3.4;
    const front = Math.cos(a);
    const h = 0.08 + Math.max(0, front) * 0.17 + (k % 2 === 0 ? 0.03 : -0.02);
    const sp = spike(0.02, h, A);
    sp.position.set(Math.sin(a) * 0.19 * HX, 0.3, Math.cos(a) * 0.225);
    sp.rotation.set(Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.28);
    j.head.add(sp);
  }
  // Horns: out from the temples, then back and up behind the head.
  for (const sx of [-1, 1]) {
    const pts = [
      new THREE.Vector3(sx * 0.13, 0.24, -0.04),
      new THREE.Vector3(sx * 0.27, 0.3, -0.1),
      new THREE.Vector3(sx * 0.38, 0.42, -0.24),
      new THREE.Vector3(sx * 0.41, 0.6, -0.43),
      new THREE.Vector3(sx * 0.36, 0.76, -0.62),
      new THREE.Vector3(sx * 0.27, 0.84, -0.8),
    ];
    j.head.add(taperedTube(pts, 0.075, 0.004, mat.bossHorn || U, 28, 8));
    if (LAB && mat.hornVein) j.head.add(hornVein(pts, 0.075, 0.004, sx, mat.hornVein));
  }

  // ---------------------------------------------------------------- arms
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? 1 : -1;
    const big = side === 'R' ? (LAB ? 1.04 : 1.14) : 0.94; // sword arm carries the heavier mantle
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
    const fins = side === 'R' ? [[0.34, 0.0], [0.26, 0.13], [0.18, 0.25]] : [[0.2, 0.05]];
    fins.forEach(([h, dz]) => {
      const f = plate([[-0.07, 0], [0.07, 0], [0.03, h * 0.6], [-0.03, h], [-0.06, h * 0.45]], A, { thick: 0.02 });
      if (LAB) {
        f.position.set(sx * 0.155 * big, 0.16 * big, -0.06 + dz * 0.45);
        f.rotation.set(-0.28, sx * 0.45, -sx * 0.44, 'YXZ');
      } else {
        f.position.set(sx * 0.17 * big, 0.17 * big, -0.06 + dz * 0.5);
        f.rotation.set(-0.35, sx * 0.5, -sx * 0.55, 'YXZ');
      }
      ua.add(f);
    });
    // Upper arm: slim under the mantle so the shoulder line reads.
    ua.add((limb(S.uArm, 0.11, 0.1, U, { seg: 8 })));
    ua.add(sphere(0.122, U, { seg: 14 }));
    seam(seams, ua, SEAM, 0.116, -0.08, { w: 0.05, heat: 1 });
    strap(ua, mat.bossStrap || U, 0.112, -0.3, { w: 0.045, segs: 8 });
    const rere = shell([[0.13, -0.1], [0.135, -0.26], [0.12, -0.4]], A, { segs: 7, phiStart: out - 1.3, phiLength: 2.6 });
    ua.add(rere);
    // V-ridged plate down the front of the upper arm, stopping short of the elbow fold.
    const brace = plate([[-0.085, 0.0], [0.085, 0.0], [0.075, -0.28], [0, -0.36], [-0.075, -0.28]], A, { R: 0.118, thick: 0.018, vee: 0.3, flare: -0.04 });
    brace.position.set(0, -0.1, 0.118);
    ua.add(brace);

    const fa = j['fArm' + side];
    const couter = creased(mesh(new THREE.OctahedronGeometry(0.12), A));
    couter.scale.set(1, 0.85, 1.15);
    fa.add(couter);
    const elbow = spike(0.035, 0.12, A);
    elbow.rotation.x = -Math.PI / 2 - 0.25;
    elbow.position.z = -0.08;
    fa.add(elbow);
    // Vambrace: a V-ridged plate down the front of the forearm, a ball at the elbow so
    // the bend never shows a cut cylinder end.
    fa.add(ridge(limb(S.fArm - 0.02, 0.104, 0.084, A, { y0: 0.02, seg: 18 }), 0.55, 0.08, Infinity, 32));
    fa.add(sphere(0.1, U, { seg: 14 }));
    seam(seams, fa, SEAM, 0.098, 0.035, { w: 0.05, heat: 0.9 });
    seam(seams, j['hand' + side], SEAM, 0.08, -0.005, { w: 0.025, heat: 0.5 });
    fa.add(shell([[0.084, 0.06], [0.112, -0.05], [0.114, -0.065]], A, { segs: 8, y: -S.fArm + 0.06 }));
    fa.add(shell([[0.108, 0.012], [0.116, -0.004]], G, { segs: 8, y: -S.fArm }));
    // Fist closed round the grip: the grip runs along the hand's Z at y = -hand/2, the
    // fingers are four ring segments curled round it, the back of the hand a plate.
    j['hand' + side].add(fist(A, G, U, sx, S.hand));
    j['hand' + side].add(sphere(0.084, U, { seg: 12 }));

    // ---------------------------------------------------------------- legs
    const th = j['thigh' + side];
    th.add((limb(S.thigh, LAB ? 0.19 : 0.165, LAB ? 0.145 : 0.125, U, { sz: LAB ? 1.08 : 1.05, seg: 8 })));
    th.add(sphere(LAB ? 0.192 : 0.168, U, { sz: LAB ? 1.08 : 1.05, seg: 14 }));
    seam(seams, th, SEAM, LAB ? 0.19 : 0.168, -0.04, { sz: LAB ? 1.08 : 1.05, w: 0.05, heat: 0.9 });
    const cw = LAB ? 0.175 : 0.15;
    const cbw = LAB ? 0.145 : 0.125;
    const cr = LAB ? 0.205 : 0.182;
    const cuisse = plate([[-cw, 0.0], [cw, 0.0], [cbw, -0.58], [0, -0.7], [-cbw, -0.58]], A, { R: cr, thick: 0.022, vee: 0.3, flare: -0.07 });
    cuisse.position.set(0, -0.05, cr);
    th.add(cuisse);
    studs(th, G, [[-0.1, -0.12, 0.165], [0.1, -0.12, 0.165], [-0.08, -0.4, 0.158], [0.08, -0.4, 0.158]]);
    strap(th, mat.bossStrap || U, LAB ? 0.17 : 0.15, -0.62, { sz: LAB ? 1.08 : 1.05, w: 0.05, segs: 8 });
    for (let k = 0; k < 2; k++) {
      const tas = plate([[-0.16, 0.0], [0.16, 0.0], [0.15, -0.24], [0, -0.32], [-0.15, -0.24]], A, { R: 0.24, thick: 0.02, flare: 0.25 });
      tas.position.set(sx * ((LAB ? 0.125 : 0.11) + k * (LAB ? 0.025 : 0.02)), 0.04 - k * 0.15, -0.01);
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
    // Greave: V-ridged down the shin, ball at the knee.
    sh.add(ridge(limb(S.shin - 0.03, LAB ? 0.146 : 0.128, LAB ? 0.098 : 0.082, A, { y0: 0.03, seg: 18 }), 0.6, 0.1, Infinity, 32));
    sh.add(sphere(LAB ? 0.142 : 0.128, U, { seg: 14 }));
    seam(seams, sh, SEAM, LAB ? 0.138 : 0.124, 0.045, { w: 0.06, heat: 1 });
    const sgw = LAB ? 0.098 : 0.08;
    const sgb = LAB ? 0.074 : 0.06;
    const sgr = LAB ? 0.152 : 0.134;
    const shinGuard = plate([[-sgw, 0.0], [sgw, 0.0], [sgb, -0.52], [0, -0.6], [-sgb, -0.52]], A, { R: sgr, thick: 0.025, vee: 0.35, flare: -0.06 });
    shinGuard.position.set(0, -0.1, sgr);
    shinGuard.rotation.x = 0.04;
    sh.add(shinGuard);
    studs(sh, G, [[-0.05, -0.2, 0.135], [0.05, -0.2, 0.135], [-0.035, -0.5, 0.14], [0.035, -0.5, 0.14]]);
    strap(sh, mat.bossStrap || U, LAB ? 0.12 : 0.105, -0.45, { w: 0.045, segs: 8 });
    sh.add(shell([[LAB ? 0.106 : 0.09, 0.02], [LAB ? 0.142 : 0.125, -0.1]], A, { segs: 8, y: -S.shin + 0.14 }));

    // Sabaton: overlapping lames running down to a long iron point.
    const fw = LAB ? 1.12 : 1;
    const ft = j['foot' + side];
    ft.add(sphere(0.09, U, { seg: 12 }));
    const heel = creased(box(0.16 * fw, 0.1, 0.17, A));
    heel.position.set(0, -0.05, -0.02);
    ft.add(heel);
    for (let k = 0; k < 3; k++) {
      const l = creased(box((0.155 - k * 0.012) * fw, 0.06, 0.1, A));
      l.position.set(0, -0.05 - k * 0.012, 0.08 + k * 0.075);
      l.rotation.x = 0.28;
      ft.add(l);
    }
    const toe = spike(0.07, 0.22, A);
    toe.rotation.x = Math.PI / 2;
    toe.scale.set(1, 1, 0.55);
    toe.position.set(0, -0.08, 0.28);
    ft.add(toe);
    const sole = box(0.15 * fw, 0.025, 0.42, U);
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
    const thorn = spike(0.03, 0.15, A);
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
  // The fist closes on the grip just under the guard, not through it.
  for (const c of w.children) if (c !== rig.gripL) c.position.z += 0.05;
  const sockets = addSockets(w, 0.25, 0.19 + L);

  // ---------------------------------------------------------------- cloth
  // Colliders follow the new body: boxes for the torso, capsules for the limbs.
  const box3 = (jt, c, h) => ({ jt, c: new THREE.Vector3(...c), h: new THREE.Vector3(...h), m: new THREE.Matrix4(), inv: new THREE.Matrix4() });
  const cap = (ja, oa, jb, ob, r) => ({ ja, oa: new THREE.Vector3(...oa), jb, ob: new THREE.Vector3(...ob), a: new THREE.Vector3(), b: new THREE.Vector3(), r });
  const backPlane = (jt, zMax, yMin, yMax, xSpan = 0) => ({ plane: true, jt, zMax, yMin, yMax, xSpan, m: new THREE.Matrix4(), inv: new THREE.Matrix4() });
  const boxes = [
    box3(j.chest, [0, 0.27, -0.01], [0.42, 0.3, 0.3]),
    box3(j.spine, [0, 0.15, -0.01], [0.27, 0.2, 0.22]),
    box3(j.hips, [0, -0.08, 0.0], [0.36, 0.24, 0.31]),
  ];
  // Half-spaces keeping the cape strictly behind the demon king's torso & legs.
  const zBack = LAB ? -0.22 : -0.16;
  const planes = [
    backPlane(j.chest, zBack, -0.8, 0.75),
    backPlane(j.spine, zBack, -1.0, 0.55),
    backPlane(j.hips, zBack, -2.2, 0.45),
  ];
  const caps = [];
  for (const sd of ['L', 'R']) {
    caps.push(cap(j['thigh' + sd], [0, 0.05, 0], j['shin' + sd], [0, 0, 0], 0.25));
    caps.push(cap(j['shin' + sd], [0, 0, 0], j['foot' + sd], [0, 0, 0], 0.16));
    caps.push(cap(j['uArm' + sd], [0, 0.08, 0], j['fArm' + sd], [0, 0, 0], 0.22));
    // The mantle itself, so the cape drapes over it.
    const sx = sd === 'L' ? 1 : -1;
    const big = sd === 'R' ? (LAB ? 1.04 : 1.14) : 0.94;
    caps.push(cap(j['uArm' + sd], [sx * 0.08, 0.12 * big, 0], j['uArm' + sd], [sx * 0.12, -0.12 * big, 0], (LAB ? 0.31 : 0.27) * big));
  }
  const _t = new THREE.Matrix4();
  const updateBodyColliders = () => {
    for (const b of boxes) {
      b.m.copy(b.jt.matrixWorld).multiply(_t.makeTranslation(b.c.x, b.c.y, b.c.z));
      b.inv.copy(b.m).invert();
    }
    for (const c of caps) {
      c.a.copy(c.oa).applyMatrix4(c.ja.matrixWorld);
      c.b.copy(c.ob).applyMatrix4(c.jb.matrixWorld);
    }
  };
  const all = [...boxes, ...caps];
  const capeAll = [...boxes, ...caps, ...planes];
  const colliders = () => {
    updateBodyColliders();
    return all;
  };
  const capeColliders = () => {
    updateBodyColliders();
    for (const pl of planes) {
      pl.m.copy(pl.jt.matrixWorld);
      pl.inv.copy(pl.m).invert();
    }
    return capeAll;
  };

  const clips = compileClips(LAB ? BOSS_CLIPS_LAB : BOSS_CLIPS, BOSS_STANCE, BOSS_SPEC);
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
    // A curve that wraps the shoulders: behind the collar in the middle, tucked under
    // the pauldron caps at the ends, so the top edge never reads as a flat board.
    const pd = LAB ? 0.065 : 0.035; // lab: deeper pleats so heavy cloth hangs in vertical folds
    const pleat = i % 2 === 0 ? -pd : pd;
    o.set(u * 0.58, 0.5 + a * a * 0.12, (LAB ? -0.36 + a * a * 0.14 : -0.32 + a * a * 0.18) + pleat * (1 - a * 0.7));
    j.chest.localToWorld(o);
  };
  // A heavy fur roll along the pin line hides where the cloth starts.
  {
    const pts = [];
    const o = new THREE.Vector3();
    for (let i = 0; i < 9; i++) {
      const u = (i / 8 - 0.5) * 2;
      const a = Math.abs(u);
      o.set(u * 0.6, 0.53 + a * a * 0.12, -0.31 + a * a * 0.32);
      pts.push(o.clone());
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 24, 0.1, 8, false);
    // Flatten slightly and thin the ends so it tucks under the pauldrons.
    const p = tube.attributes.position;
    const n = 25;
    for (let i = 0; i < p.count; i++) {
      const seg = Math.floor(i / 9);
      const t = seg / (n - 1);
      const ring = i % 9;
      const k = (0.55 + 0.45 * Math.sin(Math.PI * t)) * (1 + 0.14 * Math.sin(seg * 1.9 + ring * 2.3) + 0.08 * Math.sin(seg * 4.1 - ring));
      const c = curve.getPoint(t);
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k * 0.8, c.z + (p.getZ(i) - c.z) * k);
    }
    tube.computeVertexNormals();
    j.chest.add(mesh(tube, mat.bossFur || mat.bossCape));
  }
  // Lab (viewer): heavier wool with balanced grid/passes so close/rear views stay responsive;
  // dynamic billow & swing inertia are driven by viewer.js via cloth.cape.
  const labHi = LAB && labCfg.quality === 'high';
  const capeOpts = LAB
    ? { width: 1.72, ny: labHi ? 20 : 17, drag: 0.974, wind: 0.45, billow: 2.2, weight: 0.85, ripple: 0.58, rippleAmp: 0.65, iterations: 3 }
    : { width: 1.9, ny: 19, drag: 0.986, wind: 1.0, billow: 11 };
  const cape = new Cloth({ nx: NX, length: 3.05, material: mat.bossCape || mat.cape, anchors: capeAnchors, colliders: capeColliders, backOnly: true, ...capeOpts });
  // Tabard: a crimson strip hanging from the belt in front.
  const TX = 5;
  const tabAnchors = (i, o) => {
    const t = i / (TX - 1);
    o.set(-0.14 + t * 0.28, -0.02, 0.32 - Math.abs(t - 0.5) * 0.05);
    j.hips.localToWorld(o);
  };
  const tabard = new Cloth({ nx: TX, ny: 10, width: 0.34, length: 0.98, material: mat.tabard || mat.cape, anchors: tabAnchors, colliders, drag: 0.978, wind: 0.5, billow: 3 });
  const cloth = new ClothSet([cape, tabard]);
  cloth.cape = cape;
  if (labHi && mat.bossCapeLining) {
    const lining = new THREE.Mesh(cape.geo, mat.bossCapeLining);
    lining.frustumCulled = false;
    lining.castShadow = false;
    lining.receiveShadow = true;
    cloth.mesh.add(lining);
    // Push the lining toward the body: pick the offset sign from the hanging sheet's normal.
    cape.update(0);
    const nrm = cape.geo.attributes.normal;
    const mid = Math.floor(cape.ny / 2) * cape.nx + Math.floor(cape.nx / 2);
    const nv = new THREE.Vector3().fromBufferAttribute(nrm, mid);
    const pv = new THREE.Vector3().fromBufferAttribute(cape.geo.attributes.position, mid);
    const body = j.spine.getWorldPosition(new THREE.Vector3());
    const off = mat.bossCapeLining.userData.off;
    off.value = Math.abs(off.value) * (nv.dot(body.sub(pv)) >= 0 ? 1 : -1);
  }

  // The waist gap and the heart smoulder too.
  seams.push({ jt: j.spine, off: new THREE.Vector3(0, 0.12, 0.12), r: 0.24, heat: 1.2 });
  seams.push({ jt: j.chest, off: new THREE.Vector3(0, 0.26, 0.3), r: 0.05, heat: 0.6 });
  // Collar gap (head rising out of the gorget) and where the mantle meets the cuirass.
  seams.push({ jt: j.chest, off: new THREE.Vector3(0, 0.64, 0), r: 0.16, heat: 1.3 });
  seams.push({ jt: j.chest, off: new THREE.Vector3(0.38, 0.46, 0.05), r: 0.07, heat: 0.8 });
  seams.push({ jt: j.chest, off: new THREE.Vector3(-0.38, 0.46, 0.05), r: 0.07, heat: 0.8 });
  return { rig, anim, cloth, sockets, eyes, seams, groundBlade: true, height: 3.5, radius: 0.85 };
}
