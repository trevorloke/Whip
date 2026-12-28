// The MP's office (owner feedback 7 Dec): staff, constituent requests, staff review, the proposed schedule, travel,
// lobbyists, side quests, public appearances, conversation options and aide drafts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { travelFor, newRequests, lastVoteCast } from '../../engine/office.js';
import { rngFrom } from '../../engine/rng.js';

test('an MP has one riding staffer and one Hill staffer, and can hire, manage and replace them', async () => {
  const g = await game();
  const o = g.office();
  assert.ok(o.hasOffice && o.staff.riding && o.staff.hill);
  const r = g.openHiring('hill');
  assert.equal(r.applicants.length, 3);
  const h = g.hireStaff('hill', r.applicants[1].id);
  assert.ok(h.ok);
  assert.equal(g.office().staff.hill.name, r.applicants[1].name);
  assert.ok(g.manageStaff('riding', 'praise').ok);
});

test('the staff propose a schedule; it is never booked until the player accepts it', async () => {
  const g = await game();
  const o = g.office();
  assert.equal(o.proposal.status, 'proposed');
  assert.equal(g.state.player.hours.plan.length, 0);
  assert.ok(o.proposal.plan.length > 0);
  assert.ok(g.answerProposal(true).ok);
  assert.ok(g.state.player.hours.plan.length > 0);
});

