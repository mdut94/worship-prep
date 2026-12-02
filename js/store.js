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
  return { version: 1, songs: [EXAMPLE_SONG], setlists: [] };
}

let data = load();

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw);
    return { version: 1, songs: parsed.songs || [], setlists: parsed.setlists || [] };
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

// ---- Backup ----
export function exportJson() {
  return JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2);
}
/** mode: 'merge' keeps existing items and adds/updates from the file; 'replace' wipes first. */
export function importJson(text, mode = 'merge') {
  const incoming = JSON.parse(text);
  if (!Array.isArray(incoming.songs)) throw new Error('This file has no songs list.');
  if (mode === 'replace') data = { version: 1, songs: [], setlists: [] };
  const upsert = (arr, item) => {
    const i = arr.findIndex((x) => x.id === item.id);
    if (i < 0) arr.push(item);
    else if ((item.updatedAt || 0) >= (arr[i].updatedAt || 0)) arr[i] = item;
  };
  incoming.songs.forEach((s) => upsert(data.songs, s));
  (incoming.setlists || []).forEach((l) => upsert(data.setlists, l));
  save();
  return { songs: incoming.songs.length, setlists: (incoming.setlists || []).length };
}

// Ask the browser not to clear our data when space is low.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}
