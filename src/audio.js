// Pure WebAudio API 8-bit chiptune synthesizer with automatic mobile/desktop unlock.

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 0.5);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    // 8-bit stepped LFSR-like white noise
    let hold = 0;
    for (let i = 0; i < len; i++) {
      if (i % 3 === 0) hold = Math.random() * 2 - 1;
      data[i] = hold;
    }
    return buf;
  }

  _ready() {
    if (this.muted) return false;
    if (!this.ctx) this.unlock();
    return !!(this.ctx && this.ctx.state === 'running');
  }

  _tone(type, freqStart, freqEnd, duration, gainPeak = 0.12, delay = 0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  _noise(duration, filterFreq, filterType = 'bandpass', gainPeak = 0.12, delay = 0) {
    if (!this._ready() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  // Dialogue typewriter blip
  playBlip(pitch = 420) {
    const jitter = (Math.random() - 0.5) * 40;
    this._tone('square', pitch + jitter, pitch + jitter * 0.5, 0.04, 0.06);
  }

  // Soft grass/stone footstep
  playStep() {
    this._noise(0.035, 380 + Math.random() * 120, 'lowpass', 0.05);
    this._tone('triangle', 120, 70, 0.03, 0.04);
  }

  // Metallic click when equipping an item
  playEquip() {
    this._tone('square', 520, 680, 0.045, 0.10, 0);
    this._tone('square', 880, 1040, 0.07, 0.10, 0.045);
  }

  playUnequip() {
    this._tone('square', 660, 420, 0.06, 0.08, 0);
  }

  playUiMove() {
    this._tone('square', 640, 720, 0.03, 0.05);
  }

  playUiOpen() {
    this._tone('square', 330, 520, 0.05, 0.07, 0);
    this._tone('square', 520, 780, 0.06, 0.07, 0.04);
  }

  // Sword-in-Boots metallic ground scrape
  playSwordBootScrape() {
    this._noise(0.085, 2900 + Math.random() * 600, 'highpass', 0.085);
    this._tone('sawtooth', 1420 + Math.random() * 240, 960, 0.07, 0.045);
  }

  // Sword slash in Weapon slot
  playSwordSwing() {
    this._noise(0.09, 1800, 'bandpass', 0.11);
    this._tone('square', 520, 180, 0.08, 0.07);
  }

  // Grass/bush cut
  playBushCut() {
    this._noise(0.065, 2200, 'bandpass', 0.09);
    this._tone('triangle', 740, 320, 0.05, 0.05);
  }

  // Picking up the village pig like an ordinary item
  playPigPickup() {
    this._tone('sawtooth', 260, 420, 0.07, 0.11, 0);
    this._tone('square', 460, 620, 0.09, 0.09, 0.07);
  }

  // Launching spinning pig ("끅끅!")
  playPigLaunch() {
    this._tone('sawtooth', 320, 210, 0.07, 0.12, 0);
    this._tone('sawtooth', 390, 250, 0.08, 0.12, 0.075);
    this._noise(0.06, 1200, 'bandpass', 0.06, 0.02);
  }

  // Pig bouncing off wall/gate
  playPigBounce() {
    this._tone('triangle', 220, 460, 0.08, 0.12);
    this._tone('square', 300, 190, 0.06, 0.06, 0.04);
  }

  // Normal sword clanging uselessly off the stone gate
  playGateClang() {
    this._tone('square', 1180, 940, 0.08, 0.11, 0);
    this._tone('triangle', 1760, 1520, 0.11, 0.08, 0.015);
    this._noise(0.05, 3400, 'highpass', 0.07);
  }

  // Stone gate damaged by pig (hit 1 or 2)
  playGateHit(hitCount = 1) {
    const base = 140 + hitCount * 22;
    this._tone('square', base, 55, 0.16, 0.16, 0);
    this._noise(0.18, 420, 'lowpass', 0.18, 0);
    this._tone('sawtooth', 290, 150, 0.09, 0.09, 0.03);
  }

  // Stone gate shattered on 3rd hit!
  playGateBreak() {
    this._noise(0.45, 520, 'lowpass', 0.24, 0);
    this._tone('square', 180, 42, 0.35, 0.18, 0);
    this._tone('sawtooth', 120, 38, 0.40, 0.15, 0.06);
    // Victory chime after rubble settles
    this._tone('square', 523, 523, 0.08, 0.09, 0.28);
    this._tone('square', 659, 659, 0.08, 0.09, 0.36);
    this._tone('square', 784, 784, 0.16, 0.10, 0.44);
  }

  // Portal entry + glitch buzz
  playPortalEnter() {
    const notes = [330, 440, 554, 659, 880, 1108];
    notes.forEach((freq, i) => {
      this._tone('square', freq, freq * 1.08, 0.08, 0.09, i * 0.065);
    });
    // Retro glitch burst
    this._noise(0.28, 1600, 'bandpass', 0.12, 0.35);
    this._tone('sawtooth', 95, 420, 0.12, 0.10, 0.42);
    this._tone('square', 680, 110, 0.14, 0.10, 0.56);
  }

  // Iron pot struck: a bright clang with a long, wobbling ring
  playPotClang() {
    this._tone('square', 880, 860, 0.05, 0.12);
    this._tone('triangle', 1320, 1290, 0.32, 0.09, 0.01);
    this._tone('triangle', 1980, 1940, 0.22, 0.05, 0.02);
    this._noise(0.04, 4200, 'highpass', 0.08);
  }

  // Walking in pots: a dull tin clank
  playPotStep() {
    this._tone('square', 520 + Math.random() * 60, 480, 0.04, 0.06);
    this._tone('triangle', 1040, 1010, 0.09, 0.035, 0.01);
  }

  // Wooden door open/close
  playDoor() {
    this._noise(0.06, 900, 'lowpass', 0.09);
    this._tone('square', 180, 120, 0.05, 0.06);
    this._tone('square', 140, 90, 0.06, 0.06, 0.12);
  }

  // Rock starting to fall: a short descending whistle
  playRockFall() {
    this._tone('triangle', 900, 520, 0.22, 0.025);
  }

  // Rock hitting the floor
  playRockImpact() {
    this._noise(0.14, 380, 'lowpass', 0.14);
    this._tone('square', 110, 50, 0.1, 0.09);
  }

  // Player hurt (rock to the head, spikes underfoot)
  playBonk() {
    this._tone('square', 330, 90, 0.16, 0.14);
    this._noise(0.09, 700, 'lowpass', 0.12);
    this._tone('triangle', 660, 620, 0.06, 0.06, 0.12);
    this._tone('triangle', 620, 580, 0.06, 0.06, 0.2);
  }

  // Sleeping guard jolting awake
  playGuardWake() {
    this._tone('square', 260, 780, 0.12, 0.1);
    this._tone('square', 300, 900, 0.1, 0.08, 0.13);
  }

  // Puff of smoke (someone leaving in a hurry)
  playPoof() {
    this._noise(0.22, 1200, 'bandpass', 0.1);
    this._tone('triangle', 500, 900, 0.1, 0.05, 0.04);
  }

  // Item pickup jingle (iron sword)
  playItemGet() {
    this._tone('square', 440, 440, 0.07, 0.10, 0);
    this._tone('square', 554, 554, 0.07, 0.10, 0.07);
    this._tone('square', 659, 659, 0.07, 0.10, 0.14);
    this._tone('square', 880, 880, 0.18, 0.11, 0.21);
  }

  // Dentures snapping shut ("앙!" / "딱!")
  playBite() {
    this._tone('square', 620, 210, 0.05, 0.12, 0);
    this._noise(0.045, 2600, 'bandpass', 0.12, 0.02);
    this._tone('triangle', 980, 340, 0.05, 0.09, 0.03);
  }

  // Encounter sting: quick rising arpeggio, the "monsters!" jingle
  playEncounter() {
    const notes = [330, 440, 554, 659, 880];
    notes.forEach((f, i) => this._tone('square', f, f, 0.07, 0.09, i * 0.055));
    this._noise(0.18, 1800, 'bandpass', 0.06, 0.02);
  }

  // Slime landing from a hop: soft wet blip
  playSlimeHop() {
    this._tone('triangle', 180, 120, 0.06, 0.05);
  }

  // Slime winding up: wobbling warble
  playSlimeWindup() {
    this._tone('square', 200, 320, 0.08, 0.05);
    this._tone('square', 230, 360, 0.08, 0.05, 0.12);
  }

  playSlimeLunge() {
    this._tone('sawtooth', 420, 160, 0.1, 0.07);
  }

  // Jelly taking a hit: squelch
  playSlimeHit() {
    this._tone('square', 520, 140, 0.08, 0.11);
    this._noise(0.06, 900, 'lowpass', 0.1, 0.01);
  }

  // Jelly melting: falling gurgle
  playSlimeDie() {
    this._tone('triangle', 400, 60, 0.32, 0.12);
    this._tone('square', 300, 90, 0.18, 0.05, 0.06);
    this._noise(0.2, 600, 'lowpass', 0.08, 0.05);
  }

  // Player hit by a slime
  playHurt() {
    this._tone('square', 280, 110, 0.12, 0.12);
    this._noise(0.05, 1400, 'bandpass', 0.08);
  }

  // Knocked out: descending three-note fall
  playKnockout() {
    this._tone('square', 392, 392, 0.12, 0.1);
    this._tone('square', 311, 311, 0.12, 0.1, 0.14);
    this._tone('square', 196, 150, 0.3, 0.11, 0.28);
  }

  // Corridor cleared: short fanfare
  playVictory() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this._tone('square', f, f, i === 3 ? 0.22 : 0.08, 0.09, i * 0.09));
  }

  // Angry beehive swarm buzz ("윙윙!")
  playBeeBuzz() {
    this._tone('sawtooth', 240, 290, 0.09, 0.09, 0);
    this._tone('sawtooth', 295, 220, 0.11, 0.09, 0.08);
    this._noise(0.14, 1500, 'bandpass', 0.07, 0.02);
  }

  // Bee sting self-damage on head
  playBeeSting() {
    this._tone('sawtooth', 780, 320, 0.08, 0.13, 0);
    this._tone('square', 520, 180, 0.12, 0.12, 0.06);
  }

  // Soft haybale cushion absorbing rock or spike impact
  playHayCushion() {
    this._noise(0.12, 650, 'lowpass', 0.12, 0);
    this._tone('triangle', 260, 340, 0.08, 0.07, 0.02);
  }
}

export const audio = new RetroAudio();
