// The institutions around politics (owner feedback 7 Dec): the Bank of Canada, the Supreme Court, Uplands, Rideau
// Hall, the Privy Council Office and Treasury Board, Elections Canada, the Auditor General, the National Press Club,
// the Canadian Labour Congress, the Business Council and the Government Conference Centre. Each is a real place with
// a reference post, the week's threads and things to do that cost hours and move the game; what a position sees and
// can do fits the position; nothing is booked for the player; the game master is told where each stands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { POSITIONS } from '../../engine/creation.js';
import { INSTITUTIONS, institutionLines, institutionTopics, instShown } from '../../engine/institutions.js';
import { inst } from '../../engine/instcore.js';
import { freeHours } from '../../engine/conversations.js';
import { runHandsOff } from '../../engine/econ.js';
import { issueLive } from '../../engine/issues.js';
import { createMockGM } from '../../engine/gm.js';

const BAD = /undefined|NaN|\[object|\bnull\b|\{[a-z]+\}/;
const textOf = (v) => v.threads.flatMap((t) => [t.title, ...t.posts.flatMap((p) => p.paras)]).join('\n');
async function as(position, seed = 5) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const extra = position === 'mp' ? {} : position === 'candidate' ? { position } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...extra }, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

test('eleven institutions, each a place with an address, a plain-language label and words a search can find', () => {
  assert.ok(INSTITUTIONS.length >= 7, 'the three the owner named and at least four more');
  for (const id of ['bank', 'court', 'airport']) assert.ok(INSTITUTIONS.some((b) => b.id === id));
  for (const b of INSTITUTIONS) { assert.ok(b.name && b.plain && b.where && b.words && b.prefix, b.id); assert.equal(typeof b.show, 'function'); }
});

for (const position of Object.keys(POSITIONS)) {
  test(`${position}: every room open to the position has a reference post with a figure, weekly threads by named people, and at least two things to do that cost hours`, async () => {
    const g = await as(position);
    for (let i = 0; i < 2; i++) { await g.endWeek(); g.nextWeek(); }
    const s = g.state;
    let rooms = 0;
    for (const b of INSTITUTIONS) {
      if (!instShown(s, g.world, b.id)) { assert.equal(g.institution(b.id), null, `${b.id} is closed to a ${position}`); assert.equal(g.institutionAct(b.id, 'act', 'x').ok, false); continue; }
      rooms++;
      const v = g.institution(b.id);
      assert.ok(v.threads[0].sticky && v.threads[0].posts[0].fig?.kind, `${b.id}: a reference post with a figure at the top`);
      assert.ok(v.threads.length >= 2, `${b.id}: the week's threads`);
      assert.ok(v.threads.every((t) => t.id.startsWith(`${b.prefix}-`) && t.title.length > 8 && t.posts.length && t.posts.every((p) => (p.by?.id || p.by?.name) && p.paras.every((x) => x && x.length > 10))), `${b.id}: every post is signed and says something`);
      assert.doesNotMatch(textOf(v), BAD, `${b.id}: clean text`);
      if (b.id === 'airport') { assert.ok(v.trips.some((t) => t.status === 'open' && t.hours >= 10), 'a flight is open every week'); continue; }
      assert.ok(v.actions.length >= 2, `${b.id}: at least two things a ${position} can do`);
      assert.ok(v.actions.every((a) => a.hours >= 1 && a.label && a.note && a.note.length > 10), `${b.id}: each costs hours and says what it will do`);
      assert.ok(v.actions.some((a) => !a.why), `${b.id}: something can be done this week`);
    }
    assert.ok(rooms >= 8, `${position} has rooms to walk into`);
    // do one thing in each room: the hours leave the week, numbers move through the ledger, and the turn report tells it
    let done = 0;
    for (const b of INSTITUTIONS.filter((x) => x.id !== 'airport' && instShown(s, g.world, x.id))) {
      const a = g.institution(b.id).actions.find((x) => !x.why);
      if (!a || a.hours > freeHours(s)) continue;
      const before = freeHours(s);
      const r = g.institutionAct(b.id, 'act', a.id, a.opts?.[0]?.id);
      assert.equal(r.ok, true, `${b.id} ${a.id}: ${r.error}`);
      assert.equal(Math.round((before - freeHours(s)) * 10) / 10, a.hours, `${a.id} costs its hours`);
      assert.ok(r.text.length > 120 && !BAD.test(r.text), `${a.id} is told in full`);
      assert.equal(g.institutionAct(b.id, 'act', a.id, a.opts?.[0]?.id).ok, false, 'once a week');
      done++;
    }
    assert.ok(done >= 5);
    const wrap = await g.endWeek();
    assert.ok(wrap.work.filter((x) => x.narration).length >= done, 'each act is in the turn report');
    assert.ok(Array.isArray(wrap.institutions));
    assert.doesNotThrow(() => g.invariants());
  });
}

