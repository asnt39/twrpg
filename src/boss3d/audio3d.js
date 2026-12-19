// WebAudio sound design for the 3D fight. The synth below is the default: clangs are stacks of
// inharmonic partials, swings are swept noise, the demon king's roar is detuned
// saws through a waveshaper and formant filters. Everything feeds a convolution
// reverb built from decaying noise, so it sounds like a stone room over a drop.

// Sample overrides: shipped CC0 picks live in assets/audio/boss/. If a file fails to load
// the event falls back to the synth below.
export const SFX_BASE = new URL('../../assets/audio/boss/', import.meta.url).href;
export const SFX_EVENTS = ['swing', 'parry', 'slam'];
const DEFAULT_SAMPLES = {
  swing: ['sn-sword-2.wav', 'sn-sword-4.wav'],
  parry: ['sn-clash-2.wav', 'sn-clash-7.wav', 'sn-clash-9.wav'],
  slam: ['sp-hammer-smash.wav'],
};
const BGM_TRACKS = {
  1: 'bgm-phase1.mp3',
  2: 'bgm-phase2.mp3',
};
const BGM_VOL = { 1: 0.28, 2: 0.30 };
const MASTER_VOL = 0.95;
const LS_KEY = 'twrpg.boss3d.sfx.';

class BossAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.sel = {};
    this.buffers = new Map();
    this._lastParryIdx = -1;
    this._lightSwingIdx = 0;
    this._lastLightSwingAt = 0;
    this._bossSwingIdx = 0;
    this._bgm = {};
    this._bgmFailed = {};
    this._bgmPhase = 0;
    this._bgmGen = 0;
    this._bgmWanted = false;
    this._pendingBgm = null;
    for (const e of SFX_EVENTS) {
      let v = DEFAULT_SAMPLES[e] || null;
      try {
        const saved = localStorage.getItem(LS_KEY + e);
        // Drop stale audition paths from the removed candidates/ folder.
        if (saved && saved.startsWith('candidates/')) localStorage.removeItem(LS_KEY + e);
        else if (saved !== null) v = saved || null;
      } catch (err) { /* storage blocked: defaults only */ }
      this.sel[e] = v;
    }
  }

  _filesFor(event) {
    const v = this.sel[event];
    if (!v) return [];
    return Array.isArray(v) ? v.filter(Boolean) : [v];
  }

  // file: path (or array of paths) under assets/audio/boss/, or null for the synth.
  setSample(event, file) {
    this.sel[event] = file || null;
    try {
      if (Array.isArray(file)) localStorage.removeItem(LS_KEY + event);
      else localStorage.setItem(LS_KEY + event, file || '');
    } catch (err) { /* ignore */ }
    for (const f of this._filesFor(event)) this._load(f);
  }

  _load(file) {
    if (!this.ctx || this.buffers.has(file)) return this.buffers.get(file);
    const p = fetch(SFX_BASE + file)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((ab) => this.ctx.decodeAudioData(ab))
      .then((buf) => { this.buffers.set(file, buf); return buf; })
      .catch((e) => { console.warn('[sfx] could not load', file, e); this.buffers.set(file, null); return null; });
    this.buffers.set(file, p);
    return p;
  }

  _playFile(file, { gain = 1, rate = 1, send = 0.35, jitter = 0.03 } = {}) {
    if (!file) return false;
    const buf = this.buffers.get(file);
    if (!(buf instanceof AudioBuffer)) {
      if (buf === undefined) this._load(file);
      return buf === null ? false : true; // still loading: stay quiet rather than double up
    }
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (1 - jitter + Math.random() * jitter * 2);
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(g);
    this._out(g, send);
    src.start();
    return true;
  }

  // Plays the chosen sample for an event; false when there is none (caller falls back to synth).
  _sample(event, opts = {}) {
    const files = this._filesFor(event);
    if (!files.length) return false;
    return this._playFile(files[0], opts);
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._build();
      for (const e of SFX_EVENTS) for (const f of this._filesFor(e)) this._load(f);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this._pendingBgm) {
      const p = this._pendingBgm;
      this._pendingBgm = null;
      this.startMusic(p.phase, p);
    }
  }

  _build() {
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : MASTER_VOL;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.master.connect(comp);
    comp.connect(c.destination);

    // BGM bypasses the SFX compressor and reverb so sword hits never pump or wash it out.
    this.bgmGain = c.createGain();
    this.bgmGain.gain.value = this.muted ? 0 : 1;
    this.bgmGain.connect(c.destination);

    this.dry = c.createGain();
    this.dry.gain.value = 1;
    this.dry.connect(this.master);
    this.verb = c.createConvolver();
    this.verb.buffer = this._impulse(3.2, 2.6);
    this.wet = c.createGain();
    this.wet.gain.value = 0.42;
    this.verb.connect(this.wet);
    this.wet.connect(this.master);

    // White noise source buffer.
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.shaper = this._curve(28);
  }

  _impulse(seconds, decay) {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Early reflections then a dark diffuse tail.
        const early = i < c.sampleRate * 0.08 && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 0.8 : 0;
        d[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, decay) + early) * (1 - t * 0.3);
      }
    }
    return buf;
  }

  _curve(k) {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / n) * 2 - 1;
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
    return curve;
  }

  ok() {
    return this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  _out(gainNode, send = 0.5) {
    gainNode.connect(this.dry);
    if (send > 0) {
      const s = this.ctx.createGain();
      s.gain.value = send;
      gainNode.connect(s);
      s.connect(this.verb);
    }
  }

  _env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  _noiseBurst({ t = 0, dur = 0.3, type = 'bandpass', f0 = 1000, f1 = f0, q = 1, peak = 0.3, attack = 0.005, send = 0.4, rate = 1 }) {
    const c = this.ctx;
    const now = c.currentTime + t;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rate;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, now);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), now + dur);
    const g = c.createGain();
    this._env(g, now, attack, peak, dur);
    src.connect(f);
    f.connect(g);
    this._out(g, send);
    src.start(now, Math.random() * 1.5);
    src.stop(now + attack + dur + 0.05);
  }

  _tone({ t = 0, type = 'sine', f0 = 200, f1 = f0, dur = 0.3, peak = 0.2, attack = 0.003, send = 0.4, detune = 0 }) {
    const c = this.ctx;
    const now = c.currentTime + t;
    const o = c.createOscillator();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(f0, now);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    const g = c.createGain();
    this._env(g, now, attack, peak, dur);
    o.connect(g);
    this._out(g, send);
    o.start(now);
    o.stop(now + attack + dur + 0.05);
  }

  // Inharmonic bell-like partials: the ring of struck steel.
  _metal(base, { peak = 0.25, dur = 1.2, send = 0.6, bright = 1 } = {}) {
    const ratios = [1, 2.76, 5.4, 8.93, 13.3, 3.17];
    ratios.forEach((r, i) => {
      this._tone({
        type: 'sine', f0: base * r * (1 + (Math.random() - 0.5) * 0.01), dur: dur * (1 - i * 0.12),
        peak: (peak / (1 + i * 0.7)) * (i > 2 ? bright : 1), send,
      });
    });
  }

  // ------------------------------------------------------------------ cues

  parry() {
    if (!this.ok()) return;
    const files = this._filesFor('parry');
    if (files.length) {
      let idx = Math.floor(Math.random() * files.length);
      if (files.length > 1 && idx === this._lastParryIdx) {
        idx = (idx + 1 + Math.floor(Math.random() * (files.length - 1))) % files.length;
      }
      this._lastParryIdx = idx;
      if (this._playFile(files[idx], { gain: 1.22, rate: 1, send: 0.48, jitter: 0.025 })) return;
    }
    const b = 880 + Math.random() * 120;
    this._metal(b, { peak: 0.3, dur: 1.6, send: 0.75, bright: 1.2 });
    this._metal(b * 1.48, { peak: 0.12, dur: 0.9, send: 0.6 });
    this._noiseBurst({ dur: 0.08, type: 'highpass', f0: 3500, q: 0.7, peak: 0.6, send: 0.3 });
    this._noiseBurst({ dur: 0.35, type: 'bandpass', f0: 5200, f1: 2600, q: 3, peak: 0.12, send: 0.5 });
    this._tone({ type: 'sine', f0: 140, f1: 55, dur: 0.35, peak: 0.55, send: 0.2 });
  }

  block() {
    if (!this.ok()) return;
    this._metal(420 + Math.random() * 60, { peak: 0.18, dur: 0.6, send: 0.5, bright: 0.5 });
    this._noiseBurst({ dur: 0.12, type: 'bandpass', f0: 1800, f1: 700, q: 1.2, peak: 0.4, send: 0.3 });
    this._tone({ type: 'sine', f0: 110, f1: 50, dur: 0.25, peak: 0.4, send: 0.1 });
  }

  swing(heavy = false, boss = false) {
    if (!this.ok()) return;
    const files = this._filesFor('swing');
    if (files.length >= 2) {
      // sn-sword-2 (bright, longer sweep) on light slashes; sn-sword-4 (punchier, darker)
      // on the 3rd combo hit, hero heavy, and most boss swings (alternating for variety).
      const light = files[0];
      const punch = files[1];
      let file;
      let gain;
      let rate;
      if (boss) {
        const alt = this._bossSwingIdx++ % 2 === 1;
        file = alt ? light : punch;
        gain = alt ? 1.32 : 1.38;
        rate = alt ? 0.58 : 0.62;
      } else if (heavy) {
        file = punch;
        gain = 1.25;
        rate = 0.74;
      } else {
        const now = this.ctx.currentTime;
        if (now - this._lastLightSwingAt > 1.2) this._lightSwingIdx = 0;
        this._lastLightSwingAt = now;
        const step = this._lightSwingIdx++ % 3;
        file = step === 2 ? punch : light;
        gain = step === 2 ? 1.08 : 0.98;
        rate = step === 2 ? 0.88 : step === 1 ? 0.96 : 0.92;
      }
      if (this._playFile(file, { gain, rate, send: boss ? 0.36 : 0.28 })) {
        if (boss) {
          this._tone({ type: 'sine', f0: 92, f1: 38, dur: 0.42, peak: 0.34, attack: 0.06, send: 0.25 });
          this._noiseBurst({ dur: 0.55, type: 'lowpass', f0: 320, f1: 85, q: 0.8, peak: 0.36, attack: 0.08, send: 0.3 });
        } else if (heavy) {
          this._tone({ type: 'sine', f0: 115, f1: 48, dur: 0.30, peak: 0.26, attack: 0.04, send: 0.2 });
          this._noiseBurst({ dur: 0.34, type: 'lowpass', f0: 340, f1: 100, q: 0.8, peak: 0.26, attack: 0.05, send: 0.24 });
        } else {
          this._noiseBurst({ dur: 0.18, type: 'lowpass', f0: 420, f1: 140, q: 0.7, peak: 0.12, attack: 0.02, send: 0.15 });
        }
        return;
      }
    } else if (this._sample('swing', { gain: boss ? 1.28 : heavy ? 1.15 : 0.95, rate: boss ? 0.6 : heavy ? 0.74 : 0.92, send: 0.3 })) {
      return;
    }
    const f0 = boss ? 260 : heavy ? 380 : 640;
    this._noiseBurst({ dur: boss ? 0.5 : heavy ? 0.38 : 0.24, type: 'bandpass', f0, f1: f0 * 2.2, q: 2.0, peak: boss ? 0.4 : 0.26, attack: boss ? 0.08 : 0.04, send: 0.28 });
    if (boss) {
      this._tone({ type: 'sine', f0: 92, f1: 38, dur: 0.42, peak: 0.34, attack: 0.06, send: 0.25 });
      this._noiseBurst({ dur: 0.55, type: 'lowpass', f0: 320, f1: 85, q: 0.8, peak: 0.36, attack: 0.08, send: 0.3 });
    } else if (heavy) {
      this._tone({ type: 'sine', f0: 115, f1: 48, dur: 0.30, peak: 0.24, attack: 0.04, send: 0.2 });
      this._noiseBurst({ dur: 0.34, type: 'lowpass', f0: 340, f1: 100, q: 0.8, peak: 0.24, attack: 0.05, send: 0.22 });
    }
  }

  // Sword biting armor / flesh.
  hit(heavy = false, onBoss = true) {
    if (!this.ok()) return;
    this._tone({ type: 'sine', f0: heavy ? 120 : 160, f1: 42, dur: heavy ? 0.45 : 0.25, peak: heavy ? 0.8 : 0.55, send: 0.15 });
    this._noiseBurst({ dur: heavy ? 0.22 : 0.14, type: 'lowpass', f0: 2400, f1: 300, q: 0.7, peak: heavy ? 0.6 : 0.45, send: 0.3 });
    if (onBoss) this._metal(260 + Math.random() * 50, { peak: 0.08, dur: 0.4, send: 0.4, bright: 0.4 });
    this._noiseBurst({ t: 0.01, dur: 0.18, type: 'bandpass', f0: 900, f1: 500, q: 4, peak: 0.18, send: 0.2 });
  }

  hurt() {
    if (!this.ok()) return;
    this._tone({ type: 'sine', f0: 110, f1: 45, dur: 0.4, peak: 0.7, send: 0.2 });
    this._noiseBurst({ dur: 0.2, type: 'lowpass', f0: 1600, f1: 200, peak: 0.5, send: 0.3 });
    this._tone({ type: 'triangle', f0: 240, f1: 170, dur: 0.18, peak: 0.08, send: 0.3 });
  }

  roll() {
    if (!this.ok()) return;
    this._noiseBurst({ dur: 0.3, type: 'bandpass', f0: 700, f1: 300, q: 0.8, peak: 0.22, attack: 0.03, send: 0.2 });
    this._noiseBurst({ t: 0.25, dur: 0.12, type: 'lowpass', f0: 500, f1: 150, peak: 0.35, send: 0.2 });
  }

  step(heavy = false) {
    if (!this.ok()) return;
    if (heavy) {
      this._tone({ type: 'sine', f0: 70, f1: 35, dur: 0.35, peak: 0.55, send: 0.3 });
      this._noiseBurst({ dur: 0.12, type: 'lowpass', f0: 700, f1: 200, peak: 0.3, send: 0.3 });
      this._metal(190, { peak: 0.04, dur: 0.3, send: 0.3, bright: 0.2 });
    } else {
      this._noiseBurst({ dur: 0.06, type: 'bandpass', f0: 1400, f1: 600, q: 1, peak: 0.07, send: 0.15 });
    }
  }

  slam() {
    if (!this.ok()) return;
    if (this._sample('slam', { gain: 1.38, rate: 0.86, send: 0.52 })) {
      // Heavy low-end stack under SpritePilot's hammer smash: sub drop, body punch,
      // stone crack transient, and a low debris rumble tail.
      this._tone({ type: 'sine', f0: 74, f1: 24, dur: 1.15, peak: 0.95, send: 0.25 });
      this._tone({ type: 'triangle', f0: 128, f1: 38, dur: 0.34, peak: 0.48, send: 0.22 });
      this._noiseBurst({ dur: 0.16, type: 'bandpass', f0: 920, f1: 260, q: 0.9, peak: 0.32, send: 0.35 });
      this._noiseBurst({ t: 0.04, dur: 1.35, type: 'lowpass', f0: 360, f1: 65, q: 0.55, peak: 0.45, send: 0.72, rate: 0.45 });
      return;
    }
    this._tone({ type: 'sine', f0: 80, f1: 28, dur: 1.0, peak: 0.95, send: 0.4 });
    this._noiseBurst({ dur: 0.7, type: 'lowpass', f0: 1800, f1: 120, q: 0.6, peak: 0.75, send: 0.6 });
    this._noiseBurst({ t: 0.05, dur: 1.4, type: 'lowpass', f0: 500, f1: 80, q: 0.5, peak: 0.3, send: 0.7, rate: 0.5 });
    this._metal(150, { peak: 0.1, dur: 0.8, send: 0.6, bright: 0.3 });
  }

  explosion() {
    if (!this.ok()) return;
    // Arcane rune detonation: crystalline shatter snap, abyssal sub drop, rolling dark shockwave.
    this._metal(520 + Math.random() * 120, { peak: 0.14, dur: 0.55, send: 0.7, bright: 0.9 });
    this._noiseBurst({ dur: 0.24, type: 'bandpass', f0: 2600, f1: 480, q: 2.2, peak: 0.42, send: 0.55 });
    this._tone({ t: 0.015, type: 'sine', f0: 84, f1: 22, dur: 1.05, peak: 0.92, send: 0.35 });
    this._tone({ t: 0.01, type: 'sawtooth', f0: 130, f1: 36, dur: 0.48, peak: 0.22, send: 0.45 });
    this._noiseBurst({ t: 0.04, dur: 1.1, type: 'lowpass', f0: 1400, f1: 95, q: 0.6, peak: 0.55, send: 0.7, rate: 0.55 });
  }

  runeCharge() {
    if (!this.ok()) return;
    this._tone({ type: 'sawtooth', f0: 55, f1: 110, dur: 1.0, peak: 0.08, attack: 0.4, send: 0.6 });
    this._noiseBurst({ dur: 1.0, type: 'bandpass', f0: 300, f1: 1200, q: 6, peak: 0.08, attack: 0.5, send: 0.6 });
  }

  wave() {
    if (!this.ok()) return;
    this._noiseBurst({ dur: 0.7, type: 'bandpass', f0: 220, f1: 900, q: 5, peak: 0.4, attack: 0.03, send: 0.5 });
    this._tone({ type: 'sawtooth', f0: 70, f1: 40, dur: 0.7, peak: 0.12, send: 0.5 });
  }

  // The red glint before a thrust: a thin rising whine.
  glint() {
    if (!this.ok()) return;
    this._tone({ type: 'sine', f0: 2200, f1: 3400, dur: 0.35, peak: 0.08, attack: 0.02, send: 0.7 });
    this._metal(1500, { peak: 0.06, dur: 0.7, send: 0.8 });
  }

  roar(dur = 2.0) {
    if (!this.ok()) return;
    const c = this.ctx;
    const now = c.currentTime;
    const sh = c.createWaveShaper();
    sh.curve = this.shaper;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.5, now + 0.15);
    g.gain.setValueAtTime(0.5, now + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    const formants = [[420, 6], [900, 8], [2400, 10]].map(([f, q]) => {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      sh.connect(bp);
      bp.connect(g);
      return bp;
    });
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600;
    sh.connect(lp);
    lp.connect(g);
    formants[0].frequency.linearRampToValueAtTime(320, now + dur);
    for (const [f, det] of [[62, 0], [62, 13], [93, -9], [124, 6]]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 1.15, now);
      o.frequency.exponentialRampToValueAtTime(f, now + 0.3);
      o.frequency.exponentialRampToValueAtTime(f * 0.82, now + dur);
      o.detune.value = det;
      const lfo = c.createOscillator();
      lfo.frequency.value = 7 + Math.random() * 3;
      const lg = c.createGain();
      lg.gain.value = f * 0.04;
      lfo.connect(lg);
      lg.connect(o.frequency);
      o.connect(sh);
      o.start(now);
      lfo.start(now);
      o.stop(now + dur + 0.1);
      lfo.stop(now + dur + 0.1);
    }
    this._out(g, 0.7);
    this._noiseBurst({ dur, type: 'bandpass', f0: 800, f1: 500, q: 1.5, peak: 0.25, attack: 0.1, send: 0.7 });
    this._tone({ type: 'sine', f0: 50, f1: 30, dur: dur, peak: 0.6, attack: 0.1, send: 0.3 });
  }

  deathblow() {
    if (!this.ok()) return;
    this.hit(true, true);
    this._tone({ t: 0.02, type: 'sine', f0: 60, f1: 25, dur: 1.2, peak: 0.8, send: 0.5 });
    this._metal(330, { peak: 0.15, dur: 1.8, send: 0.9, bright: 0.6 });
  }

  // ------------------------------------------------------------------ ambience + music

  startAmbience() {
    if (!this.ctx || this.started) return;
    this.started = true;
    const c = this.ctx;
    const now = c.currentTime;
    // Wind over the drop: looped noise through a slowly wandering bandpass.
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 400;
    bp.Q.value = 0.7;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = c.createGain();
    lg.gain.value = 220;
    lfo.connect(lg);
    lg.connect(bp.frequency);
    const g = c.createGain();
    g.gain.value = 0.0001;
    g.gain.linearRampToValueAtTime(0.07, now + 3);
    src.connect(bp);
    bp.connect(g);
    this._out(g, 0.3);
    src.start();
    lfo.start();
    this._amb = [src, lfo];

    // Low drone pad: a minor chord on detuned saws, filtered dark, slowly moving.
    this.pad = c.createGain();
    this.pad.gain.value = 0.0001;
    this.pad.gain.linearRampToValueAtTime(0.05, now + 6);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    lp.Q.value = 0.8;
    this.padFilter = lp;
    lp.connect(this.pad);
    this._out(this.pad, 0.8);
    this.padOsc = [];
    for (const f of [36.71, 55.0, 73.42, 87.31]) {
      for (const det of [-7, 7]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(lp);
        o.start();
        this.padOsc.push(o);
      }
    }
    // Chord walk: Dm -> Bb -> Gm -> A, one change every 8 s.
    const prog = [
      [36.71, 55.0, 73.42, 87.31],
      [29.14, 58.27, 73.42, 87.31],
      [24.5, 49.0, 58.27, 73.42],
      [27.5, 55.0, 69.3, 82.41],
    ];
    let step = 0;
    this._padTimer = setInterval(() => {
      if (!this.ctx) return;
      step = (step + 1) % prog.length;
      const t = this.ctx.currentTime;
      prog[step].forEach((f, i) => {
        for (let k = 0; k < 2; k++) this.padOsc[i * 2 + k].frequency.linearRampToValueAtTime(f, t + 2.5);
      });
    }, 8000);

    // Fire crackle near the braziers.
    this._crackle = setInterval(() => {
      if (!this.ok()) return;
      if (Math.random() < 0.6) this._noiseBurst({ dur: 0.02 + Math.random() * 0.03, type: 'highpass', f0: 2500 + Math.random() * 3000, peak: 0.02 + Math.random() * 0.03, send: 0.3 });
    }, 90);
  }

  _getBgmTrack(phase) {
    const file = BGM_TRACKS[phase];
    if (!file || this._bgmFailed[phase]) return null;
    if (this._bgm[phase]) return this._bgm[phase];
    const el = new Audio(SFX_BASE + file);
    el.loop = true;
    el.preload = 'auto';
    el.muted = this.muted;
    const tr = { el, node: null, gain: null, phase, timer: null };
    el.addEventListener('error', () => {
      console.warn('[bgm] could not load', file);
      this._bgmFailed[phase] = true;
      if (this._bgmPhase === phase) this._fallbackPad(phase);
    });
    if (this.ctx && this.bgmGain && typeof this.ctx.createMediaElementSource === 'function') {
      try {
        tr.node = this.ctx.createMediaElementSource(el);
        tr.gain = this.ctx.createGain();
        tr.gain.gain.value = 0.0001;
        tr.node.connect(tr.gain);
        tr.gain.connect(this.bgmGain);
        el.muted = false; // mute handled by bgmGain
      } catch (e) {
        console.warn('[bgm] media element routing failed, using element volume', e);
        tr.node = null;
        tr.gain = null;
      }
    }
    this._bgm[phase] = tr;
    return tr;
  }

  _rampTrack(tr, target, dur) {
    if (tr.timer) { clearTimeout(tr.timer); tr.timer = null; }
    if (tr.gain && this.ctx) {
      const t = this.ctx.currentTime;
      const g = tr.gain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(0.0001, g.value), t);
      g.linearRampToValueAtTime(Math.max(0.0001, target), t + Math.max(0.02, dur));
    } else {
      tr.el.volume = Math.max(0, Math.min(1, target));
    }
  }

  _fadeOutTrack(tr, dur, gen) {
    this._rampTrack(tr, 0.0001, dur);
    tr.timer = setTimeout(() => {
      tr.timer = null;
      if (this._bgmGen !== gen && this._bgmPhase === tr.phase && this._bgmWanted) return;
      tr.el.pause();
    }, dur * 1000 + 60);
  }

  _fallbackPad(phase) {
    if (!this.ctx || !this.pad) return;
    const t = this.ctx.currentTime;
    this.pad.gain.cancelScheduledValues(t);
    this.pad.gain.setValueAtTime(Math.max(0.0001, this.pad.gain.value), t);
    this.pad.gain.linearRampToValueAtTime(phase === 2 ? 0.085 : 0.05, t + 2.5);
    this.padFilter.frequency.linearRampToValueAtTime(phase === 2 ? 900 : 380, t + 3);
    if (phase === 2 && !this._drum) {
      let beat = 0;
      this._drum = setInterval(() => {
        if (!this.ok()) return;
        const accent = beat % 4 === 0;
        this._tone({ type: 'sine', f0: accent ? 90 : 75, f1: 38, dur: 0.5, peak: accent ? 0.38 : 0.22, send: 0.6 });
        this._noiseBurst({ dur: 0.12, type: 'lowpass', f0: 600, f1: 150, peak: accent ? 0.2 : 0.1, send: 0.6 });
        beat++;
      }, 520);
    }
  }

  startMusic(phase = 1, { fadeIn = 2.2, restart = false } = {}) {
    if (!BGM_TRACKS[phase]) return;
    this._bgmWanted = true;
    this._bgmPhase = phase;
    if (!this.ctx) {
      this._pendingBgm = { phase, fadeIn, restart };
      return;
    }
    const gen = ++this._bgmGen;
    // Fade out any other active BGM track.
    for (const [k, other] of Object.entries(this._bgm)) {
      if (Number(k) !== phase && !other.el.paused) this._fadeOutTrack(other, 1.2, gen);
    }
    const tr = this._getBgmTrack(phase);
    // Preload phase 2 silently once phase 1 begins so the transition is instant.
    if (phase === 1 && !this._bgm[2] && !this._bgmFailed[2]) this._getBgmTrack(2);
    if (!tr) {
      this._fallbackPad(phase);
      return;
    }
    // Stop synth war drum and duck the drone pad so it doesn't clash harmonically with the MP3.
    if (this._drum) { clearInterval(this._drum); this._drum = null; }
    if (this.pad && this.ctx) {
      const t = this.ctx.currentTime;
      this.pad.gain.cancelScheduledValues(t);
      this.pad.gain.setValueAtTime(Math.max(0.0001, this.pad.gain.value), t);
      this.pad.gain.linearRampToValueAtTime(0.0001, t + 1.8);
    }
    if (tr.timer) { clearTimeout(tr.timer); tr.timer = null; }
    if (restart || tr.el.paused) {
      try { tr.el.currentTime = 0; } catch (err) { /* ignore before metadata */ }
      if (tr.gain && this.ctx) {
        const t = this.ctx.currentTime;
        tr.gain.gain.cancelScheduledValues(t);
        tr.gain.gain.setValueAtTime(0.0001, t);
      } else {
        tr.el.volume = 0;
      }
    }
    const target = BGM_VOL[phase] ?? 0.28;
    const playPromise = tr.el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (this._bgmGen === gen && this._bgmWanted && this._bgmPhase === phase) {
            this._rampTrack(tr, target, fadeIn);
          }
        })
        .catch((err) => {
          if (err && err.name === 'NotAllowedError') {
            this._pendingBgm = { phase, fadeIn, restart };
          } else {
            console.warn('[bgm] play failed', BGM_TRACKS[phase], err);
            this._bgmFailed[phase] = true;
            this._fallbackPad(phase);
          }
        });
    } else {
      this._rampTrack(tr, target, fadeIn);
    }
  }

  // Phase 2: crossfade to the phase 2 BGM (or open up the synth pad/drum if unavailable).
  setPhase(p) {
    if (p === 2) {
      this.startMusic(2, { fadeIn: 1.4, restart: true });
    }
  }

  stopMusic(fadeOut = 2.5) {
    this._bgmWanted = false;
    this._pendingBgm = null;
    const gen = ++this._bgmGen;
    for (const tr of Object.values(this._bgm)) {
      if (!tr.el.paused) this._fadeOutTrack(tr, fadeOut, gen);
      else if (tr.timer) { clearTimeout(tr.timer); tr.timer = null; }
    }
    if (this._drum) {
      clearInterval(this._drum);
      this._drum = null;
    }
    if (this.pad && this.ctx) {
      const t = this.ctx.currentTime;
      this.pad.gain.cancelScheduledValues(t);
      this.pad.gain.setValueAtTime(this.pad.gain.value, t);
      this.pad.gain.linearRampToValueAtTime(0.0001, t + Math.max(0.2, fadeOut));
    }
  }

  resumeMusic() {
    if (!this._bgmWanted && this.pad && this.ctx) {
      const t = this.ctx.currentTime;
      this.pad.gain.cancelScheduledValues(t);
      this.pad.gain.linearRampToValueAtTime(0.05, t + 3);
      this.padFilter.frequency.linearRampToValueAtTime(380, t + 2);
    }
  }

  // The demon king blinks out: a sucked-in breath of noise, then a low thud and a dark ring.
  teleport() {
    if (!this.ok()) return;
    this._noiseBurst({ dur: 0.7, type: 'bandpass', f0: 300, f1: 2600, q: 1.4, peak: 0.22, attack: 0.55, send: 0.8 });
    this._tone({ t: 0.6, type: 'sine', f0: 110, f1: 32, dur: 0.9, peak: 0.55, send: 0.7 });
    this._noiseBurst({ t: 0.6, dur: 0.5, type: 'lowpass', f0: 900, f1: 120, peak: 0.25, send: 0.8 });
    this._metal(155, { peak: 0.05, dur: 1.6, send: 1, bright: 0.4 });
  }

  // The portal opening: a glassy rising shimmer.
  portalOpen() {
    if (!this.ok()) return;
    for (let i = 0; i < 4; i++) {
      this._tone({ t: i * 0.12, type: 'sine', f0: 660 * (1 + i * 0.25), f1: 990 * (1 + i * 0.25), dur: 1.6, peak: 0.035, attack: 0.4, send: 1 });
    }
    this._noiseBurst({ dur: 1.4, type: 'highpass', f0: 4000, f1: 7000, peak: 0.05, attack: 0.6, send: 1 });
  }

  // Stepping through: a fast upward sweep into a bright hiss.
  warp() {
    if (!this.ok()) return;
    this._tone({ type: 'sawtooth', f0: 80, f1: 1800, dur: 0.9, peak: 0.08, attack: 0.05, send: 0.5 });
    this._noiseBurst({ dur: 1.0, type: 'bandpass', f0: 400, f1: 6000, q: 0.8, peak: 0.3, attack: 0.7, send: 0.6 });
  }

  // End of Act 3: stop every loop and fade out, but hand the (already unlocked) AudioContext to
  // the next scene so mobile browsers don't need another gesture to make sound.
  handoff() {
    const c = this.ctx;
    if (!c) return null;
    clearInterval(this._padTimer);
    clearInterval(this._crackle);
    if (this._drum) clearInterval(this._drum);
    this._drum = null;
    const t = c.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.35);
    const stop = [...(this.padOsc || []), ...(this._amb || [])];
    for (const o of stop) {
      try { o.stop(t + 0.4); } catch (e) { /* already stopped */ }
    }
    // BGM tracks are media elements: stop them outright.
    this._bgmWanted = false;
    this._pendingBgm = null;
    this._bgmGen++;
    for (const tr of Object.values(this._bgm || {})) {
      if (tr.timer) { clearTimeout(tr.timer); tr.timer = null; }
      try { tr.el.pause(); } catch (e) { /* ignore */ }
    }
    const master = this.master;
    setTimeout(() => master.disconnect(), 600);
    this.ctx = null;
    this.started = false;
    return c;
  }

  setPaused(p) {
    this._paused = !!p;
    const duck = this.muted ? 0 : (this._paused ? 0.25 : 1);
    if (this.bgmGain && this.ctx) {
      const t = this.ctx.currentTime;
      const g = this.bgmGain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(duck, t + 0.12);
    }
    for (const tr of Object.values(this._bgm)) {
      if (!tr.node && tr.el) {
        const base = BGM_VOL[tr.phase] ?? 0.28;
        tr.el.volume = Math.max(0, Math.min(1, base * duck));
      }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    const duck = this.muted ? 0 : (this._paused ? 0.25 : 1);
    if (this.master) this.master.gain.value = this.muted ? 0 : MASTER_VOL;
    if (this.bgmGain) this.bgmGain.gain.value = duck;
    for (const tr of Object.values(this._bgm)) {
      if (!tr.node && tr.el) {
        tr.el.muted = this.muted;
        if (!this.muted) tr.el.volume = Math.max(0, Math.min(1, (BGM_VOL[tr.phase] ?? 0.28) * duck));
      }
    }
    return this.muted;
  }
}

export const sfx = new BossAudio();
