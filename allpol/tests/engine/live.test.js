// Live events as scenes (owner feedback 7 Dec): Question Period with the player's turn for every role, leadership
// races with platforms, delegates, debates and convention ballots, the campaign debate, and the nomination contest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld, holdTo } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { openRace, callElection } from '../../engine/continuity.js';
import { isSitting } from '../../engine/time.js';

async function as(extra, seed = 5) {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), ...extra }, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}
async function toSitting(g) { while (!isSitting(g.world, g.week) || g.state.flags.campaign) { await g.holdWeek(); g.nextWeek(); } return g; }

test('Question Period: a backbencher waits for a turn, takes it once, and the exchange is theirs', async () => {
  const g = await toSitting(await game({ seed: 3 }));
  const sc = g.live('qp');
  assert.equal(sc.sitting, true);
  assert.equal(sc.role, 'gov_member');
  assert.ok(sc.exchanges.length >= 6, 'a full order of questions');
  for (const x of sc.exchanges) { assert.ok(x.asker?.name && x.minister?.name, 'named members'); if (!x.mine) assert.ok(x.q.length > 40 && x.a.length > 20); }
  assert.equal(sc.exchanges[0].askerTitle, 'Leader of the Opposition');
  assert.equal(sc.turn.options.length, 3);
  assert.ok(sc.turn.index > 0 && sc.turn.index < sc.exchanges.length, 'the turn comes in the middle of the hour');
  const before = JSON.stringify(g.state.player.meters);
  const r = g.liveAct('qp', sc.turn.options[0].id);
  assert.equal(r.ok, true);
  assert.ok(r.text.length > 20);
  assert.notEqual(JSON.stringify(g.state.player.meters), before, 'the turn has an effect');
  assert.equal(g.liveAct('qp', sc.turn.options[1].id).ok, false, 'one turn a week');
  assert.ok(g.live('qp').done.text);
  assert.ok(g.live().some((x) => x.id === 'qp'));
});

test('Question Period: an opposition member asks; the Gallery and the public gallery watch and act afterwards', async () => {
  const world = await getWorld();
  const lib = world.ridings.find((r) => r.winner1979 === 'LIB' && !r.locked);
  const g = await toSitting(await as({ party: 'LIB', ridingId: lib.id }));
  let sc = g.live('qp');
  assert.equal(sc.role, 'opp_member');
  assert.equal(sc.turn.kind, 'ask');
  const mine = sc.exchanges.find((x) => x.mine === 'ask');
  assert.equal(mine.asker.id, g.state.player.id);
  assert.equal(mine.q, null, 'the question is the player\'s to choose');
  g.liveAct('qp', 'riding');
  sc = g.live('qp');
  assert.match(sc.exchanges.find((x) => x.mine).q, new RegExp(lib.name.replace(/[^\w ]/g, '.')));
  assert.ok(sc.exchanges.find((x) => x.mine).a);

  const m = await toSitting(await as({ position: 'media', outlet: 'O-globe', ridingId: null, ridingDeferred: true }));
  const ms = m.live('qp');
  assert.equal(ms.role, 'press');
  assert.equal(ms.floor, false);
  assert.equal(ms.turn.index, ms.exchanges.length, 'the Gallery acts when the hour is over');
  assert.equal(m.liveAct('qp', 'sketch').ok, true);

  const o = await toSitting(await as({ position: 'organiser', ridingDeferred: true, ridingId: null }));
  assert.equal(o.live('qp').role, 'gallery');
  assert.equal(o.liveAct('qp', 'note').ok, true);
});

test('Question Period: a Prime Minister answers the Leader of the Opposition', async () => {
  const g = await toSitting(await game({ seed: 4 }));
  g.state.parties.PC.leaderId = g.state.player.id; g.state.government.pm = g.state.player.id;
  const sc = g.live('qp');
  assert.equal(sc.role, 'pm');
  assert.equal(sc.turn.kind, 'answer');
  assert.equal(sc.turn.index, 0);
  assert.equal(sc.exchanges[0].minister.id, g.state.player.id);
  assert.equal(g.liveAct('qp', 'straight').ok, true);
  assert.ok(g.live('qp').exchanges[0].a);
});

test('a leadership race: platforms, delegates, weekly events, debates, the player\'s campaign and convention ballots', async () => {
  const g = await game({ seed: 9 });
  g.state.player.meters.caucus = 60;
  const race = openRace(g.state, g.world, 'PC', { weeks: 9 });
  let sc = g.live('race', race.id);
  assert.ok(sc.candidates.length >= 3);
  for (const c of sc.candidates) { assert.equal(c.platform.planks.length, 3); assert.ok(c.platform.slogan); assert.ok(c.delegates > 0); }
  assert.ok(sc.delegates.undecided > 0, 'undecided delegates early in the race');
  assert.equal(sc.debates.length, 2);
  assert.equal(sc.mine.canRun, true);
  assert.equal(g.enterRace().ok, true);
  sc = g.live('race', race.id);
  assert.deepEqual(sc.mine.actions.map((a) => a.id), ['phones', 'tour', 'paper']);
  const mine = () => race.candidates.find((c) => c.id === g.state.player.id).support;
  const s0 = mine();
  assert.equal(g.liveAct('race', 'phones', null, race.id).ok, true);
  assert.ok(mine() > s0);
  assert.equal(g.liveAct('race', 'tour', null, race.id).ok, false, 'one push a week');
  assert.equal(g.liveAct('race', 'debate', 'attack', race.id).ok, true);
  assert.equal(g.liveAct('race', 'speech', 'barn', race.id).ok, true);
  const other = sc.candidates.find((c) => !c.player).id;
  assert.equal(g.liveAct('race', 'ifout', other, race.id).ok, true);
  await holdTo(g, race.conventionWeek + 1);
  sc = g.live('race', race.id);
  assert.equal(sc.status, 'decided');
  assert.ok(sc.events.length >= 8, 'a trail of events');
  assert.equal(sc.debates.filter((d) => d.done).length, 2);
  assert.ok(sc.ballots.length >= 1);
  for (const b of sc.ballots) { assert.ok(b.results.every((x) => x.votes > 0 && x.name)); }
  const tot = sc.ballots[0].results.reduce((n, x) => n + x.votes, 0);
  assert.ok(Math.abs(tot - sc.delegates.total) < 20, 'the first ballot adds up to the delegates');
  if (sc.ballots.length > 1) assert.ok(sc.ballots[0].dropped && sc.ballots[0].to);
  assert.ok(sc.winner.name);
  assert.ok(sc.speechNote);
});

