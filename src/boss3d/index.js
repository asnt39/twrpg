// Act 3: the demon king, in a genre he was not invited to.
// A full-screen Three.js overlay that takes over from the 320x180 canvas. Nothing in
// the 2D game is touched; this module only hides #game while it runs.
//
// Flow: loading -> title (needs a gesture for audio) -> intro cinematic -> fight
//       -> dead (retry) | victory -> he teleports out, a portal opens where the hero came in
//       -> walk into it -> white-out -> src/crossy/ (the next genre) takes over the page.

import * as THREE from 'three';
import { setMaxAnisotropy, metalSet, mailSet, clothSet, bladeRuneTex, heroTexSets } from './textures.js';
import { makeMaterials, BOSS_AURA } from './characters.js';
import { loadActor } from './models.js';
import { buildEnvironment } from './environment.js';
import { FX } from './fx.js';
import { Player, PLAYER_CFG } from './player.js';
import { Boss, BOSS_CFG, ATTACKS } from './boss.js';
import { LAB, labCfg, attackPulse } from './lab.js';
import { SoulsCamera } from './camera.js';
import { Input3D } from './input3d.js';
import { buildComposer } from './post.js';
import { mergeRig } from './merge.js';
import { Hud, loadHudFonts } from './hud.js';
import { createViewer } from './viewer.js';
import { sfx } from './audio3d.js';
import { Portal } from './portal.js';

const STEP = 1 / 60;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const damp = (k, dt) => 1 - Math.exp(-k * dt);

let running = null;

export async function startBoss3D(opts = {}) {
  if (running) return running;
  running = boot(opts);
  return running;
}

