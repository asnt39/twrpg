// The hero: sword only. Three-hit light chain, charged heavy, roll (i-frames) and
// roll-thrust, deflect window that becomes a guard when held, counter-cut after a
// deflect, and the deathblow on a broken demon king.

import * as THREE from 'three';
import { WALK_R } from './environment.js';
import { sfx } from './audio3d.js';

export const PLAYER_CFG = {
  maxHp: 200,
  maxSt: 100,
  stRegen: 52,
  stDelay: 0.5,
  runSpeed: 4.7,
  guardSpeed: 1.8,
  radius: 0.38,
  parryWindow: 0.22,
  parrySpamWindow: 0.10,
  // A clean deflect locks parry/guard out completely until cooldown ends.
  parryCooldown: 2,
  // Roll / backstep can start at most once per this many seconds.
  rollCooldown: 1,
  // Heavy can start at most once per this many seconds (the deathblow ignores it).
  heavyCooldown: 2,
  bufferTime: 0.32,
};

// Timings are seconds in the clip; hit = active window; step = forward drive window and
// distance; chainAt = earliest moment the next light can start; rollAt = roll cancel.
export const ATTACKS = {
  light1: { clip: 'Attack1', dur: 0.62, hit: [0.16, 0.3], dmg: 34, posture: 5, st: 13, range: 2.5, arc: 130, step: [0.06, 0.26, 0.9], chainAt: 0.33, rollAt: 0.36, next: 'light2', trail: [0.12, 0.34], swingAt: 0.13 },
  light2: { clip: 'Attack2', dur: 0.64, hit: [0.14, 0.29], dmg: 37, posture: 5, st: 13, range: 2.5, arc: 130, step: [0.06, 0.24, 0.8], chainAt: 0.33, rollAt: 0.36, next: 'light3', trail: [0.11, 0.33], swingAt: 0.12 },
  light3: { clip: 'Attack3', dur: 0.82, hit: [0.2, 0.43], dmg: 46, posture: 8, st: 17, range: 2.6, arc: 360, step: [0.14, 0.42, 1.5], chainAt: 0.6, rollAt: 0.5, next: 'light1', trail: [0.17, 0.45], swingAt: 0.18 },
  heavy: { clip: 'Heavy', dur: 1.18, hit: [0.5, 0.6], dmg: 82, posture: 16, st: 25, range: 2.9, arc: 70, step: [0.46, 0.58, 0.9], chainAt: 0.95, rollAt: 0.8, next: 'light1', trail: [0.46, 0.62], swingAt: 0.45, impactAt: 0.57, heavy: true },
  heavyEmpowered: { clip: 'HeavyEmpowered', dur: 1.28, hit: [0.54, 0.68], dmg: 164, posture: 30, st: 25, range: 3.6, arc: 105, step: [0.46, 0.64, 1.55], chainAt: 1.04, rollAt: 0.86, next: 'light1', trail: [0.46, 0.72], swingAt: 0.48, impactAt: 0.62, heavy: true, empowered: true },
  rollAtk: { clip: 'RollAttack', dur: 0.6, hit: [0.09, 0.24], dmg: 44, posture: 7, st: 14, range: 2.8, arc: 60, step: [0.02, 0.22, 2.4], chainAt: 0.38, rollAt: 0.36, next: 'light2', trail: [0.07, 0.26], swingAt: 0.06 },
};

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class Player {
  constructor(actor, game) {
    this.actor = actor;
    this.game = game;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.reset();
  }

  reset() {
    this.pos.set(0, 0, -8.5);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.maxHp = this.game && this.game.diffCfg ? this.game.diffCfg.playerHp : PLAYER_CFG.maxHp;
    this.hp = this.maxHp;
    this.hpLag = this.hp;
    this.st = PLAYER_CFG.maxSt;
    this.stLag = this.st;
    this.stCool = 0;
    this.state = 'free';
    this.t = 0;
    this.atk = null;
    this.hitDone = false;
    this.buffer = null;
    this.lastParryPress = -9;
    this.parryWin = 0;
    this.counterUntil = -1;
    this.lastRollEnd = -9;
    this.parryReadyAt = 0;
    this.rollReadyAt = 0;
    this.heavyReadyAt = 0;
    this.parryCount = 0;
    this.rollDir = new THREE.Vector3();
    this.invuln = false;
    this.knockDir = new THREE.Vector3();
    this.knockV = 0;
    this.stepAcc = 0;
    this.time = 0;
    this.lastHurt = -9;
    this.actor.play('Idle', { fade: 0 });
  }

  get alive() {
    return this.state !== 'dead';
  }

  get heavyEmpowered() {
    return this.parryCount >= 10;
  }

  chest(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + 1.3, this.pos.z);
  }

  forward(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  // -------------------------------------------------------------- input buffer

  _readInput(input) {
    const now = this.time;
    for (const a of ['light', 'heavy', 'roll', 'parry']) {
      if (input.consume(a)) {
        // After a successful parry, ignore parry input completely until cooldown finishes.
        if (a === 'parry' && now < this.parryReadyAt) continue;
        this.buffer = { a, t: now };
      }
    }
  }

  _take(a) {
    // Held in the buffer (not dropped) while the roll recovers, so a press just
    // before it comes back still goes off.
    if (a === 'roll' && this.time < this.rollReadyAt) return false;
    if (a === 'parry' && this.time < this.parryReadyAt) return false;
    if (a === 'heavy' && this.time < this.heavyReadyAt && !this._canRiposteNow()) return false;
    if (this.buffer && this.buffer.a === a && this.time - this.buffer.t <= PLAYER_CFG.bufferTime) {
      this.buffer = null;
      return true;
    }
    return false;
  }

  _peek() {
    if (this.buffer && this.time - this.buffer.t <= PLAYER_CFG.bufferTime) return this.buffer.a;
    return null;
  }

  // -------------------------------------------------------------- state changes

  _set(state, clip, opts = {}) {
    this.state = state;
    this.t = 0;
    if (clip) this.actor.play(clip, opts);
  }

  _spend(cost) {
    this.st -= cost;
    this.stCool = PLAYER_CFG.stDelay;
  }

  _faceBoss(maxTurn = Math.PI) {
    const b = this.game.boss;
    if (!b || !b.alive) return;
    const want = Math.atan2(b.pos.x - this.pos.x, b.pos.z - this.pos.z);
    const d = angDiff(this.yaw, want);
    this.yaw += Math.max(-maxTurn, Math.min(maxTurn, d));
  }

  _startAttack(name, { counter = false } = {}) {
    const a = (name === 'heavy' && this.heavyEmpowered) ? ATTACKS.heavyEmpowered : ATTACKS[name];
    if (this.st <= 0) return false;
    this._spend(a.st);
    this.atk = a;
    this.atkName = name;
    this.hitDone = false;
    this.counter = counter;
    this.swung = false;
    this.impacted = false;
    const u = this.game.fx.heroTrail.mat.uniforms;
    if (a.empowered) {
      u.uColor.value.setRGB(1.9, 1.25, 0.35);
      u.uCore.value.setRGB(3.0, 2.5, 1.3);
      u.uInt.value = 1.45;
    } else {
      u.uColor.value.setRGB(0.75, 0.85, 1.0);
      u.uCore.value.setRGB(1.6, 1.8, 2.2);
      u.uInt.value = 0.95;
    }
    // Snap toward the target: generous at the start of a chain, like the real thing.
    const g = this.game;
    if (g.cam.locked) this._faceBoss(Math.PI);
    else {
      const d = g.moveDir(this.game.input);
      if (d.lengthSq() > 0.01) this.yaw = Math.atan2(d.x, d.z);
      else if (g.boss && this.pos.distanceTo(g.boss.pos) < 6) this._faceBoss(1.2);
    }
    if (name === 'heavy') this.heavyReadyAt = this.time + PLAYER_CFG.heavyCooldown;
    this._set('attack', a.clip, { fade: name === 'light1' || name === 'heavy' ? 0.1 : 0.06, dur: a.dur });
    return true;
  }

  _startRoll(input) {
    if (this.st <= 0) return false;
    this._spend(20);
    this.rollReadyAt = this.time + PLAYER_CFG.rollCooldown;
    const d = this.game.moveDir(input);
    if (d.lengthSq() < 0.04) {
      // No direction: quick backstep.
      this.rollDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this._set('backstep', 'Backstep', { fade: 0.06 });
    } else {
      this.rollDir.copy(d).normalize();
      this.yaw = Math.atan2(d.x, d.z);
      this._set('roll', 'Roll', { fade: 0.05 });
    }
    sfx.roll();
    return true;
  }

  _startParry() {
    if (this.time < this.parryReadyAt) return false;
    const since = this.time - this.lastParryPress;
    this.lastParryPress = this.time;
    // Mashing shrinks the window: you have to read the swing.
    this.parryWin = since < 0.45 ? PLAYER_CFG.parrySpamWindow : PLAYER_CFG.parryWindow;
    this._set('parry', 'Parry', { fade: 0.04 });
    this._faceBoss(0.6);
    return true;
  }

  // -------------------------------------------------------------- per-step

  update(dt, input) {
    this.time += dt;
    this.t += dt;
    const g = this.game;
    if (this.state !== 'dead' && this.state !== 'cine') this._readInput(input);

    // Stamina.
    if (this.stCool > 0) this.stCool -= dt;
    else if (this.st < PLAYER_CFG.maxSt) {
      const guarding = this.state === 'guard' || (this.state === 'parry' && this.t > 0.26);
      this.st = Math.min(PLAYER_CFG.maxSt, this.st + PLAYER_CFG.stRegen * (guarding ? 0.35 : 1) * dt);
    }
    // Delayed bars for the HUD.
    this.hpLag = this.hpLag > this.hp ? Math.max(this.hp, this.hpLag - dt * 40 * (this.time - this.lastHurt > 0.6 ? 1 : 0)) : this.hp;
    this.stLag += (this.st - this.stLag) * Math.min(1, dt * 6);

    let moveSpeed = 0;
    let moveX = 0;
    let moveZ = 0;
    this.invuln = false;

    switch (this.state) {
      case 'free': {
        const d = g.moveDir(input);
        const mag = Math.min(1, d.length());
        const boss = g.boss;
        const locked = g.cam.locked && boss && boss.alive;
        if (mag > 0.05) {
          moveSpeed = PLAYER_CFG.runSpeed * (0.35 + 0.65 * mag);
          moveX = d.x / mag;
          moveZ = d.z / mag;
          if (!locked) {
            const want = Math.atan2(moveX, moveZ);
            this.yaw += angDiff(this.yaw, want) * Math.min(1, dt * 14);
          }
        }
        if (locked) this._faceBoss(dt * 10);
        const b = this._peek();
        if (b === 'roll' && this._take('roll')) this._startRoll(input);
        else if (b === 'parry' && this._take('parry')) this._startParry();
        else if (b === 'light' && this._take('light')) {
          if (this._tryRiposte()) break;
          if (this.time - this.lastRollEnd < 0.28) this._startAttack('rollAtk');
          else this._startAttack(this.time < this.counterUntil ? 'light1' : 'light1', { counter: this.time < this.counterUntil });
        } else if (b === 'heavy' && this._take('heavy')) {
          if (this._tryRiposte()) break;
          this._startAttack('heavy');
        } else if (input.isHeld('parry') && this.time >= this.parryReadyAt) {
          this._set('guard', 'Guard', { fade: 0.1 });
        }
        if (this.state === 'free') this.actor.play('Idle', { restart: false, fade: 0.18 });
        break;
      }

      case 'attack': {
        const a = this.atk;
        const t = this.t;
        // Pressed a hair before the posture broke: the opener turns into the deathblow.
        if (t < 0.16 && !this.hitDone && this.atkName !== 'heavy' && this._tryRiposte()) break;
        // Forward drive.
        if (t >= a.step[0] && t <= a.step[1]) {
          const span = a.step[1] - a.step[0];
          const u = (t - a.step[0]) / span;
          moveSpeed = (a.step[2] / span) * 1.5 * (1 - u);
          moveX = Math.sin(this.yaw);
          moveZ = Math.cos(this.yaw);
          // Keep tracking a little during the wind-up.
          if (g.cam.locked && t < a.hit[0]) this._faceBoss(dt * 5);
        }
        if (!this.swung && t >= a.swingAt) {
          this.swung = true;
          sfx.swing(!!a.heavy);
        }
        g.fx.heroTrail.emitting = t >= a.trail[0] && t <= a.trail[1];
        if (!this.hitDone && t >= a.hit[0] && t <= a.hit[1]) this._checkHit(a);
        if (a.impactAt && !this.impacted && t >= a.impactAt) {
          this.impacted = true;
          const tip = this.actor.sockets.tip.getWorldPosition(new THREE.Vector3());
          tip.y = 0;
          if (a.empowered) {
            g.fx.dustBurst(tip, 28, 2.4, 0.95);
            g.fx.crack(tip, 2.8);
            g.fx.ring(tip, 5.2, 0.45, new THREE.Color(2.8, 1.9, 0.65));
            g.fx.flashLight(tip, 0xffd070, 26, 0.4);
            g.cam.addTrauma(0.55);
            g.cam.fovPunch(-5);
          } else {
            g.fx.dustBurst(tip, 14, 1.4, 0.6);
            g.fx.crack(tip, 1.4);
            g.cam.addTrauma(0.32);
          }
          sfx.slam();
        }
        // Cancels.
        const b = this._peek();
        if (b === 'roll' && t >= a.rollAt && this._take('roll')) {
          g.fx.heroTrail.emitting = false;
          this._startRoll(input);
          break;
        }
        if (b === 'light' && t >= a.chainAt && this._take('light')) {
          g.fx.heroTrail.emitting = false;
          if (!this._tryRiposte()) this._startAttack(a.next);
          break;
        }
        if (b === 'heavy' && t >= a.chainAt && this._take('heavy')) {
          g.fx.heroTrail.emitting = false;
          if (!this._tryRiposte()) this._startAttack('heavy');
          break;
        }
        if (b === 'parry' && t >= a.hit[1] && this._take('parry')) {
          g.fx.heroTrail.emitting = false;
          this._startParry();
          break;
        }
        if (t >= a.dur) {
          g.fx.heroTrail.emitting = false;
          this._set('free', 'Idle', { fade: 0.2 });
        }
        break;
      }

      case 'roll': {
        const t = this.t;
        const D = 0.62;
        this.invuln = t >= 0.03 && t <= 0.4;
        if (t < 0.54) {
          const u = t / 0.54;
          moveSpeed = 9.4 * (1 - u * u);
          moveX = this.rollDir.x;
          moveZ = this.rollDir.z;
        }
        if (Math.floor((t - dt) * 10) !== Math.floor(t * 10) && t > 0.1 && t < 0.5) {
          g.fx.dustBurst(this.pos, 2, 0.6, 0.35);
        }
        if (t >= 0.44) {
          const b = this._peek();
          if (b === 'light' && this._take('light')) {
            this.lastRollEnd = this.time;
            if (!this._tryRiposte()) this._startAttack('rollAtk');
            break;
          }
          if (b === 'roll' && this._take('roll')) {
            this.lastRollEnd = this.time;
            this._startRoll(input);
            break;
          }
        }
        if (t >= D) {
          this.lastRollEnd = this.time;
          g.fx.dustBurst(this.pos, 4, 0.7, 0.4);
          this._set('free', 'Idle', { fade: 0.15 });
        }
        break;
      }

      case 'backstep': {
        const t = this.t;
        this.invuln = t >= 0.02 && t <= 0.22;
        if (t < 0.32) {
          moveSpeed = 6.2 * (1 - t / 0.32);
          moveX = this.rollDir.x;
          moveZ = this.rollDir.z;
        }
        if (t >= 0.3) {
          const b = this._peek();
          if (b === 'light' && this._take('light')) {
            this.lastRollEnd = this.time;
            if (!this._tryRiposte()) this._startAttack('rollAtk');
            break;
          }
        }
        if (t >= 0.46) {
          this.lastRollEnd = this.time;
          this._set('free', 'Idle', { fade: 0.12 });
        }
        break;
      }

      case 'parry': {
        const d = g.moveDir(input);
        if (d.lengthSq() > 0.01) {
          moveSpeed = PLAYER_CFG.guardSpeed;
          const l = d.length();
          moveX = d.x / l;
          moveZ = d.z / l;
        }
        if (g.cam.locked) this._faceBoss(dt * 8);
        const b = this._peek();
        if (this.t > 0.12) {
          if (b === 'roll' && this._take('roll')) {
            this._startRoll(input);
            break;
          }
          if (b === 'light' && this._take('light')) {
            if (!this._tryRiposte()) this._startAttack('light1', { counter: this.time < this.counterUntil });
            break;
          }
          if (b === 'parry' && this.t > 0.18 && this._take('parry')) {
            this._startParry();
            break;
          }
        }
        if (this.t >= 0.26 && input.isHeld('parry') && this.time >= this.parryReadyAt) {
          this._set('guard', 'Guard', { fade: 0.08 });
          break;
        }
        if (this.t >= 0.42) this._set('free', 'Idle', { fade: 0.15 });
        break;
      }

      case 'guard': {
        const d = g.moveDir(input);
        if (d.lengthSq() > 0.01) {
          moveSpeed = PLAYER_CFG.guardSpeed;
          const l = d.length();
          moveX = d.x / l;
          moveZ = d.z / l;
        }
        if (g.cam.locked) this._faceBoss(dt * 8);
        const b = this._peek();
        if (b === 'parry' && this._take('parry')) {
          this._startParry();
          break;
        }
        if (b === 'roll' && this._take('roll')) {
          this._startRoll(input);
          break;
        }
        if (b === 'light' && this._take('light')) {
          if (!this._tryRiposte()) this._startAttack('light1', { counter: this.time < this.counterUntil });
          break;
        }
        if (!input.isHeld('parry') || this.time < this.parryReadyAt) this._set('free', 'Idle', { fade: 0.15 });
        break;
      }

      case 'deflect': {
        // Short recoil after a clean deflect; can be cut by anything.
        if (g.cam.locked) this._faceBoss(dt * 8);
        const b = this._peek();
        if (this.t > 0.06) {
          if (b === 'parry' && this._take('parry')) {
            this._startParry();
            break;
          }
          if (b === 'light' && this._take('light')) {
            if (!this._tryRiposte()) this._startAttack('light1', { counter: true });
            break;
          }
          if (b === 'roll' && this._take('roll')) {
            this._startRoll(input);
            break;
          }
        }
        if (this.t >= 0.3) {
          if (input.isHeld('parry') && this.time >= this.parryReadyAt) this._set('guard', 'Guard', { fade: 0.08 });
          else this._set('free', 'Idle', { fade: 0.15 });
        }
        break;
      }

      case 'blockstun': {
        if (this.t >= 0.32) {
          if (input.isHeld('parry') && this.time >= this.parryReadyAt) this._set('guard', 'Guard', { fade: 0.08 });
          else this._set('free', 'Idle', { fade: 0.15 });
        }
        break;
      }

      case 'hit': {
        if (this.t >= 0.3) {
          const b = this._peek();
          if (b === 'roll' && this._take('roll')) {
            this._startRoll(input);
            break;
          }
        }
        if (this.t >= 0.46) this._set('free', 'Idle', { fade: 0.15 });
        break;
      }

      case 'knockdown': {
        this.invuln = this.t > 0.25 && this.t < 0.95;
        if (this.t >= 1.25) this._set('free', 'Idle', { fade: 0.2 });
        break;
      }

      case 'riposte': {
        this.invuln = true;
        const t = this.t;
        g.fx.heroTrail.emitting = (t > 0.24 && t < 0.38) || (t > 0.95 && t < 1.16);
        if (!this.ripHit1 && t >= 0.34) {
          this.ripHit1 = true;
          g.onRiposteStab();
        }
        if (!this.ripHit2 && t >= 1.06) {
          this.ripHit2 = true;
          g.onRiposteRip();
        }
        if (t >= 1.65) {
          g.fx.heroTrail.emitting = false;
          this._set('free', 'Idle', { fade: 0.2 });
        }
        break;
      }

      case 'finalblow': {
        this.invuln = true;
        const t = this.t;
        if (g.cam.locked) this._faceBoss(dt * 12);
        g.fx.heroTrail.emitting = t >= 0.36 && t <= 0.85;
        if (!this.fbHit && t >= 0.62) {
          this.fbHit = true;
          g.onFinalBlowImpact();
        }
        if (t >= 1.45) {
          g.fx.heroTrail.emitting = false;
          this._set('free', 'Idle', { fade: 0.22 });
        }
        break;
      }

      case 'dead':
      case 'cine':
        break;
      default:
        break;
    }

    // Knockback slide from hits.
    if (this.knockV > 0.01) {
      this.pos.addScaledVector(this.knockDir, this.knockV * dt);
      this.knockV *= Math.exp(-dt * 7);
    }

    this.pos.x += moveX * moveSpeed * dt;
    this.pos.z += moveZ * moveSpeed * dt;
    this.vel.set(moveX * moveSpeed, 0, moveZ * moveSpeed);
    this._collide();

    // Feed the animator: speed + direction in body space.
    const lx = moveX * Math.cos(this.yaw) - moveZ * Math.sin(this.yaw);
    const lz = moveX * Math.sin(this.yaw) + moveZ * Math.cos(this.yaw);
    const locoStates = this.state === 'free' || this.state === 'guard' || this.state === 'parry';
    this.actor.setLocomotion(locoStates ? moveSpeed : 0, lx, lz);

    // Footsteps.
    if (locoStates && moveSpeed > 1) {
      this.stepAcc += moveSpeed * dt;
      if (this.stepAcc > 0.95) {
        this.stepAcc = 0;
        sfx.step(false);
      }
    }

    this.actor.root.position.copy(this.pos);
    this.actor.root.rotation.y = this.yaw;
    const boss = g.boss;
    this.actor.setLook(boss ? boss.chest(_v) : null, boss && boss.alive && this.state !== 'dead' ? 0.8 : 0);
  }

  _collide() {
    // Arena edge: soft wall, never fall in.
    const r = Math.hypot(this.pos.x, this.pos.z);
    const maxR = WALK_R - PLAYER_CFG.radius;
    if (r > maxR) {
      this.pos.x *= maxR / r;
      this.pos.z *= maxR / r;
    }
    for (const c of this.game.env.pillars) {
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + PLAYER_CFG.radius;
      if (d < min && d > 1e-4) {
        this.pos.x = c.x + (dx / d) * min;
        this.pos.z = c.z + (dz / d) * min;
      }
    }
    const b = this.game.boss;
    if (b && b.solid) {
      const dx = this.pos.x - b.pos.x;
      const dz = this.pos.z - b.pos.z;
      const d = Math.hypot(dx, dz);
      const min = b.radius + PLAYER_CFG.radius;
      if (d < min) {
        const nx = d > 1e-4 ? dx / d : Math.sin(this.yaw);
        const nz = d > 1e-4 ? dz / d : Math.cos(this.yaw);
        this.pos.x = b.pos.x + nx * min;
        this.pos.z = b.pos.z + nz * min;
      }
    }
  }

  _checkHit(a) {
    const g = this.game;
    const b = g.boss;
    if (!b || !b.hittable) return;
    const dx = b.pos.x - this.pos.x;
    const dz = b.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d - b.radius > a.range) return;
    if (a.arc < 360) {
      const ang = Math.abs(angDiff(this.yaw, Math.atan2(dx, dz)));
      const slack = Math.atan2(b.radius, Math.max(0.5, d));
      if (ang > (a.arc / 2) * (Math.PI / 180) + slack) return;
    }
    this.hitDone = true;
    // Contact point: along the blade, nearest the demon king's body axis.
    const base = this.actor.sockets.base.getWorldPosition(_v);
    const tip = this.actor.sockets.tip.getWorldPosition(_v2);
    const contact = closestOnSegmentToAxis(base, tip, b.pos);
    contact.y = THREE.MathUtils.clamp(contact.y, 0.6, 2.8);
    let dmg = a.dmg;
    let posture = a.posture;
    if (this.counter) {
      dmg *= 1.25;
      posture *= 2.2;
    }
    // Trigger the dramatic final-blow cutscene on the killing strike in phase 2.
    if (b.phase === 2 && b.hp > 0 && b.hp - dmg <= 0 && !b.finisherActive) {
      const fxB = Math.sin(b.yaw);
      const fzB = Math.cos(b.yaw);
      this.pos.set(b.pos.x + fxB * 2.15, 0, b.pos.z + fzB * 2.15);
      this.yaw = Math.atan2(-fxB, -fzB);
      this.fbHit = false;
      this.fbContact = contact.clone();
      this._set('finalblow', 'Heavy', { fade: 0.08, dur: 1.25 });
      g.onFinalBlowStart(contact, b);
      return;
    }
    g.onPlayerHitBoss({ dmg, posture, contact, heavy: !!a.heavy || this.atkName === 'light3', empowered: !!a.empowered, name: this.atkName });
  }

  _canRiposteNow() {
    const b = this.game.boss;
    return !!b && b.canBeRiposted() && Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z) <= 3.4;
  }

  _tryRiposte() {
    const g = this.game;
    const b = g.boss;
    if (!b || !b.canBeRiposted()) return false;
    const d = Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z);
    if (d > 3.4) return false;
    this._faceBoss(Math.PI);
    // Step into position in front of the kneeling king.
    const fx = Math.sin(b.yaw);
    const fz = Math.cos(b.yaw);
    this.ripFrom = this.pos.clone();
    this.pos.set(b.pos.x + fx * 1.9, 0, b.pos.z + fz * 1.9);
    this.yaw = Math.atan2(-fx, -fz);
    this.ripHit1 = false;
    this.ripHit2 = false;
    this._set('riposte', 'Riposte', { fade: 0.12 });
    g.onRiposteStart();
    return true;
  }

  // Called by the boss for each of its active hits. Returns what happened.
  receive(hit) {
    if (this.state === 'dead' || this.state === 'cine') return 'none';
    const g = this.game;
    // The king is down: whatever of his is still in the air can't hurt any more.
    if (g.boss && (g.boss.hp <= 0 || g.boss.state === 'dead')) return 'none';
    if (this.invuln) return 'dodged';
    // Rolling or backstepping always dodges AoE runes & shockwave rings;
    // Normal difficulty adds extra grace time right after the roll ends.
    const diff = g.diffCfg;
    const isAoe = hit.source === 'rune' || hit.source === 'ring' || hit.source === 'fire';
    if (isAoe) {
      const grace = diff && diff.aoeRollGrace > 0 ? diff.aoeRollGrace : 0;
      if (this.state === 'roll' || this.state === 'backstep' || (grace > 0 && this.time - this.lastRollEnd <= grace)) {
        return 'dodged';
      }
    }
    const src = hit.from;
    const toSrc = Math.atan2(src.x - this.pos.x, src.z - this.pos.z);
    const facing = Math.cos(angDiff(this.yaw, toSrc)) > -0.1;
    // Timing-based parry: must be inside the active parry window when the strike connects.
    const timedParry = this.state === 'parry' && this.t <= this.parryWin;
    if (hit.parry && facing && timedParry) {
      const pCd = diff ? diff.parryCooldown : PLAYER_CFG.parryCooldown;
      this.parryReadyAt = pCd > 0 ? this.time + pCd : 0;
      if (pCd > 0 && this.buffer && this.buffer.a === 'parry') this.buffer = null;
      this._set('deflect', 'Deflect', { fade: 0.03 });
      this.counterUntil = this.time + 0.7;
      this._faceBoss(Math.PI);
      return 'parried';
    }
    const guarding = this.state === 'guard' || (this.state === 'parry' && this.t > this.parryWin) || this.state === 'deflect' || this.state === 'blockstun';
    if (hit.parry && facing && guarding) {
      const cost = hit.dmg * 1.7;
      if (this.st >= cost * 0.5) {
        this._spend(cost);
        this.st = Math.max(0, this.st);
        this._set('blockstun', 'GuardHit', { fade: 0.03 });
        this._knock(src, 2.2);
        return 'blocked';
      }
      // Guard broken: half damage and a stagger.
      this.st = 0;
      this._hurt(hit.dmg * 0.5, src, false);
      return 'guardbreak';
    }
    this._hurt(hit.dmg, src, hit.knock || hit.dmg >= 30);
    return 'hit';
  }

  _knock(src, v) {
    this.knockDir.set(this.pos.x - src.x, 0, this.pos.z - src.z).normalize();
    this.knockV = v;
  }

  _hurt(dmg, src, heavy) {
    const g = this.game;
    this.hp = Math.max(0, this.hp - dmg);
    this.lastHurt = this.time;
    g.fx.heroTrail.emitting = false;
    this._knock(src, heavy ? 6.5 : 3.2);
    if (this.hp <= 0) {
      this._set('dead', 'Death', { fade: 0.08 });
      g.onPlayerDeath();
      return;
    }
    if (heavy) this._set('knockdown', 'Knockdown', { fade: 0.05 });
    else this._set('hit', 'Hit', { fade: 0.04 });
    this.yaw = Math.atan2(src.x - this.pos.x, src.z - this.pos.z);
  }
}

function closestOnSegmentToAxis(a, b, axisPos) {
  // Nearest point on segment ab to the vertical line through axisPos (in XZ).
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const l2 = abx * abx + abz * abz;
  let t = 1;
  if (l2 > 1e-5) t = THREE.MathUtils.clamp(((axisPos.x - a.x) * abx + (axisPos.z - a.z) * abz) / l2, 0, 1);
  return new THREE.Vector3(a.x + abx * t, a.y + (b.y - a.y) * t, a.z + abz * t);
}
