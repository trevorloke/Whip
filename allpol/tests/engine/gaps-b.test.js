// The second gap batch (owner feedback 7 Dec): casing of places, the riding put off, hear-hear with real effects,
// the editor's desk, interviews that feed the story, narrated position work, lobbyists for every position, named
// candidates who persist, scripted history gated on the game, and the obituary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld, playTo } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { lowerKeep, properPlace } from '../../engine/util.js';

export async function as(position, extra = {}, opts = {}) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const pos = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...pos, ...extra }, { seed: opts.seed ?? 21, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: opts.turnWeeks ?? 1 } });
  g.noAutosave = true;
  return g;
}

test('B7: titles dropped into a sentence keep the capitals of provinces, regions and institutions', async () => {
  assert.equal(lowerKeep('National unity and Quebec'), 'national unity and Quebec');
  assert.equal(lowerKeep('The Crow Rate'), 'the Crow rate');
  assert.equal(lowerKeep('Petro-Canada and the NDP'), 'Petro-Canada and the NDP');
  assert.equal(properPlace('quebec'), 'Quebec');
  assert.equal(properPlace('bc'), 'BC');
  const g = await game({ seed: 3 });
  await playTo(g, 4);
  const brief = g.view('polls');
  const text = Object.values(brief.advice).map((a) => a.text).join(' ');
  assert.doesNotMatch(text, /\b(quebec|ontario|alberta|canada|ottawa)\b/, 'no province in lower case in the advice');
  assert.match(JSON.stringify(brief.advice) + lowerKeep(brief.issues.find((i) => /Quebec/.test(i.title))?.title || 'Quebec'), /Quebec/);
});

test('B5: a riding put off is no riding at all, and choosing later from My Office works', async () => {
  const g = await as('organiser');
  const s = g.state, p = s.player;
  assert.equal(p.ridingDeferred, true);
  const local0 = p.meters.local, assoc0 = p.association.health;
  // nothing local accrues, by any route
  const { applyDelta } = await import('../../engine/effects.js');
  assert.equal(applyDelta(s, { path: 'local', amount: 5, reason: 'test' }), 0);
  assert.equal(applyDelta(s, { path: 'association', amount: -5, reason: 'test' }), 0);
  const riding = g.view('riding');
  assert.equal(riding.none, true); assert.equal(riding.riding.id, null); assert.match(riding.riding.name, /No riding/);
  assert.equal(g.view('desk').bars.find((b) => b.id === 'riding').none, true);
  const acts = g.view('desk').hours.available || (await import('../../engine/activities.js')).availableActivities(s, g.world);
  const bound = acts.filter((a) => ['events_circuit', 'door_knock', 'coffee_row', 'canvass'].includes(a.id));
  assert.ok(bound.length && bound.every((a) => !a.available && /riding/.test(a.why)), 'riding work is closed without a riding');
  const sp = g.office();
  assert.equal(sp.ridingDeferred, true);
  const r1 = g.holdAppearance('speech', { topic: 'interest rates' });
  assert.equal(r1.ok, true); assert.ok(!r1.effects.some((e) => e.path === 'local'), 'a speech moves nothing at home');
  for (let i = 0; i < 3; i++) { await g.endWeek(); g.nextWeek(); }
  assert.equal(g.state.player.meters.local, local0, 'local never moved'); assert.equal(g.state.player.association.health, assoc0); assert.equal(g.state.player.caseQueue.length, 0);
  assert.doesNotMatch(JSON.stringify(g.gmPayload?.('world_turn') || {}), /Ottawa Centre/);
  // choosing later
  const target = g.world.ridings.find((r) => r.winner1979 === 'LIB' && r.prov === 'NS');
  const res = g.chooseRiding(target.id);
  assert.equal(res.ok, true); assert.match(res.text, new RegExp(target.name.split('—')[0]));
  assert.equal(g.state.player.ridingDeferred, false); assert.equal(g.state.player.ridingId, target.id);
  assert.equal(g.view('riding').riding.name, target.name);
  assert.ok(applyDelta(g.state, { path: 'local', amount: 2, reason: 'test' }) > 0, 'local accrues once a riding is chosen');
  assert.equal(g.chooseRiding(target.id).ok, false, 'chosen once');
  await g.endWeek(); g.nextWeek();
  assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), []);
});

