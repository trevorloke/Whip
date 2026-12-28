// The portrait library as it is delivered (batch A5; style bible 2, section 7; the portraits seam).
// File prints of invented people only: no entry for a real person, every entry reviewed twice, every entry traceable
// to a fixed prompt, a seed and a checkpoint, and every generated candidate accounted for as kept or deleted.
// The index is exactly what tools/art/portraits.mjs writes, and the library is on only when all of that holds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
  LEDGER, SETS, PRESENTS, AGE_BANDS, HAIR, FACIAL_HAIR, COMPLEXIONS, LIKENESS, SIZES, ageBand, attributeProblems, ledgerProblems,
  readPortraitRecords, portraitIndexOf, portraitIndexText, checkPortraits, libraryOn, recordReview, CUT, wantsCut, NAME_FAMILIES,
} from '../../tools/art/portraits.mjs';
import { hash8 } from '../../tools/art/import.mjs';
import { GENERATED, problems as recordProblems, pretty } from '../../tools/credits/lib.mjs';
import { ALL_REAL } from '../../tools/real-names.mjs';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const sharp = require('sharp');
const ALLPOL = fileURLToPath(new URL('../../', import.meta.url));
const ASSETS = path.join(ALLPOL, 'assets');
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const two = (by) => new Set((by || []).filter((s) => typeof s === 'string' && s.trim())).size >= 2;

const ledger = read(LEDGER);
const recipe = read(path.join(ALLPOL, 'tools/art/localgen.json'));
const prompts = read(path.join(ALLPOL, 'tools/art/prompts.local.json'));
const index = read(path.join(ASSETS, 'portraits', 'index.json'));
const records = readPortraitRecords(ASSETS);
const byId = Object.fromEntries(records.map((r) => [r.rec.id, r.rec]));
const fictional = read(path.join(ALLPOL, 'data/npcs-fictional.json')).people;
const realIds = new Set(['data/npcs-core.json', 'data/npcs-mps.json'].flatMap((f) => read(path.join(ALLPOL, f)).map((x) => x.id)));
const promptOf = (set, id) => (prompts.sets[set] || []).find((p) => p.id === id);
const promptHash = (p) => createHash('sha256').update(`${p.prompt}\n${prompts.negative[p.negative]}`).digest('hex');

test('the index is what the tool writes, and the library is on only when every portrait has two reviewers', () => {
  assert.equal(index.v, 1);
  assert.equal(typeof index.enabled, 'boolean');
  assert.equal(readFileSync(path.join(ASSETS, 'portraits', 'index.json'), 'utf8'), portraitIndexText(portraitIndexOf(ASSETS)), 'run node tools/art/portraits.mjs index');
  const ids = Object.keys(index.portraits);
  assert.deepEqual(ids, ids.slice().sort(), 'entries are in order, so the same records always give the same bytes');
  assert.deepEqual(ids, records.map((r) => r.rec.id).sort(), 'one entry for every record and no other');
  if (index.enabled) {
    assert.ok(ids.length > 0, 'an empty library is never on');
    assert.ok(libraryOn(), 'the ledger says the library is on');
    for (const id of ids) assert.ok(two(byId[id].reviewed_by), `${id}: two different reviewers`);
  }
  // the people layer (real people's archive prints) is a separate index and stays off and empty in the repository
  assert.deepEqual(read(path.join(ASSETS, 'people', 'index.json')), { v: 1, enabled: false, people: {} });
  console.log(`portraits: ${ids.length} in the index, enabled ${index.enabled}`);
});

