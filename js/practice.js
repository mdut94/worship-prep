// Practice tab: moves library, practise-in-all-keys with MIDI checking,
// move recorder, chord finder, transcription board, practice timer and log.

import * as store from './store.js';
import { KEYS } from './chords.js';
import {
  keysLike, circleFrom, nextInCircle, stepNotes, toOffsets, labelToChord, detectChord,
  chordToLabel, noteName, degreeName, pc, tonicMidi,
} from './theory.js';
import { BUILT_IN, CATEGORIES } from './moves.js';
import { Keyboard, playNotes, stopAll } from './piano.js';
import * as midi from './midi.js';
import { app, esc, $, $$, go, prefs, keyOptions, header, tabs, onLeave, todayStr } from './ui.js';

// ---------- data helpers ----------
export function allMoves() { return [...BUILT_IN, ...store.userMoves()]; }
export function getMove(id) { return BUILT_IN.find((m) => m.id === id) || store.getUserMove(id); }
const catLabel = (id) => (CATEGORIES.find((c) => c.id === id) || { label: id }).label;
const isChordStep = (s) => s.n.length > 1;

export const STAGES = [
  { id: 'listening', label: 'Listening' },
  { id: 'chords', label: 'Chords' },
  { id: 'voicings', label: 'Voicings' },
  { id: 'learned', label: 'Learned' },
  { id: 'allkeys', label: 'All keys' },
];

/** Display name of a step in a key: chord name for chords, note name + degree for single notes. */
function stepName(step, key) {
  if (isChordStep(step)) {
    if (step.l) return labelToChord(step.l, key);
    const d = detectChord(stepNotes(step, key), key);
    return d ? d.name : stepNotes(step, key).map((m) => noteName(m, key)).join(' ');
  }
  return noteName(stepNotes(step, key)[0], key);
}
function stepSub(step) {
  return isChordStep(step) ? (step.l || '') : degreeName(step.n[0]);
}

// ---------- MIDI status bar ----------
function midiBar() {
  return `<div class="midibar ${midi.status.state === 'ready' ? 'on' : ''}">
    <span id="midistatus">${esc(midi.statusText())}</span>
    ${midi.status.state === 'ready' ? '' : '<button class="btn small" id="midiconnect">Connect</button>'}
  </div>`;
}
function bindMidiBar(onChange) {
  const refresh = () => {
    const bar = $('.midibar');
    if (!bar) return;
    bar.outerHTML = midiBar();
    bindButton();
    if (onChange) onChange();
  };
  const bindButton = () => {
    const b = $('#midiconnect');
    if (b) b.addEventListener('click', () => midi.connect());
  };
  bindButton();
  const off = midi.listen((type) => { if (type === 'status') refresh(); });
  onLeave(off);
}

// ---------- practice timer (persists across screens) ----------
let timerTick = null;
export function timerRunning() { return !!prefs.get('timer', null); }
export function startTimer(label, ref = {}) {
  prefs.set('timer', { start: Date.now(), label, ...ref });
  drawTimerChip();
}
export async function stopTimer() {
  const t = prefs.get('timer', null);
  if (!t) return;
  const minutes = Math.max(1, Math.round((Date.now() - t.start) / 60000));
  const note = window.prompt(`Log ${minutes} min of practice on “${t.label}”.\nAny notes? (what improved, what to fix)`, '');
  prefs.set('timer', null);
  if (note !== null) {
    store.addLog({ start: t.start, date: todayStr(new Date(t.start)), minutes, label: t.label, songId: t.songId || '', moveId: t.moveId || '', note });
  }
  drawTimerChip();
  if (location.hash.startsWith('#/practice') || location.hash.startsWith('#/log')) window.dispatchEvent(new HashChangeEvent('hashchange'));
}
function drawTimerChip() {
  let chip = document.getElementById('timerchip');
  const t = prefs.get('timer', null);
  clearInterval(timerTick);
  if (!t) { if (chip) chip.remove(); return; }
  if (!chip) {
    chip = document.createElement('div');
    chip.id = 'timerchip';
    document.body.appendChild(chip);
  }
  const draw = () => {
    const s = Math.floor((Date.now() - t.start) / 1000);
    const hh = Math.floor(s / 3600);
    const mm = String(Math.floor((s % 3600) / 60)).padStart(hh ? 2 : 1, '0');
    const ss = String(s % 60).padStart(2, '0');
    chip.innerHTML = `<span>⏱ ${hh ? hh + ':' : ''}${mm}:${ss}</span><b>${esc(t.label)}</b><button class="btn small primary">Stop</button>`;
    chip.querySelector('button').onclick = stopTimer;
  };
  draw();
  timerTick = setInterval(draw, 1000);
}
export function timerButton(label, ref) {
  return `<button class="btn" data-timer="${esc(label)}" data-ref='${esc(JSON.stringify(ref || {}))}'>⏱ ${timerRunning() ? 'Stop & log' : 'Start practice'}</button>`;
}
function bindTimerButtons() {
  $$('[data-timer]').forEach((b) => b.addEventListener('click', async () => {
    if (timerRunning()) await stopTimer();
    else startTimer(b.dataset.timer, JSON.parse(b.dataset.ref || '{}'));
    $$('[data-timer]').forEach((x) => { x.textContent = '⏱ ' + (timerRunning() ? 'Stop & log' : 'Start practice'); });
  }));
}

