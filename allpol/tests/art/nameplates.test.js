// Nameplates fitted to their column (batch 5): every real paper's nameplate and every house style, set at a thumb
// (190px), a phone (390px) and a desktop column (760px), runs on whole words only: no word is split, the widest word
// fits the width, and nothing is set under 12px. fitNameplate() is the same rule papers.css applies with container units.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';
import { fitNameplate, nameplateMeasure } from '../../art/news/masthead.js';

const REAL = { globe: 'The Globe and Mail', star: 'The Toronto Star', tsun: 'Toronto Sun', lapresse: 'La Presse', ledevoir: 'Le Devoir', ocitizen: 'The Ottawa Citizen', ptbo: 'The Peterborough Examiner', calherald: 'Calgary Herald', chronicle: 'The Chronicle-Herald', gazette: 'The Gazette', wfp: 'Winnipeg Free Press', vsun: 'The Vancouver Sun', macleans: "Maclean's" };
const WIDTHS = [190, 390, 760];

test('every key in NAMEPLATE_KEYS fits at 190, 390 and 760 on whole words', () => {
  assert.deepEqual([...A.NAMEPLATE_KEYS].sort(), Object.keys(REAL).sort());
  for (const key of A.NAMEPLATE_KEYS) {
    const o = { id: `O-${key}`, name: REAL[key], mastheadStyle: 'broadsheet_classic' };
    const html = A.masthead(o, { date: '1979-12-12' });
    assert.match(html, new RegExp(`data-nameplate="${key}"`));
    assert.match(html, /--np-em:[\d.]+;--np-word:[\d.]+;--np-max:\d+px;--np-min:\d+px/, `${key} carries its measure`);
    for (const w of WIDTHS) {
      const f = fitNameplate(o, w);
      assert.equal(f.lines.join(' '), REAL[key], `${key} @${w}: the lines are the name's whole words`);
      for (const line of f.lines) assert.ok(REAL[key].split(' ').some((word) => line.startsWith(word)) && !/^\S*-$/.test(line), `${key} @${w}: "${line}" starts on a word`);
      assert.ok(f.wordPx <= w + 0.01, `${key} @${w}: the widest word (${f.wordPx}px) fits`);
      assert.ok(f.size >= 12, `${key} @${w}: ${f.size}px is not under 12px`);
      assert.ok(f.lines.length <= 3, `${key} @${w}: at most three lines (${f.lines.length})`);
    }
    // the plate is as big as the column allows: a desktop column sets it bigger than a thumb
    assert.ok(fitNameplate(o, 760).size > fitNameplate(o, 190).size, `${key} grows with its column`);
  }
});

test('the house styles fit long names too, and a short name stays on one line at a phone', () => {
  const long = ['The Kingston Whig-Standard', 'The Evening Telegram', 'The Daily Colonist', 'Le Nouvelliste', 'Cape Breton Post', "L'Évangéline", 'The Labour Gazette'];
  for (const style of ['broadsheet_classic', 'broadsheet_modern', 'tabloid', 'french_daily', 'weekly_local', 'hebdo_local', 'monthly_magazine', 'union_weekly']) {
    for (const name of long) {
      for (const w of WIDTHS) {
        const f = fitNameplate({ name, mastheadStyle: style }, w);
        assert.equal(f.lines.join(' '), name);
        assert.ok(f.wordPx <= w + 0.01, `${style} "${name}" @${w}`);
        assert.ok(f.size >= 12);
      }
    }
    assert.equal(fitNameplate({ name: 'The Guardian', mastheadStyle: style }, 390).lines.length, 1, `${style}: a short name on one line`);
    const m = nameplateMeasure({ name: 'The Guardian', mastheadStyle: style });
    assert.ok(m.word < m.em && m.min >= 14 && m.max <= 72);
  }
});

test('the ink spread is one small filter; the plate keeps its name for screen readers', () => {
  const h = A.masthead({ id: 'O-lapresse', name: 'La Presse', mastheadStyle: 'french_daily' }, { date: '1979-12-12' });
  assert.match(h, /<filter id="(ap-np-ink-\w+)"/);
  const id = h.match(/<filter id="(ap-np-ink-\w+)"/)[1];
  assert.ok(h.includes(`--np-ink:url(#${id})`), 'the plate points at its own filter');
  assert.notEqual(id, A.masthead({ id: 'O-lapresse', name: 'La Presse' }).match(/<filter id="(ap-np-ink-\w+)"/)[1], 'each masthead has its own id');
  assert.match(h, /aria-label="La Presse"/);
  assert.match(h, /class="ap-np-defs"[^>]*aria-hidden="true"/);
});

test('nameplateThumb: a real paper gets its own drawn plate, any other paper its name in its house style', () => {
  const star = A.nameplateThumb({ id: 'O-star', name: 'The Toronto Star', mastheadStyle: 'broadsheet_modern' });
  assert.match(star, /class="np-thumb-plate ap-np ap-np--star"/);
  const other = A.nameplateThumb({ id: 'O-x', name: 'The Brandon Sun', mastheadStyle: 'tabloid' });
  assert.match(other, /np-thumb-gen--tabloid/);
  assert.match(other, /The Brandon Sun/);
  assert.match(A.nameplateThumb({ name: 'A & B' }), /A &amp; B/);
});
test('dates are in Canadian style: "Monday 4 June 1979", never "June 4, 1979"', async () => {
  assert.equal(A.longDate('1979-06-04'), 'Monday 4 June 1979');
  assert.equal(A.shortDate('1979-06-04'), '4 June 1979');
  const T = await import('../../engine/time.js');
  assert.equal(T.longDate('1979-06-04'), 'Monday 4 June 1979');
  assert.equal(T.longDate('1979-06-04', false), '4 June 1979');
});
