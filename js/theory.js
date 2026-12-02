// Music theory for the practice tools: MIDI notes, key-relative moves,
// Nashville labels -> chord names, and chord recognition from played notes.

import { parseKey, transposeKey, toNashville } from './chords.js';

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

export const pc = (midi) => ((midi % 12) + 12) % 12;
export const mod12 = pc;

// C major / A minor have no sharps or flats; black keys there are usually written Db Eb F# Ab Bb.
const NEUTRAL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export function namesFor(key) {
  if (key === 'C' || key === 'Am') return NEUTRAL;
  return FLAT_KEYS.has(key) ? FLATS : SHARPS;
}

/** "C4"-style name for a MIDI note, spelled to suit the key. */
export function noteName(midi, key = 'C', withOctave = false) {
  const n = namesFor(key)[pc(midi)];
  return withOctave ? n + (Math.floor(midi / 12) - 1) : n;
}

export function isMinorKey(key) {
  const k = parseKey(key);
  return !!(k && k.minor);
}

/** Keys of the same type (major/minor) as `key`. */
export function keysLike(key) {
  return isMinorKey(key) ? MINOR_KEYS : MAJOR_KEYS;
}

/** Next key around the circle of fourths (C, F, Bb, Eb …), the usual "all 12 keys" order. */
export function nextInCircle(key, dir = 1) {
  return transposeKey(key, dir > 0 ? 5 : -5);
}

/** Circle-of-fourths order starting from key. */
export function circleFrom(key) {
  const out = [key];
  for (let i = 1; i < 12; i++) out.push(nextInCircle(out[i - 1]));
  return out;
}

/**
 * MIDI note of the key's tonic used as "offset 0" for moves.
 * Keeps every key within roughly F#3..F4 so voicings stay in a comfortable range.
 */
export function tonicMidi(key) {
  const k = parseKey(key);
  const t = k ? k.tonic : 0;
  return t <= 5 ? 60 + t : 48 + t;
}

/** Absolute MIDI notes for a move step in a key. */
export function stepNotes(step, key) {
  const base = tonicMidi(key);
  return step.n.map((o) => base + o);
}

/** Convert absolute MIDI notes played in `key` into key-relative offsets. */
export function toOffsets(midis, key) {
  const base = tonicMidi(key);
  return [...midis].sort((a, b) => a - b).map((m) => m - base);
}

// ---- Nashville label -> chord name ----
const DEGREE_SEMIS = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };

function cleanQuality(q) {
  const t = q.trim();
  return /^\(.*\)$/.test(t) ? t.slice(1, -1) : t;
}

/**
 * "5(13)" in C -> "G13"; "b7(9)" in C -> "Bb9"; "4/6" in G -> "C/E"; "#4dim7" in C -> "F#dim7".
 * Quality written straight after the degree, digits wrapped in brackets: 2m9, 5(7b9), 1maj7.
 */