test('ministers\' rooms stay ministers-only; a Prime Minister gets the Prime Minister\'s things to do', async () => {
  const g = await as('mp');
  assert.equal(instShown(g.state, g.world, 'treasury'), false);
  assert.equal(instShown(g.state, g.world, 'clc'), false, 'a Conservative backbencher is not in the Labour Congress\'s room');
  g.state.government.pm = g.state.player.id;
  assert.equal(instShown(g.state, g.world, 'treasury'), true);
  assert.deepEqual(g.institution('bank').actions.map((a) => a.id).slice(0, 2), ['bank_consult', 'bank_lean']);
  assert.ok(g.institution('rideau').actions.some((a) => a.id === 'gg_audience' && a.opts.some((o) => o.id === 'dissolve')));
  assert.ok(g.institution('fmc').actions.some((a) => a.id === 'fmc_call'));
  assert.ok(g.institution('treasury').actions.length >= 3);
});

test('the Bank of Canada: Thursday\'s rate is the economy\'s own, and leaning on the Governor moves the economy', async () => {
  const g = await as('mp');
  const s = g.state;
  const h = inst(s).bank.hist.slice(-1)[0];
  assert.equal(h.week, 1);
  assert.equal(h.rate, Math.round(s.economy.weekly.bankRate * 4) / 4, 'the announced rate is the model\'s, in quarter points');
  assert.match(textOf(g.institution('bank')), /Gerald Bouey|Governor/);
  const base = runHandsOff(8).map((x) => x.i);
  s.government.pm = s.player.id;
  const before = s.economy.weekly;
  const r = g.institutionAct('bank', 'act', 'bank_lean', 'directive');
  assert.equal(r.ok, true);
  assert.ok(s.economy.weekly.bankRate <= before.bankRate - 0.99, 'the directive is felt at once');
  assert.ok(s.economy.weekly.cad < before.cad, 'and the dollar pays');
  assert.notEqual(inst(s).bank.governor.name, 'Gerald Bouey', 'the Governor resigns');
  assert.ok(!g.institution('bank').actions.find((a) => a.id === 'bank_lean').opts.some((o) => o.id === 'directive'), 'a directive is issued once');
  assert.ok(g.state.polls.drivers.some((d) => d.source === 'bank' && d.amount < 0), 'the government pays in the polls');
  for (let i = 0; i < 8; i++) { await g.endWeek(); g.nextWeek(); }
  const E = g.state.economy;
  assert.ok(E.q >= 2 && E.series.slice(-1)[0].i < base[E.q] - 0.3, 'the next quarter carries it');
  assert.deepEqual(runHandsOff(8).map((x) => x.i), base, 'the hands-off economy is untouched');
});

