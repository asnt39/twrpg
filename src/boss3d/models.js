// Character loader. Tries assets/models/<name>.glb first (GLTFLoader + AnimationMixer);
// when the file is missing or broken it builds the code fallback from characters.js.
// Both come back as an Actor with the same interface, so gameplay never cares which.
//
// GLB requirements (see the report / HANDOFF):
//   * Y-up, facing +Z, any scale (normalized to the character's height on load)
//   * animation clip names (case-insensitive, "Armature|" style prefixes are ignored):
//       hero:  Idle Walk Run Roll Backstep Attack1 Attack2 Attack3 Heavy RollAttack
//              Parry Guard Deflect GuardHit Riposte Hit Knockdown Death
//       boss:  Idle Walk Combo Thrust Leap Wave RuneSlam Roar Stagger Riposted Death Intro
//   * two empties parented to the weapon bone: "SwordBase" (blade root) and "SwordTip"
//     (blade point). They drive the trail, sparks and the blade-fire.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildHero, buildBoss } from './characters.js';
import { eulerQuat } from './rig.js';
import { HERO_CLIPS, BOSS_CLIPS } from './clips.js';
import { LAB } from './lab.js';

export const HERO_ANIMS = ['Idle', 'Walk', 'Run', 'Roll', 'Backstep', 'Attack1', 'Attack2', 'Attack3', 'Heavy', 'HeavyEmpowered', 'RollAttack', 'Parry', 'Guard', 'Deflect', 'GuardHit', 'Riposte', 'Hit', 'Knockdown', 'Death'];
export const BOSS_ANIMS = ['Idle', 'Walk', 'Combo', 'Thrust', 'Leap', 'Wave', 'RuneSlam', 'BlinkSlash', 'DragSweep', 'Roar', 'Stagger', 'Riposted', 'Death', 'Intro'];
const LOOPING = new Set(['Idle', 'Walk', 'Run', 'Guard']);
const LOCO_BASE = new Set(['Idle', 'Guard']);
// Gameplay length of every one-shot clip (the built-in clips are authored at it), so a GLB clip of any
// length is time-stretched to land its key poses where the hit windows expect them.
const GAME_DUR = {
  hero: Object.fromEntries(Object.entries(HERO_CLIPS).map(([k, v]) => [k, v.dur])),
  boss: Object.fromEntries(Object.entries(BOSS_CLIPS).map(([k, v]) => [k, v.dur])),
};

const MODEL_URLS = {
  hero: 'assets/models/hero.glb',
  boss: 'assets/models/demonlord.glb',
};

// ------------------------------------------------------------------ fallback actor

const _gp = new THREE.Vector3();
const _gt = new THREE.Vector3();
const _gd = new THREE.Vector3();
const _ga = new THREE.Vector3();
const _gu = new THREE.Vector3(0, 1, 0);
const _gq = new THREE.Quaternion();
const _gq2 = new THREE.Quaternion();
const _gpq = new THREE.Quaternion();

