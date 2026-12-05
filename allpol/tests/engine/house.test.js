// The 13 December replay, the chamber seating and the division sequence, the heckle meter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo } from './_helpers.js';
import { division, members, seatPlan, heckle } from '../../engine/house.js';
import { clone } from '../../engine/util.js';

let atVote = null;
async function weekOfTheVote() {
  if (atVote) return atVote;
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    const g = await holdTo(await game({ seed }), 28);
    const ms = members(g.state, g.world);
    const n = (p) => ms.filter((m) => m.party === p && !m.speaker).length;
    if (n('NDP') === 27 && n('PC') === 136 && n('SC') === 5 && n('LIB') === 113) { atVote = g; return g; }
  }
  throw new Error('no seed reproduced the December composition');
}
test('December composition: LIB 113 voting (Speaker excluded), NDP 27, PC 136 (Janelle crossed), SC 5', async () => {
  const g = await weekOfTheVote();
  assert.ok(g.state.flags.janelle_crossed);
});
test('historical attendance (3 PC absent, 1 Liberal absent, SoCred abstaining) → 139–133 against the government', async () => {
  const g = await weekOfTheVote();
  const s = clone(g.state);
  const ms = members(s, g.world);
  const pcs = ms.filter((m) => m.party === 'PC' && m.mpId !== s.player.id).slice(0, 3).map((m) => m.mpId);
  const lib = ms.filter((m) => m.party === 'LIB' && !m.speaker).slice(0, 1).map((m) => m.mpId);
  const r = division(s, g.world, { id: 'V', sponsor: 'opposition' }, { confidence: true, historical: { absent: [...pcs, ...lib], socred: 'abstain' } });
  assert.equal(r.yeas, 139); assert.equal(r.nays, 133); assert.equal(r.survived, false);
});
test('SoCred voting with the government at full attendance → the government survives 141–140', async () => {
  const g = await weekOfTheVote();
  const s = clone(g.state);
  const r = division(s, g.world, { id: 'V', sponsor: 'opposition' }, { confidence: true, historical: { absent: [], socred: 'government' } });
  assert.equal(r.nays, 141); assert.equal(r.yeas, 140); assert.equal(r.survived, true);
});
test('a divergence flips it: the player abstains with full attendance and SoCred on side → 140–140, a tie keeps the government', async () => {
  const g = await weekOfTheVote();
  const s = clone(g.state);
  const r = division(s, g.world, { id: 'V', sponsor: 'opposition' }, { confidence: true, historical: { absent: [], socred: 'government' }, playerVote: 'abstain' });
  assert.equal(r.yeas, 140); assert.equal(r.nays, 140); assert.equal(r.survived, true);
});
test('seatPlan: 282 seats, each MP once, the player once, a Speaker', async () => {
  const g = await game();
  const plan = seatPlan(g.state, g.world);
  const ids = plan.seats.map((x) => x.mpId).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(plan.seats.filter((x) => x.isPlayer).length, 1);
  assert.ok(plan.speaker);
  assert.equal(ids.length + (plan.speaker && !ids.includes(plan.speaker) ? 1 : 0), 282);
});
test('the division sequence lists every voting MP exactly once and matches the count', async () => {
  const g = await weekOfTheVote();
  const s = clone(g.state);
  const r = division(s, g.world, { id: 'V', sponsor: 'opposition' }, { confidence: true });
  const ys = r.sequence[0].rows.flat(), ns = r.sequence[1].rows.flat();
  assert.equal(ys.length, r.yeas); assert.equal(ns.length, r.nays);
  assert.equal(new Set([...ys, ...ns]).size, ys.length + ns.length);
});
test('heckle stays in 0–100 and rises with a Speaker intervention', () => {
  const base = { exchange_edge: 'even', speaker_intervention: 'none', clip_worthy: false, risk: 1 };
  for (const e of ['player', 'minister', 'even']) for (const si of ['none', 'order', 'warning', 'named']) for (const r of [0, 1, 2, 3]) { const h = heckle({ exchange_edge: e, speaker_intervention: si, clip_worthy: r > 2, risk: r }); assert.ok(h >= 0 && h <= 100); }
  assert.ok(heckle({ ...base, speaker_intervention: 'order' }) > heckle(base));
});
