import { PALETTE } from './palette.js';

// Unified PC Keyboard + Mouse + Multitouch Pixel GBA Controller input manager.
// Renders angular GameBoy/GBA-style pixel D-Pad & A/B buttons directly on canvas (no HTML/CSS UI).

const KEY_BINDINGS = Object.freeze({
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyZ: 'action',
  Space: 'action',
  Enter: 'action',
  KeyI: 'inventory',
  Tab: 'inventory',
  KeyX: 'inventory',
  Escape: 'cancel',
});

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;

    this.keyHeld = { up: false, down: false, left: false, right: false, action: false, inventory: false, cancel: false };
    this.touchHeld = { up: false, down: false, left: false, right: false, action: false, inventory: false };

    this.held = { up: false, down: false, left: false, right: false, action: false, inventory: false, cancel: false };
    this.prevHeld = { ...this.held };
    this.justPressed = { up: false, down: false, left: false, right: false, action: false, inventory: false, cancel: false };
    // Press edges seen since the last poll. A tap that goes down and up
    // between two frames would otherwise never show up in justPressed.
    this.pressLatch = {};

    // Pending screen taps/clicks inside the 320x180 game viewport
    this.viewportTaps = [];
    // Raw press/move/release inside the 320x180 viewport (logical coords); used for drag & drop.
    this.pointerEvents = [];

    // Active touch/pointer map: id -> { role: 'dpad' | 'a' | 'b' | 'viewport', dir?: string }
    this.activePointers = new Map();

    // Show touch controls automatically on touch devices or mobile/tablet aspect ratio
    this.touchDetected = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    this.needsRotate = false;
    this.isPadHidden = () => false; // set by main: no pad on the title / intro
    this.showTouchPad = false;

    // Computed pixel-art controller layout in physical canvas pixel coordinates
    this.padLayout = null;
    this.viewportRect = { x: 0, y: 0, w: 320, h: 180, scale: 1 };

    this.onFirstGesture = null;
    this.onTouchDetected = null;
    this.isOverlayModalOpen = () => false;
    this._bindEvents();
  }

  updateViewportAndPadLayout(canvasW, canvasH, viewportRect) {
    this.viewportRect = viewportRect;
    // Phones and tablets play in landscape only: held upright, the game
    // pauses behind a "rotate" screen and no controls are drawn.
    const portrait = canvasW < canvasH;
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this.needsRotate = portrait && (coarse || this.touchDetected);
    this.showTouchPad = this.touchDetected && !this.needsRotate;

    if (!this.showTouchPad) {
      this.padLayout = null;
      return;
    }

    // Landscape with room either side of the game: D-pad in the left bar,
    // A/B in the right bar, nothing over the picture.
    const side = viewportRect.x;
    const sideScale = Math.floor(Math.min(side * 0.8 / 42, canvasH * 0.4 / 42));
    if (side > 0 && sideScale >= 2) {
      const s = sideScale;
      const dpadSize = 42 * s;
      const btnSize = 20 * s;
      const dpadX = Math.round((side - dpadSize) / 2);
      const dpadY = Math.round(canvasH * 0.58 - dpadSize / 2);
      const rightX = viewportRect.x + viewportRect.w;
      const pairW = btnSize * 2 + 4 * s;
      const bX = Math.round(rightX + (side - pairW) / 2);
      const aX = bX + btnSize + 4 * s;
      const aY = Math.round(dpadY + 2 * s);
      const bY = Math.round(aY + 13 * s);
      this.padLayout = {
        inLetterbox: true,
        sideBars: true,
        scale: s,
        deckTop: canvasH,
        navClearance: 0,
        dpad: { x: dpadX, y: dpadY, size: dpadSize, cx: dpadX + dpadSize / 2, cy: dpadY + dpadSize / 2 },
        btnA: { x: aX, y: aY, w: btnSize, h: btnSize },
        btnB: { x: bX, y: bY, w: btnSize, h: btnSize },
      };
      return;
    }

    const bottomSpace = canvasH - (viewportRect.y + viewportRect.h);
    const inLetterbox = bottomSpace >= Math.floor(canvasH * 0.24);

    // Read CSS safe-area-inset-bottom (in CSS px) and convert to physical canvas px
    const dpr = canvasH / Math.max(1, window.innerHeight);
    let safeInsetCss = 0;
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom');
      safeInsetCss = parseFloat(raw) || 0;
    } catch (_) {}
    const safeInsetPx = Math.round(safeInsetCss * dpr);

    // Choose integer pixel scale for crisp retro gamepad rendering
    const refDim = Math.min(canvasW, inLetterbox ? bottomSpace * 1.35 : canvasH * 0.6);
    const padScale = Math.max(2, Math.floor(refDim / 112));

    // Logical GBA pad sizes (in padScale pixel units):
    // D-Pad: 42x42 cross; A & B buttons: 20x20 each
    const dpadSize = 42 * padScale;
    const btnSize = 20 * padScale;
    const marginX = Math.max(12 * padScale, Math.floor(canvasW * 0.06));

    // Keep controls well clear of Android/iOS bottom navigation & gesture bars
    const navClearance = Math.max(
      Math.round(canvasH * (inLetterbox ? 0.12 : 0.14)),
      Math.round(52 * dpr) + safeInsetPx,
      20 * padScale
    );
    const usableBottom = Math.max(dpadSize + 12 * padScale, canvasH - navClearance);

    const deckTop = inLetterbox ? viewportRect.y + viewportRect.h : usableBottom - dpadSize;
    const usableDeckH = Math.max(dpadSize + 8 * padScale, usableBottom - deckTop);
    const centerY = Math.round(deckTop + usableDeckH * 0.42);

    const dpadX = Math.round(marginX);
    const dpadY = inLetterbox
      ? Math.round(Math.min(usableBottom - dpadSize, Math.max(deckTop + 6 * padScale, centerY - dpadSize / 2)))
      : Math.round(Math.max(viewportRect.y + 8 * padScale, usableBottom - dpadSize));

    // GBA slanted A (right-upper) and B (left-lower) arrangement, clamped above usableBottom
    const labelAllowance = inLetterbox ? 9 * padScale : 0;
    const aX = Math.round(canvasW - marginX - btnSize);
    const aY = Math.round(dpadY + 2 * padScale);
    const bX = Math.round(aX - btnSize - 8 * padScale);
    const bY = Math.round(Math.min(usableBottom - btnSize - labelAllowance, dpadY + 15 * padScale));

    this.padLayout = {
      inLetterbox,
      scale: padScale,
      deckTop,
      navClearance,
      dpad: { x: dpadX, y: dpadY, size: dpadSize, cx: dpadX + dpadSize / 2, cy: dpadY + dpadSize / 2 },
      btnA: { x: aX, y: aY, w: btnSize, h: btnSize },
      btnB: { x: bX, y: bY, w: btnSize, h: btnSize },
    };
  }

  _triggerFirstGesture() {
    if (this.onFirstGesture) this.onFirstGesture();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this._triggerFirstGesture();
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        e.preventDefault();
      }
      this._setKey(code, true);
    }, { passive: false });

    window.addEventListener('keyup', (e) => {
      this._setKey(e.code, false);
    });

    window.addEventListener('blur', () => {
      for (const k of Object.keys(this.keyHeld)) this.keyHeld[k] = false;
      this.activePointers.clear();
      this._recomputeTouchHeld();
    });

    // Pointer events cover mouse + touch + stylus cleanly with multitouch pointerId tracking
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this._triggerFirstGesture();
      if (e.pointerType === 'touch' && !this.touchDetected) {
        this.touchDetected = true;
        if (this.onTouchDetected) this.onTouchDetected();
      }
      if (el.setPointerCapture) {
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      }
      this._handlePointerDown(e.pointerId, e.clientX, e.clientY);
    }, { passive: false });

    el.addEventListener('pointermove', (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      e.preventDefault();
      this._handlePointerMove(e.pointerId, e.clientX, e.clientY);
    }, { passive: false });

    const endHandler = (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      e.preventDefault();
      const entry = this.activePointers.get(e.pointerId);
      if (entry && entry.role === 'viewport') {
        const l = this._clientToLogical(e.clientX, e.clientY);
        this.pointerEvents.push({ type: e.type === 'pointercancel' ? 'cancel' : 'up', id: e.pointerId, x: l.x, y: l.y });
      }
      this.activePointers.delete(e.pointerId);
      this._recomputeTouchHeld();
    };
    el.addEventListener('pointerup', endHandler, { passive: false });
    el.addEventListener('pointercancel', endHandler, { passive: false });

    // Extra safeguard against iOS Safari pinch/double-tap zoom
    el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  }

  _setKey(code, down) {
    const key = KEY_BINDINGS[code];
    if (!key) return;
    if (down && !this.keyHeld[key]) this.pressLatch[key] = true;
    this.keyHeld[key] = down;
  }

  _clientToCanvas(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = this.canvas.width / Math.max(1, rect.width);
    const sy = this.canvas.height / Math.max(1, rect.height);
    return {
      x: (clientX - rect.left) * sx,
      y: (clientY - rect.top) * sy,
    };
  }

  _clientToLogical(clientX, clientY) {
    const pt = this._clientToCanvas(clientX, clientY);
    const vp = this.viewportRect;
    return { x: (pt.x - vp.x) / vp.scale, y: (pt.y - vp.y) / vp.scale };
  }

  _hitRect(px, py, r, pad = 0) {
    return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
  }

  _evalDpadDirs(px, py, dpad) {
    const dx = px - dpad.cx;
    const dy = py - dpad.cy;
    const dist = Math.hypot(dx, dy);
    const dead = dpad.size * 0.12;
    const dirs = { up: false, down: false, left: false, right: false };
    if (dist < dead) return dirs;

    // Strict 4-way cardinal RPG direction (no diagonal movement)
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (absX >= absY) {
      if (dx < 0) dirs.left = true;
      else dirs.right = true;
    } else {
      if (dy < 0) dirs.up = true;
      else dirs.down = true;
    }
    return dirs;
  }

  _handlePointerDown(id, clientX, clientY) {
    const pt = this._clientToCanvas(clientX, clientY);
    if (this.needsRotate) return; // upright phone: nothing is playable
    const pad = this.padLayout;
    const allowPadHit = pad && !this.isPadHidden() && (pad.inLetterbox || !this.isOverlayModalOpen());

    if (allowPadHit) {
      const hitPad = pad.scale * 5;
      if (this._hitRect(pt.x, pt.y, pad.btnA, hitPad)) {
        this.activePointers.set(id, { role: 'a' });
        this._recomputeTouchHeld();
        return;
      }
      if (this._hitRect(pt.x, pt.y, pad.btnB, hitPad)) {
        this.activePointers.set(id, { role: 'b' });
        this._recomputeTouchHeld();
        return;
      }
      const dpRect = { x: pad.dpad.x, y: pad.dpad.y, w: pad.dpad.size, h: pad.dpad.size };
      if (this._hitRect(pt.x, pt.y, dpRect, pad.scale * 8)) {
        const dirs = this._evalDpadDirs(pt.x, pt.y, pad.dpad);
        this.activePointers.set(id, { role: 'dpad', dirs });
        this._recomputeTouchHeld();
        return;
      }
    }

    // Otherwise check if tap/click landed inside the 320x180 game viewport
    const vp = this.viewportRect;
    if (pt.x >= vp.x && pt.x <= vp.x + vp.w && pt.y >= vp.y && pt.y <= vp.y + vp.h) {
      const lx = (pt.x - vp.x) / vp.scale;
      const ly = (pt.y - vp.y) / vp.scale;
      this.viewportTaps.push({ x: lx, y: ly });
      this.pointerEvents.push({ type: 'down', id, x: lx, y: ly });
      this.activePointers.set(id, { role: 'viewport' });
    }
  }

  _handlePointerMove(id, clientX, clientY) {
    const entry = this.activePointers.get(id);
    if (entry && entry.role === 'viewport') {
      const l = this._clientToLogical(clientX, clientY);
      this.pointerEvents.push({ type: 'move', id, x: l.x, y: l.y });
      return;
    }
    if (!entry || entry.role !== 'dpad' || !this.padLayout) return;
    const pt = this._clientToCanvas(clientX, clientY);
    entry.dirs = this._evalDpadDirs(pt.x, pt.y, this.padLayout.dpad);
    this._recomputeTouchHeld();
  }

  _recomputeTouchHeld() {
    const before = { ...this.touchHeld };
    this.touchHeld.up = false;
    this.touchHeld.down = false;
    this.touchHeld.left = false;
    this.touchHeld.right = false;
    this.touchHeld.action = false;
    this.touchHeld.inventory = false;

    for (const entry of this.activePointers.values()) {
      if (entry.role === 'a') this.touchHeld.action = true;
      else if (entry.role === 'b') this.touchHeld.inventory = true;
      else if (entry.role === 'dpad' && entry.dirs) {
        if (entry.dirs.up) this.touchHeld.up = true;
        if (entry.dirs.down) this.touchHeld.down = true;
        if (entry.dirs.left) this.touchHeld.left = true;
        if (entry.dirs.right) this.touchHeld.right = true;
      }
    }

    for (const k of Object.keys(this.touchHeld)) {
      if (this.touchHeld[k] && !before[k]) this.pressLatch[k] = true;
    }
  }

  pollFrame() {
    const keys = ['up', 'down', 'left', 'right', 'action', 'inventory', 'cancel'];
    for (const k of keys) {
      const now = !!(this.keyHeld[k] || this.touchHeld[k]);
      this.justPressed[k] = (now && !this.prevHeld[k]) || !!this.pressLatch[k];
      this.held[k] = now;
      this.prevHeld[k] = now;
    }
    this.pressLatch = {};
  }

  consumePointerEvents() {
    if (this.pointerEvents.length === 0) return [];
    const copy = this.pointerEvents.slice();
    this.pointerEvents.length = 0;
    return copy;
  }

  consumeViewportTaps() {
    if (this.viewportTaps.length === 0) return [];
    const copy = this.viewportTaps.slice();
    this.viewportTaps.length = 0;
    return copy;
  }

  // Render crisp GameBoy/GBA-style pixel D-Pad and A/B buttons directly on main canvas
  renderTouchControls(ctx) {
    const pad = this.padLayout;
    if (!this.showTouchPad || !pad || this.isPadHidden()) return;
    if (!pad.inLetterbox && this.isOverlayModalOpen()) return;

    const s = pad.scale;
    const px = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    // Subtle pixel deck divider when rendered inside portrait letterbox
    if (pad.inLetterbox && !pad.sideBars) {
      px(0, pad.deckTop, this.canvas.width, s, PALETTE.DARK_SLATE);
      px(0, pad.deckTop + s, this.canvas.width, s, PALETTE.VOID);
    }

    // --- 1. Angular Pixel D-Pad (42x42 logical units) ---
    const dp = pad.dpad;
    const arm = 14 * s;
    const anyDir = this.touchHeld.up || this.touchHeld.down || this.touchHeld.left || this.touchHeld.right;
    const dpShiftY = anyDir ? s : 0; // 1px tactile press sink

    // Shadow base underneath D-pad
    px(dp.x + arm, dp.y + s, arm, dp.size, PALETTE.VOID);
    px(dp.x, dp.y + arm + s, dp.size, arm, PALETTE.VOID);

    // Outer 1px border (cross silhouette)
    const dy = dp.y + dpShiftY;
    px(dp.x + arm, dy, arm, dp.size, PALETTE.VOID);
    px(dp.x, dy + arm, dp.size, arm, PALETTE.VOID);

    // Body bevel fill
    px(dp.x + arm + s, dy + s, arm - 2 * s, dp.size - 2 * s, PALETTE.DARK_SLATE);
    px(dp.x + s, dy + arm + s, dp.size - 2 * s, arm - 2 * s, PALETTE.DARK_SLATE);
    // Raised top face
    px(dp.x + arm + 2 * s, dy + 2 * s, arm - 4 * s, dp.size - 5 * s, PALETTE.SLATE);
    px(dp.x + 2 * s, dy + arm + 2 * s, dp.size - 4 * s, arm - 5 * s, PALETTE.SLATE);

    // Center pivot dimple
    px(dp.x + arm + 4 * s, dy + arm + 4 * s, 6 * s, 6 * s, PALETTE.DARK_SLATE);

    // Pixel directional triangles (highlight in GOLD when pressed!)
    const drawArrow = (dir, active) => {
      const col = active ? PALETTE.GOLD : PALETTE.SILVER;
      if (dir === 'up') {
        px(dp.x + 20 * s, dy + 4 * s, 2 * s, 2 * s, col);
        px(dp.x + 18 * s, dy + 6 * s, 6 * s, 2 * s, col);
        px(dp.x + 17 * s, dy + 8 * s, 8 * s, 2 * s, col);
      } else if (dir === 'down') {
        px(dp.x + 17 * s, dy + 31 * s, 8 * s, 2 * s, col);
        px(dp.x + 18 * s, dy + 33 * s, 6 * s, 2 * s, col);
        px(dp.x + 20 * s, dy + 35 * s, 2 * s, 2 * s, col);
      } else if (dir === 'left') {
        px(dp.x + 4 * s, dy + 20 * s, 2 * s, 2 * s, col);
        px(dp.x + 6 * s, dy + 18 * s, 2 * s, 6 * s, col);
        px(dp.x + 8 * s, dy + 17 * s, 2 * s, 8 * s, col);
      } else if (dir === 'right') {
        px(dp.x + 31 * s, dy + 17 * s, 2 * s, 8 * s, col);
        px(dp.x + 33 * s, dy + 18 * s, 2 * s, 6 * s, col);
        px(dp.x + 35 * s, dy + 20 * s, 2 * s, 2 * s, col);
      }
    };
    drawArrow('up', this.touchHeld.up);
    drawArrow('down', this.touchHeld.down);
    drawArrow('left', this.touchHeld.left);
    drawArrow('right', this.touchHeld.right);

    // --- 2. Angular Pixel A & B Buttons (20x20 logical units, chamfered 1px corners) ---
    const drawPixelBtn = (rect, label, subLabel, mainCol, hiCol, darkCol, pressed) => {
      const shift = pressed ? s : 0; // 1px downward press feedback!
      const bx = rect.x;
      const by = rect.y + shift;
      const bw = rect.w;
      const bh = rect.h;

      // Drop shadow under button
      px(bx + s, rect.y + 2 * s, bw - 2 * s, bh, PALETTE.VOID);

      // Chamfered pixel outline
      px(bx + s, by, bw - 2 * s, bh, PALETTE.VOID);
      px(bx, by + s, bw, bh - 2 * s, PALETTE.VOID);

      // Main face
      px(bx + s, by + s, bw - 2 * s, bh - 2 * s, mainCol);
      // Top bevel highlight
      px(bx + 2 * s, by + s, bw - 4 * s, 2 * s, pressed ? darkCol : hiCol);
      // Bottom shade
      px(bx + 2 * s, by + bh - 3 * s, bw - 4 * s, 2 * s, darkCol);

      // Crisp pixel glyph ('A' or 'B') built from 1px blocks (never blurry!)
      const gx = bx + 7 * s;
      const gy = by + 6 * s;
      const glyphColor = pressed ? PALETTE.GOLD : PALETTE.WHITE;
      if (label === 'A') {
        px(gx + s, gy, 4 * s, s, glyphColor);
        px(gx, gy + s, s, 6 * s, glyphColor);
        px(gx + 5 * s, gy + s, s, 6 * s, glyphColor);
        px(gx + s, gy + 3 * s, 4 * s, s, glyphColor);
      } else {
        px(gx, gy, 5 * s, s, glyphColor);
        px(gx, gy + s, s, 6 * s, glyphColor);
        px(gx + 5 * s, gy + s, s, 2 * s, glyphColor);
        px(gx + s, gy + 3 * s, 4 * s, s, glyphColor);
        px(gx + 5 * s, gy + 4 * s, s, 2 * s, glyphColor);
        px(gx, gy + 6 * s, 5 * s, s, glyphColor);
      }

      // Tiny sub-label below button when inside letterbox
      if (pad.inLetterbox && subLabel) {
        ctx.font = `${Math.max(10, 4 * s)}px 'Galmuri9', monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = PALETTE.SILVER;
        ctx.fillText(subLabel, bx + bw / 2, rect.y + bh + 3 * s);
      }
    };

    drawPixelBtn(
      pad.btnA,
      'A',
      '공격/확인',
      PALETTE.CRIMSON,
      PALETTE.ORANGE,
      PALETTE.PURPLE,
      this.touchHeld.action
    );
    drawPixelBtn(
      pad.btnB,
      'B',
      '가방/취소',
      PALETTE.BLUE,
      PALETTE.SKY,
      PALETTE.NAVY,
      this.touchHeld.inventory
    );
  }
}
