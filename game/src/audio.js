// Synthesised sound for Lumen Deep: no audio files, just WebAudio oscillators
// shaped into chimes, thuds and a slow cavern pad. Everything starts on the
// first user gesture (browser autoplay rules) and M mutes it all.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.padTimer = 0;
    this.chord = 0;
  }

  /** Create/resume the context; call from a key or click handler. */
  unlock() {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, seconds, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + seconds);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  noise(seconds, gain = 0.16, delay = 0) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(this.master);
    source.start(start);
  }

  gem(combo = 1) {
    const base = 880 * Math.pow(2, Math.min(combo - 1, 8) / 12);
    this.tone(base, 0.22, { type: 'triangle', gain: 0.16 });
    this.tone(base * 1.5, 0.3, { type: 'sine', gain: 0.10, delay: 0.05 });
  }

  key() {
    this.tone(1318, 0.18, { type: 'triangle', gain: 0.18 });
    this.tone(1760, 0.34, { type: 'triangle', gain: 0.16, delay: 0.09 });
    this.noise(0.08, 0.05);
  }

  hourglass() { this.tone(660, 0.3, { type: 'sine', gain: 0.14, slideTo: 990 }); }
  flare() { this.noise(0.45, 0.14); this.tone(523, 0.5, { type: 'triangle', gain: 0.10, slideTo: 1046 }); }
  heart() { this.tone(784, 0.25, { gain: 0.15 }); this.tone(1046, 0.35, { gain: 0.13, delay: 0.1 }); }
  chalk() { this.noise(0.09, 0.10); }
  dash() { this.noise(0.16, 0.08); }
  alert() { this.tone(1174, 0.16, { type: 'square', gain: 0.05, slideTo: 880 }); }
  gateLocked() { this.tone(196, 0.22, { type: 'square', gain: 0.08 }); this.tone(185, 0.3, { type: 'square', gain: 0.08, delay: 0.14 }); }

  hit() {
    this.tone(220, 0.35, { type: 'sawtooth', gain: 0.16, slideTo: 82 });
    this.noise(0.25, 0.16);
  }

  win() {
    [523, 659, 784, 1046, 1318].forEach((freq, i) => {
      this.tone(freq, 0.55, { type: 'triangle', gain: 0.16, delay: i * 0.11 });
    });
  }

  lose() {
    [392, 330, 262, 196].forEach((freq, i) => {
      this.tone(freq, 0.6, { type: 'triangle', gain: 0.15, delay: i * 0.17 });
    });
  }

  /** A slow two-oscillator cavern pad, re-voiced every few seconds. */
  updateAmbient(dt, playing) {
    if (!this.ctx || this.muted || !playing) return;
    this.padTimer -= dt;
    if (this.padTimer > 0) return;
    this.padTimer = 4.2;
    const chords = [[130.8, 196.0, 261.6], [110.0, 164.8, 220.0], [98.0, 146.8, 196.0], [87.3, 130.8, 174.6]];
    const chord = chords[this.chord % chords.length];
    this.chord += 1;
    for (const freq of chord) this.tone(freq, 4.6, { type: 'sine', gain: 0.035 });
    this.tone(chord[0] * 4, 3.8, { type: 'triangle', gain: 0.012, delay: 0.4 });
  }
}
