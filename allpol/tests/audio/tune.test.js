// The score is original: no tune of ours may follow a well-known one. This compares the interval contour of the
// first twelve notes of every tune (semitone steps, so the key does not matter and the rhythm is ignored) with a
// table of well-known openings. It is a guard, not a proof: the table holds only openings that could be written
// down with confidence (anthems, hymns and songs, concert and film themes, a broadcaster's chimes), it cannot hold
// every news or sports theme, and nobody has compared these cues with anything by ear. A cue that is meant to
// sound like "a news theme" still needs a person to listen before it ships.
//
// The same file checks that the tune in each record is the tune in the score, and that the harmony checker
// finds no parallel fifths or octaves between independent voices, wherever a Python 3 is installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const root = new URL('../../', import.meta.url);
const records = readdirSync(new URL('assets/audio/items/', root)).filter((f) => f.endsWith('.json')).sort()
  .map((f) => JSON.parse(readFileSync(new URL('assets/audio/items/' + f, root), 'utf8'))).filter((r) => r.kind === 'music' && r.tune); // the pieces built from tools/audio/scores

// Openings as semitone steps from each note to the next.
export const KNOWN = {
  'O Canada': [3, 0, -7, 2, 2, 1, 2, 2, -7, 2, 2],
  'God Save the Queen': [0, 2, -3, 1, 2, 2, 0, 1, -1, -2, -2, 2, -2, -1, 1],
  'The Star-Spangled Banner': [-3, -4, 4, 3, 5, 4, -2, -2, -8, 2, 1],
  'La Marseillaise': [0, 0, 5, 0, 2, 0, 5, -3, -4, 0, 4, -4, -3, 8, -3, -3, 1],
  'Ode to Joy': [0, 1, 2, 0, -2, -1, -2, -2, 0, 2, 2, 0, -2, 0],
  'Land of Hope and Glory': [-1, 1, 2, -5, -2, -2, -1, 1, 2, -5],
  'Auld Lang Syne': [5, -1, 1, 4, -2, -2, 2, 2, -4, 0, 4, 3, 2],
  'Auld Lang Syne (as often sung)': [5, 0, 0, 4, -2, -2, 2, 2, -4, 0, 4, 3, 2],
  'Amazing Grace': [5, 4, -4, 4, -2, -2, -3, -2, 5, 4, -4, 4, -2, 5],
  'Happy Birthday': [0, 2, -2, 5, -1, -4, 0, 2, -2, 7, -2],
  'Twinkle, Twinkle, Little Star': [0, 7, 0, 2, 0, -2, -2, 0, -1, 0, -2, 0, -2],
  'Frère Jacques': [2, 2, -4, 0, 2, 2, -4, 4, 1, 2, -3, 1, 2],
  'Alouette': [2, 2, 0, -2, -2, 2, 2, -4, -5],
  'Greensleeves': [3, 2, 2, 1, -1, -2, -3, -4, 2, 2, 1, -3, 0, -1, 1, 2, -3, -4],
  'Westminster Quarters': [-2, -2, -5, 5, 2, 2, -4, 4, -4, 2, -7, 0, 7, 2, -4],
  'Taps': [0, 5, -5, 5, 4, -9, 5, 4, -9, 5, 4],
  'Beethoven, Fifth Symphony': [0, 0, -4, 2, 0, 0, -3],
  'Beethoven, Für Elise': [-1, 1, -1, 1, -5, 3, -2, -3],
  'Mozart, Eine kleine Nachtmusik': [-5, 5, -5, 5, -5, 5, 4, 3],
  'Chopin, Funeral March': [0, 0, 0, 3, -1, 0, -2, 0, -1, 1],
  'Pachelbel, Canon (the bass)': [-5, 2, -5, 1, -5, 5, 2],
  'Grieg, Morning Mood': [-3, -2, -2, 2, 2, 3, -3, -2, -2, 2, 2],
  'Dvořák, New World Symphony, Largo': [3, 0, -3, -2, -2, 2, 2, 3, -3, -2],
  'Holst, Jupiter (the hymn)': [3, 2, 3, -1, -4, 5, 2, -2, -1, -2, 2, -2, -2, -3],
  'Strauss, Also sprach Zarathustra': [7, 5, 4, -1],
  'Joplin, The Entertainer': [1, 1, 8, -8, 8, -8, 8],
  'Star Wars, main title': [0, 0, 5, 7, -2, -1, -2, 10, -5, -2, -1, -2, 10, -5],
  'Close Encounters, the five tones': [2, -4, -12, 7],
  'Jaws': [1, -1, 1, -1, 1, -1, 1, -1],
  'NBC chimes': [9, -4],
  'Jeopardy, the thinking music': [5, -5, -7, 7, 5, -5],
};

