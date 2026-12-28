// Every audio record says what the file is and where every sound in it came from: the credit fields the credits
// tool reads (author, source, licence, licence of our file, changes), the sample sets it was rendered with, each
// with its author, source, licence and the sha256 of the soundfont file, and the versions of the tools.
// The score is original to the project; only the samples come from outside, and their licences must be ones the
// owner accepts (public domain, CC0, or an attribution licence).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const records = readdirSync(new URL('assets/audio/items/', root)).filter((f) => f.endsWith('.json')).sort()
  .map((f) => [f, JSON.parse(readFileSync(new URL('assets/audio/items/' + f, root), 'utf8'))]);

// the six values of the credits seam, for the record itself
const LICENCES = ['public domain', 'CC0', 'CC BY', 'CC BY-SA', 'original to the project', 'generated on our own machine'];
// what a sample set may be under: the same outside licences, and MIT, which asks only that its notice is kept (an
// attribution licence in all but name; both system soundfonts carry it)
const SAMPLE_LICENCES = ['public domain', 'CC0', 'CC BY', 'CC BY-SA', 'MIT'];
const text = (v) => typeof v === 'string' && v.trim().length > 2;

test('every record is named by its id and carries the fields the credits tool reads', () => {
  assert.ok(records.length >= 3);
  for (const [file, r] of records) {
    assert.equal(file, r.id + '.json');
    assert.equal(r.v, 1);
    assert.ok(['music', 'sfx'].includes(r.kind), `${r.id}: kind`);
    for (const k of ['title', 'author', 'source', 'licence', 'licence_of_our_file', 'changes', 'how', 'tool', 'made']) assert.ok(text(r[k]), `${r.id}: ${k}`);
    assert.ok(LICENCES.includes(r.licence), `${r.id}: licence "${r.licence}" is one of the six`);
    assert.ok(LICENCES.includes(r.licence_of_our_file), `${r.id}: the licence of our file is one of the six`);
    assert.match(r.made, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Array.isArray(r.files) && r.files.length >= 1 && r.files.every((f) => existsSync(new URL('assets/audio/' + f, root))), `${r.id}: its files exist`);
  }
});

test('music is composed for the project, built from a score in the repository, and says that nobody has heard it until somebody has', () => {
  for (const [, r] of records.filter(([, x]) => x.kind === 'music')) {
    assert.equal(r.licence, 'original to the project', `${r.id}: the composition is ours`);
    assert.match(r.how, /composed for the project/i, `${r.id}: says it was composed for the project`);
    assert.ok(existsSync(new URL(r.score, root)), `${r.id}: its score ${r.score} is in the repository`);
    assert.equal(r.source, r.score);
    assert.ok(existsSync(new URL(r.tool, root)), `${r.id}: the tool that builds it is in the repository`);
    assert.ok(r.heard && (r.heard.by === null || text(r.heard.by)) && text(r.heard.note), `${r.id}: who has listened, or that nobody has`);
    for (const k of ['key', 'format']) assert.ok(text(r[k]), `${r.id}: ${k}`);
    assert.ok(r.tempo_bpm > 30 && r.tempo_bpm < 200 && r.bars > 0);
  }
});

test('every audio record names its sample sets, their licences and hashes', () => {
  for (const [, r] of records.filter(([, x]) => x.kind === 'music')) {
    assert.ok(Array.isArray(r.samples) && r.samples.length >= 1, `${r.id}: at least one sample set`);
    const used = new Set();
    for (const s of r.samples) {
      for (const k of ['name', 'author', 'source', 'licence', 'licence_note', 'file']) assert.ok(text(s[k]), `${r.id}: sample set ${k}`);
      assert.ok(SAMPLE_LICENCES.includes(s.licence), `${r.id}: ${s.name} is under "${s.licence}", an accepted licence`);
      assert.match(s.sha256, /^[0-9a-f]{64}$/, `${r.id}: ${s.name} carries the sha256 of the soundfont file`);
      assert.ok(Number.isInteger(s.bytes) && s.bytes > 1000000, `${r.id}: ${s.name} carries the size of the soundfont file`);
      assert.match(s.file, /\.sf2$/);
      assert.ok(Array.isArray(s.used_for) && s.used_for.length >= 1, `${r.id}: ${s.name} says which parts it plays`);
      for (const part of s.used_for) { assert.ok(!used.has(part), `${r.id}: ${part} is played by one set`); used.add(part); }
    }
    assert.ok(Array.isArray(r.instruments) && r.instruments.length >= 2);
    assert.deepEqual(r.instruments.map((i) => i.part).sort(), [...used].sort(), `${r.id}: every part is accounted for by a sample set`);
    // one soundfont file, one hash, whichever record names it
    for (const s of r.samples) for (const [, o] of records) for (const t of (o.samples || [])) if (t.file === s.file) assert.equal(t.sha256, s.sha256, `${s.file}: the same file in ${r.id} and ${o.id}`);
    for (const k of ['fluidsynth', 'ffmpeg', 'lame', 'python', 'numpy', 'scipy']) assert.ok(text(r.tools[k]), `${r.id}: the version of ${k}`);
  }
});

test('no voice, no outside recording and no existing tune is claimed anywhere in the music records', () => {
  const VOICES = [52, 53, 54, 85, 91];            // General MIDI: choir aahs, voice oohs, synth voice, lead voice, choir pad
  for (const [, r] of records.filter(([, x]) => x.kind === 'music')) {
    assert.ok(!('recording' in r) && !('arrangement_of' in r) && !('speech' in r), `${r.id}: an original, not an arrangement, a recording or speech`);
    for (const i of r.instruments) assert.ok(Number.isInteger(i.program) && !VOICES.includes(i.program), `${r.id}: ${i.part} is not a sung or spoken sound`);
    assert.doesNotMatch(r.how + ' ' + r.changes + ' ' + r.author, /\b(speech|spoken|sung|recording of|arranged from|after the|based on)\b/i, `${r.id}: nothing borrowed`);
  }
});