class RigActor {
  constructor(built) {
    this.kind = 'fallback';
    this.rig = built.rig;
    this.anim = built.anim;
    this.cloth = built.cloth;
    this.sockets = built.sockets;
    this.eyes = built.eyes || [];
    this.seams = built.seams || [];
    this.groundBlade = !!built.groundBlade;
    this.height = built.height;
    this.radius = built.radius;
    this.root = this.rig.root;
    this.flinchV = 0;
    this.flinchSide = 1;
    this.tremble = 0;
    this.role = built.role || (built.groundBlade ? 'boss' : 'hero');
    this._weaponHomePos = this.rig.weapon ? this.rig.weapon.position.clone() : null;
    this._dropCaptured = false;
    this._dropStartPos = new THREE.Vector3();
    this._dropStartQuat = new THREE.Quaternion();
    this._dropEndQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02, 0.36, Math.PI * 0.5, 'YXZ'));
    this._dropRootInv = new THREE.Matrix4();
    this._dropLocalM = new THREE.Matrix4();
    this._dropScl = new THREE.Vector3();
    const q = new THREE.Quaternion();
    this.anim.additive = (out, time) => {
      if (this.flinchV > 0.001) {
        eulerQuat([-this.flinchV * 10, this.flinchSide * this.flinchV * 8, this.flinchSide * this.flinchV * 4], q);
        out.q.chest.multiply(q);
        eulerQuat([-this.flinchV * 12, 0, 0], q);
        out.q.head.multiply(q);
      }
      if (this.tremble > 0.001) {
        const tr = this.tremble;
        eulerQuat([Math.sin(time * 61) * tr * 1.4, Math.sin(time * 47) * tr, 0], q);
        out.q.chest.multiply(q);
        eulerQuat([Math.sin(time * 53) * tr * 2, 0, Math.sin(time * 71) * tr * 2], q);
        out.q.uArmR.multiply(q);
      }
    };
  }

  get clipName() {
    return this.anim.cur ? this.anim.cur.name : '';
  }

  // dur: desired gameplay length; the fallback clips are authored at that length already.
  play(name, { fade = 0.14, speed = 1, manual = false, restart = true } = {}) {
    this.anim.play(name, { fade, speed, manual, restart });
  }

  setTime(t) {
    this.anim.t = t;
    if (this.role === 'boss') {
      this.anim.update(0);
      const dropped = this._updateDeathWeaponDrop();
      if (!dropped && this.groundBlade) this._groundBlade();
    }
  }

  get time() {
    return this.anim.t;
  }

  get finished() {
    return this.anim.finished;
  }

  setLocomotion(speed, dirX, dirZ) {
    this.anim.setLocomotion(speed, dirX, dirZ);
  }

  setLook(target, weight) {
    if (target) this.rig.lookTarget.copy(target);
    this.rig.lookWeight = weight;
  }

  flinch(side = 1, amount = 1) {
    this.flinchSide = side;
    this.flinchV = Math.min(1.5, this.flinchV + amount);
  }

  update(dt) {
    this.flinchV *= Math.exp(-dt * 9);
    this.anim.update(dt);
    const dropped = this._updateDeathWeaponDrop();
    if (!dropped && this.groundBlade) this._groundBlade();
    if (this.cloth) {
      // Pins and colliders read joint world matrices: bring them up to this frame's
      // pose first, or the cloth lags a frame behind and fast swings cut through it.
      this.root.updateMatrixWorld(true);
      this.cloth.update(dt);
    }
  }

  // On boss Death, detach the greatsword early (t >= 0.28) so it hits the stones before he kneels.
  _updateDeathWeaponDrop() {
    const w = this.rig && this.rig.weapon;
    if (!w) return false;
    const dropAt = 0.28;
    const shouldDrop = this.role === 'boss' && this.clipName === 'Death' && this.anim.t >= dropAt;
    if (shouldDrop) {
      this.root.updateMatrixWorld(true);
      if (!this._dropCaptured) {
        this._dropRootInv.copy(this.root.matrixWorld).invert();
        this._dropLocalM.multiplyMatrices(this._dropRootInv, w.matrixWorld);
        this._dropLocalM.decompose(this._dropStartPos, this._dropStartQuat, this._dropScl);
        this._dropCaptured = true;
      }
      if (w.parent !== this.root) this.root.add(w);
      const t = this.anim.t;
      const u = Math.min(1, (t - dropAt) / 0.36);
      const bounce = t > 0.64 && t < 0.78 ? Math.sin(((t - 0.64) / 0.14) * Math.PI) * 0.065 : 0;
      w.position.set(
        this._dropStartPos.x + (-0.78 - this._dropStartPos.x) * u,
        this._dropStartPos.y + (0.06 - this._dropStartPos.y) * (u * u) + bounce,
        this._dropStartPos.z + (0.38 - this._dropStartPos.z) * u,
      );
      w.quaternion.slerpQuaternions(this._dropStartQuat, this._dropEndQuat, u);
      return true;
    }
    if (w.parent !== this.rig.j.handR) {
      this.rig.j.handR.add(w);
      if (this._weaponHomePos) w.position.copy(this._weaponHomePos);
      w.quaternion.identity();
    }
    this._dropCaptured = false;
    return false;
  }

  // The poses are authored on flat ground in the actor's frame; when the torso bends or
  // he kneels, a 2.3 m blade can still dip through the floor. Swing it up about the grip
  // just enough that the point rests on the floor instead.
  _groundBlade() {
    const w = this.rig.weapon;
    const tipO = this.sockets && this.sockets.tip;
    if (!w || !tipO) return;
    if (!this._wq0) this._wq0 = w.quaternion.clone();
    w.quaternion.copy(this._wq0);
    this.root.updateMatrixWorld(true);
    const floor = 0.035;
    const pivot = w.getWorldPosition(_gp);
    const tip = tipO.getWorldPosition(_gt);
    if (tip.y >= floor || pivot.y < floor + 0.08) return;
    const d = _gd.subVectors(tip, pivot);
    const L = d.length();
    const a0 = Math.asin(Math.max(-1, Math.min(1, d.y / L)));
    const a1 = Math.asin(Math.max(-1, Math.min(1, (floor - pivot.y) / L)));
    const axis = _ga.crossVectors(d, _gu).normalize();
    if (axis.lengthSq() < 1e-6) return;
    if (LAB && this.rig.j && this.rig.j.handR) {
      // Rotate the right wrist and blade together (clamped to keep wrist natural), then re-seat the left hand.
      const ang = Math.max(-0.55, Math.min(0.55, a1 - a0));
      const qW = _gq.setFromAxisAngle(axis, ang);
      const hr = this.rig.j.handR;
      const pq = hr.parent.getWorldQuaternion(_gpq);
      const local = _gq2.copy(pq).invert().multiply(qW).multiply(pq);
      hr.quaternion.premultiply(local);
      this.root.updateMatrixWorld(true);
      if (this.rig._lastLh > 0.001) this.rig._leftHandToGrip(this.rig._lastLh);
      return;
    }
    const qW = _gq.setFromAxisAngle(axis, a1 - a0);
    const pq = w.parent.getWorldQuaternion(_gpq);
    const local = _gq2.copy(pq).invert().multiply(qW).multiply(pq);
    w.quaternion.premultiply(local);
    w.updateMatrixWorld(true);
  }

  addTo(scene) {
    scene.add(this.root);
    if (this.cloth) scene.add(this.cloth.mesh);
  }

  resetCloth() {
    this.root.updateMatrixWorld(true);
    this.anim.update(0);
    if (this.cloth) this.cloth.reset();
  }
}

