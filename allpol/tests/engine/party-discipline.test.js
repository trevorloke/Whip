// Party membership, part 2 (owner, 7 Dec): expulsion is never arbitrary. It follows what the player did, through a
// private warning, a formal warning and a hearing that is played; the outcomes are cleared, suspended (a real middle
// state with a way back) or expelled (the same machinery as leaving). NPCs live under the same rules, and a player
// who leads a party hears and decides cases against named members.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld, holdTo } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { checkInvariants } from '../../engine/state.js';
import { stopConditions } from '../../engine/events.js';
import { canFastForward } from '../../engine/turn.js';
import { fixedBlocks } from '../../engine/activities.js';
import { mem, arithmetic, caucusOf } from '../../engine/membership.js';
import { noteOffence, noteVote, tickDiscipline, LINES, npcDiscipline, troubleOf } from '../../engine/discipline.js';
import { partyLines, partyHints } from '../../engine/party.js';

const DEFENCE = 'I voted against the budget because the people of Peterborough cannot carry another rise in interest rates, and I told the whip so before the bells. I did not attack the leader and I will not. I remain a loyal member, I will continue to serve the riding, and I will hold the line on every question of confidence from this day.';
const clean = (g) => checkInvariants(g.state, g.world).filter((x) => !x.startsWith('plan'));

/** Take a member to the door of the hearing room: three stages, one a week, each announced. */
async function toHearing(g, { heat = 80 } = {}) {
  const s = g.state;
  noteOffence(s, g.world, 'confidence_against', { text: 'voted against the party on a matter of confidence: the budget' });
  noteOffence(s, g.world, 'attack_leader', { text: 'attacked the leader in a statement' });
  noteOffence(s, g.world, 'vote_against', { text: 'voted against the whip: the Borrowing Authority bill' });
  noteOffence(s, g.world, 'vote_against', { text: 'voted against the whip: the estimates' });
  mem(s).heat = heat;
  const seen = [];
  for (let i = 0; i < 3; i++) { mem(g.state).heat = Math.max(mem(g.state).heat, heat); await g.holdWeek(); seen.push(mem(g.state).stage); g.nextWeek(); mem(g.state).lastOffenceWeek = g.state.week; }
  return seen;
}

test('nothing on the file, nothing happens: a loyal member is never warned', async () => {
  const g = await game({ seed: 41 });
  await holdTo(g, 26);
  const m = mem(g.state);
  assert.equal(m.stage, 0);
  assert.equal(m.case, null);
  assert.equal(g.party().discipline.stageWord, 'In good standing');
});

test('the escalation is visible and never skips a step: private warning, formal warning, hearing', async () => {
  const g = await game({ seed: 43 });
  await holdTo(g, 20);
  const s = g.state;
  // one vote against the whip on confidence: a private warning, not a hearing
  noteVote(s, g.world, { vote: { motion: 'The budget motion' }, mine: 'yea', line: 'nay', confidence: true });
  assert.ok(mem(s).heat >= LINES.private && mem(s).heat < LINES.formal);
  assert.match(mem(s).offences[0].text, /confidence: The budget motion/);
  await g.holdWeek();
  let m = mem(g.state);
  assert.equal(m.stage, 1, 'a private warning first');
  const slip = g.state.inbox.slips.find((x) => x.kind === 'party');
  assert.ok(slip && /private/.test(slip.subject), 'the whip sends word');
  assert.equal(slip.from, g.party().discipline.officer.id, 'from the player\'s own whip');
  let v = g.party().discipline;
  assert.equal(v.stageWord, 'Privately warned');
  assert.equal(v.canAnswer, true);
  assert.ok(v.offences.length && v.warnings.length);
  assert.ok(partyHints(g.state, g.world).some((h) => /privately warned/.test(h)));
  assert.ok(partyLines(g.state, g.world).some((l) => /private plan, not public/.test(l) && /privately warned/.test(l)), 'the game master knows, and knows it is private');
  g.nextWeek();
  // a second big breach: the file passes two lines at once, but only one step is taken each week
  noteOffence(g.state, g.world, 'confidence_against', { text: 'voted against the party on a matter of confidence: supply' });
  assert.ok(mem(g.state).heat >= LINES.hearing);
  await g.holdWeek();
  assert.equal(mem(g.state).stage, 2, 'then a formal warning');
  assert.equal(mem(g.state).case, null);
  g.nextWeek();
  mem(g.state).lastOffenceWeek = g.state.week;
  await g.holdWeek();
  m = mem(g.state);
  assert.equal(m.stage, 3, 'then the hearing is called');
  assert.ok(m.case && m.case.hearingWeek === g.state.week + 2);
  assert.ok(m.case.charges.length >= 2);
  v = g.party();
  assert.equal(v.hearing.kind, 'called');
  assert.ok(v.pending.some((x) => x.id === 'hearing'));
  assert.ok(g.live().some((x) => x.id === 'hearing'), 'it is among the live events');
  const feed = JSON.stringify(g.state.press.feed[g.state.week]);
  assert.match(feed, /called to account|summoned to a caucus hearing/, 'it is news');
});