const sign = (v) => Math.sign(v);
function prefix(a, b) { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; }
function longestRun(a, b) {         // the longest stretch of steps the two share anywhere
  let best = 0;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) { let n = 0; while (i + n < a.length && j + n < b.length && a[i + n] === b[j + n]) n++; best = Math.max(best, n); }
  return best;
}
// How a tune can follow a known one: the same five opening notes (four steps); a motif shorter than that used whole
// as its opening; the same seven notes in a row anywhere in its first twelve (six steps); or, against an opening of
// twelve notes or more, the same rise and fall throughout.
export function follows(intervals, known) {
  const a = intervals.slice(0, 11);
  if (known.length >= 4 && prefix(a, known) >= 4) return 'the same five opening notes';
  if (known.length < 4 && prefix(a, known) === known.length) return 'it opens with the whole motif';
  if (longestRun(a, known.slice(0, 16)) >= 6) return 'seven notes in a row';
  if (known.length >= 11 && a.length >= 11 && a.every((v, i) => sign(v) === sign(known[i]))) return 'the same rise and fall for twelve notes';
  return null;
}

test('the comparison catches a copy: every known opening is caught in another key, and with its rhythm changed', () => {
  for (const [name, k] of Object.entries(KNOWN)) {
    const copy = k.concat([2, -2, 3, -3, 1, -1, 4]).slice(0, 11);       // the same steps in any key are the same list
    assert.ok(follows(copy, k), `${name} is caught`);
  }
  // a known opening buried after two other notes is still caught by the run
  assert.ok(follows([4, -9, ...KNOWN['O Canada']], KNOWN['O Canada']));
  // and plain scales or arpeggios are not mistaken for one
  for (const plain of [[2, 2, 1, 2, 2, 2, 1, -1, -2, -2, -2], [4, 3, 5, -5, -3, -4, 4, 3, 5, -5, -3]]) {
    assert.deepEqual(Object.keys(KNOWN).filter((n) => follows(plain, KNOWN[n])), []);
  }
});

test('every tune is a tune, and none follows a well-known opening', () => {
  assert.ok(records.length >= 1);
  for (const r of records) {
    assert.ok(r.tune && r.tune.first_notes_midi.length === 12, `${r.id}: the record carries the first twelve notes of its tune`);
    const iv = r.tune.first_notes_midi.slice(1).map((p, i) => p - r.tune.first_notes_midi[i]);
    assert.deepEqual(iv, r.tune.intervals, `${r.id}: the steps are those of the notes`);
    assert.ok(new Set(iv).size >= 5, `${r.id}: at least five different steps in twelve notes`);
    for (const [name, k] of Object.entries(KNOWN)) assert.equal(follows(iv, k), null, `${r.id} against ${name}`);
  }
});

test('no two of our own tunes open alike unless one is written as a setting of the other', () => {
  for (const a of records) for (const b of records) {
    if (a.id >= b.id || a.tune.setting_of === b.id || b.tune.setting_of === a.id) continue;
    assert.equal(follows(a.tune.intervals, b.tune.intervals), null, `${a.id} and ${b.id}`);
  }
});

const py = ['python3', 'python3.12', 'python'].find((p) => spawnSync(p, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)']).status === 0);
test('the records agree with the scores, and the scores have no parallel fifths or octaves between independent voices',
  { skip: py ? false : 'no Python 3 here: the scores are not read (the records are still checked above)' }, () => {
    const run = spawnSync(py, ['-B', new URL('tools/audio/check_harmony.py', root).pathname, '--json'], { encoding: 'utf8' });
    assert.equal(run.status, 0, 'check_harmony.py finds no problem: ' + run.stdout.slice(0, 400) + run.stderr.slice(0, 400));
    const scores = JSON.parse(run.stdout);
    assert.deepEqual(scores.map((s) => s.id).sort(), records.map((r) => r.id).sort(), 'one record for each score');
    for (const s of scores) {
      const r = records.find((x) => x.id === s.id);
      assert.deepEqual(s.problems, [], `${s.id}: no parallel fifths or octaves`);
      assert.deepEqual(r.tune.first_notes_midi, s.tune, `${s.id}: the recorded tune is the written one`);
      assert.equal(r.harmony.problems, 0);
      assert.deepEqual(r.harmony.notes, s.notes, `${s.id}: the checker's notes (doublings, sevenths and suspensions) are recorded as it gave them`);
      assert.ok(s.voices.length >= 4, `${s.id}: bass, harmony and tune were all checked`);
    }
  });
