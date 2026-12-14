// Batch 7: local standing that keeps mattering. A hard-working member's standing settles between 60 and 90 rather than
// pinning at the top: gains slow near it, the riding expects more of a popular member, and a high standing is tested
// (a plant closing, a scandal, a rival organising). High standing can be spent, and the quarter's objective is a gain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, asPosition } from './_helpers.js';
import { standingView } from '../../engine/office.js';
import { OBJECTIVES } from '../../engine/careers.js';

async function hardWorker(seed) {
  const g = await game({ seed, settings: { turnWeeks: 2 } });
  const L = [];
  for (let t = 0; t < 30 && !g.state.ending; t++) {
    const s = g.state;
    try { g.useSuggestion(); } catch { /* nothing suggested */ }
    for (const q of (s.player.office?.requests || []).filter((x) => x.status === 'open')) g.handleRequest(q.id, q.best);
    for (const h of [...s.hand]) { const c = g.world.cardById[h.cardId]; const best = c.choices.filter((x) => (x.hours || 0) <= 6).sort((a, b) => (b.effects?.local || 0) - (a.effects?.local || 0))[0]; if (best) g.playCard(h.cardId, best.id); }
    await g.endWeek(); if (g.state.ending) break; g.nextWeek();
    L.push(g.state.player.meters.local);
  }
  return { g, L };
}

for (const seed of [51, 54]) {
  test(`a hard-working member's local standing stays mostly between 60 and 90 over 30 turns, with swings (seed ${seed})`, async () => {
    const { g, L } = await hardWorker(seed);
    assert.equal(L.length, 30, 'thirty turns played');
    const later = L.slice(5);
    const inBand = later.filter((x) => x >= 60 && x <= 90).length;
    assert.ok(inBand >= later.length * 0.8, `in 60-90 on ${inBand} of ${later.length} turns: ${L.map((x) => x.toFixed(0)).join(' ')}`);
    assert.ok(L[L.length - 1] >= 60 && L[L.length - 1] <= 90, `after 30 turns: ${L[L.length - 1]}`);
    const drops = L.slice(1).filter((x, i) => L[i] - x >= 2.5).length;
    assert.ok(drops >= 3, `visible drops: ${drops} (${L.map((x) => x.toFixed(0)).join(' ')})`);
    assert.ok(Math.max(...later) - Math.min(...later) >= 6, 'standing moves');
    const tests = g.state.player.ridingTests || [];
    assert.ok(tests.length >= 3 && new Set(tests.map((t) => t.id)).size === 3, `the riding tests a high standing: ${tests.map((t) => t.id)}`);
    assert.ok(Object.values(g.state.ledger).flat().some((e) => e.path === 'local' && e.reasons.some((r) => /expects more/.test(r.label))), 'the ledger names the rising expectations');
  });
}

test('a high standing can be spent, once in a while, and only where there is a riding', async () => {
  const g = await game({ seed: 57 });
  const p = g.state.player;
  p.meters.local = 50;
  assert.equal(standingView(g.state).options.every((o) => !o.ready), true, 'below 65 nothing can be spent');
  p.meters.local = 80;
  const base = p.meters.partyBase, loc = p.meters.local;
  const r = g.spendStanding('volunteers');
  assert.equal(r.ok, true, r.error);
  assert.ok(p.meters.local < loc && p.meters.partyBase > base, 'standing spent; the party gains');
  assert.equal(g.spendStanding('volunteers').ok, false, 'not again this week');
  assert.ok(g.office().standing.options.find((o) => o.id === 'volunteers').why, 'the office says when');
  const lob = await asPosition('lobbyist', 3);
  assert.equal(lob.office().standing, null, 'no riding, nothing to spend');
});

test('the constituents\' objective is a gain over the quarter, not a fixed bar', () => {
  const defs = OBJECTIVES?.constituents || [];
  const flat = Array.isArray(defs) ? defs : Object.values(defs).flat();
  const all = JSON.stringify(flat);
  assert.match(all, /local_gain/);
});