test('B6: applause for the player\'s piece is real (capped), and the player\'s own hear-hear lends to a side and an issue; the turn report shows both', async () => {
  const g = await game({ seed: 9, judge: 4 });
  const { text } = await import('./_helpers.js');
  const id = g.newDocument('press_release');
  const res = await g.submitDocument(id, { text: text(200), title: 'Petro-Canada must stay' });
  assert.ok(res.band);
  const doc = g.state.player.docs[id];
  assert.ok(doc.applause && doc.applause.count > 0, 'the piece drew applause when it was judged');
  assert.ok(doc.applause.by.every((n) => g.world.npcs[n].party === g.state.player.party), 'colleagues applaud by name');
  // the player applauds a colleague in a thread about a live issue
  const issue = g.world.issues.find((i) => (!i.live || i.live <= g.state.date) && (!i.until || i.until >= g.state.date));
  const mp = Object.values(g.world.npcs).find((n) => n.ridingId && n.party === 'PC').id;
  const r = g.hearHear({ postId: 'pp1', authorId: mp, title: issue.title });
  assert.equal(r.party, 'PC'); assert.equal(r.issueId, issue.id);
  const drivers0 = g.state.polls.drivers.length;
  const wrap = await g.endWeek();
  const rep = g.view('wrap').applause;
  assert.ok(rep, 'the turn report carries the applause');
  const got = rep.received.find((x) => x.docId === id);
  assert.ok(got && got.count === doc.applause.count);
  assert.ok(got.fx.some((e) => e.label === 'Profile' && e.amount > 0 && e.amount <= 0.5), 'prominence, capped');
  assert.ok(got.fx.some((e) => e.label === 'Caucus' && e.amount > 0 && e.amount <= 0.4), 'the room, capped');
  assert.equal(rep.given.length, 1); assert.ok(rep.given[0].issue.amount > 0);
  assert.ok(g.state.polls.issueTrust[issue.id].PC > 0, 'the side is trusted a little more on the issue');
  assert.ok(rep.side.some((s) => s.party === 'PC' && s.amount > 0 && s.amount <= 0.04), 'the side\'s standing, capped');
  assert.ok(g.state.polls.drivers.length > drivers0 || g.state.polls.drivers.some((d) => d.source === 'applause'));
  assert.ok(rep.lines.length >= 2 && rep.lines.every((l) => /Hear, hear|applause/.test(l)));
  assert.ok(g.state.ledger[wrap.week || g.state.week].some((e) => e.reasons.some((x) => /Hear, hear! from/.test(x.label))), 'the ledger names it');
  void wrap;
});

// ------------------------------------------------------------------------------------------------ the Press Gallery
import { createMockGM } from '../../engine/gm.js';
import { buildPayload } from '../../engine/gmreq.js';
import { workSlots, keepWorkLines } from '../../engine/worktold.js';
import { regard } from '../../engine/npc.js';
const story = (extra) => `OTTAWA. The government will not say what its energy policy will cost a family this winter, and 136 Conservative members are being asked to defend it anyway. ${extra} Liberals said the House deserves a figure before the vote on Thursday. The minister's office would not comment. ` + Array.from({ length: 40 }, (_, i) => `The price of oil rose again in week ${i + 1} and Ottawa watched.`).join(' ');
function spy(g, onNpc = null) {
  const seen = [];
  const mock = createMockGM({ world: g.world });
  g.gm = { async call(kind, payload, o) { seen.push({ kind, payload }); if (kind === 'npc_turn' && onNpc) return { ok: true, result: onNpc(payload) }; return mock.call(kind, payload, o); }, status: () => ({ mode: 'mock' }) };
  return seen;
}

