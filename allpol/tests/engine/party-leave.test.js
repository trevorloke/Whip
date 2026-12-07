// Party membership, part 1 (owner, 7 Dec): any player who belongs to a party can leave it and sit as an independent,
// at once, with real and position-appropriate consequences; the count and the confidence arithmetic follow at once;
// a Gallery reporter never sees any of it; old saves load.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld, holdTo } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { POSITIONS } from '../../engine/creation.js';
import { checkInvariants } from '../../engine/state.js';
import { fixedBlocks, availableActivities } from '../../engine/activities.js';
import { shownBars } from '../../engine/careers.js';
import { division } from '../../engine/house.js';
import { generalElection } from '../../engine/seats.js';
import { arithmetic, readStatement, mem } from '../../engine/membership.js';
import { partyLines } from '../../engine/party.js';
import { buildPayload } from '../../engine/gmreq.js';
import { openRace } from '../../engine/continuity.js';

const GOOD = 'I was sent here by the people of Peterborough, not by a whip. On interest rates my party has stopped listening to the families and the small shops at home, and I will not vote for a budget that hurts them. I remain their member, I will continue to serve every constituent, and I will vote on each question as the riding would.';

async function as(position, extra = {}, seed = 31) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const pos = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...pos, ...extra }, { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  return g;
}

test('an MP leaves the caucus at once: the seat moves, the rooms and the whip go, the story is told', async () => {
  const g = await game({ seed: 5 });
  await holdTo(g, 20);
  const s = g.state, p = s.player;
  const before = { pc: s.parties.PC.seats, oth: s.parties.OTH.seats, local: p.meters.local, profile: p.meters.profile };
  const v = g.party();
  assert.equal(v.status, 'member');
  assert.equal(v.leave.can, true);
  assert.ok(v.leave.consequences.length >= 5, 'the confirmation states the consequences');
  assert.ok(v.leave.consequences.some((c) => /from \d+ seats to \d+/.test(c)), 'the count is in the preview');
  assert.ok(v.leave.consequences.some((c) => new RegExp(g.world.ridingById[p.ridingId].name).test(c)), 'the riding is named');
  assert.ok(fixedBlocks(s, g.world).some((b) => b.id === 'caucus'), 'a member is invited to caucus');
  const r = g.partyAct('leave', { reason: 'riding', text: GOOD });
  assert.equal(r.ok, true, r.error);
  assert.equal(p.party, 'OTH');
  assert.equal(g.party().status, 'independent');
  assert.equal(s.parties.PC.seats, before.pc - 1);
  assert.equal(s.parties.OTH.seats, before.oth + 1);
  assert.equal(s.government.minority, true);
  assert.deepEqual(p.posts, []);
  assert.equal(p.people.deputy_whip, null);
  assert.equal(p.meters.whip, 0);
  assert.ok(p.meters.profile > before.profile, 'press attention');
  assert.ok(!fixedBlocks(s, g.world).some((b) => /caucus/.test(b.id)), 'no caucus invitations for an independent');
  assert.ok(!shownBars(s).some((b) => ['leader', 'whip', 'caucus'].includes(b.id)), 'no leader, whip or caucus bar');
  assert.equal(availableActivities(s, g.world).find((a) => a.id === 'caucus_speech').available ?? availableActivities(s, g.world).find((a) => a.id === 'caucus_speech').ok, false);
  assert.match(r.text, /independent/);
  assert.ok(r.read.q >= 0.6, `a good statement reads well (${r.read.q})`);
  assert.ok(r.stayed.length + r.turned.length > 0, 'former colleagues take sides');
  assert.deepEqual(checkInvariants(s, g.world).filter((x) => !x.startsWith('plan')), []);
  // leaving again is refused with the reason
  const again = g.partyAct('leave', {});
  assert.equal(again.ok, false);
  assert.match(again.error, /already sit as an independent/);
  // the papers and the game master get it
  const lines = partyLines(s, g.world);
  assert.ok(lines.some((l) => /INDEPENDENT/.test(l) && /Progressive Conservative/.test(l)), lines.join('\n'));
  const payload = buildPayload(s, g.world, 'gm_answer', { text: 'What now?', desk: [] });
  assert.match(payload.record.player.membership, /independent/);
  assert.ok(payload.ctx.liveScenes.some((l) => /INDEPENDENT/.test(l)));
  assert.equal(payload.ctx.context.role, 'independent member');
  await g.endWeek();
  const feed = g.state.press.feed[g.state.week] || g.state.press.feed[g.state.week - 1];
  const all = JSON.stringify(feed);
  assert.match(all, /sit as an independent|sits as an independent/, 'the week\'s papers carry the departure');
  assert.ok(g.state.membership.history.some((h) => h.how === 'left'), 'the dated history has it');
  assert.ok(g.view('career').partyHistory.length >= 2);
  assert.equal(g.view('career').membership, 'Independent');
});

