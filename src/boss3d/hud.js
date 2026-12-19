// Minimal dark HUD on a 2D canvas over the WebGL view: thin bars with a fine metal
// rule, the boss name in a serif, posture growing from the centre, a lock-on pip,
// touch controls drawn as hairline rings. No cards, no glow borders, no icons.

import * as THREE from 'three';

const SERIF = "'Nanum Myeongjo', 'Noto Serif KR', 'Batang', 'AppleMyungjo', serif";

export function loadHudFonts() {
  if (!document.querySelector('link[data-boss3d-font]')) {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Nanum+Myeongjo:wght@400;700;800&display=swap';
    l.dataset.boss3dFont = '1';
    document.head.appendChild(l);
  }
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const wait = Promise.all([
    document.fonts.load(`700 20px 'Nanum Myeongjo'`, '마왕'),
    document.fonts.load(`400 14px 'Nanum Myeongjo'`, '마왕'),
  ]).catch(() => {});
  return Promise.race([wait, new Promise((r) => setTimeout(r, 2500))]);
}

const C = {
  frame: '#7d7668',
  frameDark: '#14120f',
  back: 'rgba(8,7,6,0.72)',
  hp: '#7a1712',
  hpHi: '#9e241b',
  hpLag: 'rgba(214,190,128,0.75)',
  st: '#2c5a2f',
  stHi: '#3c7340',
  bossHp: '#841a13',
  bossLag: '#c9a24c',
  text: '#d8d0c0',
  textDim: 'rgba(216,208,192,0.6)',
};

