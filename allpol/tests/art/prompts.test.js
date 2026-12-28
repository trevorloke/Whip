// The picture prompts in the provider's form (design/REALISM-PLAN.md, section 7): every prompt in tools/art/prompts.json
// is the family's fixed prefix + a subject + the family's fixed suffix from the server's style.js, asks for a photograph
// (or, for a newspaper cartoon, an ink drawing of objects), names no real outlet, person or building, carries nothing
// that identifies the project, and never asks for lettering. A slot that shows a real place has no prompt at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { FAMILY_BLOCKS, STYLE_VERSION, composeFamilyPrompt } from '../../../functions/allpol/api/_lib/art/style.js';
import { ALL_REAL, realHit } from '../../tools/real-names.mjs';
import { buildingHit } from '../../tools/art/real-buildings.mjs';
import { main as generate, subjectOf } from '../../tools/art/generate.mjs';
import { MORE_SLOTS } from '../../art/plates.js';

const root = new URL('../../', import.meta.url);
const prompts = JSON.parse(readFileSync(new URL('tools/art/prompts.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('assets/plates/manifest.json', root), 'utf8'));
const local = JSON.parse(readFileSync(new URL('tools/art/prompts.local.json', root), 'utf8'));
const plan = JSON.parse(readFileSync(new URL('design/realism/assets.json', root), 'utf8')).pictures;
const ASPECTS = ['16:9', '4:3', '3:2', '1:1', '2:1', '3:1', '4:1', '3:4', '4:5'];
// politicians of the period and since: never in a prompt (the generated pictures show places, never people)
const PEOPLE = ['Clark', 'Trudeau', 'Broadbent', 'Turner', 'Mulroney', 'Chrétien', 'Chretien', 'Lévesque', 'Levesque', 'Davis', 'Lougheed', 'Blakeney', 'Diefenbaker', 'Pearson', 'Stanfield', 'Crosbie', 'MacDonald', 'Lalonde', 'Ryan', 'Carter', 'Reagan', 'Thatcher', 'Queen', 'Elizabeth', 'Schreyer', 'Jeanne Sauvé', 'Campbell', 'Martin', 'Harper'];

test('style.js is the single source: six blocks and version two', () => {
  assert.equal(STYLE_VERSION, 2);
  assert.deepEqual(Object.keys(FAMILY_BLOCKS).sort(), ['ink', 'plate', 'wire']);
  for (const b of Object.values(FAMILY_BLOCKS)) {
    assert.ok(b.prefix.length > 100 && b.suffix.length > 100);
    assert.match(b.prefix, /: $/, 'a prefix ends ready for the subject');
    assert.match(b.suffix, /^ .*\.$/, 'a suffix starts with a space and ends a sentence');
  }
  assert.throws(() => composeFamilyPrompt('photo', 'x'));
});

test('the blocks ask for photographs, in the words the local recipe was measured with', () => {
  const look = local.form.scene.split(', ').filter((w) => !/subject|one clause|canada/.test(w));
  assert.deepEqual(look, ['press photograph', '35mm film', 'available light', 'grain', 'muted colour']);
  const { plate, wire, ink } = FAMILY_BLOCKS;
  for (const w of look) assert.ok(plate.prefix.includes(w), `a plate is a ${w}`);
  for (const w of look.slice(0, 4)) assert.ok(wire.prefix.includes(w), `a wire picture is a ${w}`);
  assert.match(plate.prefix, /^Colour /);
  assert.match(wire.prefix, /^Black and white /);
  for (const b of [plate, wire]) {
    assert.doesNotMatch(b.prefix + b.suffix, /gouache|poster|flat|hard-edged|brush|travel|palette|\bno photographic/i, 'nothing of the first style is left');
    assert.match(b.suffix, /seen from behind or far away, never facing the camera/, 'the people line');
    assert.match(b.suffix, /No real person\. No real, recognisable building or landmark\.$/);
    // every word of the local negative line but the two that the people line answers instead
    for (const w of local.negative.scene.split(', ').filter((x) => x !== 'people' && x !== 'crowd')) assert.ok(b.suffix.includes(w), `the exclusions name "${w}"`);
  }
  assert.match(ink.suffix, /No people, no faces, no caricature, no lettering/);
});

test('every prompt is prefix + subject + suffix, and the subject asks for no lettering', () => {
  assert.ok(prompts.length >= 40);
  for (const p of prompts) {
    const b = FAMILY_BLOCKS[p.family];
    assert.ok(b, `${p.id}: family ${p.family}`);
    assert.ok(p.prompt.startsWith(b.prefix), `${p.id} starts with its prefix`);
    assert.ok(p.prompt.endsWith(b.suffix), `${p.id} ends with its suffix`);
    const subject = p.prompt.slice(b.prefix.length, p.prompt.length - b.suffix.length);
    assert.equal(subjectOf(p), subject);
    assert.ok(subject.length > 40, `${p.id}: a real subject`);
    if (p.family !== 'ink') assert.match(subject, /\b1979\b/, `${p.id}: the exclusions speak of the year given, so a photograph gives one`);
    assert.equal(composeFamilyPrompt(p.family, subject), p.prompt);
    assert.doesNotMatch(subject, /letter(s|ing)?\b|\btext\b|\bwords?\b|caption|headline|slogan|that says|reading|spell|written|logo|signature|\bnumbers?\b|numeral|\bdigits?\b|placard|banner|\bsigns?\b|\bposter|\blabels?\b/i, `${p.id}: the subject asks for nothing to read`);
    if (p.family === 'ink') assert.doesNotMatch(subject, /\b(people|person|figures?|crowd|man|woman)\b/i, `${p.id}: an ink drawing shows objects`);
  }
});

test('no prompt names a real outlet or person, the project, a site or an address', () => {
  for (const p of prompts) {
    for (const name of ALL_REAL) {
      const words = name.split(/\s+/);
      if (words.length >= 2 || /^[A-Z0-9-]{3,}$/.test(name)) {
        const hit = realHit(p.prompt, [name]) || (words.length >= 2 && p.prompt.toLowerCase().includes(name.toLowerCase()) ? name : null);
        assert.equal(hit, null, `${p.id} names ${name}`);
      }
    }
    for (const who of PEOPLE) assert.ok(!new RegExp(`\\b${who}\\b`, 'i').test(p.prompt), `${p.id} names ${who}`);
    assert.doesNotMatch(p.prompt, /allpol|whip/i, `${p.id}: no project name`);
    assert.doesNotMatch(p.prompt, /https?:|www\.|\.(com|ca|org|net|dev)\b/i, `${p.id}: no URL`);
    assert.doesNotMatch(p.prompt, /\S+@\S+\.\S+/, `${p.id}: no email`);
  }
});

test('no prompt names or describes a real building, and the list that says so works', () => {
  for (const p of prompts) assert.equal(buildingHit(subjectOf(p)), null, `${p.id}: ${subjectOf(p)}`);
  for (const bad of ['The Peace Tower at dusk', 'the parliament buildings in Ottawa', 'the empty chamber of the House of Commons', 'an empty upper-house chamber of red benches', 'a severe stone courthouse',
    'an iron lattice tower beyond the river', 'a white domed capitol', 'a tall Gothic clock tower', 'the front of a central bank', 'a long stone vice-regal residence', 'a castle and cathedral above a river']) assert.ok(buildingHit(bad), bad);
  for (const good of ['a white wooden church on a hill', 'a barn and a silo', 'an empty arena', 'a hotel ballroom', 'rows of company houses up the slope of the hill']) assert.equal(buildingHit(good), null, good);
});

test('ids are unique kebab-case slots of the game, each at the shape its picture is delivered in', () => {
  const ids = prompts.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  // the slot list stands in two places until the visual chain moves the later slots into the manifest
  const slots = new Map([...MORE_SLOTS, ...manifest].map((m) => [m.id, m]));
  for (const p of prompts) {
    assert.match(p.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, p.id);
    assert.equal(p.family, p.id.startsWith('wire-') ? 'wire' : p.id.startsWith('toon-') ? 'ink' : 'plate', `${p.id}: family by id`);
    assert.ok(slots.has(p.id), `${p.id} is a slot`);
    assert.equal(slots.get(p.id).family, p.family);
    const planned = plan.find((x) => x.id === p.id);
    assert.ok(planned, `${p.id} is in the plan`);
    assert.equal(p.aspect, planned.ratio.split(' ')[0], `${p.id}: the plan's shape`);
    assert.ok(ASPECTS.includes(p.aspect), `${p.id}: ${p.aspect}`);
  }
});

test('a slot that the plan fills with a real photograph has no prompt; every other slot has one', () => {
  const ids = new Set(prompts.map((p) => p.id));
  const real = plan.filter((p) => p.how === 'archival').map((p) => p.id);
  assert.ok(real.length > 40);
  for (const id of real) assert.ok(!ids.has(id), `${id} is a real place: a real photograph or nothing`);
  // the office and its window look out on a real photograph of the Hill; the two pools are lists of their own (batch A13)
  const without = ['room-mp-office', 'win-dusk', 'win-night', 'win-morning', 'wire-pool', 'tube-stills'];
  assert.deepEqual(plan.filter((p) => p.how !== 'archival' && !ids.has(p.id)).map((p) => p.id).sort(), without.sort());
});

test('the slot list is well formed', () => {
  for (const m of manifest) {
    assert.ok(ASPECTS.includes(m.aspect), `${m.id}: ${m.aspect}`);
    assert.ok(m.alt && m.alt.length > 10, `${m.id}: alt text`);
    assert.ok(m.use, `${m.id}: use`);
    assert.ok(m.cut, `${m.id}: cut`);
    for (const k of ['file', 'file2', 'w', 'h', 'avg', 'tool', 'made', 'promptHash']) assert.ok(k in m, `${m.id}: ${k}`);
    assert.equal(typeof m.reviewed, 'boolean');
    assert.ok(Array.isArray(m.focal) && m.focal.length === 2);
    if (!m.file) assert.equal(m.reviewed, false, `${m.id}: nothing to review without a file`);
  }
});

test('a dry run prints every prompt whole with its hash, asks nobody, and writes nothing', async () => {
  const keys = { GEMINI_API_KEY: 'not-a-key-1', OPENAI_API_KEY: 'not-a-key-2', XAI_API_KEY: 'not-a-key-3' };
  const never = () => { throw new Error('a dry run made a request'); };
  for (const env of [{}, keys]) {
    const lines = [];
    const made = await generate(['--dry-run'], { env, log: (l) => lines.push(l), fetchImpl: never });
    assert.deepEqual(made, []);
    const out = lines.join('\n');
    for (const p of prompts) {
      assert.ok(out.includes(p.prompt), `${p.id}: the whole prompt`);
      assert.ok(out.includes(createHash('sha256').update(p.prompt).digest('hex')), `${p.id}: its hash`);
    }
    for (const k of Object.values(keys)) assert.ok(!out.includes(k), 'no key is printed');
  }
  await assert.rejects(generate(['--dry-run', '--ids', 'place-commons'], { env: {}, log: () => {}, fetchImpl: never }), /only ever a real photograph/);
});
