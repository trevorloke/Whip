// Dates are written the Canadian way, day first (4 June 1979), in every line the game can say. This reads the text in
// the code and in the data files that reach a screen; comments, and data kept only as a source note, are left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const MONTH_FIRST = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(?!\d)(?:st|nd|rd|th)?\b/;
// never shown: what became of a real person after 1979, and the notes on where a date comes from
const KEPT_AS_SOURCE = new Set(['laterRoles', 'note', 'source', 'sources', 'conf']);

const files = (dir, ext) => readdirSync(join(ROOT, dir), { recursive: true }).map(String).filter((f) => f.endsWith(ext)).map((f) => join(dir, f));
const withoutComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/^[ \t]*\/\/.*$/gm, '').replace(/([;{},)])\s+\/\/ .*$/gm, '$1');

test('no line in the code writes a date month first', () => {
  const found = [];
  for (const f of [...files('engine', '.js'), ...files('ui', '.js')]) {
    withoutComments(readFileSync(join(ROOT, f), 'utf8')).split('\n').forEach((line, i) => { const m = MONTH_FIRST.exec(line); if (m) found.push(`${f}:${i + 1} ${m[0]}`); });
  }
  assert.deepEqual(found, []);
});

test('no text in the data files that a screen can show writes a date month first', () => {
  const found = [];
  const walk = (x, key, f) => {
    if (Array.isArray(x)) for (const v of x) walk(v, key, f);
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k, f);
    else if (typeof x === 'string' && !KEPT_AS_SOURCE.has(key)) { const m = MONTH_FIRST.exec(x); if (m) found.push(`${f} ${key}: ${m[0]}`); }
  };
  for (const f of files('data', '.json')) walk(JSON.parse(readFileSync(join(ROOT, f), 'utf8')), '', f);
  assert.deepEqual(found, []);
});

test('the long calendar holds facts of our own wording: no text copied with its page markup', () => {
  const src = readFileSync(join(ROOT, 'data/calendar-1979-1990.json'), 'utf8');
  assert.doesNotMatch(src, /\{\{|\[\[|wikitable/);
  for (const ev of JSON.parse(src).events) assert.equal(ev.detail, undefined, `${ev.date}: a copied text is back`);
});
