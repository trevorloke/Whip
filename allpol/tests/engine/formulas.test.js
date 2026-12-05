// §7 formulas with the DESIGN worked examples (Score §13.4), the stat curve, hours budget, seat shares, regard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { scoreJudgement, newDocument } from '../../engine/writing.js';
import { RUBRIC_DIMS } from '../../engine/gm-schemas.js';
import { hoursBudget } from '../../engine/activities.js';
import { applyDelta, netForWeek } from '../../engine/effects.js';
import { regardLabel } from '../../engine/npc.js';

const judge = (v) => ({ scores: Object.fromEntries(RUBRIC_DIMS.map((d) => [d, { score: v, evidence: 'x' }])), flags: [] });
async function meanScore(v, attr, { file = false, n = 60 } = {}) {
  const g = await game();
  const s = g.state;
  s.player.attrs.media = attr;
  let sum = 0;
  const bands = {};
  for (let i = 0; i < n; i++) {
    const id = newDocument(s, g.world, 'press_release');
    const d = s.player.docs[id];
    d.brief.local = file; d.brief.issue = null;
    const r = scoreJudgement(s, g.world, d, judge(v));
    sum += r.score; bands[r.band] = (bands[r.band] || 0) + 1;
  }
  return { mean: sum / n, bands };
}
test('Score worked examples (§13.4): all 2s + attr 3 ≈ 50 Muddle', async () => { const r = await meanScore(2, 3); assert.ok(Math.abs(r.mean - 50) < 1.6, r.mean); });
test('all 3s + attr 5 + file ≈ 79 Success', async () => { const r = await meanScore(3, 5, { file: true }); assert.ok(Math.abs(r.mean - 79) < 1.6, r.mean); });
test('all 4s + attr 7 ≈ 88 Triumph', async () => { const r = await meanScore(4, 7); assert.ok(Math.abs(r.mean - 88) < 1.6, r.mean); });
test('all 1s ≈ 36 Flop', async () => { const r = await meanScore(1, 3); assert.ok(Math.abs(r.mean - 36) < 1.6, r.mean); });
test('desk reads resolve at 0.5× and never Flop or Backfire', async () => {
  const g = await game();
  for (let v = 0; v <= 4; v++) {
    const id = newDocument(g.state, g.world, 'press_release');
    const r = scoreJudgement(g.state, g.world, g.state.player.docs[id], judge(v), { desk: true });
    assert.equal(r.band, 'desk'); assert.equal(r.mult, 0.5);
  }
});
test('hours budget: 100 + (Stamina − 5) (owner rule 30); stress penalties', async () => {
  const g = await game();
  const p = g.state.player;
  p.traits = []; p.attrs.stamina = 7; p.meters.stress = 10;
  assert.equal(hoursBudget(g.state), 102);
  p.meters.stress = 80; assert.equal(hoursBudget(g.state), Math.round(102 * 0.9 * 2) / 2);
  p.meters.stress = 90; assert.equal(hoursBudget(g.state), Math.round(102 * 0.8 * 2) / 2);
});
test('stat curve dampens gains near the top and the ledger names it', async () => {
  const g = await game();
  const s = g.state;
  s.player.meters.local = 90;
  applyDelta(s, { path: 'local', amount: 4, reason: 'test', kind: 'hours' });
  const e = s.ledger[s.week].find((x) => x.path === 'local');
  assert.ok(e.after - e.before < 4, 'dampened');
  assert.ok(e.dampeners.some((d) => /Stat curve/.test(d.name)));
});
test('net for week follows the §14 formula', async () => {
  const g = await game();
  const s = g.state;
  s.ledger[s.week] = [];
  applyDelta(s, { path: 'caucus', amount: 2, reason: 't', kind: 'system', noCurve: true });
  applyDelta(s, { path: 'whip', amount: 4, reason: 't', kind: 'system', noCurve: true });
  applyDelta(s, { path: 'stress', amount: 6, reason: 't', kind: 'system', noCurve: true });
  assert.ok(Math.abs(netForWeek(s, s.week) - (2 + 2 - 3)) < 1e-6);
});
test('regard labels (§4.5)', () => {
  const L = (v) => regardLabel(v).label;
  assert.equal(L(-70), 'Enemy'); assert.equal(L(-30), 'Cold'); assert.equal(L(0), 'Neutral'); assert.equal(L(40), 'Warm'); assert.equal(L(80), 'Ally');
  assert.ok(regardLabel(55, 10).range, 'low trust near a boundary shows a range');
});

test('repeat dampeners fire on a repeated plan and appear in the ledger', async () => {
  const { playTo } = await import('./_helpers.js');
  const g = await game({ seed: 12 });
  g.applyPreset('riding');
  const plan = g.state.player.hours.plan.map((a) => ({ ...a }));
  g.setStanding(plan);
  await playTo(g, 5);
  const fired = Object.values(g.state.ledger).flat().flatMap((e) => e.dampeners || []).map((d) => d.name);
  assert.ok(fired.some((n) => /^Repeat/.test(n)), fired.slice(0, 5).join(','));
  for (const e of Object.values(g.state.ledger).flat()) for (const d of e.dampeners || []) assert.ok(d.name && typeof d.factor === 'number', 'a named dampener with its factor');
});
