// Batch 8: a game of its own for each position. The staffer's and the organiser's own work every turn, for a named
// principal whose regard moves; the running files (a union's contract to a strike vote and a settlement in the feed,
// employers that match the sector); a quick-built mayor's council that persists and fights a municipal election.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, ARCH } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { blankLife } from '../../engine/life.js';
import { regard } from '../../engine/npc.js';
import { UNION_SECTORS } from '../../engine/posfiles.js';

/** A game in a position outside the House, built with the builder's answers (life) the way the Builder makes them. */
export async function built(position, life = {}, extra = {}, seed = 9) {
  const world = await getWorld();
  const base = applyArchetype(world, ARCH);
  const choices = { ...base, position, ridingId: null, ridingDeferred: true, name: 'Morley Hatfield', life: { ...blankLife(seed), styled: 'mr', born: 1938, homeProv: 'ON', hometown: 'Kingston', ...life }, record: [], ...extra };
  const g = await newGame(world, choices, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

for (const [position, job] of [['staffer', 'leader'], ['organiser', 'province']]) {
  test(`${position}: own work open every turn, done for a named principal whose regard moves`, async () => {
    const g = await built(position, { job });
    const pr0 = g.office().files.principal;
    assert.ok(pr0?.id && pr0.name, `${position}: a named principal`);
    if (position === 'staffer') assert.equal(pr0.id, g.state.parties[g.state.player.party].leaderId, 'the leader\'s office works for the leader');
    const start = regard(g.state, g.world, pr0.id);
    let moved = false;
    for (let turn = 0; turn < 8; turn++) {
      const work = g.office().work;
      const open = work.filter((w) => w.available !== false);
      assert.ok(open.length >= 2, `${position}, week ${g.week}: own work is open (${work.map((w) => `${w.id}:${w.why || 'ok'}`).join(', ')})`);
      for (const w of open) assert.ok(w.options?.length >= 2 && w.options.every((o) => o.label && o.preview), `${position}: ${w.id} offers choices with previews`);
      const w = open[turn % open.length];
      const r = g.doWork(w.id, { option: w.options[turn % w.options.length].id });
      assert.equal(r.ok, true, `${position}: ${w.id}: ${r.error}`);
      assert.ok(r.text.length > 80, 'the work is told');
      if (Math.abs(regard(g.state, g.world, pr0.id) - start) > 0.5) moved = true;
      await g.endWeek(); g.nextWeek();
    }
    assert.ok(moved, `${position}: the principal's regard moved`);
    const bar = g.view('career');
    void bar;
    assert.ok(g.state.player.patrons?.[position === 'staffer' ? 'principal' : 'director'] != null, 'the principal\'s bar is kept');
  });
}

test('a union contract goes to a strike vote and settles across turns, in the feed; the employers fit the sector', async () => {
  const g = await built('union', { job: 'auto' });
  const autos = new Set(UNION_SECTORS.auto.employers.map(([, e]) => e));
  assert.equal(g.state.player.work.sector, 'auto');
  assert.ok(autos.has(g.state.player.work.employer), `the builder's employer is an auto maker (${g.state.player.work.employer})`);
  const files = g.office().files;
  assert.ok(files.locals.length >= 2 && files.locals.every((l) => autos.has(l.employer)), `every local's employer is an auto maker: ${files.locals.map((l) => l.employer).join(', ')}`);
  const bargain = () => g.office().work.find((w) => w.id === 'union_bargain');
  const local = () => g.office().files.locals.find((l) => l.employer === files.locals[0].employer && l.no === files.locals[0].no);
  assert.equal(local().status, 'bargaining');
  const prev = bargain().options.map((o) => o.id);
  assert.deepEqual(prev, ['hold', 'vote', 'settle']);
  assert.equal(g.doWork('union_bargain', { option: 'vote' }).ok, true);
  assert.equal(local().status, 'vote');
  await g.endWeek(); g.nextWeek();
  const v = local();
  assert.ok(v.vote && v.vote.yes > 0, 'the ballots were counted the next week');
  const wired = (week) => (g.state.press.feed[week]?.wire || []).map((x) => x.text).join(' | ');
  let feedAll = '';
  if (v.status === 'mandate') {
    assert.equal(g.doWork('union_bargain', { option: 'strike' }).ok, true);
    assert.equal(local().status, 'strike');
    for (let i = 0; i < 10 && local().status === 'strike'; i++) { await g.endWeek(); feedAll += ` ${wired(g.week)}`; g.nextWeek(); }
  } else {
    assert.equal(g.doWork('union_bargain', { option: 'settle' }).ok, true);
    await g.endWeek(); feedAll += ` ${wired(g.week)}`; g.nextWeek();
  }
  assert.equal(local().status, 'settled', 'the contract is settled');
  await g.endWeek(); g.nextWeek();
  assert.ok(local().settled.at > 0);
  const all = Object.keys(g.state.press.feed).map((w) => wired(+w)).join(' | ');
  assert.match(all, new RegExp(`strike vote|votes \\d+ per cent`), 'the strike vote is in the papers');
  assert.match(all, /settle/i, 'the settlement is in the papers');
  assert.ok(all.includes(files.locals[0].employer), 'the employer is named in the feed');
  void feedAll;
});

test('the builder\'s answers become p.work: a business leader\'s company, a staffer\'s principal by the job answer', async () => {
  const b = await built('business', { job: 'oil' });
  assert.equal(b.state.player.work.sector, 'oil');
  assert.match(b.state.player.work.company, /Resources Limited$/);
  assert.match(b.office().files.trade.title, /oil/);
  const st = await built('staffer', { job: 'hq' });
  assert.match(st.state.player.work.employer, /headquarters/);
  assert.equal(st.office().files.principal.title, 'the national director');
});

test('the builder\'s answers reach the cards and the lobbyists: employer, company and principal by name', async () => {
  const { fillWork } = await import('../../engine/posfiles.js');
  const { newApproach } = await import('../../engine/lobby.js');
  const { rngFrom } = await import('../../engine/rng.js');
  const u = await built('union', { job: 'steel' });
  const text = fillWork(u.state, u.world, g0(u, 'pcard_wildcat').text);
  assert.ok(!/\{/.test(text), 'no placeholder is left');
  assert.ok(UNION_SECTORS.steel.employers.some(([, e]) => text.includes(e)), `a steel employer is named: ${text}`);
  const st = await built('staffer', { job: 'leader' });
  assert.ok(fillWork(st.state, st.world, g0(st, 'pcard_gaffe').text).startsWith(st.state.player.work.principalName));
  // A lobbyist's approach to a business leader can name the leader's own company.
  const b = await built('business', { job: 'food' });
  const asks = [];
  for (let i = 0; i < 60; i++) { b.state.player.office.lobby = { asks: [], ledger: [] }; const a = newApproach(b.state, b.world, rngFrom(i, 'lob')); if (a) asks.push(a.ask); }
  assert.ok(asks.some((a) => a.includes(b.state.player.work.company)), `an ask names ${b.state.player.work.company}`);
});
function g0(g, id) { return g.world.cardById[id]; }

test('a quick-built mayor has a named council that persists between turns and fights a municipal election', async () => {
  const g = await built('mayor', {}, { presentPlace: 'Peterborough' });
  const p = () => g.state.player;
  assert.ok(p().present, 'a mayor always has a present office');
  assert.equal(p().present.place, 'Peterborough', 'the place asked for in step 1');
  const council0 = g.office().files.council.map((m) => m.name);
  assert.ok(council0.length >= 5 && council0.every((n) => /\w+ \w+/.test(n)), 'named councillors');
  const W = g.office().work.find((w) => w.id === 'mayor_council');
  assert.ok(W?.options?.length >= 2);
  assert.equal(g.doWork('mayor_council', { option: W.options[0].id }).ok, true);
  const minutes = g.office().files.minutes.length;
  assert.ok(minutes >= 1, 'council has minutes');
  await g.endWeek(); g.nextWeek();
  assert.deepEqual(g.office().files.council.map((m) => m.name), council0, 'the same council the next week');
  // bring polling day near and fight the election as a live scene
  g.state.player.files.civic.dueWeek = g.week + 3;
  let acted = 0;
  for (let i = 0; i < 6 && !(g.state.player.files.civic.held || []).length; i++) {
    const sc = g.live('civic');
    assert.ok(sc && sc.kind === 'campaign', `week ${g.week}: the campaign is on (${sc?.kind})`);
    assert.ok(g.live('now').some((x) => x.id === 'civic' && x.href === '#civic'), 'on the list of what is on');
    for (const a of sc.actions.filter((x) => !x.done)) if (g.liveAct('civic', a.id).ok) acted++;
    await g.endWeek(); g.nextWeek();
  }
  const held = g.state.player.files.civic.held;
  assert.equal(held.length, 1, 'the election was held once');
  assert.ok(acted >= 3, 'the player campaigned');
  const night = g.live('civic');
  assert.equal(night.kind, 'night');
  await g.endWeek(); g.nextWeek();
  assert.ok(night.council.length === council0.length && night.council.some((m) => council0.includes(m.name)), 'the council after the vote, most of it returned');
  const all = Object.values(g.state.press.feed).flatMap((f) => (f.wire || []).map((x) => x.text)).join(' | ');
  assert.match(all, /mayor of Peterborough with [\d.]+ per cent/, 'the result is in the papers');
  assert.ok(!/returned as/.test(all), 'no second, record-side election');
});
