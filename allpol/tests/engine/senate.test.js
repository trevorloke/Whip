// Batch 8: the Red Chamber. A senator puts questions to the Leader of the Government in the Senate, votes on a
// Commons bill at third reading in the Senate (and can amend or delay it on the legislative calendar), sits on a
// standing committee whose study hears witnesses and tables a report, answers the letters from the province, and
// books the hours of it all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, ARCH } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';

test('a senator votes on a bill, sits on a committee that reports, and books 50 hours of Senate work', async () => {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, ARCH), position: 'senator', ridingId: null, ridingDeferred: true }, { seed: 5, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  const sc0 = g.live('senate');
  assert.equal(sc0.kind, 'chamber');
  assert.ok(sc0.leader && sc0.committee.name && sc0.letters.list.length, 'the leader, a committee seat and letters from home');
  assert.ok(g.office().staff.aide?.name, 'a senator\'s office with an assistant');
  assert.ok(g.live('now').some((x) => x.href === '#senate'), 'the chamber is on the list of what is on');
  let voted = null, asked = 0, reports = 0;
  for (let i = 0; i < 40 && !(voted && reports && asked); i++) {
    const sc = g.live('senate');
    assert.equal(g.liveAct('senate', 'letters').ok, true, `week ${g.week}: the letters`);
    const c = g.liveAct('senate', sc.committee.canReport ? 'report' : 'hearing');
    assert.equal(c.ok, true, `week ${g.week}: the committee: ${c.error}`);
    if (c.report) reports++;
    if (sc.sitting && sc.qp.topics.length && g.liveAct('senate', 'qp', sc.qp.topics[0].id).ok) asked++;
    const b = sc.bills.find((x) => !x.mine);
    if (b && !voted) {
      const before = g.state.house.leg.bills.find((x) => x.id === b.id).due;
      const r = g.liveAct('senate', 'vote', b.id, 'amend');
      assert.equal(r.ok, true, r.error);
      voted = { bill: b.id, result: r.result, before };
      const after = g.state.house.leg.bills.find((x) => x.id === b.id);
      if (r.result === 'amended') assert.ok(after.due > before && after.senateAmended, 'an amendment holds the bill on the calendar');
      assert.equal(g.liveAct('senate', 'vote', b.id, 'yea').ok, false, 'one say per bill');
    }
    await g.endWeek(); g.nextWeek();
  }
  assert.ok(voted, 'the senator voted on a Commons bill');
  assert.ok(reports >= 1, 'the committee tabled a report');
  assert.ok(asked >= 1, 'a question to the government leader');
  const S = g.state.player.senate;
  assert.ok(S.votes.some((v) => v.bill === voted.bill && v.yeas > 0), 'the vote is recorded with its count');
  const hours = Object.values(S.hours).reduce((a, b) => a + b, 0);
  assert.ok(hours >= 50, `at least 50 hours of Senate work (${hours})`);
  await g.endWeek(); g.nextWeek();
  const all = Object.values(g.state.press.feed).flatMap((f) => (f.wire || []).map((x) => x.text)).join(' | ');
  assert.match(all, /Senate Standing Committee on .* tables its report/, 'the report is in the papers');
  // the bill still becomes law in time
  for (let i = 0; i < 8; i++) { await g.endWeek(); g.nextWeek(); }
  const bill = g.state.house.leg.bills.find((x) => x.id === voted.bill);
  assert.ok(['law', 'active'].includes(bill.status));
});
