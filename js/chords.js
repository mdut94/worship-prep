// Chord engine: parse, transpose, Nashville numbers, and chart parsing.
// Pure functions only (no DOM) so they can be unit-tested with Node.

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_INDEX = {
  C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11,
};

// Keys that are conventionally written with flats.
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

export const KEYS = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm',
];

const QUALITY_RE = /^(?:maj|min|dim|aug|sus|add|alt|m|M|\d|[#b+\-()°øΔ^])*$/;
const CHORD_RE = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/;

/** Parse a chord symbol like "F#m7/C#". Returns null if it isn't a chord. */
export function parseChord(text) {
  const m = CHORD_RE.exec(text.trim());
  if (!m) return null;
  const [, root, acc, quality, bass, bassAcc] = m;
  if (!QUALITY_RE.test(quality)) return null;
  return {
    root: NOTE_INDEX[root + acc],
    quality,
    bass: bass ? NOTE_INDEX[bass + (bassAcc || '')] : null,
    flat: acc === 'b' || bassAcc === 'b',
  };
}

export function isChord(text) {
  return parseChord(text) !== null;
}

/** Parse a key like "Bbm" -> { tonic: 10, minor: true, name: "Bbm" } */
export function parseKey(key) {
  if (!key) return null;
  const m = /^([A-G])([#b]?)(m?)$/.exec(key.trim());
  if (!m) return null;
  return { tonic: NOTE_INDEX[m[1] + m[2]], minor: m[3] === 'm', name: key.trim() };
}

/** Name of the key `semitones` away from `key`, spelled the conventional way. */
export function transposeKey(key, semitones) {
  const k = parseKey(key);
  if (!k) return key;
  const idx = mod(k.tonic + semitones, 12);
  if (k.minor) {
    const minorNames = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
    return minorNames[idx];
  }
  const majorNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  return majorNames[idx];
}

function useFlats(keyName, chordHadFlat) {
  if (keyName && parseKey(keyName)) return FLAT_KEYS.has(keyName);
  return chordHadFlat;
}

/** Transpose one chord symbol. `targetKey` decides sharp vs flat spelling. */
export function transposeChord(text, semitones, targetKey) {
  const c = parseChord(text);
  if (!c) return text;
  const names = useFlats(targetKey, c.flat) ? FLATS : SHARPS;
  let out = names[mod(c.root + semitones, 12)] + c.quality;
  if (c.bass !== null) out += '/' + names[mod(c.bass + semitones, 12)];
  return out;
}

const DEGREES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];

/** Nashville number for a chord relative to a key, e.g. ("D/F#", "G") -> "5/7". */
export function toNashville(text, key) {
  const c = parseChord(text);
  const k = parseKey(key);
  if (!c || !k) return text;
  let out = DEGREES[mod(c.root - k.tonic, 12)] + c.quality;
  if (c.bass !== null) out += '/' + DEGREES[mod(c.bass - k.tonic, 12)];
  return out;
}

/** Semitone distance from key a to key b (shortest way, -5..+6). */
export function keyDistance(from, to) {
  const a = parseKey(from);
  const b = parseKey(to);
  if (!a || !b) return 0;
  let d = mod(b.tonic - a.tonic, 12);
  if (d > 6) d -= 12;
  return d;
}

// ---------- Chart parsing ----------
// Supported syntax:
//   # Verse 1              -> section heading
//   {comment: Build up}    -> note line (also {c: ...})
//   [G]Lyrics [D/F#]here   -> chords above lyrics
//   | G  D/F# | Em  C |    -> chord-only line (bars, x4 etc. allowed)
//   anything else          -> plain lyric line

const BAR_TOKEN_RE = /^(\||\|\||:\|\||\|\|:|\/|-|%|x\d+|\(x\d+\)|\.+|N\.?C\.?)$/i;

function isChordOnlyLine(line) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  let chords = 0;
  for (const t of tokens) {
    if (BAR_TOKEN_RE.test(t)) continue;
    if (isChord(t)) { chords++; continue; }
    return false;
  }
  return chords > 0;
}

/**
 * Parse chart text into lines.
 * Each line: {type:'heading'|'comment'|'blank'|'lyrics'|'chords', ...}
 *  - lyrics: segments: [{chord|null, text}]
 *  - chords: tokens: [{chord: bool, text}]
 */
export function parseChart(text) {
  const lines = (text || '').replace(/\r\n?/g, '\n').split('\n');
  return lines.map((raw) => {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) return { type: 'blank' };
    const h = /^\s*#\s*(.+)$/.exec(line);
    if (h) return { type: 'heading', text: h[1].trim() };
    const d = /^\s*\{\s*(c|comment|ci|soc|eoc|start_of_chorus|end_of_chorus|title|t|key)\s*:?\s*(.*?)\s*\}\s*$/i.exec(line);
    if (d) {
      const name = d[1].toLowerCase();
      if (name === 'soc' || name === 'start_of_chorus') return { type: 'heading', text: d[2] || 'Chorus' };
      if (name === 'eoc' || name === 'end_of_chorus') return { type: 'blank' };
      return { type: 'comment', text: d[2] };
    }
    if (line.includes('[')) {
      const segments = [];
      const re = /\[([^\]]*)\]/g;
      let last = 0;
      let pendingChord = null;
      let m;
      while ((m = re.exec(line))) {
        const before = line.slice(last, m.index);
        if (before || pendingChord !== null) segments.push({ chord: pendingChord, text: before });
        pendingChord = m[1].trim();
        last = re.lastIndex;
      }
      segments.push({ chord: pendingChord, text: line.slice(last) });
      return { type: 'lyrics', segments: segments.filter((s) => s.chord !== null || s.text) };
    }
    if (isChordOnlyLine(line)) {
      return {
        type: 'chords',
        tokens: line.trim().split(/(\s+)/).filter(Boolean).map((t) => ({ chord: isChord(t), text: t })),
      };
    }
    return { type: 'lyrics', segments: [{ chord: null, text: line }] };
  });
}

