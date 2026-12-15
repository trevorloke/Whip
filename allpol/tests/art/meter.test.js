// The one meter (art/juice.js meter, kind 'bar'): label, track, last-turn tick, value, and the change as a triangle
// with a signed number. Pure string output; no DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { meter } from '../../art/index.js';

test('the bar meter: label, value, track; the change is a triangle and a signed number, never colour alone', () => {
  const up = meter(0.62, { kind: 'bar', label: 'Caucus', last: 0.55, delta: 7 });
  assert.match(up, /class="ap-meter ap-meter--bar"/);
  assert.match(up, /role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="62" aria-valuetext="Caucus: 62, up 7"/);
  assert.match(up, /<span class="ap-meter-label">Caucus<\/span><span class="ap-meter-text">62<\/span><span class="pr-meter-delta is-up">▲ \+7<\/span>/);
  assert.match(up, /<span class="ap-bar"><i style="width:62%"><\/i><u class="pr-meter-tick" style="left:55%"><\/u><\/span>/);
  const down = meter(0.3, { kind: 'bar', label: 'Donors', delta: -2.5 });
  assert.match(down, /is-down">▼ −2\.5</);
  assert.match(down, /aria-valuetext="Donors: 30, down 2\.5"/);
  assert.ok(!down.includes('pr-meter-tick'), 'no tick when last turn is not known');
  assert.match(meter(0.4, { kind: 'bar', label: 'Whip', delta: 0 }), /is-level">– no change</);
});

test('the bar meter: never a row without a track; text is escaped; a value in words; a count-up', () => {
  for (const o of [{}, { label: 'A' }, { showValue: false }, { valueText: '24 of 24 left' }, { tone: 'red' }]) assert.match(meter(0.5, { kind: 'bar', ...o }), /<span class="ap-bar"><i style="width:50%"><\/i>/);
  assert.ok(!meter(0.5, { kind: 'bar', tone: 'red"><script>' }).includes('script'), 'a tone is ignored: the fill is ink');
  const evil = meter(0.5, { kind: 'bar', label: '<b>x</b>', valueText: '<i>y</i>' });
  assert.ok(!evil.includes('<b>x</b>') && !evil.includes('<i>y</i>'));
  assert.match(meter(0.5, { kind: 'bar', label: 'Talk', valueText: '24 of 24 left' }), /aria-valuetext="Talk: 24 of 24 left"/);
  assert.ok(!meter(0.5, { kind: 'bar', showValue: false }).includes('ap-meter-text'));
  assert.match(meter(0.5, { kind: 'bar', countFrom: 41 }), /<span class="ap-meter-text" data-countup data-from="41" data-to="50">50<\/span>/);
  assert.match(meter(0.9, { kind: 'bar', band: 'critical' }), /ap-meter--bar is-critical/);
  assert.equal(meter(7, { kind: 'bar' }).match(/aria-valuenow="(\d+)"/)[1], '100');
});

test('a party\'s meter fills in the party\'s mark (the popular vote on the results)', () => {
  const m = meter(0.41, { label: 'Liberal', valueText: '40.6%', party: 'LIB', delta: 3.2 });
  assert.match(m, /class="ap-meter ap-meter--bar is-party" data-party="LIB"/);
  assert.match(m, /<i style="width:41%;background:var\(--party-LIB-mark, var\(--p-ink\)\)">/);
  assert.doesNotMatch(meter(0.41, { label: 'Caucus' }), /is-party|--party-/);
});
