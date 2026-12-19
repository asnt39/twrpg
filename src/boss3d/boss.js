// 마왕 오로팜 — the demon king's brain.
// Every attack is a clip plus a timeline: tracking windows (when he can still turn to
// follow you), lunges, hit volumes, effect cues. The off-beat comes from a "hold"
// segment that is stretched by a random amount each time, so the slam lands late
// in a way you can learn but not metronome.

import * as THREE from 'three';
import { LAB } from './lab.js';
import { WALK_R } from './environment.js';
import { sfx } from './audio3d.js';

const _hitFrom = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _fxPt = new THREE.Vector3();

export const BOSS_CFG = {
  name: '마왕 오로팜',
  maxHp: 2500,
  maxPosture: 100,
  radius: 0.85,
  walkSpeed: 2.1,
  strafeSpeed: 1.2,
  turnRate: 2.6,
};

// Clip-time based attack data. hold: [from, to, extraMin, extraMax].
export const ATTACKS = {
  combo: {
    clip: 'Combo', dur: 3.3, range: [0, 5.5], weight: 2.2,
    hold: [0.55, 1.05, 0.05, 0.6],
    track: [[0, 1.0, 3.6], [1.25, 1.72, 2.6], [1.95, 2.4, 2.4]],
    lunge: [[1.02, 1.17, 1.7], [1.72, 1.9, 1.3], [2.4, 2.72, 1.6]],
    trail: [[1.0, 1.26], [1.68, 1.98], [2.36, 2.76]],
    swings: [1.0, 1.7, 2.38],
    hits: [
      { t: [1.07, 1.18], type: 'arc', range: 4.7, arc: 46, dmg: 26, parry: true, posture: 20, slam: 1.17 },
      { t: [1.74, 1.92], type: 'arc', range: 4.5, arc: 170, dmg: 22, parry: true, posture: 16 },
      { t: [2.42, 2.72], type: 'arc', range: 4.5, arc: 360, dmg: 24, parry: true, posture: 18 },
    ],
  },
  thrust: {
    clip: 'Thrust', dur: 2.3, range: [0, 13], weight: 2.0,
    hold: [0.6, 0.95, 0.12, 0.7],
    track: [[0, 0.96, 5.0]],
    dash: [0.96, 1.26],
    trail: [[0.95, 1.3]],
    swings: [0.95],
    glint: 0.64,
    hits: [{ t: [0.98, 1.26], type: 'line', reach: 3.7, width: 0.95, dmg: 30, parry: true, posture: 22, knock: true }],
  },
  leap: {
    clip: 'Leap', dur: 2.7, range: [0, 14], weight: 1.7,
    track: [[0, 0.5, 4.0]],
    jump: [0.5, 1.42, 5.8],
    trail: [[1.34, 1.5]],
    swings: [1.3],
    hits: [{ t: [1.42, 1.52], type: 'circle', r: 3.1, dmg: 34, parry: false, knock: true, slam: 1.42 }],
    ring: { at: 1.42, r1: 12, dur: 1.0, dmg: 16 },
  },
  wave: {
    clip: 'Wave', dur: 2.3, range: [2.2, 16], weight: 1.8,
    track: [[0, 0.5, 4.0], [0.64, 1.06, 4.0]],
    trail: [[0.44, 0.64], [1.02, 1.2]],
    swings: [0.44, 1.02],
    shots: [{ at: 0.57, vertical: false }, { at: 1.14, vertical: true }],
  },
  rune: {
    clip: 'RuneSlam', dur: 2.9, range: [0, 9], weight: 1.6,
    track: [[0, 0.62, 3.0]],
    plantAt: 0.75,
  },
  // 일섬: crouch, vanish for 1.5s, reappear at your flank with a red glint, then one wide cleave. Parryable.
  blink: {
    clip: 'BlinkSlash', dur: 2.35, range: [0, 14], weight: 1.8,
    track: [[0, 0.42, 4.0], [0.7, 0.93, 9.0]],
    blink: 0.62,
    vanishDur: 1.5,
    glint: 0.76,
    trail: [[0.9, 1.16]],
    swings: [0.92],
    hits: [{ t: [0.96, 1.12], type: 'arc', range: 4.6, arc: 150, dmg: 28, parry: true, posture: 20 }],
  },
  // 바닥 화염 (phase 2 only): parrying the sweep cancels the flame fan and negates all damage.
  flame: {
    clip: 'DragSweep', dur: 2.95, range: [0, 9], weight: 2.0, minPhase: 2,
    track: [[0, 0.55, 3.2], [0.55, 0.9, 1.4]],
    scrape: [0.55, 1.12],
    trail: [[1.04, 1.38]],
    swings: [1.08],
    hits: [{ t: [1.06, 1.28], type: 'arc', range: 5.0, arc: 150, dmg: 22, parry: true, posture: 20 }],
    fan: { at: 1.16, arc: 80, r1: 9, speed: 15, dmg: 24 },
  },
};

const _v = new THREE.Vector3();