test('no entry is a real person: no id starts with npc_, and every id of the fictional set is an authored invented person', () => {
  const people = Object.fromEntries(fictional.map((p) => [p.id, p]));
  for (const [id, e] of Object.entries(index.portraits)) {
    assert.ok(!/^npc_/.test(id), `${id}: a real person never has a library portrait`);
    assert.ok(!realIds.has(id), `${id} is the id of a real person`);
    assert.ok(SETS.includes(e.set), `${id}: set`);
    if (e.set === 'fictional') {
      const p = people[id];
      assert.ok(p, `${id}: the fictional set holds only the fic_ people of data/npcs-fictional.json`);
      assert.equal(p.real, false, `${id} is an invented person`);
      assert.equal(e.presents, p.gender === 'f' ? 'woman' : 'man', `${id}: presents as the person does`);
      assert.equal(e.age_band, ageBand(1979 - p.born), `${id}: the age band of a person born in ${p.born}, when the file was opened in 1979`);
      if (p.lookHints) {
        assert.equal(e.glasses, p.lookHints.glasses !== 'none', `${id}: glasses as the person's look says`);
        const want = { none: 'none', moustache: 'moustache', walrus: 'moustache', beard: 'beard' }[p.lookHints.facial];
        assert.equal(e.facial_hair, want, `${id}: facial hair as the person's look says`);
      }
    } else {
      assert.ok(!/^fic_/.test(id), `${id}: only the fictional set holds fic_ ids`);
    }
    // a record's title is shown on the credits screen: it may name the invented person and nobody real
    const title = ` ${String(byId[id].title).toLowerCase()} `;
    for (const name of ALL_REAL) if (name.split(/\s+/).length >= 2) assert.ok(!title.includes(` ${name.toLowerCase()} `), `${id}: the title names ${name}`);
  }
  assert.ok(Object.values(index.portraits).filter((e) => e.set === 'fictional').length <= fictional.length);
});

test('every entry has its attributes, two reviewers, a checkpoint sha256, a prompt hash and a seed that lead back to a fixed prompt', () => {
  const checkpoint = recipe.models.portrait.checkpoint.sha256;
  for (const [id, e] of Object.entries(index.portraits)) {
    const r = byId[id];
    assert.deepEqual(attributeProblems(r), [], `${id}: attributes`);
    assert.deepEqual(recordProblems(r), [], `${id}: the record the credits read`);
    for (const k of ['set', 'presents', 'age_band', 'hair', 'glasses', 'facial_hair', 'complexion']) assert.deepEqual(e[k], r[k], `${id}: the index carries ${k} as the record has it`);
    assert.ok(PRESENTS.includes(e.presents) && AGE_BANDS.includes(e.age_band) && HAIR.includes(e.hair) && FACIAL_HAIR.includes(e.facial_hair) && COMPLEXIONS.includes(e.complexion) && typeof e.glasses === 'boolean');
    assert.equal(r.licence, GENERATED); assert.equal(r.how, 'generated');
    assert.ok(two(r.reviewed_by) && r.reviewed === true, `${id}: two reviewers`);
    assert.equal(r.checkpoint_sha256, checkpoint, `${id}: made with the recipe's checkpoint`);
    assert.equal(r.model_licence, recipe.models.portrait.checkpoint.licence);
    assert.equal(r.model, recipe.models.portrait.credit.model);
    assert.match(r.prompt_hash, /^[0-9a-f]{64}$/);
    assert.ok(Number.isInteger(r.seed));
    // the ledger says which candidate this is; the prompt file holds that candidate's fixed prompt and seed
    const k = ledger.sets[e.set].kept.find((x) => x.id === id);
    assert.ok(k, `${id}: kept in the ledger`);
    const p = promptOf(k.prompt_set, k.candidate);
    assert.ok(p, `${id}: ${k.prompt_set}/${k.candidate} is a prompt in prompts.local.json`);
    assert.equal(r.seed, p.seed, `${id}: the seed of its prompt`);
    assert.equal(r.prompt_hash, promptHash(p), `${id}: the hash of its prompt and negative line`);
    assert.equal(p.presents, e.presents, `${id}: the prompt asked for a ${e.presents}`);
    // An authored person's print is the age the person is. A print of the player or pool set belongs to nobody, so it
    // is filed under the age it reads as: the band asked for, or the one beside it when both reviewers read it so,
    // and then the ledger says so in "rebanded" (the band that was asked, and why it moved).
    if (e.set === 'fictional' || k.rebanded === undefined) {
      assert.equal(p.age_band, e.age_band, `${id}: the prompt asked for that age band`);
    } else {
      assert.ok(typeof k.rebanded === 'string' && k.rebanded.length >= 8 && k.rebanded.includes(p.age_band), `${id}: "rebanded" names the band that was asked (${p.age_band}) and says why`);
      // one print was moved two bands by the lead at full size (asked 60 and over; reads about forty-five)
      const far = { 'pool-w40-14': 2 };
      assert.equal(Math.abs(AGE_BANDS.indexOf(p.age_band) - AGE_BANDS.indexOf(e.age_band)), far[id] || 1, `${id}: filed one band from the one asked, never further unless it is named here`);
    }
    assert.deepEqual([...new Set(r.reviewed_by)].sort(), [...new Set(k.reviewed_by)].sort(), `${id}: the reviewers the ledger records`);
    // the likeness check is the owner's: every generated face says where it stands, as the ledger does
    assert.ok(LIKENESS.includes(r.owner_likeness_review), `${id}: owner_likeness_review is ${LIKENESS.join(' or ')}`);
    assert.equal(r.owner_likeness_review, k.owner_likeness_review, `${id}: the owner's likeness review as the ledger records it`);
    assert.match(r.changes, /Depicts no real person/);
    assert.deepEqual(Object.keys(e.credit).sort(), ['author', 'licence']);
    assert.equal(e.credit.licence, GENERATED);
  }
});

