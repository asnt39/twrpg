// After Act 3: the portal drops the hero into a daylight voxel road-crossing game. Hop over
// lanes of stainless wedge trucks and low-flying hover roadsters to the shoulder, where the
// demon king (out of his armour, hurt) lies next to 완드래곤, who has claimed him. A truck
// settles that. Then the hero patches the king up with whatever is in the bag, and the scene
// hands over to src/vn/.
//
// Standalone module like src/boss3d/: imports nothing from the 2D game. Entry points:
//   startCrossy({ gameState, act3, audioCtx, entry })   (from Act 3's portal)
//   index.html?crossy=1                                  (straight in, for testing)

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initMaterials } from './voxel.js';
import { asphaltTex, concreteTex, brushedTex, blobTex, chevronTex, dotTex, waterTex } from './textures.js';
import { heroModel, wandragonModel, orofamModel, helmModel, plateModel, itemProp } from './models.js';
import { buildWorld, ROWS, rowAt, blocked, SHOULDER_ROW, SHOULDER_Y, COLS, PAD_Y, WATER_Y } from './world.js';
import { River } from './river.js';
import { Traffic } from './traffic.js';
import { Hero } from './hero.js';
import { CrossyInput } from './input.js';
import { CrossyHud, loadCrossyFonts } from './hud.js';
import { CrossyAudio } from './audio.js';
import { CrossyFX } from './fx.js';
import { healList, reaction, itemName, POTION, WANDRAGON_LINES, NAMES } from './story.js';

const SKY = 0xbfe4f4;
// Quarter view, ~50° down, from behind-left: forward (-z) runs to the top-right of the screen,
// +x to the bottom-right. Screen directions map straight onto the hero's (up = forward).
const CAM_DIR = new THREE.Vector3(0.36, 0.78, 0.52).normalize();
const CAM_DIST = 40;
const ORO = { x: -1.2, r: SHOULDER_ROW + 2 }; // where the king lies (centre)
const WAN = { x: 0.3, r: SHOULDER_ROW + 3 }; // where 완드래곤 stands

let running = null;

export function startCrossy(opts = {}) {
  if (running) return running;
  running = boot(opts).catch((e) => {
    running = null;
    throw e;
  });
  return running;
}

