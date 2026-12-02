// A light electric-piano style synth and an on-screen keyboard.

let ctx = null;
let master = null;

function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -18;
    master.connect(ctx.destination);
  }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}

const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const active = new Set();

/** Play notes at `when` seconds from now for `dur` seconds. Returns nothing; use stopAll() to cut. */
export function playNotes(midis, when = 0, dur = 1.2, velocity = 0.8) {
  const c = audio();
  const t0 = c.currentTime + when;
  const level = 0.22 * velocity / Math.max(1, Math.sqrt(midis.length));
  midis.forEach((m) => {
    const f = freq(m);
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(9000, f * 8), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 2), t0 + dur + 0.6);
    const o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2; // bell-ish overtone
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o1.connect(lp); o2.connect(g2).connect(lp); lp.connect(g).connect(master);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(level * 0.45, t0 + 0.35);
    g.gain.setValueAtTime(level * 0.45, t0 + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.5);
    const end = t0 + dur + 0.55;
    [o1, o2].forEach((o) => { o.start(t0); o.stop(end); active.add(o); o.onended = () => active.delete(o); });
  });
}

export function stopAll() {
  active.forEach((o) => { try { o.stop(); } catch { /* already stopped */ } });
  active.clear();
}

export function now() { return audio().currentTime; }

// ---------- on-screen keyboard ----------
const BLACK = new Set([1, 3, 6, 8, 10]);
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/**
 * keyboard = new Keyboard(container, { lo, hi, onPress(midi) })
 * keyboard.show({ target: [...], held: [...], selected: [...] })
 */
export class Keyboard {
  constructor(el, { lo = 48, hi = 84, onPress = null, labels = true } = {}) {
    this.el = el;
    this.onPress = onPress;
    this.labels = labels;
    this.state = { target: new Set(), held: new Set(), selected: new Set() };
    this.setRange(lo, hi);
  }

  /** Make sure all `notes` fit, widening to whole octaves (min 2 octaves). */
  fit(notes, minLo = 36, maxHi = 96) {
    if (!notes.length) return;
    let lo = Math.min(...notes);
    let hi = Math.max(...notes);
    lo = Math.max(minLo, lo - (lo % 12) - (lo % 12 > 7 ? 0 : 0));
    lo -= lo % 12; // start on a C
    hi = Math.min(maxHi, hi + (11 - (hi % 12))); // end on a B
    if (hi - lo < 23) hi = lo + 23;
    if (lo !== this.lo || hi !== this.hi) this.setRange(lo, hi);
  }

  setRange(lo, hi) {
    this.lo = lo;
    this.hi = hi;
    const whites = [];
    for (let m = lo; m <= hi; m++) if (!BLACK.has(m % 12)) whites.push(m);
    const w = 100 / whites.length;
    let html = '';
    whites.forEach((m, i) => {
      const label = this.labels && m % 12 === 0 ? `<span>C${Math.floor(m / 12) - 1}</span>` : '';
      html += `<div class="k w" data-m="${m}" style="left:${i * w}%;width:${w}%">${label}</div>`;
    });
    for (let m = lo; m <= hi; m++) {
      if (!BLACK.has(m % 12)) continue;
      const i = whites.indexOf(m - 1);
      if (i < 0) continue;
      html += `<div class="k b" data-m="${m}" style="left:${(i + 1) * w - w * 0.3}%;width:${w * 0.6}%"></div>`;
    }
    this.el.classList.add('piano');
    this.el.innerHTML = html;
    this.el.onpointerdown = (e) => {
      const k = e.target.closest('.k');
      if (!k) return;
      e.preventDefault();
      const m = Number(k.dataset.m);
      if (this.onPress) this.onPress(m); else playNotes([m]);
    };
    this.render();
  }

  show({ target, held, selected } = {}) {
    if (target) this.state.target = new Set(target);
    if (held) this.state.held = new Set(held);
    if (selected) this.state.selected = new Set(selected);
    this.render();
  }

  render() {
    const { target, held, selected } = this.state;
    const targetPcs = new Set([...target].map((m) => m % 12));
    this.el.querySelectorAll('.k').forEach((k) => {
      const m = Number(k.dataset.m);
      const isHeld = held.has(m);
      k.classList.toggle('t', target.has(m));
      k.classList.toggle('sel', selected.has(m));
      k.classList.toggle('ok', isHeld && (target.size === 0 || targetPcs.has(m % 12)));
      k.classList.toggle('bad', isHeld && target.size > 0 && !targetPcs.has(m % 12));
    });
  }
}

export function midiName(m) {
  return NAMES[m % 12] + (Math.floor(m / 12) - 1);
}
