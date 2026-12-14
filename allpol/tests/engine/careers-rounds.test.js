// Career selection rounds that actually run (batch 6): every quarter, at the session's selection weeks and on a
// vacancy, for every party; nobody holds a post twice; the next door says when the next round is and what counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { nextDoor, careerRounds, findVacancies } from '../../engine/careers.js';

test('thirty turns: at least three rounds, no duplicate posts for the player or anyone else', async () => {
  const g = await game({ settings: { turnWeeks: 2 } });
  const s = g.state, p = s.player;
  // a member who works: the gates open in the first year
  p.meters.whip = 40; p.meters.leader.competence = 60; p.meters.leader.loyalty = 70; p.meters.caucus = 70; p.meters.press = 55;
  p.accomplishments.push({ id: 'acc-test', title: 'A file seen through', week: 2, weight: 2 });
  for (let t = 0; t < 30 && !g.state.ending; t++) { await g.endWeek(); if (g.state.ending) break; g.nextWeek(); }
  const S = g.state, P = S.player;
  const rounds = S.careers?.rounds || [];
  assert.ok(rounds.length >= 3, `rounds held: ${rounds.length}`);
  assert.ok(rounds.some((r) => r.causes.includes('quarter')), 'a quarterly round');
  const mine = P.posts.map((x) => x.post);
  assert.equal(new Set(mine).size, mine.length, `the player's posts: ${mine.join(', ')}`);
  for (const [id, d] of Object.entries(S.npcs)) if (d?.posts?.length) assert.equal(new Set(d.posts).size, d.posts.length, `${id}: ${d.posts.join(', ')}`);
  // the debriefs went somewhere: the player was considered
  assert.ok(P.debriefs.length >= 1, 'the player was considered in a round');
});

test('the next door names the next round and what counts', async () => {
  const g = await game();
  const nd = nextDoor(g.state, g.world);
  assert.ok(nd, 'a door');
  assert.ok(nd.nextRound > g.state.week, `next round week ${nd.nextRound}`);
  assert.match(nd.nextRoundWords, /week/);
  assert.ok(nd.counts.some((c) => /Objectives met/.test(c)) && nd.counts.some((c) => /Question Period/.test(c)) && nd.counts.some((c) => /[Cc]ommittee/.test(c)));
  assert.ok(nd.counts.length === 3);
});

test('a vacancy calls a round', async () => {
  const g = await game();
  const s = g.state, w = g.world;
  const id = Object.values(s.ridings).map((r) => r.mp).find((x) => x && x !== s.player.id);
  (s.npcs[id] ||= {}).posts = ['critic'];
  s.npcs[id].status = 'dead';
  s.week = 5;
  const v = findVacancies(s, w);
  assert.equal(v.length, 1);
  careerRounds(s, w, 5);
  const r = s.careers.rounds.find((x) => x.week === 5);
  assert.ok(r && r.causes.includes('vacancy') && r.vacancies.includes('critic'));
});