async function boot(opts) {
  const params = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const quality = params.get('q') === 'low' || params.get('q') === 'high' ? params.get('q') : coarse ? 'low' : 'high';

  // ---------------------------------------------------------------- DOM
  const old = document.getElementById('game');
  if (old) old.style.display = 'none';
  document.body.style.background = '#f4f8ff';
  const host = document.createElement('div');
  host.id = 'crossy';
  host.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:#f4f8ff;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;z-index:45;';
  const glCanvas = document.createElement('canvas');
  glCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  const hudCanvas = document.createElement('canvas');
  hudCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
  host.append(glCanvas, hudCanvas);
  document.body.appendChild(host);

  const hud = new CrossyHud(hudCanvas);
  const ui = { white: 1, blush: 0, dark: 0, vn: null, err: { t: -1 }, hint: null, log: null, dialog: null, items: null, marker: null, touch: coarse, showPad: false, pad: null, muted: false };
  // Touch devices held upright are force-rotated to landscape by CSS (index.html).
  const forcedLand = () => coarse && window.innerHeight > window.innerWidth;
  let cssW = forcedLand() ? window.innerHeight : window.innerWidth;
  let cssH = forcedLand() ? window.innerWidth : window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : 1.5);
  hud.resize(cssW, cssH, Math.min(window.devicePixelRatio || 1, 2));
  hud.draw(ui, 0);

  // ---------------------------------------------------------------- renderer
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: quality === 'high', alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(dpr);
  renderer.setSize(cssW, cssH, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, CAM_DIST + 4, CAM_DIST + 30);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
  scene.environmentIntensity = 0.45;
  roomEnv.dispose?.();
  pmrem.dispose();

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, CAM_DIST + 60);
  const camTarget = new THREE.Vector3(0, 0, -1.5);
  let zoom = 1;
  let zoomTarget = 1;
  let shake = 0;

  const hemi = new THREE.HemisphereLight(0xe2f2ff, 0x6c8a4c, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
  sun.castShadow = true;
  const sm = quality === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera;
  sc.left = -14;
  sc.right = 14;
  sc.top = 14;
  sc.bottom = -14;
  sc.near = 1;
  sc.far = 60;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const SUN_OFF = new THREE.Vector3(9, 18, 7); // over the camera's shoulder

  // ---------------------------------------------------------------- content
  initMaterials();
  const tex = { asphalt: asphaltTex(256), concrete: concreteTex(128), brushed: brushedTex(256), blob: blobTex(), chevron: chevronTex(), dot: dotTex(), water: waterTex(256) };
  const world = buildWorld(scene, tex);
  const audio = new CrossyAudio(opts.audioCtx || null);
  const fx = new CrossyFX(scene, tex.dot, quality);
  const traffic = new Traffic(scene, tex, fx, audio);
  const river = new River(scene, tex, fx, audio);

  const heroRoot = heroModel();
  scene.add(heroRoot);
  const hero = new Hero(heroRoot);
  const heroBlob = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, alphaMap: tex.blob, transparent: true, opacity: 0.3, depthWrite: false }));
  scene.add(heroBlob);

  // The roadside pair. The king lies on his back along x, head toward 완드래곤.
  const oroOuter = new THREE.Group();
  const oroInner = new THREE.Group();
  const oroModel = orofamModel({ eyesOpen: false });
  oroInner.add(oroModel);
  oroOuter.add(oroInner);
  oroInner.rotation.x = -Math.PI / 2;
  oroInner.position.y = 0.29;
  oroOuter.rotation.y = -Math.PI / 2;
  oroOuter.position.set(ORO.x - 1.15, SHOULDER_Y, -ORO.r); // pivot = feet; body centred on ORO.x
  scene.add(oroOuter);
  const wan = wandragonModel();
  wan.position.set(WAN.x, SHOULDER_Y, -WAN.r);
  scene.add(wan);
  const helm = helmModel();
  helm.position.set(-3.1, SHOULDER_Y, -(ORO.r + 0.2));
  helm.rotation.set(0.2, 0.7, Math.PI / 2.3);
  helm.position.y += 0.28;
  scene.add(helm);
  const plate = plateModel();
  plate.position.set(1.6, SHOULDER_Y + 0.02, -(ORO.r - 0.2));
  plate.rotation.y = 0.6;
  scene.add(plate);
  for (const c of [-3, -2, -1, 0]) blocked.add(`${ORO.r},${c}`);
  for (const c of [0, 1]) blocked.add(`${WAN.r},${c}`);
  // Hero can't go past the shoulder's rail.
  hero.maxRow = SHOULDER_ROW + 3;
  // Warm the cache for the standing illustration shown at the end.
  import('../vn/assets.js').then((m) => m.preloadVNAssets()).catch(() => {});

  const input = new CrossyInput(host);
  input.onGesture = () => audio.unlock();
  const fontsReady = loadCrossyFonts();

  // ---------------------------------------------------------------- sizing
  let _camW = -1;
  let _camH = -1;
  let _camZoom = -1;
  function frameCamera(force = false) {
    if (!force && cssW === _camW && cssH === _camH && Math.abs(zoom - _camZoom) < 1e-5) return;
    _camW = cssW;
    _camH = cssH;
    _camZoom = zoom;
    const aspect = cssW / cssH;
    // Enough columns on a phone held upright, enough rows ahead in landscape.
    const halfH = Math.max(4.7, 6.6 / aspect) / zoom;
    const halfW = halfH * aspect;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
    fx.setPointScale((cssH * dpr) / (halfH * 2));
  }
  const resize = () => {
    cssW = forcedLand() ? window.innerHeight : window.innerWidth;
    cssH = forcedLand() ? window.innerWidth : window.innerHeight;
    renderer.setSize(cssW, cssH, false);
    hud.resize(cssW, cssH, Math.min(window.devicePixelRatio || 1, 2));
    input.layout(cssW, cssH);
    frameCamera(true);
  };
  let orientTimer = 0;
  const onOrient = () => {
    clearTimeout(orientTimer);
    orientTimer = setTimeout(resize, 120);
  };
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', onOrient);
  resize();

  // ---------------------------------------------------------------- state
  const gameState = opts.gameState ? JSON.parse(JSON.stringify(opts.gameState)) : null;
  const stats = { deaths: 0, hops: 0, start: 0, item: null, tries: [] };
  let phase = 'enter';
  let phaseT = 0;
  let time = 0;
  let hitstop = 0;
  let checkpoint = { c: 0, r: 0 };
  let deadT = 0;
  let stopped = false;
  let director = null;
  let waitT = 0;
  let waitFn = null;
  let itemsState = null;
  let wanFly = null;
  let usedProp = null;
  let usedPropT = 0;
  let rogueHit = false;
  let hintT = 0;
  let logT = 0;
  const _v = new THREE.Vector3();

  hero.reset(0, 0);
  hero.drop = 1;
  hero.dropHold = true; // hangs in the sky until the glitch has played
  hero.locked = true;

  function hint(text, dur = 3.5, high = false) {
    ui.hint = { text, a: 0, high };
    hintT = dur;
  }
  function log(text, dur = 2.4, color) {
    ui.log = { text, a: 1, age: 0, color };
    logT = dur;
    audio.log();
  }

  // Dialogue: say() opens a box and returns a wait-predicate for the director.
  function openDialog(who, text, o = {}) {
    const sp = who ? NAMES[who] : null;
    ui.dialog = {
      speaker: sp ? sp.name : '', color: sp ? sp.color : null, text, shown: 0, done: false, age: 0, closed: false,
      system: !who, cps: o.cps || 30, hold: o.hold || false, noArrow: !!o.hold, auto: o.auto || 0,
    };
    return ui.dialog;
  }
  function say(who, text, o) {
    const d = openDialog(who, text, o);
    return () => d.closed;
  }
  function updateDialog(dt, confirm) {
    const d = ui.dialog;
    if (!d) return;
    d.age += dt;
    const before = Math.floor(d.shown);
    const limit = d.hold ? d.text.length : d.text.length;
    d.shown = Math.min(limit, d.shown + dt * d.cps);
    if (Math.floor(d.shown) > before && Math.floor(d.shown) % 2 === 0 && d.text[Math.floor(d.shown) - 1] !== ' ') audio.type();
    d.done = d.shown >= d.text.length;
    if (d.hold) return;
    if (d.auto && d.done) {
      d.auto -= dt;
      if (d.auto <= 0) {
        d.closed = true;
        ui.dialog = null;
      }
      return;
    }
    if (confirm) {
      if (!d.done) d.shown = d.text.length;
      else {
        d.closed = true;
        ui.dialog = null;
        audio.blip();
      }
    }
  }

  function runDirector(dt) {
    if (!director) return;
    if (waitT > 0) {
      waitT -= dt;
      if (waitT > 0) return;
    }
    if (waitFn) {
      if (!waitFn()) return;
      waitFn = null;
    }
    const r = director.next();
    if (r.done) {
      director = null;
      return;
    }
    if (typeof r.value === 'number') waitT = r.value;
    else if (typeof r.value === 'function') waitFn = r.value;
  }

  // ---------------------------------------------------------------- death / respawn
  // Fell in the river (or was swept off the edge): a splash, then he sinks.
  function drownHero() {
    if (hero.dead) return;
    hero.dead = true;
    hero.drown = true;
    hero.ride = null;
    hero.fling = null;
    stats.deaths++;
    deadT = 0;
    shake = Math.max(shake, 0.12);
    audio.splash();
    const p = heroRoot.position;
    fx.debris(p.x, WATER_Y + 0.1, p.z, 22, [0xdff6ff, 0x8fd3f5, 0xffffff, 0x4aa8e0], 0, 4.5);
    fx.dust(p.x, WATER_Y, p.z, 6, [0.85, 0.95, 1]);
  }

  function killHero(v) {
    if (hero.dead) return;
    hero.dead = true;
    stats.deaths++;
    deadT = 0;
    const dir = v && v.lane ? v.lane.dir : 1;
    hero.fling = { vx: dir * (v && v.kind === 'roadster' ? 12 : 8), vy: 5.5, spin: dir * 14, y: heroRoot.position.y };
    hitstop = 0.06;
    shake = Math.max(shake, 0.3);
    audio.splat();
    const p = heroRoot.position;
    fx.debris(p.x, p.y + 0.4, p.z, 14, [0xf3f2ee, 0x6fbfec, 0xf1c7a1, 0x3b2a20], dir, 5);
    fx.dust(p.x, p.y, p.z, 10);
  }

  function respawn() {
    // Nearest free tile on the checkpoint row to where he was.
    let c = Math.round(Math.max(-COLS, Math.min(COLS, hero.c)));
    for (let k = 0; k < COLS * 2; k++) {
      const cand = [c + k, c - k];
      const ok = cand.find((x) => hero.canStand(x, checkpoint.r));
      if (ok !== undefined) {
        c = ok;
        break;
      }
    }
    hero.reset(c, checkpoint.r);
    hero.fling = null;
    hero.drown = false;
    hero.drop = 0.6;
    heroRoot.rotation.set(0, Math.PI, 0);
    heroRoot.scale.set(1, 1, 1);
    fx.sparkle(c, 0.2, -checkpoint.r, 8, [1, 1, 1]);
  }

  // ---------------------------------------------------------------- the roadside scene
  function* roadside() {
    hero.locked = true;
    hero.queue.length = 0;
    yield () => !hero.hopping;
    audio.bedLevel(0.02, 1.2);
    zoomTarget = 1.25;
    // Hero turns to face them.
    hero.yawTarget = Math.PI;
    yield 0.9;
    yield say('wan', WANDRAGON_LINES[0]);
    yield 0.15;
    yield say('wan', WANDRAGON_LINES[1]);
    yield 0.2;
    // Third line: he never finishes it. The truck is launched so it lands on the dash.
    const d = openDialog('wan', WANDRAGON_LINES[2], { cps: 15, hold: true });
    const truck = traffic.rogueTruck(-WAN.r, -1, 27);
    audio.truckPass(0, 27);
    yield () => rogueHit;
    d.closed = true;
    ui.dialog = null;
    yield 1.0;
    log('[완드래곤 사망]', 2.6);
    yield 2.4;
    void truck;
    // The genre slips again: a dating sim leaks in. Glitch, then the roadside goes soft and pink,
    // an affection meter appears, and the rest plays as VN beats (no more free movement).
    ui.err = { t: 0, main: 'ERR_GENRE_MISMATCH', sub: 'expected: road_crossing   received: dating_sim' };
    audio.glitch();
    shake = Math.max(shake, 0.35);
    hitstop = 0.08;
    yield 0.55;
    ui.vn = { a: 0, aff: 0 };
    audio.bedLevel(0.03, 1.5);
    audio.chime();
    zoomTarget = 1.32;
    hero.yawTarget = Math.atan2(ORO.x - hero.c, hero.r - ORO.r);
    yield 1.0;
    yield say(null, '[길가에 오로팜이 쓰러져 있다. 숨은 아직 붙어 있다.]');
    yield say(null, '(…저게 아까 그 오로팜 맞아? 아까는 분명 덩치 큰 3D 마왕이었는데. 지금은 네모네모한 도트 아가씨가 누워 있네.)');
    openItems();
  }

  function impact() {
    rogueHit = true;
    hitstop = 0.13;
    shake = 0.9;
    audio.crash();
    const p = wan.position;
    fx.debris(p.x, p.y + 0.5, p.z, 46, [0x2e5a3c, 0x234630, 0xe6dbc0, 0xc3c6c9, 0x9ea2a6, 0x0d1014, 0xeeeeea], -1, 7);
    fx.smoke(p.x - 0.4, p.y + 0.6, p.z, 12);
    fx.dust(p.x, p.y, p.z, 16);
    wanFly = { vx: -15, vy: 9.5, vz: 2.2, wx: 9, wz: -6, t: 0 };
  }

  function* treat(item) {
    itemsState = null;
    ui.items = null;
    const re = reaction(item.id);
    stats.tries.push(item.id);
    audio.item(item.id);
    yield 0.35;
    if (!re.ok) {
      audio.fail();
      yield say(null, re.sys);
      yield say('oro', re.line);
      item.dim = true;
      item.tag = '맹물';
      item.tagColor = '#8a8d95';
      openItems();
      return;
    }
    stats.item = item.id;
    // Set the thing down on / next to him, with a little pop.
    const prop = itemProp(item.id);
    if (prop) {
      const spot = {
        village_pig: [ORO.x - 0.2, 0, -ORO.r + 0.62, 0.3],
        haybale: [ORO.x - 0.3, 0.22, -ORO.r, 0.1],
        beehive: [ORO.x + 1.55, 0, -ORO.r + 0.4, 0],
        iron_pot: [ORO.x + 1.6, 0, -ORO.r + 0.35, 0.4],
        bucket: [ORO.x + 1.6, 0, -ORO.r + 0.35, 0.4],
        dentures: [ORO.x + 1.1, 0.25, -ORO.r + 0.35, 0.6],
      }[item.id] || [ORO.x + 0.3, 0, -ORO.r + 0.6, 0.7];
      prop.position.set(spot[0], SHOULDER_Y + spot[1], spot[2]);
      prop.rotation.y = spot[3];
      prop.scale.setScalar(0.01);
      scene.add(prop);
      usedProp = prop;
      usedPropT = 0;
    }
    // Item-specific beat in the world.
    const op = _v.set(ORO.x, 0.3, -ORO.r).clone();
    if (item.id === 'beehive') fx.sparkle(op.x, op.y, op.z, 18, [1, 0.85, 0.3]);
    else if (item.id === 'haybale') fx.debris(op.x, 0.6, op.z, 16, [0xe3c766, 0xcfae4c, 0xf0d98a], 0, 2);
    else if (item.id === 'iron_pot' || item.id === 'bucket') {
      shake = 0.25;
      fx.sparkle(op.x + 1, 0.4, op.z, 10, [1, 1, 0.8]);
    } else fx.sparkle(op.x, op.y, op.z, 14, [0.8, 1, 0.85]);
    yield say(null, re.sys);
    audio.heal();
    yield 0.2;
    // He gets up: sits, then stands and turns to the hero.
    phase = 'wake';
    phaseT = 0;
    audio.rise();
    yield () => phaseT > 1.7;
    yield say('oro', re.line);
    yield 0.15;
    toVN();
  }

  // ---------------------------------------------------------------- item window
  let healItems = null;
  function openItems() {
    if (!healItems) {
      healItems = healList(gameState);
      if (gameState) {
        gameState.inventory = gameState.inventory || [];
        if (!gameState.inventory.includes(POTION)) gameState.inventory.push(POTION);
      }
      log(`[${itemName(POTION)} 획득]`, 2.0, '#ff8f9a');
    }
    itemsState = { sel: 0, age: 0 };
    phase = 'items';
    hintT = Math.min(hintT, 0.2);
    audio.select();
  }

  function useItem(i) {
    const it = healItems[i];
    if (!it) return;
    phase = 'treat';
    director = treat(it);
  }

  // ---------------------------------------------------------------- VN handoff
  function toVN() {
    phase = 'tovn';
    phaseT = 0;
  }

  function capture() {
    // Background: the roadside as it is now.
    camTarget.set(ORO.x + 0.5, 0, -ORO.r + 0.3);
    zoom = 1.3;
    frameCamera();
    placeCamera(0);
    ui.marker = null;
    renderer.render(scene, camera);
    const bg = document.createElement('canvas');
    bg.width = glCanvas.width;
    bg.height = glCanvas.height;
    bg.getContext('2d').drawImage(glCanvas, 0, 0);
    // Portrait: the king standing, eyes open, lit for a close-up on a transparent background.
    const ps = new THREE.Scene();
    const pm = orofamModel({ eyesOpen: true });
    ps.add(pm);
    ps.add(new THREE.HemisphereLight(0xfff4f8, 0x5a4a66, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2, 3, 4);
    ps.add(key);
    const rim = new THREE.DirectionalLight(0xff9ab8, 2.4);
    rim.position.set(-3, 2, -3);
    ps.add(rim);
    ps.environment = scene.environment;
    ps.environmentIntensity = 0.3;
    // Close-up from the waist up, three-quarter on, slightly below eye level (he looms).
    const pc = new THREE.PerspectiveCamera(16, cssW / cssH, 0.1, 50);
    const hgt = pm.userData.height;
    pc.position.set(1.2, hgt * 0.6, 6.6);
    pc.lookAt(0, hgt * 0.63, 0);
    pm.rotation.y = -0.38;
    renderer.setClearColor(0x000000, 0);
    const bgWas = scene.background;
    renderer.render(ps, pc);
    const portrait = document.createElement('canvas');
    portrait.width = glCanvas.width;
    portrait.height = glCanvas.height;
    portrait.getContext('2d').drawImage(glCanvas, 0, 0);
    void bgWas;
    ps.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    return { bg, portrait };
  }

  async function launchVN() {
    let mod;
    try {
      mod = await import('../vn/index.js');
    } catch (e) {
      console.error('[crossy] could not load the VN module', e);
      phase = 'stuck';
      log('[다음 장면을 불러오지 못했어]', 99, '#ff4b4b');
      return;
    }
    const shots = capture();
    const ctx = audio.handoff();
    const result = {
      act: 'crossy', deaths: stats.deaths, hops: hero.hops + stats.hops, healedWith: stats.item, tries: stats.tries,
      time: Math.round((time - stats.start) * 10) / 10,
    };
    teardown();
    mod.startVN({ entry: opts.entry || 'url', gameState, act3: opts.act3 || null, crossy: result, audioCtx: ctx, background: shots.bg, portrait: shots.portrait });
  }

  // ---------------------------------------------------------------- camera
  function placeCamera(dt) {
    const s = shake > 0 ? shake : 0;
    const ox = (Math.random() - 0.5) * s * 0.5;
    const oy = (Math.random() - 0.5) * s * 0.5;
    camera.position.copy(camTarget).addScaledVector(CAM_DIR, CAM_DIST);
    camera.position.x += ox;
    camera.position.y += oy;
    camera.lookAt(camTarget.x + ox, camTarget.y + oy, camTarget.z);
    sun.position.copy(camTarget).add(SUN_OFF);
    sun.target.position.copy(camTarget);
    void dt;
  }

  // ---------------------------------------------------------------- frame
  let last = performance.now();
  let paused = false;

  function tick(dt) {
    if (stopped) return;
    time += dt;
    phaseT += dt;
    const events = input.drain();
    let confirm = false;
    const dirs = [];
    let tap = null;
    for (const e of events) {
      if (e.type === 'confirm') confirm = true;
      else if (e.type === 'dir') dirs.push(e.d);
      else if (e.type === 'tap') tap = e;
      else if (e.type === 'mute') ui.muted = audio.toggleMute();
      if (e.pad) ui.padHeld = input.padHeld;
    }
    // Outside free movement a tap just advances text.
    if (tap && phase !== 'play' && phase !== 'items') confirm = true;

    // Hitstop freezes the world but not the HUD.
    let wdt = dt;
    if (hitstop > 0) {
      hitstop -= dt;
      wdt = 0;
    }

    // ---- phase logic
    if (phase === 'enter') {
      ui.white = Math.max(0, 1 - phaseT / 0.55);
      ui.err.t = phaseT - 0.05;
      if (phaseT > 0.05 && !ui._glitched) {
        ui._glitched = true;
        audio.glitch();
        audio.startAmbience();
      }
      if (phaseT > 0.62) hero.dropHold = false; // falls in
      if (phaseT > 0.95) {
        phase = 'play';
        phaseT = 0;
        hero.locked = false;
        stats.start = time;
        ui.showPad = true;
        hint(coarse ? '탭: 앞으로 · 스와이프 / 패드: 방향' : '↑ / W: 앞으로 · ← → ↓ 로 이동', 4.5);
      }
    } else if (phase === 'play') {
      for (const d of dirs) hero.request(d);
      if (tap) hero.request('up');
    } else if (phase === 'items') {
      const n = healItems.length;
      itemsState.age += dt;
      for (const d of dirs) {
        if (d === 'up') itemsState.sel = (itemsState.sel + n - 1) % n;
        if (d === 'down') itemsState.sel = (itemsState.sel + 1) % n;
        if (d === 'up' || d === 'down') audio.blip();
      }
      if (tap) {
        const hitRow = hud.layout.items.find((r) => tap.x >= r.x && tap.x <= r.x + r.w && tap.y >= r.y && tap.y <= r.y + r.h);
        if (hitRow) {
          itemsState.sel = hitRow.idx;
          confirm = true;
        }
      }
      if (confirm && itemsState.age > 0.2) {
        confirm = false;
        audio.select();
        useItem(itemsState.sel);
      }
    } else if (phase === 'wake') {
      // Sit up (0 → 0.8 s), then stand and turn (0.8 → 1.6 s).
      const t = phaseT;
      const a = Math.min(1, t / 0.8);
      const b = Math.max(0, Math.min(1, (t - 0.9) / 0.7));
      const ea = 1 - Math.pow(1 - a, 3);
      const eb = b * b * (3 - 2 * b);
      oroInner.rotation.x = -Math.PI / 2 + (Math.PI / 2 - 0.5) * ea + 0.5 * eb;
      oroInner.position.y = 0.29 * (1 - ea) + Math.sin(eb * Math.PI) * 0.12;
      oroOuter.rotation.y = -Math.PI / 2 + (Math.PI / 2 + 0.35) * eb;
      oroOuter.position.x = ORO.x - 1.15 * (1 - eb);
      if (t > 0.85 && !ui._dustUp) {
        ui._dustUp = true;
        fx.dust(ORO.x, 0, -ORO.r, 14);
      }
    } else if (phase === 'tovn') {
      // Short fade to dark, then the standing illustration (src/vn/).
      ui.dark = Math.min(1, phaseT / 0.5);
      audio.bedLevel(0.0001, 0.5);
      if (phaseT > 0.52 && !ui._vnLaunch) {
        ui._vnLaunch = true;
        launchVN();
      }
    }
    // Dialogue + director run during the story phases.
    updateDialog(dt, confirm && phase !== 'items');
    runDirector(dt);

    // ---- river drifts first so the hero lands on where the pads are now
    river.update(wdt, time);

    // ---- hero
    traffic.hero = { x: hero.x, row: hero.row };
    if (!hero.dead) {
      hero.update(wdt, {
        onHop: (blockedHop) => {
          if (blockedHop) audio.bump();
          else audio.hop();
        },
        onLand: (fromDrop) => {
          const wet = rowAt(hero.r) && rowAt(hero.r).type === 'river';
          if (wet) {
            // Landing in the river: a pad under him carries him, open water drowns him.
            const pad = river.padAt(hero.r, hero.c);
            if (pad) {
              hero.ride = pad;
              hero.off = hero.c - pad.x;
              audio.plop();
              fx.sparkle(hero.c, PAD_Y + 0.05, -hero.r, 5, [0.8, 0.95, 1]);
            } else {
              drownHero();
              return;
            }
          } else if (fromDrop) audio.drop();
          else audio.land();
          const p = heroRoot.position;
          if (!wet) fx.dust(p.x, p.y, p.z, fromDrop ? 10 : 4);
          // Checkpoints: grass medians and the shoulder.
          const row = rowAt(hero.r);
          if (row && row.checkpoint && hero.r > checkpoint.r) checkpoint = { c: hero.c, r: hero.r };
          if (phase === 'play' && hero.r >= SHOULDER_ROW) {
            phase = 'cutscene';
            phaseT = 0;
            ui.showPad = false;
            director = roadside();
          }
        },
      });
      // Swept past the edge of the playable bank on a pad.
      if (!hero.dead && hero.ride && Math.abs(hero.c) > COLS + 0.6) drownHero();
      // Traffic hits (roadsters only when they are down at head height).
      if (phase === 'play' && hero.drop === 0) {
        const v = traffic.hit(hero.x, hero.row);
        if (v && (v.kind === 'truck' || v.mesh.position.y < 1.2)) killHero(v);
      }
    } else {
      deadT += dt;
      const f = hero.fling;
      if (hero.drown) {
        // Sinks with a spin and shrinks away.
        heroRoot.position.y -= 1.6 * wdt;
        heroRoot.rotation.y += 7 * wdt;
        const k = Math.max(0.05, 1 - deadT * 1.3);
        heroRoot.scale.set(k, k, k);
        if (deadT >= 0.8) respawn();
      }
      if (f) {
        heroRoot.position.x += f.vx * wdt;
        f.vy -= 20 * wdt;
        heroRoot.position.y += f.vy * wdt;
        heroRoot.rotation.z += f.spin * wdt;
        heroRoot.rotation.x += f.spin * 0.4 * wdt;
        heroRoot.scale.set(1.15, 0.7, 1.15);
      }
      if (!hero.drown && deadT >= 0.45) respawn();
    }
    heroBlob.position.set(heroRoot.position.x, (rowAt(hero.row) ? (rowAt(hero.row).type === 'grass' ? 0 : rowAt(hero.row).type === 'river' ? PAD_Y : -0.09) : 0) + 0.012, heroRoot.position.z);
    heroBlob.visible = !hero.dead;
    const lift = Math.max(0, heroRoot.position.y);
    heroBlob.scale.setScalar(1 / (1 + lift * 0.6));

    // ---- traffic + story truck
    traffic.update(wdt, time);
    if (traffic.rogue) {
      traffic.updateRogue(wdt, SHOULDER_Y);
      if (!rogueHit && traffic.rogue.x - 1.4 <= wan.position.x + 0.35) impact();
      if (traffic.rogue.x < -40) {
        traffic.group.remove(traffic.rogue.mesh, traffic.rogue.blob);
        traffic.rogue.mesh.traverse((o) => o.geometry && o.geometry.dispose());
        traffic.rogue = null;
      }
    }
    if (wanFly) {
      wanFly.t += wdt;
      wanFly.vy -= 16 * wdt;
      wan.position.x += wanFly.vx * wdt;
      wan.position.y += wanFly.vy * wdt;
      wan.position.z += wanFly.vz * wdt;
      wan.rotation.x += wanFly.wx * wdt;
      wan.rotation.z += wanFly.wz * wdt;
      if (wanFly.t > 2.5) {
        wan.visible = false;
        wanFly = null;
      }
    }
    // Idle life on the roadside: 완드래곤 shifts his weight, the king breathes.
    if (!wanFly && wan.visible && !rogueHit) wan.rotation.z = Math.sin(time * 1.3) * 0.025;
    if (phase !== 'wake' && phase !== 'treat' && phase !== 'tovn') oroModel.scale.y = 1 + Math.sin(time * 1.6) * 0.008;
    if (usedProp && usedPropT < 0.4) {
      usedPropT += dt;
      const u = Math.min(1, usedPropT / 0.25);
      usedProp.scale.setScalar(Math.max(0.01, u < 1 ? u * 1.15 : 1));
      if (usedPropT >= 0.25) usedProp.scale.setScalar(1);
    }
    fx.update(wdt);

    // ---- camera
    let want;
    if (phase === 'cutscene' || phase === 'items' || phase === 'treat' || phase === 'wake' || phase === 'tovn') {
      want = _v.set((ORO.x + WAN.x + hero.x) / 3 + 0.4, 0, -(ORO.r + 0.2));
      if (rogueHit && phase === 'cutscene') want.x -= 1.2;
    } else {
      want = _v.set(Math.max(-3, Math.min(3, hero.x * 0.55)), 0, -hero.rz - 2.0);
    }
    const k = 1 - Math.exp(-dt * (phase === 'play' ? 5 : 2.6));
    camTarget.lerp(want, k);
    zoom += (zoomTarget - zoom) * (1 - Math.exp(-dt * 2.5));
    frameCamera();
    shake = Math.max(0, shake - dt * 2.2);
    placeCamera(dt);

    // ---- HUD
    hintT -= dt;
    if (ui.hint) ui.hint.a = Math.max(0, Math.min(1, hintT * 2, (ui.hint.a || 0) + dt * 4));
    if (ui.log) {
      ui.log.age += dt;
      logT -= dt;
      ui.log.a = Math.max(0, Math.min(1, logT * 2.5));
      if (logT <= 0) ui.log = null;
    }
    if (phase !== 'enter' && ui.err.t >= 0 && ui.err.t < 2) ui.err.t += dt;
    if (ui.vn) ui.vn.a = Math.min(1, ui.vn.a + dt / 0.7);
    ui.items = phase === 'items' && itemsState ? {
      title: '무엇을 쓸까?', subtitle: '오로팜 · 쓰러져 있다', list: healItems, sel: itemsState.sel, age: itemsState.age,
      footer: coarse ? '눌러서 사용' : '↑ ↓ 선택 · Space / Enter 사용',
    } : null;
    ui.marker = null;
    ui.pad = input.pad;
    ui.touch = input.touch;
    ui.showPad = phase === 'play';
  }

  function render() {
    renderer.render(scene, camera);
    hud.draw(ui, time);
  }

  function frame(now) {
    if (stopped) return;
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;
    if (dt <= 0) dt = 1 / 60;
    if (paused) return;
    tick(dt);
    if (!stopped) render();
  }

  // ---------------------------------------------------------------- teardown
  function teardown() {
    if (stopped) return;
    stopped = true;
    clearTimeout(orientTimer);
    window.removeEventListener('resize', resize);
    window.removeEventListener('orientationchange', onOrient);
    input.dispose();
    traffic.dispose();
    river.dispose();
    fx.dispose();
    world.dispose();
    const seen = new Set();
    scene.traverse((o) => {
      if (o.geometry && !seen.has(o.geometry)) {
        seen.add(o.geometry);
        o.geometry.dispose();
      }
      if (o.material && !seen.has(o.material)) {
        seen.add(o.material);
        o.material.dispose();
      }
    });
    for (const t of Object.values(tex)) t.dispose();
    if (scene.environment) scene.environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    host.remove();
    if (window.__CROSSY__ === api) window.__CROSSY__ = null;
    running = null;
  }

  // ---------------------------------------------------------------- go
  await fontsReady;
  placeCamera(0);
  renderer.compile(scene, camera);
  requestAnimationFrame(frame);

  const api = {
    scene, camera, renderer, hero, traffic, river, ui, stats, input, SHOULDER_ROW, ORO,
    get phase() { return phase; },
    setPaused(v) {
      paused = !!v;
      last = performance.now();
    },
    // Fixed-step simulation for scripted checks (no drawing until the end).
    advance(sec, dt = 1 / 60) {
      const was = paused;
      paused = true;
      for (let t = 0; t < sec - 1e-6; t += dt) tick(dt);
      if (!stopped) render();
      paused = was;
      last = performance.now();
    },
    // Same, but never draws (fast for bots under software GL).
    step(sec, dt = 1 / 60) {
      for (let t = 0; t < sec - 1e-6; t += dt) tick(dt);
    },
    press(type, d) {
      input.events.push(type === 'dir' ? { type, d } : { type });
    },
    tapAt(x, y) {
      input.events.push({ type: 'tap', x, y });
    },
    // Test helper: put the hero on a row (skips the traffic).
    warpTo(c, r) {
      hero.reset(c, r);
      checkpoint = { c, r };
    },
    teardown,
  };
  window.__CROSSY__ = api;
  return api;
}

// Silence the unused-import lint for ROWS (kept for debugging in the console).
void ROWS;
