// Traffic: every road lane runs a steady stream of stainless wedge trucks (own speed, own
// gaps), every air lane sends a red hover roadster through every few seconds. A roadster is
// always announced first: the lane lights up with scrolling red chevrons and its shadow races
// ahead of it on the asphalt, growing as the car drops toward the road.

import * as THREE from 'three';
import { ROWS, VIEW_COLS, ROAD_Y } from './world.js';
import { truckModel, roadsterModel } from './models.js';

const SPAN = VIEW_COLS + 4; // vehicles live in x ∈ [-SPAN, SPAN]
const HOVER_Y = 0.42;
const WARN = 1.05; // seconds of warning before a roadster appears

export class Traffic {
  constructor(scene, tex, fx, audio) {
    this.scene = scene;
    this.tex = tex;
    this.fx = fx;
    this.audio = audio;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.lanes = [];
    this.pool = { truck: [], roadster: [] };
    this.hero = null; // { x, row } for pass-by sounds
    this.t = 0;

    const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: tex.blob, transparent: true, depthWrite: false, opacity: 0.55 });
    this.blobMat = blobMat;
    this.blobGeo = new THREE.PlaneGeometry(1, 1);
    this.blobGeo.rotateX(-Math.PI / 2);
    this.warnGeo = new THREE.PlaneGeometry(VIEW_COLS * 2 + 1, 0.86);
    this.warnGeo.rotateX(-Math.PI / 2);

    for (const row of ROWS) {
      if (row.type !== 'road' && row.type !== 'air') continue;
      const lane = { row, r: row.r, z: -row.r, dir: row.dir, speed: row.speed, type: row.type, cars: [], timer: 0, warn: null };
      if (row.type === 'air') {
        const t = tex.chevron.clone();
        t.needsUpdate = true;
        t.repeat.set((VIEW_COLS * 2 + 1) / 1.6, 1);
        if (row.dir < 0) t.center.set(0.5, 0.5), (t.rotation = Math.PI);
        const m = new THREE.Mesh(this.warnGeo, new THREE.MeshBasicMaterial({ color: 0xff2a2a, map: t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
        m.position.set(0, ROAD_Y + 0.02, lane.z);
        m.renderOrder = 2;
        this.group.add(m);
        lane.warn = m;
        lane.timer = 0.6 + Math.random() * 1.6;
      }
      this.lanes.push(lane);
    }
    // Pre-fill road lanes so traffic is already flowing on the first frame.
    for (const lane of this.lanes) {
      if (lane.type !== 'road') continue;
      let x = -SPAN + Math.random() * 3;
      while (x < SPAN) {
        this._spawn(lane, lane.dir > 0 ? x : -x);
        x += this._gap(lane);
      }
      lane.timer = Math.random() * 1.5;
    }
  }

  _gap(lane) {
    const [a, b] = lane.row.gap;
    return a + Math.random() * (b - a);
  }

  _take(kind) {
    const p = this.pool[kind];
    const free = p.find((v) => !v.live);
    if (free) return free;
    const mesh = kind === 'truck' ? truckModel(this.tex) : roadsterModel(this.tex);
    const blob = new THREE.Mesh(this.blobGeo, this.blobMat.clone());
    blob.renderOrder = 1;
    const v = { kind, mesh, blob, live: false, x: 0, len: mesh.userData.len, lane: null, passed: false, spin: 0, wind: 0 };
    this.group.add(mesh, blob);
    p.push(v);
    return v;
  }

  _spawn(lane, x) {
    const v = this._take(lane.type === 'air' ? 'roadster' : 'truck');
    v.live = true;
    v.lane = lane;
    v.x = x;
    v.passed = false;
    v.speed = lane.speed * (lane.type === 'air' ? 1 : 0.94 + Math.random() * 0.12);
    v.mesh.visible = true;
    v.blob.visible = true;
    v.mesh.rotation.y = lane.dir > 0 ? 0 : Math.PI;
    v.mesh.position.set(x, lane.type === 'air' ? HOVER_Y : ROAD_Y, lane.z);
    lane.cars.push(v);
    return v;
  }

  _kill(v) {
    v.live = false;
    v.mesh.visible = false;
    v.blob.visible = false;
    const cars = v.lane.cars;
    cars.splice(cars.indexOf(v), 1);
  }

  update(dt, t) {
    this.t = t;
    for (const lane of this.lanes) {
      // Spawning.
      lane.timer -= dt;
      if (lane.type === 'road') {
        if (lane.timer <= 0) {
          this._spawn(lane, -lane.dir * SPAN);
          lane.timer = this._gap(lane) / lane.speed;
        }
      } else {
        const [a, b] = lane.row.every;
        if (lane.timer <= WARN && !lane.warned) {
          lane.warned = true;
          if (this.audio) this.audio.warn(Math.abs(lane.r - (this.hero ? this.hero.row : 0)));
        }
        if (lane.timer <= 0) {
          this._spawn(lane, -lane.dir * SPAN);
          lane.warned = false;
          lane.timer = a + Math.random() * (b - a);
        }
        // Warning strip: on while announced or while a car is on the road.
        const on = lane.timer <= WARN || lane.cars.some((v) => Math.abs(v.x) < 13);
        const target = on ? 0.55 + 0.35 * (Math.sin(t * 18) > 0 ? 1 : 0) : 0;
        lane.warn.material.opacity += (target - lane.warn.material.opacity) * Math.min(1, dt * 14);
        lane.warn.material.map.offset.x -= dt * 2.2;
        lane.warn.visible = lane.warn.material.opacity > 0.01;
      }
      // Movement.
      for (let i = lane.cars.length - 1; i >= 0; i--) {
        const v = lane.cars[i];
        v.x += lane.dir * v.speed * dt;
        if ((lane.dir > 0 && v.x > SPAN + 2) || (lane.dir < 0 && v.x < -SPAN - 2)) {
          this._kill(v);
          continue;
        }
        this._pose(v, dt, t);
      }
    }
  }

  _pose(v, dt, t) {
    const lane = v.lane;
    const m = v.mesh;
    if (v.kind === 'truck') {
      m.position.x = v.x;
      // Heavy: a slow body bob, wheels turning with distance.
      m.position.y = ROAD_Y + Math.abs(Math.sin(v.x * 1.7)) * 0.012;
      v.spin -= (v.speed * dt) / m.userData.wheelR;
      for (const w of m.userData.wheels) w.rotation.z = v.spin;
      v.blob.position.set(v.x, ROAD_Y + 0.012, lane.z);
      v.blob.scale.set(3.1, 1, 1.25);
      v.blob.material.opacity = 0.35;
      // Wind streaks peeling off the tail.
      v.wind += dt;
      if (v.wind > 0.07 && Math.abs(v.x) < VIEW_COLS) {
        v.wind = 0;
        if (this.fx) this.fx.wind(v.x - lane.dir * 1.45, 0.3 + Math.random() * 0.7, lane.z + (Math.random() - 0.5) * 0.9, -lane.dir, v.speed);
      }
    } else {
      // Dives in from altitude toward the play area, then hovers low: bob, roll, pads pulse.
      const dive = Math.min(3.6, Math.max(0, Math.abs(v.x) - 7) * 0.32);
      const h = HOVER_Y + dive + Math.sin(t * 9 + v.x) * 0.05;
      m.position.set(v.x, ROAD_Y + h, lane.z);
      m.rotation.x = Math.sin(t * 5 + v.x * 0.3) * 0.03;
      for (const p of m.userData.pads) p.scale.setScalar(0.9 + 0.15 * Math.sin(t * 30 + p.position.x));
      for (const c of m.userData.thrust) c.scale.set(1, 0.7 + Math.random() * 0.6, 1);
      // Shadow: wide and faint while it is high, tight and dark once it is down at head height.
      v.blob.position.set(v.x, ROAD_Y + 0.016, lane.z);
      const up = h - HOVER_Y;
      const s = 1 + up * 0.22;
      v.blob.scale.set(2.7 * s, 1, 1.2 * s);
      v.blob.material.opacity = 0.66 / (1 + up * 0.8);
      // Nose down while diving in, nose up while climbing away.
      m.rotation.z = -Math.min(0.25, dive * 0.08) * (v.x * lane.dir < 0 ? 1 : -1);
      v.wind += dt;
      if (v.wind > 0.03 && Math.abs(v.x) < VIEW_COLS && this.fx) {
        v.wind = 0;
        this.fx.wind(v.x - lane.dir * 1.3, h + 0.2 + Math.random() * 0.3, lane.z + (Math.random() - 0.5) * 0.7, -lane.dir, v.speed * 0.8, true);
      }
    }
    // Pass-by sound once, when it crosses the hero's column on or near his row.
    if (!v.passed && this.hero && this.audio) {
      const dx = (this.hero.x - v.x) * lane.dir;
      if (dx < 1.5 && dx > -1) {
        v.passed = true;
        const dr = Math.abs(lane.r - this.hero.row);
        if (dr <= 3) v.kind === 'truck' ? this.audio.truckPass(dr, v.speed) : this.audio.roadsterPass(dr);
      }
    }
  }

  // Returns the vehicle overlapping (x, row), or null.
  hit(x, row, halfW = 0.28) {
    for (const lane of this.lanes) {
      if (lane.r !== row) continue;
      for (const v of lane.cars) {
        if (Math.abs(x - v.x) < v.len / 2 + halfW - 0.08) return v;
      }
    }
    return null;
  }

  // Story beat: one truck at full speed down a given z (the shoulder). Not part of a lane.
  rogueTruck(z, dir, speed) {
    const mesh = truckModel(this.tex);
    const blob = new THREE.Mesh(this.blobGeo, this.blobMat.clone());
    blob.scale.set(3.1, 1, 1.25);
    blob.material.opacity = 0.35;
    this.group.add(mesh, blob);
    const v = { mesh, blob, x: -dir * (SPAN + 2), z, dir, speed, spin: 0, wind: 0 };
    mesh.rotation.y = dir > 0 ? 0 : Math.PI;
    this.rogue = v;
    return v;
  }

  updateRogue(dt, y) {
    const v = this.rogue;
    if (!v) return;
    v.x += v.dir * v.speed * dt;
    v.mesh.position.set(v.x, y, v.z);
    v.blob.position.set(v.x, y + 0.012, v.z);
    v.spin -= (v.speed * dt) / v.mesh.userData.wheelR;
    for (const w of v.mesh.userData.wheels) w.rotation.z = v.spin;
    v.wind += dt;
    if (v.wind > 0.03 && this.fx) {
      v.wind = 0;
      this.fx.wind(v.x - v.dir * 1.45, 0.3 + Math.random() * 0.7, v.z + (Math.random() - 0.5) * 0.9, -v.dir, v.speed);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    const seen = new Set();
    this.group.traverse((o) => {
      if (o.geometry && !seen.has(o.geometry)) {
        seen.add(o.geometry);
        o.geometry.dispose();
      }
      if (o.material && !seen.has(o.material)) {
        seen.add(o.material);
        if (o.material.map && !seen.has(o.material.map)) {
          seen.add(o.material.map);
          o.material.map.dispose();
        }
        o.material.dispose();
      }
    });
  }
}