// ------------------------------------------------------------------ glTF actor

function normName(n) {
  return n.toLowerCase().replace(/^.*\|/, '').replace(/[\s_\-.]/g, '');
}

class GltfActor {
  constructor(gltf, kind, height, radius) {
    this.kind = 'gltf';
    this.role = kind;
    this.height = height;
    this.radius = radius;
    this.root = new THREE.Group();
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const h = Math.max(0.01, box.max.y - box.min.y);
    const sc = height / h;
    model.scale.setScalar(sc);
    model.position.y = -box.min.y * sc;
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.root.add(model);
    this.model = model;
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = new Map();
    for (const c of gltf.animations) this.clips.set(normName(c.name), c);
    this.action = null;
    this.logical = '';
    this.locoClip = '';
    this.manual = false;
    this.durScale = 1;
    this.flinchV = 0;
    this.eyes = [];
    this.seams = [];

    const find = (re) => {
      let hit = null;
      model.traverse((o) => {
        if (!hit && re.test(o.name)) hit = o;
      });
      return hit;
    };
    this.head = find(/head/i);
    let base = find(/^swordbase$/i) || find(/sword.?base|blade.?base|weapon.?base/i);
    let tip = find(/^swordtip$/i) || find(/sword.?tip|blade.?tip|weapon.?tip/i);
    if (!base || !tip) {
      // No sockets authored: hang them off the right hand bone along its local Y.
      const hand = find(/righthand|hand_?r$|hand\.r$|r_?hand/i) || model;
      base = new THREE.Object3D();
      tip = new THREE.Object3D();
      base.position.set(0, 0.1 / sc, 0);
      tip.position.set(0, (kind === 'boss' ? 2.4 : 1.0) / sc, 0);
      hand.add(base, tip);
      console.warn(`[boss3d] ${kind}.glb has no SwordBase/SwordTip nodes; trail is approximated from the hand.`);
    }
    this.sockets = { base, tip };
    this.lookTarget = new THREE.Vector3();
    this.lookWeight = 0;
  }

