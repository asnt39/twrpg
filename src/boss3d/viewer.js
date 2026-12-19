// Model viewer: ?boss3d=1&view=1
//
// Orbit camera around the demon king with the hero standing beside him for scale. No
// fight logic runs; the king just loops whichever clip you pick. The panel is drawn by
// hud.js from `ui.viewer`; hit-testing happens here, in CSS pixels, so it works the same
// with a mouse, a finger or a pen.

import * as THREE from 'three';
import { BOSS_CLIPS } from './clips.js';
import { sfx, SFX_BASE, SFX_EVENTS } from './audio3d.js';

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const VIEWS = [
  ['정면', { yaw: 0, pitch: 0.06, dist: 9.5, ty: 1.95 }],
  ['3/4', { yaw: 0.75, pitch: 0.1, dist: 9.5, ty: 1.95 }],
  ['측면', { yaw: Math.PI / 2, pitch: 0.06, dist: 9.5, ty: 1.95 }],
  ['후면', { yaw: Math.PI, pitch: 0.08, dist: 9.5, ty: 1.95 }],
  ['상체', { yaw: 0.35, pitch: 0.05, dist: 5.2, ty: 2.45 }],
  ['얼굴', { yaw: 0.3, pitch: 0.02, dist: 3.0, ty: 2.95 }],
];

const CLIP_LABELS = {
  Idle: '대기', Combo: '3연격', Thrust: '찌르기', Leap: '도약', Wave: '파동', RuneSlam: '룬 내려찍기',
  Roar: '포효', Stagger: '경직', Riposted: '급소 피격', Intro: '등장', Death: '사망',
};

