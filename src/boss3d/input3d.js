// Input for the 3D fight: keyboard + mouse (pointer lock), gamepad, and a multitouch
// layout (floating left stick, four right-hand buttons, lock-on toggle).
// Press edges are latched until the simulation consumes them, so a tap shorter than a
// frame still counts.

const ACTIONS = ['light', 'heavy', 'parry', 'roll', 'lock', 'any'];

export class Input3D {
  constructor(el) {
    this.el = el;
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.held = { light: false, heavy: false, parry: false, roll: false };
    this.edges = {};
    for (const a of ACTIONS) this.edges[a] = false;
    this.keys = new Set();
    this.isTouch = false;
    this.pointerLocked = false;
    this.wantsPointerLock = false;
    this.mouseHeld = { light: false, heavy: false };
    this.touches = new Map(); // pointerId -> { kind, x, y, ox, oy }
    this.stick = { active: false, ox: 0, oy: 0, x: 0, y: 0, id: -1 };
    this.layout = null;
    this.onFirstGesture = null;
    this._gpPrev = [];
    this.lastDevice = 'kb';

    // Window-level handlers are kept so dispose() can take them off again when the scene ends.
    this._onKeyDown = (e) => this._key(e, true);
    this._onKeyUp = (e) => this._key(e, false);
    this._onBlur = () => {
      this.keys.clear();
      for (const k of Object.keys(this.held)) this.held[k] = false;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => this._down(e));
    el.addEventListener('pointermove', (e) => this._moveEv(e));
    el.addEventListener('pointerup', (e) => this._up(e));
    el.addEventListener('pointercancel', (e) => this._up(e));
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === el;
    });
    this._onMouse = (e) => {
      if (this.pointerLocked) {
        this.look.x += e.movementX * 0.0022;
        this.look.y += e.movementY * 0.0022;
      }
    };
    window.addEventListener('mousemove', this._onMouse);
    window.addEventListener('wheel', () => {}, { passive: true });
  }

  _isForcedLandscape() {
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    return coarse && window.innerHeight > window.innerWidth;
  }

  _mapPt(clientX, clientY) {
    if (this._isForcedLandscape()) {
      return { x: clientY, y: window.innerWidth - clientX, w: window.innerHeight, h: window.innerWidth };
    }
    return { x: clientX, y: clientY, w: window.innerWidth, h: window.innerHeight };
  }

  _gesture() {
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      screen.orientation.lock('landscape').catch(() => {});
    }
    if (this.onFirstGesture) this.onFirstGesture();
    this.edges.any = true;
  }

  _key(e, down) {
    const k = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
    if (down && e.repeat) return;
    if (down) {
      this.keys.add(k);
      this.lastDevice = 'kb';
      this._gesture();
    } else this.keys.delete(k);
    const map = {
      KeyJ: 'light', KeyK: 'heavy', KeyL: 'parry', ShiftLeft: 'parry', KeyF: 'parry', Space: 'roll',
      Enter: 'any',
    };
    const a = map[k];
    if (!a) {
      if (down && k === 'KeyM') this.mutePressed = true;
      return;
    }
    if (a in this.held) this.held[a] = down;
    if (down) this.edges[a] = true;
  }

  _down(e) {
    this._gesture();
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      this.isTouch = true;
      this.lastDevice = 'touch';
      e.preventDefault();
      this.el.setPointerCapture?.(e.pointerId);
      const pt = this._mapPt(e.clientX, e.clientY);
      const hit = this._hitButton(pt.x, pt.y);
      if (hit) {
        this.touches.set(e.pointerId, { kind: 'btn', btn: hit });
        if (hit in this.held) this.held[hit] = true;
        this.edges[hit] = true;
        return;
      }
      if (pt.x < pt.w * 0.45 && !this.stick.active) {
        this.stick = { active: true, id: e.pointerId, ox: pt.x, oy: pt.y, x: pt.x, y: pt.y };
        this.touches.set(e.pointerId, { kind: 'stick' });
        return;
      }
      this.touches.set(e.pointerId, { kind: 'look', x: pt.x, y: pt.y });
      return;
    }
    // Mouse.
    this.lastDevice = 'kb';
    if (!this.pointerLocked && this.wantsPointerLock && this.el.requestPointerLock) {
      try {
        const r = this.el.requestPointerLock();
        if (r && r.catch) r.catch(() => {});
      } catch (err) { /* ignore */ }
    }
    if (e.button === 0) {
      this.edges.light = true;
      this.mouseHeld.light = true;
    } else if (e.button === 2) {
      this.edges.heavy = true;
      this.mouseHeld.heavy = true;
    } else if (e.button === 3 || e.button === 4) {
      this.edges.parry = true;
    }
  }

  _moveEv(e) {
    const t = this.touches.get(e.pointerId);
    if (!t) return;
    const pt = this._mapPt(e.clientX, e.clientY);
    if (t.kind === 'stick' && this.stick.id === e.pointerId) {
      this.stick.x = pt.x;
      this.stick.y = pt.y;
    } else if (t.kind === 'look') {
      this.look.x += (pt.x - t.x) * 0.006;
      this.look.y += (pt.y - t.y) * 0.006;
      t.x = pt.x;
      t.y = pt.y;
    } else if (t.kind === 'btn') {
      // Sliding off a button keeps it held (thumbs drift), like a real pad.
    }
  }

  _up(e) {
    if (e.pointerType === 'mouse') {
      if (e.button === 0) this.mouseHeld.light = false;
      if (e.button === 2) this.mouseHeld.heavy = false;
      return;
    }
    const t = this.touches.get(e.pointerId);
    if (!t) return;
    if (t.kind === 'btn' && t.btn in this.held) this.held[t.btn] = false;
    if (t.kind === 'stick') this.stick.active = false;
    this.touches.delete(e.pointerId);
  }

  // Touch layout in CSS pixels (drawn by hud.js).
  computeLayout(w, h) {
    const b = Math.min(w, h);
    const R = (fx, fy, r, id, label) => ({ id, label, x: w - fx * b, y: h - fy * b, r: r * b });
    this.layout = {
      buttons: [
        R(0.2, 0.22, 0.105, 'light', '베기'),
        R(0.42, 0.13, 0.075, 'heavy', '강타'),
        R(0.38, 0.36, 0.075, 'parry', '막기'),
        R(0.15, 0.46, 0.075, 'roll', '구르기'),
      ],
      stickR: 0.11 * b,
    };
    return this.layout;
  }

  _hitButton(x, y) {
    if (!this.layout) return null;
    for (const bt of this.layout.buttons) {
      const dx = x - bt.x;
      const dy = y - bt.y;
      if (dx * dx + dy * dy <= bt.r * bt.r * 1.35) return bt.id;
    }
    return null;
  }

  // Call once per rendered frame before the simulation steps.
  poll() {
    let mx = 0;
    let my = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) my += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (this.stick.active && this.layout) {
      const dx = this.stick.x - this.stick.ox;
      const dy = this.stick.y - this.stick.oy;
      const r = this.layout.stickR;
      const l = Math.hypot(dx, dy);
      if (l > r) {
        // Drag the stick base along so it never feels dead.
        this.stick.ox = this.stick.x - (dx / l) * r;
        this.stick.oy = this.stick.y - (dy / l) * r;
      }
      mx += Math.max(-1, Math.min(1, dx / r));
      my -= Math.max(-1, Math.min(1, dy / r));
    }
    this._pollGamepad((gx, gy) => {
      mx += gx;
      my += gy;
    });
    const l = Math.hypot(mx, my);
    if (l > 1) {
      mx /= l;
      my /= l;
    }
    this.move.x = mx;
    this.move.y = my;
    this.held.parry = this.held.parry || false;
  }

  _pollGamepad(addMove) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && Array.from(pads).find((p) => p && p.connected);
    if (!gp) return;
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    const lx = dz(gp.axes[0] || 0);
    const ly = dz(gp.axes[1] || 0);
    if (lx || ly) {
      addMove(lx, -ly);
      this.lastDevice = 'pad';
    }
    const rx = dz(gp.axes[2] || 0);
    const ry = dz(gp.axes[3] || 0);
    this.look.x += rx * 0.045;
    this.look.y += ry * 0.03;
    const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const map = [
      [5, 'light'], [2, 'light'], [7, 'heavy'], [3, 'heavy'], [4, 'parry'], [6, 'parry'],
      [1, 'roll'], [0, 'roll'], [9, 'any'],
    ];
    const now = {};
    for (const [i, a] of map) {
      const p = b(i);
      if (p && !this._gpPrev[i]) {
        this.edges[a] = true;
        this.edges.any = true;
        this.lastDevice = 'pad';
        if (this.onFirstGesture) this.onFirstGesture();
      }
      if (a in this.held) now[a] = (now[a] || false) || p;
      this._gpPrev[i] = p;
    }
    this._padHeld = now;
  }

  isHeld(a) {
    return !!(this.held[a] || (this._padHeld && this._padHeld[a]) || (a === 'light' && this.mouseHeld.light) || (a === 'heavy' && this.mouseHeld.heavy));
  }

  consume(a) {
    const v = this.edges[a];
    this.edges[a] = false;
    return v;
  }

  takeLook() {
    const l = { x: this.look.x, y: this.look.y };
    this.look.x = 0;
    this.look.y = 0;
    return l;
  }

  clearEdges() {
    for (const a of ACTIONS) this.edges[a] = false;
  }

  clearHeld() {
    this.keys.clear();
    for (const k of Object.keys(this.held)) this.held[k] = false;
    this.mouseHeld.light = false;
    this.mouseHeld.heavy = false;
    this._padHeld = {};
    this.touches.clear();
    this.stick.active = false;
    this.move.x = 0;
    this.move.y = 0;
    this.clearEdges();
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('mousemove', this._onMouse);
    if (document.pointerLockElement === this.el && document.exitPointerLock) document.exitPointerLock();
    this.keys.clear();
    this.onFirstGesture = null;
  }
}