test('the Supreme Court: the docket is made of live files, rulings settle them, and appointments are chosen or pressed for', async () => {
  const g = await as('mp', 9);
  const w = g.world;
  for (let i = 0; i < 26 && !g.state.ending; i++) { await g.endWeek(); if (g.state.ending) break; g.nextWeek(); }
  const s = g.state;
  const c = inst(s).court;
  assert.ok(c.docket.length >= 2, 'questions have reached the Court');
  for (const k of c.docket) assert.ok((w.issues || []).some((i) => i.id === k.issueId), 'every case comes from one of the game\'s files');
  const decided = c.docket.filter((k) => k.status === 'decided');
  assert.ok(decided.length >= 1, 'and some have been decided');
  for (const k of decided) { assert.equal(k.split[0] + k.split[1], k.split[0] + k.split[1]); assert.ok(k.split[0] > k.split[1] || k.side === 'prov'); assert.equal(c.law[k.issueId].text, k.law); }
  assert.ok(s.canon.some((x) => /Supreme Court ruled/.test(x.fact)), 'a ruling is a fact of this world from then on');
  assert.ok(institutionLines(s, w).some((l) => /^Supreme Court/.test(l)));
  // a vacancy has arisen by now (one judge gives notice in the first twenty weeks) and, unless the player chooses, the cabinet fills it
  assert.ok(c.appointed.length + c.vacancies.length >= 1);
  // a Prime Minister who plays chooses among named candidates, and the choice sits
  s.government.pm = s.player.id;
  const j = c.bench.find((x) => !x.cj);
  c.bench = c.bench.filter((x) => x !== j);
  c.vacancies.push({ id: 'vt', seat: j.seat, from: j.name, cause: 'notice', week: s.week, shortlist: [{ id: 'cand_t_0', name: 'Ruth Abernathy', gender: 'f', from: 'the Ontario Court of Appeal', age: 58, school: 'libertarian', lean: 0.2, note: 'Ruth Abernathy, of the Ontario Court of Appeal: a civil libertarian.' }, { id: 'cand_t_1', name: 'Gordon Pettifer', gender: 'm', from: 'the Toronto bar', age: 60, school: 'centralist', lean: 0.7, note: 'Gordon Pettifer, of the Toronto bar: a centralist.' }], press: {}, decideBy: s.week + 8 });
  const a = g.institution('court').actions.find((x) => x.id === 'court_appoint');
  assert.ok(a && !a.why && a.opts.some((o) => o.label === 'Ruth Abernathy'));
  for (const v of [...c.vacancies]) if (v.id !== 'vt') c.vacancies.splice(c.vacancies.indexOf(v), 1);
  const r = g.institutionAct('court', 'act', 'court_appoint', 'cand_t_0');
  assert.equal(r.ok, true, r.error);
  assert.ok(c.bench.some((x) => x.name === 'Ruth Abernathy'));
  assert.match(r.text, /Ruth Abernathy/);
});

test('the Court never hears a case whose file is not live in this game', async () => {
  const g = await as('mp', 3);
  for (let i = 0; i < 14; i++) { await g.endWeek(); g.nextWeek(); }
  const s = g.state;
  for (const k of inst(s).court.docket) { const iss = g.world.issues.find((i) => i.id === k.issueId); assert.ok(!iss.live || iss.live <= s.date, `${k.issueId} had arisen`); if (k.filedWeek === s.week) assert.ok(issueLive(s, iss)); }
  assert.ok(!inst(s).court.docket.some((k) => ['constitution', 'gas_tax', 'medicare', 'crow_rate'].includes(k.issueId)), 'nothing from years that have not come or events that have not happened');
});

