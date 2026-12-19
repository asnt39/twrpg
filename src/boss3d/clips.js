// Keyframe data for the fallback rigs. Times are seconds; `e` is the easing INTO a key.
// Arms are posed by intent (fist position + blade direction, see anim.js solveArm),
// so the arcs below are the arcs the blade actually travels — and what the hitboxes in
// player.js / boss.js were timed against. Keep the two in sync when editing.

import { P } from './anim.js';

// ------------------------------------------------------------------ hero (1.8 m)

const H_STANCE = { footL: [0.13, 0, 0.1], footR: [-0.12, 0, -0.12] };

const H_IDLE = {
  ...H_STANCE,
  hip: [0, -0.03, 0],
  spine: [6, 6, 0],
  chest: [4, 10, 0],
  neck: [-2, -8, 0],
  head: [-4, -6, 0],
  R: { h: [0.1, -0.36, 0.2], b: [0.1, 0.12, 1] },
  L: { h: [0.04, -0.42, 0.1], pole: [0.6, -0.4, -0.6] },
  uArmL: [-12, 0, 10],
};

const H_GUARD = {
  ...H_IDLE,
  spine: [8, 12, 0],
  chest: [4, 14, 0],
  R: { h: [0.22, -0.08, 0.44], b: [0.82, 0.55, 0.18], pole: [-0.6, -0.5, -0.2] },
  L: { h: [0.30, -0.14, 0.34], pole: [0.6, -0.6, -0.3] },
};

export const HERO_SPEC = {
  hipH: 0.9, hipW: 0.1, spine: 0.2, chest: 0.3, neck: 0.08, head: 0.22,
  shoulderW: 0.19, shoulderY: 0.26, uArm: 0.29, fArm: 0.26, hand: 0.09,
  thigh: 0.44, shin: 0.42, ankle: 0.06,
};

export const HERO_STANCE = { L: H_STANCE.footL, R: H_STANCE.footR };

export const HERO_GAIT = {
  stanceW: 0.11, stride: 0.95, lift: 0.14, bob: 0.03, sink: 0.04,
  swing: 24, twist: 7, lean: 8, walkSpeed: 3.0,
};

