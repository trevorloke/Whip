// The aides (owner feedback 7 Dec): a fast-forward never leaves people on read. Everything waiting or arriving is
// answered, accepted, declined or held in the player's name, by standing instructions; the report says what was done;
// the record shows the reply in place; nobody an aide answered is charged as ignored; a personal reply is worth more;
// every position has its equivalent of the member's two staffers; the game master may write the replies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, playTo, getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
// running on has a file of its own since G1a, and takes its limit, its stops and its keeper as arguments; what it does is unchanged
import { fastForward as ffBatch } from '../../engine/forward.js';
import { beginWeek } from '../../engine/turn.js';
import { POSITIONS } from '../../engine/creation.js';
import { createMockGM } from '../../engine/gm.js';
import { clone, surnameOf } from '../../engine/util.js';
import { CONVERSATION } from '../../engine/rules/balance.js';
import { closeIdle } from '../../engine/conversations.js';
import { openOfficeWeek } from '../../engine/office.js';
import * as aides from '../../engine/aides.js';
import { writeLetter, deliverPost, LETTERS } from '../../engine/post.js';
import { rngFor } from '../../engine/rng.js';

async function as(position, { seed = 5, outlet = 'O-globe' } = {}) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const extra = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: base.ridingId } : position === 'media' ? { position, outlet, ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...extra }, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}
/** To the wrap of a recess week, ready to fast-forward. */
async function atWrap(g, week = 5) { await playTo(g, week); await g.endWeek(); return g; }
const ENGINE_ID = /\b(req_\d|lob_\d|card_[a-z]|S-\d+-\d|L-\d+-\d|t_\d{4}|npc_[a-z]|aw\d+|stf_|aide_[a-z])/;
const reporterOf = (g) => Object.values(g.world.npcs).filter((n) => n.kind === 'reporter').map((n) => n.id).sort()[0];
const slip = (g, o) => { const s = { id: `S-test-${g.state.inbox.slips.length}`, week: g.week, options: ['R-call', 'R-ignore'], lapseWeek: g.week + 2, kind: 'opener', text: 'Call me when you can.', ...o }; g.state.inbox.slips.push(s); return s; };

