// Third-person souls camera: orbit behind the hero, lock-on keeps the demon king
// framed over the shoulder, everything critically damped. Trauma-based shake and a
// FOV punch sell the hits; a scripted mode handles the intro / deathblow / death shots.

import * as THREE from 'three';

const TAU = Math.PI * 2;
const wrap = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};
const damp = (k, dt) => 1 - Math.exp(-k * dt);

export class SoulsCamera {
  constructor(camera, colliders) {
    this.cam = camera;
    this.colliders = colliders;
    this.baseFov = camera.fov;
    this.yaw = 0;
    this.pitch = 0.2;
    this.dist = 4.1;
    this.locked = true;
    this.pos = new THREE.Vector3(0, 3, -8);
    this.target = new THREE.Vector3();
    this.trauma = 0;
    this.punch = 0;
    this.time = 0;
    this.script = null; // { pos, target, k }
    this.lockBlend = 1;
    this._p = new THREE.Vector3();
    this._t = new THREE.Vector3();
  }

  addTrauma(a) {
    this.trauma = Math.min(1, this.trauma + a);
  }

  fovPunch(deg) {
    this.punch = deg;
  }

  snapBehind(player, boss) {
    this.yaw = Math.atan2(player.x - boss.x, player.z - boss.z);
    this._desired(player, boss, this._p, this._t);
    this.pos.copy(this._p);
    this.target.copy(this._t);
  }

  _desired(player, bossChest, outPos, outTarget) {
    const pivot = this._pivot || (this._pivot = new THREE.Vector3());
    pivot.set(player.x, player.y + 1.45, player.z);
    let pitch = this.pitch;
    if (this.locked && bossChest) {
      const dx = bossChest.x - player.x;
      const dz = bossChest.z - player.z;
      const d = Math.hypot(dx, dz);
      // Close to a 3.4 m giant the camera sinks and looks up; far away it rises.
      pitch = THREE.MathUtils.clamp(0.05 + (d - 3) * 0.012, 0.0, 0.2);
      this.pitch += (pitch - this.pitch) * 0.2;
      pitch = this.pitch;
    }
    const cp = Math.cos(pitch);
    const dist = this.dist;
    outPos.set(
      pivot.x + Math.sin(this.yaw) * cp * dist,
      pivot.y + Math.sin(pitch) * dist + 0.15,
      pivot.z + Math.cos(this.yaw) * cp * dist,
    );
    // Over-the-shoulder offset (to the hero's right as seen from behind).
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    outPos.x += rx * 0.8;
    outPos.z += rz * 0.8;
    if (this.locked && bossChest) {
      outTarget.copy(pivot).lerp(bossChest, 0.5);
      outTarget.y = Math.max(outTarget.y, pivot.y - 0.2);
    } else {
      outTarget.copy(pivot);
      outTarget.x += rx * 0.4;
      outTarget.z += rz * 0.4;
    }
    this._collide(pivot, outPos);
    if (outPos.y < 0.45) outPos.y = 0.45;
  }

  // Pull the camera in front of pillars and braziers between it and the hero.
  _collide(pivot, pos) {
    const dx = pos.x - pivot.x;
    const dz = pos.z - pivot.z;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1e-4) return;
    let tMin = 1;
    for (const c of this.colliders) {
      const fx = pivot.x - c.x;
      const fz = pivot.z - c.z;
      const r = c.r + 0.3;
      const b = fx * dx + fz * dz;
      const cc = fx * fx + fz * fz - r * r;
      const disc = b * b - len2 * cc;
      if (disc < 0) continue;
      const t = (-b - Math.sqrt(disc)) / len2;
      if (t > 0 && t < tMin) tMin = t;
    }
    if (tMin < 1) {
      tMin = Math.max(0.15, tMin - 0.05);
      pos.x = pivot.x + dx * tMin;
      pos.z = pivot.z + dz * tMin;
    }
  }

  // dt is REAL time: the camera keeps breathing through hit-stop and slow-mo.
  update(dt, player, bossChest, look) {
    this.time += dt;
    if (this.script) {
      const s = this.script;
      const k = damp(s.k ?? 3, dt);
      this.pos.lerp(s.pos, k);
      this.target.lerp(s.target, k);
    } else {
      if (this.locked && bossChest) {
        const want = Math.atan2(player.x - bossChest.x, player.z - bossChest.z);
        this.yaw += wrap(want - this.yaw) * damp(7, dt);
      } else {
        this.yaw -= look.x;
        this.pitch = THREE.MathUtils.clamp(this.pitch + look.y, -0.35, 0.95);
      }
      this._desired(player, bossChest, this._p, this._t);
      this.pos.lerp(this._p, damp(11, dt));
      this.target.lerp(this._t, damp(9, dt));
    }

    const c = this.cam;
    c.position.copy(this.pos);
    c.lookAt(this.target);

    // Trauma shake: squared falloff, layered sines so it never loops visibly.
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.trauma * this.trauma;
    if (s > 0.0001) {
      const t = this.time * 32;
      const n1 = Math.sin(t * 1.1) * 0.6 + Math.sin(t * 2.3 + 1.7) * 0.4;
      const n2 = Math.sin(t * 1.3 + 4.1) * 0.6 + Math.sin(t * 2.9 + 0.3) * 0.4;
      const n3 = Math.sin(t * 0.9 + 2.2) * 0.6 + Math.sin(t * 2.1 + 5.3) * 0.4;
      c.rotateX(n1 * 0.045 * s);
      c.rotateY(n2 * 0.045 * s);
      c.rotateZ(n3 * 0.06 * s);
      c.position.x += n2 * 0.12 * s;
      c.position.y += n1 * 0.12 * s;
    }
    // Idle handheld sway (very small).
    c.rotateZ(Math.sin(this.time * 0.6) * 0.004);

    this.punch *= Math.exp(-dt * 7);
    const fov = this.baseFov + this.punch;
    if (Math.abs(c.fov - fov) > 0.01) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
  }
}