export function labelToChord(label, key) {
  const k = parseKey(key);
  if (!label || !k) return label || '';
  const m = /^([b#]?)([1-7])(.*?)(?:\/([b#]?)([1-7]))?$/.exec(label.trim());
  if (!m) return label;
  const [, acc, deg, q, bAcc, bDeg] = m;
  const keyNames = namesFor(key);
  const pick = (a) => (a === 'b' ? FLATS : a === '#' ? SHARPS : keyNames);
  // Degrees are always counted on the major scale of the tonic (so in a minor key, the relative major chord is "b3").
  const scale = DEGREE_SEMIS;
  const semi = (d, a) => scale[d] + (a === 'b' ? -1 : a === '#' ? 1 : 0);
  const nameOf = (semis, a) => {
    const n = pc(semis);
    // Only use the accidental hint for black keys, and only if the key itself doesn't settle it.
    return keyNames[n].length > 1 && a ? pick(a)[n] : keyNames[n];
  };
  let out = nameOf(k.tonic + semi(deg, acc), acc) + cleanQuality(q);
  if (bDeg) out += '/' + nameOf(k.tonic + semi(bDeg, bAcc), bAcc);
  return out;
}

// ---- Chord recognition ----
// Interval templates (semitones above the root). Order = preference when two fit equally.
const TEMPLATES = [
  ['', [0, 4, 7]], ['m', [0, 3, 7]], ['5', [0, 7]],
  ['7', [0, 4, 7, 10]], ['maj7', [0, 4, 7, 11]], ['m7', [0, 3, 7, 10]],
  ['6', [0, 4, 7, 9]], ['m6', [0, 3, 7, 9]], ['m7b5', [0, 3, 6, 10]], ['dim7', [0, 3, 6, 9]],
  ['dim', [0, 3, 6]], ['aug', [0, 4, 8]], ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]],
  ['7sus4', [0, 5, 7, 10]], ['9sus4', [0, 2, 5, 7, 10]], ['add9', [0, 2, 4, 7]], ['madd9', [0, 2, 3, 7]],
  ['9', [0, 2, 4, 7, 10]], ['maj9', [0, 2, 4, 7, 11]], ['m9', [0, 2, 3, 7, 10]], ['mMaj7', [0, 3, 7, 11]],
  ['6/9', [0, 2, 4, 7, 9]], ['m6/9', [0, 2, 3, 7, 9]], ['11', [0, 2, 5, 7, 10]], ['m11', [0, 2, 3, 5, 7, 10]], ['m11', [0, 3, 5, 7, 10]],
  ['13', [0, 2, 4, 7, 9, 10]], ['13', [0, 4, 7, 9, 10]], ['maj13', [0, 2, 4, 7, 9, 11]], ['m13', [0, 2, 3, 7, 9, 10]],
  ['7b9', [0, 1, 4, 7, 10]], ['7#9', [0, 3, 4, 7, 10]], ['7#11', [0, 4, 6, 7, 10]], ['9#11', [0, 2, 4, 6, 7, 10]],
  ['13#11', [0, 2, 4, 6, 7, 9, 10]], ['7b13', [0, 4, 7, 8, 10]], ['7alt', [0, 1, 3, 4, 8, 10]],
  ['maj7#11', [0, 4, 6, 7, 11]], ['maj9#11', [0, 2, 4, 6, 7, 11]], ['add11', [0, 4, 5, 7]], ['m(add11)', [0, 3, 5, 7]],
];

function sameSet(a, b) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/**
 * Name the chord formed by MIDI notes. Returns { name, root, quality, bass } or null.
 * Allows the 5th to be left out (very common in voicings) and prefers the bass note as root.
 */
export function detectChord(midis, key = 'C') {
  const notes = [...new Set(midis)].sort((a, b) => a - b);
  if (notes.length < 2) return null;
  const pcs = [...new Set(notes.map(pc))];
  if (pcs.length < 2) return null;
  const bass = pc(notes[0]);
  const names = namesFor(key);
  let best = null;
  for (let root = 0; root < 12; root++) {
    const rel = pcs.map((p) => pc(p - root));
    if (!rel.includes(0) && !(rel.length >= 3 && root !== bass)) continue; // root must be played (or be a rootless guess)
    TEMPLATES.forEach(([q, tpl], order) => {
      let fit = 0;
      if (sameSet(rel, tpl)) fit = 3;
      else if (tpl.includes(7) && sameSet(rel, tpl.filter((x) => x !== 7))) fit = 2; // no 5th
      else if (!rel.includes(0) && sameSet([0, ...rel], tpl)) fit = 1; // rootless voicing
      if (!fit) return;
      let score = fit * 10 + (root === bass ? 12 : 0) - order * 0.05 - (q.length * 0.01);
      if (!rel.includes(0)) score -= 4;
      // A "6 chord with no 5th" is almost always really a minor/major triad in inversion (Fm/Ab, not Ab6).
      if (fit === 2 && (q === '6' || q === 'm6') && rel.length === 3) score -= 10;
      if (!best || score > best.score) best = { score, root, quality: q };
    });
  }
  if (!best) return null;
  const rootless = !pcs.includes(best.root);
  const slash = !rootless && bass !== best.root ? '/' + names[bass] : '';
  const name = names[best.root] + best.quality + slash;
  return { name, root: best.root, quality: best.quality, bass, rootless };
}

/** Nashville number for a detected chord in a key, e.g. G13 in C -> "5(13)" style text "513" -> we format nicely. */
export function chordToLabel(chordName, key) {
  if (!chordName) return '';
  const num = toNashville(chordName, key); // e.g. "5" + "13" -> "513"
  // Put brackets around qualities that start with a digit so "513" reads "5(13)".
  return num.replace(/^([b#]?[1-7])(\d[^/]*)/, '$1($2)');
}

/** Interval name from the key tonic, for runs and scales: 0 -> "1", 3 -> "b3", 10 -> "b7". */
const DEG_NAMES = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
export function degreeName(offset) {
  return DEG_NAMES[pc(offset)];
}
