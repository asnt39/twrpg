// Model viewer: ?boss3d=1&view=1
//
// Orbit camera around the demon king with the hero standing beside him for scale. No
// fight logic runs; the king just loops whichever clip you pick. The panel is drawn by
// hud.js from `ui.viewer`; hit-testing happens here, in CSS pixels, so it works the same
// with a mouse, a finger or a pen.

import * as THREE from 'three';
import { BOSS_CLIPS, BOSS_CLIPS_LAB } from './clips.js';
import { sfx } from './audio3d.js';
import { LAB } from './lab.js';

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const HERO_POS = { x: -3.2, z: 2.2 };
const HERO_YAW = Math.atan2(3.2, -2.2);
const VIEWS = [
  ['정면', { yaw: 0, pitch: 0.06, dist: 9.5, ty: 1.95 }],
  ['3/4', { yaw: 0.75, pitch: 0.1, dist: 9.5, ty: 1.95 }],
  ['측면', { yaw: Math.PI / 2, pitch: 0.06, dist: 9.5, ty: 1.95 }],
  ['후면', { yaw: Math.PI, pitch: 0.08, dist: 9.5, ty: 1.95 }],
  ['상체', { yaw: 0.35, pitch: 0.05, dist: 5.2, ty: 2.45 }],
  ['얼굴', { yaw: 0.3, pitch: 0.02, dist: 3.0, ty: 2.95 }],
  ['영웅 정면', { yaw: HERO_YAW + 0.18, pitch: 0.04, dist: 2.75, tx: HERO_POS.x, ty: 0.86, tz: HERO_POS.z }],
  ['영웅 측면', { yaw: HERO_YAW + Math.PI / 2, pitch: 0.04, dist: 2.85, tx: HERO_POS.x, ty: 0.86, tz: HERO_POS.z }],
  ['영웅 후면', { yaw: HERO_YAW + Math.PI, pitch: 0.05, dist: 2.85, tx: HERO_POS.x, ty: 0.86, tz: HERO_POS.z }],
  ['영웅 얼굴', { yaw: HERO_YAW + 0.12, pitch: 0.02, dist: 1.25, tx: HERO_POS.x, ty: 1.60, tz: HERO_POS.z }],
];

const CLIP_LABELS = {
  Idle: '대기', Combo: '3연격', Thrust: '찌르기', Leap: '도약', Wave: '파동', RuneSlam: '룬 내려찍기',
  BlinkSlash: '일섬 (1페)', DragSweep: '바닥 화염 (2페)',
  Roar: '포효', Stagger: '경직', Riposted: '급소 피격', Intro: '등장', Death: '사망',
};

