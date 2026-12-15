// The campaign poster as a two-ink screenprint (style bible 7 and 11): party ink and black on poster paper, a halftone
// portrait, 2px misregistration, the hard offset shadow; every word on it meets 4.5:1 against the ink it sits on.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';
import { contrast } from '../../art/tokens.js';
import { balance } from './_helpers.js';

const LOOK = A.randomLook('poster-test', { gender: 'f', born: 1940 });
const pairs = (html) => [...html.matchAll(/data-fg="(#[0-9A-Fa-f]{6})" data-bg="(#[0-9A-Fa-f]{6})"/g)].map((m) => [m[1], m[2]]);

test('the poster for each fixed party and for a party founded in play', () => {
  A.registerParty('test_west', { name: 'Western Voice', colour: '#E4C232' });
  for (const party of ['PC', 'LIB', 'NDP', 'SC', 'test_west']) {
    const html = A.posterPreview(LOOK, { party, name: 'Alex Morrow', riding: 'Peterborough', slogan: 'Ours, in Ottawa' });
    assert.equal(balance(html), null, party);
    assert.match(html, /ap-sprint/);
    assert.match(html, /ap-cari--cut/, `${party}: the portrait is the halftone cut`);
    assert.match(html, /stock--bond/, `${party}: on grained paper`);
    const { fill, on } = A.posterInks(party);
    assert.ok(html.includes(`--pf:${fill}`), `${party}: the block is the party ink`);
    const ps = pairs(html);
    assert.ok(ps.length >= 3, `${party}: the name, the riding and the slogan declare their inks`);
    for (const [fg, bg] of ps) assert.ok(contrast(fg, bg) >= 4.5, `${party}: ${fg} on ${bg} is ${contrast(fg, bg).toFixed(2)}`);
    assert.ok(ps.some(([fg, bg]) => fg === on && bg === fill), `${party}: the name is set on the party ink`);
    assert.match(html, /ALEX MORROW/);
  }
});

test('the card for a non-candidate, the editable slogan and the press kit on the back', () => {
  for (const o of [{ mode: 'card', party: 'LIB', kicker: 'The Senate', role: 'Senator' }, { mode: 'card', neutral: true, kicker: 'Press Gallery', role: 'The Globe' }]) {
    const html = A.posterPreview(LOOK, { name: 'Pat Doe', ...o });
    for (const [fg, bg] of pairs(html)) assert.ok(contrast(fg, bg) >= 4.5, `${fg} on ${bg}`);
  }
  const ed = A.posterPreview(LOOK, { party: 'NDP', name: 'Walt', riding: 'Oshawa', editable: true, flip: true, slogan: 'People first' });
  assert.match(ed, /<input[^>]*data-poster-slogan/);
  assert.match(ed, /value="People first"/);
  assert.match(ed, /data-action="poster-flip"/);
  assert.match(ed, /class="ap-presskit/);
  assert.match(A.posterPreview(LOOK, { party: 'PC', name: '<script>alert(1)</script>' }), /&lt;SCRIPT&gt;/);
});
