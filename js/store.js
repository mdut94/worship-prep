// Data storage: everything lives in this browser's localStorage.
// Use Export / Import (Backup screen) to move data between phone and PC.

const STORAGE_KEY = 'worship-prep.v1';

const EXAMPLE_SONG = {
  id: 'example',
  title: 'Example Song (edit or delete me)',
  artist: 'Your church',
  key: 'G',
  bpm: 72,
  timeSig: '4/4',
  youtube: '',
  structure: 'Intro, V1, C, V2, C, Bridge x2, Vamp x8, C, Outro',
  tags: 'example',
  notes: 'Write prep notes here: who leads, dynamics, cues for the band.',
  chart: [
    '# Intro',
    '| G  D/F# | Em  C | x2',
    '',
    '# Verse 1',
    '[G]Lyrics go here, [D/F#]chords sit in [Em]square brackets',
    '[C]right before the [D]syllable they [G]land on',
    '',
    '# Chorus',
    '{c: Full band, build}',
    '[C]This is a [G/B]chorus [Am7]line',
    '[C]Tap the key [D]buttons to trans[G]pose',
    '',
    '# Vamp',
    '| C  D | Em  G/B | x8',
  ].join('\n'),
};

function emptyData() {
  return { version: 1, songs: [EXAMPLE_SONG], setlists: [], moves: [], progress: {}, log: [] };
}

let data = load();

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      songs: parsed.songs || [],
      setlists: parsed.setlists || [],
      moves: parsed.moves || [],      // your own recorded moves
      progress: parsed.progress || {}, // moveId -> { keys: { C: true, … }, last }
      log: parsed.log || [],           // practice sessions
    };
  } catch {
    return emptyData();
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    alertOnce('Could not save. Storage may be full or blocked: ' + e.message);
    return false;
  }
}

let alerted = false;
function alertOnce(msg) {
  if (!alerted) { alerted = true; window.alert(msg); }
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---- Songs ----
export function songs() {
  return [...data.songs].sort((a, b) => a.title.localeCompare(b.title));
}
export function getSong(id) {
  return data.songs.find((s) => s.id === id) || null;
}
export function saveSong(song) {
  song.updatedAt = Date.now();
  const i = data.songs.findIndex((s) => s.id === song.id);
  if (i >= 0) data.songs[i] = song; else data.songs.push(song);
  save();
  return song;
}
export function deleteSong(id) {
  data.songs = data.songs.filter((s) => s.id !== id);
  data.setlists.forEach((l) => { l.items = l.items.filter((it) => it.songId !== id); });
  save();
}

// ---- Setlists ----
export function setlists() {
  return [...data.setlists].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
export function getSetlist(id) {
  return data.setlists.find((l) => l.id === id) || null;
}
export function saveSetlist(list) {
  list.updatedAt = Date.now();
  const i = data.setlists.findIndex((l) => l.id === list.id);
  if (i >= 0) data.setlists[i] = list; else data.setlists.push(list);
  save();
  return list;
}
export function deleteSetlist(id) {
  data.setlists = data.setlists.filter((l) => l.id !== id);
  save();
}

// ---- Moves (your own; built-ins live in moves.js) ----
export function userMoves() { return [...data.moves]; }
export function getUserMove(id) { return data.moves.find((m) => m.id === id) || null; }
export function saveMove(move) {
  move.updatedAt = Date.now();
  const i = data.moves.findIndex((m) => m.id === move.id);
  if (i >= 0) data.moves[i] = move; else data.moves.push(move);
  save();
  return move;
}
export function deleteMove(id) {
  data.moves = data.moves.filter((m) => m.id !== id);
  delete data.progress[id];
  data.songs.forEach((s) => { if (s.moveIds) s.moveIds = s.moveIds.filter((x) => x !== id); });
  save();
}

// ---- Progress: which keys you can play a move in ----
export function progress(moveId) {
  return data.progress[moveId] || { keys: {}, last: 0 };
}
export function setKeyMastered(moveId, key, on = true) {
  const p = data.progress[moveId] || { keys: {}, last: 0 };
  if (on) p.keys[key] = Date.now(); else delete p.keys[key];
  p.last = Date.now();
  data.progress[moveId] = p;
  save();
  return p;
}
export function touchMove(moveId) {
  const p = data.progress[moveId] || { keys: {}, last: 0 };
  p.last = Date.now();
  data.progress[moveId] = p;
  save();
}

// ---- Practice log ----
export function log() {
  return [...data.log].sort((a, b) => (b.start || 0) - (a.start || 0));
}
export function addLog(entry) {
  const e = { id: uid(), ...entry, updatedAt: Date.now() };
  data.log.push(e);
  save();
  return e;
}
export function deleteLog(id) {
  data.log = data.log.filter((e) => e.id !== id);
  save();
}

// ---- Backup ----
export function exportJson() {
  return JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2);
}
/** mode: 'merge' keeps existing items and adds/updates from the file; 'replace' wipes first. */
export function importJson(text, mode = 'merge') {
  const incoming = JSON.parse(text);
  if (!Array.isArray(incoming.songs)) throw new Error('This file has no songs list.');
  if (mode === 'replace') data = { version: 1, songs: [], setlists: [], moves: [], progress: {}, log: [] };
  const upsert = (arr, item) => {
    const i = arr.findIndex((x) => x.id === item.id);
    if (i < 0) arr.push(item);
    else if ((item.updatedAt || 0) >= (arr[i].updatedAt || 0)) arr[i] = item;
  };
  incoming.songs.forEach((s) => upsert(data.songs, s));
  (incoming.setlists || []).forEach((l) => upsert(data.setlists, l));
  (incoming.moves || []).forEach((m) => upsert(data.moves, m));
  (incoming.log || []).forEach((e) => upsert(data.log, e));
  Object.entries(incoming.progress || {}).forEach(([id, p]) => {
    const mine = data.progress[id] || { keys: {}, last: 0 };
    data.progress[id] = { keys: { ...mine.keys, ...p.keys }, last: Math.max(mine.last || 0, p.last || 0) };
  });
  save();
  return { songs: incoming.songs.length, setlists: (incoming.setlists || []).length };
}

// Ask the browser not to clear our data when space is low.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}
