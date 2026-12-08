// All sound is synthesised with WebAudio: no audio files, no network.
// Every effect is one small function so the game can call it by name and
// the mute key silences all of them at once. Music is a quiet arpeggio
// loop built from the same oscillators.

export function createAudio() {
  const api = {
    ctx: null,
    muted: false,
    musicTimer: null,
    musicStep: 0,
    enabled: false,

    /** Create the context on the first user gesture (browsers require it). */
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') void this.ctx.resume();
        return true;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.enabled = true;
        return true;
      } catch {
        return false;
      }
    },

    toggleMute() {
      this.muted = !this.muted;
      if (this.ctx) this.ctx.suspend();
      return this.muted;
    },

    /** One oscillator blip: freq slides to freqEnd over seconds. */
    blip(freq, freqEnd, seconds, type, gain) {
      if (!this.enabled || this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (freqEnd && freqEnd !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + seconds);
      g.gain.setValueAtTime(gain || 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.02);
    },

    /** Short filtered noise burst, for the flipper thunk and the drain. */
    noise(seconds, gain, filterFreq) {
      if (!this.enabled || this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq || 1200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain || 0.15, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      src.connect(filter).connect(g).connect(this.ctx.destination);
      src.start(t);
    },

    flipper() { this.noise(0.07, 0.22, 900); this.blip(180, 90, 0.07, 'triangle', 0.10); },
    bumper() { this.blip(220, 660, 0.12, 'square', 0.10); },
    sling() { this.blip(300, 180, 0.08, 'triangle', 0.10); },
    target() { this.blip(880, 1320, 0.09, 'sine', 0.12); },
    lane() { this.blip(660, 990, 0.10, 'sine', 0.12); },
    ramp() {
      if (!this.enabled || this.muted || !this.ctx) return;
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => this.blip(f, f, 0.12, 'sine', 0.11), i * 55);
      });
    },
    saucer() { this.blip(392, 392, 0.15, 'sine', 0.12); setTimeout(() => this.blip(587, 587, 0.2, 'sine', 0.12), 90); },
    launch(power) { this.noise(0.18, 0.10 + power * 0.12, 500 + power * 1800); },
    drain() { this.blip(392, 98, 0.5, 'sawtooth', 0.10); },
    extraBall() { [660, 880, 1100].forEach((f, i) => setTimeout(() => this.blip(f, f, 0.14, 'sine', 0.12), i * 80)); },
    multiball() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => this.blip(f, f, 0.16, 'square', 0.08), i * 70)); },
    storm() { [440, 554, 659, 880].forEach((f, i) => setTimeout(() => this.blip(f, f * 1.5, 0.12, 'triangle', 0.10), i * 60)); },
    tilt() { this.blip(220, 110, 0.4, 'sawtooth', 0.12); },
    gameOver() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.blip(f, f, 0.22, 'triangle', 0.11), i * 160)); },
    click() { this.blip(1200, 1200, 0.04, 'sine', 0.07); },

    /** A quiet harbour arpeggio: C major pentatonic, one note per beat. */
    startMusic() {
      if (!this.enabled || this.musicTimer) return;
      const notes = [262, 330, 392, 494, 392, 330];
      this.musicTimer = setInterval(() => {
        if (this.muted) return;
        this.blip(notes[this.musicStep % notes.length], notes[this.musicStep % notes.length], 0.5, 'sine', 0.035);
        this.musicStep++;
      }, 420);
    },

    stopMusic() {
      if (this.musicTimer) clearInterval(this.musicTimer);
      this.musicTimer = null;
    },
  };
  return api;
}
