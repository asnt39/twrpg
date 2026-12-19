// Small WebAudio kit for the road scene: hops, heavy truck pass-bys, roadster zips, lane
// warnings, the crash, UI blips, the item gags, and a daytime bed (breeze, far traffic, birds).
// Takes over the AudioContext Act 3 already unlocked, so mobile needs no extra gesture.

export class CrossyAudio {
  constructor(ctx) {
    this.ctx = ctx || null;
    this.muted = false;
    this.loops = [];
    this.timers = [];
    if (this.ctx) this._build();
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._build();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _build() {
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.0001;
    this.master.gain.linearRampToValueAtTime(0.85, c.currentTime + 0.6);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    this.master.connect(comp);
    comp.connect(c.destination);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  ok() {
    return this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }

  _g(v, t) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.connect(this.master);
    return g;
  }

  tone({ t = 0, type = 'sine', f0 = 440, f1 = f0, dur = 0.15, peak = 0.2, attack = 0.005 }) {
    if (!this.ok()) return;
    const c = this.ctx;
    const s = c.currentTime + t;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, s);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + dur);
    const g = this._g(0.0001, s);
    g.gain.exponentialRampToValueAtTime(peak, s + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
    o.connect(g);
    o.start(s);
    o.stop(s + dur + 0.02);
  }