test('a fast-forward leaves nobody on read: every call, letter, request and card gets an outcome and a reply', async () => {
  const g = await atWrap(await game({ seed: 7 }));
  assert.equal(g.view('desk').canFastForward, true);
  const fromWeek = g.week;
  const r = await ffBatch(g.state, g.world, { gm: g.gm, weeks: 6 });
  g.state = r.state;
  assert.ok(r.weeks.length >= 4, 'the weeks ran');
  for (const w of r.wraps) assert.deepEqual(w.idle.lapsed, [], `week ${w.week}: no call lapsed unanswered while the member was away`);
  assert.ok(!g.state.log.some((l) => l.type === 'cards_lapsed'), 'cards no longer lapse silently');
  const v = g.awayReport();
  assert.equal(v.mode, 'ff');
  assert.deepEqual(v.weeks, r.weeks);
  assert.ok(v.n >= 12, `a batch of six weeks has a full report (${v.n})`);
  assert.deepEqual(v.groups.map((x) => x.id), ['answered', 'accepted', 'declined', 'held'].filter((id) => v.groups.some((x) => x.id === id)), 'grouped, in a fixed order');
  assert.ok(v.groups.find((x) => x.id === 'answered').n >= 5);
  assert.ok(v.groups.find((x) => x.id === 'held').n >= 1);
  const items = v.groups.flatMap((x) => x.items);
  for (const it of items) {
    assert.ok(it.by?.name && it.by?.title, 'every item names the aide who dealt with it');
    assert.ok(it.note, 'and says what was done');
    for (const t of [it.subject, it.note, it.reply, it.asked, it.from, it.cls, it.mishap, it.goodwill]) assert.ok(!ENGINE_ID.test(String(t || '')), `no engine id in the report: ${t}`);
  }
  const replies = items.filter((x) => x.reply).map((x) => x.reply);
  assert.ok(replies.length >= 8);
  for (const t of replies) { assert.ok(t.split(/\s+/).length >= 25, `a reply is a real letter: ${t}`); assert.match(t, /Hollis/, 'it speaks for the member by name'); assert.ok(!/undefined|null|NaN|\$\{/.test(t), t); }
  assert.ok(new Set(replies).size >= replies.length - 1, 'no two replies are the same letter');
  // nobody who was answered is charged as ignored
  // (only the weeks the aides ran: what lapsed before the member went away is the member's own doing)
  const reasons = Object.entries(g.state.ledger || {}).filter(([w]) => +w > fromWeek).flatMap(([, es]) => es).flatMap((e) => (e.reasons || []).map((x) => x.label));
  assert.ok(!reasons.some((l) => /Nobody called back/.test(l)), 'no constituent was left without a call');
  // held items wait for the player, with time to answer
  for (const s of g.state.inbox.slips.filter((x) => x.aide?.held && !x.answered)) assert.ok(s.lapseWeek >= g.week + 2, 'a held call waits two full weeks after the return');
  assert.equal(v.needYou, items.filter((x) => x.open).length);
  assert.deepEqual(g.invariants(), []);
});

test('a surname of two words is a surname of two words, in a reply and in what the player is called', async () => {
  const names = { 'Diane Van Dusen': 'Van Dusen', 'Roland de Corneille': 'de Corneille', 'Roch La Salle': 'La Salle', 'Peg Hollis': 'Hollis', 'Van Morrison': 'Morrison', 'Marie-Claire St. Pierre': 'St. Pierre', Cher: 'Cher', 'W. O. Mitchell': 'Mitchell' };
  for (const [name, sur] of Object.entries(names)) assert.equal(surnameOf(name), sur);
  const g = await as('mp');
  await atWrap(g);
  g.state.player.name = 'Anne De Grandpré';
  const writer = Object.values(g.world.npcs).find((n) => n.name === 'Roland de Corneille');
  slip(g, { from: writer.id, subject: 'The arena roof', text: 'Please call about the arena roof.' });
  const r = await ffBatch(g.state, g.world, { gm: g.gm, weeks: 2 });
  g.state = r.state;
  const all = JSON.stringify(g.awayReport());
  assert.match(all, /Mr\. de Corneille/);
  assert.match(all, /Ms\. De Grandpré/);
  assert.doesNotMatch(all, /M[rs]s?\. (?:Corneille|Grandpré)/);
});

test('the record shows the reply in place: the thread carries what was said and what the named aide sent', async () => {
  const g = await atWrap(await game({ seed: 7 }));
  await g.fastForward({ maxWeeks: 4 });
  const done = g.state.inbox.slips.filter((s) => s.answered === 'aide' && s.aide?.threadId);
  assert.ok(done.length >= 1, 'a call was answered by an aide');
  for (const s of done) {
    const t = g.view(`thread:${s.aide.threadId}`);
    assert.equal(t.status, 'closed');
    assert.equal(t.exchanges.length, 2);
    assert.equal(t.exchanges[0].text, s.text);
    assert.equal(t.exchanges[1].text, s.aide.text);
    assert.deepEqual(t.exchanges[1].via, { name: s.aide.name, title: s.aide.title }, 'marked as sent by the named aide');
    assert.equal(t.exchanges[1].who.kind, 'player', 'in the player\'s name');
  }
  // an answered slip has left the in-tray; a held one is still there with the holding reply beside it
  const tray = g.view('intray');
  assert.ok(!tray.slips.some((x) => done.some((s) => s.id === x.id)));
  for (const x of tray.slips.filter((y) => y.held)) { assert.ok(x.held.by && x.held.text.length > 40); }
  // a letter the aide answered shows its reply in the in-tray's record
  const lt = g.state.inbox.letters.find((l) => l.aide?.text && l.answered && l.answeredWeek >= g.week - 3);
  if (lt) assert.ok(tray.answered.some((a) => a.reply === lt.aide.text && a.by === lt.aide.name));
});

test('standing instructions: sensible defaults for every position, in its own words, and the player can change them', async () => {
  for (const position of Object.keys(POSITIONS)) {
    const g = await as(position);
    const v = g.aideInstructions();
    assert.equal(v.seen, false, 'never forced: nothing is marked seen until the player looks');
    assert.ok(v.classes.length >= 5, `${position}: classes`);
    for (const c of v.classes) { assert.ok(c.label && ['warm', 'brief', 'decline', 'hold'].includes(c.mode), `${position}: ${c.id}`); assert.equal(c.isDefault, true); }
    assert.ok(v.aides.length >= 1 && v.aides.every((a) => a.name && a.title), `${position}: someone answers the telephone`);
    assert.ok(v.stops.some((s) => s.id === 'stopCrisis') && v.stops.some((s) => s.id === 'stopMoney'), `${position}: the stops`);
    const ids = v.classes.map((c) => c.id);
    if (position === 'media') { assert.ok(!ids.includes('party'), 'a reporter has no party room'); assert.ok(!v.switches.some((s) => s.id === 'noPress'), 'and is the press'); assert.equal(v.classes.find((c) => c.id === 'constituents').label, 'Readers and viewers'); assert.equal(v.stops.find((s) => s.id === 'stopLeader').label, 'my editor'); }
    if (position === 'staffer') assert.ok(!ids.includes('constituents'), 'a staffer has no constituents');
    if (position === 'mayor') assert.equal(v.classes.find((c) => c.id === 'constituents').label, 'Ratepayers');
    if (position === 'lobbyist') assert.equal(v.classes.find((c) => c.id === 'constituents').label, 'Clients');
    if (['mp', 'senator', 'mla'].includes(position)) { assert.ok(v.stops.some((s) => s.id === 'stopWhip')); assert.ok(v.switches.some((s) => s.id === 'noVoteCommit')); }
    else if (position !== 'mayor') assert.ok(!v.switches.some((s) => s.id === 'noVoteCommit'), `${position}: no votes to commit`);
    if (!['mp', 'senator', 'mla'].includes(position)) assert.ok(!v.stops.some((s) => s.id === 'stopWhip'), `${position}: no Whip`);
  }
  const g = await game({ seed: 3 });
  const d = g.aideInstructions();
  assert.equal(d.classes.find((c) => c.id === 'constituents').mode, 'warm');
  assert.equal(d.classes.find((c) => c.id === 'press').mode, 'hold');
  assert.equal(d.switches.find((s) => s.id === 'noPress').on, true);
  const v = g.setAideInstructions({ classes: { press: 'brief', nonsense: 'warm', strangers: 'shout' }, switches: { noPress: false, bogus: true } });
  assert.equal(v.seen, true);
  assert.equal(v.classes.find((c) => c.id === 'press').mode, 'brief');
  assert.equal(v.classes.find((c) => c.id === 'press').isDefault, false);
  assert.equal(v.classes.find((c) => c.id === 'strangers').mode, 'brief', 'an unknown mode changes nothing');
  assert.equal(v.switches.find((s) => s.id === 'noPress').on, false);
  assert.ok(!('bogus' in g.state.player.office.standing.switches));
  assert.equal(g.setAideInstructions({ reset: true }).classes.find((c) => c.id === 'press').mode, 'hold');
});

test('the instructions decide: the press is held unless the aides may speak; a class set to decline is declined with a reason', async () => {
  const mk = async (patch) => { const g = await game({ seed: 9 }); await playTo(g, 3); if (patch) g.setAideInstructions(patch); const rep = reporterOf(g); g.state.inbox.slips = []; const s = slip(g, { from: rep, openerKind: 'reporter', subject: 'A request for comment', text: 'I am writing about interest rates and your name has come up.', about: 'interest rates' }); return { g, s, rep }; };
  // default: never speak to the press for me
  let { g, s } = await mk(null);
  aides.sweep(g.state, g.world, { mode: 'ff' });
  assert.ok(s.aide?.held && !s.answered, 'held with a holding reply');
  assert.match(s.aide.text, /interest rates/, 'the holding reply is about what was asked');
  // allowed to speak, briefly
  ({ g, s } = await mk({ classes: { press: 'brief' }, switches: { noPress: false } }));
  let out = aides.sweep(g.state, g.world, { mode: 'ff' });
  assert.equal(s.answered, 'aide');
  assert.equal(out.find((r) => r.ref === s.id).group, 'answered');
  assert.match(s.aide.text, /interest rates/);
  // decline politely
  ({ g, s } = await mk({ classes: { press: 'decline' } }));
  out = aides.sweep(g.state, g.world, { mode: 'ff' });
  const rec = out.find((r) => r.ref === s.id);
  assert.equal(rec.group, 'declined');
  assert.match(rec.reply, /not be commenting|must say no|cannot take this up|has to be no/);
  assert.ok(rec.effects.some((e) => e.amount < 0 && e.amount > -1), 'a polite no costs a little, far less than silence');
});

test('what truly needs the player stops the fast-forward, or is held, by the player\'s own switches', async () => {
  const g = await atWrap(await game({ seed: 7 }));
  const whip = g.state.player.people.deputy_whip;
  assert.ok(whip);
  g.state.openersNext = [];
  const s = slip(g, { from: whip, openerKind: 'whip', gatekeeper: true, subject: 'Your attendance', text: 'The Whip\'s office has your attendance sheet in front of it. Call me today.' });
  assert.equal(g.view('desk').canFastForward, false, 'the Whip wants the member personally');
  assert.match(g.view('ff').blocked, /Whip/);
  const stopped = await g.fastForward({ maxWeeks: 3 });
  assert.deepEqual(stopped.weeks, []);
  assert.equal(stopped.stopReason.kind, 'aide');
  assert.ok(!s.aide, 'nothing was sent in the member\'s name');
  // the player would rather not be stopped for the Whip: the call is held with a holding reply, and the weeks run
  g.setAideInstructions({ switches: { stopWhip: false } });
  assert.equal(g.view('desk').canFastForward, true);
  const r = await g.fastForward({ maxWeeks: 3 });
  assert.ok(r.weeks.length >= 2);
  const s2 = g.state.inbox.slips.find((x) => x.id === s.id);
  assert.ok(s2 && !s2.answered && s2.aide.held, 'held, not answered, not lapsed');
  const held = g.awayReport().groups.find((x) => x.id === 'held').items.find((x) => x.subject === 'Your attendance');
  assert.ok(held.open && held.open.kind === 'slip' && held.open.ref === s.id, 'the report has a way to open it');
  assert.match(held.note, /attendance/);
  // answered personally afterwards: the full personal value, and the conversation opens with the holding reply
  g.nextWeek();
  const before = g.state.pendingRegard.length;
  const a = g.answerSlip(s.id, 'R-call');
  assert.ok(a.threadId);
  const q = g.state.pendingRegard.slice(before).find((x) => x.id === whip);
  assert.ok(q.amount >= 0.6 * 1.5 - 1e-9, 'a gatekeeper\'s call returned in person');
  const t = g.view(`thread:${a.threadId}`);
  assert.equal(t.status, 'open');
  assert.equal(t.exchanges.length, 2);
  assert.ok(t.exchanges[1].via, 'the holding reply is on the record, marked as the aide\'s');
  assert.equal(g.awayReport().groups.find((x) => x.id === 'held').items.find((x) => x.subject === 'Your attendance').open, null, 'and it no longer needs a reply');
  // the aide's line does not count against the call's exchanges
  const m = await g.sendMessage(a.threadId, 'I will be in my seat for every vote from now on.');
  assert.ok(!m.error, m.error);
});

test('worth: a personal reply beats an aide\'s, an aide\'s beats a holding reply, a holding reply beats silence', async () => {
  const W = aides.AIDE_WORTH;
  assert.ok(W.slipPersonal > W.slipWarm && W.slipWarm > W.slipBrief && W.slipBrief > 0 && 0 > W.slipHeldLapse && W.slipHeldLapse > CONVERSATION.lapseRegard);
  assert.ok(W.gatekeeperHeldLapse > CONVERSATION.gatekeeperLapse);
  assert.ok(W.personal > W.warm && W.warm > W.brief && W.brief > W.holding && W.holding > W.decline);
  const g = await game({ seed: 4 });
  await playTo(g, 3);
  const mps = Object.values(g.state.ridings).map((r) => r.mp).filter((id) => id && id !== g.state.player.id && g.world.npcs[id]).sort();
  g.state.inbox.slips = [];
  g.state.pendingRegard = [];
  const held = slip(g, { from: mps[0], openerKind: 'rival', subject: 'Coffee, when you have a moment' });
  const silent = slip(g, { from: mps[1], openerKind: 'rival', subject: 'Coffee, when you have a moment' });
  held.aide = { held: true, name: 'A', title: 'aide', text: 'A holding reply.' };
  g.state.week = held.lapseWeek;
  closeIdle(g.state, g.world);
  const amt = (id) => g.state.pendingRegard.filter((x) => x.id === id).reduce((n, x) => n + x.amount, 0);
  assert.equal(amt(mps[0]), CONVERSATION.heldLapseRegard, 'a holding reply never followed up');
  assert.equal(amt(mps[1]), CONVERSATION.lapseRegard, 'silence');
  assert.ok(amt(mps[0]) > amt(mps[1]) / 2, 'far better than silence');
  void silent;
  // a constituent with only a holding letter is not charged as ignored
  const o = g.state.player.office;
  o.requests = [{ id: 'req_a', kind: 'pension', subject: 'Held', text: '', best: 'call', stakes: 2, week: g.week - 4, due: g.week - 1, status: 'open', aide: { held: true } }, { id: 'req_b', kind: 'pension', subject: 'Silent', text: '', best: 'call', stakes: 2, week: g.week - 4, due: g.week - 1, status: 'open' }];
  o.staff.riding = null; o.applicants.riding = [{ id: 'x', name: 'An applicant' }];   // the job is open: nobody picks up what was left
  g.state.week += 1;
  openOfficeWeek(g.state, g.world);
  const L = Object.values(g.state.ledger || {}).flat().flatMap((e) => e.reasons || []);
  const heldCost = L.find((x) => /Only a holding letter: Held/.test(x.label)), silentCost = L.find((x) => /Nobody called back: Silent/.test(x.label));
  assert.ok(heldCost && silentCost && heldCost.amount > silentCost.amount && heldCost.amount < 0);
});

test('the same letter: answered in person is worth more than the aide\'s answer, and a held letter never costs as silence', async () => {
  const g = await game({ seed: 12 });
  await playTo(g, 4);
  g.state.inbox.letters = [];
  for (const k of ['riding', 'hill']) Object.assign(g.state.player.office.staff[k], { skill: 5, morale: 90 });
  const l = writeLetter(g.state, g.world, rngFor(g.state, 'test-letter'), { only: ['voter_view'], seq: 9 });
  assert.ok(l && l.value.path === 'local');
  assert.match(l.text, /[a-z]{4,}/);
  const run = (how) => { const s = clone(g.state); s.inbox.letters = [clone(l)]; const b = s.player.meters.local; const r = aides.answerLetter(s, g.world, l.id, how); assert.equal(r.ok, true, r.error); return { d: s.player.meters.local - b, r, s }; };
  const self = run('L-self'), aide = run('L-aide'), no = run('L-decline');
  assert.ok(self.d > aide.d && aide.d > 0, `in person ${self.d} > the aide ${aide.d} > 0`);
  assert.ok(no.d < 0 && no.d > -0.3, 'a polite no costs a little');
  assert.equal(self.s.player.hours.cardHours, 0.5, 'answering in person takes half an hour');
  assert.equal(aide.s.player.hours.cardHours || 0, 0, 'the aide\'s answer takes none of the player\'s time');
  assert.ok(aide.r.reply.length > 120 && /Hollis/.test(aide.r.reply));
  // silence costs; a holding reply does not
  const lapse = (held) => { const s = clone(g.state); const x = clone(l); if (held) x.aide = { held: true, text: 'Held.' }; s.inbox.letters = [x]; s.week = x.lapseWeek + 1; const b = s.player.meters.local; aides.lapsePost(s, g.world); return s.player.meters.local - b; };
  assert.ok(lapse(false) < 0, 'an unanswered letter is noticed at home');
  assert.equal(lapse(true), 0, 'a held one is not charged as silence');
  // the in-tray offers the three ways to deal with a letter, in words
  g.state.inbox.letters = [l];
  const tray = g.view('intray');
  assert.deepEqual(tray.letters[0].options.map((o) => o.id), ['L-self', 'L-aide', 'L-decline']);
  assert.ok(tray.letters[0].from.name);
});

test('skill shows: a weak aide mishandles things now and then, a strong one earns goodwill', async () => {
  const tally = async (skill, morale) => {
    const g = await game({ seed: 31 });
    await playTo(g, 4);
    const o = g.state.player.office;
    for (const k of ['riding', 'hill']) { o.staff[k].skill = skill; o.staff[k].morale = morale; o.staff[k].focus = null; }
    g.setAideInstructions({ classes: { constituents: 'warm', colleagues: 'warm', strangers: 'warm', party: 'warm', invitations: 'warm', lobbyists: 'warm' } });
    let wrong = 0, good = 0, n = 0, worth = 0;
    for (let i = 0; i < 60; i++) {
      g.state.inbox.letters = [];
      const l = writeLetter(g.state, g.world, rngFor(g.state, 'skill', i), { only: ['voter_view', 'scroll', 'flag', 'student', 'pupil', 'hq_form', 'colleague_help'], seq: i });
      g.state.inbox.letters.push(l);
      const out = aides.sweep(g.state, g.world, { mode: 'ff' });
      for (const r of out) { n++; if (r.mishap) wrong++; if (r.goodwill) good++; worth += r.effects.reduce((a, e) => a + e.amount, 0); }
    }
    return { wrong, good, n, worth };
  };
  const weak = await tally(1, 30), strong = await tally(5, 90);
  assert.ok(weak.n >= 55 && strong.n >= 55);
  assert.ok(weak.wrong >= 3, `a weak aide gets some wrong (${weak.wrong} of ${weak.n})`);
  assert.equal(strong.wrong, 0, 'a strong one does not');
  assert.ok(strong.good > weak.good && strong.good >= 5, `and earns goodwill (${strong.good} against ${weak.good})`);
  assert.ok(strong.worth > weak.worth, 'which shows in what the absence earned');
  assert.ok(weak.wrong < weak.n / 3, 'occasionally, not usually');
});

test('in a normal turn the aide answers the routine ones on request and leaves the rest on the desk', async () => {
  const g = await game({ seed: 14 });
  await playTo(g, 4);
  const p = g.state.player;
  g.state.inbox.slips = [];
  g.state.inbox.letters = [];
  const rep = reporterOf(g);
  const routine = slip(g, { from: p.people.president, openerKind: 'riding', subject: 'News from the riding executive', text: 'The executive met on Tuesday night.' });
  const press = slip(g, { from: rep, openerKind: 'reporter', subject: 'A request for comment', text: 'I would like a comment before I file.' });
  const whip = slip(g, { from: p.people.deputy_whip, openerKind: 'whip', gatekeeper: true, subject: 'Your attendance', text: 'Call me today.' });
  const letter = writeLetter(g.state, g.world, rngFor(g.state, 'r'), { only: ['voter_view'], seq: 1 });
  g.state.inbox.letters.push(letter);
  p.office.requests = [{ id: 'req_t', kind: 'tax', subject: 'Revenue Canada reassessment', text: 'A small contractor cannot get a call back.', best: 'casework', stakes: 2, week: g.week, due: g.week + 3, status: 'open' }];
  const hours = clone(p.hours);
  const v = g.aideRoutine();
  assert.equal(v.mode, 'routine');
  assert.equal(routine.answered, 'aide');
  assert.equal(letter.answered, 'aide');
  assert.notEqual(p.office.requests[0].status === 'open' && !p.office.requests[0].aide, true, 'the constituent\'s file was taken up');
  assert.ok(!press.answered && !press.aide, 'the press is on hold by instruction: left on the desk, untouched');
  assert.ok(!whip.answered && !whip.aide, 'the Whip wants the member: left on the desk, untouched');
  assert.ok(v.left >= 2, 'and the report says how many were left');
  assert.deepEqual(p.hours.plan, hours.plan, 'nothing was booked');
  assert.equal(p.hours.cardHours || 0, hours.cardHours || 0);
  assert.ok(v.n >= 3);
  // nothing was held by instruction: the only thing still open is a file the staffer tried and could not move
  assert.ok(v.groups.flatMap((x) => (x.id === 'held' ? x.items : [])).every((x) => x.kind === 'request' || x.kind === 'card'));
  assert.equal(routine.aide.title, 'riding staffer', 'the people at home are answered from the riding office');
  // pressing it again does nothing more
  assert.equal(g.aideRoutine().n, 0);
  // no penalty at the week's end for what the aide answered
  await g.endWeek();
  assert.ok(!g.state.lastWrap.idle.lapsed.includes(routine.id));
});

test('every position has its equivalent of the two staffers, and the same mechanics', async () => {
  const TITLE = { candidate: 'campaign manager', senator: 'secretary', media: 'news clerk', staffer: 'colleague in the office', organiser: 'party office assistant', mla: 'legislature assistant', lobbyist: 'associate', union: 'secretary-treasurer', business: 'executive assistant' };
  for (const position of Object.keys(POSITIONS).filter((p) => p !== 'mp')) {
    const g = await atWrap(await as(position, { seed: 9 }), 4);
    const team = aides.aideTeam(g.state, g.world);
    if (TITLE[position]) assert.equal(team.desk.title, TITLE[position], position);
    if (position === 'mayor') assert.match(team.desk.title, /clerk$/);
    assert.ok(team.desk.name && team.desk.skill >= 1, `${position}: a named person with a skill`);
    const r = await g.fastForward({ maxWeeks: 4 });
    assert.ok(r.weeks.length >= 2, `${position}: the weeks ran`);
    const v = g.awayReport();
    assert.ok(v.n >= 1, `${position}: the ${team.desk.title} did something (${v.n})`);
    const items = v.groups.flatMap((x) => x.items);
    assert.ok(items.every((x) => x.by.title === team.desk.title), `${position}: all of it by the ${team.desk.title}`);
    const tpls = g.state.inbox.letters.map((l) => l.tpl);
    for (const t of tpls) assert.ok(!LETTERS[t].fits || LETTERS[t].fits.includes(position), `${position} never gets a "${t}" letter`);
    if (position === 'media') assert.ok(!tpls.some((t) => ['voter_view', 'hq_form', 'interview_req', 'colleague_vote'].includes(t)), 'a reporter has no voters, no headquarters, and is not interviewed');
    for (const it of items.filter((x) => x.reply)) assert.ok(!/constituency office|riding staffer|Hill staffer/.test(it.reply) || position === 'mla', `${position}: the reply is in the right office's words: ${it.reply}`);
    assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), [], position);
  }
  // a broadcaster's calls go to the bureau's answering service; a candidate with no riding has a volunteer
  const world = await getWorld();
  const tv = (world.outletsRaw?.outlets || []).find((o) => o.real && ['tv', 'radio'].includes(o.kind));
  if (tv) { const g = await as('media', { outlet: tv.id }); assert.match(aides.aideTeam(g.state, g.world).desk.title, /answering service/); }
  const mp = await game({ seed: 2 });
  const team = aides.aideTeam(mp.state, mp.world);
  assert.equal(team.home.title, 'riding staffer');
  assert.equal(team.desk.title, 'Hill staffer');
  assert.notEqual(team.home.name, team.desk.name);
});

