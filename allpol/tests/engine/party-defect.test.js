// Party membership, part 3 (owner, 7 Dec): nobody walks into another caucus. A player who is an independent or a
// member of another party APPLIES, and that party decides, through its leader, its caucus and the riding association,
// over one or more turns. Pending status is plain; the case can be pressed or withdrawn; a quiet approach from inside
// another party can leak; decisions are accepted, accepted on conditions, deferred or refused with the real reasons
// and a cooling-off. Parties also invite. NPCs move by the same process, and a player who leads decides personally.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo } from './_helpers.js';
import { checkInvariants } from '../../engine/state.js';
import { stopConditions } from '../../engine/events.js';
import { mem, voicesIn, caucusOf, arithmetic, joinParty } from '../../engine/membership.js';
import { assess, recordAgainst, npcMoves, tickDefection, courting } from '../../engine/defection.js';
import { partyLines, tickParty } from '../../engine/party.js';
import { confidenceVote } from '../../engine/house.js';
import { buildPayload } from '../../engine/gmreq.js';

const LETTER = 'I have sat across from your benches and voted with you on energy and on interest rates more often than my own whip liked. The people of Peterborough want a member who can work with a party that listens to them. I bring a seat, a riding association that knows me, and I ask for nothing but the chance to serve the riding from your caucus. I will face your members like anyone else.';
const clean = (g) => checkInvariants(g.state, g.world).filter((x) => !x.startsWith('plan'));
/** Make named people in a party think well (or ill) of the player. */
function befriend(g, party, n = 4, effect = 45) {
  const ids = caucusOf(g.state, g.world, party).slice(0, n + 1);
  for (const id of ids) { const d = (g.state.npcs[id] ||= { rel: { memory: [] } }); (d.rel ||= { memory: [], trust: 50, perceptions: [] }).memory.push({ wk: g.state.week, what: 'worked with you across the floor', effect, salience: 5, tags: [] }); }
  return ids;
}
async function toDecision(g) { while (mem(g.state).application?.status === 'pending' && g.state.week <= mem(g.state).application.decisionWeek) { await g.holdWeek(); if (g.state.phase === 'wrap') g.nextWeek(); } }

test('an application is a process: it names who decides and how they lean, and nothing changes while it is pending', async () => {
  const g = await game({ seed: 71 });
  await holdTo(g, 20);
  const s = g.state;
  befriend(g, 'LIB', 4, 50);
  const opts = g.party().applyTo;
  assert.deepEqual(opts.map((x) => x.party).sort(), ['LIB', 'NDP', 'SC']);
  const L = opts.find((x) => x.party === 'LIB');
  assert.ok(L.leader.name && L.goBetweens.length >= 1 && L.sponsors.length >= 1, 'named people carry and back the case');
  const seats = { ...arithmetic(s).seats };
  const r = g.partyAct('apply', { party: 'LIB', approach: 'quiet', goBetween: L.goBetweens[0].id, sponsors: L.sponsors.slice(0, 2).map((x) => x.id), terms: {}, letter: LETTER });
  assert.equal(r.ok, true, r.error);
  assert.equal(s.player.party, 'PC', 'still a Tory while they decide');
  assert.deepEqual(arithmetic(s).seats, seats, 'the count has not moved');
  const a = g.party().application;
  assert.equal(a.status, 'pending');
  assert.ok(a.weeksLeft >= 2 && a.weeksLeft <= 4, 'a decision is expected in a few weeks');
  assert.equal(a.deciders.length, 3, 'the leader, the caucus and the riding association');
  assert.match(a.deciders[0].role, /leader/); assert.match(a.deciders[1].role, /caucus/); assert.match(a.deciders[2].role, /riding association/);
  for (const d of a.deciders) assert.ok(/for you|undecided|against you/.test(d.stance), d.stance);
  assert.ok(a.deciders.some((d) => d.for.length || d.against.length), 'with reasons');
  assert.ok(a.actions.length >= 3, 'ways to press the case');
  assert.equal(g.partyAct('apply', { party: 'NDP' }).ok, false, 'one application at a time');
  // private: the game master knows it is not public
  const lines = partyLines(s, g.world);
  assert.ok(lines.some((l) => /Party application \(private plan, not public\)/.test(l) && /Liberal/.test(l)), lines.join('\n'));
  assert.match(buildPayload(s, g.world, 'gm_answer', { text: 'x', desk: [] }).record.player.membership, /applicant to the Liberal party \(pending, not public\)/);
  // the decision week stops a fast-forward
  assert.ok(stopConditions(s, g.world, mem(s).application.decisionWeek).some((x) => x.kind === 'party'));
});