test('the player\'s contact sheet: at least five prints in every cell, and at least two of the five are not light-skinned', () => {
  const player = Object.values(index.portraits).filter((e) => e.set === 'player');
  assert.ok(player.length >= 40, `${player.length} prints`);
  for (const sex of PRESENTS) for (const band of AGE_BANDS) {
    const cell = player.filter((e) => e.presents === sex && e.age_band === band);
    assert.ok(cell.length >= 5, `${sex}, ${band}: ${cell.length} prints`);
    assert.ok(cell.filter((e) => e.complexion >= 3).length >= 2, `${sex}, ${band}: a player of any background finds a face`);
    assert.ok(cell.some((e) => e.complexion <= 2), `${sex}, ${band}: a player of any background finds a face`);
  }
});

test('the pool: twelve prints to a cell at most, and every one filed by what it shows', () => {
  const pool = Object.entries(index.portraits).filter(([, e]) => e.set === 'pool');
  const cells = [];
  for (const sex of PRESENTS) for (const band of AGE_BANDS) {
    const cell = pool.filter(([, e]) => e.presents === sex && e.age_band === band);
    assert.ok(cell.length <= 12, `${sex}, ${band}: ${cell.length} prints`);
    for (const [id] of cell) assert.match(id, new RegExp(`^pool-${sex[0]}${band.slice(0, 2)}-\\d\\d$`), `${id}: its id says its cell`);
    cells.push(cell.length);
  }
  assert.ok(Object.keys(index.portraits).length <= 161 + 2, 'the plan\'s 161, and two more on the player\'s sheet');
  console.log(`pool: ${pool.length} prints; men ${cells.slice(0, 4).join(', ')}; women ${cells.slice(4).join(', ')}`);
});

test('surnames: every one in data/names.json belongs to one family, and every print of the pool can carry at least one', () => {
  const all = Object.values(read(path.join(ALLPOL, 'data/names.json')).last).flatMap((byLang) => Object.values(byLang).flat());
  const familyOf = new Map();
  assert.deepEqual(Object.keys(ledger.name_families), NAME_FAMILIES);
  for (const [family, names] of Object.entries(ledger.name_families)) for (const n of names) {
    assert.ok(!familyOf.has(n), `${n} is in ${familyOf.get(n)} and in ${family}`);
    familyOf.set(n, family);
  }
  assert.deepEqual([...familyOf.keys()].sort(), [...new Set(all)].sort(), 'the same surnames, no more and no fewer');
  for (const k of ledger.sets.pool.kept) {
    assert.ok(k.names.length >= 1 && k.names.every((n) => NAME_FAMILIES.includes(n)), `${k.id}: names`);
    if (index.portraits[k.id]) assert.deepEqual(index.portraits[k.id].names, k.names, `${k.id}: the index says it too, for whoever gives prints to people`);
  }
  for (const e of Object.values(index.portraits)) if (e.set !== 'pool') assert.equal(e.names, undefined);
  console.log(`pool by family (men, women): ${NAME_FAMILIES.map((f) => `${f} ${PRESENTS.map((s) => ledger.sets.pool.kept.filter((k) => k.presents === s && k.names.includes(f)).length).join('+')}`).join(', ')}`);
});