test('the reason and its reception shape the fallout: a good statement costs less at home than silence', async () => {
  const a = await game({ seed: 9 }), b = await game({ seed: 9 });
  await holdTo(a, 12); await holdTo(b, 12);
  const la = a.state.player.meters.local, lb = b.state.player.meters.local;
  a.partyAct('leave', { reason: 'riding', text: GOOD });
  b.partyAct('leave', { reason: 'quiet', text: '' });
  const da = a.state.player.meters.local - la, db = b.state.player.meters.local - lb;
  assert.ok(da > db + 3, `good reason ${da} vs silence ${db}`);
  assert.ok(a.state.player.association.members > b.state.player.association.members, 'more of the association follows a member who gave a reason');
  assert.ok(a.state.membership.indepVote.pts > b.state.membership.indepVote.pts, 'a larger personal vote');
  const w = await getWorld();
  const bad = readStatement(a.state, w, 'The leader is a liar and a coward and a fool.', { about: 'PC' });
  assert.ok(bad.q < 0.3 && bad.attack, 'abuse reads badly');
  assert.ok(bad.notes.some((n) => /headline/.test(n)));
});

test('the arithmetic follows at once: a majority that loses its last spare seat is a minority, with a test to face', async () => {
  const g = await game({ seed: 13 });
  await holdTo(g, 20);
  const s = g.state, w = g.world;
  // give the government exactly a majority of one by moving Liberals across (test set-up only)
  const libs = Object.values(s.ridings).map((r) => r.mp).filter((id) => id && id !== s.player.id && (s.npcs[id]?.party ?? w.npcs[id]?.party) === 'LIB');
  let i = 0;
  while (arithmetic(s).govSeats < arithmetic(s).majority) { (s.npcs[libs[i]] ||= {}).party = 'PC'; i++; s.parties.PC.seats++; s.parties.LIB.seats--; }
  s.government.minority = false; s.house.nextConfidenceWeek = null;
  assert.equal(arithmetic(s).cushion, 0);
  assert.match(g.party().leave.consequences.join(' '), /loses its majority/);
  const r = g.partyAct('leave', { reason: 'principle', text: GOOD });
  assert.equal(r.ok, true);
  assert.equal(s.government.minority, true, 'the government is a minority from that hour');
  assert.ok(s.house.nextConfidenceWeek <= s.week + 3, 'a confidence test follows');
  assert.match(r.line, /lost its majority/);
});

test('an independent votes free: no line, no whip penalty, and the vote counts in the division', async () => {
  const g = await game({ seed: 17 });
  await holdTo(g, 20);
  g.partyAct('leave', { reason: 'conscience', text: GOOD });
  const s = g.state, w = g.world;
  const yea = division(s, w, { id: 'T-1', sponsor: 'opposition' }, { confidence: true, playerVote: 'yea' });
  const nay = division(s, w, { id: 'T-1', sponsor: 'opposition' }, { confidence: true, playerVote: 'nay' });
  const none = division(s, w, { id: 'T-1', sponsor: 'opposition' }, { confidence: true, playerVote: null });
  assert.equal(yea.byMp[s.player.id], 'yea');
  assert.equal(nay.byMp[s.player.id], 'nay');
  assert.equal(none.byMp[s.player.id], 'abstain', 'a vote not declared is an abstention');
  assert.equal(yea.yeas - nay.yeas, 1);
  assert.equal(nay.nays - yea.nays, 1);
  assert.equal(g.view('house').votes.length >= 0, true);
  const whipBefore = s.player.meters.whip;
  s.house.pendingVotes.push({ id: 'V-test', week: s.week, motion: 'A test motion', sponsor: 'government', line: 'yea', confidence: false, playerVote: 'nay' });
  await g.endWeek();
  assert.equal(g.state.player.meters.whip, whipBefore, 'nobody whips an independent');
  const d = g.state.house.divisions.find((x) => x.id === 'V-test');
  assert.equal(d.playerVote, 'nay');
  assert.equal(d.free, true);
  assert.equal((g.state.membership.offences || []).length, 0);
});