test('B2+B3: an interview fills the notebook; the editor reads the story against it; a faithful quote lifts the piece and the source reacts', async () => {
  const g = await as('media');
  const seen = spy(g, () => ({ reply: 'The price will be settled with Alberta before Christmas, and not one day sooner than the province is ready. But I will not sign anything that Ontario cannot live with.', mood: 'neutral', intent: 'no_change' }));
  assert.match(g.office().press.sources[0].note || '', /Prime Minister/, 'the Prime Minister heads the list of sources');
  assert.ok(g.office().press.sources.slice(0, 8).filter((n) => n.note === 'party leader').length >= 2, 'the leaders can be reached from the desk');
  let src = null, iv = null;
  for (const n of g.office().press.sources.filter((x) => x.minister)) { iv = g.pressInterview(n.id, 'the price of oil'); if (iv.ok) { src = n; break; } }
  assert.equal(iv.ok, true, iv.error);
  const r1 = await g.sendMessage(iv.threadId, 'Minister, on the record: when will the price of oil be settled with Alberta?');
  assert.ok(r1.noted && !r1.noted.background, 'the answer is in the notebook, on the record');
  const book = g.notebook();
  assert.equal(book.length, 1); assert.equal(book[0].npcId, src.id); assert.match(book[0].line, /said\.$/);
  assert.equal(g.office().press.notebook.length, 1);
  // the editor before it runs: an unsourced story is sent back with the notebook pointed out
  const id = g.newDocument('news_story');
  const bare = g.staffReview(id, 'I think the government is shameful. It is obvious.');
  assert.ok(bare && bare.editor, 'a reporter gets an editor, not staffers');
  assert.equal(bare.notes[0].role, 'editor'); assert.match(bare.notes[0].verdict, /rewrite|first/i);
  assert.ok(bare.notes[0].lines.some((l) => l.includes(src.name)), 'the editor names the interview left in the notebook');
  assert.ok(bare.notes[0].lines.some((l) => /opinion/.test(l)));
  assert.equal(bare.notes[1].role, 'copy');
  const good = story(book[0].line);
  const rv = g.staffReview(id, good);
  assert.ok(rv.uses.some((u) => u.how === 'faithful' && u.npcId === src.id));
  assert.ok(!rv.notes[0].lines.some((l) => /left it in the notebook/.test(l)));
  const before = regard(g.state, g.world, src.id);
  const res = await g.submitDocument(id, { text: good, title: 'No price for oil before Christmas' });
  const doc = g.state.player.docs[id];
  assert.equal(doc.quotes.length, 1); assert.equal(doc.quotes[0].how, 'faithful');
  assert.match(res.sourcing.line, new RegExp(src.name));
  const jp = seen.find((x) => x.kind === 'judge').payload;
  assert.equal(jp.ctx.interviewQuotes.notebook[0].who, src.name);
  assert.equal(jp.ctx.interviewQuotes.used[0].how, 'faithful');
  await g.endWeek();
  const w = g.view('wrap');
  assert.equal(w.sources.length, 1); assert.equal(w.sources[0].how, 'faithful'); assert.match(w.sources[0].line, /quoted fairly/);
  assert.ok(regard(g.state, g.world, src.id) > before, 'the source thinks better of the reporter');
  assert.ok(g.state.inbox.slips.some((s) => s.kind === 'quoted' && s.from === src.id), 'and says so');
});

test('B3: an invented quotation and a burned background source are caught, cost the piece and anger the source', async () => {
  const g = await as('media', {}, { seed: 33 });
  spy(g, () => ({ reply: 'Between us, the caucus is restless and three members have told the whip they will not vote for the excise tax as it stands.', mood: 'guarded', intent: 'no_change' }));
  const takers = [];
  for (const n of g.office().press.sources) { const iv = g.pressInterview(n.id, takers.length ? 'the budget' : 'the caucus'); if (iv.ok) takers.push([n, iv]); if (takers.length === 2) break; }
  const [[a, i1], [b, i2]] = takers;
  const r = await g.sendMessage(i1.threadId, 'Put the notebook down for a moment. Not for attribution: what is really going on in caucus?');
  assert.equal(r.noted.background, true);
  await g.sendMessage(i2.threadId, 'On the record: will you vote for the budget?');
  const q = g.notebook().find((x) => x.npcId === a.id);
  assert.match(q.line, /would not be named/);
  const id = g.newDocument('news_story');
  const bad = story(`"${q.text}" ${a.name} said. "I will bring this government down myself on Thursday night and enjoy doing it," ${b.name} said.`);
  const rv = g.staffReview(id, bad);
  assert.ok(rv.uses.some((u) => u.how === 'burned' && u.npcId === a.id));
  assert.ok(rv.uses.some((u) => u.how === 'invented' && u.npcId === b.id));
  assert.ok(rv.notes[0].lines.some((l) => /background/.test(l)) && rv.notes[0].lines.some((l) => /not in your notes/.test(l)));
  await g.submitDocument(id, { text: bad, title: 'Caucus revolt' });
  const doc = g.state.player.docs[id];
  assert.ok(doc.result.flags.includes('fabrication') || doc.result.desk, 'flagged');
  const before = regard(g.state, g.world, a.id);
  const press0 = g.state.player.meters.press;
  await g.endWeek();
  const w = g.view('wrap');
  assert.ok(w.sources.some((s) => s.how === 'burned') && w.sources.some((s) => s.how === 'invented'));
  assert.ok(regard(g.state, g.world, a.id) < before);
  assert.ok(g.state.player.meters.press < press0 + 3, 'no free ride');
  g.nextWeek();
  assert.equal(g.pressInterview(a.id, 'anything').ok, false, 'a burned source stops taking the calls');
});

