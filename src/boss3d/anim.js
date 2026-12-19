// Keyframe pose animation for the fallback rigs.
// Clips are lists of full-body poses; joints are slerped between keys with per-segment
// easing (anticipation, snap, settle), clips crossfade into each other, and a procedural
// gait layer drives the feet while moving so strides always match the ground speed.

import * as THREE from 'three';
import { JOINTS, eulerQuat } from './rig.js';

const DEG = Math.PI / 180;

export const EASE = {
  lin: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  // Heavy swing: barely moves, then the whole arc lands at once.
  whip: (t) => (t < 0.35 ? 0.12 * (t / 0.35) * (t / 0.35) : 0.12 + 0.88 * (1 - Math.pow(1 - (t - 0.35) / 0.65, 4))),
  // Fast out, long settle (follow-through).
  settle: (t) => 1 - Math.pow(1 - t, 5),
  // Slight overshoot then back (impact recoil).
  back: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

// Builds a pose object from a base plus overrides (plain data, degrees / meters).
export function P(base, over = {}) {
  return { ...base, ...over };
}

function makeSample() {
  const q = {};
  for (const n of JOINTS) q[n] = new THREE.Quaternion();
  return {
    q,
    hip: new THREE.Vector3(),
    footL: { x: 0, y: 0, z: 0, pitch: 0 },
    footR: { x: 0, y: 0, z: 0, pitch: 0 },
    lh: 0,
    spin: 0,
    yaw: 0,
  };
}

function copySample(dst, src) {
  for (const n of JOINTS) dst.q[n].copy(src.q[n]);
  dst.hip.copy(src.hip);
  Object.assign(dst.footL, src.footL);
  Object.assign(dst.footR, src.footR);
  dst.lh = src.lh;
  dst.spin = src.spin;
  dst.yaw = src.yaw;
}

function lerpFoot(out, a, b, t) {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.pitch = a.pitch + (b.pitch - a.pitch) * t;
}

function blendSample(out, a, b, t) {
  for (const n of JOINTS) out.q[n].slerpQuaternions(a.q[n], b.q[n], t);
  out.hip.lerpVectors(a.hip, b.hip, t);
  lerpFoot(out.footL, a.footL, b.footL, t);
  lerpFoot(out.footR, a.footR, b.footR, t);
  out.lh = a.lh + (b.lh - a.lh) * t;
  out.spin = a.spin + (b.spin - a.spin) * t;
  out.yaw = a.yaw + (b.yaw - a.yaw) * t;
}

// ---- arm solver used at compile time -------------------------------------------
// Arms can be posed by intent instead of angles:
//   R: { h: [x,y,z], b: [x,y,z], pole: [x,y,z] }
// h = where the fist goes, relative to the shoulder, in chest space (x+ = character's left,
// y up, z forward); b = which way the blade points; pole = where the elbow points.
// This keeps swing arcs exactly where they were designed whatever the torso does.
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _mm = new THREE.Matrix4();

function basis(boneDir, zHint) {
  const y = _a.copy(boneDir).multiplyScalar(-1).normalize();
  const z = _b.copy(zHint).addScaledVector(y, -zHint.dot(y));
  if (z.lengthSq() < 1e-6) z.set(0, 0, 1).addScaledVector(y, -y.z);
  z.normalize();
  const x = _c.crossVectors(y, z).normalize();
  _mm.makeBasis(x, y, z);
  return new THREE.Quaternion().setFromRotationMatrix(_mm);
}

function solveArm(spec, side, arm, out) {
  const lenA = spec.uArm;
  const lenB = spec.fArm + spec.hand * 0.5;
  const T = new THREE.Vector3(...arm.h);
  let d = T.length();
  const dir = T.clone().normalize();
  d = Math.min(Math.max(d, Math.abs(lenA - lenB) + 0.01), (lenA + lenB) * 0.999);
  const cosA = (lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const poleIn = new THREE.Vector3(...(arm.pole || (side === 'R' ? [-0.5, -0.6, -0.55] : [0.5, -0.6, -0.55]))).normalize();
  const pole = poleIn.clone().addScaledVector(dir, -poleIn.dot(dir));
  if (pole.lengthSq() < 1e-6) pole.set(side === 'R' ? -1 : 1, 0, 0);
  pole.normalize();
  const elbow = dir.clone().multiplyScalar(lenA * cosA).addScaledVector(pole, lenA * sinA);
  const fist = dir.clone().multiplyScalar(d);
  const upDir = elbow.clone().normalize();
  const loDir = fist.clone().sub(elbow).normalize();
  const zHint = pole.clone().multiplyScalar(-1);
  const qU = basis(upDir, zHint);
  const qL = basis(loDir, zHint);
  out.q['uArm' + side].copy(qU);
  out.q['fArm' + side].copy(qU.clone().invert().multiply(qL));
  if (arm.b) {
    const Z = new THREE.Vector3(...arm.b).normalize();
    let Y = loDir.clone().multiplyScalar(-1);
    Y.addScaledVector(Z, -Y.dot(Z));
    if (Y.lengthSq() < 0.01) Y = new THREE.Vector3(0, 1, 0).addScaledVector(Z, -Z.y);
    Y.normalize();
    const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
    _mm.makeBasis(X, Y, Z);
    const qH = new THREE.Quaternion().setFromRotationMatrix(_mm);
    out.q['hand' + side].copy(qL.clone().invert().multiply(qH));
  } else {
    out.q['hand' + side].identity();
  }
}

// Compiles a pose (data) into a sample with quaternions.
function compilePose(pose, stance, spec) {
  const s = makeSample();
  for (const n of JOINTS) {
    const d = pose[n];
    if (d) eulerQuat(d, s.q[n]);
  }
  // bw: blade direction in body space (ignores how far the torso bends), for strikes
  // that must stay level / straight whatever the spine does.
  for (const side of ['R', 'L']) {
    const arm = pose[side];
    if (arm && arm.bw) {
      const qc = s.q.spine.clone().multiply(s.q.chest).invert();
      pose = { ...pose, [side]: { ...arm, b: new THREE.Vector3(...arm.bw).applyQuaternion(qc).toArray() } };
    }
  }
  if (pose.R) solveArm(spec, 'R', pose.R, s);
  if (pose.L) solveArm(spec, 'L', pose.L, s);
  const hip = pose.hip || [0, 0, 0];
  s.hip.set(hip[0], hip[1], hip[2]);
  const fl = pose.footL || stance.L;
  const fr = pose.footR || stance.R;
  Object.assign(s.footL, { x: fl[0], y: fl[1], z: fl[2], pitch: fl[3] || 0 });
  Object.assign(s.footR, { x: fr[0], y: fr[1], z: fr[2], pitch: fr[3] || 0 });
  s.lh = pose.lh || 0;
  s.spin = pose.spin || 0;
  s.yaw = pose.yaw || 0;
  return s;
}

export function compileClips(defs, stance, spec) {
  const clips = {};
  for (const [name, def] of Object.entries(defs)) {
    const keys = def.keys.map((k) => ({ t: k.t, e: EASE[k.e || 'io'] || EASE.io, s: compilePose(k.p, stance, spec) }));
    const dur = def.dur ?? keys[keys.length - 1].t;
    clips[name] = { name, keys, dur, loop: !!def.loop, legs: def.legs || 'pose', arms: def.arms || 'pose' };
  }
  return clips;
}

function sampleClip(out, clip, t) {
  const keys = clip.keys;
  if (keys.length === 1 || t <= keys[0].t) return copySample(out, keys[0].s);
  for (let i = 1; i < keys.length; i++) {
    const k1 = keys[i];
    if (t <= k1.t) {
      const k0 = keys[i - 1];
      const u = (t - k0.t) / Math.max(1e-5, k1.t - k0.t);
      return blendSample(out, k0.s, k1.s, k1.e(u));
    }
  }
  if (clip.loop) {
    // Loop back to the first key over the remaining time.
    const k0 = keys[keys.length - 1];
    const u = (t - k0.t) / Math.max(1e-5, clip.dur - k0.t);
    return blendSample(out, k0.s, keys[0].s, EASE.io(Math.min(1, u)));
  }
  copySample(out, keys[keys.length - 1].s);
}

export class PoseAnimator {
  // gait: { stanceW, stride, lift, bob, swing, twist, lean, walkSpeed }
  constructor(rig, clips, gait) {
    this.rig = rig;
    this.clips = clips;
    this.gait = gait;
    this.cur = null;
    this.t = 0;
    this.speed = 1;
    this.manual = false;
    this.fadeT = 0;
    this.fadeDur = 0;
    this.from = makeSample();
    this.out = makeSample();
    this.clipSample = makeSample();
    this.loco = { speed: 0, dirX: 0, dirZ: 1, phase: 0, w: 0 };
    this.time = 0;
    this.breath = 1;
    this.additive = null; // optional fn(sample, time) for hit reactions etc.
  }

  has(name) {
    return !!this.clips[name];
  }

  play(name, { fade = 0.14, speed = 1, manual = false, restart = true } = {}) {
    const clip = this.clips[name] || this.clips.Idle;
    if (!restart && this.cur === clip) {
      this.speed = speed;
      return;
    }
    if (this.cur) copySample(this.from, this.out);
    this.cur = clip;
    this.t = 0;
    this.speed = speed;
    this.manual = manual;
    this.fadeDur = this.cur && fade > 0 ? fade : 0;
    this.fadeT = 0;
  }

  get finished() {
    return this.cur && !this.cur.loop && this.t >= this.cur.dur;
  }

  setLocomotion(speed, dirX, dirZ) {
    this.loco.speed = speed;
    if (speed > 0.01) {
      const l = Math.hypot(dirX, dirZ) || 1;
      this.loco.dirX = dirX / l;
      this.loco.dirZ = dirZ / l;
    }
  }

  update(dt) {
    this.time += dt;
    const clip = this.cur;
    if (!clip) return;
    if (!this.manual) {
      this.t += dt * this.speed;
      if (clip.loop && this.t > clip.dur) this.t %= clip.dur;
    }
    sampleClip(this.clipSample, clip, Math.min(this.t, clip.dur));
    if (this.fadeDur > 0 && this.fadeT < this.fadeDur) {
      this.fadeT += dt;
      const w = EASE.io(Math.min(1, this.fadeT / this.fadeDur));
      blendSample(this.out, this.from, this.clipSample, w);
    } else {
      copySample(this.out, this.clipSample);
    }
    this._gait(dt, clip);
    this._breathe();
    if (this.additive) this.additive(this.out, this.time);
    this.rig.apply(this.out);
  }

  _gait(dt, clip) {
    const g = this.gait;
    const L = this.loco;
    const target = clip.legs === 'loco' ? Math.min(1, L.speed / g.walkSpeed) : 0;
    L.w += (target - L.w) * Math.min(1, dt * 10);
    if (L.w < 0.01) return;
    const stride = g.stride * (0.55 + 0.45 * Math.min(1.4, L.speed / g.walkSpeed));
    L.phase += (L.speed * dt * Math.PI) / Math.max(0.2, stride);
    const w = L.w;
    const o = this.out;
    const footFor = (foot, phase, side) => {
      const u = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      let along;
      let lift = 0;
      if (u < Math.PI) {
        along = 0.5 - u / Math.PI; // planted, sliding back under the body
      } else {
        const sw = (u - Math.PI) / Math.PI;
        along = -0.5 + (sw * sw * (3 - 2 * sw)); // swing forward
        lift = Math.sin(sw * Math.PI) * g.lift;
      }
      const bx = side * g.stanceW;
      const tx = bx + L.dirX * along * stride;
      const tz = L.dirZ * along * stride;
      foot.x += (tx - foot.x) * w;
      foot.z += (tz - foot.z) * w;
      foot.y += (lift - foot.y) * w;
      foot.pitch += ((lift > 0.01 ? -10 : 0) - foot.pitch) * w;
    };
    footFor(o.footL, L.phase, 1);
    footFor(o.footR, L.phase + Math.PI, -1);
    o.hip.y -= Math.abs(Math.cos(L.phase)) * g.bob * w + g.sink * w;
    const sw = Math.sin(L.phase);
    // Counter-rotations: hips against shoulders, free arm swings.
    const tw = new THREE.Quaternion();
    eulerQuat([g.lean * w * L.dirZ, sw * g.twist * w, 0], tw);
    o.q.spine.multiply(tw);
    eulerQuat([0, -sw * g.twist * 0.6 * w, 0], tw);
    o.q.chest.multiply(tw);
    if (clip.arms !== 'locked') {
      if (o.lh < 0.3) {
        eulerQuat([-sw * g.swing * w, 0, 0], tw);
        o.q.uArmL.premultiply(tw);
      }
      eulerQuat([sw * g.swing * 0.35 * w, 0, 0], tw);
      o.q.uArmR.premultiply(tw);
    }
  }

  _breathe() {
    const b = Math.sin(this.time * 1.7) * this.breath;
    const q = new THREE.Quaternion();
    eulerQuat([b * 1.2, 0, 0], q);
    this.out.q.chest.multiply(q);
    eulerQuat([-b * 0.8, 0, 0], q);
    this.out.q.neck.multiply(q);
    this.out.hip.y += b * 0.004;
  }
}

export { DEG };