// ---------- stats ----------
function stats() {
  const entries = store.log();
  const days = new Set(entries.map((e) => e.date));
  let streak = 0;
  const d = new Date();
  if (!days.has(todayStr(d))) d.setDate(d.getDate() - 1); // streak still alive until tonight
  while (days.has(todayStr(d))) { streak++; d.setDate(d.getDate() - 1); }
  const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 6);
  const weekStr = todayStr(weekAgo);
  const week = entries.filter((e) => e.date >= weekStr).reduce((a, e) => a + (e.minutes || 0), 0);
  const total = entries.reduce((a, e) => a + (e.minutes || 0), 0);
  const keys = allMoves().reduce((a, m) => a + Object.keys(store.progress(m.id).keys).length, 0);
  return { streak, week, total, keys };
}
const fmtMins = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

// ---------- Practice home ----------
function renderHome() {
  const s = stats();
  const recent = allMoves().filter((m) => store.progress(m.id).last)
    .sort((a, b) => store.progress(b.id).last - store.progress(a.id).last).slice(0, 3);
  const inProgress = store.songs().filter((x) => x.stage && x.stage !== 'allkeys').slice(0, 4);
  app.innerHTML = `
    ${header('Practice')}
    <main>
      ${midiBar()}
      <div class="stats">
        <div><b>${s.streak}</b><small>day streak</small></div>
        <div><b>${fmtMins(s.week)}</b><small>last 7 days</small></div>
        <div><b>${fmtMins(s.total)}</b><small>total</small></div>
        <div><b>${s.keys}</b><small>keys mastered</small></div>
      </div>
      <div class="row">${timerButton('General practice', {})}<a class="btn" href="#/log">Practice log</a></div>
      <div class="tiles">
        <a href="#/moves?cat=progression"><b>Progressions</b><small>2-5-1s, walk-ups, substitutions</small></a>
        <a href="#/moves?cat=voicing"><b>Voicings</b><small>9ths, 13ths, upper structures</small></a>
        <a href="#/moves?cat=run"><b>Runs &amp; licks</b><small>fills, enclosures, patterns</small></a>
        <a href="#/moves?cat=scale"><b>Scales &amp; modes</b><small>major, minor, pentatonic, blues</small></a>
        <a href="#/finder"><b>Chord finder</b><small>play a chord, see its name and number in every key</small></a>
        <a href="#/board"><b>Transcriptions</b><small>songs by stage, keys mastered</small></a>
      </div>
      ${recent.length ? `<h2 class="sub">Continue</h2><ul class="list">${recent.map((m) => moveRow(m)).join('')}</ul>` : ''}
      ${inProgress.length ? `<h2 class="sub">Songs you're transcribing</h2><ul class="list">${inProgress.map((x) => songRow(x)).join('')}</ul>` : ''}
    </main>
    ${tabs('practice')}`;
  bindMidiBar();
  bindTimerButtons();
}

function moveRow(m) {
  const n = Object.keys(store.progress(m.id).keys).length;
  return `<li><a href="#/move/${m.id}">
    <div class="grow"><b>${esc(m.name)}</b><small>${esc(catLabel(m.category))}${m.builtIn ? '' : ' · yours'}</small></div>
    <span class="pill ${n ? '' : 'soft'}">${n}/12</span></a></li>`;
}
function songRow(s) {
  const n = Object.keys(s.keysMastered || {}).length;
  const st = STAGES.find((x) => x.id === s.stage);
  return `<li><a href="#/song/${s.id}">
    <div class="grow"><b>${esc(s.title)}</b><small>${st ? st.label : 'Not started'} · ${(s.moveIds || []).length} moves</small></div>
    <span class="pill ${n ? '' : 'soft'}">${n}/12</span></a></li>`;
}

// ---------- Moves library ----------
function renderMoves(_, params) {
  const cat = params.get('cat') || 'progression';
  const list = allMoves().filter((m) => m.category === cat);
  app.innerHTML = `
    ${header(catLabel(cat), { back: '#/practice', right: `<a class="btn primary" href="#/move-edit/new?cat=${cat}">+ Record</a>` })}
    <main>
      <div class="row seg">${CATEGORIES.map((c) => `<a class="btn ${c.id === cat ? 'on' : ''}" href="#/moves?cat=${c.id}">${c.label.split(' ')[0]}</a>`).join('')}</div>
      <ul class="list">${list.map((m) => moveRow(m)).join('') || '<li class="empty">Nothing here yet.</li>'}</ul>
    </main>
    ${tabs('practice')}`;
}

// ---------- Move practice ----------
function renderMove(id, params) {
  const move = getMove(id);
  if (!move) return go('#/practice');
  const keyPrefs = prefs.get('moveKeys', {});
  let key = params.get('key') || keyPrefs[id] || move.key;
  const keyList = keysLike(move.key);
  if (!keyList.includes(key)) key = move.key;
  const songsWith = store.songs().filter((s) => (s.moveIds || []).includes(move.id));
  const opts = prefs.get('checkOpts', { autoMaster: true, autoNext: true });

  app.innerHTML = `
    ${header(move.name, {
      back: `#/moves?cat=${move.category}`,
      right: move.builtIn ? `<a class="btn" href="#/move-edit/new?copy=${move.id}">Copy</a>` : `<a class="btn" href="#/move-edit/${move.id}">Edit</a>`,
    })}
    <main class="movepage">
      ${midiBar()}
      <section class="panel">
        <div class="row">
          <button class="btn" id="kprev" aria-label="Previous key">◀</button>
          <select id="mkey">${keyOptions(key, { keys: keyList })}</select>
          <button class="btn" id="knext" aria-label="Next key (circle of 4ths)">▶</button>
          <button class="btn" id="kunl">Next to learn</button>
        </div>
        <div class="keygrid" id="keygrid"></div>
        <small class="muted">Tap a key above to mark it learned. Order follows the circle of 4ths.</small>
      </section>

      <div class="steps" id="steps"></div>
      <div id="kb"></div>

      <section class="panel">
        <div class="row">
          <button class="btn primary big" id="play">▶ Play</button>
          <button class="btn" id="sprev">‹</button>
          <button class="btn" id="snext">›</button>
          <label class="toggle"><input type="checkbox" id="loop"> Loop</label>
          <span class="spacer"></span>
          <input id="bpm" type="number" min="30" max="240" value="${esc(move.bpm || 72)}" aria-label="Tempo"> <small class="muted">bpm</small>
        </div>
      </section>

      <section class="panel check">
        <div class="row">
          <button class="btn" id="check">🎹 Check me</button>
          <span id="checkmsg" class="grow muted">Play each ${move.steps.some(isChordStep) ? 'chord' : 'note'} on your keyboard. The app moves on when it's right.</span>
        </div>
        <div class="row">
          <label class="toggle"><input type="checkbox" id="automaster" ${opts.autoMaster ? 'checked' : ''}> Mark key learned after a clean run</label>
          <label class="toggle"><input type="checkbox" id="autonext" ${opts.autoNext ? 'checked' : ''}> Then go to the next key</label>
        </div>
      </section>

      ${move.description ? `<p class="muted">${esc(move.description)}</p>` : ''}
      ${songsWith.length ? `<h2 class="sub">Found in</h2><ul class="list compact">${songsWith.map((s) => `<li><a href="#/song/${s.id}"><span class="grow">${esc(s.title)}</span></a></li>`).join('')}</ul>` : ''}
      <div class="row">${timerButton(move.name, { moveId: move.id })}</div>
    </main>`;

  bindMidiBar();
  bindTimerButtons();
  store.touchMove(move.id);

  const kb = new Keyboard($('#kb'), { onPress: (m) => { playNotes([m], 0, 0.8); feed('on', m); setTimeout(() => feed('off', m), 250); } });
  let cur = 0;
  let playing = false;
  let timers = [];
  let checking = false;
  let mistakes = 0;

  const notesOf = (i) => stepNotes(move.steps[i], key);
  const allNotes = () => move.steps.flatMap((s) => stepNotes(s, key));

  function drawKeys() {
    const p = store.progress(move.id).keys;
    $('#keygrid').innerHTML = circleFrom(move.key).map((k) =>
      `<button class="kchip ${p[k] ? 'done' : ''} ${k === key ? 'cur' : ''}" data-k="${k}">${k}</button>`).join('');
    $$('#keygrid [data-k]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k;
      store.setKeyMastered(move.id, k, !store.progress(move.id).keys[k]);
      drawKeys();
    }));
  }
  function drawSteps() {
    $('#steps').innerHTML = move.steps.map((s, i) => `<button class="step ${i === cur ? 'cur' : ''}" data-i="${i}">
      <b>${esc(stepName(s, key))}</b><small>${esc(stepSub(s))}</small></button>`).join('');
    $$('#steps [data-i]').forEach((b) => b.addEventListener('click', () => {
      select(Number(b.dataset.i));
      playNotes(notesOf(cur), 0, 1.2);
    }));
  }
  function select(i) {
    cur = Math.max(0, Math.min(move.steps.length - 1, i));
    $$('#steps .step').forEach((b, j) => b.classList.toggle('cur', j === cur));
    const cs = $('#steps .cur');
    if (cs) cs.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    kb.show({ target: notesOf(cur), held: [...midi.held] });
  }
  function setKey(k) {
    stopPlay();
    key = k;
    keyPrefs[id] = k; prefs.set('moveKeys', keyPrefs);
    history.replaceState(null, '', `#/move/${id}?key=${encodeURIComponent(k)}`);
    $('#mkey').value = k;
    kb.fit(allNotes());
    drawKeys(); drawSteps(); select(0);
    if (checking) resetCheck();
  }

  // ---- playback ----
  function stopPlay() {
    playing = false;
    timers.forEach(clearTimeout); timers = [];
    stopAll();
    const pb = $('#play');
    if (pb) pb.textContent = '▶ Play';
  }
  function startPlay() {
    stopPlay();
    playing = true;
    $('#play').textContent = '■ Stop';
    const spb = 60 / (Number($('#bpm').value) || 72);
    let t = 0;
    move.steps.forEach((s, i) => {
      const dur = (s.b || 1) * spb;
      playNotes(stepNotes(s, key), t + 0.05, isChordStep(s) ? dur * 0.95 : Math.max(0.25, dur));
      timers.push(setTimeout(() => select(i), t * 1000 + 50));
      t += dur;
    });
    timers.push(setTimeout(() => { if ($('#loop').checked && playing) startPlay(); else stopPlay(); }, t * 1000 + 300));
  }
  $('#play').addEventListener('click', () => (playing ? stopPlay() : startPlay()));
  $('#sprev').addEventListener('click', () => { select(cur - 1); playNotes(notesOf(cur)); });
  $('#snext').addEventListener('click', () => { select(cur + 1); playNotes(notesOf(cur)); });
  $('#mkey').addEventListener('change', (e) => setKey(e.target.value));
  $('#knext').addEventListener('click', () => setKey(nextInCircle(key)));
  $('#kprev').addEventListener('click', () => setKey(nextInCircle(key, -1)));
  $('#kunl').addEventListener('click', () => {
    const p = store.progress(move.id).keys;
    const order = circleFrom(key).slice(1).concat(key);
    const k = order.find((x) => !p[x]);
    if (k) setKey(k); else $('#checkmsg').textContent = 'All 12 keys learned. 🎉';
  });

  // ---- MIDI checking ----
  const msg = (t, cls = '') => { const el = $('#checkmsg'); el.textContent = t; el.className = 'grow ' + cls; };
  function resetCheck() {
    mistakes = 0;
    select(0);
    msg(`Key of ${key}: play ${stepName(move.steps[0], key)}`, '');
  }
  function stepDone() {
    if (cur < move.steps.length - 1) {
      select(cur + 1);
      msg(`✓ Now ${stepName(move.steps[cur], key)}`, 'good');
      return;
    }
    const clean = mistakes === 0;
    const o = { autoMaster: $('#automaster').checked, autoNext: $('#autonext').checked };
    prefs.set('checkOpts', o);
    if (clean && o.autoMaster) { store.setKeyMastered(move.id, key, true); drawKeys(); }
    msg(clean ? `✓ Clean run in ${key}!` : `Done in ${key} with ${mistakes} slip${mistakes > 1 ? 's' : ''}. Go again for a clean run.`, clean ? 'good' : 'warn');
    setTimeout(() => {
      if (!checking || !alive) return;
      if (clean && o.autoNext) setKey(nextInCircle(key)); else resetCheck();
    }, 1400);
  }
  function feed(type, note) {
    kb.show({ held: [...midi.held] });
    if (!checking || type !== 'on') return;
    const target = notesOf(cur);
    const tpcs = new Set(target.map(pc));
    if (!tpcs.has(pc(note))) {
      mistakes++;
      msg(`✗ ${noteName(note, key)} isn't in ${stepName(move.steps[cur], key)}`, 'bad');
      return;
    }
    if (!isChordStep(move.steps[cur])) { stepDone(); return; }
    const heldPcs = new Set([...midi.held].map(pc));
    if (heldPcs.size === tpcs.size && [...tpcs].every((x) => heldPcs.has(x))) stepDone();
  }
  const offMidi = midi.listen((type, note) => { if (type === 'on' || type === 'off') feed(type, note); });
  let alive = true;
  onLeave(() => { alive = false; checking = false; offMidi(); stopPlay(); });
  $('#check').addEventListener('click', async () => {
    checking = !checking;
    $('#check').classList.toggle('on', checking);
    if (checking) {
      stopPlay();
      if (midi.status.state !== 'ready') await midi.connect();
      resetCheck();
    } else msg('Checking off.');
  });

  kb.fit(allNotes());
  drawKeys();
  drawSteps();
  select(0);
}