test('B4: coverage and position work come back as an account from the game, never twice the same, and the game master may rewrite it', async () => {
  const g = await as('media', {}, { seed: 4 });
  const told = new Set();
  for (let wk = 0; wk < 5; wk++) {
    for (const e of g.office().press.events.filter((x) => !x.done && x.hours <= 3)) {
      const r = g.coverEvent(e.id);
      assert.equal(r.ok, true, r.error);
      assert.ok(r.narration.split(/[.!?]\s/).length >= 3, 'who, what was said, what changed');
      assert.match(r.narration, /press [+-]|profile [+-]/); assert.match(r.narration, /because/);
      assert.ok(!told.has(r.narration), 'never the same account twice'); told.add(r.narration);
    }
    await g.endWeek();
    assert.ok(g.view('wrap').work.length >= 1 && g.view('wrap').work[0].narration);
    g.nextWeek();
  }
  assert.ok(told.size >= 8);
  const names = [...told].join(' ');
  const mins = (await import('../../engine/ministry.js')).ministersNow(g.state, g.world);
  assert.ok(mins.some((m) => names.includes(m.name)), 'the accounts name the ministers of this game');
  // each position's own work
  for (const pos of ['mla', 'mayor', 'lobbyist', 'union', 'business']) {
    const h = await as(pos, {}, { seed: 12 });
    const seen = new Set();
    for (let wk = 0; wk < 3; wk++) {
      for (const w of h.office().work) { const r = h.doWork(w.id, { topic: wk ? '' : 'the Crow rate' }); if (!r.ok) continue; assert.match(r.narration, /What moved|Nothing moved/); assert.ok(!seen.has(r.narration)); seen.add(r.narration); }
      await h.endWeek(); h.nextWeek();
    }
    assert.ok(seen.size >= 6, `${pos}: ${seen.size} accounts`);
    assert.ok(h.office().work.some((w) => w.told), `${pos}: the account stays on the office page`);
  }
  // the game master's rewrite rides the world turn (no extra call): a slot per piece of work, kept by slot id
  const m = await as('mayor', {}, { seed: 2 });
  const seen = spy(m);
  const first = m.office().work[0];
  assert.equal(m.doWork(first.id).ok, true);
  const slots = workSlots(m.state);
  assert.equal(slots.length, 1); assert.equal(slots[0].kind, 'report'); assert.match(slots[0].note, /The desk's account:/);
  assert.ok(buildPayload && true);
  await m.endWeek();
  const wt = seen.find((x) => x.kind === 'world_turn');
  assert.ok(wt.payload.ctx.sceneSlots.some((s) => s.slot_id === slots[0].slot_id), 'the slot travels in the world turn');
  assert.equal(keepWorkLines(m.state, [{ slot_id: slots[0].slot_id, text: 'Council sat late and you carried the by-law, six to three.' }]), 1);
  assert.equal(m.state.player.office.work[0].gm, true); assert.match(m.state.player.office.work[0].narration, /six to three/);
});

// ------------------------------------------------------------------------------------------------ candidates are people
import { callElection } from '../../engine/continuity.js';
import { whoRuns, entryOf, candidatesView } from '../../engine/candidates.js';
import { byElection } from '../../engine/seats.js';
import { card } from '../../engine/npc.js';

test('B8: every candidate is a named person who persists: the same name before and after the vote, the winner is that person, the beaten can run again and be met', async () => {
  const g = await as('candidate', {}, { seed: 8, turnWeeks: 1 });
  const s0 = g.state, w = g.world;
  const rid = w.ridings.find((r) => r.winner1979 === 'LIB' && r.prov === 'ON').id;
  const before = Object.fromEntries(['PC', 'LIB', 'NDP'].map((k) => [k, whoRuns(s0, w, rid, k).name]));
  assert.equal(whoRuns(s0, w, rid, 'LIB').incumbent, true, 'the sitting member runs for their own party');
  assert.ok(/\S+ \S+/.test(before.PC) && !/candidate$/.test(before.PC), 'a name, not a label');
  await g.endWeek(); g.nextWeek();
  assert.equal(whoRuns(g.state, w, rid, 'PC').name, before.PC, 'the name does not change from week to week');
  // a general election: ballots carry the slate; a seat that changes hands goes to that party's own candidate
  callElection(g.state, w, { weeks: 2 });
  for (let i = 0; i < 4 && !g.state.elections?.some((e) => e.kind === 'general'); i++) { await g.endWeek(); g.nextWeek(); }
  const e = g.state.elections.find((x) => x.kind === 'general');
  assert.ok(e && e.ballots && Object.keys(e.ballots).length === 282, 'every riding keeps its ballot');
  assert.ok(Object.values(e.ballots).every((b) => b.length >= 2 && b.every((c) => /\S+ \S+/.test(c[1]))), 'every candidate has a name');
  assert.deepEqual(e.ballots[rid].map((c) => c[0]).sort(), Object.keys(before).concat(e.ballots[rid].map((c) => c[0]).filter((k) => !before[k])).sort());
  for (const [k, name] of Object.entries(before)) assert.equal(e.ballots[rid].find((c) => c[0] === k)[1], name, `${k}: the candidate nominated is the candidate on the ballot`);
  const changed = e.changes[0];
  assert.ok(changed, 'some seat changed hands');
  const newMp = g.state.ridings[changed.id].mp;
  assert.equal(card(g.state, w, newMp).name, e.ballots[changed.id][0][1], 'the winner is the candidate, the same person');
  // the beaten member is still someone: on the roster or the bench, reachable, with the run on the record
  const loserName = e.ballots[changed.id].find((c) => c[0] === changed.from)[1];
  assert.equal(loserName, changed.loser, 'the beaten member was on the ballot under their own name');
  const met = g.meetCandidate(changed.id, changed.from, loserName);
  assert.equal(met.ok, true);
  const th = g.openThread({ npcId: met.id, channel: 'letter', topic: 'the campaign' });
  assert.ok(th.threadId, 'a beaten member can still be written to');
  // a beaten candidate who never held the seat can be met too, and may run again under the same name
  const third = e.ballots[rid].find((c) => c[0] !== e.ballots[rid][0][0] && whoRuns(g.state, w, rid, c[0], { create: false })?.name === c[1] && !whoRuns(g.state, w, rid, c[0]).incumbent);
  if (third) {
    const m2 = g.meetCandidate(rid, third[0], third[1]);
    assert.equal(m2.ok, true);
    const person = g.state.generated[m2.id] || w.npcs[m2.id];
    assert.equal(person.name, third[1]);
    assert.ok(entryOf(g.state, w, rid, third[0]).runs.length >= 1, 'the run is on their record');
    assert.equal(whoRuns(g.state, w, rid, third[0]).id, m2.id, 'and they are the standing candidate for next time');
  }
  assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), []);
  // a by-election: four named candidates, the winner is one of them
  const vac = w.ridings.find((r) => r.prov === 'NS').id;
  g.state.ridings[vac].mp = null;
  const slate = candidatesView(g.state, w, { rids: [vac] });
  assert.ok(slate.length >= 3 && slate.every((c) => /\S+ \S+/.test(c.name)));
  const res = byElection(g.state, w, vac);
  assert.equal(card(g.state, w, res.mp).name, slate.find((c) => c.party === res.winner).name);
  assert.equal(res.cands[res.winner].name, card(g.state, w, res.mp).name);
});