test('an independent member can stand again as an independent, with honest odds from local standing', async () => {
  const g = await game({ seed: 21 });
  await holdTo(g, 10);
  const s = g.state, w = g.world, p = s.player;
  g.partyAct('leave', { reason: 'riding', text: GOOD });
  const odds0 = g.party().odds;
  assert.ok(odds0 && odds0.rows.some((r) => r.mine), 'the page shows the riding as it would vote');
  p.meters.local = 20; mem(s).left.q = 0.2;
  const low = g.party().odds.mine;
  p.meters.local = 95; mem(s).left.q = 0.9; p.meters.profile = 70;
  const high = g.party().odds.mine;
  assert.ok(high > low + 15, `local standing decides it (${low} → ${high})`);
  assert.ok(low < 20, 'an unknown independent is nowhere');
  const res = generalElection(s, w, { seedKey: 'test-ind' });
  assert.equal(typeof res.playerWon, 'boolean');
  if (res.playerWon) assert.equal(s.ridings[p.ridingId].mp, p.id);
  assert.equal(p.party, 'OTH');
});

test('a leader who leaves triggers a race in the party left behind; a Prime Minister leaves the office too', async () => {
  const g = await game({ seed: 23 });
  await holdTo(g, 6);
  const s = g.state, p = s.player;
  s.parties.PC.leaderId = p.id; s.government.pm = p.id;
  const v = g.party();
  assert.ok(v.leave.consequences.some((c) => /interim leader/.test(c)));
  assert.ok(v.leave.consequences.some((c) => /Prime Minister/.test(c)));
  const r = g.partyAct('leave', { reason: 'principle', text: GOOD });
  assert.equal(r.ok, true);
  assert.ok(s.races.some((x) => x.party === 'PC' && x.status === 'open'), 'a leadership race opens');
  assert.ok(s.parties.PC.leaderId && s.parties.PC.leaderId !== p.id, 'an interim leader is named');
  assert.equal(s.government.pm, s.parties.PC.leaderId);
  assert.ok(!s.races.find((x) => x.party === 'PC' && x.status === 'open').candidates.some((c) => c.id === p.id));
  assert.equal(g.enterRace().ok, false, 'no candidacy in a party one is not in');
});

test('a member running for the leadership who leaves is out of the race', async () => {
  const g = await game({ seed: 27 });
  await holdTo(g, 5);
  const s = g.state;
  const race = openRace(s, g.world, 'PC', { weeks: 12 });
  s.player.meters.caucus = 60;
  assert.equal(g.enterRace().ok, true);
  g.partyAct('leave', { reason: 'leader', text: GOOD });
  assert.ok(!race.candidates.some((c) => c.id === s.player.id));
});

for (const position of Object.keys(POSITIONS)) {
  test(`leaving, by position: ${position}`, async () => {
    const g = await as(position);
    const s = g.state, p = s.player;
    const v = g.party();
    if (position === 'media') {
      assert.equal(v, null, 'the Gallery has no Party page');
      const r = g.partyAct('leave', {});
      assert.equal(r.ok, false);
      assert.match(r.error, /belongs to no party/);
      assert.deepEqual(partyLines(s, g.world), []);
      assert.equal(buildPayload(s, g.world, 'gm_answer', { text: 'x', desk: [] }).record.player.membership, 'no party (Press Gallery)');
      return;
    }
    assert.equal(v.status, 'member');
    assert.equal(v.leave.can, true);
    const seats = s.parties.PC.seats;
    const r = g.partyAct('leave', { reason: 'principle', text: GOOD });
    assert.equal(r.ok, true, r.error);
    assert.equal(p.party, 'OTH');
    assert.equal(s.parties.PC.seats, position === 'mp' ? seats - 1 : seats, 'only a sitting member moves the count');
    if (position === 'candidate') { assert.equal(p.contest.independent, true); assert.match(g.view('career').who.role, /Independent candidate/); }
    if (position === 'organiser') assert.equal(g.view('career').who.role, 'Independent organiser');
    if (position === 'staffer') assert.equal(g.view('career').who.role, 'Political consultant');
    assert.deepEqual(checkInvariants(s, g.world).filter((x) => !x.startsWith('plan')), []);
    // the game stays playable: several turns, every view
    for (let i = 0; i < 3; i++) { await g.endWeek(); for (const name of ['desk', 'career', 'caucus', 'house', 'rolodex', 'intray']) assert.doesNotThrow(() => g.view(name), `${position}: ${name}`); assert.doesNotThrow(() => g.party()); assert.doesNotThrow(() => g.live()); g.nextWeek(); }
    assert.equal(g.party().status, 'independent');
    assert.deepEqual(checkInvariants(g.state, g.world).filter((x) => !x.startsWith('plan')), []);
  });
}