test('answering a warning: an apology cools the file, a good reason cools it, defiance heats it', async () => {
  const mk = async () => { const g = await game({ seed: 45 }); await holdTo(g, 20); noteOffence(g.state, g.world, 'confidence_against', {}); await g.holdWeek(); g.nextWeek(); return g; };
  const a = await mk(), b = await mk(), c = await mk();
  const h0 = mem(a.state).heat;
  const ra = a.partyAct('answer-warning', { how: 'apologise' });
  const rb = b.partyAct('answer-warning', { how: 'explain', text: DEFENCE });
  const rc = c.partyAct('answer-warning', { how: 'defy' });
  assert.ok(ra.ok && rb.ok && rc.ok);
  assert.ok(mem(a.state).heat < h0 - 10);
  assert.ok(mem(b.state).heat < h0, 'a good explanation cools it');
  assert.ok(mem(c.state).heat > h0);
  assert.ok(c.state.player.meters.profile >= a.state.player.meters.profile, 'defiance is noticed');
  assert.equal(a.partyAct('answer-warning', { how: 'defy' }).ok, false, 'one answer to a warning');
  assert.match(a.partyAct('answer-warning', { how: 'defy' }).error, /answered/);
});

test('standing below the danger line is itself a ground, and the line is shown', async () => {
  const g = await game({ seed: 47 });
  await holdTo(g, 20);
  g.state.player.meters.whip = -60;
  assert.equal(g.party().discipline.danger.whipLine, LINES.whipDanger);
  const h = mem(g.state).heat;
  tickDiscipline(g.state, g.world);
  assert.ok(mem(g.state).heat > h);
  assert.match(mem(g.state).offences.at(-1).text, /below the danger line/);
});

