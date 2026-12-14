// Both weeks' House business up front (owner feedback, 7 Dec: both weeks of a turn have House business the player can
// act on). When a two-week turn opens, next week's Order Paper is already out: its divisions and its Question Period.
// The member settles both weeks' votes and takes both Question Periods before ending the turn, and nothing in the
// second week is decided without them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo, text } from './_helpers.js';
import { isSitting } from '../../engine/time.js';
import { qpDone } from '../../engine/live.js';
import { qpRoster } from '../../engine/house.js';

const DAY = /^(Monday|Tuesday|Wednesday|Thursday|Friday) \d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December)$/;

test('over ten sitting turns the member casts every routine division and plays Question Period in both weeks', async () => {
  const g = await game({ seed: 21, settings: { turnWeeks: 2 } });
  await holdTo(g, 19);
  const W = g.world;
  let sittingTurns = 0, pairedSitting = 0, castTotal = 0, guard = 0;
  while (sittingTurns < 10) {
    assert.ok(++guard < 90 && !g.state.ending, 'ten sitting turns come up');
    const s = g.state, wk = s.week;
    const pairs = g.pairsNext();
    const weeks = pairs ? [wk, wk + 1] : [wk];
    const sitting = weeks.filter((w) => isSitting(W, w) && !s.flags.campaign);
    // the member is in the House when it sits
    for (const f of g.view('desk').hours.fixed) g.acceptBlock(f.id);
    // the Order Paper shows both weeks of the turn, each sitting day by name
    const op = g.view('house').orderPaper;
    assert.deepEqual(op.map((w) => w.week), [wk, wk + 1], 'this week and next week are on the paper');
    for (const w of op) for (const x of w.items) assert.match(x.dateLabel, DAY, `a sitting day by name: ${x.dateLabel}`);
    // every routine division of the turn is on the paper when the turn opens, and the member decides each one
    const set = {};
    for (const v of s.house.pendingVotes.filter((x) => !x.confidence && weeks.includes(x.week))) {
      const line = g.view(`vote:${v.id}`).whip.line;
      assert.ok(['yea', 'nay', 'abstain'].includes(line), `a whipped line on ${v.motion}`);
      const r = g.setVote(v.id, line);
      assert.equal(r.ok, true);
      set[v.id] = line;
      assert.ok(op.find((w) => w.week === v.week).items.some((x) => x.kind === 'vote' && x.id === v.id), 'the division is on that week\'s Order Paper');
    }
    // the member takes their turn in Question Period in every sitting week of the turn
    const qpWeeks = g.live('qp').weeks.map((w) => w.week);
    assert.deepEqual(qpWeeks, sitting, 'each sitting week of the turn has its Question Period open to the member');
    for (const w of sitting) {
      const sc = g.live('qp', w);
      assert.equal(sc.week, w);
      assert.ok(sc.sitting && !sc.done && sc.turn.options.length, `Question Period, ${sc.day} of week ${w}`);
      const r = g.liveAct('qp', sc.turn.options[sc.turn.options.length - 1].id, w);
      assert.equal(r.ok, true, `the turn in week ${w}'s Question Period is taken`);
      assert.equal(g.liveAct('qp', sc.turn.options[0].id, w).ok, false, 'one turn a week');
    }
    const before = s.house.divisions.length;
    await g.endWeek();
    const ran = g.state.lastWrap.turnWeeks || [g.week];
    assert.deepEqual(ran, weeks, 'the turn ran the weeks it said it would');
    if (sitting.length) sittingTurns++;
    if (sitting.length === 2) pairedSitting++;
    for (const d of g.state.house.divisions.slice(before).filter((x) => !x.confidence)) {
      assert.ok(d.id in set, `${d.id}: ${d.title || d.motion} (week ${d.week}) was on the paper for the member to decide`);
      assert.equal(d.playerVote, set[d.id], `the member's vote on ${d.id} was cast as decided`);
      castTotal++;
    }
    for (const w of sitting) assert.ok(qpDone(g.state, w), `the Question Period of week ${w} was played`);
    g.nextWeek();
  }
  assert.ok(pairedSitting >= 4, `two-week sitting turns came up (${pairedSitting})`);
  assert.ok(castTotal >= 10, `routine divisions were cast (${castTotal})`);
});

test('a question for next week\'s Question Period slot is written in this turn and put in its own week', async () => {
  const g = await game({ seed: 21, settings: { turnWeeks: 2 } });
  await holdTo(g, 23);
  const s = g.state, wk = s.week;
  assert.ok(g.pairsNext() && isSitting(g.world, wk + 1), 'a two-week sitting turn');
  // the whip's list for next week names the member (the list is drawn when the turn opens)
  s.player.maiden.question = true; s.player.house.qpWeeks = [wk - 20]; delete s.house.qpRoster[wk + 1];
  const slot = qpRoster(s, g.world, wk + 1);
  assert.ok(slot && slot.week === wk + 1, 'on next week\'s list');
  assert.equal(qpRoster(s, g.world, wk + 2), null, 'and not on the list again the week after');
  const item = g.view('house').orderPaper[1].items.find((x) => x.kind === 'qp');
  assert.ok(item.slot && item.slot.writeHref === `#thread/qp-${wk + 1}`, 'the Order Paper offers it to be written now');
  const id = g.newDocument('qp_question', { week: wk + 1 });
  assert.equal(s.player.docs[id].week, wk + 1, 'the question belongs to next week');
  const res = await g.submitDocument(id, { text: text(60) });
  assert.ok(!res.error, 'judged now');
  await g.endWeek();
  assert.deepEqual(g.state.lastWrap.turnWeeks, [wk, wk + 1]);
  assert.equal(g.state.player.docs[id].status, 'applied', 'put when its week sat');
  assert.ok(g.state.press.hansard.some((h) => h.docId === id && h.week === wk + 1), 'Hansard prints it in the week it was asked');
  // a question for a week that is not in this turn is this week's
  g.nextWeek();
  const other = g.newDocument('qp_question', { week: g.state.week + 5 });
  assert.equal(g.state.player.docs[other].week, g.state.week);
});

test('a confidence vote on next week\'s paper is a night of its own; routine business does not split the turn', async () => {
  const g = await game({ seed: 8, settings: { turnWeeks: 2 } });
  await holdTo(g, 21);
  const s = g.state;
  assert.ok(s.house.pendingVotes.some((v) => v.week === 22 && !v.confidence), 'next week\'s division is already on the paper');
  assert.equal(g.pairsNext(), true, 'routine business next week does not stop the turn running on');
  s.house.pendingVotes.push({ id: 'V-conf-test', week: 22, motion: 'An opposition motion of non-confidence', sponsor: 'opposition', confidence: true, day: 3 });
  assert.equal(g.pairsNext(), false, 'a confidence vote next week opens a turn of its own');
});
