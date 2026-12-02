// Shared UI helpers used by every screen.
import { KEYS } from './chords.js';

export const app = document.getElementById('app');

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = app) => root.querySelector(sel);
export const $$ = (sel, root = app) => [...root.querySelectorAll(sel)];
export const go = (hash) => { location.hash = hash; };

export const prefs = (() => {
  const KEY = 'worship-prep.prefs';
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* ignore */ }
  return {
    get: (k, d) => (k in p ? p[k] : d),
    set: (k, v) => { p[k] = v; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ } },
  };
})();

export function keyOptions(selected, { blank = false, keys = KEYS } = {}) {
  return (blank ? `<option value="">—</option>` : '') +
    keys.map((k) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${k}</option>`).join('');
}

export function nextSunday() {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

export function header(title, { back = null, right = '' } = {}) {
  return `<header class="bar">
    ${back ? `<a class="btn icon" href="${back}" aria-label="Back">‹</a>` : '<span class="logo">♪</span>'}
    <h1>${esc(title)}</h1>
    <div class="right">${right}</div>
  </header>`;
}

export function tabs(active) {
  const t = (href, label, id) => `<a href="${href}" class="${active === id ? 'on' : ''}">${label}</a>`;
  return `<nav class="tabs">${t('#/', 'Songs', 'songs')}${t('#/sets', 'Setlists', 'sets')}${t('#/practice', 'Practice', 'practice')}${t('#/backup', 'Backup', 'backup')}</nav>`;
}

// Screens register clean-up work (stop sounds, detach MIDI listeners) that runs when you navigate away.
const cleanups = [];
export function onLeave(fn) { cleanups.push(fn); }
export function runCleanups() {
  while (cleanups.length) { try { cleanups.pop()(); } catch { /* ignore */ } }
}

export function todayStr(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