export function createViewer(ctx) {
  const { scene, cam, bossActor, heroActor, env, glCanvas } = ctx;
  const clips = Object.keys(CLIP_LABELS).filter((n) => BOSS_CLIPS[n]);

  const v = { yaw: 0.75, pitch: 0.1, dist: 9.5, tx: 0, ty: 1.95, tz: 0 };
  const goal = { ...v };
  const st = {
    clip: 'Idle', paused: false, slow: false, light: true, cape: true, hero: true, phase2: false,
  };
  let hold = 0;
  let ph = 0;

  // A light that rides on the camera plus a flat fill, so the armour can be inspected
  // without the arena's moonlight hiding half of it.
  const key = new THREE.DirectionalLight(0xfff1e0, 2.4);
  const fill = new THREE.HemisphereLight(0xffffff, 0x404858, 1.1);
  scene.add(key, key.target, fill);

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
    bossActor.play(name, { fade: 0.2, restart: true });
  }

  function apply() {
    key.visible = st.light;
    fill.visible = st.light;
    if (bossActor.cloth) bossActor.cloth.mesh.visible = st.cape;
    heroActor.root.visible = st.hero;
    if (heroActor.cloth) heroActor.cloth.mesh.visible = st.hero;
  }

  // ------------------------------------------------------------------ sound picker
  // Candidates live in assets/audio/boss/candidates/index.json; index 0 is the synth.
  // Arrows step through and play; the pick is saved and used in the fight as well.
  const SFX_LABELS = { swing: '휘두르기', parry: '패링', slam: '강한 착지' };
  const SFX_TESTS = {
    swing: [['영웅 베기', () => sfx.swing(false, false)], ['영웅 강타', () => sfx.swing(true, false)], ['마왕 베기', () => sfx.swing(true, true)]],
    parry: [['패링 재생', () => sfx.parry()]],
    slam: [['착지 재생', () => sfx.slam()]],
  };
  const cands = {};
  for (const e of SFX_EVENTS) cands[e] = [{ file: null, name: '합성음 (기본)' }];
  fetch(SFX_BASE + 'candidates/index.json')
    .then((r) => (r.ok ? r.json() : {}))
    .then((j) => { for (const e of SFX_EVENTS) if (Array.isArray(j[e])) cands[e].push(...j[e]); })
    .catch(() => {});
  const pickIndex = (e) => Math.max(0, cands[e].findIndex((c) => c.file === sfx.sel[e]));
  async function audition(e, step) {
    const list = cands[e];
    const i = (pickIndex(e) + step + list.length) % list.length;
    sfx.setSample(e, list[i].file);
    if (list[i].file) await sfx._load(list[i].file);
    SFX_TESTS[e][e === 'swing' ? 1 : 0][1]();
  }
  function soundPanel(w, s, bh, gap, out) {
    const pw = Math.min(330 * s, w * 0.42);
    const x0 = w - 18 * s - pw;
    const aw = 38 * s;
    let y = 76 * s;
    out.push({ deco: true, x: x0, y, w: pw, h: 18 * s, label: '효과음 후보 · ◀ ▶ 로 바꾸면 바로 재생 (전투에도 적용)' });
    y += 24 * s;
    for (const e of SFX_EVENTS) {
      const list = cands[e];
      const i = pickIndex(e);
      out.push({ deco: true, x: x0, y, w: pw, h: 16 * s, label: `${SFX_LABELS[e]}  ${i + 1}/${list.length}` });
      y += 20 * s;
      out.push({ x: x0, y, w: aw, h: bh, label: '◀', run: () => audition(e, -1) });
      out.push({ x: x0 + aw + gap, y, w: pw - 2 * (aw + gap), h: bh, label: list[i].name, active: i > 0, run: () => audition(e, 0) });
      out.push({ x: x0 + pw - aw, y, w: aw, h: bh, label: '▶', run: () => audition(e, 1) });
      y += bh + gap;
      const tests = SFX_TESTS[e];
      const tw = (pw - gap * (tests.length - 1)) / tests.length;
      tests.forEach(([label, fn], k) => out.push({ x: x0 + k * (tw + gap), y, w: tw, h: bh * 0.8, label, run: fn }));
      y += bh * 0.8 + gap * 2.5;
    }
  }

  const toggles = [
    ['일시정지', 'paused'], ['0.25배속', 'slow'], ['밝은 조명', 'light'],
    ['망토', 'cape'], ['영웅 비교', 'hero'], ['2페이즈 조명', 'phase2'],
  ];

  // ------------------------------------------------------------------ layout
  let buttons = [];
  function layout(w, h) {
    const s = Math.max(0.8, Math.min(1.3, Math.min(w / 1280, h / 720) * 1.05));
    const bh = Math.max(34, 34 * s);
    const gap = 6 * s;
    const out = [];
    // Clips down the left edge.
    let y = 76 * s;
    const cw = 136 * s;
    for (const n of clips) {
      out.push({ x: 18 * s, y, w: cw, h: bh, label: CLIP_LABELS[n], active: st.clip === n, run: () => playClip(n) });
      y += bh + gap;
    }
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
        goal.dist = Math.max(1.5, Math.min(22, goal.dist * (pinch.d / d)));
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
    goal.dist = Math.max(1.5, Math.min(22, goal.dist * Math.exp(e.deltaY * 0.0012)));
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
    key.position.copy(script.pos).add(new THREE.Vector3(2.5, 3.5, 0));
    key.target.position.copy(script.target);

    ph += ((st.phase2 ? 1 : 0) - ph) * damp(3, dt);
    env.phase = ph;

    const sdt = st.paused ? 0 : dt * (st.slow ? 0.25 : 1);
    if (sdt > 0) {
      bossActor.update(sdt);
      heroActor.update(sdt);
      // One-shot clips replay after a short beat so there is always something to see.
      if (!BOSS_CLIPS[st.clip].loop && bossActor.finished) {
        hold += dt;
        if (hold > 0.8) playClip(st.clip);
      }
    }

    const { s } = layout(size.w, size.h);
    ui.viewer = {
      s, buttons, info,
      title: '마왕 말레키스 · 모델 뷰어',
      hint: '드래그 회전 · 휠/핀치 확대 · 오른쪽 드래그/두 손가락 이동 · 숫자 1~6 시점 · Space 정지',
    };
  }

  apply();
  setView(VIEWS[1][1]);
  return { update, st, setView, playClip, cands, audition, press: (label) => buttons.find((b) => b.label === label && !b.deco)?.run(), get buttons() { return buttons; } };
}
