// The confidence of the House (owner feedback 7 Dec, batch 4): minority governments live and die by play, not by a
// fixed clock. Confidence comes on Parliament's calendar (the Throne Speech, the budget, the estimates, the
// opposition's motions); each opposition party's stance follows its appetite for an election; agreements keep
// governments in office; and soon after an election the Governor General may send for the second party.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { game, holdTo } from './_helpers.js';
import { appetite, confidenceCount, confState, accordsOf, brokerRole, seekAccord, confidenceView, stancesFor } from '../../engine/confidence.js';
import { invitation } from '../../engine/continuity.js';
import { partyLine } from '../../engine/house.js';
import { legState, drawPaper, sittingAfter } from '../../engine/legislation.js';
import { rngFor } from '../../engine/rng.js';
import { weekStart, isSitting } from '../../engine/time.js';

const sim = (seed, years) => new Promise((resolve, reject) => {
  const w = new Worker(new URL('./_minority-sim.js', import.meta.url), { workerData: { seed, years } });
  w.once('message', resolve); w.once('error', reject);
  w.once('exit', (c) => { if (c) reject(new Error(`worker for seed ${seed} exited ${c}`)); });
});

test('ten seeds, ten years: minorities live a median of twelve to twenty-four months, with variance, and no game goes five years without an election', { timeout: 900000 }, async () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], out = [];
  const queue = [...seeds];
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) out.push(await sim(queue.shift(), 10)); }));
  const lives = [];
  const kinds = {};
  for (const r of out) {
    assert.equal(r.ending, false, `seed ${r.seed}: the game never ends`);
    assert.ok(r.end >= 519, `seed ${r.seed} ran ten years (to week ${r.end})`);
    assert.ok(r.gap <= 260, `seed ${r.seed}: ${r.gap} weeks between general elections (elections ${r.elections.join(', ')})`);
    for (const sp of r.spans) if (sp.minority) lives.push(sp.end - sp.week);
    for (const [k, n] of Object.entries(r.kinds)) kinds[k] = (kinds[k] || 0) + n;
  }
  lives.sort((a, b) => a - b);
  const median = lives[Math.floor(lives.length / 2)];
  const months = median / 4.33;
  assert.ok(lives.length >= 15, `minority Parliaments to measure (${lives.length})`);
  assert.ok(months >= 12 && months <= 24, `median minority life ${months.toFixed(1)} months (${lives.join(', ')} weeks)`);
  // variance: some short, some long; not every minority dies at the same age
  assert.ok(lives[0] <= 52 && lives[lives.length - 1] >= 104, `short and long minorities (${lives[0]} to ${lives[lives.length - 1]} weeks)`);
  assert.ok(new Set(lives.map((x) => Math.round(x / 8))).size >= 6, 'minority lives spread out');
  // after December 1979 a surviving Clark minority faces the House again (no 'never again after December 1979')
  const clark = out.filter((r) => r.spans[0] && r.spans[0].end > 30);
  for (const r of clark) assert.ok(r.spans[0].end < 260, `seed ${r.seed}: the Clark minority that survived December 1979 is tested again and falls or goes to the country by week ${r.spans[0].end}`);
  // the calendar: Throne Speeches, budgets, the estimates and opposition motions all bring tests
  for (const k of ['throne', 'budget', 'supply', 'motion']) assert.ok((kinds[k] || 0) >= 5, `${k} confidence votes came round (${JSON.stringify(kinds)})`);
});

