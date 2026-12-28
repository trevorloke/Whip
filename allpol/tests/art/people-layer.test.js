// The archive layer for real people (batches A6 and A12): built, switched off, and empty of pictures.
// Every branch of the repository is previewed in public, so a photograph committed is a photograph published. Until the
// owner says yes, assets/people/ holds the empty index and credit records (text) only. The census is
// tools/art/people_census.py and its answers are kept outside the repository; tools/art/people_import.py places prints
// and refuses to run without the owner's word. Nothing here touches the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ALLPOL, OUTSIDE, problems, licenceClass, fileNames, peopleEnabled } from '../../tools/credits/lib.mjs';
import { credits } from '../../tools/credits/build.mjs';

const ASSETS = path.join(ALLPOL, 'assets');
const DIR = path.join(ASSETS, 'people');
const ITEMS = path.join(DIR, 'items');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const records = existsSync(ITEMS) ? readdirSync(ITEMS).map((f) => ({ f, rec: json(path.join(ITEMS, f)) })) : [];
const real = new Map([...json(path.join(ALLPOL, 'data/npcs-core.json')), ...json(path.join(ALLPOL, 'data/npcs-mps.json'))].filter((p) => p.real).map((p) => [p.id, p]));
const py = (tool, ...args) => spawnSync('python3', ['-I', path.join(ALLPOL, 'tools/art', tool), ...args], { encoding: 'utf8', timeout: 120000 });

test('the index is disabled and empty, byte for byte', () => {
  assert.equal(readFileSync(path.join(DIR, 'index.json'), 'utf8').trim(), '{"v":1,"enabled":false,"people":{}}');
  assert.equal(peopleEnabled(ASSETS), false);
});

test('assets/people holds the index and text records only: no image, on disk or tracked', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(DIR, path.join(d, e.name)).split(path.sep).join('/')]));
  const ok = /^(index\.json|items\/npc_[a-z0-9_]+\.json)$/;
  assert.deepEqual(walk(DIR).filter((f) => !ok.test(f)), []);
  const git = spawnSync('git', ['ls-files', 'assets/people'], { cwd: ALLPOL, encoding: 'utf8' });
  if (git.status === 0) assert.deepEqual(git.stdout.split('\n').filter(Boolean).map((f) => f.replace('assets/people/', '')).filter((f) => !ok.test(f)), []);
  // a picture written into a record as text would be a picture all the same
  for (const { f } of records) assert.doesNotMatch(readFileSync(path.join(ITEMS, f), 'utf8'), /data:image|;base64,/, f);
});

test('every record is of a real person in the game, under an accepted licence, and says that nothing is placed', () => {
  for (const { f, rec } of records) {
    assert.equal(f, `${rec.id}.json`);
    assert.match(rec.id, /^npc_[a-z0-9_]+$/);
    assert.ok(real.has(rec.id), `${rec.id} is a real person in the game's data`);
    assert.equal(rec.person, real.get(rec.id).name);
    assert.deepEqual(problems(rec, f), []);
    assert.ok(OUTSIDE.includes(rec.licence), `${f}: ${rec.licence}`);
    assert.equal(licenceClass(rec.licence_name), rec.licence);
    assert.match(rec.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, f);
    assert.equal(rec.placed, false, f);
    for (const n of fileNames(rec)) assert.ok(!existsSync(path.join(DIR, n)), `${n} is not in the repository`);
    assert.ok([true, false, null].includes(rec.living), `${f}: living, dead or not known`);
    assert.doesNotMatch(rec.identity, /to be confirmed/, `${f}: tied to the person by more than a name or a category`);
  }
});

test('a basis that rests on Crown copyright, a term, a government or an archive is marked to be checked, with the source\'s words', () => {
  for (const { f, rec } of records) {
    assert.ok(['as stated', 'basis to be checked'].includes(rec.basis_check), f);
    assert.equal(rec.basis_stated.licence, rec.licence_name, f);
    if (/Crown|Canadian term|United States|government|archive/i.test(rec.basis)) assert.equal(rec.basis_check, 'basis to be checked', `${f}: ${rec.basis}`);
  }
});

test('the credits name nobody from this layer while it is off', () => {
  const c = credits(ASSETS);
  assert.deepEqual(c.problems, []);
  for (const text of [c.md, JSON.stringify(c.json), readFileSync(path.join(ASSETS, 'CREDITS.md'), 'utf8'), readFileSync(path.join(ASSETS, 'credits.json'), 'utf8')]) {
    assert.doesNotMatch(text, /\bnpc_[a-z]/);
    for (const { rec } of records) assert.ok(!text.includes(rec.source), `${rec.id} is not credited`);
  }
});

test('the importer refuses without the owner\'s word, before it reads or writes anything', () => {
  const before = readFileSync(path.join(DIR, 'index.json'), 'utf8');
  for (const args of [[], ['/nonexistent'], ['/nonexistent', '--enable']]) {
    const r = py('people_import.py', ...args);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /not run/);
    assert.match(r.stderr, /--owner-said-yes/);
    assert.equal(r.stdout, '');
  }
  assert.equal(readFileSync(path.join(DIR, 'index.json'), 'utf8'), before);
  // and no script, workflow or package command passes the flag
  assert.doesNotMatch(readFileSync(path.join(ALLPOL, 'package.json'), 'utf8'), /owner-said-yes/);
});

test('both tools pass their own checks, and the census will not write inside the repository', () => {
  for (const t of ['people_census.py', 'people_import.py']) {
    const r = py(t, '--self-test');
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }
  const r = py('people_census.py', DIR, '--offline', '--count', '1');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /outside the repository/);
});

test('offline with nothing kept, the census says that it did not ask, never that there is nothing', () => {
  const out = mkdtempSync(path.join(tmpdir(), 'people-census-'));
  try {
    const items = path.join(out, 'items');
    const r = py('people_census.py', out, '--offline', '--only', 'npc_joe_clark', '--items', items);
    assert.equal(r.status, 0, r.stderr);
    const c = json(path.join(out, 'census.json'));
    assert.equal(c.people.length, 1);
    assert.equal(c.people[0].id, 'npc_joe_clark');
    assert.match(c.people[0].result, /incomplete/);
    assert.equal(c.people[0].best, null);
    assert.equal(c.counts.incomplete, 1);
    assert.equal(c.people[0].asked_in_full, false);
    assert.equal(c.counts.asked_in_full, 0);
    assert.deepEqual(readdirSync(items), []);
    assert.match(r.stdout, /requests made: 0/);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
