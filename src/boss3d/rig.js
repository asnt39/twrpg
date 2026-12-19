// Hierarchical humanoid rig used by the fallback (code-built) models.
//
// Conventions (character faces +Z, its right hand is on -X):
//   * every limb hangs along its joint's local -Y
//   * joint rotations are Euler 'YXZ' in degrees: Y = yaw/turn, X = pitch, Z = roll/abduct
//     - arm rx < 0 raises it forward, forearm rx < 0 bends the elbow
//     - spine/chest rx > 0 bends forward, ry > 0 turns to the character's left
//   * the right hand holds the weapon; with the hand at rest the blade points along +Z
//   * legs are never posed by angle: each pose gives foot targets in body space and a
//     two-bone IK keeps the feet planted however low the hips go
//   * the left hand can be pinned to the weapon grip by IK (two-handed swings)

import * as THREE from 'three';
import { LAB } from './lab.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const DEG = Math.PI / 180;

export const JOINTS = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'clavR', 'uArmR', 'fArmR', 'handR',
  'clavL', 'uArmL', 'fArmL', 'handL',
  'thighR', 'shinR', 'footR',
  'thighL', 'shinL', 'footL',
];

export function eulerQuat(deg, out = new THREE.Quaternion()) {
  _e.set((deg[0] || 0) * DEG, (deg[1] || 0) * DEG, (deg[2] || 0) * DEG, 'YXZ');
  return out.setFromEuler(_e);
}

// Orientation whose -Y axis runs along `boneDir` and whose +Z faces `zHint`.
function basisQuat(boneDir, zHint, out) {
  const y = _v3.copy(boneDir).multiplyScalar(-1).normalize();
  const z = _v4.copy(zHint).addScaledVector(y, -zHint.dot(y));
  if (z.lengthSq() < 1e-8) z.set(0, 0, 1).addScaledVector(y, -y.z);
  z.normalize();
  const x = _v2.crossVectors(y, z).normalize();
  _m.makeBasis(x, y, z);
  return out.setFromRotationMatrix(_m);
}

export class Rig {
  constructor(spec) {
    this.spec = spec;
    this.root = new THREE.Group();
    this.root.name = 'rig-root';
    this.body = new THREE.Group();
    this.body.name = 'rig-body';
    this.root.add(this.body);
    this.j = {};

    const s = spec;
    const add = (name, parent, x, y, z) => {
      const o = new THREE.Group();
      o.name = name;
      o.position.set(x, y, z);
      (parent ? this.j[parent] : this.body).add(o);
      this.j[name] = o;
      return o;
    };
    add('hips', null, 0, s.hipH, 0);
    add('spine', 'hips', 0, s.spineY ?? 0.04, 0);
    add('chest', 'spine', 0, s.spine, 0);
    add('neck', 'chest', 0, s.chest, s.neckZ ?? 0);
    add('head', 'neck', 0, s.neck, 0);
    add('clavR', 'chest', -s.shoulderW, s.shoulderY, s.shoulderZ ?? 0);
    add('uArmR', 'clavR', 0, 0, 0);
    add('fArmR', 'uArmR', 0, -s.uArm, 0);
    add('handR', 'fArmR', 0, -s.fArm, 0);
    add('clavL', 'chest', s.shoulderW, s.shoulderY, s.shoulderZ ?? 0);
    add('uArmL', 'clavL', 0, 0, 0);
    add('fArmL', 'uArmL', 0, -s.uArm, 0);
    add('handL', 'fArmL', 0, -s.fArm, 0);
    add('thighR', 'hips', -s.hipW, 0, 0);
    add('shinR', 'thighR', 0, -s.thigh, 0);
    add('footR', 'shinR', 0, -s.shin, 0);
    add('thighL', 'hips', s.hipW, 0, 0);
    add('shinL', 'thighL', 0, -s.thigh, 0);
    add('footL', 'shinL', 0, -s.shin, 0);

    // Weapon mount in the right fist: blade along +Z at rest.
    this.weapon = new THREE.Group();
    this.weapon.name = 'weapon';
    this.weapon.position.set(0, -s.hand * 0.5, 0);
    this.j.handR.add(this.weapon);
    this.gripL = new THREE.Object3D(); // where the left fist goes on the grip
    this.weapon.add(this.gripL);

    this.lookTarget = new THREE.Vector3();
    this.lookWeight = 0;
    this._restHipY = s.hipH;
    this._lastLh = 0;
  }

  // Applies a sampled pose (see anim.js) and solves IK.
  apply(pose) {
    const j = this.j;
    for (let i = 0; i < JOINTS.length; i++) {
      const name = JOINTS[i];
      const q = pose.q[name];
      if (q) j[name].quaternion.copy(q);
      else j[name].quaternion.identity();
    }
    const ho = pose.hip;
    j.hips.position.set(ho.x, this._restHipY + ho.y, ho.z);
    const yaw = (pose.yaw || 0) * DEG;
    this.body.rotation.set(pose.spin * DEG, yaw, 0, 'YXZ');
    // Roll pivot: spin about the belly, not the feet.
    const piv = this.spec.hipH * 0.62;
    const c = Math.cos(pose.spin * DEG);
    const sn = Math.sin(pose.spin * DEG);
    const pz = -piv * sn;
    this.body.position.set(Math.sin(yaw) * pz, piv - piv * c, Math.cos(yaw) * pz);

    this.root.updateMatrixWorld(true);
    this._lookAt();
    this._leg('R', pose.footR);
    this._leg('L', pose.footL);
    this._lastLh = pose.lh || 0;
    if (pose.lh > 0.001) this._leftHandToGrip(pose.lh);
  }

