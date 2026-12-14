// The legislative calendar (legislation.js; owner feedback, batch 4: votes tell the truth). Bills keep their numbers
// and go through the stages in order, never twice; the estimates come in their seasons; the opposition's allotted
// days take the issues leading the polls; a bill the government cannot carry waits; dissolution kills the Order Paper.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo } from './_helpers.js';
import { STAGES, drawPaper, houseCount, legState } from '../../engine/legislation.js';
import { partyLine } from '../../engine/house.js';
import { callElection } from '../../engine/continuity.js';
import { isSitting, weekStart } from '../../engine/time.js';

test('over two years: no bill number is reused for another title, no stage is taken twice, no third reading without a second', async () => {
  const g = await game({ seed: 4, settings: { turnWeeks: 2 } });
  const W = g.world;
  const titleOf = new Map();       // `${parliament}:C-n` → title (numbering starts again with each Parliament)
  const papers = new Map();        // week → the paper as drawn
  const divisionsByWeek = new Map();
  while (g.week < 19 + 104 && !g.state.ending) {
    await g.holdWeek();
    const s = g.state;
    for (const [w, P] of Object.entries(legState(s).paper)) if (!papers.has(+w)) papers.set(+w, JSON.parse(JSON.stringify(P)));
    for (const b of legState(s).bills) {
      const k = `${b.parl}:${b.id}`;
      if (titleOf.has(k)) assert.equal(b.title, titleOf.get(k), `${k} keeps its title`);
      else titleOf.set(k, b.title);
      // the history is the stages in order, each once, with nothing skipped (a lost division ends it)
      const st = b.history.map((h) => h.stage);
      assert.deepEqual(st, STAGES.slice(0, st.length), `${k} (${b.title}): stages in order, none twice: ${st.join(', ')}`);
      assert.equal(new Set(st).size, st.length, `${k}: no stage repeated`);
      if (st.includes('third')) assert.ok(st.indexOf('second') >= 0 && st.indexOf('second') < st.indexOf('third'), `${k}: no third reading without a second`);
      if (b.history.some((h) => h.lost)) { assert.equal(b.status, 'defeated'); assert.ok(b.history.at(-1).lost, `${k}: a defeat is the last thing that happens to a bill`); }
      if (b.status === 'law') assert.deepEqual(st, STAGES, `${k}: a law has been through every stage`);
    }
    for (const d of s.house.divisions) if (!divisionsByWeek.has(d.id)) divisionsByWeek.set(d.id, d);
    if (s.ending) break;
    g.nextWeek();
  }
  const s = g.state;
  // numbers run C-2, C-3, ... in each Parliament
  const byParl = {};
  for (const k of titleOf.keys()) { const [parl, id] = k.split(':'); (byParl[parl] ||= []).push(+id.slice(2)); }
  for (const [parl, nos] of Object.entries(byParl)) { nos.sort((a, b) => a - b); assert.deepEqual(nos, nos.map((_, i) => i + 2), `Parliament ${parl}: bills numbered from C-2 without a gap`); }
  assert.ok(titleOf.size >= 12, `bills came before Parliament (${titleOf.size})`);
  // every bill division is on the bill's record, as it went
  const L = legState(s);
  let billDivs = 0;
  for (const d of divisionsByWeek.values()) {
    if (d.kind !== 'bill') continue;
    billDivs++;
    const b = L.bills.find((x) => x.id === d.bill && d.id.includes(`-${x.id}-`) && x.history.some((h) => h.vote === d.id));
    assert.ok(b, `${d.id}: the bill records the division`);
    const h = b.history.find((x) => x.vote === d.id);
    assert.equal(h.stage, d.stage);
    assert.equal(!!h.lost, !d.carried, `${d.id}: carried or lost as the division went`);
  }
  assert.ok(billDivs >= 8, `bills were divided on (${billDivs})`);
  assert.ok(L.bills.some((b) => b.status === 'law'), 'some bills became law');
  // the estimates in their seasons: the supplementary estimates before 10 December, interim supply before 26 March,
  // the Main Estimates (tabled in late February) before 30 June; each period once
  const seen = new Set();
  for (const P of papers.values()) {
    for (const it of P.items) {
      if (it.kind === 'supply') {
        const days = (Date.parse(it.ends) - Date.parse(weekStart(P.week))) / 864e5;
        assert.ok(days > 0 && days <= 14, `${it.title}: in the last sitting week before ${it.ends} (week of ${weekStart(P.week)})`);
        assert.equal({ B: '12', interim: '03', mains: '06' }[it.period], it.ends.slice(5, 7));
        assert.ok(!seen.has(it.key), `${it.key} once`); seen.add(it.key);
      }
      if (it.kind === 'mains') assert.match(weekStart(P.week).slice(5, 7), /^0[23]$/, 'the Main Estimates are tabled in late February or March');
    }
  }
  assert.ok(seen.size >= 3, `supply periods came round (${[...seen].join(', ')})`);
  // allotted days: each on one of the five issues leading the polls when it was drawn; the Official Opposition has most
  const opp = [...papers.values()].flatMap((P) => P.items.filter((it) => it.kind === 'vote' && it.opp).map((it) => ({ ...it, week: P.week })));
  assert.ok(opp.length >= 10, `opposition days (${opp.length})`);
  const ranks = [...papers.values()].length && L.oppDays.map((d) => d.rank);
  for (const r of ranks) assert.ok(r >= 1 && r <= 5, `an allotted day on an issue leading the polls (rank ${r})`);
  // a recorded division in every sitting week of a sitting Parliament, bar the Throne Speech and the 1979 budget week
  for (const P of papers.values()) {
    if (P.week > s.week || !isSitting(g.world, P.week) || P.items.some((it) => it.kind === 'throne') || (P.parl === 31 && P.week === 28)) continue;
    // (a vote of confidence, the estimates in a minority or a motion of non-confidence, stands for the week's business)
    assert.ok(P.items.some((it) => it.kind === 'vote') || s.house.divisions.some((d) => d.week === P.week && d.confidence), `week ${P.week}: a division on the paper`);
  }
  void W;
});