/** Map every chord in a parsed chart through fn. Returns a new chart. */
export function mapChartChords(chart, fn) {
  return chart.map((l) => {
    if (l.type === 'lyrics') {
      return { ...l, segments: l.segments.map((s) => ({ ...s, chord: s.chord ? mapChordSymbol(s.chord, fn) : s.chord })) };
    }
    if (l.type === 'chords') {
      return { ...l, tokens: l.tokens.map((t) => (t.chord ? { ...t, text: fn(t.text) } : t)) };
    }
    return l;
  });
}

// A bracket may hold several chords, e.g. [G  D/F#] or [Em7 - D]
function mapChordSymbol(symbol, fn) {
  return symbol.split(/(\s+)/).map((p) => (isChord(p) ? fn(p) : p)).join('');
}

/** Transpose raw chart text (used for "save in this key"). */
export function transposeChartText(text, semitones, targetKey) {
  return (text || '').split('\n').map((line) => {
    if (/^\s*(#|\{)/.test(line)) return line;
    if (line.includes('[')) {
      return line.replace(/\[([^\]]*)\]/g, (_, c) => '[' + mapChordSymbol(c, (x) => transposeChord(x, semitones, targetKey)) + ']');
    }
    if (isChordOnlyLine(line)) {
      return line.split(/(\s+)/).map((t) => (isChord(t) ? transposeChord(t, semitones, targetKey) : t)).join('');
    }
    return line;
  }).join('\n');
}

/** Guess the key of a chart from its chords (first + last chord heuristic + frequency). */
export function guessKey(text) {
  const chords = [];
  for (const l of parseChart(text)) {
    if (l.type === 'lyrics') l.segments.forEach((s) => s.chord && s.chord.split(/\s+/).forEach((c) => isChord(c) && chords.push(c)));
    if (l.type === 'chords') l.tokens.forEach((t) => t.chord && chords.push(t.text));
  }
  if (!chords.length) return '';
  let best = '';
  let bestScore = -1;
  for (const key of KEYS) {
    const k = parseKey(key);
    // Diatonic scale degrees (major or natural minor), with expected chord qualities.
    const major = [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm']];
    const minor = [[0, 'm'], [3, ''], [5, 'm'], [7, 'm'], [7, ''], [8, ''], [10, '']];
    const scale = k.minor ? minor : major;
    let score = 0;
    chords.forEach((sym, i) => {
      const c = parseChord(sym);
      const deg = mod(c.root - k.tonic, 12);
      const isMinor = /^m(?!aj)/.test(c.quality);
      if (scale.some(([d, q]) => d === deg && (q === 'm') === isMinor)) score += 1;
      if (deg === 0 && (k.minor === isMinor)) score += (i === 0 || i === chords.length - 1) ? 2 : 0.5;
    });
    if (score > bestScore) { bestScore = score; best = key; }
  }
  return best;
}

export function youtubeId(url) {
  if (!url) return null;
  const s = url.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/.exec(s);
  return m ? m[1] : null;
}

function mod(n, m) {
  return ((n % m) + m) % m;
}
