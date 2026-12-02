import * as store from './store.js';
import {
  KEYS, parseChart, mapChartChords, transposeChord, transposeKey, toNashville,
  keyDistance, guessKey, youtubeId,
} from './chords.js';
import { Metronome, TapTempo } from './metronome.js';
import { LoopPlayer, fmtTime } from './youtube.js';
import { fetchVideoInfo, splitVideoTitle } from './meta.js';

const app = document.getElementById('app');
const metronome = new Metronome();
let player = null;

// ---------- small helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = app) => root.querySelector(sel);
const $$ = (sel, root = app) => [...root.querySelectorAll(sel)];
const go = (hash) => { location.hash = hash; };

const prefs = (() => {
  const KEY = 'worship-prep.prefs';
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* ignore */ }
  return {
    get: (k, d) => (k in p ? p[k] : d),
    set: (k, v) => { p[k] = v; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ } },
  };
})();

function keyOptions(selected, { blank = false } = {}) {
  return (blank ? `<option value="">—</option>` : '') +
    KEYS.map((k) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${k}</option>`).join('');
}

function nextSunday() {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

function header(title, { back = null, right = '' } = {}) {
  return `<header class="bar">
    ${back ? `<a class="btn icon" href="${back}" aria-label="Back">‹</a>` : '<span class="logo">♪</span>'}
    <h1>${esc(title)}</h1>
    <div class="right">${right}</div>
  </header>`;
}

function tabs(active) {
  const t = (href, label, id) => `<a href="${href}" class="${active === id ? 'on' : ''}">${label}</a>`;
  return `<nav class="tabs">${t('#/', 'Songs', 'songs')}${t('#/sets', 'Setlists', 'sets')}${t('#/backup', 'Backup', 'backup')}</nav>`;
}

// ---------- router ----------
function route() {
  if (player) { player.destroy(); player = null; }
  releaseWakeLock();
  const [path, query] = location.hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(query || '');
  const parts = path.split('/').filter(Boolean);
  const view = parts[0] || '';
  if (view !== 'song') { metronome.stop(); }
  window.scrollTo(0, 0);
  if (view === '') return renderLibrary();
  if (view === 'song') return renderSong(parts[1], params);
  if (view === 'edit') return renderEditor(parts[1]);
  if (view === 'sets') return renderSetlists();
  if (view === 'set') return renderSetlist(parts[1]);
  if (view === 'backup') return renderBackup();
  if (view === 'play') return renderPlayAll(parts[1], params);
  go('#/');
}
window.addEventListener('hashchange', route);

// ---------- library ----------
function renderLibrary() {
  const q = prefs.get('search', '');
  app.innerHTML = `
    ${header('Worship Prep', { right: `<a class="btn primary" href="#/edit/new">+ Song</a>` })}
    <main>
      <input id="search" type="search" placeholder="Search title, artist, tag, key…" value="${esc(q)}" autocomplete="off">
      <ul class="list" id="songlist"></ul>
    </main>
    ${tabs('songs')}`;
  const draw = () => {
    const term = $('#search').value.trim().toLowerCase();
    prefs.set('search', term);
    const rows = store.songs().filter((s) =>
      !term || [s.title, s.artist, s.tags, s.key].join(' ').toLowerCase().includes(term));
    $('#songlist').innerHTML = rows.length ? rows.map((s) => `
      <li><a href="#/song/${s.id}">
        <div class="grow"><b>${esc(s.title)}</b><small>${esc(s.artist || '')}</small></div>
        <span class="pill">${esc(s.key || '?')}</span>
        <span class="pill soft">${s.bpm ? esc(s.bpm) + ' bpm' : '—'}</span>
      </a></li>`).join('')
      : `<li class="empty">${term ? 'No matches.' : 'No songs yet. Tap “+ Song”.'}</li>`;
  };
  $('#search').addEventListener('input', draw);
  draw();
}

// ---------- chart HTML (shared by song view and play-all) ----------
function chartHtml(song, key, mode) {
  const shift = key && song.key ? keyDistance(song.key, key) : 0;
  let chart = parseChart(song.chart);
  if (shift) chart = mapChartChords(chart, (c) => transposeChord(c, shift, key));
  if (mode === 'numbers' && key) chart = mapChartChords(chart, (c) => toNashville(c, key));
  const hide = mode === 'lyrics';
  return chart.map((l) => {
    switch (l.type) {
      case 'blank': return '<div class="blank"></div>';
      case 'heading': return `<h3>${esc(l.text)}</h3>`;
      case 'comment': return `<div class="comment">${esc(l.text)}</div>`;
      case 'chords': return hide ? '' : `<div class="chordline">${l.tokens.map((t) => t.chord ? `<b>${esc(t.text)}</b>` : esc(t.text)).join('')}</div>`;
      default: {
        const hasChords = l.segments.some((sg) => sg.chord);
        if (!hasChords || hide) return `<div class="ly">${esc(l.segments.map((sg) => sg.text).join('')) || '&nbsp;'}</div>`;
        return `<div class="line">${l.segments.map((sg) => `<span class="seg"><span class="ch">${esc(sg.chord || '')}</span><span class="lt">${esc(sg.text) || '&nbsp;'}</span></span>`).join('')}</div>`;
      }
    }
  }).join('') || '<p class="muted">No chart yet. Tap Edit to add chords and lyrics.</p>';
}

// ---------- song view ----------
function renderSong(id, params) {
  const song = store.getSong(id);
  if (!song) return go('#/');
  const setId = params.get('set');
  const setlist = setId ? store.getSetlist(setId) : null;
  const idx = setlist ? Number(params.get('i') || 0) : -1;
  const item = setlist ? setlist.items[idx] : null;

  const state = {
    key: (item && item.key) || song.key || '',
    mode: prefs.get('mode', 'chords'), // chords | numbers | lyrics
    size: prefs.get('size', 17),
  };
  const vid = youtubeId(song.youtube);

  app.innerHTML = `
    ${header(song.title, {
      back: setlist ? `#/set/${setlist.id}` : '#/',
      right: `<a class="btn" href="#/edit/${song.id}">Edit</a>`,
    })}
    <main class="song">
      ${setlist ? `<div class="setnav">
        <span>${esc(setlist.name)} · ${idx + 1}/${setlist.items.length}</span>
      </div>` : ''}
      <div class="meta">
        ${song.artist ? `<span>${esc(song.artist)}</span>` : ''}
        <span class="pill">Orig ${esc(song.key || '?')}</span>
        <span class="pill soft">${esc(song.timeSig || '4/4')}</span>
        ${song.structure ? `<div class="structure">${esc(song.structure)}</div>` : ''}
      </div>

      <section class="panel controls">
        <div class="row">
          <button class="btn" data-t="-1" aria-label="Down a semitone">−</button>
          <select id="keysel" aria-label="Play in key">${keyOptions(state.key, { blank: !state.key })}</select>
          <button class="btn" data-t="1" aria-label="Up a semitone">+</button>
          <span id="shift" class="muted"></span>
          <span class="spacer"></span>
          <button class="btn" id="aminus" aria-label="Smaller text">A−</button>
          <button class="btn" id="aplus" aria-label="Bigger text">A+</button>
        </div>
        <div class="row seg" role="group" aria-label="Display">
          ${['chords', 'numbers', 'lyrics'].map((m) => `<button class="btn ${state.mode === m ? 'on' : ''}" data-mode="${m}">${{ chords: 'Chords', numbers: '1-4-5', lyrics: 'Lyrics' }[m]}</button>`).join('')}
        </div>
      </section>

      <section class="panel click">
        <div class="row">
          <button class="btn primary big" id="clickbtn">${metronome.running ? '■ Stop' : '▶ Click'}</button>
          <button class="btn" id="bpmdown">−</button>
          <input id="bpm" type="number" inputmode="numeric" min="20" max="300" value="${esc(song.bpm || 72)}">
          <button class="btn" id="bpmup">+</button>
          <button class="btn" id="tap">Tap</button>
        </div>
        <div class="beats" id="beats"></div>
      </section>

      ${vid ? `<section class="panel yt">
        <div class="ytwrap"><div id="ytplayer"></div></div>
        <div class="row">
          <button class="btn" id="back5">−5s</button>
          <button class="btn" id="fwd5">+5s</button>
          <span class="spacer"></span>
          ${[0.5, 0.75, 1].map((r) => `<button class="btn rate" data-rate="${r}">${r}×</button>`).join('')}
        </div>
        <div class="row">
          <button class="btn" id="setA">A <small id="aTime">--:--</small></button>
          <button class="btn" id="setB">B <small id="bTime">--:--</small></button>
          <button class="btn" id="loop">Loop</button>
          <button class="btn" id="clearloop">Clear</button>
        </div>
        <p class="muted small" id="yterr"></p>
      </section>` : (song.youtube ? `<p class="muted small">YouTube link not recognised: ${esc(song.youtube)}</p>` : '')}

      ${song.notes ? `<section class="panel notes">${esc(song.notes).replace(/\n/g, '<br>')}</section>` : ''}

      <article class="chart" id="chart"></article>

      ${setlist ? `<div class="row pager">
        ${idx > 0 ? `<a class="btn" href="#/song/${setlist.items[idx - 1].songId}?set=${setlist.id}&i=${idx - 1}">‹ Prev</a>` : '<span></span>'}
        <span class="spacer"></span>
        ${idx < setlist.items.length - 1 ? `<a class="btn primary" href="#/song/${setlist.items[idx + 1].songId}?set=${setlist.id}&i=${idx + 1}">Next ›</a>` : ''}
      </div>` : ''}
    </main>`;

  // --- chart rendering ---
  const drawChart = () => {
    const shift = state.key && song.key ? keyDistance(song.key, state.key) : 0;
    $('#shift').textContent = shift ? `${shift > 0 ? '+' : ''}${shift} from ${song.key}` : '';
    const hide = state.mode === 'lyrics';
    const el = $('#chart');
    el.style.fontSize = state.size + 'px';
    el.classList.toggle('nochords', hide);
    el.innerHTML = chartHtml(song, state.key, state.mode);
  };

  $$('[data-t]').forEach((b) => b.addEventListener('click', () => {
    const base = state.key || song.key;
    if (!base) return alert('Set the song key first (Edit).');
    state.key = transposeKey(base, Number(b.dataset.t));
    $('#keysel').innerHTML = keyOptions(state.key);
    saveSetKey();
    drawChart();
  }));
  $('#keysel').addEventListener('change', (e) => { state.key = e.target.value; saveSetKey(); drawChart(); });
  function saveSetKey() {
    if (setlist && item) { item.key = state.key; store.saveSetlist(setlist); }
  }
  $$('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    state.mode = b.dataset.mode; prefs.set('mode', state.mode);
    $$('[data-mode]').forEach((x) => x.classList.toggle('on', x === b));
    drawChart();
  }));
  $('#aplus').addEventListener('click', () => { state.size = Math.min(34, state.size + 1); prefs.set('size', state.size); drawChart(); });
  $('#aminus').addEventListener('click', () => { state.size = Math.max(11, state.size - 1); prefs.set('size', state.size); drawChart(); });
  drawChart();

  // --- click ---
  metronome.setTempo(song.bpm || 72);
  metronome.setTimeSig(song.timeSig);
  const beats = $('#beats');
  beats.innerHTML = Array.from({ length: metronome.beatsPerBar }, () => '<i></i>').join('');
  metronome.onBeat = (b) => $$('#beats i').forEach((dot, i) => dot.classList.toggle('on', i === b));
  const bpmInput = $('#bpm');
  const setBpm = (v) => { metronome.setTempo(v); bpmInput.value = metronome.bpm; };
  bpmInput.addEventListener('change', () => setBpm(bpmInput.value));
  $('#bpmdown').addEventListener('click', () => setBpm(metronome.bpm - 1));
  $('#bpmup').addEventListener('click', () => setBpm(metronome.bpm + 1));
  const tapper = new TapTempo();
  $('#tap').addEventListener('click', () => { const b = tapper.tap(); if (b) setBpm(b); });
  $('#clickbtn').addEventListener('click', (e) => {
    const on = metronome.toggle();
    e.target.textContent = on ? '■ Stop' : '▶ Click';
    if (!on) $$('#beats i').forEach((d) => d.classList.remove('on'));
  });

  // --- YouTube ---
  if (vid) {
    let p = null;
    const refresh = () => {
      if (!p || player !== p || !$('#aTime')) return; // view changed
      $('#aTime').textContent = fmtTime(p.loopA);
      $('#bTime').textContent = fmtTime(p.loopB);
      $('#loop').classList.toggle('on', p.looping);
      $$('.rate').forEach((b) => b.classList.toggle('on', Number(b.dataset.rate) === p.rate()));
    };
    p = player = new LoopPlayer($('#ytplayer'), vid, refresh);
    p.init().then(refresh).catch((err) => { const el = $('#yterr'); if (el && player === p) el.textContent = err.message; });
    $('#back5').addEventListener('click', () => p.nudge(-5));
    $('#fwd5').addEventListener('click', () => p.nudge(5));
    $$('.rate').forEach((b) => b.addEventListener('click', () => { p.setRate(Number(b.dataset.rate)); setTimeout(refresh, 200); }));
    $('#setA').addEventListener('click', () => p.setA());
    $('#setB').addEventListener('click', () => p.setB());
    $('#loop').addEventListener('click', () => { if (!p.toggleLoop()) refresh(); if (p.loopA === null || p.loopB === null) alert('Set A and B first: tap A at the start of the section, B at the end.'); });
    $('#clearloop').addEventListener('click', () => p.clearLoop());
  }
}

// ---------- editor ----------
function renderEditor(id) {
  const isNew = id === 'new';
  const song = isNew
    ? { id: store.uid(), title: '', artist: '', key: '', bpm: '', timeSig: '4/4', youtube: '', structure: '', tags: '', notes: '', chart: '' }
    : store.getSong(id);
  if (!song) return go('#/');

  app.innerHTML = `
    ${header(isNew ? 'New song' : 'Edit song', { back: isNew ? '#/' : `#/song/${song.id}` })}
    <main>
      <form id="form" class="form">
        <label>YouTube link
          <div class="row tight"><input name="youtube" inputmode="url" placeholder="Paste a YouTube link to fill title &amp; artist" value="${esc(song.youtube)}">
          <button type="button" class="btn" id="fill" title="Fill title and artist from YouTube">Fill</button></div>
          <small id="fillmsg"></small>
        </label>
        <label>Title<input name="title" required value="${esc(song.title)}"></label>
        <label>Artist / source<input name="artist" value="${esc(song.artist)}"></label>
        <div class="grid3">
          <label>Key
            <div class="row tight"><select name="key">${keyOptions(song.key, { blank: true })}</select>
            <button type="button" class="btn" id="guess" title="Guess from chords">Guess</button></div>
          </label>
          <label>BPM
            <div class="row tight"><input name="bpm" type="number" inputmode="numeric" min="20" max="300" value="${esc(song.bpm)}">
            <button type="button" class="btn" id="tap">Tap</button></div>
          </label>
          <label>Time<select name="timeSig">${['4/4', '3/4', '6/8', '12/8', '2/4', '5/4'].map((t) => `<option ${t === song.timeSig ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>
        <label>Structure<input name="structure" placeholder="Intro, V1, C, V2, C, Bridge, Vamp x8, End" value="${esc(song.structure)}"></label>
        <label>Tags<input name="tags" placeholder="praise, zulu, communion" value="${esc(song.tags)}"></label>
        <label>Prep notes<textarea name="notes" rows="3">${esc(song.notes)}</textarea></label>
        <label>Chord chart
          <textarea name="chart" rows="16" class="mono" spellcheck="false" placeholder="# Verse 1\n[G]Words with [D/F#]chords\n\n# Vamp\n| C  D | Em  G/B | x8">${esc(song.chart)}</textarea>
        </label>
        <details class="help"><summary>How to write a chart</summary>
          <p><code># Verse 1</code> section heading<br>
          <code>[G]Words [D/F#]here</code> chord lands on the next syllable<br>
          <code>| G  D/F# | Em  C | x4</code> chord-only bars (intros, vamps)<br>
          <code>{c: Drop to keys only}</code> cue / note</p>
          <p>Write chords in the song's original key. The song page transposes them for you.</p>
        </details>
        <div class="row">
          <button class="btn primary big" type="submit">Save</button>
          <span class="spacer"></span>
          ${isNew ? '' : '<button class="btn danger" type="button" id="del">Delete</button>'}
        </div>
      </form>
    </main>`;

  const form = $('#form');
  $('#guess').addEventListener('click', () => {
    const k = guessKey(form.chart.value);
    if (!k) return alert('Add some chords to the chart first.');
    form.key.value = k;
  });
  const tapper = new TapTempo();
  $('#tap').addEventListener('click', () => { const b = tapper.tap(); if (b) form.bpm.value = b; });

  // Auto-fill title & artist from the YouTube link.
  // Pasting fills only empty fields; the Fill button overwrites both.
  let lastLooked = '';
  const fill = async (overwrite) => {
    const url = form.youtube.value.trim();
    const msg = $('#fillmsg');
    if (!youtubeId(url)) { if (overwrite) msg.textContent = 'Paste a YouTube link first.'; return; }
    if (!overwrite && (url === lastLooked || (form.title.value && form.artist.value))) return;
    lastLooked = url;
    msg.textContent = 'Looking up video…';
    try {
      const info = await fetchVideoInfo(url);
      const { title, artist } = splitVideoTitle(info.videoTitle, info.channel);
      if (overwrite || !form.title.value.trim()) form.title.value = title;
      if (overwrite || !form.artist.value.trim()) form.artist.value = artist;
      msg.textContent = `From YouTube: “${info.videoTitle}”. Edit if it's not quite right.`;
    } catch (e) {
      msg.textContent = e.message;
    }
  };
  form.youtube.addEventListener('change', () => fill(false));
  form.youtube.addEventListener('paste', () => setTimeout(() => fill(false), 0));
  $('#fill').addEventListener('click', () => fill(true));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const saved = store.saveSong({ ...song, ...f, title: f.title.trim(), bpm: f.bpm ? Number(f.bpm) : '' });
    go(`#/song/${saved.id}`);
  });
  const del = $('#del');
  if (del) del.addEventListener('click', () => {
    if (confirm(`Delete “${song.title}”? This also removes it from setlists.`)) { store.deleteSong(song.id); go('#/'); }
  });
}

// ---------- setlists ----------
function renderSetlists() {
  const lists = store.setlists();
  app.innerHTML = `
    ${header('Setlists', { right: '<button class="btn primary" id="newset">+ Setlist</button>' })}
    <main>
      <ul class="list">${lists.length ? lists.map((l) => `
        <li><a href="#/set/${l.id}">
          <div class="grow"><b>${esc(l.name)}</b><small>${esc(l.date || '')}</small></div>
          <span class="pill soft">${l.items.length} songs</span>
        </a></li>`).join('') : '<li class="empty">No setlists yet.</li>'}
      </ul>
    </main>
    ${tabs('sets')}`;
  $('#newset').addEventListener('click', () => {
    const l = store.saveSetlist({ id: store.uid(), name: 'Sunday Service', date: nextSunday(), notes: '', items: [] });
    go(`#/set/${l.id}`);
  });
}

function renderSetlist(id) {
  const list = store.getSetlist(id);
  if (!list) return go('#/sets');
  app.innerHTML = `
    ${header(list.name, { back: '#/sets', right: list.items.length ? `<a class="btn primary" href="#/song/${list.items[0].songId}?set=${list.id}&i=0">▶ Start</a>` : '' })}
    <main>
      <div class="grid2">
        <label>Name<input id="name" value="${esc(list.name)}"></label>
        <label>Date<input id="date" type="date" value="${esc(list.date)}"></label>
      </div>
      <div class="row" id="playrow"></div>
      <p class="muted small" id="playnote"></p>
      <ol class="list setitems" id="items"></ol>
      <h2 class="sub">Add songs</h2>
      <input id="pick" type="search" placeholder="Search your songs…" autocomplete="off">
      <ul class="list compact" id="picker"></ul>
      <label>Service notes<textarea id="notes" rows="3">${esc(list.notes)}</textarea></label>
      <div class="row"><span class="spacer"></span><button class="btn danger" id="delset">Delete setlist</button></div>
    </main>`;

  const persist = () => store.saveSetlist(list);
  $('#name').addEventListener('change', (e) => { list.name = e.target.value || 'Setlist'; persist(); $('header h1').textContent = list.name; });
  $('#date').addEventListener('change', (e) => { list.date = e.target.value; persist(); });
  $('#notes').addEventListener('change', (e) => { list.notes = e.target.value; persist(); });
  $('#delset').addEventListener('click', () => { if (confirm('Delete this setlist? Songs are kept.')) { store.deleteSetlist(list.id); go('#/sets'); } });

  const drawPlayRow = () => {
    const ids = list.items.map((it) => youtubeId((store.getSong(it.songId) || {}).youtube)).filter(Boolean);
    const missing = list.items.length - ids.length;
    $('#playrow').innerHTML = ids.length ? `
      <a class="btn" href="#/play/${list.id}">▶ Play all</a>
      <a class="btn" href="${youtubePlaylistUrl(ids)}" target="_blank" rel="noopener">Open in YouTube ↗</a>` : '';
    $('#playnote').textContent = !ids.length ? (list.items.length ? 'Add YouTube links to these songs to play the set.' : '')
      : (missing ? `${missing} song${missing > 1 ? 's have' : ' has'} no YouTube link and will be skipped. ` : '')
        + 'To keep playing with the screen locked, use “Open in YouTube” in Brave.';
  };
  const drawItems = () => {
    drawPlayRow();
    $('.bar .right').innerHTML = list.items.length
      ? `<a class="btn primary" href="#/song/${list.items[0].songId}?set=${list.id}&i=0">▶ Start</a>` : '';
    $('#items').innerHTML = list.items.length ? list.items.map((it, i) => {
      const s = store.getSong(it.songId);
      if (!s) return '';
      return `<li class="setitem">
        <a class="grow" href="#/song/${s.id}?set=${list.id}&i=${i}"><b>${esc(s.title)}</b><small>${s.bpm ? esc(s.bpm) + ' bpm' : ''} ${s.key ? '· orig ' + esc(s.key) : ''}</small></a>
        <select data-key="${i}" aria-label="Key for this service">${keyOptions(it.key || s.key, { blank: !(it.key || s.key) })}</select>
        <button class="btn icon" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
        <button class="btn icon" data-down="${i}" ${i === list.items.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
        <button class="btn icon" data-rm="${i}" aria-label="Remove">✕</button>
      </li>`;
    }).join('') : '<li class="empty">Add songs below.</li>';
    $$('[data-key]').forEach((el) => el.addEventListener('change', () => { list.items[el.dataset.key].key = el.value; persist(); }));
    const move = (i, d) => { const [x] = list.items.splice(i, 1); list.items.splice(i + d, 0, x); persist(); drawItems(); };
    $$('[data-up]').forEach((b) => b.addEventListener('click', () => move(+b.dataset.up, -1)));
    $$('[data-down]').forEach((b) => b.addEventListener('click', () => move(+b.dataset.down, 1)));
    $$('[data-rm]').forEach((b) => b.addEventListener('click', () => { list.items.splice(+b.dataset.rm, 1); persist(); drawItems(); }));
  };
  const drawPicker = () => {
    const term = $('#pick').value.trim().toLowerCase();
    const rows = store.songs().filter((s) => !term || [s.title, s.artist, s.tags].join(' ').toLowerCase().includes(term)).slice(0, 30);
    $('#picker').innerHTML = rows.map((s) => `<li><button class="rowbtn" data-add="${s.id}"><span class="grow">${esc(s.title)}</span><span class="pill">${esc(s.key || '?')}</span><b>+</b></button></li>`).join('') || '<li class="empty">No songs found.</li>';
    $$('[data-add]').forEach((b) => b.addEventListener('click', () => {
      const s = store.getSong(b.dataset.add);
      list.items.push({ songId: s.id, key: s.key || '' });
      persist(); drawItems();
      b.classList.add('added'); setTimeout(() => b.classList.remove('added'), 500);
    }));
  };
  $('#pick').addEventListener('input', drawPicker);
  drawItems();
  drawPicker();
}

// ---------- play all ----------
// Plays every song in a setlist that has a YouTube link, one after another,
// showing the chart in the setlist key. Keeps the screen awake while open.
function youtubePlaylistUrl(ids) {
  // YouTube builds a temporary playlist from up to 50 video IDs.
  return 'https://www.youtube.com/watch_videos?video_ids=' + ids.slice(0, 50).join(',');
}

let wakeLock = null;
let wantWake = false;
async function requestWakeLock() {
  wantWake = true;
  try {
    if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    return !!wakeLock;
  } catch { return false; }
}
function releaseWakeLock() {
  wantWake = false;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
  // The browser drops the wake lock when you switch away; take it back when you return.
  if (wantWake && document.visibilityState === 'visible') requestWakeLock();
});