function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class Boss {
  constructor(actor, game) {
    this.actor = actor;
    this.game = game;
    this.pos = new THREE.Vector3();
    this.radius = BOSS_CFG.radius;
    this.reset();
  }

  reset() {
    this.pos.set(0, 0, 6);
    this.y = 0;
    this.yaw = Math.PI;
    this.maxHp = this.game && this.game.diffCfg ? this.game.diffCfg.bossHp : BOSS_CFG.maxHp;
    this.hp = this.maxHp;
    this.hpLag = this.hp;
    this.healActive = false;
    this.healT = 0;
    this.healDur = 2.4;
    this.healFrom = 0;
    this.healPrevE = 0;
    this.posture = 0;
    this.postureCool = 0;
    this.phase = 1;
    this.state = 'intro';
    this.t = 0;
    this.at = 0;
    this.atk = null;
    this.extra = 0;
    this.idleFor = 1.0;
    this.history = [];
    this.projectiles = [];
    this.runes = [];
    this.hitFlags = [];
    this.pendingPhase = false;
    this.speedMul = 1;
    this.strafeDir = 1;
    this.stepAcc = 0;
    this.lastDmgAt = -9;
    this.dmgSum = 0;
    this.time = 0;
    this.chainNext = null;
    this.finisherActive = false;
    this.vanished = false;
    this.vanishTimer = 0;
    this.vanishDone = false;
    this.flameParried = false;
    this._deathSwordHit = false;
    this._deathKneeHit = false;
    this.solid = true;
    this._setVisible(true);
    this.actor.play('Intro', { fade: 0, manual: true });
    this.actor.setTime(0);
  }

  _setVisible(v) {
    this.actor.root.visible = v;
    if (this.actor.cloth) this.actor.cloth.mesh.visible = v;
  }

  get alive() {
    return this.state !== 'dead';
  }

  get hittable() {
    return this.state !== 'dead' && this.state !== 'intro' && this.state !== 'riposted' && this.state !== 'roar' && !this.vanished;
  }

  canBeRiposted() {
    return this.state === 'stagger' && this.t > 0.12 && this.t < 3.1;
  }

  chest(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.y + 2.2, this.pos.z);
  }

  lockPoint(out = new THREE.Vector3()) {
    // Centre of the chest plate, follows the kneel.
    const j = this.actor.rig ? this.actor.rig.j.chest : null;
    if (j) {
      j.getWorldPosition(out);
      out.y += 0.3;
      return out;
    }
    return this.chest(out);
  }

  // -------------------------------------------------------------- AI

  _choose() {
    const g = this.game;
    const p = g.player;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (this.chainNext) {
      const n = this.chainNext;
      this.chainNext = null;
      return n;
    }
    const opts = [];
    for (const [name, a] of Object.entries(ATTACKS)) {
      if (d < a.range[0] || d > a.range[1]) continue;
      if (a.minPhase && this.phase < a.minPhase) continue;
      let w = a.weight;
      const recent4 = this.history.slice(-4);
      const recent3 = recent4.slice(-3);
      if (recent4[recent4.length - 1] === name) w *= 0.04;
      else if (recent4[recent4.length - 2] === name) w *= 0.25;
      else if (recent4.includes(name)) w *= 0.6;
      if (!recent3.includes(name)) w *= 1.25;
      if (name === 'rune' && p.state === 'guard') w *= 2;
      if (this.phase === 2 && (name === 'wave' || name === 'rune')) w *= 1.3;
      opts.push([name, w]);
    }
    if (!opts.length) return null;
    let sum = opts.reduce((s, o) => s + o[1], 0);
    let r = Math.random() * sum;
    for (const [n, w] of opts) {
      r -= w;
      if (r <= 0) return n;
    }
    return opts[0][0];
  }

  _startAttack(name) {
    this.y = 0;
    const a = ATTACKS[name];
    this.atk = a;
    this.atkName = name;
    this.state = 'attack';
    this.t = 0;
    this.at = 0;
    this.hitFlags = a.hits ? a.hits.map(() => false) : [];
    this.swingFlags = a.swings ? a.swings.map(() => false) : [];
    this.shotFlags = a.shots ? a.shots.map(() => false) : [];
    this.slamFlags = a.hits ? a.hits.map(() => false) : [];
    this.ringDone = false;
    this.planted = false;
    this.glinted = false;
    this.blinked = false;
    this.vanished = false;
    this.vanishTimer = 0;
    this.vanishDone = false;
    this.flameParried = false;
    this.fanDone = false;
    if (a.hold) {
      const [h0, h1, e0, e1] = a.hold;
      // Phase 2 tightens the gap but widens the spread: sometimes there is no wait at all.
      const lo = this.phase === 2 ? 0 : e0;
      const hi = this.phase === 2 ? e1 * 0.9 : e1;
      this.extra = lo + Math.random() * (hi - lo);
      this.hold = [h0, h1];
    } else {
      this.extra = 0;
      this.hold = null;
    }
    this.speedMul = this.phase === 2 ? 1.12 : 1;
    this.actor.play(a.clip, { fade: 0.22, manual: true, dur: a.dur });
    this.actor.setTime(0);
    this.history.push(name);
    if (this.history.length > 8) this.history.shift();
    if (a.jump) {
      this.jumpFrom = this.pos.clone();
      this.jumpTo = null;
    }
    if (a.dash) this.dashFrom = null;
  }

  // Map attack time (with the stretched hold) to clip time.
  _clipTime(at) {
    if (!this.hold || this.extra <= 0) return at;
    const [h0, h1] = this.hold;
    const span = h1 - h0;
    if (at <= h0) return at;
    if (at <= h1 + this.extra) return h0 + ((at - h0) * span) / (span + this.extra);
    return at - this.extra;
  }

  _inWin(w, ct) {
    return ct >= w[0] && ct <= w[1];
  }

  update(dt) {
    this.time += dt;
    this.t += dt;
    const g = this.game;
    const p = g.player;
    const toP = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const dist = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    let move = 0;
    let mvx = 0;
    let mvz = 0;
    this.actor.tremble = 0;

    // Posture recovers when he isn't being pressed; slower when he's hurt.
    if (this.postureCool > 0) this.postureCool -= dt;
    else if (this.state !== 'stagger' && this.posture > 0) {
      const hpR = this.hp / this.maxHp;
      this.posture = Math.max(0, this.posture - dt * (4 + 9 * hpR));
    }
    if (this.healActive) {
      this.healT = Math.min(this.healDur, this.healT + dt);
      const u = this.healT / this.healDur;
      // Red HP fills smoothly behind a faster-rising golden preview bar.
      const e = 1 - Math.pow(1 - u, 2.2);
      const delta = (this.maxHp - this.healFrom) * (e - this.healPrevE);
      this.healPrevE = e;
      this.hp = Math.min(this.maxHp, this.hp + delta);
      const lagU = Math.min(1, u * 1.2);
      const lagE = 1 - Math.pow(1 - lagU, 2.0);
      this.hpLag = Math.max(this.hp, Math.min(this.maxHp, this.healFrom + (this.maxHp - this.healFrom) * lagE));
      if (this.healT >= this.healDur) {
        this.healActive = false;
        this.hpLag = this.hp;
      }
    } else {
      this.hpLag = this.hpLag > this.hp ? Math.max(this.hp, this.hpLag - dt * this.maxHp * 0.25 * (this.time - this.lastDmgAt > 0.7 ? 1 : 0)) : this.hp;
    }
    if (this.time - this.lastDmgAt > 2.6) this.dmgSum = 0;

    switch (this.state) {
      case 'intro':
        break;

      case 'idle': {
        // Walk in to his range or circle, always facing you.
        const turn = BOSS_CFG.turnRate * (this.phase === 2 ? 1.25 : 1) * dt;
        this.yaw += Math.max(-turn, Math.min(turn, angDiff(this.yaw, toP)));
        if (this.pendingPhase) {
          this._startRoar();
          break;
        }
        if (p.alive) {
          if (dist > 4.2) {
            move = BOSS_CFG.walkSpeed * (dist > 9 ? 1.25 : 1);
            mvx = Math.sin(toP);
            mvz = Math.cos(toP);
          } else if (dist > 2.4) {
            if (Math.random() < dt * 0.4) this.strafeDir *= -1;
            move = BOSS_CFG.strafeSpeed;
            mvx = Math.cos(toP) * this.strafeDir;
            mvz = -Math.sin(toP) * this.strafeDir;
          }
        }
        this.actor.play('Idle', { restart: false, fade: 0.3 });
        this.idleFor -= dt;
        if (this.idleFor <= 0 && p.alive && g.fighting) {
          const n = this._choose();
          if (n) this._startAttack(n);
          else this.idleFor = 0.3;
        }
        break;
      }

      case 'attack':
        ({ move, mvx, mvz } = this._attackStep(dt, toP, dist));
        break;

      case 'stagger': {
        this.actor.setTime(this.t);
        if (this.t >= 3.4) {
          this.posture = BOSS_CFG.maxPosture * 0.45;
          this._toIdle(0.4);
        }
        break;
      }

      case 'riposted': {
        this.actor.setTime(this.t);
        if (this.t >= 2.2) {
          this.posture = 0;
          if (this.hp <= 0) this._die();
          else this._toIdle(0.5);
        }
        break;
      }

      case 'roar': {
        this.actor.setTime(this.t);
        const env = g.env;
        if (this.t > 0.55) env.phase = Math.min(1, env.phase + dt * 0.6);
        if (!this.roared && this.t >= 0.72) {
          this.roared = true;
          sfx.roar(2.2);
          sfx.setPhase(2);
          g.cam.addTrauma(0.75);
          g.cam.fovPunch(6);
          env.flare = 1.5;
          g.fx.ring(this.pos, 9, 0.8, new THREE.Color(2.4, 0.3, 0.1));
          g.fx.dustBurst(this.pos, 30, 3, 1.2, [0.12, 0.08, 0.07], 1.2);
          // The roar itself shoves you back.
          if (dist < 7.5 && p.alive) p.receive({ dmg: 6, from: this.pos.clone(), parry: false, knock: false });
          this.ignited = true;
        }
        if (this.t >= 2.7) this._toIdle(0.2);
        break;
      }

      case 'dead': {
        this.actor.setTime(Math.min(this.t, 4.2));
        if (!this._deathSwordHit && this.t >= 0.64) {
          this._deathSwordHit = true;
          sfx.block();
          sfx.step(true);
          const tip = this.actor.sockets.tip.getWorldPosition(_fxPt);
          tip.y = 0.05;
          g.fx.dustBurst(tip, 10, 1.2, 0.5);
          g.cam.addTrauma(0.18);
        }
        if (!this._deathKneeHit && this.t >= 1.25) {
          this._deathKneeHit = true;
          sfx.step(true);
          g.fx.dustBurst(this.pos, 12, 1.3, 0.55);
          g.cam.addTrauma(0.15);
        }
        break;
      }
      default:
        break;
    }

    // Projectiles and runes run regardless of state.
    this._updateProjectiles(dt);
    this._updateRunes(dt);

    // Locomotion and bounds.
    this.pos.x += mvx * move * dt;
    this.pos.z += mvz * move * dt;
    const r = Math.hypot(this.pos.x, this.pos.z);
    const maxR = WALK_R - this.radius;
    if (r > maxR) {
      this.pos.x *= maxR / r;
      this.pos.z *= maxR / r;
    }
    for (const c of g.env.pillars) {
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + this.radius;
      if (d < min && d > 1e-4) {
        this.pos.x = c.x + (dx / d) * min;
        this.pos.z = c.z + (dz / d) * min;
      }
    }
    const lx = mvx * Math.cos(this.yaw) - mvz * Math.sin(this.yaw);
    const lz = mvx * Math.sin(this.yaw) + mvz * Math.cos(this.yaw);
    this.actor.setLocomotion(this.state === 'idle' ? move : 0, lx, lz);
    if (this.state === 'idle' && move > 0.3) {
      this.stepAcc += move * dt;
      if (this.stepAcc > 1.35) {
        this.stepAcc = 0;
        sfx.step(true);
        const prox = Math.max(0, 1 - dist / 12);
        g.cam.addTrauma(0.05 * prox);
      }
    }

    this.actor.root.position.set(this.pos.x, this.y, this.pos.z);
    this.actor.root.rotation.y = this.yaw;
    const lookW = this.state === 'idle' || this.state === 'attack' ? 0.9 : this.state === 'intro' ? 0 : 0.3;
    this.actor.setLook(p.chest(_v), lookW);

    // Boss blade fire: warm orange-red by default in phase 1, darker crimson in phase 2.
    if (this.state !== 'dead' && this.actor.root.visible) {
      if (this.ignited) {
        const base = this.actor.sockets.base.getWorldPosition(_hitFrom);
        const tip = this.actor.sockets.tip.getWorldPosition(_fxPt);
        g.fx.bladeFire(base, tip, g.quality === 'high' ? 90 : 50, dt, 1);
      } else if (!LAB) {
        const base = this.actor.sockets.base.getWorldPosition(_hitFrom);
        const tip = this.actor.sockets.tip.getWorldPosition(_fxPt);
        g.fx.bladeFire(base, tip, g.quality === 'high' ? 36 : 22, dt, 0);
      }
    }
  }

  _attackStep(dt, toP, dist) {
    const g = this.game;
    const p = g.player;
    const a = this.atk;
    // Hold vanished for 1.5s during BlinkSlash before reappearing at the player's flank.
    if (this.vanished) {
      this.vanishTimer -= dt;
      this.actor.setTime(a.blink);
      if (this.vanishTimer > 0) return { move: 0, mvx: 0, mvz: 0 };
      this.vanished = false;
      this.vanishDone = true;
      this.blinked = true;
      const away = Math.atan2(this.pos.x - p.pos.x, this.pos.z - p.pos.z);
      const side = Math.random() < 0.5 ? -1 : 1;
      let best = null;
      for (const turn of [1.75 * side, -1.75 * side, 1.2 * side, -1.2 * side, 0]) {
        const ang = away + turn;
        const x = p.pos.x + Math.sin(ang) * 3.1;
        const z = p.pos.z + Math.cos(ang) * 3.1;
        if (Math.hypot(x, z) > WALK_R - 1.6) continue;
        if (g.env.pillars.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + this.radius + 0.2)) continue;
        best = { x, z };
        break;
      }
      if (best) {
        this.pos.x = best.x;
        this.pos.z = best.z;
      }
      this.yaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      this.actor.root.position.set(this.pos.x, this.y, this.pos.z);
      this.actor.root.rotation.y = this.yaw;
      if (this.actor.resetCloth) this.actor.resetCloth();
      this._setVisible(true);
      this.solid = true;
      g.fx.dustBurst(this.pos, 18, 1.6, 0.8, [0.16, 0.05, 0.22], 1.0);
      sfx.step(true);
      g.cam.addTrauma(0.18);
    }
    this.at += dt * this.speedMul;
    const ct = this._clipTime(this.at);
    this.actor.setTime(ct);
    let move = 0;
    let mvx = 0;
    let mvz = 0;

    // Holding the blade up: a faint tremble of effort.
    if (this.hold && ct > this.hold[0] && ct < this.hold[1]) this.actor.tremble = 0.5;

    // Tracking: only inside the windows. Outside them he is committed.
    if (a.track) {
      for (const w of a.track) {
        if (ct >= w[0] && ct <= w[1]) {
          const turn = w[2] * dt;
          this.yaw += Math.max(-turn, Math.min(turn, angDiff(this.yaw, toP)));
        }
      }
    }
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);

    if (a.lunge) {
      for (const [l0, l1, distL] of a.lunge) {
        if (ct >= l0 && ct <= l1) {
          // Don't lunge through the player.
          const room = Math.max(0, dist - (this.radius + 0.5));
          const sp = (distL / (l1 - l0)) * 1.4 * (1 - (ct - l0) / (l1 - l0));
          move = Math.min(sp, room / Math.max(dt, 1e-3));
          mvx = fx;
          mvz = fz;
        }
      }
    }
    // Thrust dash: covers most of the gap in a fraction of a second.
    if (a.dash && ct >= a.dash[0] && ct <= a.dash[1]) {
      if (!this.dashFrom) {
        this.dashFrom = this.pos.clone();
        this.dashLen = THREE.MathUtils.clamp(dist - 1.5, 0.8, 9.5);
      }
      const u = (ct - a.dash[0]) / (a.dash[1] - a.dash[0]);
      const e = 1 - Math.pow(1 - u, 3);
      this.pos.x = this.dashFrom.x + fx * this.dashLen * e;
      this.pos.z = this.dashFrom.z + fz * this.dashLen * e;
      if (Math.random() < 0.5) g.fx.dustBurst(this.pos, 1, 0.6, 0.7);
    }
    // Leap.
    if (a.jump) {
      const [j0, j1, peak] = a.jump;
      if (ct >= j0 && ct <= j1) {
        if (!this.jumpTo) {
          // Aim where you're going to be, but clamp inside the ring.
          const lead = p.vel.clone().multiplyScalar(0.35);
          this.jumpTo = p.pos.clone().add(lead);
          const back = new THREE.Vector3(this.jumpTo.x - this.pos.x, 0, this.jumpTo.z - this.pos.z);
          const bl = back.length();
          if (bl > 1.8) this.jumpTo.addScaledVector(back.normalize(), -1.4);
          const rr = Math.hypot(this.jumpTo.x, this.jumpTo.z);
          if (rr > WALK_R - 1.5) this.jumpTo.multiplyScalar((WALK_R - 1.5) / rr);
          this.jumpFrom = this.pos.clone();
          g.fx.dustBurst(this.pos, 16, 2.2, 0.8);
          sfx.step(true);
          this.solid = false;
        }
        const u = (ct - j0) / (j1 - j0);
        this.pos.lerpVectors(this.jumpFrom, this.jumpTo, u);
        this.y = Math.sin(Math.min(1, u) * Math.PI) * peak * (u < 0.5 ? 1 : 1 - Math.pow((u - 0.5) * 2, 3) * 0.0);
        this.yaw += angDiff(this.yaw, Math.atan2(this.jumpTo.x - this.jumpFrom.x, this.jumpTo.z - this.jumpFrom.z)) * Math.min(1, dt * 6);
      } else if (ct > j1) {
        this.y = 0;
        this.solid = true;
      }
    }

    // 일섬: gather dark violet wisps before vanishing for 1.5s, then reappear at the player's flank.
    if (LAB && a.blink && !this.vanishDone && !this.vanished && ct >= 0.42 && ct <= a.blink) {
      g.fx.blinkGather(this.pos, dt);
    }
    if (a.blink && !this.vanishDone && !this.vanished && ct >= a.blink) {
      this.vanished = true;
      this.vanishTimer = a.vanishDur || 1.5;
      this.at = a.blink;
      g.fx.dustBurst(this.pos, 22, 2.0, 0.9, [0.16, 0.05, 0.22], 1.1);
      sfx.teleport();
      g.fx.bossTrail.emitting = false;
      g.fx.bossTrailDark.emitting = false;
      this._setVisible(false);
      this.solid = false;
      if (g.onBossBlinkVanish) g.onBossBlinkVanish();
      return { move: 0, mvx: 0, mvz: 0 };
    }
    // 바닥 화염: blade scraping the stones throws sparks and fire.
    if (a.scrape && ct >= a.scrape[0] && ct <= a.scrape[1]) {
      const tip = this.actor.sockets.tip.getWorldPosition(_fxPt);
      tip.y = 0.05;
      if (LAB) {
        _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        g.fx.bladeFire(this.actor.sockets.base.getWorldPosition(_hitFrom), tip, 75, dt);
        g.fx.floorScrape(tip, _fwd, dt);
      } else if (Math.random() < dt * 30) {
        g.fx.sparks.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5) * 4, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.3, 1.0);
        g.fx.dustBurst(tip, 2, 0.8, 0.45, [0.18, 0.06, 0.04], 0.5);
      }
    }
    if (a.fan && !this.fanDone && !this.flameParried && ct >= a.fan.at) {
      this.fanDone = true;
      const tip = this.actor.sockets.tip.getWorldPosition(new THREE.Vector3());
      g.fx.flashLight(tip, 0xff4010, 26, 0.45);
      g.env.flare = Math.max(g.env.flare || 0, 1.1);
      g.cam.addTrauma(0.35);
      sfx.wave();
      this.projectiles.push({ type: 'fan', center: this.pos.clone(), yaw: this.yaw, R: 1.2, ...a.fan, hit: false, life: (a.fan.r1 - 1.2) / a.fan.speed + 0.05 });
    }

    // Swing whooshes.
    if (a.swings) {
      a.swings.forEach((s, i) => {
        if (!this.swingFlags[i] && ct >= s) {
          this.swingFlags[i] = true;
          sfx.swing(true, true);
        }
      });
    }
    g.fx.bossTrail.emitting = !!(a.trail && a.trail.some((w) => this._inWin(w, ct)));
    g.fx.bossTrailDark.emitting = g.fx.bossTrail.emitting;

    // Thrust / blink warning glint.
    if (a.glint && !this.glinted && ct >= a.glint) {
      this.glinted = true;
      const tip = this.actor.sockets.tip.getWorldPosition(_fxPt);
      if (LAB && this.atkName === 'blink') {
        g.fx.crossGlint(tip);
      } else {
        g.fx.flash(tip, 1.8, new THREE.Color(6, 0.6, 0.3), 0.32);
        g.fx.flashLight(tip, 0xff2a10, 12, 0.4);
      }
      sfx.glint();
    }

    // Hits.
    if (a.hits) {
      a.hits.forEach((h, i) => {
        if (h.slam && !this.slamFlags[i] && ct >= h.slam) {
          this.slamFlags[i] = true;
          const tip = this.actor.sockets.tip.getWorldPosition(new THREE.Vector3());
          const at = h.type === 'circle' ? this.pos.clone() : new THREE.Vector3(tip.x, 0, tip.z);
          g.fx.dustBurst(at, h.type === 'circle' ? 40 : 22, h.type === 'circle' ? 3.2 : 1.8, 1.0);
          g.fx.crack(at, h.type === 'circle' ? 4.5 : 2.6);
          g.fx.sparks && g.fx.parrySparks(new THREE.Vector3(at.x, 0.1, at.z), new THREE.Vector3(0, 1, 0), false);
          sfx.slam();
          const prox = Math.max(0, 1 - Math.hypot(p.pos.x - at.x, p.pos.z - at.z) / 14);
          g.cam.addTrauma(0.25 + 0.45 * prox);
        }
        if (this.hitFlags[i] || ct < h.t[0] || ct > h.t[1]) return;
        if (this._overlaps(h, p)) {
          this.hitFlags[i] = true;
          const out = g.resolveBossHit({ ...h, from: this.pos.clone(), yaw: this.yaw, source: 'blade' });
          if (this.atkName === 'flame' && out === 'parried') {
            this.flameParried = true;
            for (const pr of this.projectiles) {
              if (pr.type === 'fan') {
                pr.hit = true;
                pr.life = Math.min(pr.life, 0.12);
              }
            }
          }
        }
      });
    }

    // Leap shockwave ring.
    if (a.ring && !this.ringDone && ct >= a.ring.at) {
      this.ringDone = true;
      const ring = g.fx.ring(this.pos, a.ring.r1, a.ring.dur, new THREE.Color(2.2, 0.55, 0.2));
      this.projectiles.push({ type: 'ring', ring, center: this.pos.clone(), dmg: a.ring.dmg, hit: false, life: a.ring.dur });
    }

    // Dark waves.
    if (a.shots) {
      a.shots.forEach((s, i) => {
        if (!this.shotFlags[i] && ct >= s.at) {
          this.shotFlags[i] = true;
          this._fireWave(s.vertical);
        }
      });
    }

    // Runes.
    if (a.plantAt && !this.planted && ct >= a.plantAt) {
      this.planted = true;
      this._plantRunes();
    }

    if (ct >= a.dur) {
      g.fx.bossTrail.emitting = false;
      g.fx.bossTrailDark.emitting = false;
      this.y = 0;
      this.solid = true;
      // Phase 2 chains: some attacks roll straight into another.
      if (this.phase === 2 && !this.pendingPhase && Math.random() < 0.45) {
        const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        if (this.atkName === 'combo') this.chainNext = d > 4 ? 'thrust' : 'wave';
        else if (this.atkName === 'leap') this.chainNext = 'rune';
        else if (this.atkName === 'thrust' && d < 5) this.chainNext = 'combo';
      }
      this._toIdle(this.chainNext ? 0.05 : this.phase === 2 ? 0.35 + Math.random() * 0.5 : 0.7 + Math.random() * 0.8);
    }
    return { move, mvx, mvz };
  }

  _overlaps(h, p) {
    const dx = p.pos.x - this.pos.x;
    const dz = p.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const pr = 0.38;
    if (h.type === 'arc') {
      if (d - pr > h.range) return false;
      if (h.arc >= 360) return true;
      const ang = Math.abs(angDiff(this.yaw, Math.atan2(dx, dz)));
      return ang <= (h.arc / 2) * (Math.PI / 180) + Math.atan2(pr, Math.max(0.4, d));
    }
    if (h.type === 'line') {
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const along = dx * fx + dz * fz;
      const side = Math.abs(dx * fz - dz * fx);
      return along > -0.3 && along < h.reach + pr && side < h.width / 2 + pr;
    }
    if (h.type === 'circle') return d < h.r + pr;
    return false;
  }

  _fireWave(vertical) {
    const g = this.game;
    const p = g.player;
    const dir = new THREE.Vector3(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize();
    const vis = g.fx.crescent(vertical);
    const pos = this.pos.clone().addScaledVector(dir, 1.6);
    pos.y = vertical ? 1.6 : 1.05;
    vis.g.position.copy(pos);
    vis.g.rotation.set(0, Math.atan2(dir.x, dir.z), vertical ? Math.PI / 2 : 0, 'YXZ');
    vis.g.scale.setScalar(0.4);
    this.projectiles.push({ type: 'wave', vis, pos, dir, speed: vertical ? 17 : 14.5, life: 1.7, vertical, hit: false, t: 0 });
    sfx.wave();
    g.cam.addTrauma(0.12);
  }

  _plantRunes() {
    const g = this.game;
    const p = g.player;
    const ring = this.phase === 2 ? 8 : 6;
    const list = [];
    for (let k = 0; k < ring; k++) {
      const a = this.yaw + (k / ring) * Math.PI * 2;
      list.push({ x: this.pos.x + Math.sin(a) * 3.3, z: this.pos.z + Math.cos(a) * 3.3, d: 0.55 + (k % 2) * 0.12 });
    }
    // A trail of runes hunting toward where you stand.
    const chase = this.phase === 2 ? 5 : 3;
    const lead = p.vel.clone().multiplyScalar(0.5);
    for (let k = 0; k < chase; k++) {
      const u = (k + 1) / chase;
      const tx = this.pos.x + (p.pos.x + lead.x - this.pos.x) * (0.45 + u * 0.55);
      const tz = this.pos.z + (p.pos.z + lead.z - this.pos.z) * (0.45 + u * 0.55);
      list.push({ x: tx, z: tz, d: 0.75 + u * 0.45 });
    }
    for (const r of list) {
      const rr = Math.hypot(r.x, r.z);
      if (rr > WALK_R - 0.5) continue;
      const h = g.fx.rune(new THREE.Vector3(r.x, 0, r.z), 1.7, r.d);
      this.runes.push(h);
    }
    sfx.runeCharge();
    g.fx.dustBurst(new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 2.4, 0, this.pos.z + Math.cos(this.yaw) * 2.4), 20, 2, 0.9);
    g.fx.crack(new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 2.4, 0, this.pos.z + Math.cos(this.yaw) * 2.4), 2.4);
    g.cam.addTrauma(0.35);
    sfx.slam();
  }

  _updateRunes(dt) {
    const g = this.game;
    const p = g.player;
    const runes = this.runes;
    let w = 0;
    for (let i = 0; i < runes.length; i++) {
      const r = runes[i];
      r.t += dt;
      const u = Math.min(1, r.t / r.delay);
      const m = r.m;
      m.rotation.z += dt * (0.6 + u * 3);
      const pulse = 0.6 + 0.4 * Math.sin(r.t * (8 + u * 30));
      const k = u * u * pulse * 2.4;
      m.material.color.setRGB(2.4 * k, 0.25 * k, 0.08 * k);
      const sc = r.radius * (0.6 + 0.4 * Math.min(1, r.t * 4));
      m.scale.set(sc, sc, 1);
      if (!r.exploded && r.t >= r.delay) {
        r.exploded = true;
        g.fx.explode(r.pos, r.radius);
        sfx.explosion();
        const d = Math.hypot(p.pos.x - r.pos.x, p.pos.z - r.pos.z);
        g.cam.addTrauma(0.15 + Math.max(0, 1 - d / 10) * 0.3);
        if (d < r.radius + 0.3) g.resolveBossHit({ dmg: 28, parry: false, knock: true, from: _hitFrom.copy(r.pos), source: 'rune' });
      }
      if (r.exploded) {
        r.after = (r.after || 0) + dt;
        m.material.color.multiplyScalar(Math.exp(-dt * 8));
        if (r.after > 0.5) {
          g.scene.remove(m);
          m.material.dispose();
          r.done = true;
        }
      }
      if (!r.done) runes[w++] = r;
    }
    runes.length = w;
  }

  _updateProjectiles(dt) {
    const g = this.game;
    const p = g.player;
    const projs = this.projectiles;
    let w = 0;
    for (let i = 0; i < projs.length; i++) {
      const pr = projs[i];
      pr.life -= dt;
      if (pr.type === 'wave') {
        pr.t += dt;
        pr.pos.addScaledVector(pr.dir, pr.speed * dt);
        pr.vis.g.position.copy(pr.pos);
        const s = Math.min(1, 0.4 + pr.t * 4);
        pr.vis.g.scale.set(s, s, s);
        if (Math.random() < 0.6) g.fx.glow.emit({ x: pr.pos.x, y: pr.pos.y, z: pr.pos.z, vx: 0, vy: 0.4, vz: 0, life: 0.3, s0: 0.3, s1: 0.05, r: 1.6, g: 0.1, b: 0.1, drag: 2 });
        if (!pr.hit && p.alive) {
          const dx = p.pos.x - pr.pos.x;
          const dz = p.pos.z - pr.pos.z;
          const along = dx * pr.dir.x + dz * pr.dir.z;
          const side = Math.abs(dx * pr.dir.z - dz * pr.dir.x);
          const halfW = pr.vertical ? 0.55 : 1.95;
          if (along > -0.6 && along < 0.5 && side < halfW + 0.3) {
            pr.hit = true;
            const out = g.resolveBossHit({ dmg: 18, parry: true, posture: 8, from: _hitFrom.copy(pr.pos).addScaledVector(pr.dir, -2), source: 'wave' });
            if (out === 'parried' || out === 'blocked') pr.life = 0;
          }
        }
        if (Math.hypot(pr.pos.x, pr.pos.z) > 40) pr.life = 0;
        if (pr.life <= 0) pr.vis.g.visible = false;
      } else if (pr.type === 'fan') {
        // A wall of fire rolling outward inside a cone in front of him.
        pr.R = Math.min(pr.r1, pr.R + pr.speed * dt);
        const half = (pr.arc / 2) * (Math.PI / 180);
        const n = g.quality === 'high' ? 7 : 4;
        for (let k = 0; k < n; k++) {
          const ang = pr.yaw + (Math.random() * 2 - 1) * half;
          const x = pr.center.x + Math.sin(ang) * pr.R;
          const z = pr.center.z + Math.cos(ang) * pr.R;
          g.fx.glow.emit({ x, y: 0.12, z, vx: Math.sin(ang) * 2.4, vy: 2.2 + Math.random() * 2.5, vz: Math.cos(ang) * 2.4, life: 0.5 + Math.random() * 0.3, s0: 0.5, s1: 0.08, r: 2.8, g: 0.35, b: 0.1, drag: 2.0 });
        }
        if (!pr.hit && p.alive) {
          const dx = p.pos.x - pr.center.x;
          const dz = p.pos.z - pr.center.z;
          const d = Math.hypot(dx, dz);
          const ang = Math.abs(angDiff(pr.yaw, Math.atan2(dx, dz)));
          if (Math.abs(d - pr.R) < 0.75 && ang <= half + Math.atan2(0.38, Math.max(0.4, d))) {
            pr.hit = true;
            g.resolveBossHit({ dmg: pr.dmg, parry: false, knock: true, from: _hitFrom.copy(pr.center), source: 'fire' });
          }
        }
      } else if (pr.type === 'ring') {
        const R = pr.ring.radius || 0;
        if (!pr.hit && p.alive && pr.ring.active) {
          const d = Math.hypot(p.pos.x - pr.center.x, p.pos.z - pr.center.z);
          if (Math.abs(d - R) < 0.55 && R > 3.2) {
            pr.hit = true;
            g.resolveBossHit({ dmg: pr.dmg, parry: false, knock: false, from: _hitFrom.copy(pr.center), source: 'ring' });
          }
        }
      }
      if (pr.life > 0) projs[w++] = pr;
    }
    projs.length = w;
  }

  _toIdle(wait) {
    this.state = 'idle';
    this.t = 0;
    this.idleFor = wait;
    this.atk = null;
    this.y = 0;
    this.vanished = false;
    this._setVisible(true);
    this.solid = true;
    this.game.fx.bossTrail.emitting = false;
    this.actor.play('Idle', { fade: 0.35 });
  }

  _startRoar() {
    this.pendingPhase = false;
    this.phase = 2;
    this.healActive = true;
    this.healT = 0;
    this.healDur = 2.4;
    this.healFrom = this.hp;
    this.healPrevE = 0;
    this.hpLag = this.hp;
    this.state = 'roar';
    this.t = 0;
    this.roared = false;
    this.actor.play('Roar', { fade: 0.25, manual: true });
    this.game.onPhaseTwo();
  }

  startFight() {
    this._toIdle(0.8);
  }

  // -------------------------------------------------------------- damage

  takeHit(dmg, posture) {
    if (!this.hittable) return;
    const mult = this.state === 'stagger' ? 0.5 : 1;
    const dealt = dmg * mult;
    this.hp = Math.max(0, this.hp - dealt);
    this.lastDmgAt = this.time;
    this.dmgSum += Math.round(dealt);
    this.addPosture(posture);
    this.actor.flinch(Math.random() < 0.5 ? -1 : 1, 0.55);
    if (this.hp <= 0) {
      this._die();
      return;
    }
    if (this.phase === 1 && this.hp <= this.maxHp * 0.5) {
      this.pendingPhase = true;
      if (this.state === 'idle' || this.state === 'stagger') {
        if (this.state === 'stagger') return;
        this._startRoar();
      }
    }
  }

  addPosture(v) {
    if (this.state === 'stagger' || this.state === 'riposted' || this.state === 'dead') return;
    this.posture = Math.min(BOSS_CFG.maxPosture, this.posture + v);
    this.postureCool = 1.6;
    if (this.posture >= BOSS_CFG.maxPosture) this._stagger();
  }

  // Deflected: his blade bounces, he keeps going (it is a combo), posture eats it.
  onDeflected(h) {
    this.addPosture(h.posture ?? 14);
    this.actor.flinch(1, 0.9);
  }

  _stagger() {
    this.state = 'stagger';
    this.t = 0;
    this.y = 0;
    this.vanished = false;
    this._setVisible(true);
    this.solid = true;
    this.posture = BOSS_CFG.maxPosture;
    this.game.fx.bossTrail.emitting = false;
    this.game.fx.bossTrailDark.emitting = false;
    this.actor.play('Stagger', { fade: 0.12, manual: true });
    this.game.onBossStagger();
  }

  onRiposted() {
    this.state = 'riposted';
    this.t = 0;
    this.actor.play('Riposted', { fade: 0.15, manual: true });
  }

  riposteDamage(frac) {
    const dmg = this.maxHp * frac;
    this.hp = Math.max(0, this.hp - dmg);
    this.lastDmgAt = this.time;
    this.dmgSum += Math.round(dmg);
    if (this.phase === 1 && this.hp <= this.maxHp * 0.5 && this.hp > 0) this.pendingPhase = true;
  }

  startFinalBlow() {
    this.finisherActive = true;
    this.state = 'stagger';
    this.t = 0;
    this.y = 0;
    this.vanished = false;
    this._setVisible(true);
    this.solid = true;
    this.game.fx.bossTrail.emitting = false;
    this.game.fx.bossTrailDark.emitting = false;
    this.actor.play('Stagger', { fade: 0.14, manual: true });
  }

  executeFinalBlow() {
    this.finisherActive = false;
    this.hp = 0;
    this.lastDmgAt = this.time;
    this._die();
  }

  _die() {
    if (this.state === 'dead') return;
    this.state = 'dead';
    this.t = 0;
    this.y = 0;
    this.vanished = false;
    this._setVisible(true);
    this.solid = false;
    this._deathSwordHit = false;
    this._deathKneeHit = false;
    this.game.fx.bossTrail.emitting = false;
    this.game.fx.bossTrailDark.emitting = false;
    this.ignited = false;
    this.actor.play('Death', { fade: 0.15, manual: true });
    for (const pr of this.projectiles) if (pr.vis) pr.vis.g.visible = false;
    this.projectiles.length = 0;
    this.game.onBossDeath();
  }

  dispose() {
    for (const r of this.runes) {
      this.game.scene.remove(r.m);
      r.m.material.dispose();
    }
    this.runes.length = 0;
  }
}
