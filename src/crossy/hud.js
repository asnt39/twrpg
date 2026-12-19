// Flat, bright overlay for the road scene, drawn on its own 2D canvas: the genre-error flash,
// dialogue box with a name tab, the system log line, the item window, a floating marker,
// hints, and the translucent D-pad on touch screens.

export const FONT = "'Jua', 'Gowun Dodum', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
const MONO = "ui-monospace, 'SFMono-Regular', Menlo, Consolas, 'D2Coding', monospace";
const INK = '#1c1d22';

export function loadCrossyFonts() {
  if (!document.querySelector('link[data-crossy-font]')) {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Jua&display=swap';
    l.dataset.crossyFont = '1';
    document.head.appendChild(l);
  }
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const wait = document.fonts.load(`20px 'Jua'`, '완드래곤').catch(() => {});
  return Promise.race([wait, new Promise((r) => setTimeout(r, 2000))]);
}

function heart(g, x, y, r, fill) {
  g.beginPath();
  g.moveTo(x, y + r * 0.9);
  g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.45);
  g.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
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

// Word wrap that falls back to per-character breaks (long Korean runs, no spaces).
export function wrap(g, text, maxW) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/(\s+)/)) {
      const test = line + word;
      if (g.measureText(test).width <= maxW || !line) {
        if (g.measureText(test).width > maxW) {
          // Single long word: break by character.
          for (const ch of word) {
            if (g.measureText(line + ch).width > maxW && line) {
              out.push(line);
              line = ch;
            } else line += ch;
          }
        } else line = test;
      } else {
        out.push(line.trimEnd());
        line = word.trimStart();
      }
    }
    out.push(line);
  }
  return out;
}