export const HERO_CLIPS = {
  Idle: { loop: true, dur: 2.4, legs: 'loco', keys: [
    { t: 0, p: H_IDLE },
    { t: 1.2, p: P(H_IDLE, { chest: [5, 11, 0], R: { h: [0.1, -0.35, 0.21], b: [0.1, 0.1, 1] } }) },
  ] },

  // 1) right-to-left horizontal cut
  Attack1: { dur: 0.62, keys: [
    { t: 0, p: H_IDLE },
    { t: 0.15, e: 'out', p: P(H_IDLE, {
      hip: [0, -0.07, 0], spine: [10, -18, 0], chest: [4, -34, 0], head: [-6, 30, 0],
      R: { h: [-0.22, 0.02, 0.06], b: [-0.75, 0.25, -0.6], pole: [-0.3, -0.9, -0.2] },
      footL: [0.14, 0, 0.18], footR: [-0.13, 0, -0.16],
    }) },
    { t: 0.24, e: 'whip', p: P(H_IDLE, {
      hip: [0, -0.1, 0.06], spine: [14, 4, 0], chest: [6, 8, 0], head: [-6, -6, 0],
      R: { h: [0.08, -0.04, 0.5], b: [0.35, -0.05, 1], pole: [-0.4, -0.9, 0] },
      footL: [0.14, 0, 0.26], footR: [-0.13, 0, -0.16],
    }) },
    { t: 0.33, e: 'settle', p: P(H_IDLE, {
      hip: [0, -0.1, 0.08], spine: [14, 22, 0], chest: [6, 30, 0], head: [-6, -26, 0],
      R: { h: [0.3, -0.1, 0.32], b: [0.55, -0.2, 0.62], pole: [-0.2, -0.9, 0.3] },
      footL: [0.14, 0, 0.26], footR: [-0.13, 0, -0.16],
    }) },
    { t: 0.62, e: 'io', p: H_IDLE },
  ] },

  // 2) left-to-right rising cut
  Attack2: { dur: 0.64, keys: [
    { t: 0, p: P(H_IDLE, { spine: [14, 22, 0], chest: [6, 30, 0], R: { h: [0.3, -0.1, 0.32], b: [0.55, -0.2, 0.62] } }) },
    { t: 0.13, e: 'out', p: P(H_IDLE, {
      hip: [0, -0.12, 0.04], spine: [22, 20, 0], chest: [8, 30, 0], head: [-14, -24, 0],
      R: { h: [0.3, -0.36, 0.22], b: [0.85, -0.5, 0.15], pole: [-0.2, -0.6, -0.7] },
      footL: [0.14, 0, 0.22], footR: [-0.13, 0, -0.18],
    }) },
    { t: 0.22, e: 'whip', p: P(H_IDLE, {
      hip: [0, -0.08, 0.1], spine: [8, 0, 0], chest: [0, 0, 0],
      R: { h: [0.02, -0.05, 0.5], b: [-0.25, 0.65, 0.75], pole: [-0.6, -0.7, 0] },
      footL: [0.14, 0, 0.3], footR: [-0.13, 0, -0.14],
    }) },
    { t: 0.31, e: 'settle', p: P(H_IDLE, {
      hip: [0, -0.04, 0.1], spine: [-4, -20, 0], chest: [-6, -30, 0], head: [6, 26, 0],
      R: { h: [-0.3, 0.32, 0.22], b: [-0.55, 0.8, -0.15], pole: [-0.8, 0.0, -0.4] },
      footL: [0.14, 0, 0.3], footR: [-0.13, 0, -0.14],
    }) },
    { t: 0.64, e: 'io', p: H_IDLE },
  ] },

  // 3) stepping spin cut (the body turns a full circle to the left)
  Attack3: { dur: 0.82, keys: [
    { t: 0, p: P(H_IDLE, { spine: [-4, -20, 0], chest: [-6, -30, 0], R: { h: [-0.3, 0.3, 0.2], b: [-0.55, 0.8, -0.15], pole: [-0.8, 0, -0.4] } }) },
    { t: 0.16, e: 'out', p: P(H_IDLE, {
      hip: [0, -0.16, 0], spine: [18, -30, 0], chest: [6, -40, 0], head: [-8, 36, 0],
      R: { h: [-0.3, -0.2, -0.1], b: [-0.5, -0.1, -0.85], pole: [-0.2, -0.9, -0.3] },
      footL: [0.16, 0, 0.2], footR: [-0.15, 0, -0.2],
    }) },
    { t: 0.24, e: 'in', p: P(H_IDLE, {
      yaw: 90, hip: [0, -0.12, 0.1], spine: [10, 0, 0], chest: [4, 0, 0],
      R: { h: [-0.42, -0.08, 0.28], b: [-0.85, -0.05, 0.5], pole: [-0.2, -1, 0] },
      footL: [0.14, 0.08, 0.1], footR: [-0.12, 0.04, -0.1],
    }) },
    { t: 0.34, e: 'lin', p: P(H_IDLE, {
      yaw: 230, hip: [0, -0.1, 0.1], spine: [10, 0, 0], chest: [4, 0, 0],
      R: { h: [-0.44, -0.08, 0.26], b: [-0.85, -0.05, 0.45], pole: [-0.2, -1, 0] },
      footL: [0.14, 0.06, 0.1], footR: [-0.12, 0.08, -0.1],
    }) },
    { t: 0.44, e: 'settle', p: P(H_IDLE, {
      yaw: 360, hip: [0, -0.16, 0.12], spine: [16, 20, 0], chest: [6, 30, 0], head: [-6, -24, 0],
      R: { h: [0.3, -0.12, 0.32], b: [0.55, -0.2, 0.62], pole: [-0.2, -0.9, 0.3] },
      footL: [0.15, 0, 0.3], footR: [-0.14, 0, -0.2],
    }) },
    { t: 0.82, e: 'io', p: P(H_IDLE, { yaw: 360 }) },
  ] },

  // Charged two-handed overhead slam
  Heavy: { dur: 1.18, keys: [
    { t: 0, p: H_IDLE },
    { t: 0.3, e: 'out', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.06, -0.04], spine: [-10, 0, 0], chest: [-8, 4, 0], head: [10, -4, 0],
      R: { h: [0.14, 0.4, -0.02], b: [0.02, 0.5, -0.86], pole: [-0.9, 0.1, 0.2] },
      footL: [0.15, 0, 0.18], footR: [-0.14, 0, -0.22],
    }) },
    { t: 0.46, e: 'io', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.1, -0.06], spine: [-14, 0, 0], chest: [-10, 4, 0], head: [12, -4, 0],
      R: { h: [0.15, 0.44, -0.06], b: [0.02, 0.3, -0.95], pole: [-0.9, 0.2, 0.2] },
      footL: [0.15, 0, 0.18], footR: [-0.14, 0, -0.22],
    }) },
    { t: 0.57, e: 'whip', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.28, 0.12], spine: [32, 0, 0], chest: [14, 0, 0], head: [-24, 0, 0],
      R: { h: [0.14, -0.18, 0.46], b: [0.02, 0.32, 0.95], pole: [-0.9, -0.3, 0] },
      footL: [0.15, 0, 0.42], footR: [-0.14, 0, -0.3],
    }) },
    { t: 0.8, e: 'lin', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.26, 0.12], spine: [28, 0, 0], chest: [12, 0, 0], head: [-20, 0, 0],
      R: { h: [0.14, -0.2, 0.46], b: [0.02, 0.34, 0.94], pole: [-0.9, -0.3, 0] },
      footL: [0.15, 0, 0.42], footR: [-0.14, 0, -0.3],
    }) },
    { t: 1.18, e: 'io', p: H_IDLE },
  ] },

  // Charged two-handed overhead slam (10-parry awakened version: bigger leap, wider cleave).
  HeavyEmpowered: { dur: 1.28, keys: [
    { t: 0, p: H_IDLE },
    { t: 0.28, e: 'out', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.2, -0.08], spine: [-14, -8, 0], chest: [-10, -8, 0], head: [12, 8, 0],
      R: { h: [0.16, 0.48, -0.1], b: [0.02, 0.45, -0.89], pole: [-0.9, 0.15, 0.2] },
      footL: [0.16, 0, 0.22], footR: [-0.15, 0, -0.28],
    }) },
    { t: 0.48, e: 'io', p: P(H_IDLE, {
      lh: 1, hip: [0, 0.22, 0.06], spine: [-26, 0, 0], chest: [-14, 4, 0], head: [18, -4, 0],
      R: { h: [0.16, 0.64, -0.16], b: [0.02, 0.24, -0.97], pole: [-0.9, 0.25, 0.2] },
      footL: [0.16, 0.22, 0.22, -20], footR: [-0.15, 0.16, -0.24, -20],
    }) },
    { t: 0.62, e: 'whip', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.36, 0.22], spine: [40, 0, 0], chest: [18, 0, 0], head: [-28, 0, 0],
      R: { h: [0.14, -0.30, 0.54], b: [0.02, 0.66, 0.75], pole: [-0.9, -0.3, 0] },
      footL: [0.16, 0, 0.54], footR: [-0.15, 0, -0.38],
    }) },
    { t: 0.88, e: 'lin', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.34, 0.20], spine: [36, 0, 0], chest: [16, 0, 0], head: [-24, 0, 0],
      R: { h: [0.14, -0.30, 0.53], b: [0.02, 0.64, 0.77], pole: [-0.9, -0.3, 0] },
      footL: [0.16, 0, 0.54], footR: [-0.15, 0, -0.38],
    }) },
    { t: 1.28, e: 'io', p: H_IDLE },
  ] },

  // Forward roll: body somersaults around the belly, sword tucked back.
  Roll: { dur: 0.62, arms: 'locked', keys: [
    { t: 0, p: H_IDLE },
    { t: 0.08, e: 'out', p: P(H_IDLE, {
      spin: 20, hip: [0, -0.22, 0], spine: [40, 0, 0], chest: [30, 0, 0], head: [30, 0, 0],
      R: { h: [0.05, -0.25, 0.25], b: [0, -0.2, -1] }, L: { h: [-0.05, -0.2, 0.3] },
      footL: [0.12, 0.05, 0.12], footR: [-0.12, 0, -0.1],
    }) },
    { t: 0.3, e: 'lin', p: P(H_IDLE, {
      spin: 200, hip: [0, -0.28, 0], spine: [56, 0, 0], chest: [34, 0, 0], head: [32, 0, 0],
      R: { h: [-0.08, -0.16, 0.22], b: [-0.32, 0.94, 0.10] }, L: { h: [-0.06, -0.18, 0.26] },
      footL: [0.11, 0.38, 0.18], footR: [-0.11, 0.34, 0.12],
    }) },
    { t: 0.46, e: 'out', p: P(H_IDLE, {
      spin: 360, hip: [0, -0.3, 0], spine: [36, 0, 0], chest: [20, 0, 0], head: [14, 0, 0],
      R: { h: [0.1, -0.3, 0.22], b: [0.1, 0.0, 1] }, L: { h: [0, -0.3, 0.22] },
      footL: [0.13, 0, 0.12], footR: [-0.12, 0, -0.14],
    }) },
    { t: 0.62, e: 'io', p: P(H_IDLE, { spin: 360 }) },
  ] },

  Backstep: { dur: 0.46, keys: [
    { t: 0, p: H_IDLE },
    { t: 0.1, e: 'out', p: P(H_IDLE, { hip: [0, -0.1, -0.05], spine: [-8, 0, 0], footL: [0.13, 0.12, 0.04], footR: [-0.12, 0.08, -0.06] }) },
    { t: 0.26, e: 'io', p: P(H_IDLE, { hip: [0, -0.14, 0], spine: [10, 0, 0], footL: [0.14, 0, 0.12], footR: [-0.12, 0, -0.18] }) },
    { t: 0.46, e: 'io', p: H_IDLE },
  ] },

  // 3) dash thrust out of a roll
  RollAttack: { dur: 0.6, keys: [
    { t: 0, p: P(H_IDLE, { hip: [0, -0.26, 0], spine: [30, -14, 0], R: { h: [-0.06, -0.22, -0.02], b: [0.05, 0.05, 1] } }) },
    { t: 0.08, e: 'out', p: P(H_IDLE, {
      hip: [0, -0.24, -0.02], spine: [24, -24, 0], chest: [6, -20, 0], head: [-10, 30, 0],
      R: { h: [-0.12, -0.2, -0.12], b: [0.05, 0.05, 1], pole: [-0.5, -0.4, -0.8] },
      footL: [0.14, 0, 0.18], footR: [-0.12, 0, -0.22],
    }) },
    { t: 0.17, e: 'whip', p: P(H_IDLE, {
      hip: [0, -0.24, 0.16], spine: [26, 10, 0], chest: [8, 14, 0], head: [-14, -14, 0],
      R: { h: [0.08, -0.04, 0.55], b: [0.06, 0.02, 1], pole: [-0.7, -0.7, 0] },
      footL: [0.15, 0, 0.5], footR: [-0.13, 0, -0.4],
    }) },
    { t: 0.3, e: 'lin', p: P(H_IDLE, {
      hip: [0, -0.24, 0.16], spine: [26, 10, 0], chest: [8, 14, 0], head: [-14, -14, 0],
      R: { h: [0.08, -0.05, 0.54], b: [0.06, 0.0, 1], pole: [-0.7, -0.7, 0] },
      footL: [0.15, 0, 0.5], footR: [-0.13, 0, -0.4],
    }) },
    { t: 0.6, e: 'io', p: H_IDLE },
  ] },

  // Deflect: snap the blade across the body to meet the incoming edge.
  Parry: { dur: 0.42, legs: 'loco', keys: [
    { t: 0, p: H_IDLE },
    { t: 0.05, e: 'out', p: H_GUARD },
    { t: 0.26, e: 'lin', p: H_GUARD },
    { t: 0.42, e: 'io', p: H_IDLE },
  ] },
  Guard: { loop: true, dur: 1.2, legs: 'loco', keys: [
    { t: 0, p: H_GUARD },
    { t: 0.6, p: P(H_GUARD, { chest: [5, 15, 0] }) },
  ] },
  // A clean deflect throws the hero's blade outward, then back to guard.
  Deflect: { dur: 0.34, legs: 'loco', keys: [
    { t: 0, p: H_GUARD },
    { t: 0.06, e: 'out', p: P(H_GUARD, { spine: [0, 18, 0], R: { h: [0.26, 0.12, 0.3], b: [0.7, 0.7, -0.1], pole: [-0.6, -0.5, -0.2] } }) },
    { t: 0.34, e: 'io', p: H_GUARD },
  ] },
  GuardHit: { dur: 0.36, legs: 'loco', keys: [
    { t: 0, p: H_GUARD },
    { t: 0.06, e: 'out', p: P(H_GUARD, { hip: [0, -0.1, -0.08], spine: [-8, 16, 0], chest: [-6, 18, 0], head: [8, 0, 0] }) },
    { t: 0.36, e: 'io', p: H_GUARD },
  ] },

  // Deathblow on a broken demon king: dash lunge, twist, then dramatic rising rip-slash.
  Riposte: { dur: 1.65, keys: [
    { t: 0, p: H_IDLE },
    { t: 0.22, e: 'out', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.24, -0.08], spine: [16, -18, 0], chest: [4, -22, 0], head: [-8, 22, 0],
      R: { h: [-0.14, -0.14, -0.14], b: [0.06, 0.14, 0.98], pole: [-0.8, -0.5, -0.4] },
      footL: [0.16, 0, 0.2], footR: [-0.14, 0, -0.28],
    }) },
    { t: 0.34, e: 'whip', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.22, 0.2], spine: [22, 8, 0], chest: [8, 8, 0], head: [-12, -4, 0],
      R: { h: [0.14, 0.04, 0.56], b: [0.02, 0.08, 1], pole: [-0.8, -0.6, 0] },
      footL: [0.16, 0, 0.48], footR: [-0.14, 0, -0.34],
    }) },
    { t: 0.76, e: 'io', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.26, 0.18], spine: [26, 16, 4], chest: [10, 18, 6], head: [-14, -14, 0],
      R: { h: [0.2, -0.06, 0.52], b: [0.12, -0.12, 0.98], pole: [-0.8, -0.6, 0] },
      footL: [0.16, 0, 0.48], footR: [-0.14, 0, -0.34],
    }) },
    { t: 0.94, e: 'in', p: P(H_IDLE, {
      lh: 1, hip: [0, -0.22, 0.06], spine: [18, 22, 0], chest: [8, 24, 0], head: [-10, -18, 0],
      R: { h: [0.24, -0.14, 0.38], b: [0.25, -0.22, 0.94], pole: [-0.8, -0.6, 0] },
      footL: [0.16, 0, 0.36], footR: [-0.14, 0, -0.32],
    }) },
    { t: 1.08, e: 'whip', p: P(H_IDLE, {
      lh: 0, hip: [0, -0.08, -0.04], spine: [-8, -32, 0], chest: [-6, -38, 0], head: [6, 32, 0],
      R: { h: [-0.36, 0.26, 0.16], b: [-0.68, 0.62, -0.38], pole: [-0.35, -0.85, -0.2] },
      L: { h: [0.22, -0.28, 0.22], pole: [0.6, -0.4, -0.5] },
      footL: [0.16, 0, 0.28], footR: [-0.14, 0, -0.32],
    }) },
    { t: 1.28, e: 'settle', p: P(H_IDLE, {
      lh: 0, hip: [0, -0.1, -0.04], spine: [-6, -30, 0], chest: [-4, -34, 0], head: [4, 28, 0],
      R: { h: [-0.34, 0.22, 0.16], b: [-0.66, 0.56, -0.49], pole: [-0.35, -0.85, -0.2] },
      L: { h: [0.18, -0.34, 0.18], pole: [0.6, -0.4, -0.5] },
      footL: [0.16, 0, 0.26], footR: [-0.14, 0, -0.3],
    }) },
    { t: 1.65, e: 'io', p: H_IDLE },
  ] },

  Hit: { dur: 0.46, keys: [
    { t: 0, p: H_IDLE },
    { t: 0.07, e: 'out', p: P(H_IDLE, { hip: [0, -0.1, -0.06], spine: [-16, -10, 0], chest: [-10, -8, 6], head: [16, 10, 0], L: { h: [0.2, -0.2, 0.15] } }) },
    { t: 0.46, e: 'io', p: H_IDLE },
  ] },
  // Heavy blows put the hero on one knee for a moment.
  Knockdown: { dur: 1.25, keys: [
    { t: 0, p: H_IDLE },
    { t: 0.12, e: 'out', p: P(H_IDLE, { hip: [0, -0.16, -0.1], spine: [-22, 0, 0], chest: [-12, 0, 0], head: [22, 0, 0], footL: [0.14, 0.1, 0.0], footR: [-0.12, 0, -0.2] }) },
    { t: 0.38, e: 'io', p: P(H_IDLE, {
      hip: [0, -0.48, 0], spine: [26, 0, 0], chest: [10, 0, 0], head: [-6, 0, 0],
      R: { h: [0.12, -0.5, 0.25], b: [0, -1, 0.3] }, L: { h: [0.1, -0.38, 0.3] },
      footL: [0.14, 0, 0.3], footR: [-0.12, 0, -0.48, 40],
    }) },
    { t: 0.85, e: 'lin', p: P(H_IDLE, {
      hip: [0, -0.46, 0], spine: [24, 0, 0], chest: [8, 0, 0], head: [-10, 0, 0],
      R: { h: [0.12, -0.5, 0.25], b: [0, -1, 0.3] }, L: { h: [0.1, -0.38, 0.3] },
      footL: [0.14, 0, 0.3], footR: [-0.12, 0, -0.48, 40],
    }) },
    { t: 1.25, e: 'io', p: H_IDLE },
  ] },
  // Natural forward crumple / face-plant death: stagger -> drop to both knees -> collapse flat onto stones.
  // Uses hips pitch (spin: 0) so foot IK stays in world ground coordinates (zero upside-down floating legs!).
  Death: { dur: 2.4, keys: [
    { t: 0, p: H_IDLE },
    // 1) Hit recoil & knees buckle forward.
    { t: 0.18, e: 'out', p: P(H_IDLE, {
      hip: [0, -0.14, -0.04], hips: [8, 0, 0], spine: [16, 0, 0], chest: [10, 0, 0], head: [14, 0, 0],
      R: { h: [-0.02, -0.36, 0.22], b: [-0.18, 0.18, 0.96] }, L: { h: [0.12, -0.32, 0.20] },
      footL: [0.15, 0, 0.08], footR: [-0.14, 0, -0.14],
    }) },
    // 2) Collapse onto both knees, torso slumping heavily forward.
    { t: 0.46, e: 'in', p: P(H_IDLE, {
      hip: [0, -0.44, 0.02], hips: [16, 0, 0], spine: [26, 0, 0], chest: [16, 0, 0], head: [18, 0, 0],
      R: { h: [-0.14, -0.34, 0.20], b: [-0.45, 0.48, 0.75] }, L: { h: [0.14, -0.26, 0.28] },
      footL: [0.16, 0.02, -0.22, 62], footR: [-0.16, 0.02, -0.24, 64],
    }) },
    // 3) Strength gives out — pitching forward toward the stones.
    { t: 0.72, e: 'in', p: P(H_IDLE, {
      hip: [0, -0.62, 0.08], hips: [56, 0, 0], spine: [14, 0, 0], chest: [8, 0, 0], head: [-10, 16, 0],
      R: { h: [-0.22, -0.12, 0.20], b: [-0.65, 0.70, 0.28] }, L: { h: [0.22, 0.06, 0.22] },
      footL: [0.16, 0.04, -0.58, 78], footR: [-0.16, 0.04, -0.60, 80],
    }) },
    // 4) Heavy face-plant flat onto the stone floor (legs stretched flat behind, sword resting flat alongside).
    { t: 0.96, e: 'out', p: P(H_IDLE, {
      hip: [0, -0.75, 0.14], hips: [88, 0, 0], spine: [2, 0, 0], chest: [2, 0, 0], head: [-8, 28, 0],
      R: { h: [-0.24, 0.18, -0.02], b: [-0.36, 0.93, -0.04] }, L: { h: [0.24, 0.22, -0.02] },
      footL: [0.16, 0.05, -0.68, 86], footR: [-0.16, 0.05, -0.70, 86],
    }) },
    // 5) Small motionless settle before dissolving into light.
    { t: 2.4, e: 'lin', p: P(H_IDLE, {
      hip: [0, -0.75, 0.14], hips: [88, 0, 0], spine: [2, 0, 0], chest: [2, 0, 0], head: [-8, 32, 0],
      R: { h: [-0.26, 0.20, -0.02], b: [-0.38, 0.92, -0.04] }, L: { h: [0.26, 0.24, -0.02] },
      footL: [0.16, 0.05, -0.68, 86], footR: [-0.16, 0.05, -0.70, 86],
    }) },
  ] },
};

