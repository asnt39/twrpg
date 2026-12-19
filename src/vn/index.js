// Act 4 entry: the genre turns into a dating sim. This is only the opening beat — the layout
// (soft-focus background, standing portrait, affection meter at 0 %, dialogue box) and the
// demon king's first line. The three-turn main scene comes next.
//
// Standalone: one 2D canvas over the page, no imports from the other modules. Gets its
// background and portrait as canvases from the road scene (src/crossy/), or draws its own
// when opened directly with index.html?vn=1.

const FONT = "'Gowun Dodum', 'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
const NAME_FONT = "'Jua', 'Gowun Dodum', 'Apple SD Gothic Neo', sans-serif";

export const FIRST_LINES = [
  { who: '오로팜', text: '빚을 졌군, 인간. 마왕은 빚을 오래 두지 않는다.' },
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

// Cheap, portable blur: shrink then stretch with smoothing on (ctx.filter isn't everywhere).
function softBlur(src, w, h, k) {
  // Real blur where the canvas filter exists (Chrome, Firefox, recent Safari).
  const probe = document.createElement('canvas').getContext('2d');
  if (typeof probe.filter === 'string') {
    probe.filter = 'blur(2px)';
    if (probe.filter === 'blur(2px)') {
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const og = out.getContext('2d');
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
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const og = out.getContext('2d');
  og.imageSmoothingEnabled = true;
  og.imageSmoothingQuality = 'high';
  og.drawImage(small, 0, 0, w, h);
  return out;
}

// Fallback background when opened directly: a sunny roadside wash.
function fallbackBackground(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#bfe4f4');
  sky.addColorStop(0.55, '#dff1f6');
  sky.addColorStop(0.56, '#8fc767');
  sky.addColorStop(1, '#6aa64a');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#5a5d62';
  g.fillRect(0, h * 0.68, w, h * 0.14);
  return c;
}

export function startVN(opts = {}) {
  if (running) return running;
  running = boot(opts);
  return running;
}

async function boot(opts) {
  const old = document.getElementById('game');
  if (old) old.style.display = 'none';
  document.body.style.background = '#fff4f7';
  const host = document.createElement('div');
  host.id = 'vn';
  host.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:#fff4f7;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;z-index:50;';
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
  const portrait = opts.portrait || null;

  function resize() {
    w = forcedLand() ? window.innerHeight : window.innerWidth;
    h = forcedLand() ? window.innerWidth : window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const base = srcBg || fallbackBackground(w, h);
    bgSoft = softBlur(base, Math.round(w * dpr), Math.round(h * dpr), 9);
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------- audio: one soft chime
  const ctx = opts.audioCtx || null;
  function chime() {
    if (!ctx || ctx.state !== 'running') return;
    const out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
    [784, 988, 1175, 1568].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const gg = ctx.createGain();
      const t = ctx.currentTime + i * 0.11;
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(gg);
      gg.connect(out);
      o.start(t);
      o.stop(t + 1.5);
    });
  }
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = 1500 + Math.random() * 200;
    const gg = ctx.createGain();
    const t = ctx.currentTime;
    gg.gain.setValueAtTime(0.012, t);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(gg);
    gg.connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.05);
  }

  // ---------------------------------------------------------------- state
  const state = {
    t: 0, affection: 0, line: 0, shown: 0, done: false, finished: false, note: 0,
    gameState: opts.gameState || null, act3: opts.act3 || null, crossy: opts.crossy || null,
  };
  const advance = () => {
    if (state.t < 1.1) return;
    if (!state.done) {
      state.shown = FIRST_LINES[state.line].text.length;
      return;
    }
    if (state.line < FIRST_LINES.length - 1) {
      state.line++;
      state.shown = 0;
      state.done = false;
      return;
    }
    // End of what exists so far.
    if (!state.finished) {
      state.finished = true;
      window.dispatchEvent(new CustomEvent('twrpg:vn-ready', { detail: { affection: state.affection, gameState: state.gameState, act3: state.act3, crossy: state.crossy } }));
    }
    state.note = 2.4;
  };
  const onKey = (e) => {
    if (['Space', 'Enter', 'KeyZ', 'KeyJ', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) advance();
    }
  };
  const onDown = (e) => {
    e.preventDefault();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    advance();
  };
  window.addEventListener('keydown', onKey);
  cv.addEventListener('pointerdown', onDown);

  await loadFonts();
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

  function draw(dt) {
    state.t += dt;
    const t = state.t;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(bgSoft, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.max(0.72, Math.min(1.35, Math.min(w / 1100, h / 680) * 1.1));
    // Pastel wash + light leaks.
    const wash = g.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, 'rgba(255,214,228,0.55)');
    wash.addColorStop(0.5, 'rgba(255,240,246,0.35)');
    wash.addColorStop(1, 'rgba(214,200,255,0.5)');
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
    const leak = g.createRadialGradient(w * 0.15, h * 0.1, 0, w * 0.15, h * 0.1, Math.max(w, h) * 0.6);
    leak.addColorStop(0, 'rgba(255,255,255,0.55)');
    leak.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = leak;
    g.fillRect(0, 0, w, h);
    // Drifting motes.
    for (let i = 0; i < 26; i++) {
      const px = ((i * 137.5 + t * (8 + (i % 5) * 3)) % (w + 40)) - 20;
      const py = (h * ((i * 0.618) % 1) - t * (6 + (i % 3) * 4) + h * 2) % h;
      g.fillStyle = `rgba(255,255,255,${0.25 + 0.25 * Math.sin(t * 1.5 + i)})`;
      g.beginPath();
      g.arc(px, py, (1.2 + (i % 3)) * s, 0, Math.PI * 2);
      g.fill();
    }

    // Portrait: slides in from the right, breathes.
    if (portrait) {
      const a = Math.min(1, Math.max(0, (t - 0.25) / 0.7));
      const e = 1 - Math.pow(1 - a, 3);
      const ph = h * 1.04;
      const pw = (portrait.width / portrait.height) * ph;
      const breathe = 1 + Math.sin(t * 1.4) * 0.004;
      const cx = w * (w > h ? 0.62 : 0.5) + (1 - e) * 60 * s;
      g.save();
      g.globalAlpha = e;
      g.translate(cx, h * 0.02 + ph);
      g.scale(breathe, breathe);
      // Soft glow behind him.
      const glow = g.createRadialGradient(0, -ph * 0.55, 0, 0, -ph * 0.55, ph * 0.45);
      glow.addColorStop(0, 'rgba(255,255,255,0.55)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = glow;
      g.fillRect(-ph * 0.5, -ph, ph, ph);
      g.drawImage(portrait, -pw / 2, -ph, pw, ph);
      g.restore();
    }

    // Affection meter.
    const mx = 20 * s;
    const my = 20 * s;
    const mw = 230 * s;
    const mh = 46 * s;
    const ma = Math.min(1, Math.max(0, (t - 0.5) / 0.5));
    g.globalAlpha = ma;
    g.fillStyle = 'rgba(255,255,255,0.82)';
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
    const da = Math.min(1, Math.max(0, (t - 0.8) / 0.4));
    if (da > 0) {
      const line = FIRST_LINES[state.line];
      if (t > 1.1 && !state.done) {
        const before = Math.floor(state.shown);
        state.shown = Math.min(line.text.length, state.shown + dt * 22);
        if (Math.floor(state.shown) > before && Math.floor(state.shown) % 2 === 0) tick();
        if (state.shown >= line.text.length) state.done = true;
      }
      const boxW = Math.min(w - 28 * s, 860 * s);
      const boxH = 132 * s;
      const x = (w - boxW) / 2;
      const y = h - boxH - 20 * s + (1 - da) * 18 * s;
      g.globalAlpha = da;
      g.fillStyle = 'rgba(255,255,255,0.9)';
      rr(g, x, y, boxW, boxH, 22 * s);
      g.fill();
      g.strokeStyle = 'rgba(214,96,140,0.75)';
      g.lineWidth = 2.5 * s;
      g.stroke();
      g.strokeStyle = 'rgba(255,190,210,0.9)';
      g.lineWidth = 1;
      rr(g, x + 6 * s, y + 6 * s, boxW - 12 * s, boxH - 12 * s, 17 * s);
      g.stroke();
      // Name plate.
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
      g.fillText(line.who, nx + 17 * s, ny + nh / 2 + 1);
      // Text.
      const size = Math.round(21 * s);
      g.font = `${size}px ${FONT}`;
      g.fillStyle = '#3a2738';
      g.textBaseline = 'top';
      const lines = wrap(g, line.text, boxW - 60 * s);
      let left = Math.floor(state.shown);
      let ly = y + 30 * s;
      let cursor = 0;
      for (const ln of lines) {
        const at = line.text.indexOf(ln, cursor);
        cursor = (at < 0 ? cursor : at) + ln.length;
        const k = Math.max(0, Math.min(ln.length, left - (at < 0 ? 0 : at)));
        if (k <= 0) break;
        g.fillText(ln.slice(0, k), x + 30 * s, ly);
        ly += size * 1.5;
      }
      void left;
      if (state.done) {
        heart(x + boxW - 34 * s, y + boxH - 26 * s + Math.sin(t * 5) * 3 * s, 7 * s, '#ff7aa2');
      }
      g.textBaseline = 'alphabetic';
      g.globalAlpha = 1;
    }
    if (state.note > 0) {
      state.note -= dt;
      g.globalAlpha = Math.min(1, state.note);
      g.font = `${Math.round(13 * s)}px ${FONT}`;
      g.fillStyle = '#9a6a84';
      g.textAlign = 'center';
      g.fillText('— 다음 장면은 준비 중 —', w / 2, h - 166 * s);
      g.globalAlpha = 1;
    }
    // Fade in from the blush the road scene ended on.
    const f = Math.max(0, 1 - t / 0.8);
    if (f > 0) {
      g.fillStyle = `rgba(255,236,242,${f})`;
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
    dispose() {
      stopped = true;
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      cv.removeEventListener('pointerdown', onDown);
      host.remove();
      running = null;
    },
  };
  window.__VN__ = api;
  return api;
}