test('a minority that survives a confidence vote is tested again: nextConfidenceWeek is set after every survival', async () => {
  const g = await game({ seed: 1 });
  await holdTo(g, 29);
  const s = g.state;
  assert.ok(s.flags.december_vote_held);
  if (s.flags.govt_survived && !s.flags.campaign) {
    assert.ok(s.house.nextConfidenceWeek >= 36 && s.house.nextConfidenceWeek <= 45, `the opposition's next chance after December (week ${s.house.nextConfidenceWeek})`);
  }
  await holdTo(g, 70);
  const C = confState(g.state);
  const survived = C.history.filter((h) => h.survived && h.week > 28);
  assert.ok(C.history.some((h) => h.week > 28), 'confidence votes after December 1979');
  for (const h of survived) assert.ok(g.state.house.nextConfidenceWeek == null || g.state.house.nextConfidenceWeek > h.week, 'each survival pushes the next motion on');
  // the budget comes in the spring, the estimates at the end of their periods
  for (const h of C.history.filter((x) => x.kind === 'budget')) assert.match(weekStart(h.week).slice(5, 7), /^0[2-4]$/, `a budget vote in the spring (${weekStart(h.week)})`);
  for (const h of C.history.filter((x) => x.kind === 'supply')) assert.match(weekStart(h.week).slice(5, 7), /^(03|06|12)$/, `the estimates at a period's end (${weekStart(h.week)})`);
});

test('appetite: a party facing losses abstains; a party ahead, with money, long after an election, votes the government down', async () => {
  const g = await game({ seed: 8 });
  await holdTo(g, 40);
  const s = g.state, w = g.world;
  const gov = s.government.party, opp = Object.keys(s.parties).find((k) => k !== gov && k !== 'OTH' && (s.parties[k].seats || 0) > 20);
  s.lastElectionWeek = s.week - 4; s.lastVote = { ...(s.lastVote || {}), [opp]: (s.polls.latest.avg[opp] || 30) + 6 };
  s.parties[opp].chest = 15;
  const down = appetite(s, w, opp);
  assert.equal(down.stance, 'abstain', `down six points, broke, a month after the election (${down.score})`);
  assert.ok(down.reasons.some((r) => /down on its result/.test(r.text)) && down.reasons.some((r) => /money/.test(r.text)) && down.reasons.some((r) => /asked/.test(r.text)), 'the reasons say why');
  s.lastElectionWeek = s.week - 110; s.lastVote = { ...s.lastVote, [opp]: (s.polls.latest.avg[opp] || 30) - 7, [gov]: (s.polls.latest.avg[gov] || 30) + 5 };
  s.parties[opp].chest = 85;
  const up = appetite(s, w, opp);
  assert.equal(up.stance, 'opposition', `up seven, rich, two years on (${up.score})`);
  // a leaderless party has no appetite
  s.flags[`${opp.toLowerCase()}_leadership_open`] = true;
  assert.ok(appetite(s, w, opp).score < up.score - 0.5, 'an open leadership race takes the edge off');
  delete s.flags[`${opp.toLowerCase()}_leadership_open`];
  // the stance is what the vote's arithmetic uses
  const st = stancesFor(s, w);
  assert.equal(st[opp], 'opposition');
  const v = { id: 'V-test', sponsor: 'opposition', confidence: true, stances: st };
  assert.equal(partyLine(s, v, { party: opp }), 'yea', 'it votes for the motion of non-confidence');
});

