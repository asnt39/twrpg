// Visual-novel beat after the road scene, and the end of the current build: the roadside dims,
// 오로팜's standing illustration rises into the centre, he says one line, and on the next
// click/tap the screen goes dark with "다음 업데이트를 기다려 주세요" and a single
// "타이틀로 돌아가기" button (clears the save and reloads to the 2D title).
//
// The three-turn VN main scene, the chemical-girl route and the 중현 fight are not wired in yet:
// this scene is the cut-off. `twrpg:vn-ready` still fires once the line ends, for whatever
// picks the story up later.
//
// Standalone: one 2D canvas over the page, no imports from the other game modules. Art paths
// live in ./assets.js (overwrite the PNG to swap the illustration). Gets the roadside capture and
// a voxel portrait fallback from src/crossy/, or draws its own background with index.html?vn=1.

import { VN_ASSETS, SAVE_KEYS, loadVNImage } from './assets.js';

const FONT = "'Gowun Dodum', 'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
const NAME_FONT = "'Jua', 'Gowun Dodum', 'Apple SD Gothic Neo', sans-serif";

export const LINES = [
  // who '' = inner monologue (no name tag).
  { who: '', text: '(…이 AI티 나는 일러는 뭐지..? 나중에 누군가 새로 그려주길 기대해야겠는데..)' },
  { who: '오로팜', text: '...일어났다. 나머지는 다음 차례에 처리하지.' },
];
const CUTOFF_TEXT = '다음 업데이트를 기다려 주세요';
const TITLE_BTN = '타이틀로 돌아가기';
// End-screen shortcuts: each one reloads into a fresh, save-less start of that scene, so nothing
// (camera, BGM, overlays, minigame state, HP) carries over.
export const JUMPS = [
  { id: 'village', label: '마을', query: 'start=village' },
  { id: 'castle', label: '마왕성', query: 'start=castle' },
  { id: 'boss', label: '보스전', query: 'boss3d=1' },
  { id: 'crossy', label: '길건너기', query: 'crossy=1' },
];

let running = null;

function loadFonts() {
  if (!document.querySelector('link[data-vn-font]')) {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Gowun+Dodum&family=Jua&display=swap';
    l.dataset.vnFont = '1';
    document.head.appendChild(l);
  }
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const w = Promise.all([document.fonts.load(`20px 'Gowun Dodum'`, '오로팜'), document.fonts.load(`20px 'Jua'`, '오로팜')]).catch(() => {});
  return Promise.race([w, new Promise((r) => setTimeout(r, 2000))]);
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function wrap(g, text, maxW) {
  const out = [];
  let line = '';
  for (const word of text.split(/(\s+)/)) {
    const test = line + word;
    if (g.measureText(test).width <= maxW || !line) line = test;
    else {
      out.push(line.trimEnd());
      line = word.trimStart();
    }
  }
  out.push(line);
  return out;
}

// Real blur where the canvas filter exists; shrink-and-stretch elsewhere.
function softBlur(src, w, h, k) {
  const probe = document.createElement('canvas').getContext('2d');
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const og = out.getContext('2d');
  if (typeof probe.filter === 'string') {
    probe.filter = 'blur(2px)';
    if (probe.filter === 'blur(2px)') {
      const pad = k * 4;
      og.filter = `blur(${Math.round(k * 1.6)}px)`;
      og.drawImage(src, -pad, -pad, w + pad * 2, h + pad * 2);
      return out;
    }
  }
  const small = document.createElement('canvas');
  small.width = Math.max(8, Math.round(w / k));
  small.height = Math.max(8, Math.round(h / k));
  const sg = small.getContext('2d');
  sg.imageSmoothingEnabled = true;
  sg.drawImage(src, 0, 0, small.width, small.height);
  og.imageSmoothingEnabled = true;
  og.imageSmoothingQuality = 'high';
  og.drawImage(small, 0, 0, w, h);
  return out;
}

// Fallback background when opened directly: a clean dark tone.
function fallbackBackground(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2a2233');
  bg.addColorStop(1, '#141019');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  return c;
}

// Back to the 2D title with a fresh run. Anything listening can take over by calling
// preventDefault() on the event.
function returnToTitle(detail, query = '') {
  const ev = new CustomEvent('twrpg:return-title', { detail: { ...detail, target: query || 'title' }, cancelable: true });
  if (!window.dispatchEvent(ev)) return;
  for (const k of SAVE_KEYS) {
    try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ }
  }
  location.href = location.pathname + (query ? '?' + query : '');
}