test('the House leader calls a bill the government can carry; one it would lose waits until the votes are there', async () => {
  const g = await game({ seed: 8, settings: { turnWeeks: 2 } });
  await holdTo(g, 24);
  const s = g.state, L = legState(s);
  assert.equal(s.government.party, 'PC');
  assert.ok(s.government.minority, 'the Clark minority');
  // a contested bill (the opposition against it, the Créditistes sitting on their hands) cannot be carried
  const contested = { sponsor: 'government', id: 'T-1', motion: 'Second reading of a contested bill' };
  assert.ok(houseCount(s, contested) < 2, `on party lines the government cannot carry it (${houseCount(s, contested)})`);
  const consensus = { ...contested, lines: { LIB: 'yea', NDP: 'yea', SC: 'yea' } };
  assert.ok(houseCount(s, consensus) > 100, 'a bill every party supports carries');
  // force a contested bill to be due, and nothing else
  for (const b of L.bills) if (b.status === 'active' && ['second', 'third'].includes(b.at)) b.due = 999;
  const b = { no: L.next, id: `C-${L.next}`, parl: L.parl, key: 'test-contested', title: 'the test bill', file: 'Finance', issue: null, support: null, money: false, status: 'active', at: 'second', due: s.week, onPaper: null, held: 0, history: [{ stage: 'first', week: s.week - 2 }], noticed: s.week - 2 };
  L.next++; L.bills.push(b);
  let wk = s.week + 2;
  while (!isSitting(g.world, wk)) wk++;
  delete L.paper[wk];
  const P = drawPaper(s, g.world, wk);
  assert.ok(!P.items.some((it) => it.bill === b.id && it.kind === 'vote'), 'the bill is not called');
  assert.ok(b.held >= 1, 'it is held back');
  // the Créditistes make their Deal: they carry the government's business instead of sitting on their hands
  s.house.deal.SC.terms = ['D-party-status', 'D-excise', 'D-quebec-projects'];
  s.house.deal.SC.score = 75;
  assert.equal(partyLine(s, contested, { party: 'SC' }), 'yea', 'under the Deal the Créditistes vote for the government\'s bills');
  // and the minister amends the bill until the New Democrats can support it: now the votes are there, and it is called
  b.support = { NDP: 'yea' };
  assert.ok(houseCount(s, { ...contested, lines: { NDP: 'yea' } }) >= 2);
  let wk2 = wk + 1;
  while (!isSitting(g.world, wk2)) wk2++;
  delete L.paper[wk2];
  s.house.pendingVotes = s.house.pendingVotes.filter((v) => v.week !== wk2);
  const P2 = drawPaper(s, g.world, wk2);
  const it = P2.items.find((x) => x.bill === b.id && x.kind === 'vote');
  assert.ok(it, 'with the Créditistes the government calls it');
  const v = s.house.pendingVotes.find((x) => x.id === it.vote);
  assert.equal(v.motion, `Second reading of Bill ${b.id}, the test bill`);
  // the vote page shows the bill and the House's arithmetic
  const view = g.view(`vote:${v.id}`);
  assert.equal(view.bill.id, b.id);
  assert.equal(view.bill.stages.find((x) => x.stage === 'first').done, true);
  assert.equal(view.arithmetic.rows.find((r) => r.party === 'SC').line, 'yea', 'the Créditistes carry the government\'s business under the Deal');
  assert.equal(view.arithmetic.rows.find((r) => r.party === 'NDP').line, 'yea', 'the New Democrats support the amended bill');
  assert.equal(view.arithmetic.rows.find((r) => r.party === 'LIB').line, 'nay');
  assert.match(view.arithmetic.verdict, /On party lines the motion carries/);
  assert.match(view.stakes, /principle of the bill/);
});

