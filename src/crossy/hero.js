// Grid hopper. One press = one tile in a 0.14 s arc. Presses that arrive mid-hop are queued
// (up to 3) and the next hop starts on the landing frame, so fast tapping never drops input.
// Squash & stretch: a short stretch in the air, a springy squash on landing.

import { GRASS_Y, ROAD_Y, SHOULDER_Y, PAD_Y, rowAt, blocked, COLS } from './world.js';

export const HOP = 0.14;
const ARC = 0.42;

const DIRS = {
  up: { dc: 0, dr: 1, yaw: Math.PI },
  down: { dc: 0, dr: -1, yaw: 0 },
  left: { dc: -1, dr: 0, yaw: -Math.PI / 2 },
  right: { dc: 1, dr: 0, yaw: Math.PI / 2 },
};

export function groundY(r) {
  const row = rowAt(Math.round(r));
  if (!row) return GRASS_Y;
  if (row.type === 'grass') return GRASS_Y;
  if (row.type === 'shoulder') return SHOULDER_Y;
  if (row.type === 'river') return PAD_Y;
  return ROAD_Y;
}

export class Hero {
  constructor(model) {
    this.root = model;
    this.queue = [];
    this.minRow = -2;
    this.maxRow = 21;
    this.reset(0, 0);
  }

  reset(c, r) {
    this.c = c;
    this.r = r;
    this.fc = c;
    this.fr = r;
    this.tc = c;
    this.tr = r;
    this.t = 1;
    this.hopping = false;
    this.bump = 0;
    this.queue.length = 0;
    this.ride = null; // lily pad he is standing on
    this.off = 0; // his offset from the pad's centre
    this.drown = false;
    this.sq = 0; // squash offset (negative = flatter)
    this.sqV = 0;
    this.yaw = Math.PI;
    this.yawTarget = Math.PI;
    this.dead = false;
    this.locked = false;
    this.drop = 0; // >0 while falling in from above (spawn)
    this.dropHold = false;
    this.hops = 0;
    this.pose();
  }

  // Visual position (between tiles while hopping).
  get x() {
    return this.fc + (this.tc - this.fc) * this._e();
  }
  get rz() {
    return this.fr + (this.tr - this.fr) * this._e();
  }
  // The row whose traffic can hit him right now.
  get row() {
    return Math.round(this.rz);
  }

  _e() {
    const t = Math.min(1, this.t);
    return t * (2 - t); // ease-out: covers ground early, settles late
  }

  request(dir) {
    if (this.dead || this.locked) return;
    if (this.queue.length < 3) this.queue.push(dir);
  }

  canStand(c, r) {
    const ci = Math.round(c); // on a pad he sits between columns
    if (ci > COLS || ci < -COLS) return false;
    if (r < this.minRow || r > this.maxRow) return false;
    if (blocked.has(`${r},${ci}`)) return false;
    return !!rowAt(r);
  }

  // Start the next queued hop. Returns the direction used (or null).
  _next(onHop) {
    while (this.queue.length) {
      const d = DIRS[this.queue.shift()];
      if (!d) continue;
      this.yawTarget = d.yaw;
      const nr = this.r + d.dr;
      // Only the river keeps fractional columns; everywhere else he snaps back to the grid.
      const tr = rowAt(nr);
      const nc = tr && tr.type === 'river' ? this.c + d.dc : Math.round(this.c + d.dc);
      if (this.canStand(nc, nr)) {
        this.fc = this.c;
        this.fr = this.r;
        this.tc = nc;
        this.tr = nr;
        this.t = 0;
        this.hopping = true;
        this.ride = null;
        this.sq = 0.1; // stretch on takeoff
        this.sqV = 0;
        this.hops++;
        if (onHop) onHop(false);
        return d;
      }
      // Blocked: a small hop on the spot so the press still feels answered.
      this.bump = 1;
      this.sq = -0.08;
      if (onHop) onHop(true);
      return null;
    }
    return null;
  }

  update(dt, { onHop, onLand } = {}) {
    if (this.dead) return;
    if (this.drop > 0 && !this.dropHold) {
      this.drop = Math.max(0, this.drop - dt * 9);
      if (this.drop === 0) {
        this.sqV = -6;
        if (onLand) onLand(true);
      }
    }
    if (this.hopping) {
      this.t += dt / HOP;
      if (this.t >= 1) {
        this.t = 1;
        this.hopping = false;
        this.c = this.tc;
        this.r = this.tr;
        this.fc = this.c;
        this.fr = this.r;
        // Landing squash.
        this.sq = -0.2;
        this.sqV = 0;
        if (onLand) onLand(false);
        // Buffered input goes out on the same frame.
        if (!this.locked) this._next(onHop);
      }
    } else if (!this.locked && this.drop === 0) this._next(onHop);
    // Riding a pad: glide with it, drifting toward its centre.
    if (this.ride && !this.hopping) {
      this.off *= Math.exp(-dt * 7);
      this.c = this.ride.x + this.off;
      this.fc = this.c;
      this.tc = this.c;
    }
    if (this.bump > 0) this.bump = Math.max(0, this.bump - dt / 0.12);
    // Spring back to rest.
    const k = 700;
    const d = 22;
    this.sqV += (-k * this.sq - d * this.sqV) * dt;
    this.sq += this.sqV * dt;
    // Turn fast.
    let dy = this.yawTarget - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * Math.min(1, dt * 28);
    this.pose();
  }

  pose() {
    const m = this.root;
    const e = this._e();
    const t = Math.min(1, this.t);
    const g = groundY(this.fr) + (groundY(this.tr) - groundY(this.fr)) * e;
    const arc = this.hopping ? Math.sin(Math.PI * t) * ARC : 0;
    const bump = Math.sin(Math.PI * (1 - this.bump)) * 0.12 * (this.bump > 0 ? 1 : 0);
    m.position.set(this.x, g + arc + bump + this.drop * 6, -this.rz);
    m.rotation.set(0, this.yaw, 0);
    const sy = 1 + this.sq;
    const sxz = 1 - this.sq * 0.55;
    m.scale.set(sxz, sy, sxz);
  }
}
