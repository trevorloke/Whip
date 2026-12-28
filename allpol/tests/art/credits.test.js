// The credits (the credits seam: design/realism/batches.json). Every asset has a record beside it; every record names
// its author, its source, one of the six licence values and what was changed; a generated picture also names its model,
// the model's licence, the checkpoint, the prompt, the seed and two reviewers; an outside work states the licence our
// adapted file is offered under. assets/CREDITS.md and assets/credits.json are exactly what tools/credits/build.mjs
// writes from those records, the real-people layer is left out while it is switched off, and the number of
// share-alike items is printed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdtempSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LICENCES, OUTSIDE, GENERATED, ORIGINAL, SHARE_ALIKE, RECORD_DIRS, problems, licenceClass, fileNames, madeWith, isShareAlike, peopleEnabled, readRecords, pretty } from '../../tools/credits/lib.mjs';
import { credits, build, GROUPS, readStatic } from '../../tools/credits/build.mjs';

const ALLPOL = fileURLToPath(new URL('../../', import.meta.url));
const ASSETS = path.join(ALLPOL, 'assets');
const TOOL = path.join(ALLPOL, 'tools/credits/build.mjs');
const has = (v) => typeof v === 'string' && v.trim().length > 0;

const photo = (over = {}) => ({ id: 'hill-summer', files: ['hill-summer-640.00000000.avif'], title: 'Centre Block', author: 'A. Photographer', source: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
  licence: 'CC BY-SA', licence_name: 'CC BY-SA 3.0', licence_url: 'https://creativecommons.org/licenses/by-sa/3.0', licence_of_our_file: 'CC BY-SA 3.0', changes: 'Cropped to 16:9 and graded.', reviewed: true, ...over });
const generated = (over = {}) => ({ id: 'npc-0001', files: ['npc-0001-512.00000000.avif'], title: 'An invented member', author: 'AllPol project', source: 'tools/art/localgen.py',
  licence: GENERATED, licence_name: GENERATED, changes: 'File print treatment.', how: 'generated', model: 'An open model', model_licence: 'CreativeML Open RAIL-M', checkpoint_sha256: 'a'.repeat(64),
  prompt_hash: 'b'.repeat(64), seed: 1979, reviewed: true, reviewed_by: ['A. Reader', 'B. Reader'], ...over });

test('the six licence values, and a licence is classed only as its source states it', () => {
  assert.deepEqual(LICENCES, ['public domain', 'CC0', 'CC BY', 'CC BY-SA', 'original to the project', 'generated on our own machine']);
  assert.deepEqual(OUTSIDE, LICENCES.slice(0, 4)); assert.equal(ORIGINAL, LICENCES[4]); assert.equal(GENERATED, LICENCES[5]); assert.equal(SHARE_ALIKE, 'CC BY-SA');
  for (const [stated, cls] of [['CC BY-SA 3.0', 'CC BY-SA'], ['cc-by-sa-4.0', 'CC BY-SA'], ['CC BY 2.0', 'CC BY'], ['CC BY 4.0', 'CC BY'], ['CC0', 'CC0'], ['CC0 1.0', 'CC0'], ['Public domain', 'public domain'], ['PD-USGov', 'public domain'],
    ['CC BY-NC 2.0', null], ['CC BY-NC-SA 4.0', null], ['CC BY-ND 2.0', null], ['Fair use', null], ['All rights reserved', null], ['GFDL', null], ['No known copyright restrictions', null], ['', null]]) {
    assert.equal(licenceClass(stated), cls, stated);
  }
});