export function startVN(opts = {}) {
  if (running) return running;
  running = boot(opts);
  return running;
}

async function boot(opts) {
  const old = document.getElementById('game');
  if (old) old.style.display = 'none';
  document.body.style.background = '#141019';
  const host = document.createElement('div');
  host.id = 'vn';
  host.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:#141019;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;z-index:50;';
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  host.appendChild(cv);
  document.body.appendChild(host);
  const g = cv.getContext('2d');

  // Touch devices held upright are force-rotated to landscape by CSS (index.html).
  const coarse = matchMedia('(pointer: coarse)').matches;
  const forcedLand = () => coarse && window.innerHeight > window.innerWidth;
  let w = forcedLand() ? window.innerHeight : window.innerWidth;
  let h = forcedLand() ? window.innerWidth : window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let bgSoft = null;
  const srcBg = opts.background || null;
  const voxelPortrait = opts.portrait || null;

  function resize() {
    w = forcedLand() ? window.innerHeight : window.innerWidth;
    h = forcedLand() ? window.innerWidth : window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const base = srcBg || fallbackBackground(w, h);
    bgSoft = softBlur(base, Math.round(w * dpr), Math.round(h * dpr), 6);
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------- audio
  const ctx = opts.audioCtx || null;
  function tone(f, at, dur, peak, type = 'sine') {
    if (!ctx || ctx.state !== 'running') return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const gg = ctx.createGain();
    const t = ctx.currentTime + at;
    gg.gain.setValueAtTime(0.0001, t);
    gg.gain.exponentialRampToValueAtTime(peak, t + 0.02);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gg);
    gg.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  const chime = () => [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.12, 1.3, 0.05));
  const typeTick = () => tone(1500 + Math.random() * 200, 0, 0.04, 0.012);
  const low = () => {
    tone(98, 0, 2.4, 0.08);
    tone(147, 0.05, 2.2, 0.04, 'triangle');
  };

  // ---------------------------------------------------------------- state
  const state = {
    t: 0, affection: 0, line: 0, shown: 0, done: false, finished: false,
    phase: 'line', // line -> cut (fade to dark) -> end (text + button)
    cutT: 0,
    gameState: opts.gameState || null, act3: opts.act3 || null, crossy: opts.crossy || null,
  };
  const layout = { btn: null, jumps: [] };
  let leaving = false;

  function canLeave() {
    return state.phase === 'cut' && state.cutT > 1.7 && !leaving;
  }
  function leave(query = '') {
    if (!canLeave()) return;
    leaving = query || 'title';
    tone(880, 0, 0.25, 0.05);
    setTimeout(() => returnToTitle({ gameState: state.gameState, crossy: state.crossy }, query), 220);
  }
  const jump = (i) => JUMPS[i] && leave(JUMPS[i].query);

  const advance = () => {
    if (state.phase === 'cut') return;
    if (state.t < 1.2) return;
    if (!state.done) {
      state.shown = LINES[state.line].text.length;
      return;
    }
    if (state.line < LINES.length - 1) {
      state.line++;
      state.shown = 0;
      state.done = false;
      return;
    }
    if (!state.finished) {
      state.finished = true;
      window.dispatchEvent(new CustomEvent('twrpg:vn-ready', { detail: { affection: state.affection, gameState: state.gameState, act3: state.act3, crossy: state.crossy, cutoff: true } }));
    }
    state.phase = 'cut';
    state.cutT = 0;
    low();
  };

  // Screen -> canvas coordinates (undo the CSS rotation on upright phones).
  const toCanvas = (e) => (forcedLand() ? { x: e.clientY, y: window.innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
  const inRect = (b, p, pad) => b && p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
  const onBtn = (p) => inRect(layout.btn, p, 8);
  // Index of the shortcut under p (-1 if none). Slack is half the gap so neighbours never overlap.
  const onJump = (p) => layout.jumps.findIndex((b) => inRect(b, p, b.pad));
  const onKey = (e) => {
    if (['Space', 'Enter', 'KeyZ', 'KeyJ', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
      if (e.repeat) return;
      if (state.phase === 'cut') leave();
      else advance();
      return;
    }
    // 1-4: the scene shortcuts on the end screen.
    const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
    if (n >= 0 && state.phase === 'cut') jump(n);
  };
  const onDown = (e) => {
    e.preventDefault();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (state.phase === 'cut') {
      const p = toCanvas(e);
      const j = onJump(p);
      if (j >= 0) jump(j);
      else if (onBtn(p)) leave();
      return;
    }
    advance();
  };
  const onMove = (e) => {
    const p = toCanvas(e);
    cv.style.cursor = state.phase === 'cut' && canLeave() && (onBtn(p) || onJump(p) >= 0) ? 'pointer' : 'default';
  };
  window.addEventListener('keydown', onKey);
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);

  const [standing] = await Promise.all([loadVNImage('oropham'), loadFonts()]);
  const art = VN_ASSETS.oropham;
  chime();

  // ---------------------------------------------------------------- draw
  function heart(x, y, r, fill) {
    g.beginPath();
    g.moveTo(x, y + r * 0.9);
    g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.45);
    g.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  function drawStanding(t, s) {
    const a = Math.min(1, Math.max(0, (t - 0.2) / 0.8));
    if (a <= 0) return;
    const e = 1 - Math.pow(1 - a, 3);
    const breathe = 1 + Math.sin(t * 1.3) * 0.003;
    g.save();
    g.globalAlpha = e;
    if (standing) {
      const c = art.crop;
      const sx = c.x * standing.naturalWidth;
      const sy = c.y * standing.naturalHeight;
      const sw = c.w * standing.naturalWidth;
      const sh = c.h * standing.naturalHeight;
      let ph = h * art.scale;
      // Keep the face above the dialogue box on short screens.
      const boxTop = h - 152 * s;
      ph = Math.min(ph, (boxTop - 24 * s) / Math.max(0.2, art.focusY + 0.12));
      ph = Math.max(ph, h * 0.8);
      const pw = (sw / sh) * ph;
      const top = Math.max(h - ph, h * 0.03) + (1 - e) * 26 * s;
      g.translate(w / 2, top + ph);
      g.scale(breathe, breathe);
      // A faint warm halo so the dark coat separates from the dimmed road.
      const glow = g.createRadialGradient(0, -ph * 0.7, 0, 0, -ph * 0.7, ph * 0.55);
      glow.addColorStop(0, 'rgba(255,220,232,0.22)');
      glow.addColorStop(1, 'rgba(255,220,232,0)');
      g.fillStyle = glow;
      g.fillRect(-ph * 0.6, -ph * 1.2, ph * 1.2, ph * 1.2);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(standing, sx, sy, sw, sh, -pw / 2, -ph, pw, ph);
    } else if (voxelPortrait) {
      // No illustration file: the voxel close-up captured by the road scene.
      const ph = h * 1.04;
      const pw = (voxelPortrait.width / voxelPortrait.height) * ph;
      g.translate(w / 2, h * 0.02 + ph + (1 - e) * 26 * s);
      g.scale(breathe, breathe);
      g.drawImage(voxelPortrait, -pw / 2, -ph, pw, ph);
    }
    g.restore();
  }

  function draw(dt) {
    state.t += dt;
    const t = state.t;
    const s = Math.max(0.72, Math.min(1.35, Math.min(w / 1100, h / 680) * 1.1));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(bgSoft, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Dim the roadside to a clean dark tone with a soft vignette.
    g.fillStyle = 'rgba(16,12,22,0.62)';
    g.fillRect(0, 0, w, h);
    const vig = g.createRadialGradient(w / 2, h * 0.42, Math.min(w, h) * 0.25, w / 2, h * 0.42, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(60,30,50,0)');
    vig.addColorStop(1, 'rgba(8,6,12,0.7)');
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);
    // Slow motes.
    for (let i = 0; i < 18; i++) {
      const px = ((i * 137.5 + t * (6 + (i % 5) * 2)) % (w + 40)) - 20;
      const py = (h * ((i * 0.618) % 1) - t * (4 + (i % 3) * 3) + h * 2) % h;
      g.fillStyle = `rgba(255,214,230,${0.12 + 0.12 * Math.sin(t * 1.5 + i)})`;
      g.beginPath();
      g.arc(px, py, (1 + (i % 3)) * s, 0, Math.PI * 2);
      g.fill();
    }

    drawStanding(t, s);

    // Affection meter (carried over from the road scene).
    const mx = 20 * s;
    const my = 20 * s;
    const mw = 230 * s;
    const mh = 46 * s;
    const ma = Math.min(1, Math.max(0, (t - 0.5) / 0.5));
    g.globalAlpha = ma;
    g.fillStyle = 'rgba(255,255,255,0.86)';
    rr(g, mx, my, mw, mh, mh / 2);
    g.fill();
    g.strokeStyle = 'rgba(214,96,140,0.55)';
    g.lineWidth = 2;
    g.stroke();
    heart(mx + 26 * s, my + mh / 2, 9 * s, '#ff7aa2');
    g.font = `${Math.round(14 * s)}px ${NAME_FONT}`;
    g.fillStyle = '#7b3a58';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('호감도', mx + 44 * s, my + mh / 2 + 1);
    const bx = mx + 96 * s;
    const bw = mw - 150 * s;
    const bh = 10 * s;
    g.fillStyle = 'rgba(214,96,140,0.18)';
    rr(g, bx, my + mh / 2 - bh / 2, bw, bh, bh / 2);
    g.fill();
    if (state.affection > 0) {
      g.fillStyle = '#ff7aa2';
      rr(g, bx, my + mh / 2 - bh / 2, (bw * state.affection) / 100, bh, bh / 2);
      g.fill();
    }
    g.fillStyle = '#7b3a58';
    g.textAlign = 'right';
    g.fillText(`${state.affection}%`, mx + mw - 16 * s, my + mh / 2 + 1);
    g.globalAlpha = 1;

    // Dialogue box.
    const da = Math.min(1, Math.max(0, (t - 0.9) / 0.4));
    if (da > 0) {
      const line = LINES[state.line];
      if (t > 1.2 && !state.done) {
        const before = Math.floor(state.shown);
        state.shown = Math.min(line.text.length, state.shown + dt * 20);
        if (Math.floor(state.shown) > before && Math.floor(state.shown) % 2 === 0) typeTick();
        if (state.shown >= line.text.length) state.done = true;
      }
      const boxW = Math.min(w - 28 * s, 860 * s);
      const boxH = 132 * s;
      const x = (w - boxW) / 2;
      const y = h - boxH - 20 * s + (1 - da) * 18 * s;
      g.globalAlpha = da;
      g.fillStyle = 'rgba(255,255,255,0.92)';
      rr(g, x, y, boxW, boxH, 22 * s);
      g.fill();
      g.strokeStyle = 'rgba(214,96,140,0.75)';
      g.lineWidth = 2.5 * s;
      g.stroke();
      g.strokeStyle = 'rgba(255,190,210,0.9)';
      g.lineWidth = 1;
      rr(g, x + 6 * s, y + 6 * s, boxW - 12 * s, boxH - 12 * s, 17 * s);
      g.stroke();
      if (line.who) {
        g.font = `${Math.round(18 * s)}px ${NAME_FONT}`;
        const nw = g.measureText(line.who).width + 34 * s;
        const nh = 34 * s;
        const nx = x + 26 * s;
        const ny = y - nh * 0.55;
        g.fillStyle = '#4a2a4f';
        rr(g, nx, ny, nw, nh, nh / 2);
        g.fill();
        g.fillStyle = '#fff';
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(line.who, nx + 17 * s, ny + nh / 2 + 1);
      }
      g.textAlign = 'left';
      const size = Math.round(21 * s);
      g.font = `${size}px ${FONT}`;
      g.fillStyle = '#3a2738';
      g.textBaseline = 'top';
      const lines = wrap(g, line.text, boxW - 60 * s);
      const shown = Math.floor(state.shown);
      let ly = y + 30 * s;
      let cursor = 0;
      for (const ln of lines) {
        const at = line.text.indexOf(ln, cursor);
        cursor = (at < 0 ? cursor : at) + ln.length;
        const k = Math.max(0, Math.min(ln.length, shown - (at < 0 ? 0 : at)));
        if (k <= 0) break;
        g.fillText(ln.slice(0, k), x + 30 * s, ly);
        ly += size * 1.5;
      }
      if (state.done && state.phase === 'line') {
        heart(x + boxW - 34 * s, y + boxH - 26 * s + Math.sin(t * 5) * 3 * s, 7 * s, '#ff7aa2');
      }
      g.textBaseline = 'alphabetic';
      g.globalAlpha = 1;
    }

    // Cut-off: everything sinks into the dark, then the notice and the one button.
    if (state.phase === 'cut') {
      state.cutT += dt;
      const ct = state.cutT;
      const dark = Math.min(1, ct / 1.0);
      g.fillStyle = `rgba(10,8,14,${dark * dark * (3 - 2 * dark)})`;
      g.fillRect(0, 0, w, h);
      const ta = Math.min(1, Math.max(0, (ct - 0.9) / 0.8));
      if (ta > 0) {
        g.globalAlpha = ta;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const size = Math.round(Math.min(34 * s, w / 14));
        g.font = `${size}px ${NAME_FONT}`;
        g.fillStyle = '#f1ebf3';
        g.fillText(CUTOFF_TEXT, w / 2, h * 0.36 + (1 - ta) * 8 * s);
        g.fillStyle = 'rgba(255,122,162,0.85)';
        g.fillRect(w / 2 - 22 * s, h * 0.36 + size * 0.95, 44 * s, 2 * s);
        g.globalAlpha = 1;
      }
      const ba = Math.min(1, Math.max(0, (ct - 1.6) / 0.5));
      if (ba > 0) {
        g.font = `${Math.round(15 * s)}px ${FONT}`;
        const bw2 = g.measureText(TITLE_BTN).width + 44 * s;
        const bh2 = Math.max(44, 40 * s);
        const bx2 = (w - bw2) / 2;
        // Shortcut row: four big pills, at least 44 px tall and apart enough for thumbs.
        const jh = Math.max(46, 50 * s);
        const gap = Math.max(12, 16 * s);
        g.font = `${Math.round(Math.max(15, 17 * s))}px ${NAME_FONT}`;
        const jw = Math.min((w - 32 - gap * 3) / 4, Math.max(96, ...JUMPS.map((jj) => g.measureText(jj.label).width + 40 * s)));
        const rowW = jw * 4 + gap * 3;
        const jx0 = (w - rowW) / 2;
        const jy = h * 0.52;
        g.globalAlpha = ba;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `${Math.round(Math.max(11, 12 * s))}px ${FONT}`;
        g.fillStyle = 'rgba(233,225,236,0.55)';
        g.fillText('바로 가기', w / 2, jy - Math.max(16, 18 * s));
        g.font = `${Math.round(Math.max(15, 17 * s))}px ${NAME_FONT}`;
        layout.jumps = JUMPS.map((jj, i) => {
          const bx = jx0 + i * (jw + gap);
          const b = { x: bx, y: jy, w: jw, h: jh, pad: gap / 2 };
          const picked = leaving === jj.query;
          g.globalAlpha = ba * (leaving && !picked ? 0.45 : 1);
          g.fillStyle = picked ? 'rgba(255,122,162,0.35)' : 'rgba(255,122,162,0.14)';
          rr(g, bx, jy, jw, jh, 14 * Math.max(0.8, s));
          g.fill();
          g.strokeStyle = 'rgba(255,150,185,0.75)';
          g.lineWidth = 1.5;
          g.stroke();
          g.fillStyle = '#f6eef8';
          g.fillText(jj.label, bx + jw / 2, jy + jh / 2 + 1);
          return b;
        });
        g.globalAlpha = 1;
        g.font = `${Math.round(15 * s)}px ${FONT}`;
        const by2 = Math.max(h * 0.74, jy + jh + Math.max(22, 28 * s));
        layout.btn = { x: bx2, y: by2, w: bw2, h: bh2 };
        g.globalAlpha = ba * (leaving ? 0.6 : 1);
        g.fillStyle = 'rgba(255,255,255,0.06)';
        rr(g, bx2, by2, bw2, bh2, bh2 / 2);
        g.fill();
        g.strokeStyle = 'rgba(241,235,243,0.6)';
        g.lineWidth = 1.5;
        g.stroke();
        g.fillStyle = '#e9e1ec';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(TITLE_BTN, w / 2, by2 + bh2 / 2 + 1);
        g.globalAlpha = 1;
      }
      g.textBaseline = 'alphabetic';
    }

    // Fade in from the dark the road scene ended on.
    const f = Math.max(0, 1 - t / 0.6);
    if (f > 0) {
      g.fillStyle = `rgba(10,8,14,${f})`;
      g.fillRect(0, 0, w, h);
    }
  }

  let last = performance.now();
  let stopped = false;
  function frame(now) {
    if (stopped) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    draw(dt);
  }
  requestAnimationFrame(frame);

  const api = {
    state,
    advance,
    get layout() { return layout; },
    get hasIllustration() { return !!standing; },
    leave,
    dispose() {
      stopped = true;
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      host.remove();
      running = null;
    },
  };
  window.__VN__ = api;
  return api;
}
