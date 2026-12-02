// Accurate click using the Web Audio clock.
// JavaScript timers drift, so we wake up every 25 ms and schedule the next
// clicks slightly ahead of time on the audio clock, which is sample-accurate.

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.12; // seconds

export class Metronome {
  constructor() {
    this.ctx = null;
    this.bpm = 72;
    this.beatsPerBar = 4;
    this.accent = true;
    this.volume = 0.8;
    this.running = false;
    this.onBeat = null; // callback(beatIndex)
    this._timer = null;
    this._nextTime = 0;
    this._beat = 0;
  }

  setTempo(bpm) {
    this.bpm = Math.min(300, Math.max(20, Number(bpm) || 72));
  }

  setTimeSig(sig) {
    const n = parseInt(String(sig || '4/4').split('/')[0], 10);
    this.beatsPerBar = n > 0 && n <= 16 ? n : 4;
  }

  async start() {
    if (this.running) return;
    // Must be created/resumed inside a tap for iPhone/Android to allow sound.
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.running = true;
    this._beat = 0;
    this._nextTime = this.ctx.currentTime + 0.06;
    this._timer = setInterval(() => this._schedule(), LOOKAHEAD_MS);
    this._schedule();
  }

  stop() {
    this.running = false;
    clearInterval(this._timer);
    this._timer = null;
  }

  toggle() {
    return this.running ? (this.stop(), false) : (this.start(), true);
  }

  _schedule() {
    while (this._nextTime < this.ctx.currentTime + SCHEDULE_AHEAD) {
      this._click(this._nextTime, this._beat);
      const beat = this._beat;
      const delay = Math.max(0, (this._nextTime - this.ctx.currentTime) * 1000);
      setTimeout(() => this.running && this.onBeat && this.onBeat(beat), delay);
      this._nextTime += 60 / this.bpm;
      this._beat = (this._beat + 1) % this.beatsPerBar;
    }
  }

  _click(time, beat) {
    const isAccent = this.accent && beat === 0;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = isAccent ? 1760 : 1100;
    const peak = this.volume * (isAccent ? 0.5 : 0.3);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + 0.06);
  }
}

/** Tap tempo helper: call tap() on each tap, returns BPM or null. */
export class TapTempo {
  constructor() { this.taps = []; }
  tap() {
    const now = performance.now();
    if (this.taps.length && now - this.taps[this.taps.length - 1] > 2000) this.taps = [];
    this.taps.push(now);
    if (this.taps.length > 8) this.taps.shift();
    if (this.taps.length < 2) return null;
    const gaps = this.taps.slice(1).map((t, i) => t - this.taps[i]);
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    return Math.round(60000 / avg);
  }
}