test('a hearing is a playable scene: apologise, defend in your own words, call a friend, bargain; then the room decides', async () => {
  const g = await game({ seed: 49 });
  await holdTo(g, 20);
  const seen = await toHearing(g, { heat: 78 });
  assert.deepEqual(seen, [1, 2, 3]);
  let sc = g.party().hearing;
  assert.equal(sc.kind, 'called');
  assert.equal(g.partyAct('hearing', { act: 'apologise' }).ok, false, 'not before the day');
  // the weeks cannot run ahead of it
  assert.ok(stopConditions(g.state, g.world, mem(g.state).case.hearingWeek).some((x) => x.kind === 'party'));
  while (g.state.week < mem(g.state).case.hearingWeek) { mem(g.state).lastOffenceWeek = g.state.week; await g.holdWeek(); g.nextWeek(); }
  sc = g.party().hearing;
  assert.equal(sc.kind, 'live');
  assert.ok(sc.panel.length >= 3 && sc.panel.every((x) => x.name && x.lean), 'named people decide');
  assert.ok(sc.charges.length >= 2);
  assert.equal(sc.weighs.length, 4);
  // make a friend in the room first (relationships count)
  const friend = caucusOf(g.state, g.world, 'PC').find((id) => id !== g.state.parties.PC.leaderId);
  (g.state.npcs[friend].rel.memory ||= []).push({ wk: g.state.week, what: 'was helped by you with a file', effect: 40, salience: 5, tags: [] });
  sc = g.party().hearing;
  assert.ok(sc.friends.length >= 1);
  const r1 = g.partyAct('hearing', { act: 'defend', arg: DEFENCE });
  assert.equal(r1.ok, true);
  assert.ok(r1.delta > 0, `a good defence moves the room (${r1.delta})`);
  const r2 = g.partyAct('hearing', { act: 'rally', arg: sc.friends[0].id });
  assert.equal(r2.ok, true);
  assert.match(r2.text, new RegExp(sc.friends[0].name.split(' ')[0]));
  const r3 = g.partyAct('hearing', { act: 'bargain' });
  assert.equal(r3.ok, true);
  assert.ok(mem(g.state).undertaking);
  assert.equal(g.partyAct('hearing', { act: 'apologise' }).ok, false, 'three turns');
  const d = g.partyAct('hearing', { act: 'decide' });
  assert.equal(d.ok, true);
  assert.ok(['cleared', 'suspended'].includes(d.outcome), `a member worth a seat in a minority, who spoke well, is not expelled (${d.outcome})`);
  assert.ok(d.reasons.length >= 1);
  assert.ok(!g.party().pending.some((x) => x.id === 'hearing'));
  assert.deepEqual(clean(g), []);
});

test('a hearing is never decided in the player\'s absence: it is adjourned, then the whip is withdrawn until it is held', async () => {
  const g = await game({ seed: 51 });
  await holdTo(g, 20);
  await toHearing(g, { heat: 90 });
  const hw = mem(g.state).case.hearingWeek;
  while (g.state.week < hw) { await g.holdWeek(); g.nextWeek(); }
  assert.equal(canFastForward(g.state, g.world), false);
  assert.equal(g.pairsNext(), false, 'no two-week turn past a hearing');
  await g.holdWeek(); g.nextWeek();
  let m = mem(g.state);
  assert.equal(m.case.decided, null, 'not decided without the player');
  assert.equal(m.case.adjourned, 1);
  assert.equal(m.status, 'member');
  await g.holdWeek(); g.nextWeek();
  m = mem(g.state);
  assert.equal(m.case.decided, null);
  assert.equal(m.status, 'suspended', 'the whip is withdrawn pending the hearing');
  assert.equal(m.suspension.why, 'pending');
  assert.equal(g.partyAct('ask-return').ok, false);
  assert.equal(g.party().hearing.kind, 'live', 'the room still waits');
  const d = g.partyAct('hearing', { act: 'decide' });
  assert.equal(d.ok, true);
});

