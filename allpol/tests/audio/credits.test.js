// Every audio record says what the file is and where every sound in it came from: the credit fields the credits
// tool reads (author, source, licence, licence of our file, changes), the sample sets it was rendered with, each
// with its author, source, licence and the sha256 of the soundfont file, and the versions of the tools.
// Six pieces are original to the project (only their samples come from outside), one was made by an open music model on
// our own machine, and six are recordings by musicians who publish them under an attribution licence, with or without
// share-alike. Each kind says what its licence asks for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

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
    assert.ok(LICENCES.includes(r.licence_of_our_file.replace(/ \d\.\d$/, '')), `${r.id}: the licence of our file is one of the six, with its version where it has one`);
    assert.match(r.made, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Array.isArray(r.files) && r.files.length >= 1 && r.files.every((f) => existsSync(new URL('assets/audio/' + f, root))), `${r.id}: its files exist`);
  }
});

const music = records.map(([, r]) => r).filter((r) => r.kind === 'music');
const ours = music.filter((r) => r.licence === 'original to the project');
const made = music.filter((r) => r.licence === 'generated on our own machine');
const outside = music.filter((r) => !ours.includes(r) && !made.includes(r));

test('thirteen pieces: six of our own, one made by a model, six recordings; each has been heard by the owner', () => {
  assert.deepEqual([ours.length, made.length, outside.length], [6, 1, 6]);
  for (const r of music) assert.ok(r.heard?.by === 'the owner' && /^\d{4}-\d{2}-\d{2}$/.test(r.heard.on) && text(r.heard.note), `${r.id}: who heard it, and when`);
});

test('a piece of our own has its score in the repository and names its sample sets, their licences and hashes', () => {
  const VOICES = [52, 53, 54, 85, 91];            // General MIDI: choir aahs, voice oohs, synth voice, lead voice, choir pad
  for (const r of ours) {
    assert.match(r.how, /composed for the project/i, `${r.id}: says it was composed for the project`);
    assert.ok(existsSync(new URL(r.score, root)), `${r.id}: its score ${r.score} is in the repository`);
    assert.equal(r.source, r.score);
    assert.ok(existsSync(new URL(r.tool, root)), `${r.id}: its tool is in the repository`);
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
      // one soundfont file, one hash, whichever record names it
      for (const o of ours) for (const t of o.samples) if (t.file === s.file) assert.equal(t.sha256, s.sha256, `${s.file}: the same file in ${r.id} and ${o.id}`);
    }
    for (const i of r.instruments || []) assert.ok(Number.isInteger(i.program) && !VOICES.includes(i.program), `${r.id}: ${i.part} is not a sung or spoken sound`);
    if (r.instruments) assert.deepEqual(r.instruments.map((i) => i.part).sort(), [...used].sort(), `${r.id}: every part is accounted for by a sample set`);
    assert.doesNotMatch(r.how + ' ' + r.changes + ' ' + r.author, /\b(speech|spoken|sung|recording of|arranged from|after the|based on)\b/i, `${r.id}: nothing borrowed`);
  }
});