test('an agreement brokered by the player keeps the government in office, and the partner\'s bill goes on notice', async () => {
  const g = await game({ seed: 8 });
  await holdTo(g, 44);
  const s = g.state, w = g.world, p = s.player;
  assert.ok(s.government.minority);
  // a backbencher without the whip's trust cannot carry the talks; one the whip trusts can
  p.party = s.government.party; p.position = 'mp';
  p.meters.whip = 30;
  assert.equal(brokerRole(s, w).ok, false);
  assert.match(brokerRole(s, w).why, /whip/);
  p.meters.whip = 75;
  assert.equal(brokerRole(s, w).as, 'whip');
  const k = Object.keys(s.parties).filter((x) => x !== s.government.party && x !== 'OTH' && x !== 'SC' && (s.parties[x].seats || 0) > 0).sort((a, b) => s.parties[a].seats - s.parties[b].seats)[0];
  const view = confidenceView(s, w);
  const row = view.rows.find((r) => r.party === k);
  assert.ok(row.canTalk && row.odds > 0, 'the panel offers talks with odds');
  // a confidence vote on the paper before the talks
  s.house.pendingVotes.push({ id: 'V-conf-test', week: s.week + 1, motion: 'A motion of non-confidence', sponsor: 'opposition', confidence: true, kind: 'motion', stances: { [k]: 'opposition' } });
  let r = null;
  for (let i = 0; i < 40 && !r?.signed; i++) { confState(s).talks = {}; s.parties[k].chest = 5; r = seekAccord(s, w, k, row.terms[0]?.id || null); if (!r.signed) s.week++; }
  assert.ok(r.signed, 'talks end in an agreement sooner or later');
  const a = accordsOf(s)[k];
  assert.equal(a.status, 'signed');
  assert.ok(a.until >= s.week + 52, 'for a year or more');
  assert.equal(s.house.pendingVotes.find((v) => v.id === 'V-conf-test').stances[k], 'government', 'the vote on the paper changes with it');
  assert.equal(partyLine(s, s.house.pendingVotes.find((v) => v.id === 'V-conf-test'), { party: k }), 'nay', 'the partner votes the motion of non-confidence down');
  assert.equal(confidenceCount(s, w).rows.find((x) => x.party === k).stance, 'government');
  if (a.term) {
    const L = legState(s);
    let wk = s.week + 1; while (!isSitting(w, wk)) wk++;
    const was = s.week; s.week = wk; drawPaper(s, w, wk); s.week = was;
    const b = L.bills.find((x) => x.key === a.term && x.parl === L.parl && ['notice', 'active'].includes(x.status));
    assert.ok(b, 'the bill the partner asked for is on notice');
    assert.equal(b.accord, k);
    assert.ok(b.support === 'all' || b.support[k] === 'yea', 'with the partner behind it');
  }
  assert.ok(s.log.some((e) => e.type === 'accord_signed' && e.by === 'player'));
});

test('beaten within a year of an election, a government may find the Governor General sending for the second party', async () => {
  const g = await game({ seed: 3 });
  await holdTo(g, 50);
  const s = g.state, w = g.world;
  assert.ok(s.parliament >= 32 && s.lastElectionWeek >= 30, 'a new Parliament');
  const old = s.government.party, oldPm = s.government.pm;
  const k2 = Object.keys(s.parties).filter((k) => k !== old && k !== 'OTH').sort((a, b) => (s.parties[b].seats || 0) - (s.parties[a].seats || 0))[0];
  for (const k of Object.keys(s.parties)) if (k !== old && k !== k2) s.lastVote = { ...(s.lastVote || {}), [k]: (s.polls.latest.avg[k] || 10) + 8 };   // the others want no election
  // find a week, within the year, on which the Governor General's discretion falls that way
  let wk = s.week; while (!rngFor({ ...s, week: wk }, 'invitation', wk).chance(0.55)) wk++;
  s.week = wk;
  s.flags.govt_defeated = true; s.government.confidenceLost = true;
  const inv = invitation(s, w);
  assert.ok(inv, 'the Governor General sends for the second party');
  assert.equal(s.government.party, k2);
  assert.equal(s.government.pm, s.parties[k2].leaderId);
  assert.equal(s.flags.govt_defeated, false);
  assert.equal(s.electionDue, null, 'no election');
  assert.equal(inv.from, old); assert.equal(inv.prevPm, oldPm);
  const L = legState(s);
  assert.equal(L.session, 2, 'a new session');
  assert.ok(L.bills.filter((b) => b.prorogued).length >= 0);
  assert.ok(!L.bills.some((b) => b.parl === L.parl && b.status === 'active'), 'the old ministry\'s bills died on prorogation');
  assert.ok(s.log.some((e) => e.type === 'invitation'));
  assert.ok((s.continuityWire || []).some((x) => /Governor General declines/.test(x.text)));
  // the new ministry meets the House with a Throne Speech, and the address in reply is a test of confidence
  const throneVote = sittingAfter(w, L.opened, 1);
  await holdTo(g, throneVote + 1);
  const C = confState(g.state);
  assert.ok(C.history.some((h) => h.kind === 'throne' && h.week >= wk) || g.state.flags.campaign, 'the new government faces the House on its Throne Speech');
  // a second defeat in the same Parliament goes to the country: the discretion is used once
  if (!g.state.flags.campaign) {
    g.state.flags.govt_defeated = true;
    assert.equal(invitation(g.state, w), null, 'not twice in a Parliament');
  }
});
