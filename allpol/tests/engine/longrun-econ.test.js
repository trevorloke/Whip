// The economy in the long run (batch 9): past 1984 the outside world is seeded and mean-reverting, policy is the
// game's own, and every figure stays inside plausible bounds decade after decade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy, stepQuarter, stepQuarterPure, BOUNDS, QUARTERS } from '../../engine/econ.js';
import { weekStart, quarterIndex } from '../../engine/time.js';

const IDEO = { PC: { econ: 30 }, LIB: { econ: -5 }, NDP: { econ: -65 } };
const fakeState = (seed, gov) => ({ seed, week: 1, date: '1979-06-04', government: { party: gov, minority: false }, parties: Object.fromEntries(Object.entries(IDEO).map(([k, v]) => [k, { ideology: v }])), flags: {}, house: {}, economy: null });
/** Drive `weeks` weeks of the economy as tickEconomy does, with `gov` governing from 1985. */
function run(seed, weeks, gov = 'PC') {
  const s = fakeState(seed, 'PC');
  const out = [];
  for (let w = 1; w <= weeks; w++) {
    s.week = w; s.date = weekStart(w);
    if (s.date >= '1985-01-01') s.government.party = gov;
    const qNow = quarterIndex(s.date);
    while ((s.economy?.q ?? -1) < qNow) out.push(stepQuarter(s, null));
  }
  return { s, out };
}

test('5,000 weeks over several seeds: every figure inside its bounds, nothing runs away', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { out, s } = run(seed, 5000);
    assert.ok(out.length > 380, `${out.length} quarters`);
    for (const q of out) {
      assert.ok(Math.abs(q.y) < 8, `seed ${seed} q${q.q}: gap ${q.y}`);
      assert.ok(q.i >= 0.25 && q.i <= 20, `seed ${seed} q${q.q}: rate ${q.i}`);
      assert.ok(q.e >= 50 && q.e <= 110, `seed ${seed} q${q.q}: dollar ${q.e}`);
      assert.ok(q.pi >= -2 && q.pi <= 15, `seed ${seed} q${q.q}: CPI ${q.pi}`);
      for (const k of ['u', 'uStar', 'piE', 'conf', 'cons']) assert.ok(Number.isFinite(q[k]) && q[k] >= BOUNDS[k][0] && q[k] <= BOUNDS[k][1], `seed ${seed} q${q.q}: ${k} ${q[k]}`);
    }
    const late = out.filter((q) => q.q >= 120);
    const uStar = late.reduce((a, q) => a + q.uStar, 0) / late.length;
    assert.ok(uStar > 5.5 && uStar < 8.5, `seed ${seed}: the natural rate drifts toward 7 (${uStar.toFixed(2)})`);
    const avgPi = late.reduce((a, q) => a + q.pi, 0) / late.length;
    assert.ok(avgPi > 0 && avgPi < 6, `seed ${seed}: inflation in the long run ${avgPi.toFixed(2)}`);
    // the record stays small: twelve years quarter by quarter, the rest as annual averages
    assert.ok(s.economy.series.length <= 48 && Object.keys(s.economy.years).length >= 80);
    // the outside world moves: New York's rate and the oil price are not frozen
    assert.ok(new Set(late.map((q) => q.usFF)).size > 50 && new Set(late.map((q) => q.oilUsd)).size > 50);
  }
});

test('the first 24 quarters are history\'s track; after it, two different governments make two different economies', () => {
  const a = run(9, 52 * 16, 'PC').out, b = run(9, 52 * 16, 'NDP').out;
  for (let q = 0; q < QUARTERS; q++) assert.equal(a[q].i, b[q].i);
  const diff = (k) => Math.max(...a.map((x, i) => Math.abs(x[k] - b[i][k])));
  assert.ok(diff('y') > 0.5, `output gap differs by ${diff('y')}`);
  assert.ok(diff('i') > 0.25, `the Bank Rate differs by ${diff('i')}`);
  // the left's deficits run the economy hotter: more output, higher rates on average after 1985
  const avg = (S, k) => { const L = S.filter((x) => x.q >= 26); return L.reduce((t, x) => t + x[k], 0) / L.length; };
  assert.ok(avg(b, 'y') > avg(a, 'y'), 'the NDP runs a bigger gap');
  assert.ok(avg(b, 'i') > avg(a, 'i'), 'and the Bank leans against it');
  // a hands-off pure run past the track stays bounded too
  const E = newEconomy(); E.seed = 4;
  for (let k = 0; k < 300; k++) { const q = stepQuarterPure(E); assert.ok(Number.isFinite(q.i) && Math.abs(q.y) < 8); }
});