// ---------- Move recorder / editor ----------
function renderMoveEditor(id, params) {
  const copyOf = params.get('copy') ? getMove(params.get('copy')) : null;
  const draft = params.get('draft') ? JSON.parse(sessionStorage.getItem('wp-draft') || 'null') : null;
  const existing = id !== 'new' ? store.getUserMove(id) : null;
  if (id !== 'new' && !existing) return go('#/practice');
  const move = existing ? JSON.parse(JSON.stringify(existing))
    : copyOf ? { ...JSON.parse(JSON.stringify(copyOf)), id: store.uid(), name: copyOf.name + ' (my version)', builtIn: undefined }
      : { id: store.uid(), name: '', category: params.get('cat') || (draft ? 'voicing' : 'progression'), key: (draft && draft.key) || prefs.get('recKey', 'C'), bpm: 72, description: '', steps: (draft && draft.steps) || [] };
  delete move.builtIn;
  const selected = new Set();

  app.innerHTML = `
    ${header(existing ? 'Edit move' : 'Record a move', { back: existing ? `#/move/${move.id}` : `#/moves?cat=${move.category}` })}
    <main>
      <form id="mform" class="form">
        <label>Name<input name="name" required placeholder="e.g. Intro turnaround from 'Song title'" value="${esc(move.name)}"></label>
        <div class="grid3">
          <label>Type<select name="category">${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === move.category ? 'selected' : ''}>${c.label}</option>`).join('')}</select></label>
          <label>Key you're playing in<select name="key">${keyOptions(move.key)}</select></label>
          <label>BPM<input name="bpm" type="number" min="30" max="240" value="${esc(move.bpm)}"></label>
        </div>
      </form>
      ${midiBar()}
      <section class="panel">
        <div class="row"><b id="detected" class="grow">Play or tap notes…</b></div>
        <div id="kb"></div>
        <div class="row">
          <button class="btn primary" id="addstep">+ Add step</button>
          <button class="btn" id="clearsel">Clear</button>
          <span class="spacer"></span>
          <label class="toggle"><input type="checkbox" id="rec"> Record from keyboard</label>
        </div>
        <small class="muted">Choose the key first. Chords: hold the chord, then let go and it's added as a step. Runs and scales: each note is a step. You can also tap keys on screen, then press “Add step”.</small>
      </section>
      <h2 class="sub">Steps</h2>
      <ol class="list" id="steplist"></ol>
      <div class="row"><button class="btn" id="playall">▶ Play it back</button></div>
      <label>Notes / where it's from<textarea id="desc" rows="3">${esc(move.description)}</textarea></label>
      <div class="row">
        <button class="btn primary big" id="save">Save move</button>
        <span class="spacer"></span>
        ${existing ? '<button class="btn danger" id="del">Delete</button>' : ''}
      </div>
    </main>`;
  bindMidiBar();

  const form = $('#mform');
  const key = () => form.key.value;
  const isRunType = () => ['run', 'scale'].includes(form.category.value);
  const kb = new Keyboard($('#kb'), {
    lo: 48, hi: 83,
    onPress: (m) => {
      playNotes([m], 0, 0.6);
      if (selected.has(m)) selected.delete(m); else selected.add(m);
      showCurrent();
    },
  });

  const current = () => [...new Set([...selected, ...midi.held])].sort((a, b) => a - b);
  function showCurrent() {
    const notes = current();
    kb.show({ selected: [...selected], held: [...midi.held], target: [] });
    if (!notes.length) { $('#detected').textContent = 'Play or tap notes…'; return; }
    const d = detectChord(notes, key());
    const names = notes.map((m) => noteName(m, key())).join(' ');
    $('#detected').textContent = d ? `${d.name}${d.rootless ? ' (rootless)' : ''} = ${chordToLabel(d.name, key())} in ${key()}  ·  ${names}` : names;
  }
  function addStep(notes) {
    if (!notes.length) return;
    const offs = toOffsets(notes, key());
    const step = { n: offs, b: isRunType() || notes.length === 1 ? 0.5 : 4 };
    if (notes.length > 1) {
      const d = detectChord(notes, key());
      step.l = d ? chordToLabel(d.name, key()) : '';
    }
    move.steps.push(step);
    drawSteps();
  }
  function drawSteps() {
    $('#steplist').innerHTML = move.steps.map((s, i) => `<li class="steprow">
      <b class="sname">${esc(stepName(s, key()))}</b>
      ${isChordStep(s) ? `<input class="lbl" data-l="${i}" value="${esc(s.l || '')}" placeholder="label e.g. 2m9" aria-label="Nashville label">` : `<small>${esc(degreeName(s.n[0]))}</small>`}
      <input class="beats" type="number" step="0.25" min="0.25" data-b="${i}" value="${s.b}" aria-label="Beats">
      <button class="btn icon" data-p="${i}" aria-label="Play">▶</button>
      <button class="btn icon" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button>
      <button class="btn icon" data-x="${i}" aria-label="Remove">✕</button>
    </li>`).join('') || '<li class="empty">No steps yet.</li>';
    $$('[data-l]').forEach((el) => el.addEventListener('change', () => { move.steps[el.dataset.l].l = el.value.trim(); drawSteps(); }));
    $$('[data-b]').forEach((el) => el.addEventListener('change', () => { move.steps[el.dataset.b].b = Number(el.value) || 1; }));
    $$('[data-p]').forEach((el) => el.addEventListener('click', () => playNotes(stepNotes(move.steps[el.dataset.p], key()))));
    $$('[data-up]').forEach((el) => el.addEventListener('click', () => { const i = +el.dataset.up; [move.steps[i - 1], move.steps[i]] = [move.steps[i], move.steps[i - 1]]; drawSteps(); }));
    $$('[data-x]').forEach((el) => el.addEventListener('click', () => { move.steps.splice(+el.dataset.x, 1); drawSteps(); }));
  }

  // Recording from MIDI: chords are captured when every key is released.
  let gathered = new Set();
  const offMidi = midi.listen((type, note) => {
    if (type !== 'on' && type !== 'off') return;
    showCurrent();
    if (!$('#rec').checked) return;
    if (type === 'on') {
      if (isRunType()) addStep([note]);
      else gathered.add(note);
    } else if (!isRunType() && midi.held.size === 0 && gathered.size) {
      addStep([...gathered]);
      gathered = new Set();
    }
  });
  onLeave(offMidi);

  $('#addstep').addEventListener('click', () => { addStep(current()); selected.clear(); showCurrent(); });
  $('#clearsel').addEventListener('click', () => { selected.clear(); showCurrent(); });
  $('#rec').addEventListener('change', async (e) => { if (e.target.checked && midi.status.state !== 'ready') await midi.connect(); });
  form.key.addEventListener('change', () => { prefs.set('recKey', key()); drawSteps(); showCurrent(); });
  $('#playall').addEventListener('click', () => {
    const spb = 60 / (Number(form.bpm.value) || 72);
    let t = 0;
    move.steps.forEach((s) => { const d = (s.b || 1) * spb; playNotes(stepNotes(s, key()), t + 0.05, Math.max(0.25, d * 0.95)); t += d; });
  });
  $('#save').addEventListener('click', () => {
    if (!form.name.value.trim()) { form.name.focus(); return alert('Give the move a name.'); }
    if (!move.steps.length) return alert('Add at least one step.');
    Object.assign(move, {
      name: form.name.value.trim(), category: form.category.value, key: key(),
      bpm: Number(form.bpm.value) || 72, description: $('#desc').value.trim(),
    });
    store.saveMove(move);
    sessionStorage.removeItem('wp-draft');
    go(`#/move/${move.id}`);
  });
  const del = $('#del');
  if (del) del.addEventListener('click', () => { if (confirm('Delete this move?')) { store.deleteMove(move.id); go('#/moves?cat=' + move.category); } });

  drawSteps();
  showCurrent();
}