  noiseHit({ t = 0, dur = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, q = 1, peak = 0.2, attack = 0.005, pan = 0 }) {
    if (!this.ok()) return;
    const c = this.ctx;
    const s = c.currentTime + t;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, s);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(peak, s + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
    src.connect(f);
    f.connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      p.connect(this.master);
    } else g.connect(this.master);
    src.start(s, Math.random() * 0.5);
    src.stop(s + dur + 0.05);
  }

  // ---------------------------------------------------------------- moves
  hop() {
    this.tone({ type: 'triangle', f0: 520 + Math.random() * 60, f1: 880, dur: 0.07, peak: 0.07 });
  }
  land() {
    this.noiseHit({ dur: 0.05, type: 'lowpass', f0: 900, f1: 300, peak: 0.05 });
  }
  bump() {
    this.tone({ type: 'square', f0: 160, f1: 120, dur: 0.06, peak: 0.04 });
  }
  drop() {
    this.tone({ type: 'sine', f0: 140, f1: 60, dur: 0.18, peak: 0.25 });
    this.noiseHit({ dur: 0.12, type: 'lowpass', f0: 1200, f1: 200, peak: 0.1 });
  }

  // Heavy electric truck: low tyre roar + motor whine swelling and falling, closer = louder.
  truckPass(dr, speed) {
    const near = 1 / (1 + dr * 0.9);
    const dur = 0.9;
    this.noiseHit({ dur, type: 'lowpass', f0: 380, f1: 160, q: 0.7, peak: 0.28 * near, attack: 0.35 });
    this.noiseHit({ dur: dur * 0.8, type: 'bandpass', f0: 900, f1: 500, q: 0.8, peak: 0.08 * near, attack: 0.3 });
    this.tone({ type: 'sawtooth', f0: 70 + speed * 6, f1: 50 + speed * 4, dur, peak: 0.05 * near, attack: 0.3 });
    this.tone({ type: 'sine', f0: 900 + speed * 40, f1: 700 + speed * 30, dur: dur * 0.7, peak: 0.012 * near, attack: 0.3 });
  }

  // Hover roadster: a bright doppler zip.
  roadsterPass(dr) {
    const near = 1 / (1 + dr * 0.9);
    this.tone({ type: 'sawtooth', f0: 1400, f1: 380, dur: 0.45, peak: 0.05 * near, attack: 0.08 });
    this.noiseHit({ dur: 0.5, type: 'bandpass', f0: 4200, f1: 900, q: 1.2, peak: 0.16 * near, attack: 0.12 });
  }

  warn(dr) {
    const near = 1 / (1 + dr * 0.5);
    for (let i = 0; i < 2; i++) this.tone({ t: i * 0.16, type: 'square', f0: 1320, f1: 1320, dur: 0.08, peak: 0.035 * near });
  }

  splat() {
    this.noiseHit({ dur: 0.22, type: 'lowpass', f0: 2500, f1: 200, peak: 0.35 });
    this.tone({ type: 'sine', f0: 220, f1: 50, dur: 0.25, peak: 0.3 });
    this.tone({ t: 0.03, type: 'square', f0: 880, f1: 220, dur: 0.12, peak: 0.05 });
  }

  // Falling in the river: a wet slap, then bubbles rising.
  splash() {
    this.noiseHit({ dur: 0.45, type: 'bandpass', f0: 1800, f1: 500, q: 0.9, peak: 0.32, attack: 0.004 });
    this.tone({ type: 'sine', f0: 300, f1: 90, dur: 0.22, peak: 0.25 });
    for (let i = 0; i < 4; i++) this.tone({ t: 0.12 + i * 0.09, type: 'sine', f0: 500 + i * 160, f1: 900 + i * 220, dur: 0.07, peak: 0.05 });
  }

  // Landing on a lily pad: a soft, wet plop.
  plop() {
    this.tone({ type: 'sine', f0: 420, f1: 190, dur: 0.1, peak: 0.12 });
    this.noiseHit({ dur: 0.08, type: 'bandpass', f0: 1400, f1: 700, q: 1.5, peak: 0.07 });
  }

  // The big one: metal, glass, a body.
  crash() {
    this.noiseHit({ dur: 0.9, type: 'lowpass', f0: 3000, f1: 150, peak: 0.6, attack: 0.002 });
    this.tone({ type: 'sine', f0: 120, f1: 32, dur: 0.8, peak: 0.6 });
    for (let i = 0; i < 6; i++) this.tone({ t: 0.04 + i * 0.05, type: 'triangle', f0: 2400 + Math.random() * 2600, f1: 1800, dur: 0.25, peak: 0.04 });
    this.noiseHit({ t: 0.05, dur: 0.6, type: 'highpass', f0: 5000, f1: 3000, peak: 0.12 });
  }

  // ---------------------------------------------------------------- UI / story
  blip() {
    this.tone({ type: 'square', f0: 1100, f1: 1100, dur: 0.03, peak: 0.02 });
  }
  type() {
    this.tone({ type: 'triangle', f0: 700 + Math.random() * 120, f1: 640, dur: 0.025, peak: 0.018 });
  }
  select() {
    this.tone({ type: 'triangle', f0: 660, f1: 990, dur: 0.08, peak: 0.08 });
  }
  log() {
    this.tone({ type: 'square', f0: 440, f1: 440, dur: 0.06, peak: 0.04 });
    this.tone({ t: 0.08, type: 'square', f0: 330, f1: 330, dur: 0.12, peak: 0.04 });
  }
  fail() {
    this.tone({ type: 'square', f0: 300, f1: 180, dur: 0.22, peak: 0.06 });
  }
  glitch() {
    for (let i = 0; i < 5; i++) this.tone({ t: i * 0.045, type: 'square', f0: 200 + Math.random() * 1800, f1: 100 + Math.random() * 900, dur: 0.04, peak: 0.05 });
    this.noiseHit({ dur: 0.3, type: 'highpass', f0: 3000, f1: 8000, peak: 0.08 });
  }
  heal() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ t: i * 0.08, type: 'triangle', f0: f, f1: f, dur: 0.3, peak: 0.07 }));
  }
  // Dating-sim sting: a soft music-box arpeggio.
  chime() {
    [784, 988, 1175, 1568, 1976].forEach((f, i) => this.tone({ t: i * 0.1, type: 'sine', f0: f, f1: f, dur: 1.1, peak: 0.05, attack: 0.01 }));
  }
  rise() {
    this.noiseHit({ dur: 0.6, type: 'lowpass', f0: 600, f1: 200, peak: 0.08, attack: 0.2 });
    this.tone({ type: 'sine', f0: 90, f1: 140, dur: 0.6, peak: 0.12, attack: 0.15 });
  }
  item(id) {
    switch (id) {
      case 'village_pig':
        this.tone({ type: 'sawtooth', f0: 320, f1: 520, dur: 0.12, peak: 0.08 });
        this.tone({ t: 0.16, type: 'sawtooth', f0: 380, f1: 260, dur: 0.18, peak: 0.08 });
        break;
      case 'beehive':
        for (let i = 0; i < 3; i++) this.tone({ t: i * 0.05, type: 'sawtooth', f0: 210 + i * 7, f1: 230, dur: 0.9, peak: 0.03, attack: 0.1 });
        break;
      case 'iron_pot':
        this.tone({ type: 'triangle', f0: 1180, f1: 1150, dur: 0.9, peak: 0.12 });
        this.tone({ type: 'triangle', f0: 1745, f1: 1700, dur: 0.7, peak: 0.06 });
        this.noiseHit({ dur: 0.08, type: 'highpass', f0: 3000, peak: 0.2 });
        break;
      case 'dentures':
        for (let i = 0; i < 3; i++) this.noiseHit({ t: i * 0.09, dur: 0.03, type: 'highpass', f0: 4000, peak: 0.15 });
        break;
      case 'haybale':
        this.noiseHit({ dur: 0.5, type: 'bandpass', f0: 3000, f1: 1800, q: 0.6, peak: 0.08, attack: 0.05 });
        break;
      default:
        this.tone({ type: 'triangle', f0: 600, f1: 900, dur: 0.12, peak: 0.06 });
    }
  }

  // ---------------------------------------------------------------- bed
  startAmbience() {
    if (!this.ctx || this._amb) return;
    this._amb = true;
    const c = this.ctx;
    // Breeze + distant traffic hum.
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = c.createGain();
    g.gain.value = 0.0001;
    g.gain.linearRampToValueAtTime(0.05, c.currentTime + 2);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start();
    this.loops.push(src);
    this.bed = g;
    // Birds: short chirp phrases now and then.
    this.timers.push(setInterval(() => {
      if (!this.ok() || Math.random() < 0.45) return;
      const base = 2600 + Math.random() * 1600;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.tone({ t: i * 0.11, type: 'sine', f0: base, f1: base * (1.2 + Math.random() * 0.3), dur: 0.07, peak: 0.012 });
    }, 1400));
  }

  // Duck the bed (cutscene focus) or bring it back.
  bedLevel(v, sec = 1) {
    if (!this.bed || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.bed.gain.cancelScheduledValues(t);
    this.bed.gain.setValueAtTime(this.bed.gain.value, t);
    this.bed.gain.linearRampToValueAtTime(Math.max(0.0001, v), t + sec);
  }

  // Stop our loops but keep the context alive for the next scene.
  handoff() {
    for (const id of this.timers) clearInterval(id);
    this.timers = [];
    const c = this.ctx;
    if (!c) return null;
    const t = c.currentTime;
    for (const s of this.loops) {
      try { s.stop(t + 0.5); } catch (e) { /* stopped */ }
    }
    this.loops = [];
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.45);
    const m = this.master;
    setTimeout(() => m.disconnect(), 700);
    this.ctx = null;
    return c;
  }
}