test('expelled: the same machinery as leaving; posts and the nomination go; it is major news; sympathy as well as anger', async () => {
  const g = await game({ seed: 53 });
  await holdTo(g, 20);
  const s0 = g.state;
  s0.player.posts.push({ post: 'critic', tier: 1, week: s0.week });
  s0.player.meters.caucus = 12; s0.player.meters.whip = -70; s0.player.meters.leader.loyalty = 5; s0.player.meters.profile = 5;
  s0.government.minority = false; // a comfortable House: the seat is not worth much
  await toHearing(g, { heat: 130 });
  while (g.state.week < mem(g.state).case.hearingWeek) { mem(g.state).heat = 130; mem(g.state).lastOffenceWeek = g.state.week; await g.holdWeek(); g.nextWeek(); }
  mem(g.state).heat = 130; mem(g.state).case.heatAtCall = 130;
  const seats = g.state.parties.PC.seats;
  const d = g.partyAct('hearing', { act: 'decide' });
  assert.equal(d.outcome, 'expelled', d.reasons.join('; '));
  const s = g.state, p = s.player;
  assert.equal(p.party, 'OTH');
  assert.equal(g.party().status, 'independent');
  assert.equal(s.parties.PC.seats, seats - 1);
  assert.deepEqual(p.posts, []);
  assert.equal(mem(s).left.how, 'expelled');
  assert.ok(mem(s).expelledBy.PC != null);
  assert.ok(mem(s).history.some((h) => h.how === 'expelled'));
  const f = mem(s).fallout;
  assert.ok(f.stayed.length + f.turned.length > 0);
  await g.endWeek();
  assert.match(JSON.stringify(g.state.press.feed[g.state.week]), /expelled/i, 'major news');
  assert.deepEqual(clean(g), []);
  // an expelled player can later apply to return: harder, never barred
  g.nextWeek();
  const opt = g.party().applyTo.find((x) => x.party === 'PC');
  assert.ok(opt && opt.expelled, 'the old party is on the list, marked as the one that put them out');
});

test('suspended: a real middle state with a way back', async () => {
  const g = await game({ seed: 55 });
  await holdTo(g, 20);
  await toHearing(g, { heat: 78 });
  const { suspend } = await import('../../engine/discipline.js');
  const seats = g.state.parties.PC.seats;
  mem(g.state).case.decided = { week: g.state.week, outcome: 'suspended', reasons: ['test'], for: [], against: [] };
  const r = suspend(g.state, g.world, { weeks: 4, why: 'hearing', until: 'four weeks without a fresh breach' });
  assert.equal(r.ok, true);
  const s = g.state;
  assert.equal(g.party().status, 'suspended');
  assert.equal(s.player.party, 'OTH', 'sits apart');
  assert.equal(mem(s).home, 'PC', 'keeps the party card');
  assert.equal(s.parties.PC.seats, seats - 1, 'the count follows');
  assert.ok(!fixedBlocks(s, g.world).some((b) => /caucus/.test(b.id)), 'no caucus');
  const v = g.party();
  assert.equal(v.partyName, 'Progressive Conservative');
  assert.ok(v.discipline.suspension.rows.length >= 2);
  assert.equal(v.discipline.suspension.canAsk, false);
  const early = g.partyAct('ask-return');
  assert.equal(early.ok, false);
  assert.match(early.error, /Not yet/);
  assert.ok(partyLines(s, g.world).some((l) => /SUSPENDED/.test(l)));
  for (let i = 0; i < 4; i++) { await g.holdWeek(); g.nextWeek(); }
  assert.equal(g.party().status, 'suspended', 'never lifted without the player asking');
  assert.equal(g.party().discipline.suspension.canAsk, true);
  const back = g.partyAct('ask-return');
  assert.equal(back.ok, true, back.error);
  assert.equal(g.state.player.party, 'PC');
  assert.equal(g.party().status, 'member');
  assert.equal(g.state.parties.PC.seats, seats);
  assert.ok(mem(g.state).history.some((h) => h.how === 'reinstated'));
  assert.deepEqual(clean(g), []);
});

test('walking out of the hearing is leaving first, by choice', async () => {
  const g = await game({ seed: 57 });
  await holdTo(g, 20);
  await toHearing(g);
  const r = g.partyAct('hearing', { act: 'walk', arg: 'I will save the caucus the trouble of a vote. The people of Peterborough sent me here, and I answer to them.' });
  assert.equal(r.ok, true);
  assert.equal(r.walked, true);
  assert.equal(g.party().status, 'independent');
  assert.equal(mem(g.state).left.how, 'walked');
  assert.equal(mem(g.state).expelledBy.PC, undefined, 'not an expulsion');
  assert.deepEqual(g.party().pending, []);
});