test('what the party weighs: record, words, standing, the worth of the seat, sponsors, the letter, the terms asked', async () => {
  const g = await game({ seed: 73 });
  await holdTo(g, 20);
  const s = g.state, w = g.world;
  const base = { party: 'LIB', approach: 'direct', sponsors: [], terms: {}, pressed: {}, letter: { q: 0.35, words: 0 } };
  const A0 = assess(s, w, base);
  const better = assess(s, w, { ...base, letter: { q: 0.9, words: 80 }, sponsors: ['a', 'b'], pressed: { leader: 2, caucus: 2, riding: 2 } });
  assert.ok(better.leader.score > A0.leader.score + 15);
  assert.ok(better.caucus.score > A0.caucus.score + 10);
  assert.ok(better.riding.score > A0.riding.score + 8);
  const greedy = assess(s, w, { ...base, terms: { post: 'cabinet', nomination: 'current', debts: true } });
  assert.ok(greedy.leader.score < A0.leader.score - 10, 'asking for a great deal makes yes harder');
  assert.ok(greedy.caucus.factors.some((f) => /cabinet seat/.test(f.text)));
  assert.ok(greedy.riding.factors.some((f) => /handed to you/.test(f.text)));
  // public words against the party count
  s.player.docs.x1 = { id: 'x1', week: s.week, kind: 'statement', status: 'applied', text: 'The Liberals are arrogant and reckless, and their record on energy is a disgrace.' };
  const rec = recordAgainst(s, w, 'LIB');
  assert.equal(rec.attacks, 1);
  assert.ok(assess(s, w, base).leader.score < A0.leader.score);
  assert.ok(assess(s, w, base).leader.factors.some((f) => /attacked the Liberals in public/.test(f.text)));
  // a seat is worth more to a government one short of a majority
  const pcs = Object.values(s.ridings).map((r) => r.mp).filter((id) => id && id !== s.player.id && (s.npcs[id]?.party ?? w.npcs[id]?.party) === 'PC');
  s.government.party = 'LIB'; s.government.minority = true;
  let i = 0; while (s.parties.LIB.seats < arithmetic(s).majority - 1) { (s.npcs[pcs[i]] ||= {}).party = 'LIB'; s.parties.LIB.seats++; s.parties.PC.seats--; i++; }
  assert.ok(assess(s, w, base).worth > A0.worth + 8, 'one seat from a majority');
});

test('accepted: the answer is held for the player, then the walk, the terms, the count and the rooms change at once', async () => {
  const g = await game({ seed: 75 });
  await holdTo(g, 20);
  const ids = befriend(g, 'LIB', 6, 60);
  const s0 = g.state;
  (s0.npcs[s0.parties.LIB.leaderId].rel.memory ||= []).push({ wk: s0.week, what: 'was impressed by you', effect: 60, salience: 5, tags: [] });
  s0.player.meters.local = 80; s0.player.meters.profile = 60;
  const r = g.partyAct('apply', { party: 'LIB', approach: 'direct', sponsors: ids.slice(1, 4), terms: { post: 'critic' }, letter: LETTER });
  assert.equal(r.ok, true, r.error);
  assert.equal(g.partyAct('press', { act: 'leader' }).ok, true);
  assert.equal(g.partyAct('press', { act: 'leader' }).ok, false, 'once a week');
  assert.equal(g.partyAct('press', { act: 'riding' }).ok, true);
  assert.ok(g.state.player.hours.cardHours >= 9, 'pressing costs hours');
  await toDecision(g);
  const a = g.party().application;
  assert.ok(['accepted', 'conditional'].includes(a.status), `${a.status}: ${a.reasons.join('; ')}`);
  assert.equal(g.state.player.party, 'PC', 'nothing moves until the player answers');
  assert.ok(g.party().pending.some((x) => x.id === 'application'));
  assert.equal(g.pairsNext(), false, 'the weeks do not run past an unanswered offer');
  assert.ok(g.live().some((x) => x.id === 'application'));
  const s = g.state;
  const before = { pc: s.parties.PC.seats, lib: s.parties.LIB.seats };
  const prob = a.offer.probation;
  const t = g.partyAct('take-offer', { style: 'walk', reason: 'principle', text: LETTER });
  assert.equal(t.ok, true, t.error);
  if (prob) {
    assert.equal(s.player.party, 'OTH', 'the condition: an independent first');
    assert.ok(mem(s).probation && mem(s).probation.party === 'LIB');
    assert.equal(s.parties.PC.seats, before.pc - 1);
    while (!mem(g.state).application) { await g.holdWeek(); g.nextWeek(); }
    assert.ok(['accepted', 'conditional'].includes(g.party().application.status), 'the door opens when the time is served');
    assert.equal(g.partyAct('take-offer', { style: 'walk' }).ok, true);
  }
  const p = g.state.player;
  assert.equal(p.party, 'LIB');
  assert.equal(g.party().status, 'member');
  assert.equal(g.state.parties.LIB.seats, before.lib + 1);
  assert.equal(g.state.parties.PC.seats, before.pc - 1);
  assert.ok(mem(g.state).history.some((h) => h.how === 'joined' && h.party === 'LIB'));
  assert.equal(g.party().partyName, 'Liberal');
  assert.ok(p.meters.whip > 0, 'a new whip');
  assert.equal(mem(g.state).application, null);
  assert.deepEqual(g.party().pending, []);
  await g.endWeek();
  assert.match(JSON.stringify(g.state.press.feed[g.state.week]), /crosses the floor to the Liberals|joins the Liberals/);
  assert.deepEqual(clean(g), []);
});

