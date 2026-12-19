// Input for the road scene. Keyboard: arrows / WASD hop, Space / Enter / Z confirm.
// Touch: tap = hop forward (or confirm), swipe = hop that way, plus a small translucent
// D-pad in the bottom-right. Everything becomes a queue of events the scene drains per frame.

export class CrossyInput {
  constructor(el) {
    this.el = el;
    this.events = [];
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.coarse = this.touch;
    this.pad = null; // { cx, cy, r, btns: [{ d, x, y, r }] } set by layout()
    this.starts = new Map();
    this.onGesture = null;
    this.showPad = true;

    this._kd = (e) => this._key(e);
    this._pd = (e) => this._down(e);
    this._pu = (e) => this._up(e);
    this._pc = (e) => this.starts.delete(e.pointerId);
    this._cm = (e) => e.preventDefault();
    window.addEventListener('keydown', this._kd);
    el.addEventListener('pointerdown', this._pd);
    el.addEventListener('pointerup', this._pu);
    el.addEventListener('pointercancel', this._pc);
    el.addEventListener('contextmenu', this._cm);
  }

  _gesture() {
    if (this.onGesture) this.onGesture();
  }

  _key(e) {
    const map = {
      ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    };
    const k = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    this._gesture();
    if (map[k]) this.events.push({ type: 'dir', d: map[k] });
    else if (k === 'Space' || k === 'Enter' || k === 'KeyZ' || k === 'KeyJ') this.events.push({ type: 'confirm' });
    else if (k === 'Escape' || k === 'KeyX' || k === 'Backspace') this.events.push({ type: 'back' });
    else if (k === 'KeyM') this.events.push({ type: 'mute' });
  }

  layout(w, h) {
    const b = Math.min(w, h);
    const r = Math.max(26, b * 0.075);
    const cx = w - r * 3.1;
    const cy = h - r * 3.1;
    this.pad = {
      cx, cy, r,
      btns: [
        { d: 'up', x: cx, y: cy - r * 1.9, r },
        { d: 'down', x: cx, y: cy + r * 1.9, r },
        { d: 'left', x: cx - r * 1.9, y: cy, r },
        { d: 'right', x: cx + r * 1.9, y: cy, r },
      ],
    };
  }

  // Touch devices held upright are force-rotated to landscape by CSS (index.html), like the boss
  // fight: map screen coordinates back into the rotated host.
  _pt(e) {
    if (this.coarse && window.innerHeight > window.innerWidth) return { x: e.clientY, y: window.innerWidth - e.clientX };
    return { x: e.clientX, y: e.clientY };
  }

  _padHit(x, y) {
    if (!this.pad || !this.showPad || !this.touch) return null;
    for (const b of this.pad.btns) {
      if ((x - b.x) ** 2 + (y - b.y) ** 2 <= (b.r * 1.25) ** 2) return b.d;
    }
    return null;
  }

  _down(e) {
    e.preventDefault();
    if (e.pointerType === 'touch' || e.pointerType === 'pen') this.touch = true;
    this._gesture();
    const p = this._pt(e);
    const d = this._padHit(p.x, p.y);
    if (d) {
      // D-pad fires on press for the fastest response.
      this.events.push({ type: 'dir', d, pad: true });
      this.padHeld = { d, t: performance.now() };
      return;
    }
    this.starts.set(e.pointerId, { x: p.x, y: p.y, t: performance.now() });
  }

  _up(e) {
    const s = this.starts.get(e.pointerId);
    this.starts.delete(e.pointerId);
    if (!s) return;
    const p = this._pt(e);
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    const dist = Math.hypot(dx, dy);
    const min = Math.max(24, Math.min(window.innerWidth, window.innerHeight) * 0.05);
    if (dist < min) {
      this.events.push({ type: 'tap', x: p.x, y: p.y });
      return;
    }
    let d;
    if (Math.abs(dx) > Math.abs(dy)) d = dx > 0 ? 'right' : 'left';
    else d = dy > 0 ? 'down' : 'up';
    this.events.push({ type: 'dir', d, swipe: true });
  }

  drain() {
    const ev = this.events;
    this.events = [];
    return ev;
  }

  dispose() {
    window.removeEventListener('keydown', this._kd);
    this.el.removeEventListener('pointerdown', this._pd);
    this.el.removeEventListener('pointerup', this._pu);
    this.el.removeEventListener('pointercancel', this._pc);
    this.el.removeEventListener('contextmenu', this._cm);
    this.onGesture = null;
  }
}