// ------------------------------------------------------------------ demon king (3.4 m)

// Long legs and a short, V-shaped torso: height comes from the legs, mass from the
// shoulders.
export const BOSS_SPEC = {
  hipH: 1.82, hipW: 0.19, spine: 0.33, chest: 0.56, neck: 0.15, head: 0.33,
  shoulderW: 0.5, shoulderY: 0.44, shoulderZ: -0.02, uArm: 0.6, fArm: 0.56, hand: 0.16,
  thigh: 0.9, shin: 0.85, ankle: 0.1,
};

const B_STANCE = { footL: [0.3, 0, 0.22], footR: [-0.28, 0, -0.26] };

const B_IDLE = {
  ...B_STANCE,
  hip: [0, -0.1, 0],
  spine: [8, 8, 0],
  chest: [8, 6, 0],
  neck: [6, -6, 0],
  head: [8, -6, 0],
  // Sword arm hangs nearly straight, the wrist only tipped the way a real wrist tips
  // under weight (~40 deg), so the blade runs down and forward and the point rests on
  // the floor. Grip perpendicular-ish to the forearm, like a fist actually holds it.
  R: { h: [-0.1, -1.08, 0.02], b: [-0.2, -0.6, 0.77], pole: [-0.5, -0.2, -0.85] },
  L: { h: [0.1, -1.0, 0.08], pole: [0.6, -0.3, -0.7] },
};

const B_RAISED = (o = {}) => P(B_IDLE, {
  lh: 1, hip: [0, -0.12, -0.04], spine: [-10, -6, 0], chest: [-8, -14, 0], head: [10, 12, 0],
  R: { h: [0.2, 0.42, -0.08], b: [-0.08, 0.62, -0.78], pole: [-0.9, 0.2, 0.1] },
  footL: [0.3, 0, 0.32], footR: [-0.28, 0, -0.34],
  ...o,
});

const B_SLAM = (o = {}) => P(B_IDLE, {
  lh: 1, hip: [0, -0.42, 0.18], spine: [34, 0, 0], chest: [14, 0, 0], head: [-18, 0, 0],
  R: { h: [0.26, -0.48, 0.66], b: [0.04, -0.55, 0.84], pole: [-0.9, -0.3, 0] },
  footL: [0.3, 0, 0.62], footR: [-0.28, 0, -0.4],
  ...o,
});

const B_KNEEL = {
  hip: [0, -0.9, 0], spine: [26, 0, 0], chest: [12, 0, 0], neck: [10, 0, 0], head: [22, 0, 0],
  R: { h: [0.36, -0.62, 0.62], b: [0.02, -1, 0.12], pole: [-0.9, -0.2, -0.3] },
  L: { h: [0.08, -0.62, 0.42], pole: [0.8, -0.2, -0.4] },
  footL: [0.3, 0, 0.5], footR: [-0.28, 0, -0.72, 50],
};

export const BOSS_STANCE = { L: B_STANCE.footL, R: B_STANCE.footR };

export const BOSS_GAIT = {
  stanceW: 0.26, stride: 1.5, lift: 0.18, bob: 0.06, sink: 0.05,
  swing: 10, twist: 6, lean: 6, walkSpeed: 2.2,
};