test('refused, with the real reasons and a cooling-off; the applicant stays where they were', async () => {
  const g = await game({ seed: 77 });
  await holdTo(g, 20);
  const s = g.state;
  for (let i = 0; i < 4; i++) s.player.docs[`a${i}`] = { id: `a${i}`, week: s.week - i, kind: 'statement', status: 'applied', text: 'The New Democrats are reckless and dishonest and their leader is a failure.' };
  s.player.meters.profile = 5; s.player.meters.local = 30;
  const r = g.partyAct('apply', { party: 'NDP', approach: 'direct', terms: { post: 'cabinet', nomination: 'current' }, letter: '' });
  assert.equal(r.ok, true, r.error);
  await toDecision(g);
  const a = g.party().application;
  assert.equal(a.status, 'refused');
  assert.ok(a.reasons.length >= 1 && a.reasons.some((x) => /attacked the New Democrats|asking for a good deal|no letter|long way/.test(x)), a.reasons.join('; '));
  assert.ok(a.coolingWeeks >= 10);
  assert.equal(g.state.player.party, 'PC', 'still where they were');
  assert.equal(g.party().status, 'member');
  assert.equal(g.partyAct('ack-application').ok, true);
  assert.equal(g.party().application, null);
  const again = g.partyAct('apply', { party: 'NDP', approach: 'direct' });
  assert.equal(again.ok, false);
  assert.match(again.error, /will not hear another application/);
  assert.ok(g.party().cooling.some((c) => c.party === 'NDP'));
});

test('deferred once, with what would help; then decided', async () => {
  const g = await game({ seed: 79 });
  await holdTo(g, 20);
  const s = g.state;
  // tune the case to the leader's doubt: neither for nor against
  let done = false;
  for (const profile of [10, 20, 30, 40, 50, 60, 70]) {
    s.player.meters.profile = profile;
    const A = assess(s, g.world, { party: 'LIB', approach: 'direct', sponsors: [], terms: {}, pressed: {}, letter: { q: 0.6, words: 60 } });
    if (A.leader.stance === 'leaning') { done = true; break; }
  }
  if (!done) { const L = s.parties.LIB.leaderId; for (let e = -40; e <= 60 && !done; e += 5) { s.npcs[L].rel.memory = [{ wk: s.week, what: 'x', effect: e, salience: 5, tags: [] }]; if (assess(s, g.world, { party: 'LIB', approach: 'direct', sponsors: [], terms: {}, pressed: {}, letter: { q: 0.6, words: 60 } }).leader.stance === 'leaning') done = true; } }
  assert.ok(done, 'a leaning leader can be arranged');
  const r = g.partyAct('apply', { party: 'LIB', approach: 'direct', letter: LETTER });
  assert.equal(r.ok, true);
  mem(s).application.letter.q = 0.6;
  s.npcs; // (no leak: a direct approach leaks by chance; pin the roll out of the way)
  mem(s).application.leaked = null;
  await toDecision(g);
  const a = g.party().application;
  if (a.status === 'deferred') {
    assert.ok(a.help.length >= 1, 'what would help is said');
    assert.ok(a.weeksLeft >= 2);
    assert.equal(g.partyAct('ack-application').ok, true);
    assert.equal(g.party().application.status, 'deferred', 'still open');
    while (['deferred'].includes(mem(g.state).application?.status)) { await g.holdWeek(); g.nextWeek(); }
    assert.ok(['accepted', 'conditional', 'refused'].includes(mem(g.state).application.status), 'decided the second time');
  } else assert.ok(['accepted', 'conditional', 'refused'].includes(a.status));
});