test('a recording names its maker, year, page, source file, licence with its address, what was changed, and the credit its licence asks for', () => {
  for (const r of outside) {
    for (const k of ['year', 'source_file', 'licence_name', 'licence_url', 'licence_words', 'credit_line', 'composition']) assert.ok(text(r[k]), `${r.id}: ${k}`);
    assert.match(r.source, /^https:\/\//); assert.match(r.source_sha256, /^[0-9a-f]{64}$/);
    assert.ok(['CC BY', 'CC BY-SA'].includes(r.licence)); assert.ok(r.licence_name.startsWith(r.licence + ' '));
    assert.equal(r.licence_url, `https://creativecommons.org/licenses/${r.licence_name.replace('CC ', '').toLowerCase().replace(' ', '/')}/`);
    assert.equal(r.licence_of_our_file, r.licence_name, `${r.id}: our cut is offered under the recording's own licence`);
    assert.match(r.changes, /cut|first|rounds|times through/i, `${r.id}: says what was cut`);
    if (r.licence === 'CC BY-SA') for (const said of [r.share_alike_notice, r.changes]) assert.ok(said.includes(r.licence_name) && said.includes(`assets/audio/${r.files[0]}`), `${r.id}: the share-alike notice names the licence and the file, in the record and on the credits page`);
  }
  assert.deepEqual(outside.filter((r) => r.licence === 'CC BY-SA').map((r) => r.id).sort(), ['allons-voir', 'claire-fontaine', 'dapper-dan', 'hotcake-syrup', 'keep-on-burning']);
  const credits = readFileSync(new URL('assets/CREDITS.md', root), 'utf8');
  for (const r of outside) assert.ok(credits.includes(r.changes) && credits.includes(r.licence_url) && credits.includes(r.source), `${r.id}: the credits page carries the notice, the licence and the source`);
  assert.ok(credits.includes('Music - "Sundown" by Josh Woodward. Free download: https://www.joshwoodward.com/'), 'his credit in the form he asks for');
});

test('the piece a model made says so, with the model, its licence, the words it was given and the seed; no artist is named in them', () => {
  for (const r of made) {
    for (const k of ['model', 'model_licence', 'prompt', 'disclosure']) assert.ok(text(r[k]), `${r.id}: ${k}`);
    assert.equal(createHash('sha256').update(r.prompt).digest('hex'), r.prompt_hash);
    assert.match(r.author, /music model/);
    assert.doesNotMatch(r.prompt, /in the style of|sounds like|indigenous|first nation|inuit|m[ée]tis/i);
  }
});

test('nothing in the game is presented as Indigenous music', () => {
  for (const r of music) assert.doesNotMatch(JSON.stringify(r), /indigenous|first nations?|inuit|\bm[ée]tis\b/i, r.id);
});

const effects = records.map(([, r]) => r).filter((r) => r.kind === 'sfx');
const SOURCES = JSON.parse(readFileSync(new URL('tools/audio/sfx/sources.json', root), 'utf8'));

test('an effect says whether it is a recording, made by our own script, or both; every recording in it has its author, page, file, hash, licence and changes', () => {
  const known = new Map(Object.values(SOURCES.files).map((f) => [f.file, f]));
  for (const r of effects) {
    assert.ok(['recorded', 'synthesised', 'recorded and synthesised'].includes(r.made_by) && text(r.what) && text(r.moment), `${r.id}: how it was made, what it is, when it is heard`);
    const outside = [...(r.made_by === 'recorded' ? [r] : []), ...(r.includes || [])];
    if (r.made_by === 'synthesised') { assert.equal(r.licence, 'original to the project'); assert.equal(outside.length, 0, `${r.id}: nothing from outside`); } else assert.ok(outside.length >= 1, `${r.id}: names its recording`);
    for (const o of outside) {
      for (const k of ['author', 'source', 'source_file', 'licence', 'licence_name', 'changes']) assert.ok(text(o[k]), `${r.id}: ${k} of ${o.title}`);
      assert.match(o.source, /^https:\/\/(archive\.org\/details|commons\.wikimedia\.org\/wiki)\//);
      assert.equal(known.get(o.source_file)?.sha256, o.source_sha256, `${r.id}: the recording is one of tools/audio/sfx/sources.json, with its hash`);
      if (o.licence === 'CC0') assert.deepEqual([o.licence_name, o.licence_url], ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/']); else assert.equal(o.licence, 'public domain', `${r.id}: ${o.licence}`);
    }
  }
  const credits = readFileSync(new URL('assets/CREDITS.md', root), 'utf8');
  for (const r of effects) for (const o of [...(r.made_by === 'recorded' ? [r] : []), ...(r.includes || [])]) assert.ok(credits.includes(o.source), `${r.id}: the credits page links ${o.source}`);
});

test('the sounds of people are recordings: no voice, crowd or clapping is synthesised', () => {
  const people = effects.filter((r) => /^(murmur|crowd|applause|room-(chamber|hall)|desk-thump|footsteps)/.test(r.id));
  assert.equal(people.length, 9);
  for (const r of people) assert.equal(r.made_by, 'recorded', r.id);
});