async function boot(opts) {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const quality = params.get('q') === 'low' || params.get('q') === 'high' ? params.get('q') : coarse ? 'low' : 'high';
  const prCap = Number(params.get('pr')) || (quality === 'high' ? 1.75 : 1.5);
  const dynRes = params.get('dyn') !== '0';
  labCfg.quality = quality;

  // ---------------------------------------------------------------- DOM
  const deferReveal = !!opts.deferReveal;
  const old = document.getElementById('game');
  if (old && !deferReveal) old.style.display = 'none';
  if (!deferReveal) document.body.style.background = '#000';
  const host = document.createElement('div');
  host.id = 'boss3d';
  host.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:#000;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;z-index:40;' + (deferReveal ? 'opacity:0;pointer-events:none;' : '');
  const glCanvas = document.createElement('canvas');
  glCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  const hudCanvas = document.createElement('canvas');
  hudCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
  const subEl = document.createElement('div');
  subEl.id = 'boss3d-sub';
  subEl.style.cssText = [
    'position:absolute',
    'top:clamp(18px,5.5vh,46px)',
    'left:50%',
    'transform:translateX(-50%)',
    'width:min(88vw,780px)',
    'text-align:center',
    'pointer-events:none',
    'z-index:5',
    'background:none',
    'border:none',
    'padding:0',
    'margin:0',
    "font-family:'Nanum Myeongjo','Noto Serif KR','Batang','AppleMyungjo',serif",
    'font-weight:700',
    'font-size:clamp(15px,2.2vw,24px)',
    'line-height:1.4',
    'letter-spacing:0.04em',
    'color:#c42828',
    'text-shadow:0 1px 2px rgba(0,0,0,0.92),0 0 6px rgba(0,0,0,0.6)',
    'opacity:0',
    'transition:opacity 0.28s ease',
  ].join(';');
  host.append(glCanvas, hudCanvas, subEl);
  document.body.appendChild(host);

  const hud = new Hud(hudCanvas);
  const ui = {
    mode: 'loading', loadingText: '', touch: coarse, rotate: false, letterbox: 0, showHud: 0, nameCard: 0,
    player: {}, boss: { name: BOSS_CFG.name }, lock: { visible: false }, banner: null, endCard: null,
    hint: 0, hintText: '', muted: false, touchLayout: null, touchHeld: {}, stick: null, locked: true,
  };
  let cssW = 1;
  let cssH = 1;
  const sizeHud = () => {
    const forcedLand = coarse && window.innerHeight > window.innerWidth;
    cssW = forcedLand ? window.innerHeight : window.innerWidth;
    cssH = forcedLand ? window.innerWidth : window.innerHeight;
    hud.resize(cssW, cssH, Math.min(window.devicePixelRatio || 1, 2));
  };
  sizeHud();
  const say = async (text) => {
    if (deferReveal) return;
    ui.loadingText = text;
    hud.draw(ui, 0);
    await nextFrame();
    await nextFrame();
  };
  await say('마왕이 결투장을 급조하는 중');

  // ---------------------------------------------------------------- renderer
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  } catch (e) {
    ui.loadingText = 'WebGL을 사용할 수 없는 환경이야. 다른 브라우저로 열어 줘';
    hud.draw(ui, 0);
    throw e;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap is deprecated since r182; PCFShadowMap is the soft filter now.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, prCap);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(cssW, cssH, false);
  setMaxAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, cssW / cssH, 0.1, 420);

  await say('돌바닥에 이끼를 심는 중');
  const tex = {
    metal: metalSet(quality === 'high' ? 512 : 256),
    forged: metalSet(quality === 'high' ? 512 : 256, { dent: 0.12, cells: 34, rough: 0.3, scratches: 700 }),
    mail: mailSet(quality === 'high' ? 256 : 128, 24),
    clothHero: clothSet(quality === 'high' ? 512 : 256, 0.18, 81),
    clothBoss: clothSet(quality === 'high' ? 512 : 256, 0.3, 133),
    heroTex: heroTexSets(quality === 'high' ? 256 : 128),
    bladeRunes: bladeRuneTex(),
  };
  // Viewer lab: a brighter, less torn, heavier burgundy cape with worn gold trim (see lab.js).
  if (LAB) tex.clothBossLab = clothSet(quality === 'high' ? 512 : 256, 0.12, 133, { bright: 2.35, goldTrim: true });
  const mat = makeMaterials(tex);
  const env = buildEnvironment(scene, renderer, { quality, metalNormal: tex.metal.normalMap });
  env.sealScale = LAB ? 0.45 : 1;
  // The way back out, behind where the hero walked in (player spawn is z = -8.5).
  const portal = new Portal(scene, new THREE.Vector3(0, 0, -11.6), new THREE.Vector3(0, 0, 0));

  await say('마왕이 갑옷을 입는 중');
  const [heroActor, bossActor] = await Promise.all([loadActor('hero', mat), loadActor('boss', mat)]);
  // Built-in rigs are dozens of rigid parts per bone: bake them (GLB actors are already merged).
  for (const a of [heroActor, bossActor]) if (a.rig && params.get('merge') !== '0') mergeRig(a.rig);
  heroActor.addTo(scene);
  bossActor.addTo(scene);
  const eyeBase = mat.eye.color.clone();

  const fx = new FX(scene, env.dotTex, quality);
  const input = new Input3D(host);
  const cam = new SoulsCamera(camera, env.pillars);
  const { composer, bloom, film } = buildComposer(renderer, scene, camera, quality, { halfBloom: LAB });
  const fontsReady = loadHudFonts();

  // ---------------------------------------------------------------- game object
  const time = { hitstop: 0, slowT: 0, slowScale: 1, sim: 0, real: 0 };
  const stats = { start: 0, deaths: 0, parries: 0, ripostes: 0, hitsTaken: 0 };
  const post = { hurt: 0, split: 0, fade: 0, desat: 0 };
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const _c = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _mv = new THREE.Vector3();
  const _titlePos = new THREE.Vector3();
  const _titleTarget = new THREE.Vector3(0, 1.8, 6);
  const _titleScript = { pos: _titlePos, target: _titleTarget, k: 2 };
  const _bossJointVecs = [];
  const _bossJointPts = [];
  const _heroJointVecs = [];
  const _heroJointPts = [];
  const _held = {};

  const INTRO_SUBS = [
    '어떠냐. 이제야 좀 검을 맞댈 만하지 않느냐.',
    '검을 쥐어라, 용사여.',
  ];
  const PHASE2_SUBS = [
    '...임시로 빚은 전장치고는 제법 버티는군.',
    '좋다. 나도 장난을 거두겠다.',
  ];
  const COMBAT_SUBS = {
    parry: [
      '...제법이군.',
      '쳐냈느냐.',
      '그 손끝, 아직 무뎌지지 않았구나.',
      '2D 판떼기에서 배운 칼질치고는 봐줄 만해.',
      '흠. 방금 소리는 마음에 들었어.',
    ],
    hit: [
      '느리다.',
      '고작 그 정도냐.',
      '프레임 하나 차이로 늦었구나.',
      '이 입체감이 아직도 어색한가?',
      '눈으로 쫓지 말고, 죽지 않으려 발버둥 쳐 봐라.',
    ],
    far: [
      '도망만 쳐서는 아무것도 베지 못한다.',
      '앞으로 나와라.',
      '화면 구석으로 숨어도 카메라는 너를 따라간다.',
      '넓어진 무대가 아깝구나. 칼을 맞대러 와라.',
    ],
    stagger: [
      '크윽...! 이 몸의 자세가...!',
      '건방진 놈, 지금이 기회라 생각하느냐.',
      '허... 한 번쯤은 허를 찔려 주마.',
    ],
    blink: [
      '눈을 떼지 마라.',
      '등 뒤가 비었군.',
      '이 꼴로도 내 속도를 따라오겠느냐?',
    ],
    lowHp: [
      '이... 임시로 빚은 몸이 벌써 비명을 지르는군.',
      '좋다, 용사여. 이제야 진짜 결투 같구나!',
      '마지막 한 수까지 전부 쏟아 부어라!',
    ],
    empowered: [
      '열 번을 쳐냈다고...? 그 검에 내 무게가 실렸구나.',
      '흥, 재미있게 됐어. 한 방 제대로 꽂아 봐라!',
    ],
  };
  const SUB_COOLDOWN = 5.5;
  const sub = {
    text: '',
    until: 0,
    lastCombatAt: -99,
    used: new Set(), // every line spoken this fight: never repeated, silence once a pool runs dry
    queue: [],
    farTime: 0,
    show(text, dur = 2.4, { force = false } = {}) {
      if (!force && time.real - this.lastCombatAt < SUB_COOLDOWN) return false;
      if (!force) this.lastCombatAt = time.real;
      this.text = text;
      this.until = time.real + dur;
      subEl.textContent = text;
      subEl.style.opacity = '1';
      return true;
    },
    combat(kind) {
      if (mode !== 'fight' || !game.fighting || !boss.alive || !player.alive) return;
      if (this.queue.length > 0) return;
      const list = COMBAT_SUBS[kind];
      if (!list || !list.length) return;
      const fresh = list.filter((l) => !this.used.has(l));
      if (!fresh.length) return;
      const line = fresh[Math.floor(Math.random() * fresh.length)];
      if (this.show(line, 2.2)) this.used.add(line);
    },
    playSeq(all, stepDur = 1.85) {
      const lines = all.filter((l) => !this.used.has(l));
      if (!lines.length) return;
      for (const l of lines) this.used.add(l);
      this.queue = lines.slice(1).map((line, i) => ({
        at: time.real + stepDur * (i + 1),
        text: line,
        dur: stepDur,
      }));
      this.lastCombatAt = time.real;
      this.show(lines[0], stepDur - 0.05, { force: true });
    },
    clear() {
      this.queue.length = 0;
      this.until = 0;
      this.text = '';
      this.farTime = 0;
      subEl.style.opacity = '0';
    },
    update() {
      while (this.queue.length && time.real >= this.queue[0].at) {
        const next = this.queue.shift();
        this.show(next.text, next.dur, { force: true });
      }
      if (this.text && time.real >= this.until) {
        this.text = '';
        subEl.style.opacity = '0';
      }
    },
  };

  const DIFFICULTIES = {
    hard: { id: 'hard', label: '하드', bossHp: 2500, playerHp: 200, parryCooldown: 2, aoeRollGrace: 0 },
    normal: { id: 'normal', label: '노말', bossHp: 1875, playerHp: 250, parryCooldown: 0, aoeRollGrace: 0.28 },
  };
  let diffChoiceSel = 'normal';
  let diffChoicePick = null;

  const game = {
    scene, env, fx, cam, input, quality, renderer, camera,
    difficulty: 'hard',
    diffCfg: DIFFICULTIES.hard,
    player: null,
    boss: null,
    fighting: false,

    // Stick/WASD in camera space, flattened. Uses the unshaken camera frame.
    moveDir(inp) {
      const fx_ = cam.target.x - cam.pos.x;
      const fz_ = cam.target.z - cam.pos.z;
      const l = Math.hypot(fx_, fz_) || 1;
      const fX = fx_ / l;
      const fZ = fz_ / l;
      // right = forward x up
      const rX = -fZ;
      const rZ = fX;
      return _mv.set(fX * inp.move.y + rX * inp.move.x, 0, fZ * inp.move.y + rZ * inp.move.x);
    },

    hitstop(s) {
      time.hitstop = Math.max(time.hitstop, s);
    },

    slowmo(scale, dur) {
      time.slowScale = time.slowT > 0 ? Math.min(time.slowScale, scale) : scale;
      time.slowT = Math.max(time.slowT, dur);
    },

    // Every hit the demon king lands (or tries to) comes through here.
    resolveBossHit(h) {
      const p = game.player;
      const out = p.receive(h);
      const from = h.from;
      p.chest(_a);
      const dir = _b.set(from.x - p.pos.x, 0, from.z - p.pos.z);
      if (dir.lengthSq() < 1e-6) dir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      dir.normalize();
      const contact = _c.copy(_a).addScaledVector(dir, 0.55);
      contact.y = h.source === 'wave' ? (h.vertical ? 1.4 : 1.1) : 1.25;
      switch (out) {
        case 'parried': {
          stats.parries++;
          p.parryCount = (p.parryCount || 0) + 1;
          fx.parrySparks(contact, dir, true);
          game.hitstop(0.09);
          game.slowmo(0.25, 0.25);
          cam.fovPunch(-7);
          cam.addTrauma(0.32);
          post.split = 0.012;
          sfx.parry();
          if (p.parryCount === 10) {
            fx.flash(contact, 2.2, new THREE.Color(3.2, 2.4, 0.9), 0.3);
            fx.flashLight(contact, 0xffd060, 24, 0.45);
            fx.ring(p.pos, 4.6, 0.45, new THREE.Color(2.8, 2.0, 0.7));
            sfx.glint();
            showHint('패링 10회 달성 — 강타 각성 (피해 2배)', 3.8);
            sub.combat('empowered');
          } else {
            sub.combat('parry');
          }
          if (h.source === 'blade') game.boss.onDeflected(h);
          else game.boss.addPosture((h.posture || 8) * 0.6);
          break;
        }
        case 'blocked':
          fx.blockSparks(contact, dir);
          sfx.block();
          game.hitstop(0.05);
          cam.addTrauma(0.2);
          if (h.source === 'blade') game.boss.addPosture((h.posture || 10) * 0.25);
          break;
        case 'guardbreak':
          fx.blockSparks(contact, dir);
          fx.hitBurst(contact, _d.copy(dir).negate(), 'hero', false);
          sfx.block();
          sfx.hurt();
          game.hitstop(0.07);
          cam.addTrauma(0.45);
          post.hurt = Math.max(post.hurt, 0.7);
          stats.hitsTaken++;
          break;
        case 'hit': {
          const heavy = h.knock || h.dmg >= 30;
          fx.hitBurst(contact, _d.copy(dir).negate(), 'hero', heavy);
          sfx.hit(heavy, false);
          sfx.hurt();
          game.hitstop(heavy ? 0.09 : 0.06);
          cam.addTrauma(heavy ? 0.6 : 0.4);
          post.hurt = 1;
          post.split = Math.max(post.split, heavy ? 0.008 : 0.004);
          stats.hitsTaken++;
          sub.combat('hit');
          break;
        }
        default:
          break;
      }
      return out;
    },

    onPlayerHitBoss({ dmg, posture, contact, heavy, empowered }) {
      const b = game.boss;
      b.takeHit(dmg, posture);
      const dir = _b.set(game.player.pos.x - b.pos.x, 0.25, game.player.pos.z - b.pos.z).normalize();
      fx.hitBurst(contact, dir, 'boss', heavy);
      if (empowered) {
        fx.parrySparks(contact, dir, true);
        fx.flashLight(contact, 0xffd268, 24, 0.38);
      }
      sfx.hit(heavy, true);
      game.hitstop(empowered ? 0.105 : heavy ? 0.075 : 0.045);
      cam.addTrauma(empowered ? 0.52 : heavy ? 0.3 : 0.12);
      if (empowered) cam.fovPunch(-6);
      else if (heavy) cam.fovPunch(-3);
      if (!game._lowHpSub && b.phase === 2 && b.hp > 0 && b.hp / b.maxHp <= 0.3) {
        game._lowHpSub = true;
        sub.combat('lowHp');
      }
    },

    onBossBlinkVanish() {
      sub.combat('blink');
    },

    onBossStagger() {
      const b = game.boss;
      b.lockPoint(_a);
      fx.parrySparks(_a, _b.set(0, 1, 0), true);
      fx.flashLight(_a, 0xffd0a0, 16, 0.3);
      sfx.parry();
      game.hitstop(0.1);
      game.slowmo(0.35, 0.45);
      cam.addTrauma(0.45);
      cam.fovPunch(-5);
      post.split = 0.01;
      sub.combat('stagger');
      if (!game._staggerHinted) {
        game._staggerHinted = true;
        showHint(coarse ? '자세 붕괴 — 가까이서 베기: 치명타' : '자세 붕괴 — 가까이서 베기(J): 치명타', 3.2);
      }
    },

    onRiposteStart() {
      const b = game.boss;
      b.onRiposted();
      stats.ripostes++;
      // Pick the side nearest the current camera so the finisher never flips 180°.
      const fxB = Math.sin(b.yaw);
      const fzB = Math.cos(b.yaw);
      const mid = new THREE.Vector3(b.pos.x + fxB * 0.95, 1.45, b.pos.z + fzB * 0.95);
      const dotSide = (cam.pos.x - mid.x) * fzB + (cam.pos.z - mid.z) * (-fxB);
      const side = dotSide >= 0 ? 1 : -1;
      game._riposteCam = { t: 0, dur: 1.75, side, baseYaw: b.yaw, mid };
      cam.script = {
        pos: cam.pos.clone(),
        target: mid.clone(),
        k: 7.5,
      };
      cineUntil = time.real + 1.8;
    },

    onRiposteStab() {
      const b = game.boss;
      b.riposteDamage(0.04);
      b.lockPoint(_a);
      fx.hitBurst(_a, _b.set(game.player.pos.x - b.pos.x, 0.3, game.player.pos.z - b.pos.z).normalize(), 'boss', true);
      fx.flashLight(_a, 0xff3010, 10, 0.25);
      sfx.hit(true, true);
      game.hitstop(0.12);
      cam.addTrauma(0.35);
      cam.fovPunch(-4);
    },

    onRiposteRip() {
      const b = game.boss;
      b.riposteDamage(0.07);
      b.lockPoint(_a);
      const d = _b.set(game.player.pos.x - b.pos.x, 0.5, game.player.pos.z - b.pos.z).normalize();
      fx.hitBurst(_a, d, 'boss', true);
      fx.hitBurst(_a, d, 'boss', true);
      fx.flashLight(_a, 0xff2008, 16, 0.4);
      sfx.deathblow();
      const lethal = b.hp <= 0;
      if (lethal) {
        sfx.slam();
        fx.ring(b.pos, 7.5, 0.55, new THREE.Color(2.6, 1.9, 0.9));
        fx.crack(b.pos, 3.8);
      }
      game.hitstop(lethal ? 0.18 : 0.11);
      game.slowmo(lethal ? 0.2 : 0.3, lethal ? 0.45 : 0.35);
      cam.addTrauma(lethal ? 0.85 : 0.6);
      cam.fovPunch(lethal ? -10 : -7);
      post.split = lethal ? 0.018 : 0.012;
    },

    onFinalBlowStart(contact, b) {
      game._finalBlow = true;
      b.startFinalBlow();
      fx.flash(contact, 1.6, new THREE.Color(3.2, 2.5, 1.4), 0.25);
      fx.flashLight(contact, 0xffdfa0, 18, 0.4);
      sfx.glint();
      // Low sweeping side angle framing hero & boss for the finishing cut.
      const fxB = Math.sin(b.yaw);
      const fzB = Math.cos(b.yaw);
      const mid = _a.set(b.pos.x + fxB * 1.1, 0, b.pos.z + fzB * 1.1);
      const sx = fzB;
      const sz = -fxB;
      cam.script = {
        pos: new THREE.Vector3(mid.x + sx * 4.4 + fxB * 1.6, 1.65, mid.z + sz * 4.4 + fzB * 1.6),
        target: new THREE.Vector3(mid.x, 1.55, mid.z),
        k: 7.5,
      };
      cineUntil = time.real + 1.5;
      game.slowmo(0.55, 0.55);
      cam.fovPunch(-4);
    },

    onFinalBlowImpact() {
      const b = game.boss;
      const p = game.player;
      const at = p.fbContact ? p.fbContact.clone() : b.chest(_a);
      const d = _b.set(p.pos.x - b.pos.x, 0.35, p.pos.z - b.pos.z).normalize();
      fx.hitBurst(at, d, 'boss', true);
      fx.parrySparks(at, d, true);
      fx.ring(b.pos, 9.5, 0.65, new THREE.Color(3.0, 2.0, 0.9));
      fx.crack(b.pos, 4.6);
      fx.flash(at, 2.8, new THREE.Color(3.5, 2.8, 1.6), 0.22);
      fx.flashLight(at, 0xffe0a8, 36, 0.55);
      env.flare = 2.0;
      sfx.deathblow();
      sfx.slam();
      game.hitstop(0.18);
      game.slowmo(0.2, 0.5);
      cam.addTrauma(0.88);
      cam.fovPunch(-10);
      post.split = 0.018;
      game._finalBlow = false;
      b.executeFinalBlow();
    },

    onPhaseTwo() {
      // Full heal + short roar + blade ignition + redder lighting + 2-line subtitle sequence.
      post.split = 0.01;
      env.flare = 1.8;
      fx.flashLight(boss.chest(_a), 0xff2810, 32, 0.7);
      sub.playSeq(PHASE2_SUBS, 1.75);
    },

    onBossDeath() {
      enterVictory();
    },

    onPlayerDeath() {
      enterDeath();
    },
  };

  const player = new Player(heroActor, game);
  const boss = new Boss(bossActor, game);
  game.player = player;
  game.boss = boss;

  // ---------------------------------------------------------------- sizing
  const resize = () => {
    sizeHud();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(cssW, cssH, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(cssW, cssH);
    if (LAB && bloom) {
      bloom.setSize(Math.max(1, Math.floor(cssW * pixelRatio * 0.5)), Math.max(1, Math.floor(cssH * pixelRatio * 0.5)));
    }
    camera.aspect = cssW / cssH;
    camera.updateProjectionMatrix();
    env.setPixelRatio(pixelRatio);
    fx.setPixelRatio(pixelRatio);
    input.computeLayout(cssW, cssH);
  };
  let orientTimer = 0;
  const onOrient = () => {
    clearTimeout(orientTimer);
    orientTimer = setTimeout(resize, 120);
  };
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', onOrient);
  resize();

  input.onFirstGesture = () => {
    sfx.unlock();
  };

  // ---------------------------------------------------------------- staging
  let mode = 'title';
  let modeT = 0;
  let cineUntil = 0;
  let hintT = 0;
  let banner = null;
  let endCard = null;
  let hooked = false;
  let viewer = null;
  let stopped = false;
  // After the kill: seconds since the killing blow, where he stood, the next scene's module.
  let vt = 0;
  let teleported = false;
  const lastBossPos = new THREE.Vector3();
  let nextScene = null;
  let launching = false;

  function showHint(text, dur) {
    ui.hintText = text;
    hintT = dur;
  }

  function placeActors() {
    player.actor.root.position.copy(player.pos);
    player.actor.root.rotation.y = player.yaw;
    boss.actor.root.position.set(boss.pos.x, boss.y, boss.pos.z);
    boss.actor.root.rotation.y = boss.yaw;
    scene.updateMatrixWorld(true);
    heroActor.resetCloth();
    bossActor.resetCloth();
  }

  const seamPts = [];

  function setEyes(k) {
    mat.eye.color.copy(eyeBase).multiplyScalar(k);
  }

  // ---------------------------------------------------------------- viewer lab look
  // Only with ?view=1 (LAB). Glow order: eyes > horn veins / seams > core, every part swelling a
  // little into each strike of the clip being shown, more in phase 2; the blade carries embers
  // and a heat halo (dark fire on top in phase 2).
  const LAB_EYE = new THREE.Color(6.2, 0.72, 0.18);
  // A tight, slit-shaped additive halo in front of each eye slit (head joint, not the baked eye mesh).
  let labEyeHalo = null;
  if (LAB && bossActor.rig && bossActor.rig.j && bossActor.rig.j.head) {
    labEyeHalo = [-1, 1].map((sx) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: env.dotTex, color: 0xff5010, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      sp.position.set(sx * 0.062, 0.175, 0.214);
      sp.scale.set(0.088, 0.042, 1);
      sp.renderOrder = 3;
      bossActor.rig.j.head.add(sp);
      return sp;
    });
  }
  const labAtk = {};
  for (const a of Object.values(ATTACKS)) labAtk[a.clip] = a;
  let labA = 0;
  let hasPrevBossTip = false;
  let fightCapeBillow = 0.45;
  const _la = new THREE.Vector3();
  const _lb = new THREE.Vector3();
  const _lc = new THREE.Vector3();
  const _lPrevTip = new THREE.Vector3();
  const _lTipDelta = new THREE.Vector3();
  const _lExtraGoal = new THREE.Vector3();
  const _lFwd = new THREE.Vector3();
  function labLook(rdt, simDt) {
    const inView = !!viewer;
    const pausedView = inView && viewer.st.paused;
    const slowView = inView && viewer.st.slow;
    const p2 = inView ? viewer.phase : (boss.phase === 2 ? 1 : 0);
    const alive = inView || boss.alive;
    const want = !alive ? 0 : inView
      ? (viewer.resting ? 0 : attackPulse(labAtk[viewer.st.clip], bossActor.time))
      : (boss.state === 'attack' && boss.atk ? attackPulse(boss.atk, bossActor.time) : 0);
    if (!pausedView) labA += (want - labA) * (1 - Math.exp(-rdt * (slowView ? 2.5 : 10)));
    const a = labA;
    const t = time.real;
    const fl = 0.78 + 0.12 * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 13.1 + 1.7) + 0.06 * Math.sin(t * 2.1);
    const cineEyes = !inView && (mode === 'intro' || mode === 'title' || mode === 'standby');
    if (!cineEyes) {
      mat.eye.color.copy(LAB_EYE).multiplyScalar(alive ? (0.94 + 0.06 * Math.sin(t * 5.3)) * (1 + 0.28 * a) * (1 + 0.15 * p2) : 0.05);
    }
    const k = fl * (1 + 0.35 * p2) * (1 + 0.12 * a) * (alive ? 1 : 0.25);
    if (mat.emberSeam) mat.emberSeam.color.setRGB(3.0 * k, 0.72 * k, 0.18 * k);
    if (mat.emberCore) mat.emberCore.emissiveIntensity = 0.6 * (0.85 + 0.3 * (fl - 0.78)) * (1 + 0.4 * p2) * (1 + 0.14 * a) * (alive ? 1 : 0.2);
    if (mat.hornVein) {
      const h = (0.85 + 0.15 * fl) * (1 + 0.3 * p2) * (1 + 0.2 * a) * (alive ? 1 : 0.15);
      mat.hornVein.color.setRGB(1.1 * h, 0.24 * h, 0.07 * h);
    }
    if (labEyeHalo) {
      const e = (0.92 + 0.08 * Math.sin(t * 5.3)) * (1 + 0.35 * a) * (1 + 0.2 * p2);
      const sc = 1 + 0.18 * a + 0.08 * p2;
      const showHalo = alive && (!cineEyes || mode === 'intro');
      for (const sp of labEyeHalo) {
        sp.visible = showHalo;
        if (!showHalo) continue;
        const introFade = mode === 'intro' ? Math.max(0, Math.min(1, (modeT - 0.3) / 0.45)) : 1;
        sp.material.color.setRGB(0.78 * e * introFade, 0.18 * e * introFade, 0.05 * e * introFade);
        sp.scale.set(0.088 * sc, 0.042 * sc, 1);
      }
    }
    const rk = (1 + 0.6 * a) * (1 + 0.4 * p2) * (alive ? 1 : 0.25);
    mat.rune.color.setRGB(2.2 * rk, 0.35 * rk, 0.12 * rk);
    if (alive) {
      BOSS_AURA.uAuraStrength.value = (0.85 + 0.35 * p2) * (0.88 + 0.12 * Math.sin(t * 1.7)) * (1 + 0.15 * a);
    } else {
      BOSS_AURA.uAuraStrength.value *= Math.exp(-rdt * 1.5);
    }
    const dt = inView ? (pausedView ? 0 : rdt * (slowView ? 0.25 : 1)) : simDt;
    if (dt > 0 && bossActor.root.visible && alive) {
      const bBase = bossActor.sockets.base.getWorldPosition(_la);
      const bTip = bossActor.sockets.tip.getWorldPosition(_lb);
      fx.bladeAura(bBase, bTip, a, p2, dt, inView || !boss.ignited);
      if (!inView && bossActor.cloth && bossActor.cloth.cape) {
        const cape = bossActor.cloth.cape;
        let tipSpd = 0;
        if (hasPrevBossTip) {
          _lTipDelta.subVectors(bTip, _lPrevTip);
          tipSpd = Math.min(28, _lTipDelta.length() / Math.max(1e-4, dt));
          _lExtraGoal.copy(_lTipDelta).multiplyScalar(-0.22 / Math.max(1e-4, dt));
          const el = _lExtraGoal.length();
          if (el > 4.5) _lExtraGoal.multiplyScalar(4.5 / el);
        } else {
          _lExtraGoal.set(0, 0, 0);
        }
        _lPrevTip.copy(bTip);
        hasPrevBossTip = true;
        const active = boss.state === 'attack' || mode === 'intro';
        const wantBillow = active ? 0.65 + Math.min(2.6, tipSpd * 0.12) : 0.45;
        fightCapeBillow += (wantBillow - fightCapeBillow) * damp(7, dt);
        cape.billowMul = fightCapeBillow;
        cape.extraForce.lerp(_lExtraGoal, damp(8, dt));
      }
    }
  }

  function stageIntro() {
    fx.clearAll();
    boss.dispose();
    boss.reset();
    boss.ignited = false;
    player.reset();
    player.state = 'cine';
    env.phase = 0;
    setEyes(0.02);
    bossActor.setTime(0);
    placeActors();
    cam.locked = true;
    game.fighting = false;
    game._introDraw = false;
    game._introSteps = 0;
    game._lowHpSub = false;
    game._riposteCam = null;
    hasPrevBossTip = false;
    fightCapeBillow = 0.45;
  }

  // Entering the arena: start from black and fade in (~0.5 s). The intro cutscene has no
  // control anyway; the straight-to-fight path holds the hero still until the fade is done.
  function entryFade(lockControls) {
    post.fade = 1;
    film.uniforms.uFade.value = 1;
    if (!lockControls) return;
    mode = 'fadein';
    modeT = 0;
    game.entryLock = true;
    player.state = 'cine';
    boss.idleFor = Math.max(boss.idleFor || 0, 1.2);
    input.clearEdges();
  }

  function beginFight() {
    mode = 'fight';
    modeT = 0;
    cam.script = null;
    cam.locked = true;
    player.state = 'free';
    player.t = 0;
    player.actor.play('Idle', { fade: 0.2 });
    boss.startFight();
    sub.used.clear(); // a new attempt gets a fresh pool
    game.fighting = true;
    input.clearEdges();
    input.wantsPointerLock = !coarse;
    stats.start = time.real;
    setEyes(1);
    sub.clear();
    sfx.startMusic(1, { fadeIn: 2.2, restart: true });
    if (!game._firstHint) {
      game._firstHint = true;
      showHint(coarse ? '막기를 공격 직전에 눌러 패링' : '막기(L / Shift)를 공격 직전에 눌러 패링', 4);
    }
  }

  function retry(diff) {
    if (diff && DIFFICULTIES[diff]) {
      game.difficulty = diff;
      game.diffCfg = DIFFICULTIES[diff];
    }
    diffChoicePick = null;
    ui.diffChoice = null;
    stageIntro();
    // Skip the cinematic: he is already standing, waiting.
    bossActor.setTime(LAB ? 4.59 : 4.19);
    setEyes(1);
    sfx.stopMusic(0.5);
    placeActors();
    cam.snapBehind(player.pos, boss.chest(_a));
    beginFight();
    boss.idleFor = 1.6;
    film.uniforms.uDesat.value = 0;
    post.desat = 0;
    post.hurt = 0;
  }

  const PAUSE_IDS = ['resume', 'normal', 'hard'];
  let userPaused = false;
  let pauseSel = 0;

  function setUserPaused(v) {
    const next = !!v && mode === 'fight';
    if (next === userPaused) return;
    userPaused = next;
    sfx.setPaused(userPaused);
    if (userPaused) {
      pauseSel = 0;
      input.clearHeld();
      input.wantsPointerLock = false;
      if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    } else {
      input.clearEdges();
      input.wantsPointerLock = !coarse;
    }
    last = performance.now();
  }

  function activatePauseOption(id) {
    if (id === 'resume') {
      setUserPaused(false);
    } else if (id === 'normal' || id === 'hard') {
      userPaused = false;
      sfx.setPaused(false);
      retry(id);
      mode = 'fadein';
      modeT = 0;
      post.fade = 1;
    }
  }

  // Capture-phase pointer handling for Pause button, Pause modal, and Death difficulty selection.
  const onDeathPointer = (e) => {
    const pt = input._mapPt ? input._mapPt(e.clientX, e.clientY) : { x: e.clientX, y: e.clientY };
    if (userPaused) {
      e.preventDefault();
      e.stopPropagation();
      const rects = ui.pauseMenu && ui.pauseMenu.rects;
      if (rects) {
        const hit = rects.find((r) => pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h);
        if (hit) activatePauseOption(hit.id);
      }
      return;
    }
    if (mode === 'fight' && ui.pauseBtn && ui.pauseBtn.visible && ui.pauseBtn.rect) {
      const r = ui.pauseBtn.rect;
      if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
        e.preventDefault();
        e.stopPropagation();
        setUserPaused(true);
        return;
      }
    }
    if (mode !== 'dead' || modeT <= 1.8 || !ui.diffChoice || !ui.diffChoice.rects) return;
    const hit = ui.diffChoice.rects.find((r) => pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h);
    if (hit) {
      e.preventDefault();
      e.stopPropagation();
      diffChoiceSel = hit.id;
      diffChoicePick = hit.id;
    }
  };
  const onPauseKey = (e) => {
    if (mode !== 'fight') return;
    if (e.code === 'Escape') {
      e.preventDefault();
      setUserPaused(!userPaused);
      return;
    }
    if (!userPaused) return;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      pauseSel = (pauseSel + PAUSE_IDS.length - 1) % PAUSE_IDS.length;
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      pauseSel = (pauseSel + 1) % PAUSE_IDS.length;
    } else if (e.code === 'Digit1') {
      activatePauseOption('resume');
    } else if (e.code === 'Digit2') {
      activatePauseOption('normal');
    } else if (e.code === 'Digit3') {
      activatePauseOption('hard');
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      activatePauseOption(PAUSE_IDS[pauseSel]);
    }
  };
  const onDeathKey = (e) => {
    if (mode !== 'dead' || modeT <= 1.8) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') diffChoiceSel = 'normal';
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') diffChoiceSel = 'hard';
    else if (e.code === 'Digit1') diffChoicePick = 'normal';
    else if (e.code === 'Digit2') diffChoicePick = 'hard';
    else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ') diffChoicePick = diffChoiceSel;
  };
  host.addEventListener('pointerdown', onDeathPointer, { capture: true });
  window.addEventListener('keydown', onPauseKey);
  window.addEventListener('keydown', onDeathKey);

  function enterDeath() {
    mode = 'dead';
    modeT = 0;
    userPaused = false;
    sfx.setPaused(false);
    game._riposteCam = null;
    diffChoicePick = null;
    diffChoiceSel = 'normal';
    game.fighting = false;
    game._heroDissolved = false;
    sub.clear();
    stats.deaths++;
    game.slowmo(0.35, 0.7);
    cam.addTrauma(0.4);
    input.wantsPointerLock = false;
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  }

  function enterVictory() {
    mode = 'victory';
    modeT = 0;
    userPaused = false;
    sfx.setPaused(false);
    game._riposteCam = null;
    vt = 0;
    teleported = false;
    game._clearAt = time.real;
    game.fighting = false;
    sub.clear();
    // Let the sword drop & kneel play out clearly before teleporting out.
    game.hitstop(0.12);
    game.slowmo(0.35, 0.55);
    game._tpCue = false;
    cineUntil = time.real + 4.3;
    cam.addTrauma(0.5);
    cam.fovPunch(-6);
    sfx.deathblow();
    setTimeout(() => sfx.stopMusic(), 900);
    input.wantsPointerLock = false;
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  }

  function fmtTime(s) {
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function lastResult() {
    return {
      error: 'ERR_GENRE_MISMATCH',
      act: 3,
      outcome: 'victory',
      boss: BOSS_CFG.name,
      clearTime: Math.round((game._clearAt - stats.start) * 10) / 10,
      deaths: stats.deaths,
      parries: stats.parries,
      ripostes: stats.ripostes,
      hitsTaken: stats.hitsTaken,
      expectedGenre: 'soulslike',
      nextGenre: 'visual_novel',
      difficulty: game.difficulty,
      gameState: opts.gameState ?? null,
    };
  }

  function fireHook() {
    if (hooked) return;
    hooked = true;
    const result = lastResult();
    try {
      if (typeof opts.onGenreMismatch === 'function') opts.onGenreMismatch(result);
    } catch (e) {
      console.error('[boss3d] onGenreMismatch handler failed', e);
    }
    window.dispatchEvent(new CustomEvent('twrpg:genre-mismatch', { detail: result }));
  }

  // ---------------------------------------------------------------- after the kill
  // He doesn't shatter: he drops to a knee, then tears himself out of the scene in black smoke
  // and red embers. The music drains away, the wind stays, and a portal opens where the hero
  // walked in. Walking into it ends Act 3.
  function bossPoints() {
    const j = bossActor.rig && bossActor.rig.j;
    if (j) {
      _bossJointPts.length = 0;
      const list = [j.chest, j.head, j.hips, j.uArmL, j.uArmR, j.thighL, j.thighR];
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (!o) continue;
        const v = _bossJointVecs[n] || (_bossJointVecs[n] = new THREE.Vector3());
        o.getWorldPosition(v);
        _bossJointPts[n++] = v;
      }
      _bossJointPts.length = n;
      return _bossJointPts;
    }
    const v0 = _bossJointVecs[0] || (_bossJointVecs[0] = new THREE.Vector3());
    const v1 = _bossJointVecs[1] || (_bossJointVecs[1] = new THREE.Vector3());
    const v2 = _bossJointVecs[2] || (_bossJointVecs[2] = new THREE.Vector3());
    boss.chest(v0);
    v1.copy(v0).setY(0.6);
    v2.copy(v0).setY(2.2);
    _bossJointPts.length = 3;
    _bossJointPts[0] = v0;
    _bossJointPts[1] = v1;
    _bossJointPts[2] = v2;
    return _bossJointPts;
  }

  function smoke(p, n, spread, up, life) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * spread;
      fx.dust.emit({
        x: p.x + Math.cos(a) * 0.25, y: p.y + (Math.random() - 0.5) * 0.5, z: p.z + Math.sin(a) * 0.25,
        vx: Math.cos(a) * sp, vy: up * (0.4 + Math.random()), vz: Math.sin(a) * sp,
        life: life * (0.7 + Math.random() * 0.6), s0: 0.18, s1: 0.75 + Math.random() * 0.5,
        r: 0.025, g: 0.012, b: 0.018, a: 0.85, drag: 1.6,
      });
    }
  }

  function embers(p, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.3 + Math.random());
      fx.glow.emit({
        x: p.x + (Math.random() - 0.5) * 0.6, y: p.y + (Math.random() - 0.5) * 1.2, z: p.z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * sp * 0.5, vy: 1 + Math.random() * speed, vz: Math.sin(a) * sp * 0.5,
        life: 0.5 + Math.random() * 0.9, s0: 0.07, s1: 0.01, r: 2.8, g: 0.28, b: 0.08, drag: 1.2,
      });
    }
  }

  function teleportOut() {
    teleported = true;
    const pts = bossPoints();
    const c = boss.chest(_a);
    lastBossPos.set(c.x, 0, c.z);
    for (const p of pts) {
      smoke(p, quality === 'high' ? 16 : 9, 2.6, 1.6, 1.4);
      embers(p, quality === 'high' ? 14 : 8, 4);
    }
    // Sparks thrown sideways, a red ring on the floor, a short red flash.
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 4 + Math.random() * 7;
      fx.sparks.emit(c.x, 0.4 + Math.random() * 2.4, c.z, Math.cos(a) * sp, 1 + Math.random() * 4, Math.sin(a) * sp, 0.25 + Math.random() * 0.4, 1);
    }
    fx.ring(_b.set(lastBossPos.x, 0.05, lastBossPos.z), 7, 0.8, new THREE.Color(2.2, 0.15, 0.08));
    fx.flash(_b.set(c.x, 1.6, c.z), 3.2, new THREE.Color(3.2, 0.35, 0.15), 0.12);
    fx.flashLight(_b.set(c.x, 1.6, c.z), 0xff2a10, 30, 0.7);
    cam.addTrauma(0.38);
    post.split = Math.max(post.split, 0.01);
    bossActor.root.visible = false;
    if (bossActor.cloth) bossActor.cloth.mesh.visible = false;
    fx.bossTrail.clear();
  }

  function updateAftermath(rdt) {
    vt += rdt;
    // The sword drops first, then he collapses onto a knee, then smoke & vanish.
    if (!teleported) {
      if (vt > 1.7) {
        const pts = bossPoints();
        const k = Math.min(1, (vt - 1.7) / 0.9);
        for (const p of pts) if (Math.random() < 0.5 * k) smoke(p, 1, 0.4, 0.9, 1.1);
        if (Math.random() < k) embers(pts[0], 1, 1.5);
      }
      if (!game._tpCue && vt > 2.0) {
        game._tpCue = true;
        sfx.teleport();
      }
      if (vt > 2.7) teleportOut();
    } else if (vt < 4.5) {
      // Afterimage: what's left of him keeps smoking for a moment.
      const k = 1 - (vt - 2.7) / 1.8;
      if (Math.random() < k) smoke(_a.copy(lastBossPos).setY(0.3 + Math.random() * 2), 1, 0.5, 0.8, 1.2);
      if (Math.random() < k * 0.6) embers(_a.copy(lastBossPos).setY(1.2), 1, 1.2);
    }

    // Banner: just the word, then it gets out of the way.
    const ba = vt < 3.0 ? 0 : vt < 3.55 ? (vt - 3.0) / 0.55 : vt < 5.1 ? 1 : Math.max(0, 1 - (vt - 5.1) / 0.5);
    banner = ba > 0 ? { text: '승리', sub: '', color: '#d6b25e', alpha: ba, grow: Math.min(1, (vt - 3.0) / 6) * 0.05 } : null;
    endCard = null;
    if (vt > 3.6) fireHook();

    if (!portal.active && vt > 4.2) {
      portal.openNow();
      sfx.portalOpen();
      nextScene = nextScene || import('../crossy/index.js');
      nextScene.catch(() => {});
      // Show it once: a slow look from beside the hero toward the tear, then hand the camera back.
      const pc = portal.centre(_a);
      const hp = player.pos;
      const dx = pc.x - hp.x;
      const dz = pc.z - hp.z;
      const l = Math.hypot(dx, dz) || 1;
      cam.script = {
        pos: new THREE.Vector3(hp.x - (dx / l) * 3.2 + (dz / l) * 1.4, 2.4, hp.z - (dz / l) * 3.2 - (dx / l) * 1.4),
        target: pc.clone(),
        k: 1.8,
      };
      cineUntil = time.real + 2.2;
      cam.locked = false;
      showHint(coarse ? '왔던 길에 포탈이 열렸다' : '왔던 길에 포탈이 열렸다 — WASD로 이동', 4.5);
    }
    if (mode === 'victory' && vt > 5.6) {
      mode = 'aftermath';
      modeT = 0;
    }
    if (cam.script && time.real > cineUntil) cam.script = null;

    if (portal.active && portal.open > 0.6 && player.state !== 'cine' && portal.dist(player.pos) < 0.95) enterWarp();
  }

  function enterWarp() {
    mode = 'warp';
    modeT = 0;
    player.state = 'cine';
    player.actor.play('Idle', { fade: 0.2 });
    portal.surge = 1;
    sfx.warp();
    game._warpFrom = cam.pos.clone();
    game._warpPlayer = player.pos.clone();
    cineUntil = Infinity;
    nextScene = nextScene || import('../crossy/index.js');
  }

  function updateWarp(rdt) {
    const t = modeT;
    const pc = portal.centre(_a);
    // Pulled in: the hero slides into the disc, the camera rushes after him.
    const e = Math.min(1, t / 0.9);
    const ee = e * e * (3 - 2 * e);
    player.pos.lerpVectors(game._warpPlayer, _b.set(portal.pos.x, 0, portal.pos.z), ee);
    const dir = _c.subVectors(pc, game._warpFrom);
    const end = _mv.copy(pc).addScaledVector(dir.normalize(), -0.35);
    cam.script = { pos: game._warpFrom.clone().lerp(end, ee * ee), target: pc.clone(), k: 30 };
    if (t > 0.15 && t < 0.2) cam.fovPunch(-10);
    portal.surge = Math.max(portal.surge, 0.6 + t);
    post.split = Math.max(post.split, 0.004 + t * 0.02);
    ui.white = Math.max(0, Math.min(1, (t - 0.35) / 0.7));
    if (t >= 1.15 && !launching) launchNext();
  }

  function launchNext() {
    launching = true;
    const result = lastResult();
    (nextScene || import('../crossy/index.js'))
      .then((m) => {
        const audioCtx = sfx.handoff();
        teardown();
        return m.startCrossy({ entry: opts.entry || 'url', gameState: opts.gameState ? JSON.parse(JSON.stringify(opts.gameState)) : null, act3: result, audioCtx });
      })
      .catch((e) => {
        console.error('[boss3d] next scene failed to start', e);
        if (stopped) return;
        launching = false;
        ui.white = 0;
        mode = 'aftermath';
        player.state = 'free';
        cam.script = null;
        showHint('다음 장면을 불러오지 못했어. 포탈에 다시 들어가 봐', 4);
        player.pos.z += 2;
      });
  }

  function disposeScene(root) {
    const seen = new Set();
    root.traverse((o) => {
      if (o.geometry && !seen.has(o.geometry)) {
        seen.add(o.geometry);
        o.geometry.dispose();
      }
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        if (seen.has(m)) continue;
        seen.add(m);
        for (const v of Object.values(m)) if (v && v.isTexture && !seen.has(v)) {
          seen.add(v);
          v.dispose();
        }
        if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value && u.value.isTexture && !seen.has(u.value)) {
          seen.add(u.value);
          u.value.dispose();
        }
        m.dispose();
      }
    });
  }

  // Leave nothing running: loop, listeners, GPU memory, DOM.
  function teardown() {
    if (stopped) return;
    stopped = true;
    clearTimeout(orientTimer);
    window.removeEventListener('resize', resize);
    window.removeEventListener('orientationchange', onOrient);
    window.removeEventListener('keydown', onPauseKey);
    window.removeEventListener('keydown', onDeathKey);
    sfx.setPaused(false);
    host.removeEventListener('pointerdown', onDeathPointer, { capture: true });
    input.dispose();
    portal.dispose();
    disposeScene(scene);
    if (scene.environment) scene.environment.dispose();
    if (composer.dispose) composer.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    host.remove();
    if (window.__BOSS3D__ === api) window.__BOSS3D__ = null;
    running = null;
  }

  // ---------------------------------------------------------------- intro cinematic
  // Hard cuts between three framed shots read as directed; a floating orbit reads as a demo.
  const SHOT = {
    a: { from: [1.7, 0.7, 2.7], to: [1.2, 0.9, 3.4], look: [0, 1.6, 6] },
    b: { from: [-2.6, 1.0, 1.5], to: [-3.3, 2.0, 0.9], look: [0, 2.7, 6] },
    c: { from: [1.1, 2.1, -12.6], to: [0.9, 2.3, -12.2], look: [0, 2.3, 3] },
  };
  function shot(s, u) {
    const e = u * u * (3 - 2 * u);
    cam.pos.set(
      s.from[0] + (s.to[0] - s.from[0]) * e,
      s.from[1] + (s.to[1] - s.from[1]) * e,
      s.from[2] + (s.to[2] - s.from[2]) * e,
    );
    cam.target.set(s.look[0], s.look[1], s.look[2]);
    cam.script = { pos: cam.pos.clone(), target: cam.target.clone(), k: 60 };
  }

  function updateIntro(rdt) {
    const t = modeT;
    // Map the short 4.2s intro onto the boss stand-up / blade-drag animation.
    bossActor.setTime(Math.min(LAB ? 4.59 : 4.19, t * (LAB ? 1.095 : 1.18)));
    if (t < 2.1) shot(SHOT.b, t / 2.1);
    else shot(SHOT.c, Math.min(1, (t - 2.1) / 2.1));
    // Eyes catch fire quickly as he rises.
    const eye = t < 0.35 ? 0.02 : Math.min(1, (t - 0.35) / 0.35);
    setEyes(0.02 + eye * (1 + Math.max(0, 1 - (t - 0.7) * 2) * 1.5));
    if (!game._introCue1 && t >= 0.1) {
      game._introCue1 = true;
      sfx.glint();
      sub.show(INTRO_SUBS[0], 2.0, { force: true });
    }
    if (LAB) {
      const tip = bossActor.sockets.tip.getWorldPosition(_lb);
      _lc.set(tip.x, 0.05, tip.z);
      const yaw = bossActor.root.rotation.y;
      _lFwd.set(Math.sin(yaw), 0, Math.cos(yaw));
      if (!game._introDraw && t >= 0.88) {
        game._introDraw = true;
        fx.crack(_lc, 2.2);
        fx.dustBurst(_lc, 14, 1.4, 0.65);
        fx.flashLight(_lc, 0xff5520, 16, 0.35);
        sfx.swing(false, true);
      }
      if (t >= 1.85 && t <= 3.6) fx.floorScrape(_lc, _lFwd, rdt);
      const stepTimes = [2.2, 2.58, 2.95, 3.32];
      while ((game._introSteps || 0) < stepTimes.length && t >= stepTimes[game._introSteps || 0]) {
        game._introSteps = (game._introSteps || 0) + 1;
        fx.dustBurst(bossActor.root.position, 6, 0.9, 0.4);
      }
    }
    if (!game._introCue2 && t >= 2.15) {
      game._introCue2 = true;
      sfx.swing(true, true);
      cam.addTrauma(0.25);
      env.flare = 0.6;
      sub.show(INTRO_SUBS[1], 2.0, { force: true });
    }
    ui.letterbox = 1;
    ui.nameCard = t < 1.2 ? 0 : t < 1.7 ? (t - 1.2) / 0.5 : t < 3.6 ? 1 : Math.max(0, 1 - (t - 3.6) / 0.5);
    // Intro cutscene is not skippable by tap/click/key.
    input.clearEdges();
    if (t >= 4.2) {
      ui.nameCard = 0;
      sub.clear();
      beginFight();
    }
    void rdt;
  }

  // ---------------------------------------------------------------- debug pose mode
  // ?boss3d=1&pose=boss:Combo@1.17;hero:Parry@0.1&cam=x,y,z,tx,ty,tz
  const poseParam = params.get('pose');
  function applyPoseMode() {
    mode = 'pose';
    stageIntro();
    setEyes(1);
    player.pos.set(0, 0, 2.6);
    player.yaw = 0;
    for (const part of poseParam.split(';')) {
      const m = /^(hero|boss):(\w+)@([\d.]+)$/.exec(part.trim());
      if (!m) continue;
      const a = m[1] === 'hero' ? heroActor : bossActor;
      a.play(m[2], { fade: 0, manual: true });
      a.setTime(Number(m[3]));
    }
    placeActors();
    const c = (params.get('cam') || '7,2.4,4.2,0,1.6,4.4').split(',').map(Number);
    cam.script = { pos: new THREE.Vector3(c[0], c[1], c[2]), target: new THREE.Vector3(c[3], c[4], c[5]), k: 60 };
    cam.pos.copy(cam.script.pos);
    cam.target.copy(cam.script.target);
    ui.showHud = 0;
  }

  // ---------------------------------------------------------------- model viewer
  // ?boss3d=1&view=1: orbit the king, pick a clip, nothing fights.
  function applyViewMode() {
    mode = 'view';
    stageIntro();
    setEyes(1);
    boss.pos.set(0, 0, 0);
    boss.y = 0;
    boss.yaw = 0;
    player.pos.set(-3.2, 0, 2.2);
    player.yaw = Math.atan2(3.2, -2.2);
    bossActor.play('Idle', { fade: 0 });
    heroActor.play('Idle', { fade: 0 });
    placeActors();
    viewer = createViewer({ scene, cam, bossActor, heroActor, env, fx, glCanvas });
    ui.showHud = 0;
  }

  // ---------------------------------------------------------------- frame
  let last = performance.now();
  let paused = false;
  let perfAcc = 0;
  let perfN = 0;
  let perfLastChange = 0;
  const FRAME_CAP = 120;
  const frameTimes = new Float64Array(FRAME_CAP);
  let frameHead = 0;
  let frameCount = 0;
  let frameSum = 0;
  const avgFrameDt = () => (frameCount ? frameSum / frameCount : 1 / 60);

  function adaptResolution(rdt) {
    if (!dynRes || mode === 'title' || document.hidden) return;
    perfAcc += rdt;
    perfN++;
    if (perfAcc < 1.5) return;
    const avg = perfAcc / perfN;
    perfAcc = 0;
    perfN = 0;
    const now = time.real;
    if (avg > 1 / 50 && pixelRatio > 0.75 && now - perfLastChange > 1.5) {
      pixelRatio = Math.max(0.75, pixelRatio - 0.15);
      perfLastChange = now;
      resize();
    } else if (avg < 1 / 58 && pixelRatio < Math.min(window.devicePixelRatio || 1, prCap) - 0.01 && now - perfLastChange > 8) {
      pixelRatio = Math.min(Math.min(window.devicePixelRatio || 1, prCap), pixelRatio + 0.1);
      perfLastChange = now;
      resize();
    }
  }

  function simulate(simDt) {
    let left = simDt;
    while (left > 1e-6) {
      const dt = Math.min(STEP, left);
      left -= dt;
      player.update(dt, input);
      boss.update(dt);
    }
    heroActor.update(simDt);
    bossActor.update(simDt);
  }

  function frame(now) {
    if (stopped) return;
    requestAnimationFrame(frame);
    let rdt = (now - last) / 1000;
    last = now;
    if (rdt > 0.1) rdt = 0.1;
    if (rdt <= 0) rdt = 1 / 60;
    if (paused) return;
    tick(rdt, true);
  }

  function tick(rdt, draw) {
    if (stopped) return;
    if (userPaused) {
      ui.pauseBtn = { visible: false };
      ui.pauseMenu = { visible: true, selected: pauseSel, difficulty: game.difficulty, rects: ui.pauseMenu?.rects || [] };
      if (draw) {
        composer.render(0);
        hud.draw(ui, 0);
      }
      return;
    }
    time.real += rdt;
    if (frameCount < FRAME_CAP) {
      frameTimes[frameHead] = rdt;
      frameSum += rdt;
      frameCount++;
    } else {
      frameSum += rdt - frameTimes[frameHead];
      frameTimes[frameHead] = rdt;
    }
    frameHead = (frameHead + 1) % FRAME_CAP;

    input.poll();
    // Never show a rotate prompt: portrait touch devices are force-rotated via CSS.
    ui.rotate = false;
    if (input.mutePressed) {
      input.mutePressed = false;
      ui.muted = sfx.toggleMute();
    }

    if (ui.rotate) {
      hud.draw(ui, rdt);
      return;
    }

    // Time control: hitstop freezes the sim, slow-mo scales it, the camera keeps real time.
    let simDt;
    if (time.hitstop > 0) {
      time.hitstop -= rdt;
      simDt = 0;
    } else {
      const s = time.slowT > 0 ? time.slowScale : 1;
      if (time.slowT > 0) time.slowT -= rdt;
      simDt = rdt * s;
    }
    if (mode === 'pose' || mode === 'title' || mode === 'view') simDt = rdt;
    modeT += rdt;

    // ---- per-mode logic
    if (mode === 'title') {
      // Slow drift past the kneeling king.
      const a = -0.55 + Math.sin(time.real * 0.12) * 0.35;
      _titlePos.set(Math.sin(a) * 8.5, 2.1 + Math.sin(time.real * 0.2) * 0.2, 6 - Math.cos(a) * 8.5);
      cam.script = _titleScript;
      if (modeT > 0.4 && input.consume('any')) {
        sfx.unlock();
        sfx.startAmbience();
        mode = 'intro';
        modeT = 0;
        game._introCue1 = false;
        game._introCue2 = false;
        input.clearEdges();
      } else {
        input.clearEdges();
      }
    } else if (mode === 'intro') {
      updateIntro(rdt);
    } else if (mode === 'fight') {
      if (game._riposteCam) {
        const rc = game._riposteCam;
        rc.t += rdt;
        const u = Math.min(1, rc.t / rc.dur);
        const e = u * u * (3 - 2 * u);
        // Smooth orbital sweep: closer at the lunge/twist, pulls out cleanly on the rising rip-slash.
        const ang = rc.baseYaw + rc.side * (1.05 + 0.55 * e);
        const dist = 4.5 - 0.8 * Math.sin(u * Math.PI) + 0.35 * e;
        const h = 1.85 - 0.3 * Math.sin(u * Math.PI) + 0.2 * e;
        const target = _b.set(
          boss.pos.x + Math.sin(boss.yaw) * 0.95,
          1.45 + 0.1 * Math.sin(u * Math.PI),
          boss.pos.z + Math.cos(boss.yaw) * 0.95,
        );
        cam.script.pos.set(target.x + Math.sin(ang) * dist, h, target.z + Math.cos(ang) * dist);
        cam.script.target.copy(target);
        cam.script.k = 7.5;
        if (u >= 1) {
          cam.yaw = Math.atan2(cam.pos.x - target.x, cam.pos.z - target.z);
          game._riposteCam = null;
          cam.script = null;
        }
      } else if (cam.script && time.real > cineUntil) {
        cam.script = null;
      }
      if (game.fighting && boss.alive && player.alive) {
        const d = Math.hypot(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z);
        if (d > 9.5) {
          sub.farTime += rdt;
          if (sub.farTime >= 4.0) {
            sub.farTime = 0;
            sub.combat('far');
          }
        } else {
          sub.farTime = Math.max(0, sub.farTime - rdt * 1.5);
        }
      }
    } else if (mode === 'dead') {
      if (cam.script && time.real > cineUntil) cam.script = null;
      // After crumpling face-down onto the stones, dissolve the fallen hero into golden-white light.
      if (modeT > 1.05 && modeT < 2.35 && heroActor.rig) {
        const j = heroActor.rig.j;
        const list = [j.chest, j.head, j.hips, j.uArmL, j.uArmR, j.thighL, j.thighR];
        let n = 0;
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          if (!o) continue;
          const v = _heroJointVecs[n] || (_heroJointVecs[n] = new THREE.Vector3());
          o.getWorldPosition(v);
          _heroJointPts[n++] = v;
        }
        _heroJointPts.length = n;
        fx.dissolveLight(_heroJointPts, Math.max(1, Math.round((quality === 'high' ? 85 : 50) * rdt * (modeT > 1.55 ? 2 : 1))));
      }
      if (modeT >= 1.90 && !game._heroDissolved) {
        game._heroDissolved = true;
        const p = player.chest(_a);
        p.y = 0.25;
        fx.dissolveLight([p, _b.copy(p).setX(p.x + 0.3), _c.copy(p).setZ(p.z + 0.3)], quality === 'high' ? 120 : 70);
        fx.flash(p, 2.0, new THREE.Color(2.4, 2.1, 1.4), 0.32);
        fx.flashLight(p, 0xffe4b0, 18, 0.55);
      }
      post.desat = Math.min(0.55, post.desat + rdt * 0.5);
      const a = modeT < 1.25 ? 0 : Math.min(1, (modeT - 1.25) / 0.8);
      banner = { text: '사망', sub: '', color: '#8e1b14', alpha: a, grow: Math.min(1, modeT / 6) * 0.05 };
      if (modeT > 2.05) {
        ui.diffChoice = { visible: true, selected: diffChoiceSel, alpha: Math.min(1, (modeT - 2.05) / 0.35), rects: ui.diffChoice?.rects || [] };
        input.clearEdges();
        if (diffChoicePick) {
          mode = 'fadeout';
          modeT = 0;
        }
      } else {
        ui.diffChoice = null;
        input.clearEdges();
      }
    } else if (mode === 'fadeout') {
      post.fade = Math.min(1, modeT / 0.6);
      if (banner) banner.alpha = Math.max(0, 1 - modeT / 0.4);
      if (ui.diffChoice) ui.diffChoice.alpha = Math.max(0, 1 - modeT / 0.35);
      if (modeT >= 0.7) {
        banner = null;
        ui.diffChoice = null;
        retry(diffChoicePick || game.difficulty);
        mode = 'fadein';
        modeT = 0;
      }
    } else if (mode === 'victory' || mode === 'aftermath') {
      updateAftermath(rdt);
    } else if (mode === 'warp') {
      updateWarp(rdt);
    } else if (mode === 'fadein') {
      post.fade = Math.max(0, 1 - modeT / (game.entryLock ? 0.5 : 0.6));
      if (game.entryLock) input.clearEdges();
      if (modeT >= (game.entryLock ? 0.5 : 0.6)) {
        mode = 'fight';
        if (game.entryLock) {
          // Controls come on only once the screen is fully up.
          game.entryLock = false;
          player.state = 'free';
          input.clearEdges();
        }
      }
    }

    if (mode === 'victory' && modeT < 0.1) {
      // Orbit shot of the fall.
      const b = boss.pos;
      const a = Math.atan2(cam.pos.x - b.x, cam.pos.z - b.z) + 0.6;
      cam.script = { pos: new THREE.Vector3(b.x + Math.sin(a) * 7, 2.2, b.z + Math.cos(a) * 7), target: new THREE.Vector3(b.x, 1.4, b.z), k: 1.4 };
    }

    // ---- simulation
    if (mode === 'view') {
      viewer.update(rdt, ui, { w: cssW, h: cssH }, `${(1 / Math.max(1e-3, avgFrameDt())).toFixed(0)} fps · draw ${renderer.info.render.calls} · 해상도 ${pixelRatio.toFixed(2)}x`);
    } else simulate(simDt);
    if (mode === 'title') {
      // Hold him kneeling; cloth and idle sway still breathe.
      bossActor.setTime(0);
      player.actor.root.visible = false;
    } else if (mode === 'dead') {
      player.actor.root.visible = !game._heroDissolved;
    } else if (mode !== 'view') player.actor.root.visible = true;
    if (heroActor.cloth) heroActor.cloth.mesh.visible = player.actor.root.visible;

    // Blade trails follow the sockets once the poses are final for this frame.
    scene.updateMatrixWorld();
    if (simDt > 0) {
      fx.heroTrail.sample(heroActor.sockets.base.getWorldPosition(_a), heroActor.sockets.tip.getWorldPosition(_b));
      const bBase = bossActor.sockets.base.getWorldPosition(_a);
      const bTip = bossActor.sockets.tip.getWorldPosition(_b);
      fx.bossTrail.sample(bBase, bTip);
      fx.bossTrailDark.sample(bBase, bTip);
      if (fx.bossTrail.emitting) fx.bossSwingSparks(bBase, bTip, boss.phase === 2);
    }
    // The demon king's joints smoulder (more in phase 2) and the seams flicker.
    if (bossActor.root.visible && bossActor.seams.length && mode !== 'victory' && simDt > 0) {
      const p2 = LAB && viewer ? viewer.phase : boss.phase === 2 ? 1 : 0;
      const rate = (quality === 'high' ? 10 : 6) * (1 + p2 * 0.8);
      for (let i = 0; i < bossActor.seams.length; i++) {
        const s = bossActor.seams[i];
        const w = seamPts[i] || (seamPts[i] = { p: new THREE.Vector3(), r: s.r, heat: s.heat });
        w.p.copy(s.off).applyMatrix4(s.jt.matrixWorld);
      }
      seamPts.length = bossActor.seams.length;
      fx.smoulder(seamPts, rate, simDt);
    }
    // Violet rim: breathes slowly, swells in phase 2, drains away as he dies.
    {
      const gone = !boss.alive;
      const want = gone ? 0 : (boss.phase === 2 ? 1.2 : 0.85) * (0.88 + 0.12 * Math.sin(time.real * 1.7));
      const cur = BOSS_AURA.uAuraStrength.value;
      BOSS_AURA.uAuraStrength.value = gone ? cur * Math.exp(-rdt * 1.5) : want;
    }
    if (mat.emberSeam) {
      const t = time.real;
      const fl = 0.78 + 0.12 * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 13.1 + 1.7) + 0.06 * Math.sin(t * 2.1);
      const k = fl * (boss.phase === 2 ? 1.35 : 1);
      mat.emberSeam.color.setRGB(2.6 * k, 0.62 * k, 0.16 * k);
      if (mat.emberCore) mat.emberCore.emissiveIntensity = 0.45 * (0.85 + 0.3 * (fl - 0.78)) * (boss.phase === 2 ? 1.4 : 1);
    }
    if (LAB) labLook(rdt, simDt);
    fx.update(simDt);
    env.update(simDt, time.real);
    portal.update(rdt, mode === 'warp' ? null : camera.position);

    // ---- camera
    const look = input.takeLook();
    cam.update(rdt, player.pos, boss.alive && !boss.vanished ? boss.chest(_c) : null, look);

    // ---- post
    post.hurt *= Math.exp(-rdt * 2.2);
    const lowHp = mode === 'fight' && player.hp / game.diffCfg.playerHp < 0.3 ? 0.25 + 0.1 * Math.sin(time.real * 5) : 0;
    film.uniforms.uHurt.value = Math.max(post.hurt * 0.8, lowHp);
    post.split *= Math.exp(-rdt * 9);
    film.uniforms.uSplit.value = post.split;
    film.uniforms.uTime.value = time.real % 100;
    if (mode !== 'dead' && mode !== 'fadeout') post.desat = Math.max(0, post.desat - rdt * 0.8);
    film.uniforms.uDesat.value = post.desat;
    if (mode !== 'fadeout' && mode !== 'fadein') post.fade = Math.max(0, post.fade - rdt * 2);
    if (mode === 'loading') post.fade = 1;
    film.uniforms.uFade.value = post.fade;

    if (draw) composer.render(rdt);

    // ---- HUD
    hintT -= rdt;
    const inFight = mode === 'fight' || mode === 'dead' || mode === 'fadein';
    ui.mode = mode === 'title' ? 'title' : mode === 'fadein' || mode === 'fadeout' ? 'fight' : mode;
    ui.letterbox += (((mode === 'intro' || game._finalBlow) ? 1 : 0) - ui.letterbox) * damp(4, rdt);
    ui.showHud += ((inFight && mode !== 'dead' ? 1 : mode === 'dead' ? 0.35 : 0) - ui.showHud) * damp(5, rdt);
    ui.player = {
      hp: player.hp, maxHp: game.diffCfg.playerHp, hpLag: player.hpLag, st: player.st, maxSt: 100, stLag: player.stLag,
      // 0 = ready, 1 = just used.
      parryCd: game.diffCfg.parryCooldown > 0 ? Math.max(0, Math.min(1, (player.parryReadyAt - player.time) / game.diffCfg.parryCooldown)) : 0,
      rollCd: Math.max(0, Math.min(1, (player.rollReadyAt - player.time) / PLAYER_CFG.rollCooldown)),
      heavyCd: Math.max(0, Math.min(1, (player.heavyReadyAt - player.time) / PLAYER_CFG.heavyCooldown)),
      parryCount: player.parryCount || 0,
      heavyEmpowered: !!player.heavyEmpowered,
    };
    ui.boss = {
      name: BOSS_CFG.name, visible: mode !== 'intro' && mode !== 'title', hp: boss.hp, maxHp: boss.maxHp,
      hpLag: boss.hpLag, healing: !!boss.healActive, posture: boss.posture, maxPosture: BOSS_CFG.maxPosture, staggered: boss.state === 'stagger', dmgSum: boss.dmgSum,
    };
    if (cam.locked && boss.alive && !boss.vanished && mode === 'fight' && !cam.script) {
      boss.lockPoint(_a).project(camera);
      ui.lock = {
        visible: _a.z < 1 && Math.abs(_a.x) < 1.1 && Math.abs(_a.y) < 1.1,
        x: (_a.x * 0.5 + 0.5) * cssW,
        y: (0.5 - _a.y * 0.5) * cssH,
        deathblow: boss.canBeRiposted(),
      };
    } else ui.lock = { visible: false };
    ui.banner = banner && (mode === 'dead' || mode === 'fadeout' || mode === 'victory') ? banner : null;
    ui.endCard = mode === 'victory' ? endCard : null;
    ui.hint = Math.max(0, Math.min(1, hintT));
    // Portal guidance: a soft glow on the screen edge while the portal is off-screen.
    ui.guide = null;
    if (portal.active && mode === 'aftermath' && !cam.script) {
      portal.centre(_a).project(camera);
      const behind = _a.z > 1;
      let gx = _a.x;
      let gy = _a.y;
      if (behind) {
        gx = -gx;
        gy = -gy;
      }
      const off = behind || Math.abs(gx) > 0.92 || Math.abs(gy) > 0.9;
      if (off) ui.guide = { angle: Math.atan2(-gy * cssH, gx * cssW), alpha: 0.55 + 0.25 * Math.sin(time.real * 2.4) };
    }
    if (mode !== 'warp') ui.white = Math.max(0, (ui.white || 0) - rdt * 2);
    ui.touch = coarse || input.isTouch;
    ui.touchLayout = input.layout;
    ui.stick = input.stick;
    ui.locked = cam.locked;
    for (const k in _held) delete _held[k];
    for (const t of input.touches.values()) if (t.kind === 'btn') _held[t.btn] = true;
    ui.touchHeld = _held;
    ui.pauseBtn = { visible: mode === 'fight' && !userPaused, rect: ui.pauseBtn?.rect || null };
    ui.pauseMenu = null;
    if (draw) hud.draw(ui, rdt);
    sub.update();

    if (draw) adaptResolution(rdt);
  }

  // ---------------------------------------------------------------- go
  await say('마왕이 등장 대사를 연습하는 중');
  await fontsReady;
  stageIntro();
  // Warm up shaders so the first parry flash doesn't hitch.
  renderer.compile(scene, camera);
  let startPaused = false;
  if (deferReveal && params.get('view') !== '1' && !poseParam) {
    // Wait invisibly behind the 2D game until the slash transition finishes and calls reveal().
    mode = 'standby';
    modeT = 0;
    startPaused = true;
    paused = true;
  } else if (params.get('view') === '1') applyViewMode();
  else if (poseParam) applyPoseMode();
  else if (params.get('skip') === '1') {
    bossActor.setTime(LAB ? 4.59 : 4.19);
    placeActors();
    cam.snapBehind(player.pos, boss.chest(_a));
    beginFight();
    entryFade(true);
  } else {
    // Enter straight into the short intro cutscene (both ?boss3d=1 and Act 2 -> 3).
    sfx.unlock();
    sfx.startAmbience();
    mode = 'intro';
    modeT = 0;
    game._introCue1 = false;
    game._introCue2 = false;
    input.clearEdges();
    entryFade(false);
  }
  if (startPaused) paused = true;
  last = performance.now();
  requestAnimationFrame(frame);

  function reveal(gameState) {
    if (gameState !== undefined) opts.gameState = gameState;
    if (old) old.style.display = 'none';
    document.body.style.background = '#000';
    host.style.opacity = '1';
    host.style.pointerEvents = '';
    resize();
    sfx.unlock();
    sfx.startAmbience();
    if (params.get('skip') === '1') {
      bossActor.setTime(LAB ? 4.59 : 4.19);
      placeActors();
      cam.snapBehind(player.pos, boss.chest(_a));
      beginFight();
      entryFade(true);
    } else {
      mode = 'intro';
      modeT = 0;
      game._introCue1 = false;
      game._introCue2 = false;
      input.clearEdges();
      entryFade(false);
    }
    paused = false;
    last = performance.now();
    // Draw the very first 3D frame synchronously so zero black/loading frame flashes.
    tick(1 / 60, true);
  }

  const api = {
    game, renderer, scene, camera, env, fx, sfx, sub, stats, time, ui, player, portal,
    get mode() { return mode; },
    get viewer() { return viewer; },
    get pixelRatio() { return pixelRatio; },
    reveal,
    fps() {
      return frameCount ? frameCount / frameSum : 0;
    },
    setMode(m) {
      mode = m;
      modeT = 0;
    },
    retry,
    setDifficulty(d) {
      if (DIFFICULTIES[d]) {
        game.difficulty = d;
        game.diffCfg = DIFFICULTIES[d];
      }
    },
    skipToFight() {
      bossActor.setTime(LAB ? 4.59 : 4.19);
      cam.snapBehind(player.pos, boss.chest(_a));
      beginFight();
    },
    // Test hook: run the game for `sec` seconds at a fixed step without drawing, then draw once.
    advance(sec, dt = 1 / 30) {
      const was = paused;
      paused = true;
      for (let t = 0; t < sec - 1e-6; t += dt) tick(dt, false);
      tick(1 / 120, true);
      paused = was;
      last = performance.now();
    },
    setPaused(v) {
      paused = !!v;
      last = performance.now();
    },
    get userPaused() { return userPaused; },
    setUserPaused,
    activatePauseOption,
    killBoss() {
      boss.takeHit(boss.hp + 1, 0);
    },
  };
  window.__BOSS3D__ = api;
  return api;
}