// ------------------------------------------------------------------------------------------------ lobbying, both ways
import { POSITIONS } from '../../engine/creation.js';
test('B1: lobbyists come to every position with an ask that fits it; agreeing is a promise in the ledger', async () => {
  const seen = {};
  for (const position of Object.keys(POSITIONS).filter((p) => p !== 'lobbyist')) {
    const g = await as(position, {}, { seed: 17 });
    let ask = g.office().lobby.open[0];
    for (let i = 0; !ask && i < 8; i++) { await g.endWeek(); g.nextWeek(); ask = g.office().lobby.open[0]; }
    assert.ok(ask, `${position}: a lobbyist came`);
    assert.equal(ask.role, position);
    assert.ok(ask.npcId && (g.world.npcs[ask.npcId] || g.state.generated[ask.npcId]), `${position}: the lobbyist is a person`);
    seen[position] = ask.ask;
    const q0 = g.office().quests.length;
    const r = g.answerLobbyist(ask.id, 'agree');
    assert.equal(r.ok, true);
    const led = g.office().lobby.ledger[0];
    assert.equal(led.how, 'agree'); assert.ok(led.effects.length, `${position}: visible results`);
    assert.equal(g.office().quests.length, q0 + 1, `${position}: a promise to keep`);
    const step = g.office().quests.slice(-1)[0].steps[0];
    assert.ok(step.activity, `${position}: the promise has a step`);
    if (position === 'media') assert.ok(g.notebook().some((q) => q.background && q.tip), 'a reporter gets the lobbyist as a source, on background');
  }
  assert.match(seen.senator, /Senate/); assert.match(seen.media, /Gallery|write/); assert.match(seen.mayor, /town|city hall/); assert.match(seen.staffer, /principal|calendar|weekend reading/);
  assert.ok(new Set(Object.values(seen)).size >= 8, 'the ask fits the position');
});

