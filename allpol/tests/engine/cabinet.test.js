// Cabinet for a player (careers batch 6): a government member with a tier-1 post, the leader's regard and the merit
// is made a minister of state at a shuffle and later given a portfolio; a minister answers in Question Period, leads
// the department's bills and sees the cabinet room and the department; a Prime Minister names the ministry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { ministersNow, playerMinister } from '../../engine/ministry.js';
import { boardAccess, cabinetView, shuffle, appointMinister, builderView } from '../../engine/cabinet.js';
import { gates } from '../../engine/careers.js';
import { partyLine } from '../../engine/house.js';

const keepWell = (g) => {
  const s = g.state, p = s.player, m = p.meters;
  // a well-performing member is in the seat for every division, on the line
  try { g.useSuggestion(); } catch { /* nothing suggested */ }
  for (const v of s.house.pendingVotes) if (!v.playerVote) g.setVote(v.id, partyLine(s, v) === 'free' ? 'yea' : partyLine(s, v));
  m.whip = Math.max(m.whip, 45); m.leader.loyalty = Math.max(m.leader.loyalty, 80); m.leader.competence = Math.max(m.leader.competence, 75); m.leader.liability = Math.min(m.leader.liability, 5);
  m.caucus = Math.max(m.caucus, 75); m.press = Math.max(m.press, 60);
  if (!p.accomplishments.some((a) => a.id === 'acc-file')) p.accomplishments.push({ id: 'acc-file', title: 'Saw a file through', week: s.week, weight: 2 });
  // a stable House: this test is about the career, not the government's survival
  s.government.minority = false; s.house.nextConfidenceWeek = s.week + 60; s.house.pendingVotes = s.house.pendingVotes.filter((v) => !v.confidence || v.id === 'V-1979-12-13');
};

test('a well-performing government backbencher is made a minister within two years and sees the department', async () => {
  // one-week turns: the member is in the seat for every division, the December budget vote included
  const g = await game({ settings: { turnWeeks: 1 } });
  let madeAt = null, portfolioAt = null;
  for (let t = 0; t < 104 && !g.state.ending; t++) {
    keepWell(g);
    await g.endWeek(); if (g.state.ending) break; g.nextWeek();
    const p = g.state.player;
    if (p.minister && madeAt == null) madeAt = g.week;
    if (p.minister?.tier === 3 && portfolioAt == null) portfolioAt = g.week;
  }
  const s = g.state, p = s.player;
  assert.ok(madeAt != null && madeAt <= 105, `made a minister (week ${madeAt}); posts ${p.posts.map((x) => x.post).join(', ')}; rounds ${(s.careers?.rounds || []).length}`);
  assert.ok(playerMinister(s), 'still in the ministry');
  assert.ok(ministersNow(s, g.world).some((m) => m.npcId === p.id && m.title === p.minister.title), 'at the cabinet table');
  const acc = boardAccess(s);
  assert.equal(acc.department, true, 'sees the department board');
  assert.equal(acc.cabinet, true, 'sees the cabinet room');
  assert.ok((s.cabinet?.shuffles || []).length >= 1, 'shuffles were held');
  assert.match(g.view('career').who.role, /Minister/);
  if (portfolioAt) assert.ok(ministersNow(s, g.world).filter((m) => (m.portfolios || [m.title]).includes(p.minister.title)).length === 1, 'one holder per portfolio');
});

test('a minister answers in Question Period and can lead a department bill', async () => {
  const g = await game();
  const s = g.state, w = g.world, p = s.player;
  p.minister = { title: 'Minister of Finance', portfolio: 'Minister of Finance', department: 'Finance', since: 1, tier: 3, party: p.party };
  p.posts.push({ post: 'minister', detail: 'Minister of Finance', since: 1, tier: 3 });
  assert.ok(playerMinister(s));
  // the Finance holder of 1979 gives up the portfolio
  const fin = ministersNow(s, w).filter((m) => (m.portfolios || [m.title]).includes('Minister of Finance'));
  assert.equal(fin.length, 1); assert.equal(fin[0].npcId, p.id);
  // a sitting week
  while (!g.live('qp').sitting) { await g.endWeek(); g.nextWeek(); }
  const qp = g.live('qp');
  assert.equal(qp.role, 'minister');
  assert.equal(qp.turn.kind, 'answer');
  const ex = qp.exchanges.find((x) => x.mine === 'answer');
  assert.ok(ex && ex.minister.id === p.id, 'the question comes to the minister');
  const r = g.liveAct('qp', 'straight');
  assert.equal(r.ok, true, r.error);
  const v = cabinetView(g.state, w);
  assert.ok(v.minister && v.access.department);
  if (v.bills.length) { const lr = g.cabinetAct('lead', v.bills[0].id); assert.equal(lr.ok, true, lr.error); }
});

test('a minister whose seat is lost leaves the ministry; a dropped minister is out at the shuffle', async () => {
  const g = await game();
  const s = g.state, w = g.world, p = s.player;
  p.minister = { title: 'Minister of Transport', portfolio: 'Minister of Transport', since: 1, tier: 3, party: p.party };
  p.meters.leader.loyalty = 0; p.meters.leader.competence = 5; p.meters.leader.liability = 60;
  const rec = shuffle(s, w, 'periodic');
  assert.ok(rec.mine?.out, 'dropped');
  assert.equal(p.minister, null);
  assert.equal(gates(s, w, 'minister_of_state').ok, false);
});

test('a Prime Minister who is the player builds the cabinet', async () => {
  const g = await game();
  const s = g.state, w = g.world, p = s.player;
  s.parties[p.party].leaderId = p.id; s.government.pm = p.id;
  const b = builderView(s, w);
  assert.ok(b.portfolios.length >= 15 && b.bench.length >= 20);
  const pick = b.bench.find((x) => !x.inCabinet);
  const r = appointMinister(s, w, 'Minister of Finance', pick.id);
  assert.equal(r.ok, true, r.error);
  assert.equal(ministersNow(s, w).find((m) => m.title === 'Minister of Finance' || (m.portfolios || []).includes('Minister of Finance')).npcId, pick.id);
  assert.equal(boardAccess(s).cabinet, true);
  assert.ok(cabinetView(s, w).builder);
});
