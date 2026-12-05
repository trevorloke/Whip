// Parties as data: any number; emergence, folding, mergers (supermajority at BOTH conventions). Polls: the roster
// with house effects, the average, the monthly published poll with its footnote and disclaimer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo } from './_helpers.js';
import { foundParty, foldParty, proposeMerger, ratifyMerger, partyIds, partyOf } from '../../engine/parties.js';
import { roster, aggregate, pollsterName, POLL_DISCLAIMER } from '../../engine/polls.js';
import { clone } from '../../engine/util.js';

test('the 1979 party system loads as data with seat counts', async () => {
  const g = await game();
  const ids = partyIds(g.state);
  for (const p of ['PC', 'LIB', 'NDP', 'SC']) assert.ok(ids.includes(p));
  const seats = ids.reduce((s, k) => s + (g.state.parties[k].seats || 0), 0);
  assert.ok(seats >= 281 && seats <= 282);
});
test('a party can emerge and fold; opinion stays normalized', async () => {
  const g = await game();
  const s = clone(g.state);
  const id = foundParty(s, g.world, 'western_protest');
  assert.ok(s.parties[id] && s.polls.opinion[id] > 0);
  foldParty(s, g.world, id);
  assert.equal(s.parties[id].status, 'defunct');
  assert.ok(!(id in s.polls.opinion));
});
test('a merger needs the supermajority at both conventions', async () => {
  const g = await game();
  let passed = 0, failed = 0, oneSided = 0;
  for (let i = 0; i < 12; i++) {
    const s = clone(g.state);
    s.seed = 1000 + i;
    const terms = i % 2 ? { name: 0.5, leader_rules: 0.5, constitution: 0.5, policy: 0.5, assets_debts: 0.5, ridings: 0.5, sitting_mps: 0.5 } : { name: 0.95, leader_rules: 0.95, constitution: 0.95, policy: 0.95, assets_debts: 0.95, ridings: 0.95, sitting_mps: 0.95 };
    const m = proposeMerger(s, g.world, { a: 'PC', b: 'SC', terms, endorsedBy: ['PC', 'SC'] });
    const r = ratifyMerger(s, g.world, m);
    const both = Object.values(r.votes).every((v) => v.passed);
    assert.equal(r.status === 'passed', both);
    for (const v of Object.values(r.votes)) assert.equal(v.passed, v.share >= v.threshold);
    if (r.status === 'passed') { passed++; assert.equal(s.parties.PC.status, 'defunct'); } else failed++;
    if (Object.values(r.votes).some((v) => v.passed) && !both) oneSided++;
  }
  assert.ok(passed + failed === 12);
  void oneSided; void partyOf;
});
test('the pollster roster carries house effects; real names by default, fictional on request', async () => {
  const g = await game();
  const r = roster(g.world, 1979);
  assert.ok(r.length >= 2);
  assert.ok(r.every((p) => p.houseEffect || p.house || p.effects));
  const id = r[0].id;
  const s = clone(g.state);
  assert.equal(pollsterName(s, g.world, id), r[0].name);
  s.settings.realPollsters = false;
  assert.equal(pollsterName(s, g.world, id), r[0].fictionalName);
});
test('the average and the monthly published poll (footnote + disclaimer)', async () => {
  const g = await holdTo(await game(), 10);
  const a = aggregate(g.state, g.world);
  const sum = Object.values(a.avg).reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sum - 100) < 2, `avg sums to ${sum}`);
  const pub = g.state.polls.published;
  assert.ok(pub.length >= 2);
  for (const p of pub) assert.ok(p.footnote.includes(POLL_DISCLAIMER));
});