test('the office mail knows the season and the record: no complaint about a vote that was not cast, no flood out of season', async () => {
  const g = await game({ seed: 3 });
  const { state, world } = g, o = state.player.office;
  const date = state.date, seen = new Map();
  const deal = (month, n = 60) => {
    state.date = `1980-${String(month).padStart(2, '0')}-14`;
    for (let i = 0; i < n; i++) {
      o.requests = []; o.requestKinds = [];
      newRequests(state, world, rngFrom(state.seed, 'mail', month, i));
      for (const q of o.requests) { const l = seen.get(q.kind) || []; l.push({ month, text: `${q.subject}. ${q.text}` }); seen.set(q.kind, l); }
    }
  };
  state.house.divisions = [];
  for (let m = 1; m <= 12; m++) deal(m);
  assert.equal(lastVoteCast(state), null);
  assert.ok(!seen.has('complaint'), 'nobody is angry about a vote before there is one');
  assert.ok(seen.size >= 10, `the mail is as varied as before (${seen.size} kinds)`);
  for (const [kind, letters] of seen) for (const { month, text: t } of letters) {
    assert.ok(!/undefined|NaN|\[object/.test(t), `${kind}: ${t}`);
    if (/Tuition was due/.test(t)) assert.ok([8, 9, 10, 1].includes(month), `${kind} in month ${month}: ${t}`);
    if (/in April/.test(t)) assert.ok(month >= 5 && month <= 9 || kind !== 'flood', `${kind} in month ${month}: ${t}`);
    if (/not yet in/.test(t)) assert.ok(month >= 5 && month <= 9, `${kind} in month ${month}: ${t}`);
  }
  // a vote was cast a fortnight ago: now there is something to be angry about, and the letter says what
  const vote = (week, how, short) => state.house.divisions.push({ id: `D-${week}`, week, title: short, short, playerVote: how });
  vote(state.week - 6, 'nay', 'the Liberal motion on energy prices');
  seen.clear(); deal(11);
  assert.ok(!seen.has('complaint'), 'nor about a vote of last season');
  vote(state.week - 2, 'yea', 'Bill C-7, the Freedom of Information bill'); vote(state.week - 1, 'absent', 'the Liberal motion on unemployment');
  deal(11, 200);
  assert.ok(seen.get('complaint')?.every((x) => x.text.includes('You voted for Bill C-7, the Freedom of Information bill.')), seen.get('complaint')?.[0]?.text);
  state.date = date;
});

test('constituent requests arrive and can be handled; written pieces get both staffers\' notes, oral ones do not', async () => {
  const g = await game({ seed: 3 });
  let req = g.office().requests[0];
  for (let i = 0; !req && i < 4; i++) { await g.endWeek(); g.nextWeek(); req = g.office().requests[0]; }
  assert.ok(req, 'a request arrives within a few weeks');
  const r = g.handleRequest(req.id, 'call');
  assert.ok(r.ok && ['solved', 'failed'].includes(r.status));
  const id = g.newDocument('press_release');
  const rev = g.staffReview(id, text(60));
  assert.equal(rev.notes.length, 2);
  assert.ok(g.aideDraft(id).text.includes('-30-') && !/\[object Object\]/.test(g.aideDraft(id).text));
  const so = g.newDocument('caucus_speech');
  assert.equal(g.staffReview(so, text(60)), null);
});

test('travel time depends on distance: Ottawa commutes, BC and the North take most of a day', async () => {
  const g = await game();
  const rs = g.world.ridings;
  const ott = rs.find((r) => r.name === 'Ottawa Centre');
  const bc = rs.find((r) => r.prov === 'BC' && r.setting === 'rural');
  const nt = rs.find((r) => r.prov === 'NT');
  assert.equal(ott.travelBand, 0);
  assert.ok(travelFor(bc).hours >= 9 && travelFor(nt).hours > travelFor(bc).hours);
});

test('public appearances, lobbyists with a visible ledger, side quests and reply options', async () => {
  const g = await game({ seed: 5 });
  const a = g.holdAppearance('press_conference', { topic: 'the plant' });
  assert.ok(a.ok && typeof a.pressCame === 'boolean');
  assert.equal(g.holdAppearance('press_conference').ok, false);
  let ask = g.office().lobby.open[0];
  for (let i = 0; !ask && i < 6; i++) { await g.endWeek(); g.nextWeek(); ask = g.office().lobby.open[0]; }
  assert.ok(ask);
  const r = g.answerLobbyist(ask.id, 'agree');
  assert.ok(r.ok && r.effects.length);
  assert.equal(g.office().lobby.ledger[0].how, 'agree');
  assert.ok(g.office().quests.some((q) => q.commitment));
  assert.ok(g.takeQuest('q_members').ok);
  const t = g.openThread({ npcId: Object.keys(g.world.npcs).find((k) => k !== g.state.player.id && g.openThread), channel: 'phone', topic: 'the bridge' });
  if (t?.threadId) assert.equal(g.responseOptions(t.threadId).length, 4);
});

test('the other positions have work of their own; a non-MP may choose a riding later', async () => {
  const { loadWorld } = await import('../../engine/data.js');
  const { finalize, bpPreview, applyArchetype } = await import('../../engine/creation.js');
  const office = await import('../../engine/office.js');
  const world = await loadWorld();
  const base = { ...applyArchetype(world, 'pc_peterborough_teacher'), name: 'Pat Doyle', party: 'LIB', ridingId: null };
  for (const position of ['mla', 'mayor', 'lobbyist', 'union', 'business']) {
    const c = { ...base, position, ridingDeferred: true };
    assert.deepEqual(bpPreview(world, c).errors, [], position);
    const s = finalize(world, c, 7);
    s.player.hours ||= {}; s.player.hours.free = 100;
    assert.equal(s.player.ridingDeferred, true);
    const work = office.workFor(s, world);
    assert.ok(work.length >= 3, position);
    const r = office.doWork(s, world, work[0].id);
    assert.equal(r.ok, true, `${position}: ${r.error}`);
    assert.ok(r.effects.length || r.band === 'rough');
    assert.equal(office.doWork(s, world, work[0].id).ok, false);
    assert.equal(office.hasOffice(s), false);
  }
  const s = finalize(world, { ...base, position: 'candidate', ridingDeferred: true }, 9);
  assert.equal(s.player.contest, null);
  const target = Object.values(world.ridingById).find((r) => r.winner1979 === 'PC');
  assert.equal(office.chooseRiding(s, world, target.id).ok, true);
  assert.equal(s.player.ridingId, target.id);
  assert.equal(s.player.contest.kind, 'general');
  assert.equal(office.chooseRiding(s, world, target.id).ok, false);
  assert.equal(bpPreview(world, { ...base, position: 'mp', ridingDeferred: true }).errors.some((e) => /riding/i.test(e)), true);
});

test('a Gallery reporter covers events and interviews any party, wears the press badge and has no MP office', async () => {
  const { loadWorld } = await import('../../engine/data.js');
  const { finalize, applyArchetype } = await import('../../engine/creation.js');
  const office = await import('../../engine/office.js');
  const { whoOf } = await import('../../engine/who.js');
  const world = await loadWorld();
  const outlet = (world.outletsRaw.outlets.find((o) => o.real) || {}).id;
  const s = finalize(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), ridingId: null, name: 'Jo Marsh', position: 'media', outlet, ridingDeferred: true }, 3);
  s.player.hours ||= {}; s.player.hours.free = 100;
  const v = office.officeView(s, world);
  assert.equal(v.hasOffice, false);
  assert.equal(v.appearances.length, 0);
  assert.ok(v.press.events.length >= 3);
  const parties = new Set(v.press.sources.map((x) => x.party));
  assert.ok(parties.size >= 3, 'sources in every party');
  const c = office.coverEvent(s, world, v.press.events[0].id);
  assert.equal(c.ok, true, c.error);
  assert.equal(office.coverEvent(s, world, v.press.events[0].id).ok, false);
  const me = whoOf(s, world, s.player.id);
  assert.equal(me.party, null);
  assert.ok(me.press);
  assert.match(me.role, /Press Gallery/);
  assert.equal(office.responseOptions(s, world, 'nope').length, 0);
});
