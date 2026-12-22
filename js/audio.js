/**
 * Procedural 8-bit Web Audio chiptune synthesizer.
 * Zero external audio files required — works instantly offline and on Vercel.
 */
class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.22;
      this.masterGain.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.22, this.ctx.currentTime, 0.015);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.init();
      this.click();
    }
    return this.muted;
  }

  tone({
    type = 'square',
    freq = 440,
    endFreq = null,
    duration = 0.08,
    volume = 0.35,
    delay = 0
  } = {}) {
    if (this.muted) return;
    if (!this.ctx) this.init();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  noise({ duration = 0.12, volume = 0.28, filterFreq = 1200, delay = 0 } = {}) {
    if (this.muted) return;
    if (!this.ctx) this.init();
    if (!this.ctx || !this.masterGain) return;

    const sampleRate = this.ctx.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const now = this.ctx.currentTime + delay;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    source.start(now);
    source.stop(now + duration + 0.01);
  }

  click() {
    this.tone({ type: 'square', freq: 660, endFreq: 880, duration: 0.04, volume: 0.16 });
  }

  coin() {
    this.tone({ type: 'square', freq: 988, duration: 0.08, volume: 0.28, delay: 0 });
    this.tone({ type: 'square', freq: 1319, duration: 0.26, volume: 0.3, delay: 0.075 });
  }

  start() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => {
      this.tone({ type: 'square', freq: n, duration: 0.075, volume: 0.22, delay: i * 0.055 });
    });
  }

  eat(combo = 1) {
    const boost = Math.min(combo, 12) * 32;
    this.tone({ type: 'triangle', freq: 420 + boost, endFreq: 680 + boost, duration: 0.085, volume: 0.3 });
  }

  bonus() {
    const notes = [587, 784, 988, 1175];
    notes.forEach((n, i) => {
      this.tone({ type: 'triangle', freq: n, duration: 0.08, volume: 0.26, delay: i * 0.045 });
    });
  }

  jump() {
    this.tone({ type: 'square', freq: 290, endFreq: 560, duration: 0.085, volume: 0.19 });
  }

  shoot() {
    this.tone({ type: 'sawtooth', freq: 880, endFreq: 210, duration: 0.09, volume: 0.17 });
  }

  hit() {
    this.tone({ type: 'square', freq: 220, endFreq: 95, duration: 0.07, volume: 0.24 });
    this.noise({ duration: 0.055, volume: 0.15, filterFreq: 900 });
  }

  bounce(pitch = 1) {
    this.tone({ type: 'triangle', freq: 340 * pitch, endFreq: 480 * pitch, duration: 0.055, volume: 0.22 });
  }

  brickBreak(combo = 1) {
    const f = 300 + Math.min(combo, 10) * 48;
    this.tone({ type: 'square', freq: f, endFreq: f * 1.45, duration: 0.07, volume: 0.22 });
    this.noise({ duration: 0.05, volume: 0.14, filterFreq: 1600 });
  }

  explode() {
    this.noise({ duration: 0.28, volume: 0.38, filterFreq: 720 });
    this.tone({ type: 'sawtooth', freq: 140, endFreq: 38, duration: 0.24, volume: 0.28 });
  }

  lineClear(count = 1) {
    const chords = count >= 4 ? [523, 659, 784, 1047, 1319] : [440, 554, 659, 880];
    chords.forEach((n, i) => {
      this.tone({ type: 'square', freq: n, duration: 0.09, volume: 0.25, delay: i * 0.05 });
    });
  }

  levelUp() {
    const melody = [523, 659, 784, 659, 1047];
    melody.forEach((n, i) => {
      this.tone({ type: 'triangle', freq: n, duration: 0.1, volume: 0.28, delay: i * 0.065 });
    });
  }

  step(noteIdx = 0) {
    const bass = [165, 147, 131, 147];
    this.tone({
      type: 'square',
      freq: bass[noteIdx % bass.length],
      duration: 0.055,
      volume: 0.13
    });
  }

  gameOver() {
    const notes = [440, 392, 349, 294, 220];
    notes.forEach((n, i) => {
      this.tone({
        type: 'sawtooth',
        freq: n,
        endFreq: n * 0.92,
        duration: 0.15,
        volume: 0.24,
        delay: i * 0.09
      });
    });
  }

  powerup() {
    const notes = [392, 523, 659, 784, 1047];
    notes.forEach((n, i) => {
      this.tone({ type: 'square', freq: n, duration: 0.065, volume: 0.22, delay: i * 0.04 });
    });
  }
}

export const audio = new ArcadeAudio();