export function createViewer(ctx) {
  const { scene, cam, bossActor, heroActor, env, fx, glCanvas } = ctx;
  const clipTable = LAB ? BOSS_CLIPS_LAB : BOSS_CLIPS;
  const clips = Object.keys(CLIP_LABELS).filter((n) => clipTable[n]);
  let clipFlags = {};
  const _va = new THREE.Vector3();
  const _vb = new THREE.Vector3();
  const _vc = new THREE.Vector3();
  const _vd = new THREE.Vector3();
  const _prevTip = new THREE.Vector3();
  const _tipDelta = new THREE.Vector3();
  const _extraGoal = new THREE.Vector3();
  const _fwd = new THREE.Vector3(0, 0, 1);
  const _col = new THREE.Color();
  let hasPrevTip = false;
  let capeBillow = 0.45;

  const v = { yaw: 0.75, pitch: 0.1, dist: 9.5, tx: 0, ty: 1.95, tz: 0 };
  const goal = { ...v };
  const st = {
    clip: 'Idle', paused: false, slow: false, light: true, cape: true, hero: true, heroWeapon: true, phase2: false,
  };
  let hold = 0;
  let ph = 0;
  // Lab: after a one-shot clip ends he settles back into Idle (crossfade) before it replays,
  // instead of freezing on the last frame and snapping back to the first.
  let resting = false;
  const FADE_IN = LAB ? 0.32 : 0.2;

  // A light that rides on the camera plus a flat fill, so the armour can be inspected
  // without the arena's moonlight hiding half of it. Lab adds a cool back rim to separate dark steel.
  const key = new THREE.DirectionalLight(0xfff1e0, LAB ? 2.0 : 2.4);
  const fill = new THREE.HemisphereLight(0xffffff, 0x404858, LAB ? 0.85 : 1.1);
  const rimKey = LAB ? new THREE.DirectionalLight(0x88b4ff, 1.85) : null;
  scene.add(key, key.target, fill);
  if (rimKey) scene.add(rimKey, rimKey.target);

  const script = { pos: new THREE.Vector3(), target: new THREE.Vector3(), k: 40 };
  cam.script = script;

  // ------------------------------------------------------------------ actions
  function setView(p) {
    goal.yaw = v.yaw + wrap(p.yaw - v.yaw);
    goal.pitch = p.pitch;
    goal.dist = p.dist;
    goal.ty = p.ty;
    goal.tx = p.tx ?? 0;
    goal.tz = p.tz ?? 0;
  }

  function playClip(name) {
    st.clip = name;
    hold = 0;
    resting = false;
    clipFlags = {};
    hasPrevTip = false;
    capeBillow = 0.45;
    if (fx) {
      fx.bossTrail.emitting = false;
      fx.bossTrailDark.emitting = false;
      if (LAB) fx.clearAll();
    }
    bossActor.play(name, { fade: FADE_IN, restart: true });
  }

  function apply() {
    key.visible = st.light;
    fill.visible = st.light;
    if (rimKey) rimKey.visible = st.light;
    if (bossActor.cloth) bossActor.cloth.mesh.visible = st.cape;
    heroActor.root.visible = st.hero;
    if (heroActor.cloth) heroActor.cloth.mesh.visible = st.hero;
    if (heroActor.rig && heroActor.rig.weapon) heroActor.rig.weapon.visible = st.heroWeapon;
  }

  // ------------------------------------------------------------------ sound test panel
  // Quick playback for the shipped SFX and both boss BGM tracks.
  const SOUND_GROUPS = [
    ['휘두르기 (StarNinjas 2·4)', [['영웅 베기', () => sfx.swing(false, false)], ['영웅 강타', () => sfx.swing(true, false)], ['마왕 베기', () => sfx.swing(true, true)]]],
    ['패링 (StarNinjas 충돌 2·7·9 랜덤)', [['패링 재생', () => sfx.parry()]]],
    ['착지 (SpritePilot 해머 + 중저음)', [['착지 재생', () => sfx.slam()]]],
    ['BGM (전투 페이드 인 / 2페이즈 전환)', [['1페이즈', () => sfx.startMusic(1, { fadeIn: 1.0, restart: true })], ['2페이즈', () => sfx.startMusic(2, { fadeIn: 1.0, restart: true })], ['정지', () => sfx.stopMusic(0.8)]]],
  ];
  function soundPanel(w, s, bh, gap, out) {
    const pw = Math.min(310 * s, w * 0.4);
    const x0 = w - 18 * s - pw;
    let y = 76 * s;
    out.push({ deco: true, x: x0, y, w: pw, h: 18 * s, label: '확정 사운드 테스트' });
    y += 24 * s;
    for (const [heading, tests] of SOUND_GROUPS) {
      out.push({ deco: true, x: x0, y, w: pw, h: 16 * s, label: heading });
      y += 20 * s;
      const tw = (pw - gap * (tests.length - 1)) / tests.length;
      tests.forEach(([label, fn], k) => out.push({ x: x0 + k * (tw + gap), y, w: tw, h: bh * 0.9, label, run: fn }));
      y += bh * 0.9 + gap * 2.4;
    }
  }

  const toggles = [
    ['일시정지', 'paused'], ['0.25배속', 'slow'], ['밝은 조명', 'light'],
    ['망토', 'cape'], ['영웅 비교', 'hero'], ['영웅 검', 'heroWeapon'], ['2페이즈 조명', 'phase2'],
  ];

  // ------------------------------------------------------------------ layout
  let buttons = [];
  function layout(w, h) {
    const s = Math.max(0.8, Math.min(1.3, Math.min(w / 1280, h / 720) * 1.05));
    const bh = Math.max(34, 34 * s);
    const gap = 6 * s;
    const out = [];
    // Views and toggles along the bottom, wrapping upward on narrow screens.
    const rows = [];
    const place = (items, bw) => {
      let row = [];
      let x = 18 * s;
      for (const it of items) {
        if (x + bw > w - 18 * s && row.length) {
          rows.push(row);
          row = [];
          x = 18 * s;
        }
        row.push({ x, w: bw, ...it });
        x += bw + gap;
      }
      if (row.length) rows.push(row);
    };
    place(VIEWS.map(([label, p]) => ({ label, run: () => setView(p), active: false })), 92 * s);
    place(toggles.map(([label, k]) => ({ label, active: st[k], run: () => { st[k] = !st[k]; apply(); } })), 116 * s);
    let by = h - 18 * s - bh;
    for (let i = rows.length - 1; i >= 0; i--) {
      for (const b of rows[i]) out.push({ ...b, y: by, h: bh });
      by -= bh + gap;
    }
    // Clips down the left edge, wrapping into a second column before colliding with bottom rows.
    const yStart = 76 * s;
    const yMax = Math.max(yStart + bh, by - gap);
    let cx = 18 * s;
    let y = yStart;
    const cw = 136 * s;
    for (const n of clips) {
      if (y + bh > yMax && y > yStart) {
        cx += cw + gap;
        y = yStart;
      }
      out.push({ x: cx, y, w: cw, h: bh, label: CLIP_LABELS[n], active: st.clip === n, run: () => playClip(n) });
      y += bh + gap;
    }
    soundPanel(w, s, bh, gap, out);
    buttons = out;
    return { s, out };
  }

  const hit = (x, y) => buttons.find((b) => !b.deco && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

  // ------------------------------------------------------------------ pointers
  const ptrs = new Map();
  let pinch = null;

  const pan = (dx, dy) => {
    const k = v.dist * 0.0013;
    goal.tx -= Math.cos(goal.yaw) * dx * k;
    goal.tz += Math.sin(goal.yaw) * dx * k;
    goal.ty = Math.max(0.2, Math.min(5, goal.ty + dy * k));
  };

  glCanvas.addEventListener('pointerdown', (e) => {
    const b = hit(e.clientX, e.clientY);
    if (b) {
      e.preventDefault();
      ptrs.set(e.pointerId, { btn: true });
      sfx.unlock(); // a tap is a user gesture: the sound picker can play straight away
      b.run();
      return;
    }
    glCanvas.setPointerCapture?.(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey });
    pinch = null;
  });
  glCanvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p || p.btn) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    const drags = [...ptrs.values()].filter((q) => !q.btn);
    if (drags.length >= 2) {
      const [a, b] = drags;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (pinch) {
        goal.dist = Math.max(1.1, Math.min(22, goal.dist * (pinch.d / d)));
        pan(mx - pinch.mx, my - pinch.my);
      }
      pinch = { d, mx, my };
    } else if (p.pan) pan(dx, dy);
    else {
      goal.yaw -= dx * 0.008;
      goal.pitch = Math.max(-0.35, Math.min(1.25, goal.pitch + dy * 0.006));
    }
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    pinch = null;
  };
  glCanvas.addEventListener('pointerup', up);
  glCanvas.addEventListener('pointercancel', up);
  glCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    goal.dist = Math.max(1.1, Math.min(22, goal.dist * Math.exp(e.deltaY * 0.0012)));
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') st.paused = !st.paused;
    const n = Number(e.key);
    if (n >= 1 && n <= VIEWS.length) setView(VIEWS[n - 1][1]);
    apply();
  });

  // ------------------------------------------------------------------ per frame
  function update(dt, ui, size, info) {
    const k = damp(10, dt);
    for (const f of ['yaw', 'pitch', 'dist', 'tx', 'ty', 'tz']) v[f] += (goal[f] - v[f]) * k;
    const cp = Math.cos(v.pitch);
    script.target.set(v.tx, v.ty, v.tz);
    script.pos.set(v.tx + Math.sin(v.yaw) * cp * v.dist, v.ty + Math.sin(v.pitch) * v.dist, v.tz + Math.cos(v.yaw) * cp * v.dist);
    key.position.copy(script.pos).add(_vc.set(2.5, 3.5, 0));
    key.target.position.copy(script.target);
    if (rimKey) {
      _vc.subVectors(script.target, script.pos).setY(0);
      if (_vc.lengthSq() < 1e-6) _vc.set(0, 0, -1);
      _vc.normalize();
      rimKey.position.set(script.target.x + _vc.x * 8 - _vc.z * 3.5, script.target.y + 4.5, script.target.z + _vc.z * 8 + _vc.x * 3.5);
      rimKey.target.position.copy(script.target);
    }

    ph += ((st.phase2 ? 1 : 0) - ph) * damp(3, dt);
    env.phase = ph;

    const sdt = st.paused ? 0 : dt * (st.slow ? 0.25 : 1);
    if (sdt > 0) {
      bossActor.update(sdt);
      heroActor.update(sdt);
      const tip = bossActor.sockets.tip.getWorldPosition(_vb);
      const base = bossActor.sockets.base.getWorldPosition(_va);
      if (LAB && bossActor.cloth && bossActor.cloth.cape) {
        const cape = bossActor.cloth.cape;
        let tipSpd = 0;
        if (hasPrevTip) {
          _tipDelta.subVectors(tip, _prevTip);
          tipSpd = Math.min(28, _tipDelta.length() / Math.max(1e-4, sdt));
          _extraGoal.copy(_tipDelta).multiplyScalar(-0.22 / Math.max(1e-4, sdt));
          const el = _extraGoal.length();
          if (el > 4.5) _extraGoal.multiplyScalar(4.5 / el);
        } else {
          _extraGoal.set(0, 0, 0);
        }
        _prevTip.copy(tip);
        hasPrevTip = true;
        const wantBillow = resting || st.clip === 'Idle' ? 0.45 : 0.65 + Math.min(2.6, tipSpd * 0.12);
        capeBillow += (wantBillow - capeBillow) * damp(7, sdt);
        cape.billowMul = capeBillow;
        cape.extraForce.lerp(_extraGoal, damp(8, sdt));
      }
      // Preview combat VFX so timing & weight read clearly inside the viewer.
      if (fx && !resting) {
        const ct = bossActor.time;
        const root = bossActor.root.position;
        const yaw = bossActor.root.rotation.y;
        _fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
        _vc.set(tip.x, 0.05, tip.z); // tip projected to ground
        let trailOn = false;
        let trailDarkBoost = false;
        if (LAB) {
          if (st.clip === 'Combo') {
            trailOn = (ct >= 1.0 && ct <= 1.26) || (ct >= 1.68 && ct <= 1.98) || (ct >= 2.36 && ct <= 2.76);
            if (!clipFlags.c1 && ct >= 1.17) {
              clipFlags.c1 = true;
              fx.crack(_vc, 2.4);
              fx.dustBurst(_vc, 16, 1.8, 0.7);
              fx.ring(_vc, 4.2, 0.45, _col.setRGB(2.0, 0.5, 0.18));
              fx.flashLight(_vc, 0xff7030, 18, 0.35);
            }
          } else if (st.clip === 'Thrust') {
            trailOn = ct >= 0.98 && ct <= 1.26;
            if (!clipFlags.t1 && ct >= 1.08) {
              clipFlags.t1 = true;
              fx.flash(tip, 1.6, _col.setRGB(3.2, 1.4, 0.6), 0.16);
              fx.parrySparks(tip, _fwd, false);
            }
          } else if (st.clip === 'Leap') {
            if (!clipFlags.l0 && ct >= 0.52) {
              clipFlags.l0 = true;
              fx.dustBurst(root, 12, 1.4, 0.6);
            }
            trailOn = ct >= 1.28 && ct <= 1.52;
            if (!clipFlags.l1 && ct >= 1.42) {
              clipFlags.l1 = true;
              fx.crack(_vc, 3.2);
              fx.ring(_vc, 6.2, 0.55, _col.setRGB(2.4, 0.45, 0.15));
              fx.dustBurst(_vc, 24, 2.4, 0.9);
              fx.flashLight(_vc, 0xff6020, 26, 0.45);
            }
          } else if (st.clip === 'Wave') {
            trailOn = (ct >= 0.46 && ct <= 0.70) || (ct >= 1.04 && ct <= 1.28);
            if (!clipFlags.w1 && ct >= 0.58) {
              clipFlags.w1 = true;
              fx.flash(tip, 1.5, _col.setRGB(2.8, 0.35, 0.2), 0.2);
              fx.flashLight(tip, 0xff3018, 18, 0.35);
              for (let i = 0; i < 16; i++) {
                const sp = 5 + Math.random() * 6;
                fx.sparks.emit(tip.x, tip.y, tip.z, _fwd.x * sp + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2.5, _fwd.z * sp + (Math.random() - 0.5) * 3, 0.3 + Math.random() * 0.2, 1.0);
              }
            }
            if (!clipFlags.w2 && ct >= 1.14) {
              clipFlags.w2 = true;
              fx.flash(tip, 1.5, _col.setRGB(2.8, 0.35, 0.2), 0.2);
              fx.flashLight(tip, 0xff3018, 18, 0.35);
              for (let i = 0; i < 16; i++) {
                const sp = 5 + Math.random() * 6;
                fx.sparks.emit(tip.x, tip.y, tip.z, _fwd.x * sp + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2.5, _fwd.z * sp + (Math.random() - 0.5) * 3, 0.3 + Math.random() * 0.2, 1.0);
              }
            }
          } else if (st.clip === 'RuneSlam') {
            if (!clipFlags.r1 && ct >= 0.76) {
              clipFlags.r1 = true;
              fx.crack(_vc, 2.8);
              fx.dustBurst(_vc, 20, 2.0, 0.85);
              fx.ring(_vc, 4.8, 0.5, _col.setRGB(2.4, 0.32, 0.14));
              fx.flashLight(_vc, 0xff4018, 24, 0.42);
            }
            if (!clipFlags.r2 && ct >= 1.45) {
              clipFlags.r2 = true;
              _vd.set(root.x + _fwd.x * 3.8 - _fwd.z * 1.4, 0.05, root.z + _fwd.z * 3.8 + _fwd.x * 1.4);
              fx.explode(_vd, 1.5);
              _vd.set(root.x + _fwd.x * 3.8 + _fwd.z * 1.4, 0.05, root.z + _fwd.z * 3.8 - _fwd.x * 1.4);
              fx.explode(_vd, 1.5);
            }
          } else if (st.clip === 'BlinkSlash') {
            if (ct >= 0.42 && ct <= 0.72) fx.blinkGather(root, sdt);
            if (!clipFlags.glint && ct >= 0.76) {
              clipFlags.glint = true;
              fx.crossGlint(tip);
              sfx.glint();
            }
            if (!clipFlags.swing && ct >= 1.0) {
              clipFlags.swing = true;
              fx.flash(tip, 1.8, _col.setRGB(4.0, 0.5, 0.25), 0.18);
              sfx.swing(true, true);
            }
            trailOn = ct >= 0.94 && ct <= 1.18;
            trailDarkBoost = trailOn;
          } else if (st.clip === 'DragSweep') {
            if (ct >= 0.55 && ct <= 1.08) {
              fx.bladeFire(base, tip, 95, sdt);
              fx.floorScrape(_vc, _fwd, sdt);
            }
            if (!clipFlags.crack && ct >= 0.78) {
              clipFlags.crack = true;
              fx.crack(_vc, 2.2);
            }
            if (ct >= 1.14 && ct <= 1.44) {
              const nFan = Math.max(1, Math.floor(28 * sdt + Math.random()));
              for (let i = 0; i < nFan; i++) {
                const ang = yaw + (Math.random() - 0.5) * 1.3;
                const dist = 1.6 + Math.random() * 5.2;
                fx.glow.emit({
                  x: root.x + Math.sin(ang) * dist, y: 0.12, z: root.z + Math.cos(ang) * dist,
                  vx: Math.sin(ang) * 2.8, vy: 2.0 + Math.random() * 2.6, vz: Math.cos(ang) * 2.8,
                  life: 0.5 + Math.random() * 0.3, s0: 0.5, s1: 0.08, r: 2.8, g: 0.35, b: 0.1, drag: 2.0,
                });
              }
            }
            if (!clipFlags.fan && ct >= 1.18) {
              clipFlags.fan = true;
              fx.ring(root, 8.5, 0.55, _col.setRGB(2.6, 0.4, 0.1));
              fx.flashLight(tip, 0xff4010, 26, 0.45);
              env.flare = 1.1;
              sfx.swing(true, true);
              sfx.wave();
            }
            trailOn = ct >= 1.06 && ct <= 1.44;
          } else if (st.clip === 'Roar') {
            if (!clipFlags.roar && ct >= 0.75) {
              clipFlags.roar = true;
              fx.ring(root, 7.5, 0.7, _col.setRGB(2.6, 0.25, 0.12));
              _vd.set(root.x, 2.0, root.z);
              fx.flashLight(_vd, 0xff2810, 30, 0.6);
              env.flare = 1.6;
            }
          } else if (st.clip === 'Intro') {
            if (!clipFlags.iDraw && ct >= 0.95) {
              clipFlags.iDraw = true;
              fx.crack(_vc, 2.2);
              fx.dustBurst(_vc, 14, 1.4, 0.65);
              fx.flashLight(_vc, 0xff5520, 16, 0.35);
              sfx.swing(false, true);
            }
            if (ct >= 2.05 && ct <= 3.95) {
              fx.floorScrape(_vc, _fwd, sdt);
            }
            for (const [k, stT] of [['iStep1', 2.45], ['iStep2', 2.85], ['iStep3', 3.25], ['iStep4', 3.65]]) {
              if (!clipFlags[k] && ct >= stT) {
                clipFlags[k] = true;
                fx.dustBurst(root, 6, 0.9, 0.4);
              }
            }
            if (!clipFlags.iSet && ct >= 4.15) {
              clipFlags.iSet = true;
              sfx.swing(false, true);
            }
          }
        } else {
          if (st.clip === 'BlinkSlash') {
            if (ct >= 0.42 && ct <= 0.68 && Math.random() < sdt * 28) {
              fx.dustBurst(root, 2, 1.4, 0.7, [0.16, 0.05, 0.22], 1.1);
            }
            if (!clipFlags.glint && ct >= 0.74) {
              clipFlags.glint = true;
              fx.flash(tip, 1.9, new THREE.Color(6, 0.6, 0.3), 0.32);
              fx.flashLight(tip, 0xff2a10, 14, 0.4);
              sfx.glint();
            }
            if (!clipFlags.swing && ct >= 0.92) {
              clipFlags.swing = true;
              sfx.swing(true, true);
            }
            trailOn = ct >= 0.90 && ct <= 1.16;
          } else if (st.clip === 'DragSweep') {
            if (ct >= 0.55 && ct <= 1.12) {
              fx.bladeFire(base, tip, 90, sdt);
              if (Math.random() < sdt * 32) {
                fx.sparks.emit(_vc.x, _vc.y, _vc.z, (Math.random() - 0.5) * 4, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.3, 1.0);
                fx.dustBurst(_vc, 2, 0.8, 0.45, [0.18, 0.06, 0.04], 0.5);
              }
            }
            if (!clipFlags.swing && ct >= 1.08) {
              clipFlags.swing = true;
              sfx.swing(true, true);
            }
            if (!clipFlags.fan && ct >= 1.16) {
              clipFlags.fan = true;
              for (let k = -3; k <= 3; k++) {
                const ang = k * 0.22;
                const fxD = Math.sin(ang);
                const fzD = Math.cos(ang);
                for (let r = 1; r <= 4; r++) {
                  fx.glow.emit({
                    x: fxD * (1.8 + r * 1.45), y: 0.12, z: fzD * (1.8 + r * 1.45),
                    vx: fxD * 2.4, vy: 2.2 + Math.random() * 2.5, vz: fzD * 2.4,
                    life: 0.55 + Math.random() * 0.35, s0: 0.48, s1: 0.08, r: 2.8, g: 0.35, b: 0.1, drag: 2.0,
                  });
                }
              }
              fx.ring(root, 8.5, 0.55, new THREE.Color(2.6, 0.4, 0.1));
              fx.flashLight(tip, 0xff4010, 26, 0.45);
              env.flare = 1.1;
              sfx.wave();
            }
            trailOn = ct >= 1.04 && ct <= 1.38;
          }
        }
        fx.bossTrail.emitting = trailOn;
        fx.bossTrailDark.emitting = trailOn;
        fx.bossTrailDark.mat.uniforms.uInt.value = trailDarkBoost ? 1.15 : 0.72;
        if (trailOn) fx.bossSwingSparks(base, tip, st.clip === 'DragSweep' || st.phase2);
      }
      // One-shot clips replay after a short beat so there is always something to see.
      if (LAB && !clipTable[st.clip].loop) {
        if (!resting && bossActor.finished) {
          resting = true;
          hold = 0;
          if (fx) {
            fx.bossTrail.emitting = false;
            fx.bossTrailDark.emitting = false;
          }
          bossActor.play('Idle', { fade: 0.45, restart: true });
        } else if (resting) {
          hold += sdt;
          if (hold > 1.1) playClip(st.clip);
        }
      } else if (!clipTable[st.clip].loop && bossActor.finished) {
        hold += dt;
        if (hold > 0.8) playClip(st.clip);
      }
    }

    const { s } = layout(size.w, size.h);
    ui.viewer = {
      s, buttons, info,
      title: LAB ? '마왕 오로팜 · 모델 뷰어' : '마왕 오로팜 · 모델 뷰어 (구버전 비교)',
      hint: '드래그 회전 · 휠/핀치 확대 · 오른쪽 드래그/두 손가락 이동 · 숫자 1~6 시점 · Space 정지',
    };
  }

  apply();
  setView(VIEWS[1][1]);
  return { update, st, setView, playClip, get phase() { return ph; }, get resting() { return resting; }, press: (label) => buttons.find((b) => b.label === label && !b.deco)?.run(), get buttons() { return buttons; } };
}