// ---------- Chord finder ----------
function renderFinder() {
  let key = prefs.get('finderKey', 'C');
  const selected = new Set();
  app.innerHTML = `
    ${header('Chord finder', { back: '#/practice' })}
    <main>
      ${midiBar()}
      <div class="row">
        <label class="grow">Song key <select id="fkey">${keyOptions(key)}</select></label>
        <button class="btn" id="fclear">Clear</button>
      </div>
      <div class="finder"><b id="fname">Play a chord</b><span id="fnum"></span><small id="fnotes"></small></div>
      <div id="kb"></div>
      <div class="row">
        <button class="btn" id="fplay">▶ Hear it</button>
        <button class="btn" id="fsave">Save as a move</button>
      </div>
      <h2 class="sub">Same chord function in every key</h2>
      <div class="allkeys" id="fall"></div>
      <p class="muted small">Transcribing tip: loop the section on the song page, find the bass note first, then the top note, then fill in the middle.</p>
    </main>
    ${tabs('practice')}`;
  bindMidiBar();
  const kb = new Keyboard($('#kb'), {
    lo: 48, hi: 83,
    onPress: (m) => { playNotes([m], 0, 0.6); if (selected.has(m)) selected.delete(m); else selected.add(m); last = []; draw(); },
  });
  let last = [];
  let fresh = true; // true when nothing was held, so the next chord replaces the last one
  function draw() {
    const live = [...midi.held];
    const notes = [...new Set([...selected, ...live])].sort((a, b) => a - b);
    // Keep the fullest version of the chord: releasing keys one by one shouldn't shrink it.
    if (notes.length && (fresh || notes.length >= last.length)) last = notes;
    fresh = notes.length === 0;
    kb.show({ selected: [...selected], held: live, target: [] });
    const show = notes.length ? notes : last;
    const d = detectChord(show, key);
    $('#fname').textContent = d ? d.name + (d.rootless ? ' (rootless)' : '') : (show.length === 1 ? noteName(show[0], key) : show.length ? '?' : 'Play a chord');
    const label = d ? chordToLabel(d.name, key) : show.length === 1 ? degreeName(show[0] - tonicMidi(key)) : '';
    $('#fnum').textContent = label ? `${label} in ${key}` : '';
    $('#fnotes').textContent = show.map((m) => noteName(m, key, true)).join('  ');
    $('#fall').innerHTML = d && label ? keysLike(key).map((k) => `<div class="${k === key ? 'cur' : ''}"><small>${k}</small><b>${esc(labelToChord(label, k))}</b></div>`).join('') : '';
  }
  const off = midi.listen((t) => { if (t === 'on' || t === 'off') draw(); });
  onLeave(off);
  $('#fkey').addEventListener('change', (e) => { key = e.target.value; prefs.set('finderKey', key); draw(); });
  $('#fclear').addEventListener('click', () => { selected.clear(); last = []; draw(); });
  $('#fplay').addEventListener('click', () => last.length && playNotes(last));
  $('#fsave').addEventListener('click', () => {
    if (!last.length) return alert('Play or tap a chord first.');
    const d = detectChord(last, key);
    sessionStorage.setItem('wp-draft', JSON.stringify({ key, steps: [{ n: toOffsets(last, key), l: d ? chordToLabel(d.name, key) : '', b: 4 }] }));
    go('#/move-edit/new?draft=1&cat=voicing');
  });
  draw();
}