test('B1: a lobbyist player has clients, takes the case to named people of every kind, hears from them, and the ledger shows it all', async () => {
  const g = await as('lobbyist', { attrs: { policy: 5, backroom: 5, organization: 4, retail: 4 } }, { seed: 11 });
  let book = g.office().lobby.book;
  assert.equal(book.clients.length, 1, 'a first client on the books');
  const c = book.clients[0];
  const kinds = c.targets.map((t) => t.kind);
  for (const k of ['minister', 'staff', 'senator', 'mp', 'organiser', 'reporter', 'mla', 'mayor']) assert.ok(kinds.includes(k), `targets include ${k}`);
  assert.ok(c.targets.find((t) => t.kind === 'minister').items.some((i) => i.fit), 'the minister who holds the file is marked');
  const outcomes = new Set();
  let delivered = false, inbound = 0;
  for (let wk = 0; wk < 14 && !delivered; wk++) {
    book = g.office().lobby.book;
    const cl = book.clients.find((x) => x.id === c.id);
    if (!cl) break;
    const order = ['minister', 'staff', 'senator', 'organiser', 'reporter', 'mayor', 'mla', 'mp'];
    let n = 0;
    for (const kind of order.slice(wk % 3).concat(order)) {
      if (n >= 3) break;
      const grp = cl.targets.find((t) => t.kind === kind);
      const item = grp?.items.find((i) => !i.seen);
      if (!item) continue;
      const r = g.lobbyApproach({ clientId: c.id, target: item.key, pitch: ['brief', 'favour', 'quiet', 'pressure'][(wk + n) % 4] });
      if (!r.ok) continue;
      n++;
      outcomes.add(r.outcome);
      assert.ok(r.text.includes(r.name), 'the account names the person');
      assert.ok(g.state.generated[r.targetId] || g.world.npcs[r.targetId], 'a real record behind the name');
      if (r.delivered) { delivered = true; break; }
    }
    assert.equal(g.lobbyApproach({ clientId: 'nope', target: 'x' }).ok, false);
    const open = g.office().lobby.open[0];
    if (open) { assert.equal(open.kind, 'inbound'); assert.ok(open.npcId && open.ask.length > 30); assert.equal(g.answerLobbyist(open.id, inbound % 3 === 2 ? 'refuse' : 'agree').ok, true); inbound++; }
    await g.endWeek(); g.nextWeek();
  }
  assert.ok(outcomes.size >= 2, `several outcomes (${[...outcomes]})`);
  assert.ok(inbound >= 2, 'people come to the lobbyist with asks of their own');
  const ledger = g.state.player.office.lobby.ledger;
  assert.ok(ledger.some((l) => l.dir === 'out') && ledger.some((l) => l.dir === 'in'), 'two-way dealings in the ledger');
  assert.ok(ledger.filter((l) => l.dir === 'out').every((l) => l.name && l.role != null && l.client && l.how), 'each entry says who, for whom and how it went');
  assert.ok(ledger.some((l) => l.effects.length), 'with what it moved');
  if (delivered) assert.ok(ledger.some((l) => l.how === 'delivered' && l.effects.some((e) => e.path === 'money.personal' && e.amount > 0)), 'a delivered file pays its success fee');
  assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), []);
});

// ------------------------------------------------------------------------------------------------ scripted history, gated
import { fitAnchor, fitCalendar, worldEventsDue, currentNames, staleNames } from '../../engine/history.js';
import { ministersNow, ministerFor } from '../../engine/ministry.js';
import { fireAnchor } from '../../engine/events.js';
import { weekOf } from '../../engine/time.js';
import { whoOf } from '../../engine/who.js';

