// The desk from straight above (ui/kit/deskset.js, batch A23): every export of the contract, whole with and without pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setPlateManifest, setPlateFiles, MORE_SLOTS } from '../../art/index.js';
import { DESK_LIGHTS, THINGS, SPILL, deskTop, deskThing, deskVars, deskWarm } from '../../ui/kit/deskset.js';

const none = () => { setPlateManifest(MORE_SLOTS, { base: 'assets/' }); setPlateFiles(null); };

test('with no pictures: the leather tile, no things, and a plain warm paper, in every light', () => {
  none();
  assert.deepEqual(DESK_LIGHTS, ['morning', 'afternoon', 'dusk', 'night']);
  for (const light of DESK_LIGHTS) {
    const top = deskTop(light);
    assert.match(top, new RegExp(`^<div class="dk-top" data-light="${light}" aria-hidden="true">`));
    assert.match(top, /--m-leather/); assert.doesNotMatch(top, /<img/);
    for (const name of Object.keys(THINGS)) assert.equal(deskThing(name, light), '', name);
    const vars = deskVars(light);
    for (const k of ['--dk-paper', '--dk-w', '--dk-h', '--dk-ink', '--dk-ink2', '--dk-sh']) assert.ok(vars.includes(`${k}:`), k);
    assert.match(vars, /--dk-paper:var\(--dk-t-paper, linear-gradient\(#[0-9A-F]{6},#[0-9A-F]{6}\)\)/, 'an image that background-image takes');
  }
  assert.match(deskTop('noon'), /data-light="morning"/, 'an unknown light is the morning');
  assert.equal(deskThing('stapler', 'night'), ''); assert.equal(deskThing('constructor', 'night'), '');
  assert.doesNotThrow(() => deskWarm('night'), 'nothing to do in Node');
});

test('the things: ten of them, each with its size in stage units and room for its shadow', () => {
  assert.deepEqual(Object.keys(THINGS), ['telephone', 'keys', 'cup', 'folder', 'diary', 'plate', 'plate-cracked', 'plate-gone', 'print-back', 'drawer']);
  for (const [n, t] of Object.entries(THINGS)) { assert.ok(t.w > 0 && t.w <= 640 && t.h > 0 && t.h <= 400, n); assert.equal(SPILL[n].length, 4); }
});
