// The one icon seam (art/icons.js, V3): no pictogram is drawn anywhere; words say what a control does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as A from '../../art/index.js';

test('icon() draws nothing, whatever it is asked for', () => {
  for (const id of ['house', 'gear', 'lamp', 'envelope', 'telephone', 'flag', 'star', 'no_such_icon', '', undefined]) {
    assert.equal(A.icon(id), '', String(id));
    assert.equal(A.icon(id, { size: 22, color: '#123456', title: 'Home' }), '', `${id}: not with a title either`);
  }
});

test('a broadcast mark is its word, set in type', () => {
  for (const [id, word] of Object.entries(A.BROADCAST_ICONS)) {
    const html = A.glyph(id);
    assert.ok(html.includes(`>${word}<`), `${id} says "${word}"`);
    assert.doesNotMatch(html, /<svg|<image|undefined/, id);
  }
  assert.equal(A.glyph('bc_up', { word: '' }), '', 'no word, no mark');
  assert.match(A.glyph('bc_up', { word: '<b>' }), /&lt;b&gt;/, 'the word is escaped');
});

test('no screen draws its own pictogram inside a button, a tab or a link', () => {
  const root = new URL('../../ui/', import.meta.url);
  const files = ['app.js', ...['screens', 'kit', 'forum', 'news'].flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`))];
  assert.ok(files.length > 30, `${files.length} files read`);
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /<(?:button|a|summary|label)\b[^>]*>\s*<svg/, f);
});