// ---------- Transcription board ----------
function renderBoard() {
  const songs = store.songs();
  const groups = [...STAGES, { id: '', label: 'Not started' }];
  app.innerHTML = `
    ${header('Transcriptions', { back: '#/practice' })}
    <main>
      <p class="muted small">Set each song's stage, keys and moves on its song page (the Transcription section).</p>
      ${groups.map((g) => {
        const rows = songs.filter((s) => (s.stage || '') === g.id);
        return rows.length ? `<h2 class="sub">${g.label} · ${rows.length}</h2><ul class="list">${rows.map(songRow).join('')}</ul>` : '';
      }).join('') || '<p class="empty">No songs yet.</p>'}
    </main>
    ${tabs('practice')}`;
}

// ---------- Practice log ----------
function renderLog() {
  const entries = store.log();
  const s = stats();
  const byDate = {};
  entries.forEach((e) => { (byDate[e.date] = byDate[e.date] || []).push(e); });
  app.innerHTML = `
    ${header('Practice log', { back: '#/practice' })}
    <main>
      <div class="stats">
        <div><b>${s.streak}</b><small>day streak</small></div>
        <div><b>${fmtMins(s.week)}</b><small>last 7 days</small></div>
        <div><b>${fmtMins(s.total)}</b><small>total</small></div>
      </div>
      <details class="panel"><summary><b>+ Add a session by hand</b></summary>
        <div class="grid2">
          <label>Date<input id="ldate" type="date" value="${todayStr()}"></label>
          <label>Minutes<input id="lmin" type="number" min="1" value="30"></label>
        </div>
        <label>What<input id="llabel" placeholder="e.g. 2-5-1 in all keys"></label>
        <label>Notes<input id="lnote"></label>
        <button class="btn primary" id="ladd">Add</button>
      </details>
      ${Object.keys(byDate).length ? Object.entries(byDate).map(([d, list]) => `
        <h2 class="sub">${esc(d)} · ${fmtMins(list.reduce((a, e) => a + e.minutes, 0))}</h2>
        <ul class="list">${list.map((e) => `<li class="logrow">
          <div class="grow"><b>${esc(e.label)} · ${e.minutes} min</b>${e.note ? `<small>${esc(e.note)}</small>` : ''}</div>
          ${e.moveId ? `<a class="btn small" href="#/move/${e.moveId}">Open</a>` : e.songId ? `<a class="btn small" href="#/song/${e.songId}">Open</a>` : ''}
          <button class="btn icon" data-del="${e.id}" aria-label="Delete">✕</button></li>`).join('')}</ul>`).join('')
        : '<p class="muted">No sessions yet. Start the timer on the Practice page, a move or a song.</p>'}
    </main>
    ${tabs('practice')}`;
  $('#ladd').addEventListener('click', () => {
    const minutes = Number($('#lmin').value);
    if (!minutes) return;
    const date = $('#ldate').value || todayStr();
    store.addLog({ start: new Date(date + 'T12:00').getTime(), date, minutes, label: $('#llabel').value.trim() || 'Practice', note: $('#lnote').value.trim() });
    renderLog();
  });
  $$('[data-del]').forEach((b) => b.addEventListener('click', () => { if (confirm('Delete this session?')) { store.deleteLog(b.dataset.del); renderLog(); } }));
}

