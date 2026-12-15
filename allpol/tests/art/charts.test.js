// Charts (art/charts.js): each draws at the width it is given, sets every SVG label at 12px or more, tells parties
// apart by more than colour, names them in full, and carries an aria-label and a hidden table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../art/index.js';

const CODES = /(?:^|[\s>(,;:])(?:LIB|Lib|PC|NDP|SC|OTH|Ind)(?=[\s<),.;:]|$)/;
const visible = (html) => html.replace(/<div class="sb-sr"><table>[^]*?<\/table><\/div>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const fontsOk = (html, what) => { for (const m of html.matchAll(/font-size="([\d.]+)"/g)) assert.ok(+m[1] >= 12, `${what}: svg text ${m[1]}px`); };
const hasTable = (html, what) => assert.match(html, /<div class="sb-sr"><table><caption>/, `${what}: a hidden table`);

const series = Array.from({ length: 12 }, (_, i) => ({ label: `Week ${i + 1}`, vals: { PC: 36 + (i % 3), LIB: 40 - (i % 2), NDP: 18 + i / 10, SC: 3.5, OTH: 1.5 } }));

test('trend: dashes and markers per party, end labels spread apart, baseline, events listed, band, campaigns', () => {
  for (const width of [340, 1100]) {
    const h = A.trend({ series, width, baseline: { vals: { PC: 35.9, LIB: 40.1, NDP: 17.9, SC: 4.6, OTH: 1.5 }, label: 'The last election' }, events: [{ at: 3, text: 'Tories −1.7: honeymoon' }, { at: 11, text: 'Tories −0.4: lost at the Supreme Court' }, { at: 11, text: 'Tories −0.3: the conference' }], campaigns: [[0, 2]], band: { LIB: [38, 42] }, title: 'The polling average' });
    assert.match(h, new RegExp(`width="${width}"`), 'drawn at its real width');
    fontsOk(h, `trend ${width}`);
    hasTable(h, 'trend');
    assert.match(h, /aria-label="The polling average/);
    assert.doesNotMatch(visible(h), CODES);
    for (const w of ['Liberal', 'Conservative', 'New Democrat', 'Social Credit']) assert.match(visible(h), new RegExp(w));
    const dashes = new Set([...h.matchAll(/stroke-width="3"[^>]*?stroke-dasharray="([^"]+)"/g)].map((m) => m[1]));
    assert.ok(dashes.size >= 3, 'lines differ by dash pattern');
    assert.match(h, /<ol class="ch-events"><li>Tories −1.7: honeymoon<\/li>/);
    assert.equal((h.match(/class="ch-ev"/g) || []).length, 3, 'three numbered markers');
    // end labels never closer than a line apart
    const ys = [...h.matchAll(/<text[^>]*y="([\d.]+)"[^>]*class="ch-end"/g)].map((m) => +m[1]).sort((a, b) => a - b);
    assert.equal(ys.length, 5, 'an end label per party');
    for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= 14, `end labels ${ys[i - 1]} and ${ys[i]} collide`);
  }
});

test('spread keeps order and the minimum gap inside its bounds', () => {
  const out = A.spread([100, 101, 102, 300], 17, 0, 400);
  for (let i = 1; i < 3; i++) assert.ok(out[i] - out[i - 1] >= 17);
  assert.equal(out[3], 300);
  const top = A.spread([395, 396], 17, 0, 400);
  assert.ok(top[1] <= 400 && top[1] - top[0] >= 17);
});

test('smallMultiples: one shared, labelled scale; values beside bars; full names', () => {
  const h = A.smallMultiples({ panels: [{ title: 'Atlantic', rows: [{ party: 'PC', pct: 40 }, { party: 'LIB', pct: 45 }], lead: 'LIB' }, { title: 'Quebec', rows: [{ party: 'LIB', pct: 68 }, { party: 'SC', pct: 13 }], lead: 'LIB' }], caption: 'By region' });
  assert.match(h, /Every panel on one scale, 0 to 70%/);
  assert.equal((h.match(/class="ch-sm"/g) || []).length, 2);
  assert.match(h, /<b>68.0<\/b>/);
  assert.doesNotMatch(visible(h), CODES);
  hasTable(h, 'smallMultiples');
  assert.match(h, /<i style="width:[\d.]+%;--m:var\(--party-LIB-mark[^"]*"><\/i>/, 'the mark carries no text');
});

test('diverging: approve right, disapprove left, the net figure signed', () => {
  const h = A.diverging({ rows: [{ label: 'Joe Clark', right: 31, left: 52 }, { label: 'Ed Broadbent', right: 48, left: 30 }], caption: 'The leaders' });
  assert.match(h, /aria-label="The leaders"/);
  assert.match(h, /−21<small>net<\/small>/);
  assert.match(h, /\+18<small>net<\/small>/);
  assert.match(h, /class="ch-div-net is-down"/);
  hasTable(h, 'diverging');
});

test('stepLine: a staircase labelled at 12px, empty for one point', () => {
  const h = A.stepLine({ points: [{ label: 'Jun', v: 11.25 }, { label: 'Jul', v: 11.25 }, { label: 'Aug', v: 12 }, { label: 'Sep', v: 12.25 }], title: 'Bank Rate', width: 300 });
  assert.match(h, /aria-label="Bank Rate: 12.25%"/);
  assert.match(h, /H[\d.]+V[\d.]+H/);
  fontsOk(h, 'stepLine');
  hasTable(h, 'stepLine');
  assert.equal(A.stepLine({ points: [{ v: 1 }] }), '');
});

test('ranked: largest first, the scale labelled, the most trusted party named in full', () => {
  const h = A.ranked({ rows: [{ label: 'Prices', value: 31, party: 'PC' }, { label: 'Jobs', value: 44, party: 'NDP' }], caption: 'The issues' });
  assert.ok(h.indexOf('Jobs') < h.indexOf('Prices'));
  assert.match(h, /Scale 0 to 50%/);
  assert.match(h, /Most trusted: New Democratic</);
  assert.doesNotMatch(visible(h), CODES);
  hasTable(h, 'ranked');
});

test('spark and marker are plain SVG fragments', () => {
  assert.match(A.spark([1, 2, 3]), /^<svg class="sb-spark"[^>]*aria-hidden="true"/);
  for (const k of ['circle', 'square', 'diamond', 'triangle', 'ring', 'bar']) assert.match(A.marker(k, 10, 10, 'red'), /^<(circle|rect|path)/);
  assert.equal(A.shortName('LIB'), 'Liberal');
});