test('the campaign: tours, the debate to a leader\'s plan, and the spin room', async () => {
  const g = await game({ seed: 6 });
  g.state.parties.PC.leaderId = g.state.player.id; g.state.government.pm = g.state.player.id;
  callElection(g.state, g.world, { weeks: 5 });
  let sc = g.live('campaign');
  assert.equal(sc.weeksLeft, 5);
  assert.ok(sc.tour.length >= 3);
  assert.equal(sc.mine.role, 'leader');
  assert.equal(sc.mine.plan.options.length, 3);
  assert.equal(g.liveAct('campaign', 'plan', 'attack').ok, true);
  assert.equal(g.liveAct('campaign', 'tour', 'Quebec').ok, true);
  assert.equal(g.liveAct('campaign', 'tour', 'Ontario').ok, false, 'one tour a week');
  assert.equal(g.live('campaign').tour.find((t) => t.player && t.week === g.week).city, 'Montreal');
  await g.holdWeek(); g.nextWeek();
  await g.holdWeek(); g.nextWeek();
  assert.equal(g.live('campaign').debate.state, 'tonight');
  await g.holdWeek(); g.nextWeek();
  sc = g.live('campaign');
  assert.equal(sc.debate.state, 'done');
  assert.equal(sc.debate.style, 'attack');
  assert.equal(sc.debate.rounds.length, 3);
  assert.ok(sc.debate.rounds[0].lines.length >= 3);
  assert.ok(sc.debate.winner.name);
  assert.equal(g.liveAct('campaign', 'spin').ok, true);
  assert.equal(g.liveAct('campaign', 'spin').ok, false);
  assert.ok(g.live().some((x) => x.id === 'campaign'));
});

test('the nomination contest plays out: sign up members and win it, or do nothing and lose it', async () => {
  const world = await getWorld();
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const lazy = await as({ position: 'candidate', ridingId: own.id });
  assert.equal(lazy.state.player.contest.kind, 'nomination');
  let sc = lazy.live('nomination');
  assert.equal(sc.kind, 'contest');
  assert.equal(sc.rival.sitting, true);
  assert.ok(sc.weeksLeft >= 6);
  assert.ok(sc.estimate.theirs > sc.estimate.mine, 'the sitting member starts ahead');
  await holdTo(lazy, sc.meetingWeek + 1);
  assert.equal(lazy.state.player.contest.kind, 'lost');
  sc = lazy.live('nomination');
  assert.equal(sc.kind, 'lost');
  assert.ok(sc.result.theirs > sc.result.mine);
  assert.equal(lazy.liveAct('nomination', 'another').ok, true);
  assert.equal(lazy.state.player.ridingDeferred, true);
  assert.equal(lazy.office().ridingDeferred, true, 'the office offers a new riding');

  const keen = await as({ position: 'candidate', ridingId: own.id });
  const meeting = keen.live('nomination').meetingWeek;
  while (keen.week < meeting) {
    assert.equal(keen.liveAct('nomination', 'sell').ok, true);
    assert.equal(keen.liveAct('nomination', 'executive').ok, true);
    assert.equal(keen.liveAct('nomination', 'sell').ok, false, 'two pushes a week');
    if (keen.week === meeting - 1) { keen.state.settings.turnWeeks = 2; assert.equal(keen.pairsNext(), false, 'the meeting week is played, not skipped'); keen.state.settings.turnWeeks = 1; }
    await keen.holdWeek(); keen.nextWeek();
  }
  keen.liveAct('nomination', 'speech', 'future');
  await keen.holdWeek(); keen.nextWeek();
  const c = keen.state.player.contest;
  assert.equal(c.kind, 'general');
  assert.equal(c.nominated, true);
  assert.ok(c.result.mine > c.result.theirs);
  assert.equal(keen.live('nomination').kind, 'won');
  assert.ok(keen.state.continuityWire.some((x) => /wins the .* nomination/.test(x.text)));
});

test('a candidate who lost the nomination is not on the ballot at the general election', async () => {
  const world = await getWorld();
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId && r.margin === 'safe');
  const g = await as({ position: 'candidate', ridingId: own.id });
  g.state.player.contest = { kind: 'lost', ridingId: own.id, heldWeek: 1, result: { mine: 1, theirs: 2 } };
  callElection(g.state, g.world, { weeks: 2 });
  await holdTo(g, g.state.electionDue.week + 1);
  assert.equal(g.state.player.position, 'candidate');
  assert.notEqual(g.state.ridings[own.id].mp, g.state.player.id);
});
