import assert from 'node:assert/strict';
import * as T from '../js/theory.js';
const t = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (e) { console.log('FAIL', name, e.message); process.exitCode = 1; } };
const C4 = 60;
t('detect triads', () => { assert.equal(T.detectChord([60,64,67]).name, 'C'); assert.equal(T.detectChord([57,60,64]).name, 'Am'); assert.equal(T.detectChord([64,67,72]).name, 'C/E'); });
t('detect 7ths', () => { assert.equal(T.detectChord([62,65,69,72]).name, 'Dm7'); assert.equal(T.detectChord([55,59,62,65]).name, 'G7'); assert.equal(T.detectChord([48,64,67,71]).name, 'Cmaj7'); });
t('detect extensions', () => { assert.equal(T.detectChord([50,57,65,69,72,76]).name, 'Dm9'); assert.equal(T.detectChord([43,53,59,64,69]).name, 'G13'); assert.equal(T.detectChord([48,55,64,67,71,74]).name, 'Cmaj9'); });
t('detect no-5th + dim + sus', () => { assert.equal(T.detectChord([48,58,64]).name, 'C7'); assert.equal(T.detectChord([54,57,60,63]).name, 'F#dim7'); assert.equal(T.detectChord([43,65,69,72]).name, 'G9sus4'); });
t('flat spelling in flat keys', () => { assert.equal(T.detectChord([58,62,65], 'F').name, 'Bb'); assert.equal(T.detectChord([58,62,65], 'D').name, 'A#'); });
t('labelToChord', () => {
  assert.equal(T.labelToChord('5(13)', 'C'), 'G13'); assert.equal(T.labelToChord('2m9', 'Eb'), 'Fm9');
  assert.equal(T.labelToChord('b7(9)', 'C'), 'Bb9'); assert.equal(T.labelToChord('4/6', 'G'), 'C/E');
  assert.equal(T.labelToChord('#4dim7', 'C'), 'F#dim7'); assert.equal(T.labelToChord('b3', 'Cm'), 'Eb'); assert.equal(T.labelToChord('1m9', 'Am'), 'Am9');
});
t('chordToLabel round trip', () => { assert.equal(T.chordToLabel('G13', 'C'), '5(13)'); assert.equal(T.chordToLabel('Dm9', 'C'), '2m9'); assert.equal(T.chordToLabel('Bb9', 'C'), 'b7(9)'); assert.equal(T.chordToLabel('C/E', 'G'), '4/6'); });
t('tonic range + offsets', () => { assert.equal(T.tonicMidi('C'), 60); assert.equal(T.tonicMidi('G'), 55); assert.equal(T.tonicMidi('F'), 65); assert.deepEqual(T.toOffsets([67,55], 'G'), [0,12]); assert.deepEqual(T.stepNotes({n:[-12,4,7]}, 'D'), [50,66,69]); });
t('circle of fourths', () => { assert.deepEqual(T.circleFrom('C').slice(0,5), ['C','F','Bb','Eb','Ab']); assert.equal(new Set(T.circleFrom('G')).size, 12); assert.equal(T.nextInCircle('Am'), 'Dm'); });

import { BUILT_IN } from '../js/moves.js';
t('built-in chord labels match their notes', () => {
  const bad = [];
  for (const m of BUILT_IN) for (const s of m.steps) {
    if (s.n.length < 2 || !s.l) continue;
    const want = T.labelToChord(s.l, m.key);
    const got = T.detectChord(T.stepNotes(s, m.key), m.key);
    const PC = {C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11};
    const root = (x) => PC[x.split('/')[0].match(/^[A-G][#b]?/)[0]];
    if (!got || root(got.name) !== root(want)) bad.push(`${m.name}: ${s.l}=${want} but notes say ${got && got.name}`);
  }
  assert.deepEqual(bad, []);
});
