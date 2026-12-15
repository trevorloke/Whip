// The build-time picture prompts (style bible 10): every prompt in tools/art/prompts.json is the family's fixed
// prefix + a subject + the family's fixed suffix from the server's style.js, names no real outlet or person, carries
// nothing that identifies the project, and never asks for lettering. The manifest lists the same ids.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAMILY_BLOCKS, STYLE_VERSION, composeFamilyPrompt } from '../../../functions/allpol/api/_lib/art/style.js';
import { ALL_REAL, realHit } from '../../tools/real-names.mjs';

const root = new URL('../../', import.meta.url);
const prompts = JSON.parse(readFileSync(new URL('tools/art/prompts.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('assets/plates/manifest.json', root), 'utf8'));
const ASPECTS = ['16:9', '4:3', '3:2', '1:1', '2:1', '3:1', '4:1', '3:4', '4:5'];
// politicians of the period and since: never in a prompt (the generated pictures show places, never people)
const PEOPLE = ['Clark', 'Trudeau', 'Broadbent', 'Turner', 'Mulroney', 'Chrétien', 'Chretien', 'Lévesque', 'Levesque', 'Davis', 'Lougheed', 'Blakeney', 'Diefenbaker', 'Pearson', 'Stanfield', 'Crosbie', 'MacDonald', 'Lalonde', 'Ryan', 'Carter', 'Reagan', 'Thatcher', 'Queen', 'Elizabeth', 'Schreyer', 'Jeanne Sauvé', 'Campbell', 'Martin', 'Harper'];

test('style.js is the single source: six blocks and a version', () => {
  assert.equal(STYLE_VERSION, 1);
  assert.deepEqual(Object.keys(FAMILY_BLOCKS).sort(), ['ink', 'plate', 'wire']);
  for (const b of Object.values(FAMILY_BLOCKS)) {
    assert.ok(b.prefix.length > 100 && b.suffix.length > 100);
    assert.match(b.prefix, /: $/, 'a prefix ends ready for the subject');
    assert.match(b.suffix, /^ .*\.$/, 'a suffix starts with a space and ends a sentence');
  }
  assert.throws(() => composeFamilyPrompt('photo', 'x'));
});

test('every prompt is prefix + subject + suffix, and the subject asks for no lettering', () => {
  assert.ok(prompts.length >= 90);
  for (const p of prompts) {
    const b = FAMILY_BLOCKS[p.family];
    assert.ok(b, `${p.id}: family ${p.family}`);
    assert.ok(p.prompt.startsWith(b.prefix), `${p.id} starts with its prefix`);
    assert.ok(p.prompt.endsWith(b.suffix), `${p.id} ends with its suffix`);
    const subject = p.prompt.slice(b.prefix.length, p.prompt.length - b.suffix.length);
    assert.ok(subject.length > 40, `${p.id}: a real subject`);
    assert.equal(composeFamilyPrompt(p.family, subject), p.prompt);
    assert.doesNotMatch(subject, /letter(s|ing)?\b|\btext\b|\bwords?\b|caption|headline|slogan|that says|reading|spell|written|logo|signature|\bnumbers?\b|numeral|\bdigits?\b/i, `${p.id}: the subject asks for nothing to read`);
    if (p.family === 'ink') assert.doesNotMatch(subject, /\b(people|person|figures?|crowd|man|woman)\b/i, `${p.id}: ink backdrops are empty`);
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

test('ids are unique kebab-case, aspects are the slot shapes, and the manifest lists the same ids', () => {
  const ids = prompts.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  for (const p of prompts) {
    assert.match(p.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, p.id);
    assert.ok(ASPECTS.includes(p.aspect), `${p.id}: ${p.aspect}`);
    assert.equal(p.family, p.id.startsWith('wire-') ? 'wire' : p.id.startsWith('toon-') ? 'ink' : 'plate', `${p.id}: family by id`);
  }
  assert.deepEqual(manifest.map((m) => m.id), ids);
  for (const m of manifest) {
    const p = prompts.find((x) => x.id === m.id);
    assert.equal(m.family, p.family);
    assert.equal(m.aspect, p.aspect);
    assert.ok(m.alt && m.alt.length > 10, `${m.id}: alt text`);
    assert.ok(m.use, `${m.id}: use`);
    assert.ok(m.cut, `${m.id}: cut`);
    for (const k of ['file', 'file2', 'w', 'h', 'avg', 'tool', 'made', 'promptHash']) assert.ok(k in m, `${m.id}: ${k}`);
    assert.equal(typeof m.reviewed, 'boolean');
    assert.ok(Array.isArray(m.focal) && m.focal.length === 2);
    if (!m.file) assert.equal(m.reviewed, false, `${m.id}: nothing to review without a file`);
  }
});
