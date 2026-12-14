// The weekly pipeline: invariants over 30 weeks with MockGM, the save round-trip, fast-forward stops, NMR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo, text } from './_helpers.js';
import { memoryStore, saveGame, loadSlot, exportFile, importFile } from '../../engine/save.js';
import { checkInvariants } from '../../engine/state.js';
import { loadGame } from '../../engine/api.js';
import { stopConditions } from '../../engine/events.js';

test('the game never ends: invariants hold through the December vote, the election and into the next Parliament (MockGM)', async () => {
  const g = await game({ seed: 21, judge: 2, settings: { turnWeeks: 2 } });
  let sawChapter = false;
  while (g.week < 64) {
    assert.deepEqual(checkInvariants(g.state, g.world), [], `open week ${g.week}`);
    if (g.week % 2) { const id = g.newDocument('press_release'); await g.submitDocument(id, { text: text(160) }); }
    const w = await g.endWeek();
    assert.equal(g.state.phase, 'wrap');
    assert.ok(w.feed && w.feed.pages.length, `feed in week ${g.week}`);
    assert.deepEqual(checkInvariants(g.state, g.world).filter((x) => !x.startsWith('plan')), [], `wrap week ${g.week}`);
    assert.equal(g.state.ending, null, `no ending in week ${g.week}`);
    if (g.state.lastWrap?.chapter) sawChapter = true;
    g.nextWeek();
  }
  assert.ok(sawChapter, 'the week-29 chapter note');
  assert.ok(g.state.flags.december_vote_held);
  // every defeat on confidence leads to a dissolution (or, soon after an election, to the second party), and play goes on
  for (const d of g.state.log.filter((x) => x.type === 'confidence_vote' && !x.survived)) assert.ok(g.state.log.some((x) => (x.type === 'election_called' || x.type === 'invitation') && x.week >= d.week && x.week <= d.week + 1), `the defeat of week ${d.week} leads to an election or a new government`);
  if (g.state.log.some((x) => x.type === 'confidence_vote' && !x.survived && x.week + 10 < g.week)) assert.ok(g.state.log.some((x) => x.type === 'general_election' || x.type === 'invitation'), 'and the country votes');
});
test('the same seed replays exactly', async () => {
  const run = async () => { const g = await game({ seed: 5 }); await holdTo(g, 12); return JSON.stringify(g.state); };
  assert.equal(await run(), await run());
});
test('save → load round-trip is exact (memory store, gzip) and the export file imports', async () => {
  const g = await game({ seed: 9 });
  await holdTo(g, 6);
  const store = memoryStore();
  const info = await saveGame(store, g.state, { slot: 's1' });
  assert.equal(info.week, 6);
  const back = await loadSlot(store, 's1');
  assert.deepEqual(back, JSON.parse(JSON.stringify(g.state)));
  const g2 = await loadGame(g.world, 's1', { store });
  assert.equal(g2.week, 6);
  const blob = await exportFile(g.state);
  assert.deepEqual(await importFile(blob), back);
});
test('fast-forward never skips a stop week and stops before the House sits', async () => {
  const g = await game({ seed: 4 });
  await g.endWeek();
  const ffWeeks = [];
  while (g.week < 18) {
    if (g.state.phase !== 'wrap') { await g.endWeek(); continue; }
    const before = g.week;
    const r = await g.fastForward();
    for (const w of r.weeks) ffWeeks.push(w);
    if (!r.weeks.length) { g.nextWeek(); await g.endWeek(); }
    assert.ok(g.week >= before);
  }
  const anchorStops = Object.entries(g.world.anchorsByWeek).filter(([w, as]) => +w <= 18 && as.some((a) => a.fastForwardStop && !/dies$/.test(a.title) && !/boat-people|embassy-dropped|mississauga/.test(a.id))).map(([w]) => +w);
  // a death in the news is read in the wrap, not a stop (player review: fast-forward stopped on Wagner's death)
  assert.ok(!stopConditions(g.state, g.world, 11).some((x) => x.ref === 'H-1979-08-16-diefenbaker'));
  for (const w of anchorStops) assert.ok(!ffWeeks.includes(w), `week ${w} has a stop anchor but was fast-forwarded`);
  assert.ok(ffWeeks.length > 0, 'some recess weeks fast-forward');
  assert.ok(!ffWeeks.includes(19), 'the first sitting week is played');
  void stopConditions;
});
test('NMR: after 4 consecutive holds, Local −2 a week', async () => {
  const g = await game({ seed: 8 });
  for (let i = 0; i < 6; i++) {
    await g.holdWeek();
    const e = (g.state.ledger[g.week] || []).find((x) => x.path === 'local');
    const nmr = e?.reasons.find((r) => /hold|absent|NMR/i.test(r.label));
    if (i >= 3) assert.ok(nmr && Math.abs(nmr.amount + 2) < 1e-6, `week ${g.week}: ${JSON.stringify(e?.reasons)}`);
    else assert.ok(!nmr || nmr.amount > -2, `no penalty in hold ${i + 1}`);
    g.nextWeek();
  }
});
test('a turn covers two weeks: the plan stands for both, and a stop (the December vote) breaks the pair', async () => {
  const g = await game({ seed: 3, settings: { turnWeeks: 2 } });
  g.useSuggestion?.();
  const w0 = g.week;
  const paired = g.pairsNext();
  const w = await g.endWeek();
  assert.equal(g.week, w0 + (paired ? 1 : 0), 'the wrap is of the last week the turn covered');
  if (paired) assert.deepEqual(g.state.lastWrap.turnWeeks, [w0, w0 + 1]);
  assert.ok(w.feed);
  g.nextWeek();
  await holdTo(g, 27);
  assert.equal(g.pairsNext(), false, 'the week before the December vote is a one-week turn');
});
test('continuity: races, endorsements, crossing the floor and a successor in the same world', async () => {
  const { openRace } = await import('../../engine/continuity.js');
  const g = await game({ seed: 11 });
  await holdTo(g, 4);
  const race = openRace(g.state, g.world, g.state.player.party, { weeks: 3 });
  assert.ok(race.candidates.length >= 3 && race.candidates.some((c) => g.state.generated[c.id]?.rising), 'new fictional faces run');
  assert.equal(g.endorse(race.candidates[0].id).ok, true);
  while (g.week < 8) { await g.holdWeek(); g.nextWeek(); }
  const done = g.state.races.find((x) => x.id === race.id);
  assert.equal(done.status, 'decided');
  assert.equal(g.state.parties[race.party].leaderId, done.winner);
  if (g.state.government.party === race.party) assert.equal(g.state.government.pm, done.winner);
  const before = g.state.parties.LIB.seats;
  // owner, 7 Dec (party membership): a party is joined by applying to it; the walk itself is membership.joinParty
  assert.equal(g.crossFloor('LIB').ok, false, 'no instant crossing');
  const { joinParty } = await import('../../engine/membership.js');
  const r = joinParty(g.state, g.world, 'LIB', {});
  assert.ok(r.ok);
  assert.equal(g.state.player.party, 'LIB');
  assert.equal(g.state.parties.LIB.seats, before + 1);
  assert.deepEqual(checkInvariants(g.state, g.world).filter((x) => !x.startsWith('plan')), []);
  const oldId = g.state.player.id, oldRiding = g.state.player.ridingId;
  const { applyArchetype } = await import('../../engine/api.js');
  const ch = { ...applyArchetype(g.world, 'pc_calgary_lawyer'), name: 'Morgan Successor', position: 'candidate' }; // a new member takes only a vacant seat: here, a candidate
  const wk = g.week;
  await g.succeed(ch, { mode: 'death' });
  assert.notEqual(g.state.player.id, oldId);
  assert.equal(g.state.player.name, 'Morgan Successor');
  assert.equal(g.week, wk + 1);
  assert.equal(g.state.phase, 'open');
  assert.equal(g.state.house.byElections[oldRiding]?.status, 'vacant');
  assert.equal(g.state.circle.legacy.at(-1).how, 'died');
  assert.deepEqual(checkInvariants(g.state, g.world).filter((x) => !x.startsWith('plan')), []);
  await g.endWeek();
});