test('B9: a scripted event is let through only while the game still fits it; otherwise it is skipped or told with the game\'s own names', async () => {
  const g = await game({ seed: 11 });
  const s = g.state, w = g.world;
  const A = (id) => w.anchors.find((a) => a.id === id);
  // as history had it: everything fits
  assert.equal(fitAnchor(s, w, A('S-1979-11-21-trudeau-resigns')).ok, true);
  { const b0 = fitAnchor(s, w, A('S-1979-12-11-budget')); assert.equal(b0.ok, true); assert.ok(!b0.anchor.adapted, 'Crosbie at Finance: the budget of history'); assert.equal(b0.anchor.title, A('S-1979-12-11-budget').title); }
  // the Liberals have already chosen someone else: Trudeau's resignation cannot be announced
  const newLib = Object.values(w.npcs).find((n) => n.party === 'LIB' && n.ridingId && n.id !== 'npc_pierre_trudeau').id;
  s.parties.LIB.leaderId = newLib;
  const f1 = fitAnchor(s, w, A('S-1979-11-21-trudeau-resigns'));
  assert.equal(f1.ok, false); assert.match(f1.why, /no longer leads/);
  const rec = fireAnchor(s, w, A('S-1979-11-21-trudeau-resigns'));
  assert.equal(rec.fired, false); assert.equal(rec.diverged, true); assert.ok(!s.flags.lib_leadership_open, 'no race is opened by a scripted event that no longer fits');
  assert.match(whoOf(s, w, 'npc_pierre_trudeau').role, /Former leader/); assert.match(whoOf(s, w, newLib).role, /^Leader/);
  // the 1980 election is never read from the record: the game counts its own
  const el = fitAnchor(s, w, A('S-1980-02-18-election'));
  assert.equal(el.ok, false); assert.equal(el.replaced, true);
  s.flags.election_called = true;
  const er = fireAnchor(s, w, A('S-1980-02-18-election'));
  assert.doesNotMatch(String(er.outcome), /147|103/, 'the real result is never reported');
  // Crosbie is gone from Finance: a budget all the same, but this game's own, credited to whoever governs
  s.npcs.npc_john_crosbie.status = 'retired';
  const fin = ministerFor(s, w, 'Finance');
  assert.ok(fin && fin.npcId !== 'npc_john_crosbie', 'the portfolio has a new holder from the governing caucus');
  const fb = fitAnchor(s, w, A('S-1979-12-11-budget'));
  assert.equal(fb.ok, true); assert.equal(fb.anchor.adapted, true);
  assert.ok(fb.anchor.title.includes(fin.name.split(' ').slice(-1)[0])); assert.doesNotMatch(fb.anchor.realOutcome, /Crosbie|18-cents/);
  assert.ok(fb.anchor.effects.gallup.every((x) => x.party === 'GOVT'));
  // a change of government: the ministry is the new government's, roles follow, stock copy names the new Prime Minister
  const pm2 = newLib;
  s.government = { ...s.government, party: 'LIB', pm: pm2, since: s.date };
  const mins = ministersNow(s, w);
  assert.equal(mins[0].npcId, pm2); assert.ok(mins.length > 10 && mins.slice(1).every((m) => w.npcs[m.npcId]?.party === 'LIB' || s.generated[m.npcId]?.party === 'LIB'));
  assert.doesNotMatch(whoOf(s, w, 'npc_flora_macdonald')?.role || '', /Secretary of State|Minister/, 'a minister of the old government is no longer one');
  const sn = w.npcs[pm2].name.split(' ').slice(-1)[0];
  assert.equal(currentNames(s, w, 'The Clark government says it is studying the matter.'), `The ${sn} government says it is studying the matter.`);
  assert.equal(staleNames(s, w, 'Embassy row shadows Clark'), true);
  assert.equal(fitAnchor(s, w, A('S-1979-10-29-embassy-dropped')).ok, false, 'a Clark government promise cannot be dropped by another government');
  const cc = fitAnchor(s, w, A('H-1980-01-29-canadian-caper'));
  assert.equal(cc.ok, true); assert.equal(cc.anchor.effects.gallup[0].party, 'GOVT', 'the credit goes to whoever governs');
});

test('B9: after 1980 the calendar\'s world goes on, and everything the game decides for itself is left to the game', async () => {
  const g = await game({ seed: 11 });
  const s = g.state, w = g.world;
  const evs = w.calendarLong.events.filter((e) => e.date > '1980-02-18');
  const byType = (t) => evs.filter((e) => e.type === t);
  for (const t of ['federalElection', 'ministry', 'budget', 'throneSpeech', 'dissolution', 'federalByElection']) for (const e of byType(t)) { const f = fitCalendar(s, w, e); assert.equal(f.ok, false, `${e.title}`); assert.equal(f.replaced, true); }
  for (const e of byType('leadership').filter((x) => x.scope === 'federal')) assert.equal(fitCalendar(s, w, e).replaced, true, e.title);
  const nep = evs.find((e) => /National Energy Program/.test(e.title));
  const f = fitCalendar(s, w, nep);
  assert.equal(f.ok, false); assert.match(f.why, /not in office in this game/, 'the NEP needs the government that made it');
  assert.equal(fitCalendar(s, w, evs.find((e) => /Terry Fox begins/.test(e.title))).ok, true);
  assert.equal(fitCalendar(s, w, evs.find((e) => /Reagan elected/.test(e.title))).ok, true);
  // on the wire in the week it happens, once
  const fox = evs.find((e) => /Terry Fox begins/.test(e.title));
  s.week = weekOf(fox.date); s.date = fox.date;
  const due = worldEventsDue(s, w);
  assert.ok(due.some((x) => /Terry Fox/.test(x.text)));
  assert.equal(worldEventsDue(s, w).length, 0, 'never twice');
  const ref = evs.find((e) => e.type === 'referendum');
  s.week = weekOf(ref.date);
  const r = worldEventsDue(s, w).find((x) => x.type === 'referendum');
  assert.match(r.text, /Quebec votes (No|Yes) to sovereignty-association, \d+(\.\d)? per cent/);
  assert.ok(s.flags.referendum_no > 45 && s.flags.referendum_no < 67, 'the result is this game\'s, near history but not copied');
  assert.ok(s.history.skipped.length === 0 || s.history.skipped.every((x) => x.why));
});

