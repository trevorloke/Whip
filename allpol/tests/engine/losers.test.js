// The losers' path (batch 5): a by-election candidate who loses is never stranded. Run here again at the general,
// go back to the old riding, look elsewhere, or return to the old work. Moving ridings to contest is confirmed first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { contestByElection, holdByElection, afterLossOptions } from '../../engine/elections.js';
import { nominationScene } from '../../engine/live.js';
import { callElection } from '../../engine/continuity.js';

async function as(position, extra = {}, seed = 4) {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), position, ridingId: null, ridingDeferred: true, ...extra }, { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  return g;
}
function vacancy(s, pref = 'QC') {
  const rid = Object.keys(s.ridings).find((r) => r.startsWith(pref) && s.ridings[r].mp && s.ridings[r].mp !== s.player.id);
  s.house.byElections[rid] = { ridingId: rid, vacantWeek: s.week, status: 'called', calledWeek: s.week, pollingWeek: s.week + 5, auto: true, cause: 'death', formerMp: s.ridings[rid].mp };
  s.ridings[rid].mp = null;
  return rid;
}

test('a deferred lobbyist contests a by-election, loses, and goes back to lobbying', async () => {
  const g = await as('lobbyist');
  const s = g.state, w = g.world;
  const rid = vacancy(s);
  assert.equal(contestByElection(s, w, rid).ok, true);
  const p = s.player;
  assert.equal(p.ridingDeferred, false);
  assert.equal(p.ridingId, rid);
  assert.equal(p.position, 'candidate');
  assert.equal(p.formerPosition, 'lobbyist');
  assert.ok(p.meters.local <= 30, 'standing starts afresh');
  assert.ok(p.association.presidentNpcId, 'the riding\'s people are settled');
  s.house.byElections[rid].push = -40;   // a hopeless campaign
  holdByElection(s, w, rid);
  assert.equal(p.contest.kind, 'lost');
  const sc = nominationScene(s, w);
  assert.equal(sc.kind, 'beaten');
  const ids = afterLossOptions(s, w).map((o) => o.id);
  assert.deepEqual(ids.filter((x) => ['here', 'another', 'return'].includes(x)), ['here', 'another', 'return']);
  const r = g.liveAct('nomination', 'return');
  assert.equal(r.ok, true, r.error);
  assert.equal(p.position, 'lobbyist');
  assert.equal(p.contest, null);
  assert.ok(g.view('desk'));
});

test('another loser stays on as the candidate for the general election, and is on its ballot', async () => {
  const g = await as('organiser');
  const s = g.state, w = g.world;
  const rid = vacancy(s, 'ON');
  contestByElection(s, w, rid);
  s.house.byElections[rid].push = -40;
  holdByElection(s, w, rid);
  assert.equal(g.liveAct('nomination', 'here').ok, true);
  const sc = nominationScene(s, w);
  assert.equal(sc.kind, 'stayed', 'not "acclaimed" for a seat another party just won');
  callElection(s, w, { weeks: 2 });
  for (let i = 0; i < 4 && !(g.state.elections || []).some((e) => e.kind === 'general'); i++) { await g.endWeek(); g.nextWeek(); }
  const e = g.state.elections.find((x) => x.kind === 'general');
  assert.ok(e.ballots[rid].some(([k, name]) => k === 'PC' && name === g.state.player.name));
});

test('moving from a chosen riding to contest is confirmed first; the old candidacy can be taken back after a loss', async () => {
  const world = await getWorld();
  const own = world.ridings.find((r) => r.winner1979 === 'LIB' && r.prov === 'ON');
  const g = await as('candidate', { ridingId: own.id, ridingDeferred: false });
  const s = g.state, w = g.world;
  const rid = vacancy(s, 'MB');
  const first = contestByElection(s, w, rid);
  assert.equal(first.ok, false);
  assert.ok(first.confirm && /drop your candidacy/.test(first.why));
  assert.equal(contestByElection(s, w, rid, { confirm: true }).ok, true);
  s.house.byElections[rid].push = -40;
  holdByElection(s, w, rid);
  assert.ok(afterLossOptions(s, w).some((o) => o.id === 'home'));
  assert.equal(g.liveAct('nomination', 'home').ok, true);
  assert.equal(s.player.ridingId, own.id);
});

test('a candidate beaten at a general election who was not a member is offered the same choices', async () => {
  const world = await getWorld();
  const tough = world.ridings.find((r) => r.winner1979 === 'LIB' && r.prov === 'QC' && (r.baseShares?.PC || 0) < 0.1);
  const g = await as('candidate', { ridingId: tough.id, ridingDeferred: false });
  g.state.player.formerPosition = 'staffer';
  g.state.player.contest.from = 'staffer';
  callElection(g.state, g.world, { weeks: 2 });
  for (let i = 0; i < 4 && !(g.state.elections || []).some((e) => e.kind === 'general'); i++) { await g.endWeek(); g.nextWeek(); }
  const p = g.state.player;
  assert.equal(p.contest.kind, 'lost');
  assert.equal(p.contest.election, 'general');
  assert.ok(afterLossOptions(g.state, g.world).some((o) => o.id === 'return'));
});