// ---------- Transcription panel for the song page ----------
/** Returns HTML for the panel; call bind() after inserting it. */
export function transcriptionPanel(song, { getKey, setKey }) {
  const baseKey = song.key || 'C';
  const html = `
    <details class="panel transcribe" ${song.stage ? 'open' : ''}>
      <summary><b>Transcription</b> <small class="inline" id="tsum"></small></summary>
      <div class="row seg wrap" id="tstages">${STAGES.map((s) => `<button class="btn ${song.stage === s.id ? 'on' : ''}" data-stage="${s.id}">${s.label}</button>`).join('')}</div>
      <div class="row"><small class="muted grow">Keys you can play it in (tap to mark)</small><button class="btn small" id="tnext">Next key ▶</button></div>
      <div class="keygrid" id="tkeys"></div>
      <div class="row"><small class="muted grow">Moves found in this song</small></div>
      <div class="chips" id="tmoves"></div>
      <div class="row">
        <select id="taddmove"><option value="">+ Tag a move…</option>${CATEGORIES.map((c) => `<optgroup label="${c.label}">${allMoves().filter((m) => m.category === c.id).map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</optgroup>`).join('')}</select>
        <a class="btn" href="#/move-edit/new?cat=progression">Record new</a>
      </div>
      <div class="row">${timerButton(song.title, { songId: song.id })}<a class="btn" href="#/finder">Chord finder</a></div>
    </details>`;

  function bind() {
    const save = () => store.saveSong(song);
    const draw = () => {
      const mk = song.keysMastered || {};
      $('#tsum').textContent = `· ${(STAGES.find((x) => x.id === song.stage) || { label: 'not started' }).label} · ${Object.keys(mk).length}/12 keys`;
      const cur = getKey();
      $('#tkeys').innerHTML = circleFrom(keysLike(baseKey).includes(baseKey) ? baseKey : 'C').map((k) =>
        `<button class="kchip ${mk[k] ? 'done' : ''} ${k === cur ? 'cur' : ''}" data-k="${k}">${k}</button>`).join('');
      $$('#tkeys [data-k]').forEach((b) => b.addEventListener('click', () => {
        song.keysMastered = song.keysMastered || {};
        if (song.keysMastered[b.dataset.k]) delete song.keysMastered[b.dataset.k]; else song.keysMastered[b.dataset.k] = Date.now();
        if (Object.keys(song.keysMastered).length === 12) song.stage = 'allkeys';
        save(); draw(); drawStages();
      }));
      const ids = song.moveIds || [];
      $('#tmoves').innerHTML = ids.map((id) => { const m = getMove(id); return m ? `<span class="chip"><a href="#/move/${id}${cur ? '?key=' + encodeURIComponent(cur) : ''}">${esc(m.name)}</a><button data-rm="${id}" aria-label="Remove">✕</button></span>` : ''; }).join('') || '<small class="muted">None tagged yet.</small>';
      $$('#tmoves [data-rm]').forEach((b) => b.addEventListener('click', () => { song.moveIds = ids.filter((x) => x !== b.dataset.rm); save(); draw(); }));
    };
    const drawStages = () => $$('#tstages [data-stage]').forEach((b) => b.classList.toggle('on', b.dataset.stage === song.stage));
    $$('#tstages [data-stage]').forEach((b) => b.addEventListener('click', () => {
      song.stage = song.stage === b.dataset.stage ? '' : b.dataset.stage;
      save(); drawStages(); draw();
    }));
    $('#tnext').addEventListener('click', () => {
      const mk = song.keysMastered || {};
      const order = circleFrom(getKey() || baseKey).slice(1);
      const k = order.find((x) => !mk[x]) || order[0];
      setKey(k);
      draw();
    });
    $('#taddmove').addEventListener('change', (e) => {
      const id = e.target.value;
      if (!id) return;
      song.moveIds = [...new Set([...(song.moveIds || []), id])];
      e.target.value = '';
      save(); draw();
    });
    bindTimerButtons();
    return draw;
  }
  return { html, bind };
}

export const routes = {
  practice: renderHome,
  moves: renderMoves,
  move: renderMove,
  'move-edit': renderMoveEditor,
  finder: renderFinder,
  board: renderBoard,
  log: renderLog,
};

// Start-up: restore a running timer and reconnect MIDI if allowed before.
drawTimerChip();
midi.autoConnect();
export { KEYS };