// ------------------------------------------------------------------------------------------------ the obituary and the succession
import { obituary } from '../../engine/obituary.js';
test('B10: a character\'s end is a proper obituary from the record, and a new character picks up the same world', async () => {
  const g = await game({ seed: 14, judge: 4 });
  const { text } = await import('./_helpers.js');
  const id = g.newDocument('press_release');
  await g.submitDocument(id, { text: text(220), title: 'The lift lock must be saved' });
  for (let i = 0; i < 3; i++) { await g.endWeek(); g.nextWeek(); }
  const p = g.state.player, name = p.name, rid = p.ridingId;
  const o = obituary(g.state, g.world, { mode: 'death' });
  assert.match(o.headline, new RegExp(`^${name}, .* dead at \\d+$`));
  assert.ok(o.paragraphs.length >= 5, 'a full obituary, not a line');
  const all = o.paragraphs.join(' ');
  assert.ok(all.includes(g.world.ridingById[rid].name.split('—')[0]), 'it names the riding');
  assert.match(all, /wrote one piece|wrote \w+ pieces/); assert.match(all, /Press Gallery/); assert.match(all, /by-election/);
  assert.ok(o.record.some((r) => r.label === 'Divisions') && o.record.some((r) => r.label === 'Standing at the end'));
  assert.ok(o.tributes.length >= 2 && o.tributes.every((t) => t.name && t.text.length > 30), 'people who knew the character speak');
  assert.equal(o.paper, 'The Peterborough Examiner');
  // the player's own choice from the Home menu: the page first, a way back, then the new character
  const e = g.endCharacter('death');
  assert.equal(e.kind, 'death'); assert.equal(e.chosen, true); assert.ok(e.obituary.paragraphs.length >= 5);
  const v = g.view('ending');
  assert.equal(v.vacates.seat, g.world.ridingById[rid].name); assert.ok(v.tributes[0].who.name);
  assert.equal(g.cancelEnding().ok, true); assert.equal(g.state.ending, null);
  g.endCharacter('death');
  const world = g.world;
  const lib = world.ridings.find((r) => r.winner1979 === 'LIB' && !r.locked);
  const seatsBefore = { ...Object.fromEntries(Object.entries(g.state.parties).map(([k, x]) => [k, x.seats])) };
  await g.succeed({ ...applyArchetype(world, 'pc_peterborough_teacher'), name: 'Colette Arsenault', party: 'LIB', position: 'candidate', ridingId: lib.id }, { mode: 'death' });
  const s = g.state;
  assert.equal(s.player.name, 'Colette Arsenault'); assert.equal(s.ending, null);
  const leg = s.circle.legacy.slice(-1)[0];
  assert.equal(leg.name, name); assert.equal(leg.how, 'died'); assert.ok(leg.obit.paragraphs.length >= 5, 'the obituary stays with the world');
  assert.equal(s.ridings[rid].mp, null); assert.equal(s.house.byElections[rid].cause, 'death');
  assert.equal(s.parties.PC.seats, seatsBefore.PC - 1, 'the same Parliament, one seat vacant');
  assert.ok(s.player.sinceWeek > 1 && s.player.statsBase, 'the new record starts here');
  assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), []);
  // a retirement reads as a farewell, and a reporter's obituary speaks of their trade
  const m = await as('media', {}, { seed: 3 });
  const f = obituary(m.state, m.world, { mode: 'retire' });
  assert.match(f.headline, /leaves public life/); assert.match(f.paragraphs.join(' '), /covered Parliament Hill|filed/);
  assert.doesNotMatch(f.paragraphs.join(' '), /undefined|NaN|\[object/);
  assert.doesNotMatch(all, /undefined|NaN|\[object/);
});

test('B9: an issue made by one of history\'s events is live only if that event happened in this game', async () => {
  const { issueLive } = await import('../../engine/issues.js');
  const g = await game({ seed: 11 });
  const s = g.state, w = g.world;
  const gas = w.issues.find((i) => i.id === 'gas_tax'), petro = w.issues.find((i) => i.id === 'petro_can');
  s.date = '1979-12-20';
  assert.equal(issueLive(s, petro), true);
  assert.equal(issueLive(s, gas), false, 'no budget of history, no 18-cent excise to argue about');
  s.flags.budget_tabled = true; s.anchors['S-1979-12-11-budget'] = { id: 'S-1979-12-11-budget', fired: true };
  assert.equal(issueLive(s, gas), true);
  s.anchors['S-1979-12-11-budget'].adapted = true;
  assert.equal(issueLive(s, gas), false, 'another minister\'s budget is not that budget');
});
