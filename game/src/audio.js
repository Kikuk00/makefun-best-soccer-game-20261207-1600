// Harbor Cup — all sound is synthesised with WebAudio. No audio files, no network.
// Every function is safe to call before the first user gesture: it just no-ops
// until the audio context has been unlocked by a key press or click.

const AudioSys = {
  ctx: null,
  crowdGain: null,
  crowdOn: false,

  /** Create/resume the context. Call from any user gesture handler. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch (e) {
      this.ctx = null;
    }
  },

  /** A short tone burst. freq in Hz, dur in seconds, type is an oscillator type. */
  tone(freq, dur, type, vol, when) {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + (when || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(vol || 0.15, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (e) { /* headless or no audio device: stay silent */ }
  },

  /** Filtered noise burst — the thump of a kick and the roar of a crowd. */
  noise(dur, vol, filterFreq, when) {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + (when || 0);
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq || 800;
      filter.Q.value = 0.8;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol || 0.2, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch (e) { /* silent */ }
  },

  /** Ball kicked: low thump, harder for a shot. */
  kick(hard) {
    this.noise(0.12, hard ? 0.35 : 0.18, 220);
    this.tone(90, 0.12, 'sine', hard ? 0.3 : 0.15);
  },

  /** Pass made: softer click-thump. */
  pass() {
    this.noise(0.07, 0.12, 500);
  },

  /** Referee whistle: two sharp peeps (one long blast for full time). */
  whistle(blasts) {
    const n = blasts || 2;
    for (let i = 0; i < n; i++) {
      this.tone(2350, 0.22, 'square', 0.06, i * 0.3);
      this.tone(2480, 0.22, 'square', 0.05, i * 0.3);
    }
  },

  /** Full-time whistle: one long blast. */
  whistleLong() {
    this.tone(2350, 0.9, 'square', 0.06);
    this.tone(2480, 0.9, 'square', 0.05);
  },

  /** Crowd roar on a goal: rising noise swell plus a happy little arpeggio. */
  cheer() {
    this.noise(1.6, 0.4, 900);
    this.noise(1.2, 0.25, 1400, 0.15);
    const notes = [523, 659, 784, 1047];
    for (let i = 0; i < notes.length; i++) this.tone(notes[i], 0.18, 'triangle', 0.1, 0.1 + i * 0.09);
  },

  /** UI click for menu buttons. */
  click() {
    this.tone(660, 0.06, 'triangle', 0.12);
  },

  /** A soft ambient crowd bed that loops quietly during play. */
  startCrowdBed() {
    if (!this.ctx || this.crowdOn) return;
    try {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.035;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
      this.crowdGain = gain;
      this.crowdOn = true;
    } catch (e) { /* silent */ }
  },
};