export const BOSS_CLIPS = {
  Idle: { loop: true, dur: 3.2, legs: 'loco', keys: [
    { t: 0, p: B_IDLE },
    { t: 1.6, p: P(B_IDLE, { chest: [10, 5, 0], R: { h: [-0.1, -1.07, 0.04], b: [-0.2, -0.58, 0.79], pole: [-0.5, -0.2, -0.85] } }) },
  ] },

  // 1) three-hit chain: delayed overhead slam -> wide sweep -> spin
  Combo: { dur: 3.3, keys: [
    { t: 0, p: B_IDLE },
    { t: 0.55, e: 'out', p: B_RAISED() },
    // the hold: the blade hangs up there while the player's thumb twitches
    { t: 1.05, e: 'io', p: B_RAISED({ R: { h: [0.22, 0.5, -0.14], b: [-0.04, 0.82, -0.58], pole: [-0.9, 0.3, 0.1] }, spine: [-14, -6, 0] }) },
    { t: 1.17, e: 'whip', p: B_SLAM() },
    { t: 1.42, e: 'lin', p: B_SLAM({ hip: [0, -0.38, 0.18], spine: [30, 0, 0] }) },
    { t: 1.7, e: 'out', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.24, 0.1], spine: [16, 30, 0], chest: [8, 34, 0], head: [-6, -40, 0],
      R: { h: [0.62, -0.28, 0.22], b: [0.92, -0.05, -0.38], pole: [-0.2, -0.9, -0.3] },
      footL: [0.3, 0, 0.5], footR: [-0.28, 0, -0.36],
    }) },
    { t: 1.84, e: 'whip', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.3, 0.2], spine: [18, 0, 0], chest: [8, -6, 0], head: [-8, 0, 0],
      R: { h: [-0.06, -0.3, 0.88], b: [-0.55, -0.08, 0.83], pole: [-0.3, -1, 0] },
      footL: [0.3, 0, 0.62], footR: [-0.28, 0, -0.3],
    }) },
    { t: 1.95, e: 'settle', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.32, 0.2], spine: [18, -34, 0], chest: [8, -40, 0], head: [-8, 40, 0],
      R: { h: [-0.66, -0.32, 0.22], b: [-0.92, -0.1, -0.35], pole: [-0.2, -0.9, 0.3] },
      footL: [0.3, 0, 0.62], footR: [-0.28, 0, -0.3],
    }) },
    { t: 2.32, e: 'out', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.4, 0.1], spine: [22, -40, 0], chest: [10, -46, 0], head: [-10, 50, 0],
      R: { h: [-0.6, -0.4, -0.2], b: [-0.5, -0.12, -0.85], pole: [-0.2, -0.9, -0.3] },
      footL: [0.32, 0, 0.4], footR: [-0.3, 0, -0.4],
    }) },
    { t: 2.44, e: 'in', p: P(B_IDLE, {
      yaw: 100, lh: 1, hip: [0, -0.36, 0.14], spine: [16, 0, 0], chest: [6, 0, 0], head: [-8, 0, 0],
      R: { h: [-0.66, -0.24, 0.5], b: [-0.88, -0.08, 0.46], pole: [-0.2, -1, 0] },
      footL: [0.3, 0.12, 0.2], footR: [-0.28, 0.06, -0.2],
    }) },
    { t: 2.58, e: 'lin', p: P(B_IDLE, {
      yaw: 250, lh: 1, hip: [0, -0.34, 0.14], spine: [16, 0, 0], chest: [6, 0, 0], head: [-8, 0, 0],
      R: { h: [-0.68, -0.24, 0.48], b: [-0.88, -0.08, 0.44], pole: [-0.2, -1, 0] },
      footL: [0.3, 0.06, 0.2], footR: [-0.28, 0.12, -0.2],
    }) },
    { t: 2.72, e: 'settle', p: P(B_IDLE, {
      yaw: 360, lh: 1, hip: [0, -0.4, 0.16], spine: [20, 30, 0], chest: [8, 34, 0], head: [-8, -30, 0],
      R: { h: [0.6, -0.36, 0.3], b: [0.9, -0.15, -0.3], pole: [-0.2, -0.9, 0.3] },
      footL: [0.32, 0, 0.5], footR: [-0.3, 0, -0.36],
    }) },
    { t: 3.3, e: 'io', p: P(B_IDLE, { yaw: 360 }) },
  ] },

  // 2) charged lunge thrust
  Thrust: { dur: 2.3, keys: [
    { t: 0, p: B_IDLE },
    { t: 0.6, e: 'out', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.4, -0.12], spine: [22, -34, 0], chest: [10, -30, 0], head: [-14, 46, 0],
      R: { h: [-0.12, -0.42, -0.36], bw: [0.02, 0.0, 1], pole: [-0.6, -0.5, -0.7] },
      footL: [0.32, 0, 0.42], footR: [-0.3, 0, -0.56],
    }) },
    { t: 0.95, e: 'io', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.44, -0.16], spine: [24, -38, 0], chest: [10, -32, 0], head: [-16, 50, 0],
      R: { h: [-0.14, -0.42, -0.42], bw: [0.02, 0.0, 1], pole: [-0.6, -0.5, -0.7] },
      footL: [0.32, 0, 0.42], footR: [-0.3, 0, -0.56],
    }) },
    { t: 1.08, e: 'whip', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.36, 0.3], spine: [30, 6, 0], chest: [10, 8, 0], head: [-22, -8, 0],
      R: { h: [0.06, -0.16, 0.96], bw: [0.0, -0.1, 1], pole: [-0.8, -0.6, 0] },
      footL: [0.32, 0, 0.95], footR: [-0.3, 0, -0.5],
    }) },
    { t: 1.45, e: 'lin', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.36, 0.3], spine: [30, 6, 0], chest: [10, 8, 0], head: [-22, -8, 0],
      R: { h: [0.06, -0.18, 0.94], bw: [0.0, -0.12, 1], pole: [-0.8, -0.6, 0] },
      footL: [0.32, 0, 0.95], footR: [-0.3, 0, -0.5],
    }) },
    { t: 2.3, e: 'io', p: B_IDLE },
  ] },

  // 3) leap and crash down (gameplay flies the root; this only poses the body)
  Leap: { dur: 2.7, keys: [
    { t: 0, p: B_IDLE },
    { t: 0.5, e: 'out', p: B_RAISED({ hip: [0, -0.5, 0], spine: [24, 0, 0], chest: [4, 0, 0], head: [-10, 0, 0], footL: [0.32, 0, 0.3], footR: [-0.3, 0, -0.3] }) },
    { t: 0.75, e: 'out', p: B_RAISED({ hip: [0, 0.05, 0], spine: [-16, 0, 0], footL: [0.28, 0.3, 0.1, -30], footR: [-0.26, 0.2, -0.3, -30] }) },
    { t: 1.3, e: 'io', p: B_RAISED({ hip: [0, 0.0, 0], spine: [-20, 0, 0], R: { h: [0.2, 0.55, -0.16], b: [-0.04, 0.85, -0.52], pole: [-0.9, 0.3, 0.1] }, footL: [0.3, 0.55, 0.3, 20], footR: [-0.28, 0.42, -0.1, 20] }) },
    { t: 1.42, e: 'whip', p: B_SLAM({ hip: [0, -0.62, 0.1], spine: [40, 0, 0], footL: [0.36, 0, 0.5], footR: [-0.34, 0, -0.5] }) },
    { t: 1.95, e: 'lin', p: B_SLAM({ hip: [0, -0.58, 0.1], spine: [36, 0, 0], footL: [0.36, 0, 0.5], footR: [-0.34, 0, -0.5] }) },
    { t: 2.7, e: 'io', p: B_IDLE },
  ] },

  // 4) two dark crescents: a flat one, then a vertical one
  Wave: { dur: 2.3, keys: [
    { t: 0, p: B_IDLE },
    { t: 0.45, e: 'out', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.2, 0], spine: [6, -40, 0], chest: [-4, -40, 0], head: [-4, 50, 0],
      R: { h: [-0.5, 0.25, -0.24], b: [-0.6, 0.35, -0.72], pole: [-0.4, -0.6, -0.6] },
    }) },
    { t: 0.6, e: 'whip', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.3, 0.12], spine: [14, 34, 0], chest: [6, 36, 0], head: [-8, -30, 0],
      R: { h: [0.56, -0.12, 0.48], b: [0.82, -0.02, 0.56], pole: [-0.3, -1, 0.2] },
      footL: [0.3, 0, 0.42], footR: [-0.28, 0, -0.32],
    }) },
    { t: 1.02, e: 'out', p: B_RAISED({ spine: [-14, 0, 0], chest: [-8, 0, 0] }) },
    { t: 1.15, e: 'whip', p: B_SLAM({ hip: [0, -0.36, 0.16] }) },
    { t: 1.5, e: 'lin', p: B_SLAM({ hip: [0, -0.34, 0.16] }) },
    { t: 2.3, e: 'io', p: B_IDLE },
  ] },

  // 5) blade driven into the floor, runes bloom and burst
  RuneSlam: { dur: 2.9, keys: [
    { t: 0, p: B_IDLE },
    { t: 0.62, e: 'out', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.06, 0], spine: [-8, 0, 0], chest: [-6, 0, 0], head: [6, 0, 0],
      R: { h: [0.18, 0.3, 0.5], b: [0.0, -1, 0.12], pole: [-0.9, 0.1, -0.3] },
    }) },
    { t: 0.76, e: 'whip', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.62, 0.1], spine: [30, 0, 0], chest: [12, 0, 0], head: [-6, 0, 0],
      R: { h: [0.18, -0.48, 0.66], b: [0.0, -1, 0.06], pole: [-0.9, -0.1, -0.3] },
      footL: [0.32, 0, 0.5], footR: [-0.3, 0, -0.5],
    }) },
    { t: 1.95, e: 'lin', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.6, 0.1], spine: [28, 0, 0], chest: [10, 0, 0], head: [-14, 0, 0],
      R: { h: [0.18, -0.48, 0.66], b: [0.0, -1, 0.06], pole: [-0.9, -0.1, -0.3] },
      footL: [0.32, 0, 0.5], footR: [-0.3, 0, -0.5],
    }) },
    { t: 2.25, e: 'out', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.2, 0.04], spine: [6, 0, 0],
      R: { h: [0.18, 0.1, 0.55], b: [0.0, -0.9, 0.3], pole: [-0.9, -0.1, -0.3] },
    }) },
    { t: 2.9, e: 'io', p: B_IDLE },
  ] },

  // 6) shadow-step blink slash (planned from phase 1, parryable)
  BlinkSlash: { dur: 2.35, keys: [
    { t: 0, p: B_IDLE },
    // Crouch low and coil the greatsword back right in a iai-style stance.
    { t: 0.42, e: 'out', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.48, -0.14], spine: [24, -46, 0], chest: [12, -48, 0], head: [-14, 62, 0],
      R: { h: [-0.52, -0.52, -0.34], b: [-0.46, -0.06, -0.88], pole: [-0.3, -0.8, -0.5] },
      footL: [0.34, 0, 0.44], footR: [-0.32, 0, -0.52],
    }) },
    // Compressed vanish hold (gameplay blinks behind/beside the player here).
    { t: 0.66, e: 'lin', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.56, -0.22], spine: [28, -52, 0], chest: [14, -54, 0], head: [-16, 68, 0],
      R: { h: [-0.56, -0.56, -0.38], b: [-0.44, -0.04, -0.9], pole: [-0.3, -0.8, -0.5] },
      footL: [0.34, 0, 0.46], footR: [-0.32, 0, -0.54],
    }) },
    // Reappear + red glint beat before snapping across.
    { t: 0.9, e: 'io', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.5, -0.16], spine: [24, -48, 0], chest: [12, -50, 0], head: [-14, 66, 0],
      R: { h: [-0.54, -0.48, -0.32], b: [-0.48, -0.04, -0.88], pole: [-0.3, -0.8, -0.5] },
      footL: [0.34, 0, 0.46], footR: [-0.32, 0, -0.52],
    }) },
    // Mid-arc cleave directly through the front.
    { t: 1.0, e: 'whip', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.36, 0.24], spine: [18, 4, 0], chest: [10, 8, 0], head: [-10, -4, 0],
      R: { h: [-0.04, -0.26, 0.94], b: [0.22, -0.04, 0.97], pole: [-0.3, -1, 0] },
      footL: [0.34, 0, 0.84], footR: [-0.3, 0, -0.36],
    }) },
    // Follow-through wide horizontal slash to the left.
    { t: 1.12, e: 'settle', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.34, 0.34], spine: [18, 44, 0], chest: [10, 48, 0], head: [-8, -38, 0],
      R: { h: [0.68, -0.26, 0.24], b: [0.94, -0.06, -0.32], pole: [-0.2, -0.9, 0.3] },
      footL: [0.34, 0, 0.88], footR: [-0.3, 0, -0.34],
    }) },
    { t: 1.68, e: 'lin', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.32, 0.3], spine: [16, 40, 0], chest: [8, 44, 0], head: [-6, -34, 0],
      R: { h: [0.64, -0.3, 0.22], b: [0.92, -0.08, -0.36], pole: [-0.2, -0.9, 0.3] },
      footL: [0.34, 0, 0.84], footR: [-0.3, 0, -0.34],
    }) },
    { t: 2.35, e: 'io', p: B_IDLE },
  ] },

  // 7) floor-scraping flame sweep (planned from phase 2, flame fan unparryable)
  DragSweep: { dur: 2.95, keys: [
    { t: 0, p: B_IDLE },
    // Bury the edge into the flagstones on the right rear.
    { t: 0.55, e: 'out', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.44, -0.08], spine: [28, -44, 0], chest: [16, -46, 0], head: [-12, 54, 0],
      R: { h: [-0.46, -0.78, -0.22], b: [-0.55, -0.58, -0.60], pole: [-0.4, -0.7, -0.6] },
      footL: [0.34, 0, 0.42], footR: [-0.32, 0, -0.48],
    }) },
    // Drag the blade heavily forward along the stones, sparking fire.
    { t: 0.85, e: 'in', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.48, 0.06], spine: [30, -20, 0], chest: [16, -22, 0], head: [-14, 28, 0],
      R: { h: [-0.42, -0.82, 0.2], b: [-0.52, -0.48, 0.7], pole: [-0.4, -0.8, -0.4] },
      footL: [0.34, 0, 0.56], footR: [-0.32, 0, -0.4],
    }) },
    { t: 1.06, e: 'lin', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.46, 0.16], spine: [26, 6, 0], chest: [14, 8, 0], head: [-12, -4, 0],
      R: { h: [-0.24, -0.78, 0.56], b: [-0.26, -0.42, 0.87], pole: [-0.4, -0.85, -0.2] },
      footL: [0.34, 0, 0.68], footR: [-0.32, 0, -0.34],
    }) },
    // Violent upward rip that hurls a wide fan of flames forward.
    { t: 1.24, e: 'whip', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.18, 0.28], spine: [-12, 42, 0], chest: [-10, 48, 0], head: [-14, -34, 0],
      R: { h: [0.56, 0.28, 0.36], b: [0.74, 0.58, 0.34], pole: [-0.2, -0.8, 0.5] },
      footL: [0.34, 0, 0.82], footR: [-0.3, 0, -0.3],
    }) },
    { t: 1.44, e: 'settle', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.2, 0.24], spine: [-8, 46, 0], chest: [-6, 50, 0], head: [-10, -38, 0],
      R: { h: [0.62, 0.32, 0.26], b: [0.78, 0.52, 0.34], pole: [-0.2, -0.8, 0.5] },
      footL: [0.34, 0, 0.78], footR: [-0.3, 0, -0.3],
    }) },
    { t: 2.05, e: 'lin', p: P(B_IDLE, {
      lh: 1, hip: [0, -0.22, 0.2], spine: [-4, 38, 0], chest: [-2, 40, 0], head: [-6, -32, 0],
      R: { h: [0.56, 0.22, 0.28], b: [0.76, 0.44, 0.46], pole: [-0.2, -0.8, 0.5] },
      footL: [0.34, 0, 0.72], footR: [-0.3, 0, -0.32],
    }) },
    { t: 2.95, e: 'io', p: B_IDLE },
  ] },

  // Phase 2 transition
  Roar: { dur: 2.7, keys: [
    { t: 0, p: B_IDLE },
    { t: 0.55, e: 'out', p: P(B_IDLE, {
      hip: [0, -0.3, 0], spine: [32, 0, 0], chest: [18, 0, 0], neck: [10, 0, 0], head: [16, 0, 0],
      R: { h: [0.2, -0.7, 0.5], b: [0.0, -1, 0.15] }, L: { h: [0.0, -0.55, 0.3] },
    }) },
    { t: 0.75, e: 'whip', p: P(B_IDLE, {
      hip: [0, -0.06, -0.04], spine: [-24, 0, 0], chest: [-16, 0, 0], neck: [-14, 0, 0], head: [-26, 0, 0],
      R: { h: [-0.5, -0.4, 0.2], b: [-0.3, -0.9, 0.3], pole: [-0.9, 0, -0.2] },
      L: { h: [0.62, -0.05, 0.22], pole: [0.4, -0.8, -0.3] },
      footL: [0.34, 0, 0.3], footR: [-0.32, 0, -0.32],
    }) },
    { t: 2.0, e: 'lin', p: P(B_IDLE, {
      hip: [0, -0.08, -0.04], spine: [-22, 0, 0], chest: [-14, 0, 0], neck: [-12, 0, 0], head: [-22, 0, 0],
      R: { h: [-0.5, -0.42, 0.2], b: [-0.3, -0.9, 0.3], pole: [-0.9, 0, -0.2] },
      L: { h: [0.6, -0.08, 0.2], pole: [0.4, -0.8, -0.3] },
      footL: [0.34, 0, 0.3], footR: [-0.32, 0, -0.32],
    }) },
    { t: 2.7, e: 'io', p: B_IDLE },
  ] },

  Stagger: { dur: 3.4, keys: [
    { t: 0, p: B_IDLE },
    { t: 0.16, e: 'out', p: P(B_IDLE, { hip: [0, -0.2, -0.2], spine: [-18, 10, 0], chest: [-12, 10, 0], head: [16, 0, 0] }) },
    { t: 0.55, e: 'back', p: B_KNEEL },
    { t: 3.0, e: 'lin', p: P(B_KNEEL, { spine: [24, 0, 0], head: [18, 0, 0] }) },
    { t: 3.4, e: 'io', p: B_IDLE },
  ] },

  Riposted: { dur: 2.1, keys: [
    { t: 0, p: B_KNEEL },
    { t: 0.34, e: 'lin', p: B_KNEEL },
    { t: 0.42, e: 'out', p: P(B_KNEEL, { spine: [6, 0, 0], chest: [-14, 0, 0], neck: [-10, 0, 0], head: [-26, 0, 0], L: { h: [0.1, -0.2, 0.35] } }) },
    { t: 1.0, e: 'lin', p: P(B_KNEEL, { spine: [8, 0, 0], chest: [-12, 0, 0], head: [-20, 0, 0], L: { h: [0.1, -0.22, 0.36] } }) },
    { t: 1.18, e: 'out', p: P(B_KNEEL, { spine: [36, 0, 0], chest: [16, 0, 0], head: [26, 0, 0] }) },
    { t: 2.1, e: 'io', p: B_IDLE },
  ] },

  Death: { dur: 4.2, keys: [
    { t: 0, p: B_IDLE },
    { t: 0.24, e: 'out', p: P(B_IDLE, { hip: [0, -0.2, -0.18], spine: [-18, 0, 0], chest: [-14, 0, 0], head: [18, 0, 0] }) },
    // Drops onto one knee.
    { t: 1.15, e: 'back', p: B_KNEEL },
    // Slowly lowers the greatsword flat onto the arena floor in front of him, head bowed.
    { t: 2.5, e: 'io', p: P(B_KNEEL, { hip: [0, -0.92, 0], spine: [32, 0, 0], chest: [14, 0, 0], neck: [10, 0, 0], head: [28, 0, 0],
      R: { h: [-0.42, -0.82, 0.42], b: [-0.22, -0.12, 0.96], pole: [-0.85, -0.25, -0.2] },
      L: { h: [0.24, -0.58, 0.48], pole: [0.8, -0.2, -0.3] } }) },
    { t: 4.2, e: 'lin', p: P(B_KNEEL, { hip: [0, -0.94, 0], spine: [36, 0, 0], chest: [16, 0, 0], neck: [12, 0, 0], head: [32, 0, 0],
      R: { h: [-0.44, -0.88, 0.46], b: [-0.24, -0.05, 0.97], pole: [-0.85, -0.25, -0.2] },
      L: { h: [0.26, -0.60, 0.48], pole: [0.8, -0.2, -0.3] } }) },
  ] },

  // Rising from the kneel for the intro.
  Intro: { dur: 4.2, keys: [
    { t: 0, p: P(B_KNEEL, { head: [34, 0, 0] }) },
    { t: 1.4, e: 'lin', p: P(B_KNEEL, { head: [30, 0, 0] }) },
    { t: 1.75, e: 'out', p: P(B_KNEEL, { head: [-14, 0, 0], neck: [-6, 0, 0] }) },
    { t: 2.7, e: 'io', p: P(B_IDLE, { hip: [0, -0.05, 0], spine: [-6, 0, 0], chest: [-4, 0, 0], head: [-4, 0, 0],
      R: { h: [0.3, -0.3, 0.55], b: [0.0, -0.85, 0.5], pole: [-0.9, -0.2, -0.3] } }) },
    { t: 3.3, e: 'whip', p: P(B_IDLE, { spine: [8, -10, 0], chest: [6, -20, 0],
      R: { h: [-0.62, -0.5, 0.2], b: [-0.85, -0.45, 0.25], pole: [-0.3, -0.9, -0.2] } }) },
    { t: 4.2, e: 'io', p: B_IDLE },
  ] },
};