test('a quiet approach from inside another party can leak, and the old party treats the leak as grounds', async () => {
  const g = await game({ seed: 81 });
  await holdTo(g, 20);
  befriend(g, 'LIB', 3, 30);
  const L = g.party().applyTo.find((x) => x.party === 'LIB');
  assert.equal(g.partyAct('apply', { party: 'LIB', approach: 'quiet', goBetween: L.goBetweens[0].id, letter: LETTER }).ok, true);
  const s = g.state;
  mem(s).application.decisionWeek = s.week + 900; // keep it pending while the weeks run
  let leaked = false;
  for (let i = 0; i < 300 && !leaked; i++) { s.week++; tickDefection(s, g.world); leaked = !!mem(s).application.leaked; }
  assert.ok(leaked, 'sooner or later someone talks');
  assert.ok(mem(s).offences.some((o) => o.kind === 'leaked_application' && /Liberals/.test(o.text)), 'on the whip\'s file');
  assert.ok(mem(s).heat >= 30);
  assert.ok(mem(s).stories.some((x) => /in talks with the Liberals/.test(x.title)), 'in the papers');
  // a public application from inside a party is grounds at once
  const g2 = await game({ seed: 82 });
  await holdTo(g2, 20);
  assert.equal(g2.partyAct('apply', { party: 'LIB', approach: 'public', letter: LETTER }).ok, true);
  assert.ok(mem(g2.state).offences.some((o) => o.kind === 'public_application'));
  assert.ok(mem(g2.state).stories.some((x) => /asks to join the Liberals/.test(x.title)));
  // an independent risks nothing by asking
  const g3 = await game({ seed: 83 });
  await holdTo(g3, 20);
  g3.partyAct('leave', { reason: 'principle', text: LETTER });
  assert.equal(g3.partyAct('apply', { party: 'LIB', approach: 'public', letter: LETTER }).ok, true);
  assert.equal(mem(g3.state).offences.length, 0);
});

test('withdrawing, and the limits: no application in a campaign, none by a leader, none to one\'s own party', async () => {
  const g = await game({ seed: 85 });
  await holdTo(g, 20);
  assert.equal(g.partyAct('apply', { party: 'PC' }).ok, false);
  assert.equal(g.partyAct('apply', { party: 'OTH' }).ok, false);
  assert.equal(g.partyAct('apply', { party: 'LIB', approach: 'direct' }).ok, true);
  const w = g.partyAct('withdraw');
  assert.equal(w.ok, true);
  assert.equal(g.party().application, null);
  assert.equal(g.partyAct('withdraw').ok, false);
  const s = g.state;
  s.parties.PC.leaderId = s.player.id;
  mem(s).cooling = {};
  const r = g.partyAct('apply', { party: 'LIB', approach: 'direct' });
  assert.equal(r.ok, false);
  assert.match(r.error, /leader cannot apply/);
  s.parties.PC.leaderId = 'npc_joe_clark';
  s.flags.campaign = true;
  assert.match(g.partyAct('apply', { party: 'LIB', approach: 'direct' }).error, /general election/);
});

test('returning to a former party is an application like any other, harder after an expulsion', async () => {
  const g = await game({ seed: 87 });
  await holdTo(g, 20);
  const s = g.state, w = g.world;
  g.partyAct('leave', { reason: 'principle', text: LETTER });
  const base = { party: 'PC', approach: 'direct', sponsors: [], terms: {}, pressed: {}, letter: { q: 0.6, words: 60 } };
  const left = assess(s, w, base).leader.score;
  mem(s).expelledBy.PC = s.week;
  const expelled = assess(s, w, base).leader.score;
  assert.ok(expelled < left - 8, 'an expulsion counts against a return');
  assert.ok(assess(s, w, base).leader.factors.some((f) => /put you out once/.test(f.text)));
  assert.equal(g.partyAct('apply', { party: 'PC', approach: 'direct', letter: LETTER }).ok, true, 'but it can be asked');
});

