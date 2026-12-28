// The desk from straight above (ui/kit/deskset.js, batch A23): every export of the contract, whole with and without pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setPlateManifest, setPlateFiles, MORE_SLOTS } from '../../art/index.js';
import { DESK_LIGHTS, THINGS, SPILL, deskTop, deskThing, deskVars, deskWarm } from '../../ui/kit/deskset.js';

const none = () => { setPlateManifest(MORE_SLOTS, { base: 'assets/' }); setPlateFiles(null); };

test('with no pictures: the leather tile, no things, and a plain warm paper, in every light', () => {
  none();
  assert.deepEqual(DESK_LIGHTS, ['morning', 'afternoon', 'dusk', 'night']);
  for (const light of DESK_LIGHTS) {
    const top = deskTop(light);
    assert.match(top, new RegExp(`^<div class="dk-top" data-light="${light}" aria-hidden="true">`));
    assert.match(top, /leather-green/); assert.doesNotMatch(top, /<img/);
    for (const name of Object.keys(THINGS)) assert.equal(deskThing(name, light), '', name);
    const vars = deskVars(light);
    for (const k of ['--dk-paper', '--dk-w', '--dk-h', '--dk-ink', '--dk-ink2', '--dk-sh']) assert.ok(vars.includes(`${k}:`), k);
    assert.match(vars, /--dk-paper:var\(--dk-t-paper, linear-gradient\(#[0-9A-F]{6},#[0-9A-F]{6}\)\)/, 'an image that background-image takes');
  }
  assert.match(deskTop('noon'), /data-light="morning"/, 'an unknown light is the morning');
  assert.equal(deskThing('stapler', 'night'), ''); assert.equal(deskThing('constructor', 'night'), '');
  assert.doesNotThrow(() => deskWarm('night'), 'nothing to do in Node');
});

test('the things: twelve of them, each with its size in stage units and room for its shadow', () => {
  assert.deepEqual(Object.keys(THINGS), ['telephone', 'keys', 'cup', 'folder', 'diary', 'plate', 'plate-cracked', 'plate-gone', 'print-back', 'drawer', 'newspaper', 'tag']);
  for (const [n, t] of Object.entries(THINGS)) { assert.ok(t.w > 0 && t.w <= 640 && t.h > 0 && t.h <= 400, n); assert.equal(SPILL[n].length, 4); }
});

const file = (id, w = 1760, tall = false) => ({ files: { 640: `${id}-640.0a0a0a0a.avif`, [w]: `${id}-${w}.0b0b0b0b.avif` }, webp: { 640: `${id}-640.0c0c0c0c.webp` }, w, h: Math.round(w / 2.2), avg: '#203020', ...(tall ? { tall: { files: { 780: `${id}-780x3000.0d0d0d0d.avif` }, w: 780, h: 3000 } } : {}) });
const frames = (id, names, tall) => ({ ...file(id, 1760, tall), frames: Object.fromEntries(names.map((n) => [n, file(`${id}-${n}`, 1760, tall)])) });
function some(files) { setPlateManifest(MORE_SLOTS, { base: 'assets/' }); setPlateFiles({ v: 1, files }); }

test('with pictures: only the light that is on is asked for; a change of light lays the new picture over the old one', () => {
  some({ 'desk-above': frames('desk-above', ['afternoon', 'dusk', 'night'], true) });
  try {
    const night = deskTop('night');
    assert.match(night, /desk-above-night-1760/); assert.match(night, /media="\(max-width: 599px\)"[^>]*desk-above-night-780x3000/);
    assert.doesNotMatch(night, /desk-above-(640|1760|780|dusk|afternoon)/, 'no other light is asked for');
    const turned = deskTop('dusk', { previous: 'afternoon' });
    assert.ok(turned.indexOf('desk-above-afternoon-1760') < turned.indexOf('desk-above-dusk-1760'), 'the light that was lies under the light that is');
    assert.equal((turned.match(/is-wait"/g) || []).length, 1, 'only the new one waits for its picture');
    assert.match(turned, /prefers-reduced-motion:reduce\)\{\.dk-top img\{transition:none\}/, 'under reduced motion it is a cut');
    assert.doesNotMatch(deskTop('dusk', { previous: 'dusk' }), /is-wait"/);
    for (const img of turned.match(/<img[^>]*>/g)) { assert.match(img, /alt=""/); assert.match(img, / width="1760" height="800"/); }
  } finally { none(); }
});

test('a light whose picture is missing leaves the leather and the light that was', () => {
  some({ 'desk-above': file('desk-above') });
  try {
    assert.doesNotMatch(deskTop('dusk'), /<img/);
    const t = deskTop('dusk', { previous: 'morning' });
    assert.match(t, /leather-green/); assert.doesNotMatch(t, /is-wait"/);
  } finally { none(); }
});

test('things: by day and by lamp, in a box of their own size with the shadow running past it; a missing frame shows the day', () => {
  some({ 'desk-cup': frames('desk-cup', ['lamp']), 'desk-keys': file('desk-keys') });
  try {
    assert.match(deskThing('cup', 'afternoon'), /desk-cup-1760/); assert.match(deskThing('cup', 'dusk'), /desk-cup-lamp-1760/);
    assert.match(deskThing('keys', 'night'), /desk-keys-1760/);
    assert.doesNotMatch(deskThing('cup', 'dusk'), /background/, 'only what carries type has a ground of its own');
    const html = deskThing('cup', 'night', { className: 'x"y' });
    assert.match(html, /class="dk-thing x&quot;y"/); assert.match(html, /aria-hidden="true"/);
    assert.match(html, new RegExp(`width:${THINGS.cup.w}px;height:${THINGS.cup.h}px`));
    assert.equal(deskThing('telephone', 'night'), '');
  } finally { none(); }
});

test('the light on paper: the wide picture on the stage, the tall one on a phone, and inks that read at its darkest', () => {
  some({ 'desk-paper': frames('desk-paper', ['afternoon', 'dusk', 'night'], true) });
  try {
    const v = deskVars('night');
    assert.match(v, /--dk-t-paper:var\(--dk-tall\) url\("assets\/gen\/desk-paper-night-780x3000/);
    assert.match(v, /--dk-paper:var\(--dk-t-paper, url\("assets\/gen\/desk-paper-night-1760/);
    assert.match(v, /--dk-t-h:var\(--dk-tall\) calc\(100vw \* 3\.8462\)/);
    assert.doesNotMatch(v, /[<>]/);
  } finally { none(); }
});

test('the picture maker and the kit agree: the colour a phone sheet goes on in, and a box for every thing', () => {
  const py = readFileSync(new URL('../../tools/blender/above.py', import.meta.url), 'utf8'), things = readFileSync(new URL('../../tools/blender/above_things.py', import.meta.url), 'utf8');
  const below = Object.fromEntries([.../^BELOW = \{(.*)\}/m.exec(py)[1].matchAll(/'(\w+)': '(#\w+)'/g)].map((m) => [m[1], m[2]]));
  some({ 'desk-paper': frames('desk-paper', ['afternoon', 'dusk', 'night'], true) });
  try { for (const l of DESK_LIGHTS) assert.ok(deskVars(l).includes(`--dk-t-paper-c:var(--dk-tall) ${below[l]};`), l); } finally { none(); }
  for (const n of Object.keys(THINGS)) { assert.ok(SPILL[n]?.length === 4, n); assert.ok(things.includes(`'${n}'`), n); }
});