test('a record is refused for each thing the credits need and it lacks', () => {
  assert.deepEqual(problems(photo()), []);
  assert.deepEqual(problems(generated()), []);
  assert.deepEqual(problems({ id: 'paper-fine', author: 'AllPol project', source: 'tools/tex/textures.py', licence: ORIGINAL, changes: 'None' }), []);
  const bad = (rec, re) => assert.ok(problems(rec).some((p) => re.test(p)), `${re}: ${problems(rec).join(' | ') || 'no problem found'}`);
  for (const k of ['author', 'source', 'changes']) bad(photo({ [k]: '' }), new RegExp(`no ${k}`));
  bad(photo({ licence: 'CC BY-NC' }), /not one of the six values/);
  bad(photo({ licence: 'CC BY-SA 3.0' }), /not one of the six values/);
  bad(photo({ licence: undefined }), /not one of the six values/);
  bad(photo({ licence_of_our_file: undefined }), /must state the licence of our adapted file/);
  bad(photo({ licence_of_our_file: 'CC BY 4.0' }), /share-alike work is offered under the same licence/);
  bad(photo({ licence_name: 'CC BY-NC-SA 2.0' }), /is not a CC BY-SA licence/);
  bad(photo({ licence_url: '' }), /no licence_url/);
  bad(photo({ licence: 'public domain', licence_name: 'CC BY 2.0', licence_of_our_file: 'Public domain' }), /is not a public domain licence/);
  bad(generated({ model: '' }), /needs model$/);
  bad(generated({ model_licence: undefined }), /needs model_licence/);
  bad(generated({ prompt_hash: undefined }), /needs prompt_hash/);
  bad(generated({ checkpoint_sha256: 'abc' }), /checkpoint_sha256 \(64 hex digits\)/);
  bad(generated({ seed: undefined }), /integer seed/);
  bad(generated({ reviewed_by: ['A. Reader'] }), /two different reviewers/);
  bad(generated({ reviewed_by: ['A. Reader', 'A. Reader'] }), /two different reviewers/);
  bad(generated({ licence: ORIGINAL }), /carries the licence "generated on our own machine"/);
  bad({ ...photo({ licence: ORIGINAL }), includes: [{ author: 'X', source: 'https://example.org', licence: 'CC BY-NC', changes: 'None' }] }, /includes\[0\]: licence/);
  bad({ ...photo(), made_with: [{ name: 'A sample set' }] }, /made_with\[0\] needs a name and a licence/);
  bad({ ...photo(), samples: [{ licence: 'CC BY' }] }, /made_with\[0\] needs a name and a licence/);
  assert.ok(isShareAlike(photo())); assert.ok(!isShareAlike(generated()));
  assert.ok(isShareAlike({ licence: ORIGINAL, includes: [{ licence: 'CC BY-SA' }] }), 'a render with a share-alike photograph inside it counts');
});

test('every committed record has an author, a source, one of the six licences and its changes; a generated one its model, checkpoint, prompt, seed and two reviewers', () => {
  const all = readRecords(ASSETS);
  assert.ok(all.length >= 14, 'the tiles have records');
  const counts = {};
  for (const e of all) {
    const r = e.rec, at = `${e.dir}/items/${e.name}.json`;
    assert.equal(r.id, e.name, `${at}: the id is the file's name`);
    for (const k of ['author', 'source', 'changes']) assert.ok(has(r[k]), `${at}: ${k}`);
    assert.ok(LICENCES.includes(r.licence), `${at}: licence ${JSON.stringify(r.licence)} is one of the six values`);
    if (OUTSIDE.includes(r.licence)) assert.ok(has(r.licence_of_our_file), `${at}: the licence of our adapted file`);
    if (r.licence === GENERATED) {
      for (const k of ['model', 'model_licence', 'prompt_hash']) assert.ok(has(r[k]), `${at}: ${k}`);
      assert.match(String(r.checkpoint_sha256), /^[0-9a-f]{64}$/, `${at}: checkpoint sha256`);
      assert.ok(Number.isInteger(r.seed), `${at}: seed`);
      assert.ok(new Set(r.reviewed_by).size >= 2, `${at}: two reviewers`);
    }
    assert.deepEqual(problems(r, at), []);
    assert.ok(fileNames(r).length > 0, `${at}: names its files`);
    counts[r.licence] = (counts[r.licence] || 0) + 1;
  }
  console.log(`credits: ${all.length} records (${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')})`);
});

test('no file under assets/gen, tex, portraits or audio lacks a record, and no record names a file that is not there', () => {
  let files = 0;
  for (const dir of ['gen', 'tex', 'portraits', 'audio']) {
    const root = path.join(ASSETS, dir);
    if (!existsSync(root)) continue;
    const listed = new Set();
    for (const e of readRecords(ASSETS).filter((x) => x.dir === dir)) for (const f of fileNames(e.rec)) {
      listed.add(f);
      assert.ok(existsSync(path.join(root, f)), `${dir}/items/${e.name}.json names ${f}, which is not there`);
    }
    const walk = (d, rel) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) { if (!(rel === '' && e.name === 'items')) walk(path.join(d, e.name), r); continue; }
        if (/\.(json|md)$/.test(e.name)) continue;          // an index or a note, not an asset
        files++;
        assert.ok(listed.has(r), `assets/${dir}/${r} has no record: add assets/${dir}/items/<id>.json that lists it`);
      }
    };
    walk(root, '');
  }
  assert.ok(files >= 23, 'the tiles are there');
});

