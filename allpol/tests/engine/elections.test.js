// Elections and polling as major events (owner feedback 7 Dec): full results, by-elections, the campaign, the brief.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { callElection } from '../../engine/continuity.js';
import { contestByElection } from '../../engine/elections.js';

test('a general election produces a full report: seats, vote, swing, provinces, ballot and debriefs', async () => {
  const g = await game({ seed: 11 });
  callElection(g.state, g.world, { weeks: 2 });
  assert.ok(g.view('desk').campaign?.general);
  for (let i = 0; i < 3 && !(g.state.elections || []).length; i++) { await g.endWeek(); g.nextWeek(); }
  const e = g.state.elections.at(-1);
  assert.equal(e.kind, 'general');
  assert.equal(Object.values(e.seats).reduce((a, b) => a + b, 0), 282);
  assert.ok(Object.keys(e.provs).length >= 10);
  assert.ok(e.mine.ballot.length >= 3 && e.mine.ballot.every((c) => c.name && c.votes > 0));
  assert.ok(e.debrief.PC.feedback && e.debrief.LIB.advice);
  assert.equal(Object.keys(e.ridings).length, 282);
});

test('a vacancy is called and held as a by-election a seatless player can contest', async () => {
  const g = await game({ seed: 5 });
  const s = g.state;
  const rid = Object.keys(s.ridings).find((r) => s.ridings[r].mp && s.ridings[r].mp !== s.player.id && r.startsWith('ON'));
  s.ridings[rid].mp = null;
  s.house.byElections[rid] = { ridingId: rid, vacantWeek: 1, status: 'called', calledWeek: 1, pollingWeek: 3, auto: true };
  assert.equal(contestByElection(s, g.world, rid).ok, false); // a sitting member cannot
  s.player.position = 'organiser';
  assert.equal(contestByElection(s, g.world, rid, { confirm: true }).ok, true); // leaving the riding already chosen is confirmed
  for (let i = 0; i < 4 && g.state.house.byElections[rid].status !== 'held'; i++) { await g.endWeek(); g.nextWeek(); }
  const e = g.state.elections.at(-1);
  assert.equal(e.kind, 'by');
  assert.ok(e.ballot.some((c) => c.name === g.state.player.name));
  assert.equal(typeof e.playerWon, 'boolean');
});

test('the polling brief covers national, regions, leaders, issues and advice for every party', async () => {
  const g = await game();
  const b = g.view('polls');
  assert.ok(b.national.length >= 3 && b.regions.length >= 5 && b.leaders.length >= 3 && b.issues.length >= 4);
  for (const k of ['PC', 'LIB', 'NDP']) assert.ok(b.advice[k].text.length > 20);
});
