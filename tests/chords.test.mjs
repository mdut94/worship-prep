import assert from 'node:assert/strict';
import * as C from '../js/chords.js';
const t = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (e) { console.log('FAIL', name, e.message); process.exitCode = 1; } };
t('parse', () => { assert.ok(C.isChord('F#m7/C#')); assert.ok(C.isChord('Gsus4')); assert.ok(C.isChord('Cadd9')); assert.ok(!C.isChord('Ago')); assert.ok(!C.isChord('Baba')); assert.ok(C.isChord('Bbmaj7')); });
t('transpose up', () => { assert.equal(C.transposeChord('G', 2, 'A'), 'A'); assert.equal(C.transposeChord('D/F#', 2, 'A'), 'E/G#'); assert.equal(C.transposeChord('Em7', 2, 'A'), 'F#m7'); });
t('flat spelling', () => { assert.equal(C.transposeChord('A', 1, 'Bb'), 'Bb'); assert.equal(C.transposeChord('E/G#', 1, 'Bb'), 'F/A'); assert.equal(C.transposeChord('C#m', -3, 'Bb'), 'Bbm'); });
t('key transpose', () => { assert.equal(C.transposeKey('G', 3), 'Bb'); assert.equal(C.transposeKey('Em', 1), 'Fm'); assert.equal(C.keyDistance('G', 'Bb'), 3); assert.equal(C.keyDistance('G', 'E'), -3); });
t('nashville', () => { assert.equal(C.toNashville('D/F#', 'G'), '5/7'); assert.equal(C.toNashville('Em7', 'G'), '6m7'); assert.equal(C.toNashville('F', 'G'), 'b7'); assert.equal(C.toNashville('Bb', 'F'), '4'); });
t('chart parse', () => {
  const ch = C.parseChart('# Verse 1\n[G]Hello [D/F#]world\n| G  D/F# | Em  C | x4\n{c: Build}\nplain words');
  assert.equal(ch[0].type, 'heading'); assert.equal(ch[1].type, 'lyrics'); assert.equal(ch[1].segments[0].chord, 'G');
  assert.equal(ch[2].type, 'chords'); assert.equal(ch[3].type, 'comment'); assert.equal(ch[4].type, 'lyrics');
});
t('chart text transpose', () => { assert.equal(C.transposeChartText('[G]Hi [D/F#]there\n| G C |\n# Chorus', 2, 'A'), '[A]Hi [E/G#]there\n| A D |\n# Chorus'); });
t('multi-chord bracket', () => { assert.equal(C.transposeChartText('[G  D/F#]la', 2, 'A'), '[A  E/G#]la'); });
t('guess key', () => { assert.equal(C.guessKey('[G]a [C]b [D]c [Em]d [G]e'), 'G'); assert.equal(C.guessKey('[Am]a [F]b [G]c [Am]d'), 'Am'); });
t('youtube id', () => { for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ','https://youtu.be/dQw4w9WgXcQ?si=x','https://youtube.com/shorts/dQw4w9WgXcQ','https://m.youtube.com/watch?feature=x&v=dQw4w9WgXcQ']) assert.equal(C.youtubeId(u), 'dQw4w9WgXcQ'); assert.equal(C.youtubeId('nope'), null); });

import { splitVideoTitle as S } from '../js/meta.js';
t('split: artist - song (official)', () => assert.deepEqual(S('Joyous Celebration - Ngiyabonga Baba (Official Video)', 'Joyous Celebration'), { title: 'Ngiyabonga Baba', artist: 'Joyous Celebration' }));
t('split: live in brackets', () => assert.deepEqual(S('Spirit Of Praise - Uyangihola [Live] ft. Someone', 'SpiritOfPraiseVEVO'), { title: 'Uyangihola', artist: 'Spirit Of Praise' }));
t('split: no separator uses channel', () => assert.deepEqual(S('Way Maker (Lyrics)', 'Sinach - Topic'), { title: 'Way Maker', artist: 'Sinach' }));
t('split: song | artist swapped', () => assert.deepEqual(S('Goodness of God | Bethel Music', 'Bethel Music'), { title: 'Goodness of God', artist: 'Bethel Music' }));
t('split: trailing noise', () => assert.deepEqual(S('Hillsong Worship - What A Beautiful Name - Live', 'Hillsong Worship'), { title: 'What A Beautiful Name', artist: 'Hillsong Worship' }));
