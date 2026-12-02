// Built-in study moves. Every note is written as semitones from the key's tonic
// (0 = tonic around middle C, -12 = an octave lower), so each move plays in any key.
// Step: { n: [offsets], l: Nashville label (chords) , b: beats }
// Chord labels: degree + quality, digits in brackets: 2m9, 5(13), b7(9), #4dim7, 4/6.

const chord = (l, lh, rh, b = 4) => ({ n: [...lh, ...rh], l, b });
const notes = (offsets, b = 0.5) => offsets.map((o) => ({ n: [o], b }));
const upDown = (sc) => [...sc, ...sc.slice(0, -1).reverse()];

export const CATEGORIES = [
  { id: 'progression', label: 'Progressions' },
  { id: 'voicing', label: 'Voicings' },
  { id: 'run', label: 'Runs & licks' },
  { id: 'scale', label: 'Scales & modes' },
];

export const BUILT_IN = [
  // ---------- progressions ----------
  {
    id: 'bi-251-major', category: 'progression', key: 'C', bpm: 70,
    name: 'Major 2-5-1 with gospel voicings',
    description: 'The most important cadence: minor 9 on 2, dominant 13 on 5, major 9 on 1. Left hand plays root + 5th or root + 7th; the right hand moves as little as possible.',
    steps: [chord('2m9', [-10, -3], [5, 9, 12, 16]), chord('5(13)', [-17, -7], [-1, 4, 9]), chord('1maj9', [-12, -5], [4, 7, 11, 14])],
  },
  {
    id: 'bi-251-minor', category: 'progression', key: 'Cm', bpm: 66,
    name: 'Minor 2-5-1',
    description: 'Half-diminished 2, altered dominant 5 (b9), minor 9 on 1. Common in slower worship ballads and minor keys.',
    steps: [chord('2m7b5', [-10, -4], [5, 8, 12]), chord('5(7b9)', [-17, -7], [-1, 5, 8]), chord('1m9', [-12, -5], [3, 7, 10, 14])],
  },
  {
    id: 'bi-36251', category: 'progression', key: 'C', bpm: 72,
    name: '3-6-2-5-1 circle progression',
    description: 'Each chord moves down a 5th to the next. 6 is played as a dominant (7b9) to pull strongly into 2. The backbone of countless gospel turnarounds.',
    steps: [
      chord('3m7', [-8, 2], [7, 11, 14], 2), chord('6(7b9)', [-15, -5], [1, 4, 10], 2),
      chord('2m9', [-10, 0], [5, 9, 16], 2), chord('5(13)', [-17, -7], [-1, 4, 9], 2), chord('1maj7', [-12, -1], [4, 7, 14], 4),
    ],
  },
  {
    id: 'bi-walkup-4', category: 'progression', key: 'C', bpm: 76,
    name: 'Walk-up to 4 with passing diminished',
    description: 'Bass walks 1-3-4-#4-5 with a diminished chord on #4, then 6m-2m-5sus home. A classic hymn and praise-break movement.',
    steps: [
      chord('1', [-12], [4, 7, 12], 2), chord('1/3', [-8], [4, 7, 12], 2), chord('4', [-7], [5, 9, 12], 2),
      chord('#4dim7', [-6], [0, 3, 9], 2), chord('1/5', [-5], [4, 7, 12], 2), chord('6m7', [-3], [4, 7, 12], 2),
      chord('2m7', [-10], [5, 9, 12], 2), chord('5(9sus4)', [-17], [5, 9, 12], 2), chord('1', [-12], [4, 7, 12], 4),
    ],
  },
  {
    id: 'bi-descending-bass', category: 'progression', key: 'C', bpm: 70,
    name: 'Descending bass line (1, 1/b7, 4/6, 4m/b6, 1/5)',
    description: 'Right hand barely moves while the bass steps down. The minor 4 over b6 gives the emotional lift heard in many ballads.',
    steps: [
      chord('1', [-12], [4, 7, 12], 2), chord('1/b7', [-14], [4, 7, 12], 2), chord('4/6', [-15], [5, 9, 12], 2),
      chord('4m/b6', [-16], [5, 8, 12], 2), chord('1/5', [-17], [4, 7, 12], 4),
    ],
  },
  {
    id: 'bi-tritone', category: 'progression', key: 'C', bpm: 70,
    name: 'Tritone substitution (2, b2, 1)',
    description: 'Replace the 5 chord with the dominant a half step above 1. The bass slides chromatically 2, b2, 1.',
    steps: [chord('2m9', [-10, 0], [5, 9, 16]), chord('b2(9)', [-11, -1], [5, 8, 15]), chord('1maj9', [-12, -5], [4, 7, 11, 14])],
  },
  {
    id: 'bi-minor-plagal', category: 'progression', key: 'C', bpm: 64,
    name: 'Minor plagal: 4, 4m6, 1',
    description: 'Borrowing the minor 4 for an "amen" ending. Only the 3rd of the 4 chord moves down a half step.',
    steps: [chord('4', [-7], [5, 9, 12]), chord('4m6', [-7], [8, 12, 14]), chord('1', [-12], [4, 7, 12], 6)],
  },
  {
    id: 'bi-backdoor', category: 'progression', key: 'C', bpm: 68,
    name: 'Backdoor cadence: 4m7, b7(9), 1',
    description: 'Resolve to 1 from the flat 7 instead of 5. Smooth and soulful.',
    steps: [chord('4m7', [-7], [3, 8, 12]), chord('b7(9)', [-14], [2, 8, 12]), chord('1maj7', [-12], [4, 7, 11], 6)],
  },
  {
    id: 'bi-church-1-4', category: 'progression', key: 'C', bpm: 96,
    name: 'Church shout: 1, 4/1, 1',
    description: 'Hold the root in the bass and rock the right hand between the 1 and 4 triads. Foundation for praise-break comping.',
    steps: [chord('1', [-12], [4, 7, 12], 1), chord('4/1', [-12], [5, 9, 12], 1), chord('1', [-12], [4, 7, 12], 1), chord('4/1', [-12], [5, 9, 12], 1)],
  },

  // ---------- voicings ----------
  {
    id: 'bi-v-maj9', category: 'voicing', key: 'C', bpm: 60, name: 'Major 9 (LH 1-5, RH 3-5-7-9)',
    description: 'Rich, open major sound for 1 and 4 chords. Left hand root + 5th; right hand 3, 5, 7, 9.',
    steps: [chord('1maj9', [-12, -5], [4, 7, 11, 14], 4)],
  },
  {
    id: 'bi-v-m9', category: 'voicing', key: 'C', bpm: 60, name: 'Minor 9 (LH 1-b7, RH b3-5-9)',
    description: 'Warm minor colour for 2, 3 and 6 chords.',
    steps: [chord('1m9', [-12, -2], [3, 7, 14], 4)],
  },
  {
    id: 'bi-v-sowhat', category: 'voicing', key: 'C', bpm: 60, name: 'Minor 11 "So What" voicing',
    description: 'Three stacked 4ths plus a major 3rd on top. A modern, open minor sound.',
    steps: [chord('1m11', [-12, -7], [-2, 3, 7], 4)],
  },
  {
    id: 'bi-v-dom13', category: 'voicing', key: 'C', bpm: 60, name: 'Dominant 13 shell (LH 1-b7, RH 3-13)',
    description: 'Four notes that say everything about a dominant chord. Use on 5, and on 1 when it moves to 4.',
    steps: [chord('1(13)', [-12, -2], [4, 9], 4)],
  },
  {
    id: 'bi-v-us2', category: 'voicing', key: 'C', bpm: 60, name: 'Upper structure: 2 triad over a dominant (13#11)',
    description: 'Major triad built on the 2nd, over a 1-3-b7 shell in the left hand: a bright, lifted dominant.',
    steps: [chord('1(13#11)', [-12, -8, -2], [2, 6, 9], 4)],
  },
  {
    id: 'bi-v-sus', category: 'voicing', key: 'C', bpm: 60, name: '5sus: 4 triad over 5',
    description: 'The 4 major triad over the 5 in the bass (F/G in C). A smooth dominant that resolves to 1 gently.',
    steps: [chord('5(9sus4)', [-17], [5, 9, 12], 2), chord('1', [-12], [4, 7, 12], 2)],
  },
  {
    id: 'bi-v-7s9', category: 'voicing', key: 'C', bpm: 60, name: 'Dominant 7#9 (gospel/blues)',
    description: 'Major 3rd and #9 together: gritty tension for shouts and blues endings.',
    steps: [chord('1(7#9)', [-12, -2], [4, 10, 15], 4)],
  },
  {
    id: 'bi-v-69', category: 'voicing', key: 'C', bpm: 60, name: 'Major 6/9',
    description: 'Pentatonic-shaped voicing: a final chord with no tension in it.',
    steps: [chord('1(6/9)', [-12, -5], [2, 4, 9], 4)],
  },
  {
    id: 'bi-v-cluster', category: 'voicing', key: 'C', bpm: 60, name: 'Add9 cluster (RH 2-3-5)',
    description: 'Tight cluster for soft pads and intros.',
    steps: [chord('1add9', [-12, -5], [2, 4, 7], 4)],
  },
  {
    id: 'bi-v-dim', category: 'voicing', key: 'C', bpm: 60, name: 'Diminished 7 passing chord',
    description: 'Symmetrical: every note can be the root. Use between chords a whole step apart (1 #1dim 2m).',
    steps: [chord('1', [-12], [4, 7, 12], 2), chord('#1dim7', [-11], [1, 4, 7, 10], 2), chord('2m7', [-10], [5, 9, 12], 4)],
  },

  // ---------- runs & licks ----------
  {
    id: 'bi-r-pent-down', category: 'run', key: 'C', bpm: 80, name: 'Major pentatonic run down',
    description: 'From the 3rd above, fall down the major pentatonic into 1. Use as a fill at the end of a phrase.',
    steps: notes([16, 14, 12, 9, 7, 4, 2, 0], 0.5),
  },
  {
    id: 'bi-r-gospel-blues', category: 'run', key: 'C', bpm: 76, name: 'Gospel run with b3 to 3',
    description: 'Down through the blues scale with the b3 slipping up to the major 3rd.',
    steps: notes([12, 10, 7, 6, 5, 3, 4, 0], 0.5),
  },
  {
    id: 'bi-r-enclose3', category: 'run', key: 'C', bpm: 80, name: 'Enclosure of the 3rd',
    description: 'Surround the target note: step above, half step below, then land on the 3rd and arpeggiate.',
    steps: notes([5, 3, 4, 7, 12], 0.5),
  },
  {
    id: 'bi-r-1235', category: 'run', key: 'C', bpm: 72, name: '1-2-3-5 up the octaves',
    description: 'Four-note cell repeated up the keyboard. Great for build-ups.',
    steps: notes([0, 2, 4, 7, 12, 14, 16, 19, 24], 0.25),
  },
  {
    id: 'bi-r-thirds', category: 'run', key: 'C', bpm: 72, name: 'Descending 3rds',
    description: 'Pairs of notes a 3rd apart stepping down the scale. Builds finger independence.',
    steps: notes([16, 12, 14, 11, 12, 9, 11, 7, 9, 5, 7, 4, 5, 2, 4, 0], 0.5),
  },
  {
    id: 'bi-r-minpent', category: 'run', key: 'Cm', bpm: 80, name: 'Minor pentatonic lick',
    description: 'Simple soulful line over minor chords or the 6m.',
    steps: notes([12, 10, 7, 5, 3, 0], 0.5),
  },

  // ---------- scales ----------
  ...[
    ['major', 'Major scale', 'C', [0, 2, 4, 5, 7, 9, 11, 12]],
    ['natminor', 'Natural minor', 'Cm', [0, 2, 3, 5, 7, 8, 10, 12]],
    ['harmminor', 'Harmonic minor', 'Cm', [0, 2, 3, 5, 7, 8, 11, 12]],
    ['majpent', 'Major pentatonic', 'C', [0, 2, 4, 7, 9, 12]],
    ['minpent', 'Minor pentatonic', 'Cm', [0, 3, 5, 7, 10, 12]],
    ['blues', 'Blues scale', 'Cm', [0, 3, 5, 6, 7, 10, 12]],
    ['majblues', 'Major blues / gospel scale', 'C', [0, 2, 3, 4, 7, 9, 12]],
    ['dorian', 'Dorian mode', 'Cm', [0, 2, 3, 5, 7, 9, 10, 12]],
    ['mixolydian', 'Mixolydian mode', 'C', [0, 2, 4, 5, 7, 9, 10, 12]],
  ].map(([id, name, key, sc]) => ({
    id: 'bi-s-' + id, category: 'scale', key, bpm: 90, name,
    description: 'Up and down one octave. Practise hands separately, then together.',
    steps: notes(upDown(sc), 0.5),
  })),
].map((m) => ({ ...m, builtIn: true }));