test('dissolution kills the bills on the Order Paper; the new Parliament numbers its bills from C-2', async () => {
  const g = await game({ seed: 11, settings: { turnWeeks: 2 } });
  await holdTo(g, 25);
  const s = g.state, L = legState(s);
  const before = L.bills.filter((b) => b.parl === 31);
  assert.ok(before.some((b) => b.status === 'active'), 'bills before the House');
  callElection(s, g.world, { cause: 'test', weeks: 6 });
  for (const b of L.bills.filter((x) => x.parl === 31)) assert.ok(['died', 'law', 'defeated'].includes(b.status), `${b.id} ${b.title}: ${b.status}`);
  assert.ok(!Object.keys(L.paper).some((w) => +w > s.week), 'no paper for the weeks of the campaign');
  assert.ok(!s.house.pendingVotes.some((v) => v.week > s.week), 'no division for the weeks of the campaign');
  // the new House
  s.flags.campaign = false; s.electionDue = null; s.parliament = 32; s.lastElectionWeek = s.week;
  let wk = s.week + 1;
  while (!isSitting(g.world, wk)) wk++;
  const P = drawPaper(s, g.world, wk);
  assert.ok(P.items.some((it) => it.kind === 'throne'), 'the Speech from the Throne opens the 32nd Parliament');
  assert.ok(!P.items.some((it) => it.kind === 'vote'), 'no division in the week of the Throne Speech');
  const fresh = L.bills.filter((b) => b.parl === 32).map((b) => b.id);
  assert.deepEqual(fresh, ['C-2', 'C-3'], 'the new Parliament\'s first bills are C-2 and C-3');
  // a bill that died may come back under a new number, never under its old one in the old Parliament's list
  for (const b of L.bills.filter((x) => x.parl === 32)) assert.equal(b.status, 'notice');
});