test('CREDITS.md and credits.json are exactly what the tool writes, a second run changes nothing, and the share-alike count is printed', () => {
  const c = credits(ASSETS);
  assert.deepEqual(c.problems, []);
  assert.equal(readFileSync(path.join(ASSETS, 'CREDITS.md'), 'utf8'), c.md, 'run node tools/credits/build.mjs');
  assert.equal(readFileSync(path.join(ASSETS, 'credits.json'), 'utf8'), pretty(c.json), 'run node tools/credits/build.mjs');
  const r = spawnSync(process.execPath, [TOOL, '--check'], { cwd: ALLPOL, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /up to date/);
  const again = credits(ASSETS);
  assert.equal(again.md, c.md); assert.equal(pretty(again.json), pretty(c.json));
  const m = /share-alike (\d+)/.exec(r.stdout);
  assert.ok(m, 'the tool prints the share-alike count');
  assert.equal(Number(m[1]), readRecords(ASSETS).filter((e) => !e.layer && isShareAlike(e.rec)).length);
  assert.equal(c.json.counts.share_alike, Number(m[1]));
  assert.match(c.md, new RegExp(`Share-alike: ${m[1]} of the recorded items`));
  console.log(`credits: share-alike ${m[1]} of ${c.json.counts.records} records${c.json.counts.share_alike_logos ? `, and ${c.json.counts.share_alike_logos} party logo` : ''}`);

  // what Settings reads: the groups in order, every row with the same four things
  assert.deepEqual(c.json.groups.map((g) => g.id), ['photographs', 'photographs-share-alike', 'renders-textures', 'generated', 'music-sound', 'party-logos', 'fonts']);
  assert.deepEqual(GROUPS.map((g) => g.id), c.json.groups.map((g) => g.id));
  for (const g of c.json.groups) for (const row of g.rows) for (const k of ['author', 'source', 'licence', 'changes']) assert.ok(has(row[k]), `${g.id}/${row.id}: ${k}`);
  assert.equal(c.json.groups.find((g) => g.id === 'party-logos').rows.length, 4);
  assert.equal(c.json.groups.find((g) => g.id === 'fonts').rows.length, 4);
  assert.equal(c.json.people_layer, false, 'the real-people layer is off');
  for (const h of ['## Photographs', '## Photographs under share-alike', '## Renders and textures', '## Generated pictures', '## Music and sound', '## Party logos', '## Fonts']) assert.ok(c.md.includes(`\n${h}\n`), h);
  // every sample set a piece was rendered with is named in the credits, with its author where the record gives one
  for (const e of readRecords(ASSETS)) for (const m of madeWith(e.rec)) { assert.ok(c.md.includes(m.name), `${e.name}: ${m.name} is credited`); if (m.author) assert.ok(c.md.includes(m.author), `${e.name}: ${m.author} is credited`); }
  assert.doesNotMatch(c.md, /portrait photo|photo credit/i);
  assert.doesNotMatch(c.md, /\b(19|20)\d\d-\d\d-\d\dT/, 'no build time in the file: the same records always give the same bytes');
});

test('in a scratch library: each kind of record lands in its group, share-alike is counted, a bad record stops the build, and the people layer stays out while it is off', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'credits-'));
  const assets = path.join(dir, 'assets');
  mkdirSync(path.join(assets, 'credits'), { recursive: true });
  cpSync(path.join(ASSETS, 'credits', 'static.md'), path.join(assets, 'credits', 'static.md'));
  const put = (sub, rec) => { mkdirSync(path.join(assets, sub, 'items'), { recursive: true }); writeFileSync(path.join(assets, sub, 'items', `${rec.id}.json`), pretty(rec)); };
  put('gen', photo());
  put('gen', photo({ id: 'hill-winter', licence: 'public domain', licence_name: 'Public domain', licence_url: null, licence_of_our_file: 'Public domain', date: '1979' }));
  put('gen', { id: 'office-backbench', files: ['office-backbench-640.00000000.avif'], title: 'The office', author: 'AllPol project', source: 'tools/blender/office.py', licence: ORIGINAL, changes: 'Rendered.',
    includes: [{ title: 'The view', author: 'B. Photographer', source: 'https://commons.wikimedia.org/wiki/File:View.jpg', licence: 'CC BY-SA', licence_name: 'CC BY-SA 4.0', licence_url: 'https://creativecommons.org/licenses/by-sa/4.0', changes: 'Blurred behind the glass.' }] });
  put('portraits', generated());
  put('audio', { id: 'theme', files: ['theme.ogg'], title: 'The theme', author: 'AllPol project', source: 'tools/audio/theme.mjs', licence: ORIGINAL, changes: 'None', made_with: [{ name: 'A piano sample set', licence: 'CC BY 3.0', source: 'https://example.org/piano' }] });
  // the audio chain lists its sample sets under `samples`: read the same way
  put('audio', { id: 'sting', files: ['sting.mp3'], title: 'A sting', author: 'Composed for the project', source: 'tools/audio/scores/sting.py', licence: ORIGINAL, changes: 'None', samples: [{ name: 'A grand piano', author: 'A. Sampler', licence: 'CC BY', licence_note: 'Creative Commons Attribution 3.0', sha256: 'c'.repeat(64) }] });
  put('people', photo({ id: 'person-0001', title: 'A real person' }));
  mkdirSync(path.join(assets, 'people'), { recursive: true });
  writeFileSync(path.join(assets, 'people', 'index.json'), JSON.stringify({ v: 1, enabled: false, people: {} }));

  assert.equal(peopleEnabled(assets), false);
  const c = credits(assets);
  assert.deepEqual(c.problems, []);
  const rows = Object.fromEntries(c.json.groups.map((g) => [g.id, g.rows.map((r) => r.id)]));
  assert.deepEqual(rows.photographs, ['hill-winter']);
  assert.deepEqual(rows['photographs-share-alike'], ['hill-summer']);
  assert.deepEqual(rows['renders-textures'], ['office-backbench']);
  assert.deepEqual(rows.generated, ['npc-0001']);
  assert.deepEqual(rows['music-sound'], ['sting', 'theme']);
  assert.equal(c.json.counts.share_alike, 2, 'the photograph and the render with a share-alike photograph inside it');
  assert.deepEqual(c.json.counts.share_alike_ids, ['hill-summer', 'office-backbench']);
  assert.doesNotMatch(c.md + JSON.stringify(c.json), /person-0001|A real person/, 'the people layer is left out while it is disabled');
  assert.match(c.md, /\| `office-backbench`, inside it \| The view \| B\. Photographer \|/);
  assert.match(c.md, /\| `npc-0001` \| An invented member \| An open model \| CreativeML Open RAIL-M \| `aaaaaaaaaaaa` \| prompt `bbbbbbbbbbbb`, seed 1979 \| A\. Reader, B\. Reader \|/);
  assert.match(c.md, /\| A grand piano \| A\. Sampler \| not stated \| Creative Commons Attribution 3\.0 \| `sting` \|/, 'a sample set is listed once with its author and licence');
  assert.match(c.md, /\| A piano sample set \| not stated \| \[example\.org\]\(https:\/\/example\.org\/piano\) \| CC BY 3\.0 \| `theme` \|/);
  assert.deepEqual(c.json.sample_sets.map((m) => [m.name, m.used_in]), [['A grand piano', ['sting']], ['A piano sample set', ['theme']]]);
  assert.match(c.md, /\[CC BY-SA 3\.0\]\(https:\/\/creativecommons\.org\/licenses\/by-sa\/3\.0\) \| CC BY-SA 3\.0 \|/, 'the licence, then the licence of our own file');

  // twice: the second run writes nothing
  const first = build({ assets, log: () => {} });
  assert.deepEqual(first.stale.sort(), ['CREDITS.md', 'credits.json']);
  assert.deepEqual(build({ assets, log: () => {} }).stale, []);
  assert.deepEqual(build({ assets, check: true, log: () => {} }).stale, []);

  // switched on, the layer is listed (it is never switched on in the repository)
  writeFileSync(path.join(assets, 'people', 'index.json'), JSON.stringify({ v: 1, enabled: true, people: {} }));
  assert.match(credits(assets).md, /person-0001/);
  writeFileSync(path.join(assets, 'people', 'index.json'), JSON.stringify({ v: 1, enabled: false, people: {} }));

  // one bad record: nothing is written and the tool exits 1 naming it
  const before = readFileSync(path.join(assets, 'CREDITS.md'), 'utf8');
  put('gen', photo({ id: 'wire-scrum', licence: 'CC BY-NC', licence_name: 'CC BY-NC 2.0' }));
  const r = spawnSync(process.execPath, [TOOL, '--assets', assets], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /gen\/items\/wire-scrum\.json: licence "CC BY-NC" is not one of the six values/);
  assert.match(r.stderr, /nothing written/);
  assert.equal(readFileSync(path.join(assets, 'CREDITS.md'), 'utf8'), before);
});

test('the hand-written part keeps its two tables readable, and the people layer in the repository is off', () => {
  const s = readStatic(path.join(ASSETS, 'credits', 'static.md'));
  assert.deepEqual(s.logos.map((r) => r.id), ['pc.png', 'lib.png', 'ndp.png', 'sc.png']);
  assert.deepEqual(s.fonts.map((r) => r.id), ['Archivo', 'Newsreader', 'Courier Prime', 'UnifrakturMaguntia']);
  for (const r of [...s.logos, ...s.fonts]) for (const k of ['author', 'source', 'licence', 'changes']) assert.ok(has(r[k]), `${r.id}: ${k}`);
  for (const f of s.logos) assert.ok(existsSync(path.join(ASSETS, 'logos', f.id)), `${f.id} is in assets/logos`);
  assert.equal(peopleEnabled(ASSETS), false);
  assert.deepEqual(RECORD_DIRS.map((d) => d.dir), ['gen', 'tex', 'portraits', 'people', 'audio']);
});