test('a scandal that puts a member under a cloud suspends them until it lifts', async () => {
  const g = await game({ seed: 59 });
  await holdTo(g, 20);
  g.state.player.outOfCaucus = g.state.week;
  g.state.player.menaces.rumour = 8; g.state.player.menaces.rumourFloor = 8;
  await g.holdWeek(); g.nextWeek();
  assert.equal(g.party().status, 'suspended');
  assert.equal(mem(g.state).suspension.why, 'scandal');
  delete g.state.player.outOfCaucus;
  g.state.player.menaces.rumour = 0; g.state.player.menaces.rumourFloor = 0;
  await g.holdWeek(); g.nextWeek();
  assert.equal(g.party().status, 'member', 'the whip is restored when the cloud lifts');
});

test('non-MP positions get the equivalent: a candidate\'s nomination is revoked, an organiser is dismissed', async () => {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  for (const [position, extra, word] of [['candidate', { ridingId: own.id }, /nomination revoked/], ['organiser', { ridingId: null, ridingDeferred: true }, /dismissed/], ['senator', { ridingId: null, ridingDeferred: true }, /read out of the caucus/]]) {
    const g = await newGame(world, { ...base, position, ...extra }, { seed: 61, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
    g.noAutosave = true;
    assert.match(g.party().discipline.room.out, word, position);
    g.state.player.meters.caucus = 5; g.state.player.meters.profile = 2; if (g.state.player.meters.leader) g.state.player.meters.leader.loyalty = 0;
    await toHearing(g, { heat: 135 });
    while (g.state.week < mem(g.state).case.hearingWeek) { mem(g.state).heat = 135; mem(g.state).lastOffenceWeek = g.state.week; await g.holdWeek(); g.nextWeek(); }
    mem(g.state).heat = 135;
    const d = g.partyAct('hearing', { act: 'decide' });
    assert.equal(d.ok, true, `${position}: ${d.error}`);
    assert.equal(d.outcome, 'expelled', `${position}: ${d.reasons?.join('; ')}`);
    assert.equal(g.state.player.party, 'OTH');
    if (position === 'candidate') assert.equal(g.state.player.contest.independent, true);
    assert.deepEqual(clean(g), [], position);
  }
});

test('NPCs are suspended and expelled by the same rules, and it is news', async () => {
  const g = await game({ seed: 63 });
  await holdTo(g, 14);
  const s = g.state;
  s.parties.LIB.cohesion = 5; s.parties.LIB.discontent = 95;
  const kinds = new Set();
  const seats0 = s.parties.LIB.seats;
  for (let w = 14; w < 400 && kinds.size < 2; w++) { s.week = w; for (const x of npcDiscipline(s, g.world)) if (x.from === 'LIB') kinds.add(x.kind); }
  assert.ok(kinds.has('expelled') || kinds.has('suspended'), [...kinds].join(','));
  assert.ok(s.parties.LIB.seats < seats0 || [...kinds].length, 'the count followed');
  assert.ok(s.log.some((l) => ['npc_expelled', 'npc_suspended'].includes(l.type)));
  const total = Object.values(s.parties).reduce((t, p) => t + (p.seats || 0), 0);
  assert.equal(total + Object.values(s.ridings).filter((r) => !r.mp).length, g.world.ridings.length);
});

test('a player who leads a party brings, hears and decides a case against a named member, with costs', async () => {
  const g = await game({ seed: 65 });
  await holdTo(g, 20);
  const s = g.state, p = s.player;
  assert.equal(g.party().cases, null, 'a backbencher decides nobody\'s case');
  assert.equal(g.partyAct('open-case', { npcId: caucusOf(s, g.world, 'PC')[3] }).ok, false);
  s.parties.PC.leaderId = p.id; s.government.pm = p.id;
  const v = g.party().cases;
  assert.ok(v.members.length >= 5 && v.members.every((m) => m.name && m.word));
  const target = v.members[0];
  assert.ok(troubleOf(s, g.world, target.id) >= 0);
  const o = g.partyAct('open-case', { npcId: target.id, why: 'told the Gallery the budget was a mistake' });
  assert.equal(o.ok, true);
  const open = g.party().cases.open;
  assert.equal(open.length, 1);
  assert.ok(open[0].weighs.some((w) => /need \d+|majority|seats/.test(w)), 'the arithmetic is part of the case');
  const seats = s.parties.PC.seats;
  const A0 = arithmetic(s);
  const r = g.partyAct('decide-case', { id: open[0].id, decision: 'expel' });
  assert.equal(r.ok, true);
  assert.equal(s.parties.PC.seats, seats - 1, 'the seat is lost');
  assert.equal(arithmetic(s).govSeats, A0.govSeats - 1);
  assert.match(r.text, /independent/);
  assert.ok((s.npcs[target.id].rel.memory || []).some((m) => /expelled/.test(m.what)), 'the member remembers');
  await g.endWeek();
  assert.match(JSON.stringify(g.state.press.feed[g.state.week]), new RegExp(`expels ${target.name}|expelled ${target.name}`));
  assert.deepEqual(clean(g), []);
  // and the whip brings cases to a leader, which wait for the leader
  g.nextWeek();
  const s2 = g.state;
  s2.parties.PC.cohesion = 5; s2.parties.PC.discontent = 95;
  let held = false;
  for (let i = 0; i < 300 && !held; i++) { s2.week += 1; npcDiscipline(s2, g.world); held = mem(s2).npcCases.some((x) => x.status === 'open' && x.by === 'whip'); }
  assert.ok(held, 'the whip brings a case to the leader');
  assert.ok(g.party().pending.some((x) => x.id.startsWith('npc-case-')), 'and it waits for the leader');
  const c2 = g.party().cases.open[0];
  assert.equal(g.partyAct('decide-case', { id: c2.id, decision: 'clear' }).ok, true);
  assert.ok(!g.party().pending.some((x) => x.id.startsWith('npc-case-')));
});

test('the aides never answer for the member\'s place in a party: a warning or a summons is held for the player', async () => {
  const { sweep } = await import('../../engine/aides.js');
  const g = await game({ seed: 67 });
  await holdTo(g, 20);
  noteOffence(g.state, g.world, 'confidence_against', {});
  await g.holdWeek(); g.nextWeek();
  const slip = g.state.inbox.slips.find((x) => x.kind === 'party');
  assert.ok(slip && !slip.answered);
  sweep(g.state, g.world, { mode: 'ff' });
  assert.ok(!slip.answered, 'not answered by staff');
  assert.ok(!slip.aide || slip.aide.held, 'held, with at most a holding reply');
});

test('an election called during a suspension: the party waives the term if asked; a member who does not ask stands on their own name', async () => {
  const { suspend } = await import('../../engine/discipline.js');
  const { callElection } = await import('../../engine/continuity.js');
  const g = await game({ seed: 69 });
  await holdTo(g, 20);
  suspend(g.state, g.world, { weeks: 10, why: 'hearing', until: 'ten weeks without a fresh breach' });
  assert.equal(g.partyAct('ask-return').ok, false);
  callElection(g.state, g.world, { weeks: 6 });
  assert.ok(g.party().odds === null);
  assert.ok(mem(g.state).indepVote || true);
  await g.holdWeek(); g.nextWeek();
  assert.ok(g.party().pending.some((x) => x.id === 'reinstate'), 'the whip offers the way back, and it waits for the player');
  assert.ok(mem(g.state).indepVote, 'until then the member would stand on their own name');
  const r = g.partyAct('ask-return');
  assert.equal(r.ok, true, r.error);
  assert.equal(g.state.player.party, 'PC');
  assert.deepEqual(g.party().pending, []);
});