test('an old save loads: a crossing made under the old rules becomes dated history, and an old independent is one', async () => {
  const g = await game({ seed: 33 });
  await holdTo(g, 4);
  const s = g.state;
  delete s.membership;
  s.player.party = 'OTH';
  s.player.crossedFloor = [{ week: 3, from: 'PC', to: 'OTH' }];
  const v = g.party();
  assert.equal(v.status, 'independent');
  assert.equal(v.former, 'PC');
  assert.ok(v.history.length >= 2);
  assert.ok(!fixedBlocks(s, g.world).some((b) => /caucus/.test(b.id)));
  // and a save with no record at all is simply a member
  const g2 = await game({ seed: 34 });
  delete g2.state.membership;
  assert.equal(g2.party().status, 'member');
  await g2.endWeek();
  assert.ok(g2.state.membership);
});

test('the old instant crossing is gone: asking to cross to a party says to apply', async () => {
  const g = await game({ seed: 35 });
  const r = g.crossFloor('LIB');
  assert.equal(r.ok, false);
  assert.match(r.error, /Apply/);
  assert.equal(g.state.player.party, 'PC');
  assert.equal(g.crossFloor('OTH').ok, true, 'sitting as an independent stays immediate');
});

test('the first days: the lobby, the riding meeting that night, and the first Question Period as an independent', async () => {
  const g = await game({ seed: 37 });
  await holdTo(g, 20);
  g.partyAct('leave', { reason: 'riding', text: GOOD });
  const s = g.state, p = s.player;
  const a = g.party().aftermath;
  assert.equal(a.kind, 'left');
  assert.deepEqual(a.moments.map((m) => m.id), ['lobby', 'riding']);
  assert.ok(a.moments.every((m) => m.options.length === 3 && m.text.length > 80));
  assert.match(a.moments[1].text, new RegExp(g.world.ridingById[p.ridingId].name));
  assert.ok(a.qp && /Speaker/.test(a.qp));
  const members = p.association.members, local = p.meters.local;
  const r1 = g.partyAct('aftermath', { id: 'riding', choice: 'speak', text: GOOD });
  assert.equal(r1.ok, true, r1.error);
  assert.ok(p.association.members > members, 'a good speech brings more of the association over');
  assert.ok(p.meters.local > local);
  assert.ok(p.hours.cardHours >= 4, 'going home costs hours');
  assert.equal(g.partyAct('aftermath', { id: 'riding', choice: 'letter' }).ok, false, 'once');
  const r2 = g.partyAct('aftermath', { id: 'lobby', choice: 'past' });
  assert.equal(r2.ok, true);
  assert.match(r2.text, /photograph|front pages/);
  assert.equal(g.party().aftermath.open, 0);
  // the Speaker's courtesy: a question at the first sitting
  s.player.maiden.question = true;
  const { qpRoster } = await import('../../engine/house.js');
  const { isSitting } = await import('../../engine/time.js');
  while (!isSitting(g.world, s.week)) s.week++;
  s.house.qpRoster = {};
  assert.ok(qpRoster(s, g.world), 'called in Question Period by the Speaker\'s courtesy');
  assert.equal(s.membership.firstQp, s.week);
  // the cartoon of the week is about it, and the turn report says what happened
  const g2 = await game({ seed: 38 });
  await holdTo(g2, 20);
  g2.partyAct('leave', { reason: 'riding', text: GOOD });
  const wrap = await g2.endWeek();
  assert.ok(wrap.party && wrap.party.lines.some((l) => /^You left the Progressive Conservative party/.test(l)), JSON.stringify(wrap.party));
  const c = g2.state.press.cartoon[g2.state.week];
  assert.ok(['open_door', 'canoe_one_paddle'].includes(c.sceneId) && c.cast[0].npcId === g2.state.player.id, 'the cartoon in the paper');
  assert.ok(c.gag);
  g2.nextWeek(); await g2.endWeek(); g2.nextWeek(); await g2.endWeek(); g2.nextWeek(); await g2.endWeek(); g2.nextWeek();
  assert.equal(g2.party().aftermath, null, 'the moments pass');
});

test('a member who endorses another party in public has given grounds', async () => {
  const g = await game({ seed: 39 });
  await holdTo(g, 20);
  const s = g.state;
  s.player.docs.e1 = { id: 'e1', week: s.week, kind: 'statement', status: 'applied', text: 'On this question I will support the Liberals, and I say to my constituents: vote for the Liberals if my own party will not listen.' };
  await g.holdWeek();
  assert.ok(mem(g.state).offences.some((o) => o.kind === 'helped_other'), JSON.stringify(mem(g.state).offences));
});