// Viewer-lab motion pass (only active with ?view=1 and without &lab=0).
// Fixes weapon self-clipping, left-hand overextension, and kneeling pelvis intersection;
// adds foot lifts/plants, deeper torso coil, sequential whip, and a blade-draw/drag Intro.
const B_IDLE_LAB = {
  ...B_STANCE,
  hip: [0, -0.1, 0],
  spine: [8, 8, 0],
  chest: [8, 6, 0],
  neck: [6, -6, 0],
  head: [8, -6, 0],
  R: { h: [-0.14, -0.96, 0.08], b: [-0.22, -0.44, 0.87], pole: [-0.55, -0.25, -0.8] },
  L: { h: [0.1, -1.0, 0.08], pole: [0.6, -0.3, -0.7] },
};

const B_RAISED_LAB = (o = {}) => P(B_IDLE_LAB, {
  lh: 1, hip: [0, -0.12, -0.04], spine: [-10, -6, 0], chest: [-8, -14, 0], head: [10, 12, 0],
  R: { h: [0.22, 0.42, 0.04], b: [-0.08, 0.62, -0.78], pole: [-0.9, 0.2, 0.1] },
  footL: [0.3, 0, 0.32], footR: [-0.28, 0, -0.34],
  ...o,
});

const B_SLAM_LAB = (o = {}) => P(B_IDLE_LAB, {
  lh: 1, hip: [0, -0.42, 0.18], spine: [34, 0, 0], chest: [14, 0, 0], head: [-18, 0, 0],
  R: { h: [0.26, -0.48, 0.66], b: [0.04, -0.45, 0.89], pole: [-0.9, -0.3, 0] },
  footL: [0.3, 0, 0.62], footR: [-0.28, 0, -0.4],
  ...o,
});

const B_KNEEL_LAB = {
  hip: [0, -0.9, 0], spine: [24, 0, 0], chest: [10, 0, 0], neck: [10, 0, 0], head: [22, 0, 0],
  // Sword planted outside the right knee so the blade never cuts across the pelvis.
  R: { h: [-0.2, -0.52, 0.5], b: [-0.14, -0.82, 0.55], pole: [-0.85, -0.2, -0.3] },
  L: { h: [0.1, -0.62, 0.42], pole: [0.8, -0.2, -0.4] },
  footL: [0.3, 0, 0.5], footR: [-0.28, 0, -0.72, 50],
};