test('byline cuts: one baked halftone for each press person and each print of the pool, made from the print delivered today', async () => {
  const want = new Set(wantsCut(records));
  for (const p of fictional) if (['reporter', 'media'].includes(p.kind) && index.portraits[p.id]) assert.ok(want.has(p.id), `${p.id} is press`);
  for (const [id, e] of Object.entries(index.portraits)) {
    if (!want.has(id)) { assert.equal(e.cut, undefined, `${id}: no byline cut`); continue; }
    assert.ok(e.cut, `${id}: run node tools/art/portraits.mjs cuts`);
    assert.deepEqual([e.cut.w, e.cut.h], [CUT.w, CUT.h]);
    const buf = readFileSync(path.join(ASSETS, 'portraits', e.cut.file));
    assert.ok(buf.length <= CUT.cap, `${id}: ${buf.length} bytes`);
    const m = await sharp(buf).metadata();
    assert.deepEqual([m.width, m.height], [CUT.w, CUT.h]);
    assert.equal(byId[id].files.find((f) => f.layer === 'cut').from, e.files['512'], `${id}: made from this print`);
    // dots: ink and paper, not a smooth grey
    assert.ok((await sharp(buf).greyscale().stats()).channels[0].stdev > 45, `${id}: a halftone`);
  }
});

// the delivered library is measured once for the two tests that ask about it
let measured = null;
const library = () => (measured ||= checkPortraits({ assets: ASSETS }));

test('all the portraits together stay under 3,500,000 bytes', async () => {
  assert.ok((await library()).total < 3500000);
});