  _clip(name) {
    return this.clips.get(normName(name)) || null;
  }

  get clipName() {
    return this.logical;
  }

  play(name, { fade = 0.14, speed = 1, manual = false, restart = true, dur = 0 } = {}) {
    if (!restart && this.logical === name) return;
    const clip = this._clip(name) || this._clip('Idle');
    this.logical = name;
    this.locoClip = '';
    this.manual = manual;
    if (!clip) return;
    this._fadeTo(clip, fade, LOOPING.has(name));
    const want = dur > 0 ? dur : LOOPING.has(name) ? 0 : (GAME_DUR[this.role] || {})[name] || 0;
    this.durScale = want > 0 ? clip.duration / want : 1;
    this.action.timeScale = manual ? 0 : speed * this.durScale;
  }

  _fadeTo(clip, fade, loop) {
    const next = this.mixer.clipAction(clip);
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    next.clampWhenFinished = true;
    next.enabled = true;
    next.setEffectiveWeight(1);
    if (this.action && this.action !== next) {
      next.crossFadeFrom(this.action, Math.max(0.01, fade), false);
    }
    next.play();
    this.action = next;
  }

  setTime(t) {
    if (this.action) this.action.time = Math.min(this.action.getClip().duration, t * this.durScale);
  }

  get time() {
    return this.action ? this.action.time / (this.durScale || 1) : 0;
  }

  get finished() {
    if (!this.action) return true;
    const a = this.action;
    return a.loop === THREE.LoopOnce && a.time >= a.getClip().duration - 1e-3;
  }

  setLocomotion(speed) {
    if (!LOCO_BASE.has(this.logical)) return;
    const want = speed > 3.2 && this._clip('Run') ? 'Run' : speed > 0.4 && this._clip('Walk') ? 'Walk' : this.logical;
    if (want === (this.locoClip || this.logical)) return;
    const clip = this._clip(want);
    if (!clip) return;
    this.locoClip = want === this.logical ? '' : want;
    this._fadeTo(clip, 0.2, true);
  }

  setLook(target, weight) {
    if (target) this.lookTarget.copy(target);
    this.lookWeight = weight;
  }

  flinch() {}

  update(dt) {
    this.mixer.update(dt);
    if (this.head && this.lookWeight > 0.01) {
      this.root.updateMatrixWorld(true);
      const hp = this.head.getWorldPosition(new THREE.Vector3());
      const dir = this.lookTarget.clone().sub(hp);
      const rq = this.root.getWorldQuaternion(new THREE.Quaternion()).invert();
      dir.applyQuaternion(rq);
      const yaw = Math.max(-0.8, Math.min(0.8, Math.atan2(dir.x, dir.z))) * this.lookWeight * 0.6;
      this.head.rotateY(yaw);
    }
  }

  addTo(scene) {
    scene.add(this.root);
  }

  resetCloth() {}
}

// ------------------------------------------------------------------ loading

async function tryGltf(url) {
  try {
    const head = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (!head.ok) return null;
    const type = head.headers.get('content-type') || '';
    if (type.includes('text/html')) return null; // SPA-style 404 page
  } catch (e) {
    return null;
  }
  try {
    const loader = new GLTFLoader();
    return await loader.loadAsync(url);
  } catch (e) {
    console.warn(`[boss3d] ${url} failed to load, using the built-in model.`, e);
    return null;
  }
}

export async function loadActor(kind, materials) {
  const gltf = await tryGltf(MODEL_URLS[kind]);
  if (gltf) {
    const actor = kind === 'hero' ? new GltfActor(gltf, 'hero', 1.8, 0.38) : new GltfActor(gltf, 'boss', 3.4, 0.85);
    console.info(`[boss3d] using ${MODEL_URLS[kind]}`);
    return actor;
  }
  return new RigActor(kind === 'hero' ? buildHero(materials) : buildBoss(materials));
}