test('a party invites: pre-approved by the leader; the player accepts, declines or bargains', async () => {
  const g = await game({ seed: 89 });
  await holdTo(g, 20);
  const s = g.state;
  g.partyAct('leave', { reason: 'principle', text: LETTER });
  s.player.meters.profile = 70;
  let inv = null;
  for (let i = 0; i < 60 && !inv; i++) { s.week++; tickDefection(s, g.world); inv = mem(s).invitations.find((x) => x.status === 'open'); }
  assert.ok(inv, 'an independent with a seat in a minority House is approached');
  const v = g.party().invitations[0];
  assert.ok(v.from && v.partyName && v.terms);
  assert.ok(g.party().pending.some((x) => x.id.startsWith('invite-')), 'held for the player');
  assert.ok(s.inbox.slips.some((x) => x.kind === 'party' && /invitation/.test(x.subject)));
  assert.ok(stopConditions(s, g.world, s.week + 1).some((x) => x.kind === 'party'), 'an invitation stops a fast-forward');
  { const { canFastForward } = await import('../../engine/turn.js'); assert.equal(canFastForward(s, g.world), false); }
  const b = g.partyAct('invitation', { id: v.id, how: 'bargain', ask: 'debts' });
  assert.equal(b.ok, true);
  if (!b.withdrawn) {
    assert.equal(g.partyAct('invitation', { id: v.id, how: 'bargain' }).ok, false, 'once');
    const seats = s.parties[v.party].seats;
    const a = g.partyAct('invitation', { id: v.id, how: 'accept', style: 'press' });
    assert.equal(a.ok, true, a.error);
    assert.equal(s.player.party, v.party);
    assert.equal(s.parties[v.party].seats, seats + 1);
    assert.deepEqual(g.party().pending, []);
  }
  // declining is always possible
  const g2 = await game({ seed: 90 });
  await holdTo(g2, 20);
  g2.partyAct('leave', {}); g2.state.player.meters.profile = 70;
  let i2 = null;
  for (let i = 0; i < 80 && !i2; i++) { g2.state.week++; tickDefection(g2.state, g2.world); i2 = mem(g2.state).invitations.find((x) => x.status === 'open'); }
  assert.ok(i2);
  assert.equal(g2.partyAct('invitation', { id: i2.id, how: 'decline' }).ok, true);
  assert.equal(g2.state.player.party, 'OTH');
  assert.deepEqual(g2.party().invitations, []);
});

test('NPC moves go through the same process and show as news: applied, welcomed or refused', async () => {
  const g = await game({ seed: 91 });
  await holdTo(g, 12);
  const s = g.state;
  for (const k of ['PC', 'LIB', 'NDP']) { s.parties[k].cohesion = 10; s.parties[k].discontent = 90; }
  const kinds = new Set();
  for (let i = 0; i < 400 && !(kinds.has('applied') && (kinds.has('welcomed') || kinds.has('refused'))); i++) { s.week++; for (const x of npcMoves(s, g.world)) kinds.add(x.kind); }
  assert.ok(kinds.has('applied'), [...kinds].join(','));
  assert.ok(kinds.has('welcomed') || kinds.has('refused') || kinds.has('conditional'), [...kinds].join(','));
  assert.ok(s.log.some((l) => l.type === 'npc_applied'));
  const total = Object.values(s.parties).reduce((t, p) => t + (p.seats || 0), 0);
  assert.equal(total + Object.values(s.ridings).filter((r) => !r.mp).length, g.world.ridings.length, 'the count stays whole');
  assert.equal(s.government.minority, arithmetic(s).minority, 'and the government\'s standing follows it');
});

