// The leader's office (careers batch 6): a player who wins a convention leads the party, drops the committee seat
// and a member's invitations, names critics, picks the opposition day, chairs caucus, tours, leads the QP round, and
// moves non-confidence in a minority government, which can bring it down.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { openRace, enterRace, tickRaces } from '../../engine/continuity.js';
import { appointCritic, moveNonConfidence, leaderView, pickOppositionDay, chairCaucus, tickLeaderOffice, nonConfidenceDoor } from '../../engine/leader.js';
import { confidenceVote } from '../../engine/house.js';
import { fixedBlocks } from '../../engine/activities.js';

async function winConvention(g) {
  const s = g.state, w = g.world, p = s.player;
  p.meters.caucus = 70; p.meters.profile = 60;
  p.house.committee = 'Finance, Trade and Economic Affairs'; p.posts.push({ post: 'committee_member', detail: 'x', since: 1, tier: 0 });
  const race = openRace(s, w, p.party, { weeks: 6 });
  assert.ok(race, 'a race');
  const r = enterRace(s, w);
  assert.equal(r.ok, true, r.error);
  for (const c of race.candidates) c.support = c.id === p.id ? 80 : 5;
  for (let i = 0; i < 12 && race.status === 'open'; i++) { s.week++; tickRaces(s, w); for (const c of race.candidates) c.support = c.id === p.id ? 80 : 5; }
  assert.equal(race.winner, p.id, 'the player won the convention');
  return race;
}

test('a player who wins a convention appoints critics, moves non-confidence and can bring down a minority', async () => {
  const g = await game({ archetype: 'lib_toronto_organizer' });
  const s = g.state, w = g.world, p = s.player;
  await winConvention(g);
  // the week turns over in the leader's office: the committee seat and the member's posts are gone, the critics named
  tickLeaderOffice(s, w);
  assert.equal(p.house.committee, null);
  assert.ok(!p.posts.some((x) => x.post === 'committee_member'));
  const v = leaderView(s, w);
  assert.ok(v && v.critics.length >= 12 && v.critics.every((c) => c.critic), 'every file has a critic');
  const file = v.critics[0].file, other = v.bench.find((b) => !v.critics.some((c) => c.critic?.id === b.id));
  const a = appointCritic(s, w, file, other.id);
  assert.equal(a.ok, true, a.error);
  assert.equal(leaderView(s, w).critics.find((c) => c.file === file).critic.id, other.id);
  assert.ok(typeof leaderView(s, w).critics[0].critic.value === 'number' && ['loyal', 'steady', 'sulking'].includes(leaderView(s, w).critics[0].critic.heart), 'a showing tied to regard');
  // a member's invitations are gone: the leader chairs caucus
  s.week = 20; s.phase = 'open';
  const blocks = fixedBlocks(s, w);
  assert.ok(!blocks.some((b) => b.id === 'regional_caucus'), 'no regional caucus');
  assert.match(blocks.find((b) => b.id === 'caucus')?.label || '', /Chair/);
  assert.equal(chairCaucus(s, w, 'listen').ok, true);
  const iss = leaderView(s, w).issues[0];
  assert.equal(pickOppositionDay(s, w, iss.id).ok, true);
  // non-confidence in the minority: both opposition parties want the election
  s.flags.december_vote_held = true;
  s.polls ||= {}; s.polls.latest = { ...(s.polls.latest || {}), avg: { PC: 28, LIB: 46, NDP: 22, SC: 3 } };
  const door = nonConfidenceDoor(s, w);
  assert.equal(door.ok, true, door.why);
  const m = moveNonConfidence(s, w);
  assert.equal(m.ok, true, m.error);
  assert.equal(m.vote.moverId, p.id);
  assert.equal(m.vote.stances.LIB, 'opposition');
  // the vote, with the NDP's appetite as the polls make it
  m.vote.stances.NDP = 'opposition';
  s.week = m.week;
  const res = confidenceVote(s, w, { voteId: m.vote.id });
  assert.equal(res.survived, false, `the government falls ${res.yeas}-${res.nays}`);
  assert.equal(s.flags.govt_defeated, true);
  assert.ok(s.house.divisions.some((d) => d.id === m.vote.id && d.moverId === p.id), 'the division names the leader as mover');
});

test('the leader leads the Question Period round and sets the attack line', async () => {
  const g = await game({ archetype: 'lib_toronto_organizer' });
  await winConvention(g);
  const s = g.state;
  s.week = 1; s.phase = 'open';
  while (!g.live('qp').sitting) { await g.holdWeek(); g.nextWeek(); }
  const qp = g.live('qp');
  assert.equal(qp.role, 'opp_leader');
  assert.ok(qp.turn.options.some((o) => o.id === 'round') && qp.turn.options.some((o) => o.id === 'sharp'));
  const r = g.liveAct('qp', 'round');
  assert.equal(r.ok, true, r.error);
});