export const BOSS_CLIPS_LAB = {
  ...BOSS_CLIPS,

  Idle: { loop: true, dur: 3.6, legs: 'loco', keys: [
    { t: 0, p: P(B_IDLE_LAB, { head: [10, -10, -4], spine: [8, 9, 0], chest: [8, 6, 0] }) },
    { t: 1.2, e: 'io', p: P(B_IDLE_LAB, {
      hip: [0, -0.08, 0.01], spine: [6, 7, 0], chest: [11, 4, 0], neck: [5, -6, 0], head: [8, -9, -3],
      R: { h: [-0.14, -0.92, 0.11], b: [-0.2, -0.4, 0.89], pole: [-0.55, -0.25, -0.8] },
      L: { h: [0.11, -0.97, 0.1], pole: [0.6, -0.3, -0.7] },
    }) },
    { t: 2.4, e: 'io', p: P(B_IDLE_LAB, {
      hip: [0.02, -0.11, -0.01], spine: [9, 11, 1], chest: [9, 8, -1], neck: [7, -8, 0], head: [11, -12, -5],
      R: { h: [-0.15, -0.97, 0.07], b: [-0.24, -0.46, 0.85], pole: [-0.55, -0.25, -0.8] },
      L: { h: [0.09, -1.02, 0.07], pole: [0.6, -0.3, -0.7] },
    }) },
    { t: 3.6, e: 'io', p: P(B_IDLE_LAB, { head: [10, -10, -4], spine: [8, 9, 0], chest: [8, 6, 0] }) },
  ] },

  Combo: { dur: 3.3, keys: [
    { t: 0, p: B_IDLE_LAB },
    { t: 0.25, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.11, -0.02], spine: [-2, -4, 0], chest: [-2, -8, 0], head: [6, 8, 0],
      R: { h: [0.04, -0.15, 0.42], b: [-0.12, 0.45, 0.88], pole: [-0.85, -0.2, -0.2] },
      L: { h: [0.22, -0.3, 0.48], pole: [0.7, -0.5, -0.3] },
    }) },
    { t: 0.55, e: 'out', p: B_RAISED_LAB() },
    // Heavy pause at apex before gravity drops the blade.
    { t: 1.02, e: 'io', p: B_RAISED_LAB({ R: { h: [0.22, 0.52, -0.04], b: [-0.04, 0.84, -0.55], pole: [-0.9, 0.3, 0.1] }, spine: [-16, -8, 0], chest: [-10, -16, 0] }) },
    { t: 1.08, e: 'in', p: B_RAISED_LAB({
      hip: [0, -0.22, 0.06], spine: [-6, -4, 0], chest: [-4, -10, 0],
      R: { h: [0.24, 0.38, 0.18], b: [-0.02, 0.58, -0.81], pole: [-0.9, 0.2, 0.1] },
      footL: [0.3, 0.11, 0.48, -12], footR: [-0.28, 0, -0.36],
    }) },
    { t: 1.17, e: 'whip', p: B_SLAM_LAB({ hip: [0, -0.48, 0.2], spine: [35, 0, 0], chest: [15, 0, 0], footL: [0.3, 0, 0.62], footR: [-0.28, 0, -0.4] }) },
    // Impact compression overshoot.
    { t: 1.24, e: 'out', p: B_SLAM_LAB({ hip: [0, -0.51, 0.22], spine: [38, 0, 0], chest: [17, 0, 0], head: [-21, 0, 0] }) },
    { t: 1.44, e: 'settle', p: B_SLAM_LAB({ hip: [0, -0.38, 0.18], spine: [30, 0, 0] }) },
    // 2) coiled wide sweep with step lift (hand kept forward to clear torso & left arm).
    { t: 1.7, e: 'out', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.28, 0.1], spine: [18, 36, 0], chest: [10, 42, 0], head: [-6, -44, 0],
      R: { h: [0.58, -0.28, 0.46], b: [0.88, -0.05, 0.47], pole: [-0.2, -0.9, -0.3] },
      footL: [0.3, 0, 0.5], footR: [-0.28, 0, -0.36],
    }) },
    { t: 1.78, e: 'in', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.3, 0.14], spine: [18, 12, 0], chest: [9, 24, 0], head: [-8, -22, 0],
      R: { h: [0.42, -0.29, 0.66], b: [0.55, -0.06, 0.83], pole: [-0.25, -0.95, -0.1] },
      footL: [0.3, 0.09, 0.56, -8], footR: [-0.28, 0, -0.32],
    }) },
    { t: 1.84, e: 'whip', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.32, 0.2], spine: [18, -4, 0], chest: [8, -8, 0], head: [-8, 0, 0],
      R: { h: [-0.04, -0.3, 0.88], b: [-0.48, -0.08, 0.87], pole: [-0.3, -1, 0] },
      footL: [0.3, 0, 0.62], footR: [-0.28, 0, -0.3],
    }) },
    { t: 1.95, e: 'settle', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.34, 0.21], spine: [20, -34, 0], chest: [10, -40, 0], head: [-8, 40, 0],
      R: { h: [-0.26, -0.32, 0.54], b: [-0.88, -0.1, 0.46], pole: [-0.3, -0.9, 0.2] },
      footL: [0.3, 0, 0.62], footR: [-0.28, 0, -0.3],
    }) },
    // 3) stepping spin cleave (grip forward so left hand stays seated and pommel clears torso).
    { t: 2.32, e: 'out', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.44, 0.1], spine: [24, -40, 0], chest: [12, -46, 0], head: [-10, 48, 0],
      R: { h: [0.06, -0.34, 0.72], b: [-0.82, -0.08, 0.56], pole: [-0.3, -0.9, -0.2] },
      footL: [0.32, 0, 0.4], footR: [-0.3, 0, -0.4],
    }) },
    { t: 2.44, e: 'in', p: P(B_IDLE_LAB, {
      yaw: 100, lh: 1, hip: [0, -0.38, 0.14], spine: [18, 0, 0], chest: [7, 0, 0], head: [-8, 0, 0],
      R: { h: [-0.02, -0.26, 0.74], b: [-0.72, -0.08, 0.69], pole: [-0.25, -1, 0] },
      footL: [0.3, 0.14, 0.2], footR: [-0.28, 0.08, -0.2],
    }) },
    { t: 2.58, e: 'lin', p: P(B_IDLE_LAB, {
      yaw: 250, lh: 1, hip: [0, -0.35, 0.14], spine: [16, 0, 0], chest: [6, 0, 0], head: [-8, 0, 0],
      R: { h: [-0.04, -0.26, 0.74], b: [-0.72, -0.08, 0.69], pole: [-0.25, -1, 0] },
      footL: [0.3, 0.08, 0.2], footR: [-0.28, 0.14, -0.2],
    }) },
    { t: 2.72, e: 'settle', p: P(B_IDLE_LAB, {
      yaw: 360, lh: 1, hip: [0, -0.42, 0.16], spine: [22, 32, 0], chest: [9, 36, 0], head: [-8, -32, 0],
      R: { h: [0.56, -0.34, 0.46], b: [0.86, -0.1, 0.5], pole: [-0.2, -0.9, 0.3] },
      footL: [0.32, 0, 0.5], footR: [-0.3, 0, -0.36],
    }) },
    { t: 2.76, e: 'out', p: P(B_IDLE_LAB, {
      yaw: 360, lh: 1, hip: [0, -0.45, 0.18], spine: [24, 36, 0], chest: [11, 40, 0], head: [-10, -34, 0],
      R: { h: [0.58, -0.36, 0.44], b: [0.88, -0.12, 0.46], pole: [-0.2, -0.9, 0.3] },
      footL: [0.32, 0, 0.5], footR: [-0.3, 0, -0.36],
    }) },
    { t: 3.05, e: 'out', p: P(B_IDLE_LAB, {
      yaw: 360, lh: 0, hip: [0, -0.24, 0.08], spine: [14, 16, 0], chest: [10, 14, 0], head: [2, -14, 0],
      R: { h: [0.04, -0.62, 0.38], b: [-0.14, -0.35, 0.92], pole: [-0.65, -0.3, -0.6] },
    }) },
    { t: 3.3, e: 'io', p: P(B_IDLE_LAB, { yaw: 360 }) },
  ] },

  // Clean thrust: blade sweeps outside the right flank, never piercing the torso; left hand stays seated.
  Thrust: { dur: 2.3, keys: [
    { t: 0, p: B_IDLE_LAB },
    { t: 0.25, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.16, -0.02], spine: [12, -10, 0], chest: [6, -12, 0], head: [-4, 18, 0],
      R: { h: [-0.34, -0.52, 0.2], b: [-0.15, -0.2, 0.96], pole: [-0.85, -0.35, -0.4] },
      L: { h: [0.24, -0.42, 0.44], pole: [0.7, -0.5, -0.3] },
      footL: [0.32, 0, 0.34], footR: [-0.3, 0, -0.42],
    }) },
    { t: 0.6, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.38, -0.12], spine: [22, -24, 0], chest: [10, -22, 0], head: [-14, 42, 0],
      R: { h: [-0.38, -0.34, -0.02], bw: [0.04, 0.0, 1], pole: [-0.85, -0.35, -0.4] },
      L: { h: [0.24, -0.36, 0.46], pole: [0.7, -0.5, -0.3] },
      footL: [0.32, 0, 0.42], footR: [-0.3, 0, -0.56],
    }) },
    { t: 0.95, e: 'io', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.42, -0.16], spine: [24, -26, 0], chest: [10, -24, 0], head: [-16, 46, 0],
      R: { h: [-0.42, -0.34, -0.1], bw: [0.04, 0.0, 1], pole: [-0.85, -0.35, -0.4] },
      L: { h: [0.26, -0.32, 0.48], pole: [0.7, -0.5, -0.3] },
      footL: [0.32, 0, 0.42], footR: [-0.3, 0, -0.56],
    }) },
    { t: 1.03, e: 'in', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.38, 0.1], spine: [26, -8, 0], chest: [10, -6, 0], head: [-18, 12, 0],
      R: { h: [-0.14, -0.26, 0.56], bw: [0.02, -0.03, 1], pole: [-0.82, -0.48, -0.2] },
      L: { h: [0.22, -0.28, 0.56], pole: [0.7, -0.5, -0.3] },
      footL: [0.32, 0, 0.72], footR: [-0.3, 0, -0.52],
    }) },
    { t: 1.08, e: 'whip', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.36, 0.3], spine: [30, 6, 0], chest: [10, 8, 0], head: [-22, -8, 0],
      R: { h: [0.16, -0.18, 0.88], bw: [0.0, -0.06, 1], pole: [-0.8, -0.6, 0] },
      footL: [0.32, 0, 0.95], footR: [-0.3, 0, -0.5],
    }) },
    { t: 1.45, e: 'lin', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.36, 0.3], spine: [30, 6, 0], chest: [10, 8, 0], head: [-22, -8, 0],
      R: { h: [0.04, -0.2, 0.94], bw: [0.0, -0.08, 1], pole: [-0.8, -0.6, 0] },
      L: { h: [0.16, -0.26, 0.56], pole: [0.7, -0.5, -0.3] },
      footL: [0.32, 0, 0.95], footR: [-0.3, 0, -0.5],
    }) },
    { t: 1.88, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.2, 0.12], spine: [18, -2, 0], chest: [8, 0, 0], head: [-8, 0, 0],
      R: { h: [-0.3, -0.58, 0.32], b: [-0.14, -0.24, 0.96], pole: [-0.75, -0.3, -0.5] },
      footL: [0.3, 0, 0.48], footR: [-0.28, 0, -0.38],
    }) },
    { t: 2.3, e: 'io', p: B_IDLE_LAB },
  ] },

  Leap: { dur: 2.7, keys: [
    { t: 0, p: B_IDLE_LAB },
    { t: 0.25, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.28, 0], spine: [16, 0, 0], chest: [4, 0, 0], head: [-4, 0, 0],
      R: { h: [0.08, -0.08, 0.42], b: [-0.08, 0.52, 0.85], pole: [-0.9, 0.1, 0.1] },
      L: { h: [0.22, -0.25, 0.42], pole: [0.7, -0.5, -0.3] },
    }) },
    { t: 0.5, e: 'out', p: B_RAISED_LAB({ hip: [0, -0.5, 0], spine: [24, 0, 0], chest: [4, 0, 0], head: [-10, 0, 0], footL: [0.32, 0, 0.3], footR: [-0.3, 0, -0.3] }) },
    { t: 0.75, e: 'out', p: B_RAISED_LAB({ hip: [0, 0.05, 0], spine: [-16, 0, 0], footL: [0.28, 0.3, 0.1, -30], footR: [-0.26, 0.2, -0.3, -30] }) },
    { t: 1.3, e: 'io', p: B_RAISED_LAB({ hip: [0, 0.0, 0], spine: [-20, 0, 0], R: { h: [0.22, 0.55, -0.02], b: [-0.04, 0.85, -0.52], pole: [-0.9, 0.3, 0.1] }, footL: [0.3, 0.55, 0.3, 20], footR: [-0.28, 0.42, -0.1, 20] }) },
    { t: 1.42, e: 'whip', p: B_SLAM_LAB({ hip: [0, -0.62, 0.1], spine: [40, 0, 0], footL: [0.36, 0, 0.5], footR: [-0.34, 0, -0.5] }) },
    { t: 1.95, e: 'lin', p: B_SLAM_LAB({ hip: [0, -0.58, 0.1], spine: [36, 0, 0], footL: [0.36, 0, 0.5], footR: [-0.34, 0, -0.5] }) },
    { t: 2.35, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.28, 0.06], spine: [18, 0, 0], chest: [10, 0, 0],
      R: { h: [-0.02, -0.62, 0.4], b: [-0.12, -0.32, 0.94], pole: [-0.7, -0.3, -0.5] },
    }) },
    { t: 2.7, e: 'io', p: B_IDLE_LAB },
  ] },

  Wave: { dur: 2.3, keys: [
    { t: 0, p: B_IDLE_LAB },
    { t: 0.22, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.14, 0], spine: [6, -18, 0], chest: [2, -20, 0], head: [-2, 24, 0],
      R: { h: [-0.22, -0.2, 0.34], b: [-0.4, 0.35, 0.85], pole: [-0.65, -0.45, -0.5] },
      L: { h: [0.22, -0.3, 0.42], pole: [0.7, -0.5, -0.3] },
    }) },
    { t: 0.45, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.2, 0], spine: [6, -36, 0], chest: [-4, -36, 0], head: [-4, 46, 0],
      R: { h: [-0.34, 0.16, 0.18], b: [-0.68, 0.32, -0.66], pole: [-0.6, -0.5, -0.6] },
      L: { h: [0.26, -0.24, 0.46], pole: [0.7, -0.5, -0.3] },
    }) },
    { t: 0.6, e: 'whip', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.3, 0.12], spine: [14, 34, 0], chest: [6, 36, 0], head: [-8, -30, 0],
      R: { h: [0.54, -0.12, 0.5], b: [0.82, -0.02, 0.56], pole: [-0.3, -1, 0.2] },
      footL: [0.3, 0, 0.42], footR: [-0.28, 0, -0.32],
    }) },
    { t: 1.02, e: 'out', p: B_RAISED_LAB({ spine: [-14, 0, 0], chest: [-8, 0, 0] }) },
    { t: 1.15, e: 'whip', p: B_SLAM_LAB({ hip: [0, -0.36, 0.16] }) },
    { t: 1.5, e: 'lin', p: B_SLAM_LAB({ hip: [0, -0.34, 0.16] }) },
    { t: 1.92, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.2, 0.08], spine: [16, 0, 0], chest: [10, 0, 0],
      R: { h: [-0.02, -0.66, 0.36], b: [-0.14, -0.34, 0.93], pole: [-0.7, -0.3, -0.5] },
    }) },
    { t: 2.3, e: 'io', p: B_IDLE_LAB },
  ] },

  RuneSlam: { dur: 2.9, keys: [
    { t: 0, p: B_IDLE_LAB },
    { t: 0.28, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.1, 0], spine: [0, 0, 0], chest: [0, 0, 0],
      R: { h: [0.1, 0.0, 0.44], b: [-0.04, -0.3, 0.95], pole: [-0.85, -0.1, -0.2] },
      L: { h: [0.22, -0.25, 0.42], pole: [0.7, -0.5, -0.3] },
    }) },
    { t: 0.62, e: 'out', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.06, 0], spine: [-8, 0, 0], chest: [-6, 0, 0], head: [6, 0, 0],
      R: { h: [0.2, 0.32, 0.56], b: [0.0, -0.92, 0.38], pole: [-0.9, 0.1, -0.3] },
    }) },
    { t: 0.76, e: 'whip', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.62, 0.1], spine: [30, 0, 0], chest: [12, 0, 0], head: [-6, 0, 0],
      R: { h: [0.2, -0.46, 0.68], b: [0.0, -0.92, 0.38], pole: [-0.9, -0.1, -0.3] },
      footL: [0.32, 0, 0.5], footR: [-0.3, 0, -0.5],
    }) },
    { t: 1.95, e: 'lin', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.6, 0.1], spine: [28, 0, 0], chest: [10, 0, 0], head: [-14, 0, 0],
      R: { h: [0.2, -0.46, 0.68], b: [0.0, -0.92, 0.38], pole: [-0.9, -0.1, -0.3] },
      footL: [0.32, 0, 0.5], footR: [-0.3, 0, -0.5],
    }) },
    { t: 2.28, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.22, 0.04], spine: [8, 0, 0], chest: [6, 0, 0],
      R: { h: [-0.12, -0.05, 0.56], b: [-0.08, -0.6, 0.79], pole: [-0.85, -0.1, -0.3] },
    }) },
    { t: 2.6, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.14, 0.02], spine: [8, 4, 0], chest: [8, 4, 0],
      R: { h: [-0.2, -0.58, 0.3], b: [-0.18, -0.42, 0.89], pole: [-0.7, -0.2, -0.6] },
    }) },
    { t: 2.9, e: 'io', p: B_IDLE_LAB },
  ] },

  BlinkSlash: { dur: 2.35, keys: [
    { t: 0, p: B_IDLE_LAB },
    // One-handed low iai crouch: wrist stays natural and left hand balances forward.
    { t: 0.42, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.58, -0.2], spine: [30, -48, 0], chest: [15, -50, 0], head: [-16, 62, 0],
      R: { h: [-0.38, -0.58, -0.14], b: [-0.38, -0.2, -0.9], pole: [-0.75, -0.5, -0.4] },
      L: { h: [0.24, -0.42, 0.46], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0, 0.44], footR: [-0.32, 0, -0.54],
    }) },
    { t: 0.66, e: 'lin', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.62, -0.22], spine: [32, -52, 0], chest: [16, -54, 0], head: [-18, 66, 0],
      R: { h: [-0.42, -0.6, -0.18], b: [-0.4, -0.18, -0.9], pole: [-0.75, -0.5, -0.4] },
      L: { h: [0.24, -0.42, 0.46], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0, 0.46], footR: [-0.32, 0, -0.56],
    }) },
    { t: 0.9, e: 'io', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.56, -0.18], spine: [28, -46, 0], chest: [14, -48, 0], head: [-16, 64, 0],
      R: { h: [-0.38, -0.56, -0.12], b: [-0.42, -0.16, -0.89], pole: [-0.75, -0.5, -0.4] },
      L: { h: [0.24, -0.4, 0.48], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0, 0.46], footR: [-0.32, 0, -0.54],
    }) },
    // Forward stride lift before explosive snap.
    { t: 0.95, e: 'in', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.46, 0.04], spine: [22, -16, 0], chest: [12, -24, 0], head: [-12, 24, 0],
      R: { h: [-0.24, -0.44, 0.42], b: [-0.45, -0.1, 0.88], pole: [-0.65, -0.6, -0.35] },
      L: { h: [0.22, -0.36, 0.42], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0.12, 0.68, -10], footR: [-0.3, 0, -0.4],
    }) },
    { t: 0.99, e: 'lin', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.4, 0.2], spine: [19, 2, 0], chest: [11, 5, 0], head: [-11, 2, 0],
      R: { h: [-0.02, -0.3, 0.82], b: [0.1, -0.05, 0.99], pole: [-0.4, -0.95, -0.05] },
      L: { h: [0.16, -0.3, 0.56], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0.04, 0.84], footR: [-0.3, 0, -0.37],
    }) },
    { t: 1.0, e: 'whip', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.38, 0.26], spine: [18, 6, 0], chest: [10, 10, 0], head: [-10, -4, 0],
      R: { h: [0.18, -0.26, 0.82], b: [0.34, -0.04, 0.94], pole: [-0.4, -0.92, -0.05] },
      footL: [0.34, 0, 0.88], footR: [-0.3, 0, -0.36],
    }) },
    { t: 1.12, e: 'settle', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.34, 0.34], spine: [18, 42, 0], chest: [10, 46, 0], head: [-8, -36, 0],
      R: { h: [0.62, -0.26, 0.48], b: [0.88, -0.06, 0.47], pole: [-0.2, -0.9, 0.3] },
      footL: [0.34, 0, 0.88], footR: [-0.3, 0, -0.34],
    }) },
    { t: 1.19, e: 'out', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.36, 0.36], spine: [20, 46, 0], chest: [12, 50, 0], head: [-10, -40, 0],
      R: { h: [0.64, -0.28, 0.44], b: [0.9, -0.08, 0.43], pole: [-0.2, -0.9, 0.32] },
      footL: [0.34, 0, 0.88], footR: [-0.3, 0, -0.34],
    }) },
    { t: 1.68, e: 'lin', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.32, 0.3], spine: [16, 38, 0], chest: [8, 42, 0], head: [-6, -32, 0],
      R: { h: [0.58, -0.3, 0.46], b: [0.86, -0.08, 0.5], pole: [-0.2, -0.9, 0.3] },
      footL: [0.34, 0, 0.84], footR: [-0.3, 0, -0.34],
    }) },
    { t: 2.04, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.2, 0.14], spine: [12, 20, 0], chest: [8, 20, 0], head: [-2, -16, 0],
      R: { h: [0.06, -0.62, 0.4], b: [-0.14, -0.32, 0.93], pole: [-0.65, -0.3, -0.6] },
    }) },
    { t: 2.35, e: 'io', p: B_IDLE_LAB },
  ] },

  DragSweep: { dur: 2.95, keys: [
    { t: 0, p: B_IDLE_LAB },
    // One-handed floor scrape on the right side (natural wrist angle, zero left-arm stretch).
    { t: 0.55, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.5, -0.1], spine: [32, -48, 0], chest: [16, -50, 0], head: [-14, 54, 0],
      R: { h: [-0.38, -0.74, -0.06], b: [-0.46, -0.54, -0.7], pole: [-0.7, -0.5, -0.5] },
      L: { h: [0.22, -0.42, 0.44], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0, 0.42], footR: [-0.32, 0, -0.5],
    }) },
    { t: 0.85, e: 'in', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.52, 0.04], spine: [30, -24, 0], chest: [16, -26, 0], head: [-14, 30, 0],
      R: { h: [-0.36, -0.76, 0.28], b: [-0.48, -0.46, 0.74], pole: [-0.65, -0.6, -0.4] },
      L: { h: [0.22, -0.4, 0.44], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0, 0.54], footR: [-0.32, 0, -0.4],
    }) },
    { t: 0.96, e: 'lin', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.5, 0.1], spine: [28, -8, 0], chest: [16, -12, 0], head: [-12, 12, 0],
      R: { h: [-0.32, -0.75, 0.44], b: [-0.38, -0.42, 0.82], pole: [-0.6, -0.7, -0.3] },
      L: { h: [0.2, -0.38, 0.46], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0.1, 0.64, -8], footR: [-0.32, 0, -0.36],
    }) },
    { t: 1.06, e: 'lin', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.48, 0.16], spine: [26, 8, 0], chest: [14, 6, 0], head: [-12, -4, 0],
      R: { h: [-0.22, -0.72, 0.58], b: [-0.26, -0.34, 0.9], pole: [-0.65, -0.6, -0.4] },
      L: { h: [0.18, -0.38, 0.48], pole: [0.7, -0.5, -0.3] },
      footL: [0.34, 0, 0.68], footR: [-0.32, 0, -0.34],
    }) },
    // Two-handed upward rip launching the flame fan.
    { t: 1.24, e: 'whip', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.18, 0.28], spine: [-16, 44, 0], chest: [-14, 50, 0], head: [-14, -34, 0],
      R: { h: [0.58, 0.26, 0.48], b: [0.72, 0.56, 0.4], pole: [-0.2, -0.8, 0.5] },
      footL: [0.34, 0, 0.84], footR: [-0.3, 0, -0.3],
    }) },
    { t: 1.34, e: 'out', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.16, 0.26], spine: [-19, 48, 0], chest: [-16, 54, 0], head: [-16, -38, 0],
      R: { h: [0.62, 0.32, 0.44], b: [0.76, 0.58, 0.28], pole: [-0.2, -0.8, 0.52] },
      footL: [0.34, 0, 0.82], footR: [-0.3, 0, -0.3],
    }) },
    { t: 1.48, e: 'settle', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.2, 0.24], spine: [-8, 42, 0], chest: [-6, 46, 0], head: [-10, -36, 0],
      R: { h: [0.6, 0.28, 0.44], b: [0.76, 0.5, 0.41], pole: [-0.2, -0.8, 0.5] },
      footL: [0.34, 0, 0.78], footR: [-0.3, 0, -0.3],
    }) },
    { t: 2.05, e: 'lin', p: P(B_IDLE_LAB, {
      lh: 1, hip: [0, -0.22, 0.2], spine: [-4, 34, 0], chest: [-2, 36, 0], head: [-6, -30, 0],
      R: { h: [0.56, 0.2, 0.4], b: [0.72, 0.44, 0.53], pole: [-0.2, -0.8, 0.5] },
      footL: [0.34, 0, 0.72], footR: [-0.3, 0, -0.32],
    }) },
    // Clean one-handed return outside the right side so the pommel never clips the torso.
    { t: 2.5, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.15, 0.1], spine: [6, 16, 0], chest: [4, 14, 0], head: [2, -12, 0],
      R: { h: [-0.22, -0.45, 0.44], b: [-0.18, -0.18, 0.96], pole: [-0.75, -0.35, -0.4] },
      L: { h: [0.16, -0.78, 0.22], pole: [0.6, -0.3, -0.6] },
    }) },
    { t: 2.95, e: 'io', p: B_IDLE_LAB },
  ] },

  Roar: { dur: 2.7, keys: [
    { t: 0, p: B_IDLE_LAB },
    { t: 0.25, e: 'out', p: P(B_IDLE_LAB, {
      hip: [0, -0.2, 0], spine: [20, 0, 0], chest: [10, 0, 0],
      R: { h: [-0.3, -0.76, 0.24], b: [-0.28, -0.45, 0.85], pole: [-0.75, -0.25, -0.5] },
      L: { h: [0.16, -0.72, 0.24], pole: [0.6, -0.3, -0.6] },
    }) },
    { t: 0.55, e: 'out', p: P(B_IDLE_LAB, {
      hip: [0, -0.3, 0], spine: [32, 0, 0], chest: [18, 0, 0], neck: [10, 0, 0], head: [16, 0, 0],
      R: { h: [-0.24, -0.68, 0.34], b: [-0.22, -0.82, 0.52], pole: [-0.85, -0.2, -0.3] },
      L: { h: [0.06, -0.55, 0.3], pole: [0.6, -0.3, -0.6] },
    }) },
    { t: 0.75, e: 'whip', p: P(B_IDLE_LAB, {
      hip: [0, -0.06, -0.04], spine: [-24, 0, 0], chest: [-16, 0, 0], neck: [-14, 0, 0], head: [-26, 0, 0],
      R: { h: [-0.52, -0.36, 0.24], b: [-0.46, -0.72, 0.52], pole: [-0.9, 0, -0.2] },
      L: { h: [0.62, -0.05, 0.22], pole: [0.4, -0.8, -0.3] },
      footL: [0.34, 0, 0.3], footR: [-0.32, 0, -0.32],
    }) },
    { t: 2.0, e: 'lin', p: P(B_IDLE_LAB, {
      hip: [0, -0.08, -0.04], spine: [-22, 0, 0], chest: [-14, 0, 0], neck: [-12, 0, 0], head: [-22, 0, 0],
      R: { h: [-0.5, -0.38, 0.24], b: [-0.44, -0.74, 0.5], pole: [-0.9, 0, -0.2] },
      L: { h: [0.6, -0.08, 0.2], pole: [0.4, -0.8, -0.3] },
      footL: [0.34, 0, 0.3], footR: [-0.32, 0, -0.32],
    }) },
    { t: 2.7, e: 'io', p: B_IDLE_LAB },
  ] },

  Stagger: { dur: 3.4, keys: [
    { t: 0, p: B_IDLE_LAB },
    { t: 0.16, e: 'out', p: P(B_IDLE_LAB, {
      hip: [0, -0.2, -0.2], spine: [-18, 10, 0], chest: [-12, 10, 0], head: [16, 0, 0],
      R: { h: [-0.26, -0.76, 0.28], b: [-0.24, -0.58, 0.78], pole: [-0.8, -0.2, -0.4] },
    }) },
    { t: 0.36, e: 'in', p: P(B_KNEEL_LAB, { hip: [0, -0.55, -0.08], spine: [10, 0, 0], chest: [4, 0, 0], head: [18, 0, 0] }) },
    { t: 0.55, e: 'back', p: B_KNEEL_LAB },
    { t: 3.0, e: 'lin', p: P(B_KNEEL_LAB, { spine: [22, 0, 0], head: [18, 0, 0] }) },
    { t: 3.4, e: 'io', p: B_IDLE_LAB },
  ] },

  Riposted: { dur: 2.2, keys: [
    { t: 0, p: B_KNEEL_LAB },
    { t: 0.34, e: 'lin', p: B_KNEEL_LAB },
    { t: 0.44, e: 'out', p: P(B_KNEEL_LAB, { spine: [4, -4, 0], chest: [-16, -6, 0], neck: [-10, 0, 0], head: [-28, 0, 0], L: { h: [0.1, -0.18, 0.34] } }) },
    { t: 0.78, e: 'io', p: P(B_KNEEL_LAB, { spine: [10, 10, -4], chest: [-10, 14, -4], head: [-22, -10, 0], L: { h: [0.12, -0.22, 0.38] } }) },
    { t: 1.08, e: 'whip', p: P(B_KNEEL_LAB, { spine: [-4, 18, -6], chest: [-20, 22, -6], head: [-32, -14, 0], L: { h: [0.22, -0.1, 0.3] } }) },
    { t: 1.24, e: 'out', p: P(B_KNEEL_LAB, { spine: [34, 6, 0], chest: [16, 4, 0], head: [28, 0, 0] }) },
    { t: 1.75, e: 'out', p: P(B_IDLE_LAB, {
      hip: [0, -0.45, 0], spine: [16, 0, 0], chest: [8, 0, 0],
      R: { h: [-0.24, -0.68, 0.34], b: [-0.2, -0.52, 0.83], pole: [-0.8, -0.25, -0.4] },
    }) },
    { t: 2.2, e: 'io', p: B_IDLE_LAB },
  ] },

  // Death: drops the greatsword first (t >= 0.28 detached in models.js), then buckles to one knee.
  Death: { dur: 4.2, keys: [
    { t: 0, p: B_IDLE_LAB },
    { t: 0.22, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.18, -0.16], spine: [-16, 0, 0], chest: [-12, 0, 0], head: [16, 0, 0],
      R: { h: [-0.34, -0.82, 0.18], b: [-0.28, -0.52, 0.81], pole: [-0.8, -0.2, -0.4] },
      L: { h: [0.16, -0.45, 0.42], pole: [0.7, -0.3, -0.4] },
    }) },
    { t: 0.55, e: 'out', p: P(B_KNEEL_LAB, {
      lh: 0, hip: [0, -0.34, -0.08], spine: [10, 0, 0], chest: [4, 0, 0], head: [14, 0, 0],
      R: { h: [-0.36, -0.96, 0.12], pole: [-0.8, -0.2, -0.4] },
      L: { h: [0.18, -0.56, 0.4], pole: [0.75, -0.2, -0.4] },
      footL: [0.3, 0, 0.42], footR: [-0.28, 0, -0.52, 22],
    }) },
    { t: 1.25, e: 'back', p: P(B_KNEEL_LAB, {
      lh: 0, hip: [0, -0.9, 0], spine: [24, 0, 0], chest: [10, 0, 0], neck: [10, 0, 0], head: [22, 0, 0],
      R: { h: [-0.32, -0.72, 0.34], pole: [-0.8, -0.2, -0.3] },
      L: { h: [0.22, -0.62, 0.48], pole: [0.8, -0.2, -0.3] },
    }) },
    { t: 2.6, e: 'io', p: P(B_KNEEL_LAB, {
      lh: 0, hip: [0, -0.92, 0], spine: [30, 0, 0], chest: [14, 0, 0], neck: [10, 0, 0], head: [30, 0, 0],
      R: { h: [-0.34, -0.74, 0.38], pole: [-0.8, -0.2, -0.3] },
      L: { h: [0.24, -0.62, 0.48], pole: [0.8, -0.2, -0.3] },
    }) },
    { t: 4.2, e: 'lin', p: P(B_KNEEL_LAB, {
      lh: 0, hip: [0, -0.94, 0], spine: [34, 0, 0], chest: [16, 0, 0], neck: [12, 0, 0], head: [34, 0, 0],
      R: { h: [-0.36, -0.76, 0.4], pole: [-0.8, -0.2, -0.3] },
      L: { h: [0.26, -0.64, 0.48], pole: [0.8, -0.2, -0.3] },
    }) },
  ] },

  // New Intro: rises from a kneel 1.6m back, draws the sword free, drops it low on the right
  // and walks forward four heavy steps dragging the tip directly along the flagstones (body-space bw).
  Intro: { dur: 4.6, keys: [
    { t: 0, p: P(B_KNEEL_LAB, {
      hip: [0, -0.9, -1.6], head: [34, 0, 0],
      footL: [0.3, 0, -1.1], footR: [-0.28, 0, -2.32, 50],
    }) },
    { t: 0.75, e: 'out', p: P(B_KNEEL_LAB, {
      hip: [0, -0.88, -1.6], neck: [-4, 0, 0], head: [-10, 0, 0],
      footL: [0.3, 0, -1.1], footR: [-0.28, 0, -2.32, 50],
    }) },
    // Stands up and wrenches the greatsword up out of the floor with the right hand.
    { t: 1.45, e: 'io', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.12, -1.5], spine: [-8, -12, 0], chest: [-4, -10, 0], head: [6, 10, 0],
      R: { h: [-0.32, -0.22, 0.42], b: [-0.18, -0.32, 0.93], pole: [-0.85, -0.25, -0.2] },
      L: { h: [0.18, -0.88, 0.16], pole: [0.6, -0.3, -0.6] },
      footL: [0.3, 0, -1.25], footR: [-0.28, 0, -1.75],
    }) },
    // Drops the blade down and back outside the right flank into a grounded one-handed drag.
    { t: 1.95, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.14, -1.45], spine: [10, 12, 0], chest: [8, 10, 0], head: [-4, -10, 0],
      R: { h: [-0.24, -1.03, -0.06], bw: [-0.2, -0.61, -0.77], pole: [-0.65, -0.25, -0.65] },
      L: { h: [0.14, -0.92, 0.24], pole: [0.6, -0.3, -0.6] },
      footL: [0.3, 0, -1.22], footR: [-0.28, 0, -1.72],
    }) },
    // Four heavy stalking steps forward, dragging the greatsword tip across the stones.
    { t: 2.35, e: 'io', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0.02, -0.18, -1.1], spine: [12, 16, 2], chest: [8, 12, -2], head: [-4, -14, 0],
      R: { h: [-0.24, -1.04, -0.08], bw: [-0.18, -0.6, -0.78], pole: [-0.65, -0.25, -0.65] },
      L: { h: [0.14, -0.9, 0.1], pole: [0.6, -0.3, -0.6] },
      footL: [0.3, 0.14, -0.85, -10], footR: [-0.28, 0, -1.38],
    }) },
    { t: 2.75, e: 'io', p: P(B_IDLE_LAB, {
      lh: 0, hip: [-0.02, -0.16, -0.75], spine: [12, 8, -2], chest: [8, 6, 2], head: [-4, -8, 0],
      R: { h: [-0.22, -1.02, -0.06], bw: [-0.22, -0.62, -0.75], pole: [-0.65, -0.25, -0.65] },
      L: { h: [0.14, -0.94, 0.28], pole: [0.6, -0.3, -0.6] },
      footL: [0.3, 0, -0.8], footR: [-0.28, 0.14, -0.55, -10],
    }) },
    { t: 3.15, e: 'io', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0.02, -0.18, -0.4], spine: [12, 15, 2], chest: [8, 11, -2], head: [-4, -12, 0],
      R: { h: [-0.25, -1.05, -0.09], bw: [-0.19, -0.6, -0.78], pole: [-0.65, -0.25, -0.65] },
      L: { h: [0.14, -0.9, 0.12], pole: [0.6, -0.3, -0.6] },
      footL: [0.3, 0.14, -0.18, -10], footR: [-0.28, 0, -0.66],
    }) },
    { t: 3.55, e: 'io', p: P(B_IDLE_LAB, {
      lh: 0, hip: [-0.02, -0.15, -0.08], spine: [10, 8, -1], chest: [8, 6, 1], head: [-2, -8, 0],
      R: { h: [-0.24, -1.01, -0.06], bw: [-0.21, -0.62, -0.75], pole: [-0.65, -0.25, -0.65] },
      L: { h: [0.14, -0.94, 0.24], pole: [0.6, -0.3, -0.6] },
      footL: [0.3, 0, 0.18], footR: [-0.28, 0.14, -0.18, -10],
    }) },
    { t: 3.95, e: 'io', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.12, -0.02], spine: [9, 10, 0], chest: [8, 8, 0], head: [2, -8, 0],
      R: { h: [-0.24, -1.03, -0.06], bw: [-0.2, -0.62, -0.76], pole: [-0.65, -0.25, -0.65] },
      L: { h: [0.12, -0.98, 0.12], pole: [0.6, -0.3, -0.6] },
      footL: [0.3, 0, 0.22], footR: [-0.28, 0, -0.26],
    }) },
    // Halts and swings the blade outward in a wide heavy arc back into Idle.
    { t: 4.22, e: 'out', p: P(B_IDLE_LAB, {
      lh: 0, hip: [0, -0.1, 0], spine: [8, 6, 0], chest: [8, 4, 0], head: [6, -4, 0],
      R: { h: [-0.36, -0.68, 0.24], b: [-0.38, -0.34, 0.86], pole: [-0.75, -0.25, -0.5] },
      footL: [0.3, 0, 0.22], footR: [-0.28, 0, -0.26],
    }) },
    { t: 4.6, e: 'io', p: B_IDLE_LAB },
  ] },
};
