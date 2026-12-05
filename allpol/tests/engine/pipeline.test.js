// The weekly pipeline: invariants over 30 weeks with MockGM, the save round-trip, fast-forward stops, NMR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo, text } from './_helpers.js';
import { memoryStore, saveGame, loadSlot, exportFile, importFile } from '../../engine/save.js';
import { checkInvariants } from '../../engine/state.js';
import { loadGame } from '../../engine/api.js';
import { stopConditions } from '../../engine/events.js';

test('beginWeek/resolveWeek keep the invariants through the chapter (MockGM), and the chapter ends at week 29', async () => {
  const g = await game({ seed: 21, judge: 2 });
  while (!g.state.ending) {
    assert.deepEqual(checkInvariants(g.state, g.world), [], `open week ${g.week}`);
    if (g.week % 2) { const id = g.newDocument('press_release'); await g.submitDocument(id, { text: text(160) }); }
    const w = await g.endWeek();
    assert.equal(g.state.phase, 'wrap');
    assert.ok(w.feed && w.feed.pages.length, `feed in week ${g.week}`);
    assert.deepEqual(checkInvariants(g.state, g.world).filter((x) => !x.startsWith('plan')), [], `wrap week ${g.week}`);
    if (g.state.ending) break;
    g.nextWeek();
    assert.ok(g.week <= 30);
  }
  assert.equal(g.week, 29);
  assert.ok(['government_fell', 'government_survived'].includes(g.state.ending.kind));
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
