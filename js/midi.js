// Web MIDI input: listens to every connected keyboard and tracks which notes are held.
// Works in Chrome/Edge/Brave on Android and desktop. Not available on iPhone/iPad browsers.

const listeners = new Set();
export const held = new Set();
export const status = { state: 'off', devices: [], error: '' };
let access = null;

export function supported() {
  return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
}

function emit(type, note, velocity) {
  listeners.forEach((fn) => { try { fn(type, note, velocity); } catch (e) { console.error(e); } });
}

function onMessage(e) {
  const [cmd, note, vel] = e.data;
  const type = cmd & 0xf0;
  if (type === 0x90 && vel > 0) { held.add(note); emit('on', note, vel / 127); }
  else if (type === 0x80 || (type === 0x90 && vel === 0)) { held.delete(note); emit('off', note, 0); }
  else if (type === 0xb0 && (note === 123 || note === 120)) { held.clear(); emit('reset'); } // all notes off
}

function refreshDevices() {
  status.devices = [];
  access.inputs.forEach((input) => {
    input.onmidimessage = onMessage;
    status.devices.push(input.name || 'MIDI keyboard');
  });
  status.state = status.devices.length ? 'ready' : 'no-devices';
  emit('status');
}

/** Ask the browser for MIDI access (shows a permission prompt the first time). */
export async function connect() {
  if (!supported()) { status.state = 'unsupported'; emit('status'); return status; }
  if (access) { refreshDevices(); return status; }
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
    access.onstatechange = refreshDevices;
    refreshDevices();
    localStorage.setItem('worship-prep.midi', '1');
  } catch (e) {
    status.state = 'denied';
    status.error = e.message;
    emit('status');
  }
  return status;
}

/** Reconnect automatically on later visits if the user allowed MIDI before. */
export function autoConnect() {
  try { if (localStorage.getItem('worship-prep.midi') === '1') connect(); } catch { /* ignore */ }
}

/** Subscribe to MIDI events: fn(type, note, velocity) with type 'on' | 'off' | 'reset' | 'status'. Returns unsubscribe. */
export function listen(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** For testing without a keyboard (and for the on-screen keyboard to share the same path). */
export function simulate(type, note, vel = 0.8) {
  if (type === 'on') { held.add(note); emit('on', note, vel); } else { held.delete(note); emit('off', note, 0); }
}

export function statusText() {
  switch (status.state) {
    case 'ready': return `🎹 ${status.devices.join(', ')}`;
    case 'no-devices': return 'MIDI allowed. Plug in your keyboard (USB/OTG or Bluetooth)';
    case 'denied': return 'MIDI blocked. Allow it in the browser’s site settings';
    case 'unsupported': return 'This browser has no MIDI. Use Chrome or Brave on Android or PC';
    default: return 'MIDI keyboard not connected';
  }
}
