// WebAudio sound design for the 3D fight. The synth below is the default: clangs are stacks of
// inharmonic partials, swings are swept noise, the demon king's roar is detuned
// saws through a waveshaper and formant filters. Everything feeds a convolution
// reverb built from decaying noise, so it sounds like a stone room over a drop.

// Sample override: an event (swing / parry / slam) can play a recorded file instead of the
// synth. The choice comes from DEFAULT_SAMPLES (shipped picks) or from the viewer's sound
// panel (saved in localStorage so the fight uses it too). No choice = synth, as before.
export const SFX_BASE = new URL('../../assets/audio/boss/', import.meta.url).href;
export const SFX_EVENTS = ['swing', 'parry', 'slam'];
const DEFAULT_SAMPLES = {};
const LS_KEY = 'twrpg.boss3d.sfx.';

class BossAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.sel = {};
    this.buffers = new Map();
    for (const e of SFX_EVENTS) {
      let v = DEFAULT_SAMPLES[e] || null;
      try {
        const saved = localStorage.getItem(LS_KEY + e);
        if (saved !== null) v = saved || null;
      } catch (err) { /* storage blocked: defaults only */ }
      this.sel[e] = v;
    }
  }

  // file: path under assets/audio/boss/, or null for the synth. Persists for the fight.
  setSample(event, file) {
    this.sel[event] = file || null;
    try { localStorage.setItem(LS_KEY + event, file || ''); } catch (err) { /* ignore */ }
    if (file) this._load(file);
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

  // Plays the chosen sample for an event; false when there is none (caller falls back to synth).
  _sample(event, { gain = 1, rate = 1, send = 0.35 } = {}) {
    const file = this.sel[event];
    if (!file) return false;
    const buf = this.buffers.get(file);
    if (!(buf instanceof AudioBuffer)) {
      if (buf === undefined) this._load(file);
      return buf === null ? false : true; // still loading: stay quiet rather than double up
    }
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(g);
    this._out(g, send);
    src.start();
    return true;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._build();
      for (const e of SFX_EVENTS) if (this.sel[e]) this._load(this.sel[e]);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _build() {
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.master.connect(comp);
    comp.connect(c.destination);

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
    if (this._sample('parry', { gain: 1.1, send: 0.45 })) return;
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
    // One file, three weights: the king's is slower and lower, the heavy a bit lower.
    if (this._sample('swing', { gain: boss ? 1.15 : heavy ? 1 : 0.85, rate: boss ? 0.78 : heavy ? 0.9 : 1.06, send: 0.25 })) return;
    const f0 = boss ? 380 : heavy ? 520 : 900;
    this._noiseBurst({ dur: boss ? 0.42 : heavy ? 0.32 : 0.2, type: 'bandpass', f0, f1: f0 * 2.6, q: 2.2, peak: boss ? 0.35 : 0.22, attack: boss ? 0.08 : 0.04, send: 0.25 });
    if (boss) this._noiseBurst({ dur: 0.5, type: 'lowpass', f0: 260, f1: 120, q: 0.8, peak: 0.25, attack: 0.1, send: 0.2 });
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
    if (this._sample('slam', { gain: 1.2, send: 0.5 })) {
      // Recordings rarely carry real sub: keep the synth's body thump under it.
      this._tone({ type: 'sine', f0: 80, f1: 28, dur: 0.9, peak: 0.6, send: 0.3 });
      return;
    }
    this._tone({ type: 'sine', f0: 80, f1: 28, dur: 1.0, peak: 0.95, send: 0.4 });
    this._noiseBurst({ dur: 0.7, type: 'lowpass', f0: 1800, f1: 120, q: 0.6, peak: 0.75, send: 0.6 });
    this._noiseBurst({ t: 0.05, dur: 1.4, type: 'lowpass', f0: 500, f1: 80, q: 0.5, peak: 0.3, send: 0.7, rate: 0.5 });
    this._metal(150, { peak: 0.1, dur: 0.8, send: 0.6, bright: 0.3 });
  }

  explosion() {
    if (!this.ok()) return;
    this._tone({ type: 'sine', f0: 95, f1: 30, dur: 0.8, peak: 0.7, send: 0.4 });
    this._noiseBurst({ dur: 0.6, type: 'lowpass', f0: 3200, f1: 160, q: 0.5, peak: 0.6, send: 0.6 });
    this._noiseBurst({ dur: 0.25, type: 'highpass', f0: 2400, q: 0.5, peak: 0.15, send: 0.4 });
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

  // Phase 2: the pad opens up and a war drum joins.
  setPhase(p) {
    if (!this.ctx || !this.pad) return;
    const t = this.ctx.currentTime;
    if (p === 2) {
      this.pad.gain.linearRampToValueAtTime(0.085, t + 3);
      this.padFilter.frequency.linearRampToValueAtTime(900, t + 4);
      if (!this._drum) {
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
  }

  stopMusic() {
    if (this._drum) {
      clearInterval(this._drum);
      this._drum = null;
    }
    if (this.pad && this.ctx) {
      const t = this.ctx.currentTime;
      this.pad.gain.cancelScheduledValues(t);
      this.pad.gain.setValueAtTime(this.pad.gain.value, t);
      this.pad.gain.linearRampToValueAtTime(0.0001, t + 3);
    }
  }

  resumeMusic() {
    if (this.pad && this.ctx) {
      const t = this.ctx.currentTime;
      this.pad.gain.cancelScheduledValues(t);
      this.pad.gain.linearRampToValueAtTime(0.05, t + 3);
      this.padFilter.frequency.linearRampToValueAtTime(380, t + 2);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }
}

export const sfx = new BossAudio();