function renderPlayAll(id, params) {
  const list = store.getSetlist(id);
  if (!list) return go('#/sets');
  const queue = list.items
    .map((it) => ({ song: store.getSong(it.songId), key: it.key }))
    .filter((q) => q.song && youtubeId(q.song.youtube));
  if (!queue.length) return go(`#/set/${id}`);
  let pos = Math.min(Number(params.get('i') || 0), queue.length - 1);
  const mode = prefs.get('mode', 'chords');
  const size = prefs.get('size', 17);

  app.innerHTML = `
    ${header(list.name, { back: `#/set/${list.id}`, right: `<a class="btn" href="${youtubePlaylistUrl(queue.map((q) => youtubeId(q.song.youtube)))}" target="_blank" rel="noopener">YouTube ↗</a>` })}
    <main class="song">
      <section class="panel">
        <div class="row">
          <div class="grow"><small id="pcount"></small><b id="ptitle"></b><small id="pmeta"></small></div>
        </div>
        <div class="ytwrap"><div id="ytplayer"></div></div>
        <div class="row">
          <button class="btn" id="pprev">‹ Prev</button>
          <button class="btn primary" id="pplay">▶ Play</button>
          <button class="btn" id="pnext">Next ›</button>
          <span class="spacer"></span>
          <label class="toggle"><input type="checkbox" id="pwake" checked> Keep screen on</label>
        </div>
        <p class="muted small" id="pmsg">Plays the whole set in order. With the screen locked, YouTube pauses here; use “YouTube ↗” in Brave for that.</p>
      </section>
      <div id="upnext" class="muted small"></div>
      <article class="chart" id="chart" style="font-size:${size}px"></article>
    </main>`;

  const show = () => {
    const { song, key } = queue[pos];
    $('#pcount').textContent = `Song ${pos + 1} of ${queue.length}`;
    $('#ptitle').textContent = song.title;
    $('#pmeta').textContent = [song.artist, key && `Key ${key}`, song.bpm && `${song.bpm} bpm`].filter(Boolean).join(' · ');
    $('#upnext').textContent = queue[pos + 1] ? `Up next: ${queue[pos + 1].song.title}` : 'Last song in the set';
    $('#chart').innerHTML = chartHtml(song, key || song.key, mode);
    $('#pprev').disabled = pos === 0;
    $('#pnext').disabled = pos === queue.length - 1;
    history.replaceState(null, '', `#/play/${list.id}?i=${pos}`);
  };
  const p = player = new LoopPlayer($('#ytplayer'), youtubeId(queue[0].song.youtube), () => {
    if (player !== p || !$('#pplay')) return;
    $('#pplay').textContent = p.isPlaying() ? '❚❚ Pause' : '▶ Play';
  });
  const goTo = (i, autoplay = true) => {
    pos = i;
    show();
    p.load(youtubeId(queue[pos].song.youtube), autoplay);
    window.scrollTo(0, 0);
  };
  p.onEnded = () => {
    if (pos < queue.length - 1) goTo(pos + 1);
    else $('#pmsg').textContent = 'End of the set.';
  };
  show();
  p.init().then(() => { if (pos > 0) p.load(youtubeId(queue[pos].song.youtube), false); })
    .catch((err) => { if (player === p) $('#pmsg').textContent = err.message; });

  $('#pprev').addEventListener('click', () => pos > 0 && goTo(pos - 1));
  $('#pnext').addEventListener('click', () => pos < queue.length - 1 && goTo(pos + 1));
  $('#pplay').addEventListener('click', () => p.togglePlay());
  const wake = $('#pwake');
  const applyWake = async () => {
    if (wake.checked) {
      const ok = await requestWakeLock();
      if (!ok) { wake.checked = false; wake.disabled = true; wake.parentElement.title = 'Not supported in this browser'; }
    } else releaseWakeLock();
  };
  wake.addEventListener('change', applyWake);
  applyWake();
}