export class CrossyHud {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext('2d');
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.layout = { items: [] };
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
  }

  draw(ui, t) {
    const g = this.g;
    const { w, h } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const s = Math.max(0.72, Math.min(1.3, Math.min(w / 1100, h / 680) * 1.1));
    this.s = s;
    // After 완드래곤's accident the road scene turns into a dating sim: soft pink wash, vignette,
    // an affection meter, and VN-style boxes.
    const vn = ui.vn && ui.vn.a > 0.001 ? ui.vn : null;
    this.vn = vn ? vn.a : 0;
    if (vn) this._vnWash(vn, s, t);

    if (ui.marker) this._marker(ui.marker, s, t);
    if (ui.touch && ui.showPad) this._pad(ui, s);
    if (ui.hint && ui.hint.a > 0.01) this._hint(ui.hint, s);
    if (ui.log && ui.log.a > 0.01) this._log(ui.log, s, t);
    if (ui.dialog) this._dialog(ui.dialog, s, t);
    if (ui.items) this._items(ui.items, s, t);
    else this.layout.items = [];
    if (ui.err && ui.err.t >= 0 && ui.err.t < 0.9) this._err(ui.err, s);
    if (ui.muted) {
      g.font = `${Math.round(13 * s)}px ${FONT}`;
      g.fillStyle = 'rgba(28,29,34,0.6)';
      g.textAlign = 'right';
      g.fillText('음소거 (M)', w - 16 * s, 24 * s);
    }
    if (ui.white > 0.001) {
      g.fillStyle = `rgba(244,248,255,${Math.min(1, ui.white)})`;
      g.fillRect(0, 0, w, h);
    }
    if (ui.dark > 0.001) {
      g.fillStyle = `rgba(10,8,14,${Math.min(1, ui.dark)})`;
      g.fillRect(0, 0, w, h);
    }
    if (ui.blush > 0.001) {
      g.fillStyle = `rgba(255,236,242,${Math.min(1, ui.blush)})`;
      g.fillRect(0, 0, w, h);
    }
  }

  _vnWash(vn, s, t) {
    const g = this.g;
    const { w, h } = this;
    const a = vn.a;
    g.save();
    g.globalAlpha = a;
    const wash = g.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, 'rgba(255,196,220,0.26)');
    wash.addColorStop(0.5, 'rgba(255,236,244,0.1)');
    wash.addColorStop(1, 'rgba(208,190,255,0.24)');
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
    const vig = g.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.32, w / 2, h * 0.46, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(255,240,246,0)');
    vig.addColorStop(1, 'rgba(255,214,230,0.72)');
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);
    // Drifting sparkles.
    for (let i = 0; i < 22; i++) {
      const px = ((i * 151.3 + t * (7 + (i % 5) * 3)) % (w + 40)) - 20;
      const py = (h * ((i * 0.618) % 1) - t * (5 + (i % 3) * 4) + h * 2) % h;
      g.fillStyle = `rgba(255,255,255,${0.35 + 0.3 * Math.sin(t * 1.7 + i)})`;
      g.beginPath();
      g.arc(px, py, (1.2 + (i % 3)) * s, 0, Math.PI * 2);
      g.fill();
    }
    // Affection meter, top-left.
    const mx = 20 * s;
    const my = 20 * s;
    const mw = 230 * s;
    const mh = 46 * s;
    g.fillStyle = 'rgba(255,255,255,0.86)';
    rr(g, mx, my, mw, mh, mh / 2);
    g.fill();
    g.strokeStyle = 'rgba(214,96,140,0.6)';
    g.lineWidth = 2;
    g.stroke();
    heart(g, mx + 26 * s, my + mh / 2, 9 * s, '#ff7aa2');
    g.font = `${Math.round(14 * s)}px ${FONT}`;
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
    if (vn.aff > 0) {
      g.fillStyle = '#ff7aa2';
      rr(g, bx, my + mh / 2 - bh / 2, (bw * vn.aff) / 100, bh, bh / 2);
      g.fill();
    }
    g.fillStyle = '#7b3a58';
    g.textAlign = 'right';
    g.fillText(`${vn.aff}%`, mx + mw - 16 * s, my + mh / 2 + 1);
    g.restore();
    g.textBaseline = 'alphabetic';
  }

  // ERR_GENRE_MISMATCH: sliced, colour-split, gone in under a second.
  _err(err, s) {
    const t = err.t;
    const g = this.g;
    const { w, h } = this;
    const a = t < 0.08 ? t / 0.08 : t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.2) : 1;
    g.save();
    g.globalAlpha = a;
    g.fillStyle = 'rgba(10,10,14,0.82)';
    const bh = 92 * s;
    const y = h * 0.42;
    g.fillRect(0, y - bh / 2, w, bh);
    const size = Math.round(Math.min(46 * s, w / 13));
    g.font = `700 ${size}px ${MONO}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const txt = err.main || 'ERR_GENRE_MISMATCH';
    const jx = (Math.random() - 0.5) * 10 * s * (t < 0.3 ? 1 : 0.3);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,40,80,0.9)';
    g.fillText(txt, w / 2 + jx - 3 * s, y - 6 * s);
    g.fillStyle = 'rgba(40,220,255,0.9)';
    g.fillText(txt, w / 2 + jx + 3 * s, y - 6 * s);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#f4f6f8';
    g.fillText(txt, w / 2 + jx, y - 6 * s);
    // Slice: shift a horizontal band.
    if (t < 0.45) {
      const sy = (y - bh / 2 + Math.random() * bh) * this.dpr;
      const sh = Math.max(2, 10 * s * Math.random()) * this.dpr;
      try {
        const img = g.getImageData(0, sy, this.cv.width, sh);
        g.putImageData(img, (Math.random() - 0.5) * 40 * s * this.dpr, sy);
      } catch (e) { /* tainted or zero-size: skip */ }
    }
    g.font = `${Math.round(13 * s)}px ${MONO}`;
    g.fillStyle = 'rgba(244,246,248,0.75)';
    g.fillText(err.sub || 'expected: soulslike   received: road_crossing', w / 2, y + 28 * s);
    g.restore();
    g.textBaseline = 'alphabetic';
  }

  _hint(hn, s) {
    const g = this.g;
    g.font = `${Math.round(15 * s)}px ${FONT}`;
    const tw = g.measureText(hn.text).width;
    const pw = tw + 32 * s;
    const ph = 34 * s;
    const x = (this.w - pw) / 2;
    const y = this.h - ph - (hn.high ? this.h * 0.32 : 22 * s);
    g.globalAlpha = hn.a;
    g.fillStyle = 'rgba(255,255,255,0.88)';
    rr(g, x, y, pw, ph, ph / 2);
    g.fill();
    g.strokeStyle = 'rgba(28,29,34,0.25)';
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = INK;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(hn.text, this.w / 2, y + ph / 2 + 1);
    g.textBaseline = 'alphabetic';
    g.globalAlpha = 1;
  }

  // System log: a clean dark strip at the top, monospace, red accent.
  _log(lg, s, t) {
    const g = this.g;
    g.font = `700 ${Math.round(18 * s)}px ${MONO}`;
    const tw = g.measureText(lg.text).width;
    const pw = tw + 44 * s;
    const ph = 42 * s;
    const x = (this.w - pw) / 2;
    const slide = (1 - Math.min(1, lg.age / 0.18)) * -12 * s;
    const y = 22 * s + slide;
    g.globalAlpha = lg.a;
    g.fillStyle = 'rgba(14,15,19,0.88)';
    rr(g, x, y, pw, ph, 8 * s);
    g.fill();
    g.fillStyle = lg.color || '#ff4b4b';
    g.fillRect(x, y + 8 * s, 4 * s, ph - 16 * s);
    g.fillStyle = '#f2f4f6';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const flick = lg.age < 0.25 && Math.sin(t * 90) > 0.3 ? 0.4 : 1;
    g.globalAlpha = lg.a * flick;
    g.fillText(lg.text, this.w / 2 + 2 * s, y + ph / 2 + 1);
    g.textBaseline = 'alphabetic';
    g.globalAlpha = 1;
  }

  _dialog(d, s, t) {
    const g = this.g;
    const { w, h } = this;
    const bw = Math.min(w - 28 * s, 780 * s);
    const bh = 118 * s;
    const x = (w - bw) / 2;
    const y = h - bh - 22 * s;
    const pop = Math.min(1, d.age / 0.12);
    g.save();
    g.translate(w / 2, y + bh);
    g.scale(0.96 + 0.04 * pop, 0.96 + 0.04 * pop);
    g.translate(-w / 2, -(y + bh));
    g.globalAlpha = pop;
    // Drop shadow + panel.
    const vn = this.vn > 0.5;
    if (vn) {
      g.fillStyle = 'rgba(255,255,255,0.92)';
      rr(g, x, y, bw, bh, 22 * s);
      g.fill();
      g.strokeStyle = 'rgba(214,96,140,0.78)';
      g.lineWidth = 2.5 * s;
      g.stroke();
      g.strokeStyle = 'rgba(255,190,210,0.9)';
      g.lineWidth = 1;
      rr(g, x + 6 * s, y + 6 * s, bw - 12 * s, bh - 12 * s, 17 * s);
      g.stroke();
    } else {
      g.fillStyle = 'rgba(0,0,0,0.22)';
      rr(g, x + 4 * s, y + 5 * s, bw, bh, 16 * s);
      g.fill();
      g.fillStyle = '#fbfbf8';
      rr(g, x, y, bw, bh, 16 * s);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 3 * s;
      g.stroke();
    }
    // Name tab.
    if (d.speaker && vn) {
      g.font = `${Math.round(17 * s)}px ${FONT}`;
      const nw = g.measureText(d.speaker).width + 34 * s;
      const nh = 32 * s;
      const nx = x + 24 * s;
      const ny = y - nh * 0.55;
      g.fillStyle = '#4a2a4f';
      rr(g, nx, ny, nw, nh, nh / 2);
      g.fill();
      g.fillStyle = '#fff';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(d.speaker, nx + 17 * s, ny + nh / 2 + 1);
    } else if (d.speaker) {
      g.font = `${Math.round(17 * s)}px ${FONT}`;
      const nw = g.measureText(d.speaker).width + 28 * s;
      const nh = 32 * s;
      const nx = x + 18 * s;
      const ny = y - nh * 0.62;
      g.fillStyle = d.color || INK;
      rr(g, nx, ny, nw, nh, nh / 2);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 2.5 * s;
      g.stroke();
      g.fillStyle = '#fff';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(d.speaker, nx + 14 * s, ny + nh / 2 + 1);
    }
    // Text.
    const size = Math.round(20 * s);
    g.font = `${size}px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillStyle = vn ? (d.system ? '#8a6478' : '#3a2738') : d.system ? '#5a5d66' : INK;
    const lines = wrap(g, d.text, bw - 48 * s);
    // Reveal by position in the full text, keeping the final wrap so lines never jump.
    const n = Math.floor(d.shown);
    let cursor = 0;
    let ly = y + 24 * s;
    for (const line of lines) {
      const start = d.text.indexOf(line, cursor);
      const at = start < 0 ? cursor : start;
      cursor = at + line.length;
      const k = Math.max(0, Math.min(line.length, n - at));
      if (k <= 0) break;
      g.fillText(line.slice(0, k), x + 24 * s, ly);
      ly += size * 1.45;
    }
    if (d.done && !d.noArrow && vn) {
      heart(g, x + bw - 32 * s, y + bh - 24 * s + Math.sin(t * 5) * 3 * s, 7 * s, '#ff7aa2');
    } else if (d.done && !d.noArrow) {
      const by = y + bh - 22 * s + Math.sin(t * 6) * 3 * s;
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(x + bw - 34 * s, by);
      g.lineTo(x + bw - 22 * s, by);
      g.lineTo(x + bw - 28 * s, by + 8 * s);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.textBaseline = 'alphabetic';
  }

  _items(it, s, t) {
    const g = this.g;
    const { w, h } = this;
    const rowH = 50 * s;
    const head = 62 * s;
    const foot = 38 * s;
    const visible = Math.min(it.list.length, Math.max(3, Math.floor((h - 110 * s - head - foot) / rowH)));
    const pw = Math.min(w - 28 * s, 440 * s);
    const ph = head + visible * rowH + foot;
    const x = (w - pw) / 2;
    const y = Math.max(76 * s, (h - 150 * s - ph) / 2 + 30 * s);
    const pop = Math.min(1, it.age / 0.14);
    g.save();
    g.globalAlpha = pop;
    const vn = this.vn > 0.5;
    if (!vn) {
      g.fillStyle = 'rgba(0,0,0,0.25)';
      rr(g, x + 5 * s, y + 6 * s, pw, ph, 18 * s);
      g.fill();
    }
    g.fillStyle = vn ? 'rgba(255,255,255,0.93)' : '#fbfbf8';
    rr(g, x, y, pw, ph, (vn ? 22 : 18) * s);
    g.fill();
    g.strokeStyle = vn ? 'rgba(214,96,140,0.78)' : INK;
    g.lineWidth = (vn ? 2.5 : 3) * s;
    g.stroke();
    g.fillStyle = vn ? '#4a2a4f' : INK;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = `${Math.round(20 * s)}px ${FONT}`;
    g.fillText(it.title, x + 22 * s, y + 32 * s);
    g.font = `${Math.round(13 * s)}px ${FONT}`;
    g.fillStyle = '#7a7d86';
    g.textAlign = 'right';
    g.fillText(it.subtitle || '', x + pw - 22 * s, y + 33 * s);
    // Scroll so the selection stays visible.
    const first = Math.max(0, Math.min(it.list.length - visible, it.sel - Math.floor(visible / 2)));
    this.layout.items = [];
    for (let i = 0; i < visible; i++) {
      const idx = first + i;
      const item = it.list[idx];
      if (!item) break;
      const ry = y + head + i * rowH;
      const sel = idx === it.sel;
      if (sel) {
        g.fillStyle = vn ? '#ffe0ea' : '#ffe27a';
        rr(g, x + 12 * s, ry + 3 * s, pw - 24 * s, rowH - 6 * s, 12 * s);
        g.fill();
        g.strokeStyle = vn ? 'rgba(214,96,140,0.85)' : INK;
        g.lineWidth = 2 * s;
        g.stroke();
      }
      // Swatch.
      g.fillStyle = item.color || '#bbb';
      rr(g, x + 24 * s, ry + rowH / 2 - 11 * s, 22 * s, 22 * s, 6 * s);
      g.fill();
      g.strokeStyle = 'rgba(28,29,34,0.5)';
      g.lineWidth = 1.5 * s;
      g.stroke();
      g.textAlign = 'left';
      g.fillStyle = item.dim ? '#9a9ca3' : INK;
      g.font = `${Math.round(18 * s)}px ${FONT}`;
      g.fillText(item.name, x + 58 * s, ry + rowH / 2 + 1);
      if (item.tag) {
        const nw = g.measureText(item.name).width;
        g.font = `${Math.round(11 * s)}px ${FONT}`;
        const tw = g.measureText(item.tag).width + 12 * s;
        const tx = x + 66 * s + nw;
        g.fillStyle = item.tagColor || '#ff5a5a';
        rr(g, tx, ry + rowH / 2 - 9 * s, tw, 18 * s, 9 * s);
        g.fill();
        g.fillStyle = '#fff';
        g.fillText(item.tag, tx + 6 * s, ry + rowH / 2 + 1);
      }
      if (item.slot) {
        g.font = `${Math.round(12 * s)}px ${FONT}`;
        g.fillStyle = '#8a8d95';
        g.textAlign = 'right';
        g.fillText(item.slot, x + pw - 26 * s, ry + rowH / 2 + 1);
      }
      this.layout.items.push({ idx, x: x + 12 * s, y: ry, w: pw - 24 * s, h: rowH });
    }
    g.font = `${Math.round(13 * s)}px ${FONT}`;
    g.fillStyle = '#7a7d86';
    g.textAlign = 'center';
    g.fillText(it.footer, x + pw / 2, y + ph - foot / 2);
    g.restore();
    g.textBaseline = 'alphabetic';
  }

  _marker(mk, s, t) {
    const g = this.g;
    const bob = Math.sin(t * 4) * 4 * s;
    const x = mk.x;
    const y = mk.y + bob;
    g.globalAlpha = mk.a ?? 1;
    g.font = `${Math.round(14 * s)}px ${FONT}`;
    const tw = g.measureText(mk.text).width + 22 * s;
    const th = 28 * s;
    g.fillStyle = '#fff';
    rr(g, x - tw / 2, y - th - 12 * s, tw, th, th / 2);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.5 * s;
    g.stroke();
    g.beginPath();
    g.moveTo(x - 7 * s, y - 13 * s);
    g.lineTo(x + 7 * s, y - 13 * s);
    g.lineTo(x, y - 3 * s);
    g.closePath();
    g.fillStyle = '#fff';
    g.fill();
    g.stroke();
    g.fillStyle = INK;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(mk.text, x, y - th / 2 - 11 * s);
    g.textBaseline = 'alphabetic';
    g.globalAlpha = 1;
  }

  _pad(ui, s) {
    const p = ui.pad;
    if (!p) return;
    const g = this.g;
    const arrow = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 };
    for (const b of p.btns) {
      const held = ui.padHeld && ui.padHeld.d === b.d && performance.now() - ui.padHeld.t < 120;
      g.fillStyle = held ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.32)';
      g.strokeStyle = 'rgba(28,29,34,0.35)';
      g.lineWidth = 2;
      rr(g, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2, b.r * 0.45);
      g.fill();
      g.stroke();
      g.save();
      g.translate(b.x, b.y);
      g.rotate(arrow[b.d]);
      g.fillStyle = 'rgba(28,29,34,0.7)';
      g.beginPath();
      g.moveTo(b.r * 0.38, 0);
      g.lineTo(-b.r * 0.22, -b.r * 0.34);
      g.lineTo(-b.r * 0.22, b.r * 0.34);
      g.closePath();
      g.fill();
      g.restore();
    }
  }
}