test('every print is delivered at 512x640 and 256x320 as a one-channel AVIF under its cap, named with the hash of its bytes', async () => {
  const c = await library();
  assert.deepEqual(c.problems, []);
  let n = 0;
  for (const [id, e] of Object.entries(index.portraits)) {
    assert.deepEqual(Object.keys(e.files), SIZES.map((s) => String(s.w)).sort((a, b) => a - b), `${id}: both sizes`);
    assert.equal(e.w, 512); assert.equal(e.h, 640); assert.match(e.avg, /^#([0-9a-f]{2})\1\1$/, `${id}: a grey average`);
    for (const s of SIZES) {
      const name = e.files[String(s.w)];
      const buf = readFileSync(path.join(ASSETS, 'portraits', name));
      const m = /^([a-z0-9_-]+)-(\d+)\.([0-9a-f]{8})\.avif$/.exec(name);
      assert.ok(m, `${name} is named <id>-<width>.<hash8>.avif`);
      assert.equal(m[1], id); assert.equal(Number(m[2]), s.w); assert.equal(m[3], hash8(buf), `${name} carries the hash of its own bytes`);
      const meta = await sharp(buf).metadata();
      assert.equal(meta.width, s.w); assert.equal(meta.height, s.h); assert.equal(meta.format, 'heif');
      assert.ok(buf.length <= s.cap, `${name} is ${buf.length} bytes, over ${s.cap}`);
      // a file print has a white border of 4 per cent: the corner is paper, the middle is not
      const raw = await sharp(buf).greyscale().raw().toBuffer();
      assert.ok(raw[0] > 225 && raw[raw.length - 1] > 225, `${name}: a white border`);
      const st = await sharp(buf).greyscale().stats();
      assert.ok(st.channels[0].stdev > 25, `${name}: a picture, not a blank`);
      n++;
    }
  }
  const stray = readdirSync(path.join(ASSETS, 'portraits')).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  assert.deepEqual(stray, [], 'only AVIF prints are delivered: no raw generated picture is in the repository');
  console.log(`portraits: ${n} files, ${c.total} bytes`);
});

test('the ledger accounts for every generated candidate, and no picture is given to two portraits', () => {
  assert.equal(ledger.v, 1);
  assert.ok(['on', 'off'].includes(ledger.library), 'the owner\'s one word');
  const allKept = [];
  for (const [name, set] of Object.entries(ledger.sets)) {
    assert.ok(SETS.includes(name), `${name} is a set`);
    assert.deepEqual(ledgerProblems(set, name), [], `${name}: the ledger`);
    const full = (c) => (c.includes('/') ? c : `${set.prompt_sets[0]}/${c}`);
    const written = set.prompt_sets.flatMap((ps) => (prompts.sets[ps] || []).map((p) => `${ps}/${p.id}`));
    // "pending": prompts of a queued job that has not made its picture yet; they are neither kept nor deleted
    const pending = (set.pending || []).map(full);
    for (const c of pending) assert.ok(written.includes(c), `${name}: the pending candidate ${c} is a prompt`);
    const generated = written.filter((c) => !pending.includes(c));
    assert.ok(generated.length > 0, `${name}: its prompt sets exist`);
    // a print the player set gave to the pool is counted where it was generated, and is on that set's list
    for (const k of set.kept.filter((x) => x.from_player)) {
      const was = (ledger.sets.player.for_pool || []).find((x) => x.id === k.from_player);
      assert.ok(was && was.candidate === k.candidate && was.prompt_set === k.prompt_set, `${name}/${k.id}: ${k.from_player} was put by for the pool`);
    }
    const own = set.kept.filter((k) => !k.from_player);
    const kept = own.map((k) => `${k.prompt_set}/${k.candidate}`);
    const deleted = Object.keys(set.deleted).map(full);
    assert.equal(new Set(kept).size, kept.length, `${name}: no candidate is kept twice`);
    // "for_pool": good prints that left a full cell of the player set to make room; the pool batch takes them
    const pool = (set.for_pool || []).map((k) => `${k.prompt_set}/${k.candidate}`);
    assert.deepEqual([...kept, ...deleted, ...pool].sort(), generated.slice().sort(), `${name}: every generated candidate is kept, deleted with a reason, or put by for the pool`);
    for (const k of set.for_pool || []) assert.ok(!byId[k.id], `${name}/${k.id}: put by for the pool, so not in the library`);
    assert.deepEqual(set.counts, { generated: generated.length, kept: set.kept.length, deleted: deleted.length, ...(pool.length ? { for_pool: pool.length } : {}), ...(pending.length ? { pending: pending.length } : {}) }, `${name}: the counts`);
    for (const why of Object.values(set.deleted)) assert.ok(typeof why === 'string' && why.length >= 8, `${name}: a deleted candidate says why`);
    for (const k of set.kept) {
      assert.ok(!/^npc_/.test(k.id));
      assert.ok(LIKENESS.includes(k.owner_likeness_review), `${name}/${k.id}: owner_likeness_review is ${LIKENESS.join(' or ')}`);
      assert.ok(two(k.reviewed_by) || !byId[k.id], `${name}/${k.id}: a portrait with one review is not in the repository`);
      if (two(k.reviewed_by)) assert.ok(byId[k.id], `${name}/${k.id}: reviewed twice and built`);
    }
    if (name === 'fictional') {
      // every authored invented person has a portrait or a stated reason for having none
      for (const p of fictional) assert.ok(set.kept.some((k) => k.id === p.id) || (set.without && typeof set.without[p.id] === 'string' && set.without[p.id].length >= 8), `${p.id}: kept, or listed under "without" with the reason`);
      for (const id of Object.keys(set.without || {})) assert.ok(!set.kept.some((k) => k.id === id), `${id} is both kept and without`);
    }
    allKept.push(...set.kept);
  }
  assert.deepEqual(records.map((r) => r.rec.id).sort(), allKept.filter((k) => two(k.reviewed_by)).map((k) => k.id).sort(), 'the records are the kept portraits that were reviewed twice');
  for (const s of ledger.reviews) { assert.ok(s.name && s.what && /^\d{4}-\d\d-\d\d$/.test(s.date)); }
  // one generated picture, one portrait: no two entries share a file, a prompt and seed, or the same bytes
  const seen = new Map();
  for (const [id, e] of Object.entries(index.portraits)) {
    const r = byId[id];
    for (const key of [...Object.values(e.files), `${r.prompt_hash}:${r.seed}`, ...Object.values(e.files).map((f) => f.split('.')[1])]) {
      assert.ok(!seen.has(key), `${id} and ${seen.get(key)} share ${key}`);
      seen.set(key, id);
    }
  }
});

test('in a scratch library: one review switches the library off, a real person is never listed, and the empty library is the first file', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'portraits-'));
  const assets = path.join(dir, 'assets');
  mkdirSync(path.join(assets, 'portraits', 'items'), { recursive: true });
  const rec = (id, by, extra = {}) => ({
    id, kind: 'portrait', title: 'File print', set: 'pool', names: ['british'], presents: 'woman', age_band: '40 to 49', hair: 'brown', glasses: false, facial_hair: 'none', complexion: 2,
    files: [{ file: `${id}-512.00000000.avif`, type: 'avif', w: 512, h: 640 }, { file: `${id}-256.00000000.avif`, type: 'avif', w: 256, h: 320 }], w: 512, h: 640, avg: '#808080',
    how: 'generated', author: 'AllPol project', source: 'tools/art/localgen.py', licence: GENERATED, changes: 'Depicts no real person.',
    model: 'a model', model_licence: 'a licence', checkpoint_sha256: 'a'.repeat(64), prompt_hash: 'b'.repeat(64), seed: 7, reviewed: by.length > 0, reviewed_by: by, ...extra,
  });
  const put = (r) => writeFileSync(path.join(assets, 'portraits', 'items', `${r.id}.json`), pretty(r));
  try {
    assert.equal(portraitIndexText(portraitIndexOf(assets, { on: true })), '{"v":1,"enabled":false,"portraits":{}}\n', 'the empty library is the file V0 committed, and is off');
    put(rec('pool-w40-01', ['A. First', 'B. Second']));
    let ix = portraitIndexOf(assets, { on: true });
    assert.equal(ix.enabled, true);
    assert.deepEqual(Object.keys(ix.portraits), ['pool-w40-01']);
    assert.equal(portraitIndexOf(assets, { on: false }).enabled, false, 'the owner\'s word switches it off');
    assert.equal(JSON.parse(portraitIndexText(ix)).portraits['pool-w40-01'].files['256'], 'pool-w40-01-256.00000000.avif');
    // a second portrait seen by one person only: the whole library goes off
    put(rec('pool-w40-02', ['A. First']));
    ix = portraitIndexOf(assets, { on: true });
    assert.equal(ix.enabled, false, 'one portrait with one review switches the library off');
    put(rec('pool-w40-02', ['A. First', 'A. First']));
    assert.equal(portraitIndexOf(assets, { on: true }).enabled, false, 'the same name twice is one reviewer');
    put(rec('pool-w40-02', ['A. First', 'C. Third']));
    assert.equal(portraitIndexOf(assets, { on: true }).enabled, true);
    // a record for a real person is never listed, whatever it says
    put(rec('npc_joe_clark', ['A. First', 'B. Second']));
    ix = portraitIndexOf(assets, { on: true });
    assert.deepEqual(Object.keys(ix.portraits), ['pool-w40-01', 'pool-w40-02']);
    assert.ok(attributeProblems(rec('npc_joe_clark', ['A', 'B'])).some((p) => /real person never has a library portrait/.test(p)));
    assert.ok(attributeProblems(rec('fic_someone', ['A', 'B'])).some((p) => /only the fictional set holds fic_ ids/.test(p)));
    assert.ok(attributeProblems(rec('pool-x', ['A', 'B'], { hair: 'purple' })).length === 1);
    assert.deepEqual(attributeProblems(rec('pool-w40-01', ['A', 'B'])), []);
    // the ledger refuses a candidate that is both kept and deleted, or given to two portraits
    const k = (id, candidate) => ({ id, candidate, prompt_set: 'p', eyes: [0.5, 0.38], head: 1, presents: 'man', age_band: '40 to 49', hair: 'dark', glasses: false, facial_hair: 'none', complexion: 2, names: ['british'], reviewed_by: ['A', 'B'], owner_likeness_review: 'pending' });
    assert.deepEqual(ledgerProblems({ kept: [k('pool-m40-01', 'c1'), k('pool-m40-02', 'c2')], deleted: { c3: 'reads too young' } }, 'pool'), []);
    assert.ok(ledgerProblems({ kept: [{ ...k('pool-m40-01', 'c1'), owner_likeness_review: undefined }], deleted: {} }, 'pool').some((p) => /owner_likeness_review/.test(p)));
    assert.ok(ledgerProblems({ kept: [k('pool-m40-01', 'c1'), k('pool-m40-02', 'c1')], deleted: {} }, 'pool').some((p) => /given to two portraits/.test(p)));
    assert.ok(ledgerProblems({ kept: [k('pool-m40-01', 'c1')], deleted: { c1: 'reads too young' } }, 'pool').some((p) => /also on the deleted list/.test(p)));
    assert.ok(ledgerProblems({ kept: [k('npc_joe_clark', 'c1')], deleted: {} }, 'pool').some((p) => /real person/.test(p)));
    // the pool may take a print the player set put by; it says so, and only the pool may
    const lent = { ...k('pool-m40-01', 'c1'), prompt_set: 'another', from_player: 'player-m40-09' };
    assert.deepEqual(ledgerProblems({ prompt_sets: ['p'], kept: [lent], deleted: {} }, 'pool'), []);
    assert.ok(ledgerProblems({ prompt_sets: ['p'], kept: [{ ...lent, from_player: undefined }], deleted: {} }, 'pool').some((p) => /prompt_set names one/.test(p)));
    assert.ok(ledgerProblems({ prompt_sets: ['p'], kept: [{ ...lent, id: 'player-m40-01' }], deleted: {} }, 'player').some((p) => /only the pool takes/.test(p)));
    // a print of the player or pool set may be filed under the band it reads as; an authored person's never is
    assert.deepEqual(ledgerProblems({ kept: [{ ...k('player-m50-01', 'c1'), age_band: '50 to 59', rebanded: 'asked 40 to 49; reads in his fifties', names: undefined }], deleted: {} }, 'player'), []);
    assert.ok(ledgerProblems({ kept: [{ ...k('pool-m40-01', 'c1'), names: [] }], deleted: {} }, 'pool').some((p) => /families of surnames/.test(p)));
    assert.ok(ledgerProblems({ kept: [k('player-m40-01', 'c1')], deleted: {} }, 'player').some((p) => /families of surnames/.test(p)));
    assert.ok(ledgerProblems({ kept: [{ ...k('fic_someone', 'c1'), rebanded: 'asked 40 to 49; reads older' }], deleted: {} }, 'fictional').some((p) => /rebanded/.test(p)));
    assert.ok(ledgerProblems({ kept: [{ ...k('player-m50-01', 'c1'), rebanded: '' }], deleted: {} }, 'player').some((p) => /rebanded/.test(p)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(ageBand(33), '30 to 39'); assert.equal(ageBand(40), '40 to 49'); assert.equal(ageBand(55), '50 to 59'); assert.equal(ageBand(71), '60 and over');
});

// Matching (which person shows which print) is fixed in art/people.js, which the visual chain lands in batch V1b.
// Until it is there, what this library guarantees is tested above: an authored invented person's portrait carries
// that person's id, ids are unique, and no two entries share a picture, so matching by id cannot give one print to
// two people. When art/people.js exists, its own rules are checked here against the real index.
const PEOPLE_JS = path.join(ALLPOL, 'art', 'people.js');
test('a review is recorded for the faces on the reviewer\'s sheet only, and a face deleted at it leaves with its reason', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'portraits-review-'));
  try {
    const file = path.join(dir, 'ledger.json');
    const k = (id) => ({ id, candidate: `${id}-a`, prompt_set: 'p', eyes: [0.5, 0.38], head: 1, presents: 'man', age_band: '40 to 49', hair: 'dark', glasses: false, facial_hair: 'none', complexion: 2, reviewed_by: ['First'], owner_likeness_review: 'pending' });
    writeFileSync(file, JSON.stringify({ v: 1, library: 'on', reviews: [], sets: { fictional: { prompt_sets: ['p'], counts: { generated: 4, kept: 3, deleted: 1 }, kept: [k('fic_a'), k('fic_b'), k('fic_c')], deleted: { 'fic_d-a': 'reads too young' }, without: {} } } }));
    assert.throws(() => recordReview({ name: 'Second', only: ['fic_a', 'fic_b'], remove: ['fic_b'], ledger: file }), /say why/);
    assert.throws(() => recordReview({ name: 'Second', only: ['fic_zzz'], ledger: file }), /not kept/);
    recordReview({ name: 'Second', only: ['fic_a', 'fic_b'], remove: ['fic_b'], why: 'reads as present-day', ledger: file });
    let set = JSON.parse(readFileSync(file, 'utf8')).sets.fictional;
    assert.deepEqual(set.kept.map((x) => [x.id, x.reviewed_by.length]), [['fic_a', 2], ['fic_c', 1]], 'the face that was not on the sheet keeps one review');
    assert.match(set.deleted['fic_b-a'], /reads as present-day \(deleted by Second\)/);
    assert.match(set.without.fic_b, /reads as present-day/);
    assert.deepEqual(set.counts, { generated: 4, kept: 2, deleted: 2 });
    assert.deepEqual(ledgerProblems(set, 'fictional'), []);
    // the owner's likeness review is recorded the same way, and nobody is counted twice as a reviewer
    recordReview({ name: 'Second', likeness: 'passed', only: ['fic_a'], ledger: file });
    set = JSON.parse(readFileSync(file, 'utf8')).sets.fictional;
    assert.deepEqual(set.kept.map((x) => [x.reviewed_by.length, x.owner_likeness_review]), [[2, 'passed'], [1, 'pending']]);
    assert.throws(() => recordReview({ name: 'Second', likeness: 'maybe', ledger: file }), /--likeness/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('matching: a person never receives another person\'s print', { skip: existsSync(PEOPLE_JS) ? false : 'art/people.js lands with batch V1b; tests/art/people.test.js covers its rules' }, async () => {
  const people = await import(new URL('../../art/people.js', import.meta.url));
  assert.equal(typeof people.portraitFor, 'function', 'art/people.js exports portraitFor(who)');
  // against the real index: the player holds exactly the print they chose, an authored person their own or none, and
  // an invented person the game makes is never lent a print of the player's sheet or of an authored person
  people.setPortraitLibrary(index);
  try {
    const mine = Object.keys(index.portraits).filter((id) => index.portraits[id].set === 'player');
    for (const id of mine) {
      people.bindPeople({ state: { seed: 1, date: '1979-06-04', player: { id: 'pc_1', look: { v: 2, portrait: id } } }, cardOf: () => null });
      assert.equal(people.portraitFor({ id: 'pc_1', kind: 'player', name: 'Peg Hollis', look: { v: 2, portrait: id } }).id, id);
    }
    for (const [n, gender] of ['f', 'm'].entries()) for (const born of [1945, 1935, 1925, 1912]) {
      const p = people.portraitFor({ id: `gen_${n}${born}`, name: 'An aide', gender, born, job: { kind: 'staff', role: 'riding_organizer' } });
      assert.ok(p === null || index.portraits[p.id].set === 'pool', `an aide born in ${born} was given ${p && p.id}`);
    }
    for (const p of fictional) {
      const got = people.portraitFor(p);
      assert.ok(got === null || got.id === p.id, `${p.id} was given ${got && got.id}`);
    }
  } finally {
    people.setPortraitLibrary(null); people.bindPeople({ state: null, cardOf: null });
  }
});