test('the post fits the position and the game: letters are written from the live issues and the riding', async () => {
  const g = await game({ seed: 5 });
  await playTo(g, 2);
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const l = writeLetter(g.state, g.world, rngFor(g.state, 'post-test', i), { seq: i });
    assert.ok(l && l.subject && l.text.length > 80 && l.gist, 'a letter with something in it');
    assert.ok(!/undefined|NaN|\$\{|\bnull\b/.test(`${l.subject} ${l.text} ${l.gist}`), l.text);
    assert.ok(aides.AIDE_CLASSES.includes(l.cls));
    seen.add(l.tpl);
  }
  assert.ok(seen.size >= 8, `many kinds of letter reach a member (${seen.size})`);
  // the weekly post stops while the pile is deep
  g.state.inbox.letters = Array.from({ length: 5 }, (_, i) => ({ id: `x${i}`, answered: null, lapseWeek: 99, week: g.week }));
  assert.deepEqual(deliverPost(g.state, g.world), []);
  g.state.inbox.letters = [];
  let n = 0;
  for (let w = 0; w < 12; w++) { beginWeek(g.state, g.world); n += g.state.inbox.letters.filter((l) => l.week === g.week).length; }
  assert.ok(n >= 4 && n <= 24, `a steady trickle (${n} in twelve weeks)`);
});

