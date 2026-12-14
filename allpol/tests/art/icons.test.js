// The pictograms (art/icons.js): solid, one ink, one 40×40 box; the shell's and the in-tray's own marks exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';

test('every pictogram is drawn in the one ink it is given, in the 40×40 box, with nothing left undefined', () => {
  assert.ok(A.ICON_IDS.length >= 50, `${A.ICON_IDS.length} icons`);
  for (const id of A.ICON_IDS) {
    const svg = A.icon(id, { color: '#123456' });
    assert.match(svg, /^<svg [^>]*viewBox="-20 -20 40 40"[^>]*aria-hidden="true"/, id);
    const inks = [...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]).filter((v) => v !== 'none');
    assert.ok(inks.length >= 1, `${id} draws something`);
    assert.deepEqual([...new Set(inks)], ['#123456'], `${id} uses one ink`);
    assert.doesNotMatch(svg, /NaN|undefined|opacity|<text|<image|url\(/, id);
    assert.equal(A.iconPaths(id, '#123456').includes('<svg'), false, `${id}: raw paths embed in another drawing`);
  }
  assert.match(A.icon('house'), /fill="currentColor"/, 'an icon follows the text colour by default');
  assert.match(A.icon('house', { title: 'Home' }), /role="img" aria-label="Home"[^>]*><title>Home<\/title>/, 'a titled icon is announced');
});

test('the marks the shell and the in-tray need are their own drawings', () => {
  const need = ['house', 'gear', 'lamp', 'envelope', 'folder', 'telegram', 'invitation', 'calendar', 'rosette', 'ladder', 'telephone', 'flag'];
  for (const id of need) assert.ok(A.ICON_IDS.includes(id), `${id} is in the set`);
  const drawn = need.map((id) => A.iconPaths(id, '#000'));
  assert.equal(new Set(drawn).size, need.length, 'no two of them share a drawing');
  assert.notEqual(A.iconPaths('house', '#000'), A.iconPaths('no_such_icon', '#000'), 'an unknown id falls back to the star, which is not the house');
  assert.equal(A.iconPaths('no_such_icon', '#000'), A.iconPaths('star', '#000'));
});