function cdPip(g, x, y, r, cd, label, s) {
  const diamond = (rr) => {
    g.beginPath();
    g.moveTo(x, y - rr);
    g.lineTo(x + rr, y);
    g.lineTo(x, y + rr);
    g.lineTo(x - rr, y);
    g.closePath();
  };
  if (cd > 0) {
    // Fill rises from the bottom as it recovers.
    g.save();
    diamond(r);
    g.clip();
    const f = 1 - cd;
    g.fillStyle = 'rgba(150,132,96,0.55)';
    g.fillRect(x - r, y + r - 2 * r * f, 2 * r, 2 * r * f);
    g.restore();
    diamond(r);
    g.strokeStyle = 'rgba(125,118,104,0.7)';
  } else {
    diamond(r);
    g.fillStyle = 'rgba(214,190,128,0.85)';
    g.fill();
    g.strokeStyle = C.frame;
  }
  g.lineWidth = 1;
  g.stroke();
  g.font = `${Math.round(11 * s)}px ${SERIF}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = cd > 0 ? 'rgba(216,208,192,0.35)' : C.textDim;
  g.fillText(label, x + r + 5 * s, y + 0.5);
  g.textBaseline = 'alphabetic';
}

function bar(g, x, y, w, h, frac, lagFrac, fill, hi, lag) {
  g.fillStyle = C.back;
  g.fillRect(x, y, w, h);
  if (lagFrac > frac) {
    g.fillStyle = lag;
    g.fillRect(x, y, w * lagFrac, h);
  }
  g.fillStyle = fill;
  g.fillRect(x, y, w * frac, h);
  g.fillStyle = hi;
  g.fillRect(x, y, w * frac, Math.max(1, h * 0.25));
  // Fine metal rule: light outer hairline, dark inner hairline.
  g.strokeStyle = C.frameDark;
  g.lineWidth = 1;
  g.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
  g.strokeStyle = C.frame;
  g.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
  // End ticks.
  g.fillStyle = C.frame;
  g.fillRect(x - 4, y + h / 2 - 0.5, 2, 1);
  g.fillRect(x + w + 2, y + h / 2 - 0.5, 2, 1);
}

function diamond(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y - r);
  g.lineTo(x + r, y);
  g.lineTo(x, y + r);
  g.lineTo(x - r, y);
  g.closePath();
}

export class Hud {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext('2d');
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.hurtFlash = 0;
    this.toast = null;
    this._v = new THREE.Vector3();
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
  }

  // ui = state snapshot from index.js
  draw(ui, dt) {
    const g = this.g;
    const { w, h } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const s = Math.max(0.7, Math.min(1.25, Math.min(w / 1280, h / 720) * 1.05));

    if (ui.rotate) return this._rotate(s);
    if (ui.mode === 'loading') return this._loading(ui, s);
    if (ui.mode === 'title') return this._title(ui, s);
    if (ui.mode === 'view') return this._viewer(ui);

    if (ui.letterbox > 0.001) {
      const lb = h * 0.11 * ui.letterbox;
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, lb);
      g.fillRect(0, h - lb, w, lb);
    }

    if (ui.showHud > 0.01) {
      g.globalAlpha = ui.showHud;
      this._playerBars(ui, s);
      this._bossBars(ui, s);
      this._lockPip(ui, s);
      g.globalAlpha = 1;
    }
    if (ui.nameCard > 0.01) this._nameCard(ui, s);
    if (ui.touch && (ui.mode === 'fight' || ui.mode === 'aftermath')) this._touch(ui, s);
    if (ui.guide) this._guide(ui.guide, s);
    if (ui.banner) this._banner(ui.banner, s);
    if (ui.diffChoice && ui.diffChoice.visible) this._diffChoice(ui.diffChoice, s);
    if (ui.endCard) this._endCard(ui, s);
    if (ui.hint > 0.01 && (ui.mode === 'fight' || ui.mode === 'victory' || ui.mode === 'aftermath')) this._hint(ui, s);
    if (ui.pauseBtn && ui.pauseBtn.visible) this._pauseBtn(ui.pauseBtn, s);
    if (ui.muted) {
      g.font = `${Math.round(12 * s)}px ${SERIF}`;
      g.fillStyle = C.textDim;
      g.textAlign = 'right';
      const mx = ui.pauseBtn && ui.pauseBtn.visible ? w - Math.max(76, 86 * s) - 32 * s : w - 20 * s;
      g.fillText('음소거 (M)', mx, 40 * s);
    }
    if (ui.pauseMenu && ui.pauseMenu.visible) this._pauseMenu(ui.pauseMenu, s);
    // White-out into the portal.
    if (ui.white > 0.001) {
      g.fillStyle = `rgba(244,248,255,${Math.min(1, ui.white)})`;
      g.fillRect(0, 0, w, h);
    }
  }

  // Off-screen portal: a cold glow pooled on the screen edge in its direction, nothing else.
  _guide(gd, s) {
    const g = this.g;
    const { w, h } = this;
    const cx = w / 2;
    const cy = h / 2;
    const dx = Math.cos(gd.angle);
    const dy = Math.sin(gd.angle);
    // Where the ray from the centre leaves the screen.
    const tx = dx !== 0 ? (dx > 0 ? (w - cx) / dx : -cx / dx) : Infinity;
    const ty = dy !== 0 ? (dy > 0 ? (h - cy) / dy : -cy / dy) : Infinity;
    const t = Math.min(tx, ty);
    const ex = cx + dx * t;
    const ey = cy + dy * t;
    const r = 150 * s;
    const grad = g.createRadialGradient(ex, ey, 0, ex, ey, r);
    grad.addColorStop(0, `rgba(150,200,255,${0.38 * gd.alpha})`);
    grad.addColorStop(0.45, `rgba(110,160,255,${0.14 * gd.alpha})`);
    grad.addColorStop(1, 'rgba(90,140,255,0)');
    g.fillStyle = grad;
    g.fillRect(ex - r, ey - r, r * 2, r * 2);
    // A small chevron just inside the edge.
    const ix = ex - dx * 26 * s;
    const iy = ey - dy * 26 * s;
    g.save();
    g.translate(ix, iy);
    g.rotate(gd.angle);
    g.strokeStyle = `rgba(200,225,255,${0.7 * gd.alpha})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-6 * s, -8 * s);
    g.lineTo(4 * s, 0);
    g.lineTo(-6 * s, 8 * s);
    g.stroke();
    g.restore();
  }

  _loading(ui, s) {
    const g = this.g;
    g.fillStyle = '#050505';
    g.fillRect(0, 0, this.w, this.h);
    g.font = `${Math.round(15 * s)}px ${SERIF}`;
    g.fillStyle = C.textDim;
    g.textAlign = 'center';
    const dots = '.'.repeat(1 + (Math.floor(performance.now() / 400) % 3));
    g.fillText(`${ui.loadingText || '마왕이 결투장을 급조하는 중'}${dots}`, this.w / 2, this.h / 2);
  }

  _title(ui, s) {
    const g = this.g;
    const { w, h } = this;
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.fillStyle = C.textDim;
    g.font = `${Math.round(13 * s)}px ${SERIF}`;
    g.fillText('ACT 3  ·  장르 이탈 구역', w / 2, h * 0.36);
    g.font = `700 ${Math.round(34 * s)}px ${SERIF}`;
    g.fillStyle = C.text;
    g.fillText('마왕의 임시 결투장', w / 2, h * 0.36 + 44 * s);
    g.fillStyle = C.frame;
    g.fillRect(w / 2 - 120 * s, h * 0.36 + 62 * s, 240 * s, 1);
    const a = 0.45 + 0.35 * Math.sin(performance.now() / 500);
    g.globalAlpha = a;
    g.font = `${Math.round(15 * s)}px ${SERIF}`;
    g.fillText(ui.touch ? '화면을 눌러 시작' : '아무 키나 눌러 시작', w / 2, h * 0.6);
    g.globalAlpha = 1;
    g.font = `${Math.round(12 * s)}px ${SERIF}`;
    g.fillStyle = C.textDim;
    const lines = ui.touch
      ? ['왼쪽 엄지: 이동   ·   베기 / 강타 / 막기 / 구르기 버튼', '막기는 타이밍 맞춰 누르면 패링, 누르고 있으면 가드']
      : ['WASD 이동   ·   J / 좌클릭 베기   ·   K / 우클릭 강타', 'L / Shift 막기 (타이밍 맞추면 패링, 누르면 가드)   ·   Space 구르기   ·   Esc 일시정지   ·   M 음소거', '패드: R1 베기 · R2 강타 · L1 막기 · B 구르기'];
    lines.forEach((l, i) => g.fillText(l, w / 2, h * 0.74 + i * 20 * s));
  }

  _rotate(s) {
    const g = this.g;
    g.fillStyle = '#050505';
    g.fillRect(0, 0, this.w, this.h);
    g.font = `${Math.round(Math.max(18, 22 * s))}px ${SERIF}`;
    g.fillStyle = C.text;
    g.textAlign = 'center';
    g.fillText('기기를 가로로 돌려 주세요', this.w / 2, this.h / 2);
    g.font = `${Math.round(Math.max(13, 15 * s))}px ${SERIF}`;
    g.fillStyle = C.textDim;
    g.fillText('마왕은 세로 화면을 기다려 주지 않는다', this.w / 2, this.h / 2 + 34);
  }

  // Model viewer panel (viewer.js owns the layout and the hit-testing).
  _viewer(ui) {
    const V = ui.viewer;
    if (!V) return;
    const g = this.g;
    const s = V.s;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = `${Math.round(20 * s)}px ${SERIF}`;
    g.fillStyle = C.text;
    g.fillText(V.title, 20 * s, 26 * s);
    g.font = `${Math.round(12 * s)}px ${SERIF}`;
    g.fillStyle = C.textDim;
    g.fillText(V.hint, 20 * s, 50 * s);
    g.textAlign = 'right';
    g.fillText(V.info, this.w - 20 * s, 26 * s);
    g.textAlign = 'center';
    g.font = `${Math.round(13 * s)}px ${SERIF}`;
    for (const b of V.buttons) {
      if (b.deco) {
        g.textAlign = 'left';
        g.font = `${Math.round(12 * s)}px ${SERIF}`;
        g.fillStyle = 'rgba(8,7,6,0.5)';
        g.fillRect(b.x, b.y, g.measureText(b.label).width + 8 * s, b.h);
        g.fillStyle = C.text;
        g.fillText(b.label, b.x + 4 * s, b.y + b.h / 2 + 1);
        g.textAlign = 'center';
        g.font = `${Math.round(13 * s)}px ${SERIF}`;
        continue;
      }
      g.fillStyle = b.active ? 'rgba(214,190,128,0.2)' : 'rgba(8,7,6,0.62)';
      g.fillRect(b.x, b.y, b.w, b.h);
      g.strokeStyle = b.active ? '#c9a24c' : C.frame;
      g.lineWidth = 1;
      g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      g.fillStyle = b.active ? '#f0dcaa' : C.text;
      g.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    }
    g.textBaseline = 'alphabetic';
  }

  _playerBars(ui, s) {
    const g = this.g;
    const x = 36 * s;
    const y = 34 * s;
    const p = ui.player;
    const hw = 300 * s;
    bar(g, x, y, hw, 7 * s, p.hp / p.maxHp, p.hpLag / p.maxHp, C.hp, C.hpHi, C.hpLag);
    bar(g, x, y + 15 * s, hw * 0.78, 4.5 * s, Math.max(0, p.st) / p.maxSt, p.stLag / p.maxSt, C.st, C.stHi, 'rgba(120,150,110,0.4)');
    // Deflect / roll recovery: two small diamonds under the stamina rule. Hollow
    // while recovering (the fill climbs back up), solid and quiet once ready.
    if (!ui.touch) {
      cdPip(g, x + 5 * s, y + 31 * s, 5 * s, p.parryCd, '막기', s);
      cdPip(g, x + 62 * s, y + 31 * s, 5 * s, p.rollCd, '구르기', s);
      const emp = !!p.heavyEmpowered;
      cdPip(g, x + 128 * s, y + 31 * s, 5 * s, p.heavyCd || 0, emp ? '강타 ×2' : '강타', s);
      g.font = `${Math.round(11 * s)}px ${SERIF}`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = emp ? '#e8b84b' : C.textDim;
      g.fillText(emp ? '강타 각성 (패링 10/10)' : `패링 ${Math.min(10, p.parryCount || 0)}/10`, x + (emp ? 196 : 182) * s, y + 31.5 * s);
      g.textBaseline = 'alphabetic';
    } else {
      const emp = !!p.heavyEmpowered;
      g.font = `${Math.round(11 * s)}px ${SERIF}`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = emp ? '#e8b84b' : C.textDim;
      g.fillText(emp ? '강타 ×2 각성!' : `패링 ${Math.min(10, p.parryCount || 0)}/10`, x, y + 29 * s);
      g.textBaseline = 'alphabetic';
    }
  }

  _bossBars(ui, s) {
    const g = this.g;
    const b = ui.boss;
    if (!b.visible) return;
    const { w, h } = this;
    // On touch the right thumb cluster owns the lower right corner.
    const bw = ui.touch ? Math.min(w * 0.38, 640 * s) : Math.min(w * 0.6, 820 * s);
    const x = (w - bw) / 2;
    const y = h - 74 * s;
    g.textAlign = 'left';
    g.font = `700 ${Math.round(19 * s)}px ${SERIF}`;
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillText(b.name, x + 1, y - 10 * s + 1);
    g.fillStyle = C.text;
    g.fillText(b.name, x, y - 10 * s);
    if (b.dmgSum > 0) {
      g.textAlign = 'right';
      g.font = `${Math.round(15 * s)}px ${SERIF}`;
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillText(String(b.dmgSum), x + bw + 1, y - 10 * s + 1);
      g.fillStyle = C.text;
      g.fillText(String(b.dmgSum), x + bw, y - 10 * s);
    }
    bar(g, x, y, bw, 6.5 * s, b.hp / b.maxHp, b.hpLag / b.maxHp, C.bossHp, '#a3291f', b.healing ? '#e6c35a' : C.bossLag);
    // Posture: grows from the centre outward, warms toward red, flares when full.
    const pf = b.posture / b.maxPosture;
    if (pf > 0.01 || b.staggered) {
      const pw = bw * 0.46;
      const px = w / 2;
      const py = y + 16 * s;
      const ph = 3.5 * s;
      g.fillStyle = C.back;
      g.fillRect(px - pw / 2, py, pw, ph);
      const r = Math.round(170 + 70 * pf);
      const gg = Math.round(110 - 70 * pf);
      g.fillStyle = b.staggered ? `rgb(255,${180 + Math.round(60 * Math.sin(performance.now() / 60))},120)` : `rgb(${r},${gg},40)`;
      g.fillRect(px - (pw / 2) * pf, py, pw * pf, ph);
      g.strokeStyle = C.frame;
      g.lineWidth = 1;
      g.strokeRect(px - pw / 2 - 1.5, py - 1.5, pw + 3, ph + 3);
      g.fillStyle = C.frame;
      g.fillRect(px - 0.5, py - 3 * s, 1, ph + 6 * s);
    }
  }

  _lockPip(ui, s) {
    const g = this.g;
    if (!ui.lock || !ui.lock.visible) return;
    const { x, y } = ui.lock;
    if (ui.lock.deathblow) {
      const pulse = 1 + 0.16 * Math.sin(performance.now() / 85);
      const r = 18 * s * pulse;
      const glow = g.createRadialGradient(x, y, 0, x, y, r * 1.45);
      glow.addColorStop(0, 'rgba(229,37,26,0.55)');
      glow.addColorStop(0.55, 'rgba(150,12,8,0.22)');
      glow.addColorStop(1, 'rgba(120,0,0,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(x, y, r * 1.45, 0, Math.PI * 2);
      g.fill();

      // Bold crimson exclamation mark (!)
      const topY = y - 16 * s * pulse;
      const botY = y + 3 * s * pulse;
      const tw = 5.4 * s * pulse;
      const bw = 2.6 * s * pulse;
      g.beginPath();
      g.moveTo(x - tw, topY);
      g.lineTo(x + tw, topY);
      g.lineTo(x + bw, botY);
      g.lineTo(x - bw, botY);
      g.closePath();
      g.fillStyle = '#e5251a';
      g.fill();
      g.strokeStyle = '#1a0404';
      g.lineWidth = Math.max(1.2, 1.8 * s);
      g.stroke();

      // Inner sheen on the exclamation stem
      g.fillStyle = 'rgba(255,210,190,0.55)';
      g.fillRect(x - 1.1 * s * pulse, topY + 2 * s * pulse, 2.2 * s * pulse, (botY - topY) * 0.55);

      // Dot
      const dy = y + 11.5 * s * pulse;
      const dr = 3.4 * s * pulse;
      g.beginPath();
      g.arc(x, dy, dr, 0, Math.PI * 2);
      g.fillStyle = '#e5251a';
      g.fill();
      g.strokeStyle = '#1a0404';
      g.stroke();
    }
    // Plain lock-on draws nothing on his body: the camera framing already says who is locked.
  }

  _nameCard(ui, s) {
    const g = this.g;
    const { w, h } = this;
    const a = ui.nameCard;
    g.globalAlpha = a;
    g.textAlign = 'center';
    g.font = `${Math.round(13 * s)}px ${SERIF}`;
    g.fillStyle = C.textDim;
    g.fillText('장르를 잘못 찾아온 마왕', w / 2, h * 0.68);
    g.font = `800 ${Math.round(42 * s)}px ${SERIF}`;
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillText(ui.boss.name, w / 2 + 2, h * 0.68 + 50 * s + 2);
    g.fillStyle = '#e4dccb';
    g.fillText(ui.boss.name, w / 2, h * 0.68 + 50 * s);
    g.fillStyle = C.frame;
    const lw = 260 * s * a;
    g.fillRect(w / 2 - lw, h * 0.68 + 64 * s, lw * 2, 1);
    g.globalAlpha = 1;
  }

  _banner(bn, s) {
    const g = this.g;
    const { w, h } = this;
    const a = bn.alpha;
    if (a <= 0.01) return;
    const bandH = 110 * s;
    const y = h * 0.46;
    const grad = g.createLinearGradient(0, y - bandH / 2, 0, y + bandH / 2);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, `rgba(0,0,0,${0.72 * a})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, y - bandH / 2, w, bandH);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.round(54 * s * (1 + (1 - a) * 0.06 + bn.grow));
    g.font = `800 ${size}px ${SERIF}`;
    g.globalAlpha = a;
    g.fillStyle = bn.color;
    g.fillText(bn.text, w / 2, y);
    if (bn.sub) {
      g.font = `${Math.round(14 * s)}px ${SERIF}`;
      g.fillStyle = C.textDim;
      g.fillText(bn.sub, w / 2, y + 58 * s);
    }
    g.globalAlpha = 1;
    g.textBaseline = 'alphabetic';
  }

  _diffChoice(dc, s) {
    const g = this.g;
    const { w, h } = this;
    const a = dc.alpha ?? 1;
    if (a <= 0.01) return;
    const bw = Math.min(280 * s, w * 0.42);
    const bh = Math.max(54, 64 * s);
    const gap = 22 * s;
    const total = bw * 2 + gap;
    const x0 = (w - total) / 2;
    const y0 = h * 0.58;
    const opts = [
      { id: 'normal', title: '노말로 다시 도전', sub: '마왕 HP-25% · 용사+25% · 패링쿨 X' },
      { id: 'hard', title: '하드로 다시 도전', sub: '기존 고난이도 · 패링 쿨 2초' },
    ];
    dc.rects = [];
    g.save();
    g.globalAlpha = a;
    opts.forEach((o, i) => {
      const x = x0 + i * (bw + gap);
      const sel = dc.selected === o.id;
      dc.rects.push({ id: o.id, x, y: y0, w: bw, h: bh });
      g.fillStyle = sel ? 'rgba(132,26,19,0.34)' : 'rgba(8,7,6,0.82)';
      g.fillRect(x, y0, bw, bh);
      g.strokeStyle = sel ? '#d6b25e' : C.frame;
      g.lineWidth = sel ? 1.5 : 1;
      g.strokeRect(x + 0.5, y0 + 0.5, bw - 1, bh - 1);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 ${Math.round(16 * s)}px ${SERIF}`;
      g.fillStyle = sel ? '#f0e6cc' : C.text;
      g.fillText(o.title, x + bw / 2, y0 + bh * 0.38);
      g.font = `${Math.round(10.5 * s)}px ${SERIF}`;
      g.fillStyle = sel ? 'rgba(232,216,176,0.9)' : C.textDim;
      g.fillText(o.sub, x + bw / 2, y0 + bh * 0.72);
    });
    g.font = `${Math.round(11 * s)}px ${SERIF}`;
    g.fillStyle = C.textDim;
    g.textAlign = 'center';
    g.fillText('클릭/터치 또는 ←/→ + Enter (1: 노말 · 2: 하드)', w / 2, y0 + bh + 22 * s);
    g.restore();
  }

  _endCard(ui, s) {
    const g = this.g;
    const { w, h } = this;
    const e = ui.endCard;
    g.fillStyle = `rgba(0,0,0,${0.85 * e.alpha})`;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = e.alpha;
    g.textAlign = 'left';
    g.font = `${Math.round(17 * s)}px ui-monospace, Menlo, Consolas, 'D2Coding', monospace`;
    const x = Math.max(24, w / 2 - 300 * s);
    let y = h * 0.3;
    for (const line of e.lines) {
      g.fillStyle = line.c || '#9fb3a0';
      g.fillText(line.t, x, y);
      y += 28 * s;
    }
    g.globalAlpha = 1;
  }

  _pauseBtn(pb, s) {
    const g = this.g;
    const { w } = this;
    const bw = Math.max(76, 86 * s);
    const bh = Math.max(32, 32 * s);
    const x = w - 20 * s - bw;
    const y = 20 * s;
    pb.rect = { x: x - 8, y: y - 8, w: bw + 16, h: bh + 16 };
    g.fillStyle = 'rgba(8,7,6,0.72)';
    g.fillRect(x, y, bw, bh);
    g.strokeStyle = C.frame;
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, bw - 1, bh - 1);
    g.font = `700 ${Math.round(Math.max(11, 12 * s))}px ${SERIF}`;
    g.fillStyle = C.text;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('❚❚ 일시정지', x + bw / 2, y + bh / 2 + 0.5);
    g.textBaseline = 'alphabetic';
  }

  _pauseMenu(pm, s) {
    const g = this.g;
    const { w, h } = this;
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.70)';
    g.fillRect(0, 0, w, h);

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${Math.round(32 * s)}px ${SERIF}`;
    g.fillStyle = '#e4dccb';
    g.fillText('일시정지', w / 2, h * 0.24);
    g.font = `${Math.round(13 * s)}px ${SERIF}`;
    g.fillStyle = C.textDim;
    g.fillText(`현재 난이도: ${pm.difficulty === 'normal' ? '노말' : '하드'}`, w / 2, h * 0.24 + 34 * s);

    const bw = Math.min(310 * s, w * 0.62);
    const bh = Math.max(48, 56 * s);
    const gap = 14 * s;
    const y0 = h * 0.40;
    const x0 = (w - bw) / 2;
    const opts = [
      { id: 'resume', title: '계속하기', sub: '전투로 돌아가기' },
      { id: 'normal', title: '노말로 다시 도전', sub: '마왕 HP-25% · 용사+25% · 패링쿨 X' },
      { id: 'hard', title: '하드로 다시 도전', sub: '기존 고난이도 · 패링 쿨 2초' },
    ];
    pm.rects = [];
    opts.forEach((o, i) => {
      const y = y0 + i * (bh + gap);
      const sel = pm.selected === i;
      pm.rects.push({ id: o.id, x: x0, y, w: bw, h: bh });
      g.fillStyle = sel ? 'rgba(132,26,19,0.38)' : 'rgba(12,10,9,0.88)';
      g.fillRect(x0, y, bw, bh);
      g.strokeStyle = sel ? '#d6b25e' : C.frame;
      g.lineWidth = sel ? 1.5 : 1;
      g.strokeRect(x0 + 0.5, y + 0.5, bw - 1, bh - 1);
      g.font = `700 ${Math.round(15.5 * s)}px ${SERIF}`;
      g.fillStyle = sel ? '#f0e6cc' : C.text;
      g.fillText(o.title, w / 2, y + bh * 0.38);
      g.font = `${Math.round(10.5 * s)}px ${SERIF}`;
      g.fillStyle = sel ? 'rgba(232,216,176,0.9)' : C.textDim;
      g.fillText(o.sub, w / 2, y + bh * 0.72);
    });
    g.font = `${Math.round(11 * s)}px ${SERIF}`;
    g.fillStyle = C.textDim;
    g.fillText('Esc 계속하기 · ↑/↓ 선택 · Enter 확인', w / 2, y0 + opts.length * (bh + gap) + 12 * s);
    g.restore();
  }

  _hint(ui, s) {
    const g = this.g;
    g.globalAlpha = ui.hint;
    g.textAlign = 'center';
    g.font = `${Math.round(13 * s)}px ${SERIF}`;
    g.fillStyle = C.textDim;
    g.fillText(ui.hintText, this.w / 2, this.h - 24 * s);
    g.globalAlpha = 1;
  }

  _touch(ui, s) {
    const g = this.g;
    const L = ui.touchLayout;
    if (!L) return;
    g.lineWidth = 1.2;
    for (const b of L.buttons) {
      const held = ui.touchHeld[b.id];
      const empHeavy = b.id === 'heavy' && ui.player && ui.player.heavyEmpowered;
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fillStyle = held ? 'rgba(230,220,200,0.18)' : empHeavy ? 'rgba(160,112,24,0.28)' : 'rgba(10,9,8,0.22)';
      g.fill();
      g.strokeStyle = empHeavy ? 'rgba(232,184,75,0.92)' : held ? 'rgba(240,232,215,0.75)' : 'rgba(220,212,196,0.38)';
      g.lineWidth = empHeavy ? 2 : 1.2;
      g.stroke();
      g.lineWidth = 1.2;
      g.fillStyle = empHeavy ? '#f5d27a' : held ? 'rgba(250,245,235,0.95)' : 'rgba(225,218,204,0.7)';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `${Math.round(Math.max(11, b.r * 0.34))}px ${SERIF}`;
      g.fillText(empHeavy ? '강타×2' : b.label, b.x, b.y + 1);
      g.textBaseline = 'alphabetic';
      const cd = b.id === 'parry' ? ui.player.parryCd : b.id === 'roll' ? ui.player.rollCd : b.id === 'heavy' ? ui.player.heavyCd || 0 : 0;
      if (cd > 0) {
        // Recovering: dark veil, and a pale arc that closes as it comes back.
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        g.fillStyle = 'rgba(5,4,3,0.45)';
        g.fill();
        g.beginPath();
        g.arc(b.x, b.y, b.r - 2.5, -Math.PI / 2, -Math.PI / 2 + (1 - cd) * Math.PI * 2);
        g.strokeStyle = 'rgba(214,190,128,0.8)';
        g.lineWidth = 2.5;
        g.stroke();
        g.lineWidth = 1.2;
      }
    }
    const st = ui.stick;
    if (st && st.active) {
      g.beginPath();
      g.arc(st.ox, st.oy, L.stickR, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(220,212,196,0.3)';
      g.stroke();
      const dx = st.x - st.ox;
      const dy = st.y - st.oy;
      const l = Math.min(L.stickR, Math.hypot(dx, dy));
      const a = Math.atan2(dy, dx);
      g.beginPath();
      g.arc(st.ox + Math.cos(a) * l, st.oy + Math.sin(a) * l, L.stickR * 0.36, 0, Math.PI * 2);
      g.fillStyle = 'rgba(230,222,206,0.25)';
      g.fill();
      g.strokeStyle = 'rgba(235,228,212,0.55)';
      g.stroke();
    } else {
      // Ghost of where the stick lives.
      g.beginPath();
      g.arc(this.w * 0.14, this.h * 0.72, L.stickR, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(220,212,196,0.12)';
      g.stroke();
    }
  }
}