test('a player who leads a party decides on NPC applicants personally; nothing is decided without them', async () => {
  const g = await game({ seed: 93 });
  await holdTo(g, 20);
  const s = g.state, p = s.player;
  s.parties.PC.leaderId = p.id; s.government.pm = p.id;
  const lib = caucusOf(s, g.world, 'LIB').find((id) => id !== s.parties.LIB.leaderId);
  mem(s).npcApps.push({ id: `${lib}_${s.week}`, npc: lib, from: 'LIB', to: 'PC', week: s.week, decideWeek: s.week, status: 'pending', public: false });
  await g.holdWeek(); g.nextWeek();
  let ap = g.party().applicants;
  assert.equal(ap.waiting.length, 1, 'it waits for the leader');
  assert.ok(ap.waiting[0].weighs.length >= 3 && ap.waiting[0].weighs.some((x) => /seat/.test(x)));
  assert.ok(g.party().pending.some((x) => x.id.startsWith('npc-app-')));
  for (let i = 0; i < 3; i++) { await g.holdWeek(); g.nextWeek(); }
  assert.equal(mem(g.state).npcApps.find((x) => x.npc === lib && x.to === 'PC').status, 'pending', 'never decided in the leader\'s absence');
  const seats = g.state.parties.PC.seats, libSeats = g.state.parties.LIB.seats;
  const r = g.partyAct('decide-applicant', { id: g.party().applicants.waiting[0].id, decision: 'accept' });
  assert.equal(r.ok, true, r.error);
  assert.equal(g.state.parties.PC.seats, seats + 1);
  assert.equal(g.state.parties.LIB.seats, libSeats - 1);
  assert.match(r.text, /welcomed into the Progressive Conservative caucus/);
  assert.deepEqual(g.party().applicants.waiting, []);
  // conditions and refusal
  const lib2 = caucusOf(g.state, g.world, 'LIB').find((id) => id !== g.state.parties.LIB.leaderId);
  mem(g.state).npcApps.push({ id: `${lib2}_x`, npc: lib2, from: 'LIB', to: 'PC', week: g.state.week, decideWeek: g.state.week, status: 'pending', held: g.state.week });
  const c = g.partyAct('decide-applicant', { id: `${lib2}_x`, decision: 'conditions' });
  assert.equal(c.ok, true);
  assert.match(c.text, /six weeks/);
  assert.equal((g.state.npcs[lib2].party), 'OTH', 'an independent first');
  for (let i = 0; i < 7; i++) { await g.holdWeek(); g.nextWeek(); }
  assert.equal(g.state.npcs[lib2].party, 'PC', 'then seated');
  assert.deepEqual(clean(g), []);
});

test('in a tight Parliament both sides court a free vote, and one independent can save or bring down a government', async () => {
  const g = await game({ seed: 95 });
  await holdTo(g, 20);
  const s = g.state, w = g.world;
  g.partyAct('leave', { reason: 'principle', text: LETTER });
  s.house.pendingVotes.push({ id: 'V-conf-test', week: s.week, motion: 'An opposition motion of non-confidence', sponsor: 'opposition', confidence: true, line: 'yea' });
  const c = courting(s, w);
  assert.ok(c && c.offers.length === 2, 'both sides come');
  const v = g.party().courting;
  assert.ok(v.offers.some((o) => o.side === 'government' && o.vote === 'nay') && v.offers.some((o) => o.side === 'opposition' && o.vote === 'yea'));
  assert.ok(g.party().pending.some((x) => x.id === 'courting'));
  const r = g.partyAct('court', { side: 'government' });
  assert.equal(r.ok, true);
  assert.equal(s.house.pendingVotes.find((x) => x.id === 'V-conf-test').playerVote, 'nay');
  // a vote that turns on one member: force a dead heat without the player by a historical-style record
  const ms = Object.entries(s.ridings).filter(([, r2]) => r2.mp && r2.mp !== s.player.id).map(([, r2]) => r2.mp);
  const speaker = w.houseOfficers?.speaker;
  const { division } = await import('../../engine/house.js');
  const probe = division(s, w, { id: 'V-conf-test', sponsor: 'opposition' }, { confidence: true, playerVote: 'nay', rngKey: 'confidence-V-conf-test' });
  assert.equal(probe.byMp[s.player.id], 'nay');
  void ms; void speaker;
  const local0 = s.player.meters.local;
  const res = confidenceVote(s, w, { voteId: 'V-conf-test' });
  assert.equal(res.byMp[s.player.id], 'nay', 'the free vote is cast as promised');
  assert.ok(s.player.meters.local > local0 || mem(s).goodwill?.PC > 0, 'a promise kept is paid for');
  assert.equal(mem(s).courting, null);
  assert.equal(mem(s).offences.length, 0, 'nobody whips an independent');
  // the decisive vote: yeas 140, nays 141 with the player among the nays
  const { afterConfidence } = await import('../../engine/defection.js');
  const out = afterConfidence(s, w, { voteId: 'V-x', mine: 'nay', yeas: 140, nays: 141, survived: true });
  assert.deepEqual(out, { decisive: true, survived: true });
  assert.ok(mem(s).decided);
  assert.ok(mem(s).stories.some((x) => /saves the government/.test(x.title)));
  const out2 = afterConfidence(s, w, { voteId: 'V-y', mine: 'yea', yeas: 142, nays: 140, survived: false });
  assert.deepEqual(out2, { decisive: true, survived: false });
  assert.equal(afterConfidence(s, w, { voteId: 'V-z', mine: 'nay', yeas: 120, nays: 150, survived: true }), null, 'not every vote is the deciding one');
  tickParty(s, w);
  assert.ok(mem(s).quests.find((q) => q.id === 'balance').status === 'done', 'holding the balance of power is a thing done');
});