test('a batch away makes one request, and what the aides sent stays word for word the same everywhere', async () => {
  const g = await atWrap(await game({ seed: 7 }));
  const mock = createMockGM({ world: g.world });
  const calls = [];
  g.gm = { async call(kind, payload, o) { calls.push(kind); return mock.call(kind, payload, o); }, status: () => ({ mode: 'mock' }) };
  const r = await g.fastForward({ maxWeeks: 4 });
  assert.ok(r.weeks.length >= 3);
  assert.equal(calls.filter((k) => k === 'world_turn').length, 1, 'one game master call for the batch');
  const items = g.awayReport().groups.flatMap((x) => x.items).filter((x) => x.reply);
  assert.ok(items.length >= 1);
  // the thread and the item show the same words as the report
  const texts = new Set(items.map((x) => x.reply));
  const inPlace = [...g.state.inbox.slips, ...g.state.inbox.letters, ...g.state.player.office.requests, ...g.state.player.office.lobby.asks].filter((x) => x.aide?.text && texts.has(x.aide.text));
  assert.ok(inPlace.length >= 1);
  for (const x of inPlace.filter((y) => y.aide.threadId)) assert.equal(g.state.threads[x.aide.threadId].exchanges[1].text, x.aide.text);
});

test('a fast-forward never sleeps through a week the player has a part in, and another party\'s approach is held', async () => {
  const g = await atWrap(await game({ seed: 7 }));
  assert.equal(g.view('desk').canFastForward, true);
  // a nomination challenge with its meeting two weeks out: the weeks before it run, the meeting does not
  g.state.player.contest = { kind: 'nomination', meetingWeek: g.week + 3 };
  const r = await g.fastForward({ maxWeeks: 6 });
  assert.deepEqual(r.weeks, [g.week - 1, g.week].slice(-r.weeks.length));
  assert.equal(r.weeks.length, 2, 'two quiet weeks, then the stop');
  assert.equal(r.stopReason.kind, 'needed');
  assert.match(r.stopReason.text, /nomination meeting/);
  assert.equal(g.view('desk').canFastForward, false);
  // election day likewise
  const h = await atWrap(await game({ seed: 8 }));
  h.state.electionDue = { week: h.week + 1 };
  assert.equal(h.view('desk').canFastForward, false);
  assert.match((await h.fastForward({ maxWeeks: 3 })).stopReason.text, /country votes/);
  // someone from another party sounding the member out: held, whatever the instructions say about colleagues
  const k = await game({ seed: 9 });
  await playTo(k, 3);
  k.setAideInstructions({ classes: { colleagues: 'warm' } });
  const other = Object.values(k.state.ridings).map((x) => x.mp).filter((id) => id && k.world.npcs[id] && k.world.npcs[id].party && k.world.npcs[id].party !== k.state.player.party).sort()[0];
  k.state.inbox.slips = [];
  const s = slip(k, { from: other, openerKind: 'court', subject: 'Coffee, when you have a moment', text: 'Some of us have been talking, and your name came up kindly.' });
  const out = aides.sweep(k.state, k.world, { mode: 'ff' });
  assert.ok(s.aide.held && !s.answered);
  assert.match(out.find((x) => x.ref === s.id).note, /another party is sounding you out/);
});