// ---------- backup ----------
function renderBackup() {
  app.innerHTML = `
    ${header('Backup & move data')}
    <main class="prose">
      <p>Your songs are stored <b>on this device only</b>. Export a backup file regularly, and use it to copy your library between phone and PC.</p>
      <div class="row"><button class="btn primary big" id="export">Export backup</button></div>
      <h2 class="sub">Import</h2>
      <p class="muted">Merge adds new songs and updates ones that are newer in the file. Replace wipes this device first.</p>
      <input type="file" id="file" accept="application/json,.json">
      <div class="row">
        <button class="btn" id="merge">Import (merge)</button>
        <button class="btn danger" id="replace">Import (replace all)</button>
      </div>
      <p id="msg" class="muted"></p>
      <p class="muted small">${store.songs().length} songs · ${store.setlists().length} setlists</p>
    </main>
    ${tabs('backup')}`;

  $('#export').addEventListener('click', async () => {
    const json = store.exportJson();
    const name = `worship-prep-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([json], name, { type: 'application/json' });
    // On phones, the share sheet lets you send the backup to WhatsApp, Drive, email…
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  const doImport = async (mode) => {
    const f = $('#file').files[0];
    if (!f) return ($('#msg').textContent = 'Choose a backup file first.');
    if (mode === 'replace' && !confirm('Replace ALL songs and setlists on this device with the file?')) return;
    try {
      const r = store.importJson(await f.text(), mode);
      $('#msg').textContent = `Imported ${r.songs} songs and ${r.setlists} setlists.`;
    } catch (e) {
      $('#msg').textContent = 'Import failed: ' + e.message;
    }
  };
  $('#merge').addEventListener('click', () => doImport('merge'));
  $('#replace').addEventListener('click', () => doImport('replace'));
}

// ---------- start ----------
route();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