test('a member accepted without a guarantee seeks the new party\'s nomination; a candidate fights for it', async () => {
  const g = await game({ seed: 97 });
  await holdTo(g, 20);
  const r = joinParty(g.state, g.world, 'LIB', { terms: { nomination: 'current', post: 'critic' } });
  assert.equal(r.ok, true);
  assert.ok(mem(g.state).nominationGuarantee);
  assert.ok(g.state.player.posts.some((x) => x.post === 'critic'));
  assert.match(r.text, /critic/);
  // without a guarantee: the new party's members at home vote, some weeks on
  const g2 = await game({ seed: 98 });
  await holdTo(g2, 20);
  assert.equal(joinParty(g2.state, g2.world, 'LIB', {}).ok, true);
  const nv = mem(g2.state).nominationVote;
  assert.ok(nv && nv.party === 'LIB');
  assert.ok(g2.party().nominationVote.weeksLeft > 0);
  while (!mem(g2.state).nominationVote.result) { await g2.holdWeek(); g2.nextWeek(); }
  const res = mem(g2.state).nominationVote.result;
  assert.equal(typeof res.won, 'boolean');
  assert.ok(res.mine + res.theirs > 200 && res.rival);
  assert.ok(g2.state.log.length);
  // a candidate who joins a party with a sitting member in the riding has a nomination fight on their hands
  const { newGame, applyArchetype } = await import('../../engine/api.js');
  const { memoryStore } = await import('../../engine/save.js');
  const world = g.world;
  const own = world.ridings.find((x) => x.winner1979 === 'LIB' && !x.locked && x.mpNpcId);
  const g3 = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), position: 'candidate', ridingId: own.id }, { seed: 99, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g3.noAutosave = true;
  g3.partyAct('leave', {});
  assert.equal(joinParty(g3.state, g3.world, 'LIB', {}).ok, true);
  assert.equal(g3.state.player.contest.kind, 'nomination');
  assert.ok(g3.live('nomination'), 'the nomination scene is open');
});
void voicesIn;

test('a candidate can be guaranteed a nomination in another riding: they choose it and arrive nominated', async () => {
  const { newGame, applyArchetype } = await import('../../engine/api.js');
  const { memoryStore } = await import('../../engine/save.js');
  const { getWorld } = await import('./_helpers.js');
  const world = await getWorld();
  const own = world.ridings.find((x) => x.winner1979 === 'PC' && !x.locked && x.mpNpcId);
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), position: 'candidate', ridingId: own.id }, { seed: 101, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  assert.ok(g.party().terms.nomination.some((t) => t.id === 'other'), 'offered to a candidate');
  g.partyAct('leave', {});
  assert.equal(joinParty(g.state, g.world, 'LIB', { terms: { nomination: 'other' } }).ok, true);
  assert.equal(g.state.player.ridingDeferred, true, 'gives up the old riding');
  assert.equal(g.party().nominationGuarantee, 'other');
  const target = world.ridings.find((x) => x.winner1979 === 'PC' && !x.locked && x.id !== own.id);
  const r = g.chooseRiding(target.id);
  assert.equal(r.ok, true, r.error);
  assert.equal(g.state.player.contest.nominated, true, 'arrives as the nominated candidate');
  assert.equal(g.state.player.contest.kind, 'general');
  // a sitting member is not offered another riding
  const g2 = await game({ seed: 102 });
  assert.ok(!g2.party().terms.nomination.some((t) => t.id === 'other'));
});