  _lookAt() {
    if (this.lookWeight <= 0.001) return;
    const chest = this.j.chest;
    const head = this.j.head;
    head.getWorldPosition(_v1);
    _v2.copy(this.lookTarget).sub(_v1);
    chest.getWorldQuaternion(_q1);
    _v2.applyQuaternion(_q1.invert());
    const yaw = Math.max(-1.0, Math.min(1.0, Math.atan2(_v2.x, _v2.z)));
    const flat = Math.hypot(_v2.x, _v2.z);
    const pitch = Math.max(-0.5, Math.min(0.45, -Math.atan2(_v2.y, flat)));
    const w = this.lookWeight;
    _e.set(pitch * 0.4 * w, yaw * 0.4 * w, 0, 'YXZ');
    _q2.setFromEuler(_e);
    this.j.neck.quaternion.premultiply(_q2);
    _e.set(pitch * 0.6 * w, yaw * 0.6 * w, 0, 'YXZ');
    _q2.setFromEuler(_e);
    head.quaternion.premultiply(_q2);
    this.j.neck.updateMatrixWorld(true);
  }

  // Two-bone IK. Places the knee toward `poleWorld` (unit dir), writes local rotations.
  _twoBone(upper, lower, rootPos, target, lenA, lenB, poleWorld, flipZ) {
    const toT = _v1.copy(target).sub(rootPos);
    let d = toT.length();
    const maxD = (lenA + lenB) * 0.9995;
    if (d < 1e-4) {
      toT.set(0, -1, 0);
      d = 1e-4;
    }
    const dir = toT.divideScalar(d);
    d = Math.min(d, maxD);
    d = Math.max(d, Math.abs(lenA - lenB) + 1e-3);
    const cosA = (lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const pole = _v2.copy(poleWorld).addScaledVector(dir, -poleWorld.dot(dir));
    if (pole.lengthSq() < 1e-8) pole.set(0, 0, 1);
    pole.normalize();
    const elbow = new THREE.Vector3()
      .copy(rootPos)
      .addScaledVector(dir, lenA * cosA)
      .addScaledVector(pole, lenA * sinA);
    const end = new THREE.Vector3().copy(rootPos).addScaledVector(dir, d);

    const zHint = flipZ ? pole.clone().multiplyScalar(-1) : pole.clone();
    const upDir = new THREE.Vector3().subVectors(elbow, rootPos).normalize();
    const loDir = new THREE.Vector3().subVectors(end, elbow).normalize();
    const qU = basisQuat(upDir, zHint, new THREE.Quaternion());
    const qL = basisQuat(loDir, zHint, new THREE.Quaternion());

    upper.parent.getWorldQuaternion(_q1);
    upper.quaternion.copy(_q1.invert().multiply(qU));
    upper.updateMatrixWorld(true);
    lower.quaternion.copy(qU.clone().invert().multiply(qL));
    lower.updateMatrixWorld(true);
    return qL;
  }

  _leg(side, foot) {
    const thigh = this.j['thigh' + side];
    const shin = this.j['shin' + side];
    const footJ = this.j['foot' + side];
    const s = this.spec;
    const hipPos = thigh.getWorldPosition(new THREE.Vector3());
    const target = this.body.localToWorld(_v4.set(foot.x, foot.y + s.ankle, foot.z).clone());
    // Knees point forward and a touch outward.
    const outward = side === 'R' ? -0.25 : 0.25;
    const pole = new THREE.Vector3(outward, 0.0, 1).normalize();
    const bodyQ = this.body.getWorldQuaternion(new THREE.Quaternion());
    pole.applyQuaternion(bodyQ);
    const qL = this._twoBone(thigh, shin, hipPos, target, s.thigh, s.shin, pole, false);
    // Keep the sole flat to the body's ground plane (plus the pose's toe pitch).
    const want = bodyQ.multiply(eulerQuat([foot.pitch || 0, 0, 0], _q2));
    footJ.quaternion.copy(qL.invert().multiply(want));
    footJ.updateMatrixWorld(true);
  }

  _leftHandToGrip(weight) {
    const s = this.spec;
    const up = this.j.uArmL;
    const fo = this.j.fArmL;
    const hand = this.j.handL;
    const shoulder = up.getWorldPosition(new THREE.Vector3());
    const grip = this.gripL.getWorldPosition(new THREE.Vector3());
    if (LAB) {
      // Align the left fist centre (at handL local y = -hand*0.5), not the wrist origin, onto gripL.
      this.j.handR.getWorldQuaternion(_q2);
      _v3.set(0, s.hand * 0.5, 0).applyQuaternion(_q2);
      grip.add(_v3);
    }
    // Partial weight: blend between where the FK hand is and the grip.
    const fkHand = hand.getWorldPosition(new THREE.Vector3());
    const target = fkHand.lerp(grip, weight);
    // Elbow points down, back and out.
    this.body.getWorldQuaternion(_q1);
    const pole = new THREE.Vector3(0.7, -0.6, -0.5).normalize().applyQuaternion(_q1);
    this._twoBone(up, fo, shoulder, target, s.uArm, s.fArm, pole, true);
    // Left fist follows the right fist's orientation on the grip.
    if (weight > 0.5) {
      this.j.handR.getWorldQuaternion(_q2);
      fo.getWorldQuaternion(_q1);
      hand.quaternion.copy(_q1.invert().multiply(_q2));
      hand.updateMatrixWorld(true);
    }
  }
}