test('Uplands: the game books no trip; a trip takes its flying time and its days out of the week and is played in two choices', async () => {
  const g = await as('mp');
  for (let i = 0; i < 3; i++) { await g.endWeek(); g.nextWeek(); }
  let s = g.state;
  assert.ok(!inst(s).airport?.went, 'three turns, and nobody was sent anywhere');
  const v = g.institution('airport');
  const t = v.trips.find((x) => x.status === 'open');
  assert.equal(t.hours, t.fly + t.ground);
  const before = freeHours(s);
  const go = g.institutionAct('airport', 'trip-go', t.key);
  assert.equal(go.ok, true, go.error);
  assert.equal(before - freeHours(s), t.hours, 'the whole trip comes out of the week');
  assert.equal(g.institutionAct('airport', 'trip-go', t.key).ok, false, 'one trip a week');
  let step = go.trip.step, n = 0;
  while (step) { assert.equal(step.opts.length, 3); assert.ok(step.opts.every((o) => o.label && o.note)); const r = g.institutionAct('airport', 'trip-pick', step.opts[n % 3].id); assert.equal(r.ok, true); step = r.trip?.step || null; n++; }
  assert.equal(n, 2);
  const told = s.player.office.work.find((x) => x.board === 'airport');
  assert.match(told.narration, /Uplands/); assert.match(told.narration, /What moved|Nothing moved/);
  assert.ok(s.live.log.some((e) => e.kind === 'airport' && /went abroad/.test(e.what)), 'the game master is told');
  const wrap = await g.endWeek();
  assert.ok(wrap.work.some((x) => /Washington|Capitol/.test(x.label)));
  // arrivals: a visitor can be met for two hours
  g.nextWeek();
  s = g.state;
  const arr = g.institution('airport').threads.find((x) => x.arrivals);
  assert.ok(arr.arrivals.length >= 1);
  const m = g.institutionAct('airport', 'meet', arr.arrivals[0].id);
  assert.equal(m.ok, true, m.error);
  // a too-full week cannot take a trip
  s.player.hours.cardHours = 105;
  const t2 = g.institution('airport').trips.find((x) => x.status === 'open');
  assert.match(g.institutionAct('airport', 'trip-go', t2.key).error, /free hours/);
});

test('every position has somewhere abroad to go across a year, and reporters get foreign assignments', async () => {
  for (const position of Object.keys(POSITIONS)) {
    const g = await as(position, 2);
    const s = g.state;
    const seen = new Set();
    const { weekStart } = await import('../../engine/time.js');
    for (let wk = 1; wk <= 56; wk++) { s.week = wk; s.date = weekStart(wk); for (const t of g.institution('airport').trips) seen.add(t.id); }
    assert.ok(seen.has('washington'));
    assert.ok(seen.size >= 3, `${position}: ${[...seen].join(', ')}`);
    if (position === 'media') assert.ok(seen.has('assign'));
    if (position === 'union') assert.ok(seen.has('ilo') || seen.has('intl'));
  }
});

test('the institutions make news: the game master is told what they did, and the desk writes the posts on their boards', async () => {
  const g = await game({ seed: 2 });
  const seen = [];
  g.gm = { async call(kind, payload, o) { if (kind === 'world_turn') seen.push(payload); return createMockGM({ world: g.world }).call(kind, payload, o); }, status: () => ({ mode: 'mock' }) };
  let told = 0;
  for (let i = 0; i < 5; i++) {
    await g.endWeek();
    const facts = seen.slice(-1)[0].ctx.world?.facts || [];
    assert.ok(facts.length <= 4 && facts.every((l) => l.length <= 400));
    const news = (g.state.lastWrap.institutions || []).map((x) => x.text);
    if (news.length) { assert.ok(news.slice(-4).some((t) => facts.some((f) => t.startsWith(f.slice(0, 80)))), 'what they did this turn'); told++; }
    g.nextWeek();
  }
  assert.ok(told >= 1);
  const posts = [1, 2, 3].flatMap((w) => g.state.press.forum[w] || []).filter((x) => x.board === 'bank');
  assert.ok(posts.length >= 1 && posts.every((x) => x.text && x.text.length > 60) && posts.some((x) => /Bank Rate/.test(x.text)), 'the desk writes them');
  assert.ok(Object.values(g.state.press.forum).flat().some((x) => INSTITUTIONS.some((b) => b.id === x.board)));
  assert.ok(institutionTopics(g.state, g.world).length >= 1);
});

test('a save from before the institutions loads and simply starts keeping them', async () => {
  const g = await as('mp');
  delete g.state.inst;
  assert.doesNotThrow(() => g.institution('bank'));
  assert.ok(g.state.inst.bank.hist.length >= 1);
  assert.equal(g.institutionAct('bank', 'act', 'bank_home').ok, true);
  await g.endWeek(); g.nextWeek();
  assert.ok(inst(g.state).court && inst(g.state).rideau);
});
