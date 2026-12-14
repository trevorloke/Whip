// Policy conventions (owner, 7 Dec): every party meets every two years on its own calendar and in a city that bid
// for it; three days of resolutions, the leader's speech, and the delegates' secret ballot on the leader. At 50 per
// cent or less a leader is out; under 70 a leader is likely to resign; at 70 or more a leader is safe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { callElection, openRace, activeRace, tickRaces } from '../../engine/continuity.js';
import { foundParty, foldParty } from '../../engine/parties.js';
import { ensureConventions, pendingConv, convById, calendarView, tickConventions, eligibleCities, conventionStops } from '../../engine/conventions.js';
import { bandOf, pctOf, approvalTerms, estimate, beatsOf, finishConvention, paperOf, adoptedLine, sideOf } from '../../engine/convfloor.js';
import { convScene, convRole } from '../../engine/convscene.js';
import { VOTE, FIRST_SLOTS, SPACING, CYCLE } from '../../engine/rules/conventions.js';
import { lineOf } from '../../engine/issuemeta.js';

async function as(archetype, position = null, { seed = 11, turnWeeks = 1 } = {}) {
  const world = await getWorld();
  const c = applyArchetype(world, archetype);
  if (position) c.position = position;
  if (position === 'media') c.outlet = (world.outletsRaw?.outlets || []).find((o) => o.real)?.id;
  const g = await newGame(world, c, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}
const hold = async (g, cond, max = 140) => { for (let i = 0; i < max && !cond(g) && !g.state.ending; i++) { await g.holdWeek(); g.nextWeek(); } return cond(g); };
const convs = (g) => g.state.conventions?.list || [];

test('the rules, exactly, on the ballots: 50 or less is out, under 70 is weak, 70 or more is safe', () => {
  assert.equal(bandOf(500, 1000), 'out');
  assert.equal(bandOf(501, 1000), 'weak');
  assert.equal(bandOf(499, 1000), 'out');
  assert.equal(bandOf(699, 1000), 'weak');
  assert.equal(bandOf(700, 1000), 'safe');
  assert.equal(bandOf(1049, 1500), 'weak', '69.93 per cent is under seventy');
  assert.equal(bandOf(1050, 1500), 'safe');
  assert.equal(pctOf(699, 1000), 69.9);
  assert.equal(pctOf(6999, 10000), 69.9, 'the published figure is never rounded up across a line');
  assert.equal(pctOf(5001, 10000), 50);
  assert.equal(bandOf(5001, 10000), 'weak', 'one ballot more than half is not out, whatever the rounded figure');
});

test('a new game: four conventions in four seasons, the player\'s party never last, one in play from the first month', async () => {
  const g = await game({ seed: 3 });
  const cal = g.convention().calendar;
  assert.equal(cal.length, 4);
  const weeks = cal.map((c) => c.week).sort((a, b) => a - b);
  for (let i = 1; i < weeks.length; i++) assert.ok(weeks[i] - weeks[i - 1] >= SPACING, 'at least four weeks apart');
  assert.ok(weeks[0] <= 30 && weeks[3] <= CYCLE, 'the first within months, all within two years');
  const mine = cal.find((c) => c.mine);
  assert.equal(mine.party, 'PC');
  assert.notEqual(mine.week, Math.max(...cal.map((c) => c.week)), 'the player\'s own party is not the last to meet');
  assert.deepEqual(Object.keys(FIRST_SLOTS).sort(), ['LIB', 'NDP', 'PC', 'SC']);
  await hold(g, (x) => x.week >= 4);
  const first = convs(g)[0];
  assert.equal(first.status, 'bidding', 'bids are open inside the first month');
  assert.ok(first.bids.length >= 3 && first.bids.length <= 6);
  assert.ok(g.live().some((x) => /convention/i.test(x.label)) || g.state.player.party !== first.party, 'it is on the "on now" list for those with a part in it');
});

test('twenty years: every party meets every two years, never two inside four weeks, never the same city twice running, parties in different places', async () => {
  const g = await game({ seed: 5 });
  // drive only the calendar (the tick), far faster than whole turns: the rest of the game is covered elsewhere
  const s = g.state, w = g.world;
  for (let wk = s.week; wk < 1040; wk++) { s.week = wk; s.date = new Date(Date.UTC(1979, 5, 4) + (wk - 1) * 7 * 864e5).toISOString().slice(0, 10); tickConventions(s, w); tickRaces(s, w); }
  const held = convs(g).filter((c) => c.status === 'held');
  for (const k of ['PC', 'LIB', 'NDP', 'SC']) {
    const mine = s.log.filter((l) => l.type === 'convention_held' && l.party === k);
    assert.ok(mine.length >= 9, `${k} met ${mine.length} times in twenty years`);
    for (let i = 1; i < mine.length; i++) { assert.ok(mine[i].week - mine[i - 1].week >= 78 && mine[i].week - mine[i - 1].week <= 130, `${k}: about two years apart (${mine[i].week - mine[i - 1].week} weeks)`); assert.notEqual(mine[i].city, mine[i - 1].city, `${k}: never the same city twice running`); }
  }
  const all = s.log.filter((l) => l.type === 'convention_held').sort((a, b) => a.week - b.week);
  for (let i = 1; i < all.length; i++) assert.ok(all[i].week - all[i - 1].week >= SPACING, `no two conventions inside four weeks (${all[i - 1].party} ${all[i - 1].week}, ${all[i].party} ${all[i].week})`);
  for (let i = 1; i < all.length; i++) if (all[i].week - all[i - 1].week < 52 && all[i].party !== all[i - 1].party) assert.notEqual(all[i].city, all[i - 1].city, 'two parties do not share a city inside a year');
  assert.ok(new Set(all.map((x) => x.city)).size >= 8, 'the conventions travel the country');
  assert.ok(held.length <= 12 && JSON.stringify(s.conventions).length < 260000, `the record stays a bounded size (${held.length} kept, ${JSON.stringify(s.conventions).length} bytes)`);
  for (const c of held) assert.ok(c.vote && c.host && ['out', 'weak', 'safe'].includes(c.vote.band));
});

test('a general election or a leadership race puts a convention back; a party that has gone holds none; a new party gets a cycle', async () => {
  const g = await game({ seed: 9 });
  await hold(g, (x) => x.week >= 12);
  const s = g.state, w = g.world;
  const ndp = pendingConv(s, 'NDP');
  const before = ndp.week;
  // an election called so that the convention falls in the campaign
  s.week = before - 4;
  callElection(s, w, { cause: 'defeat', weeks: 10 });
  assert.ok(ndp.week >= s.electionDue.week + 10, `put back to at least ten weeks after polling day (${before} -> ${ndp.week}, vote ${s.electionDue.week})`);
  assert.equal(ndp.postponed.length, 1);
  assert.ok(ndp.news.some((n) => n.kind === 'postponed'), 'and announced');
  // a leadership race
  s.electionDue = null; s.flags.campaign = false;
  const lib = pendingConv(s, 'LIB') || (tickConventions(s, w), pendingConv(s, 'LIB'));
  const race = openRace(s, w, 'LIB', { weeks: 16 });
  if (lib) assert.ok(lib.week >= race.conventionWeek + 26, 'the policy convention waits six months for the new leader');
  // a party folds: its convention is cancelled; a new one arises: it gets a cycle
  foldParty(s, w, 'SC');
  ensureConventions(s, w);
  assert.ok(!s.conventions.cycle.SC, 'no cycle for a party that has gone');
  assert.ok(!pendingConv(s, 'SC'));
  const id = foundParty(s, w, 'western_protest');
  ensureConventions(s, w);
  const cy = s.conventions.cycle[id];
  assert.ok(cy && cy.slot >= s.week + 30 && cy.slot <= s.week + 40, 'a founding convention thirty to forty weeks out');
  assert.ok(calendarView(s, w).find((c) => c.party === id).small, 'and a small one');
});

test('the bid: an NDP member chairs a city\'s bid, lines it up, writes the pitch, lobbies and trades, and the executive votes by name', async () => {
  const g = await as('ndp_steelworker_soo');
  await hold(g, (x) => x.convention().status === 'bidding');
  let sc = g.convention();
  assert.equal(sc.party, 'NDP');
  assert.ok(sc.bid.bids.every((b) => b.chair.name && b.people.mayor.name && b.hall && b.hotel && b.guarantee > 0 && b.reasons), 'every bid has its people, hall, hotel, money and politics');
  assert.ok(sc.bid.acts.start, 'the player may put a city forward');
  assert.equal(g.conventionAct(sc.id, sc.bid.acts.start.act).ok, true);
  const free0 = g.view('desk').hours?.free;
  for (const t of ['mayor', 'hall']) assert.equal(g.conventionAct(sc.id, 'task', t).ok, true, t);
  void free0;
  const r = await g.conventionWrite(sc.id, 'pitch', g.conventionDraft(sc.id, 'pitch'));
  assert.equal(r.ok, true, r.error);
  sc = g.convention();
  const mine = sc.bid.bids.find((b) => b.mine);
  assert.ok(mine.mine.pitchBand && mine.parts.pitch > 0);
  assert.equal(g.conventionAct(sc.id, 'task', 'mayor').ok, false, 'a thing lined up cannot be lined up twice, and says so');
  await hold(g, (x) => x.convention().status !== 'bidding');
  sc = g.convention();
  if (sc.bid.bids.find((b) => b.mine)?.status === 'short') {
    assert.ok(sc.bid.acts.stops, 'the visitors\' day is the player\'s to plan');
    assert.equal(g.conventionAct(sc.id, 'stops', 'hall,mayor,supper').ok, true);
    assert.ok(sc.bid.board.length >= 7 && sc.bid.board.every((m) => m.name && m.role && m.reason), 'the tally board names every member with a reason');
    const m = sc.bid.board.find((x) => x.firm !== 'for');
    if (m) { assert.equal(g.conventionAct(sc.id, 'lobby', m.key).ok, true); assert.equal(g.conventionAct(sc.id, 'trade', m.key).ok, true); }
  }
  await hold(g, (x) => !!x.convention().host);
  sc = g.convention();
  assert.ok(sc.bid.award.rounds.length >= 1 && sc.bid.award.rounds[0].tally.every((t) => t.who.every((m) => m.name && m.reason)), 'the roll is read name by name with reasons');
  const out = sc.bid.bids.find((b) => b.mine).mine.outcome;
  assert.ok(out && typeof out.won === 'boolean', 'winning or losing the bid has its effects');
  assert.ok(g.state.live.log.some((e) => e.kind === 'convention'), 'and the game master\'s record has it');
  assert.deepEqual(g.invariants(), []);
});

test('the three days as a caucus delegate: nothing booked, hours paid, every beat played, resolutions become the party\'s line', async () => {
  const g = await as('ndp_steelworker_soo');
  await hold(g, (x) => x.convention().status === 'resolutions');
  let sc = g.convention();
  const f = sc.book.acts.write.files[0];
  const wr = await g.conventionWrite(sc.id, 'resolution', g.conventionDraft(sc.id, 'resolution', { key: f.id, dir: 'further' }), { key: f.id, dir: 'further' });
  assert.equal(wr.ok, true, wr.error);
  assert.ok(g.convention().book.mine, 'the player\'s resolution is in the book');
  assert.equal(g.conventionAct(sc.id, 'res-lobby', g.convention().book.committee[0].key).ok, true);
  await hold(g, (x) => x.week === x.convention().week);
  sc = g.convention();
  assert.ok(sc.estimate && sc.estimate.lo < sc.estimate.hi && sc.estimate.reasons.length >= 3, 'an estimate with its reasons before the vote');
  assert.equal(g.conventionAct(sc.id, 'org', 'save', { region: 'Ontario' }).ok, true);
  const L = sc.live;
  assert.ok(L.attendOptions && !L.attend, 'the player is asked; nothing is booked');
  const before = g.state.player.hours.cardHours || 0;
  assert.equal(g.conventionAct(sc.id, 'beat', 'tables').ok, false, 'no part in it before deciding to go');
  const all = L.attendOptions.find((o) => o.id === 'all');
  assert.ok(all.hours >= 36, 'three days and the trip are real hours');
  assert.equal(g.conventionAct(sc.id, 'attend', 'all').ok, true);
  assert.equal((g.state.player.hours.cardHours || 0) - before, all.hours);
  const seen = [];
  for (let i = 0; i < 20; i++) {
    const cur = g.convention().live.current;
    if (!cur) break;
    seen.push(cur.id);
    let r;
    if (cur.id === 'arrive') r = g.conventionAct(sc.id, 'beat', 'lobby');
    else if (cur.id === 'workshops') { assert.ok(cur.rooms.length >= 2 && cur.options.length >= 3); r = g.conventionAct(sc.id, 'beat', `${cur.options[0].id}:speak_for`); }
    else if (cur.id === 'suites') r = g.conventionAct(sc.id, 'beat', 'leader,money');
    else if (cur.id === 'plenary0') { assert.ok(cur.lines.filter((l) => !l.stage).length >= 4, 'named speakers at the microphones'); assert.ok(cur.lines.some((l) => l.side === 'against') && cur.lines.some((l) => l.side === 'for')); r = await g.conventionWrite(sc.id, 'floor', 'Mr. Chairman, the people of Sault Ste. Marie sent me here to say what a shift at the steel plant is worth and what a mortgage costs at these rates. This resolution says it plainly, and I ask the delegates to pass it today and to mean it on Monday.', { act: 'for' }); }
    else if (cur.id === 'plenary1') r = g.conventionAct(sc.id, 'beat', 'organise:for', { region: 'Ontario' });
    else if (cur.id === 'plenary2') r = g.conventionAct(sc.id, 'beat', 'broker');
    else if (cur.id === 'night') r = g.conventionAct(sc.id, 'beat', 'save');
    else if (cur.id === 'ballot') { assert.ok(cur.estimate, 'the estimate is shown again at the ballot box'); r = g.conventionAct(sc.id, 'beat', 'approve'); }
    else if (cur.options.length) r = g.conventionAct(sc.id, 'beat', 'pass');
    else r = g.conventionAct(sc.id, 'next');
    assert.equal(r.ok, true, `${cur.id}: ${r.error}`);
  }
  assert.deepEqual(seen, beatsOf(convById(g.state, sc.id)), 'Friday, Saturday and Sunday in order');
  sc = g.convention(sc.id);
  assert.equal(sc.status, 'held');
  const v = sc.vote;
  assert.equal(v.approve + v.disapprove, v.valid);
  assert.equal(v.count.reduce((t, c) => t + c.approve, 0), v.approve, 'the regions add up to the count');
  assert.equal(v.members.approve + v.caucus.approve, v.approve, 'members and caucus are counted apart and add up');
  assert.equal(v.band, bandOf(v.approve, v.valid));
  assert.equal(v.yours, 'approve');
  const beats = sc.live.beats;
  assert.ok(beats.find((b) => b.id === 'speech').lines.length >= 5, 'the leader\'s speech, passage by passage with the hall\'s reaction');
  assert.ok(beats.filter((b) => /^plenary/.test(b.id)).every((b) => b.result && b.result.byRegion.length === 5 && b.result.members != null && b.result.caucus != null), 'counted votes by region, members against caucus');
  assert.ok(sc.lines.length >= 1, 'what was carried is the party\'s line');
  const line = Object.entries(g.state.parties.NDP.lines)[0];
  assert.ok(lineOf(g.state, line[0], 'NDP', 'PC')[0].includes(line[1].text.slice(0, 20)), 'and the party\'s line on that file now reads as the convention wrote it');
  assert.ok(sc.followups.length >= 1 && sc.followups.every((f2) => f2.title && f2.hours), 'follow-up work is offered');
  assert.equal(g.conventionAct(sc.id, 'follow', sc.followups[0].id, sc.followups[0].choose ? 'adopt' : null).ok, true);
  assert.ok(g.state.live.log.filter((e) => e.kind === 'convention').length >= 8, 'every act is in the record the game master reads');
  assert.ok(g.state.polls.drivers.some((d) => d.source === 'convention'), 'and the polls move');
  assert.deepEqual(g.invariants(), []);
});

test('the convention goes on without a player who stays away, and it is noticed; a turn that ends mid-scene loses the rest', async () => {
  const g = await as('ndp_steelworker_soo');
  await hold(g, (x) => x.week === x.convention().week);
  const id = g.convention().id;
  const base = g.state.player.meters.partyBase;
  await g.endWeek(); g.nextWeek();
  const sc = g.convention(id);
  assert.equal(sc.status, 'held');
  assert.equal(sc.absent, true);
  assert.ok(g.state.player.meters.partyBase < base + 0.01, 'a member of caucus who stays away is noticed');
  assert.equal(sc.vote.yours, null, 'and no ballot was cast for them');
  assert.ok(sc.live.beats.length === beatsOf(convById(g.state, id)).length && sc.live.beats.every((b) => b.summary !== undefined), 'the whole of it can be read afterwards');
});

test('every position has its part; another party\'s convention is watched and reacted to, never its back rooms', async () => {
  const world = await getWorld();
  const parts = {};
  for (const pos of ['mp', 'senator', 'candidate', 'staffer', 'organiser', 'mla', 'mayor', 'lobbyist', 'union', 'business', 'media']) {
    const g = await as('ndp_steelworker_soo', pos === 'mp' ? null : pos, { seed: 13 });
    await hold(g, (x) => convs(x).some((c) => c.party === 'NDP' && c.week === x.week));
    const c = convs(g).find((x) => x.party === 'NDP');
    const role = convRole(g.state, world, c);
    parts[pos] = role.id;
    let sc = g.convention(c.id);
    assert.ok(sc.live, `${pos}: the scene is open`);
    if (sc.live.attendOptions) { const o = sc.live.attendOptions.find((x) => x.ok && x.id !== 'tv') || sc.live.attendOptions.find((x) => x.ok); assert.ok(o, `${pos}: some way to attend`); assert.equal(g.conventionAct(c.id, 'attend', o.id).ok, true, pos); }
    for (let i = 0; i < 20; i++) {
      const cur = g.convention(c.id).live.current;
      if (!cur) break;
      if (cur.press?.act && !cur.press.act.done) assert.equal(g.conventionAct(c.id, 'work').ok, true, `${pos}: press work`);
      if (cur.press?.file && !cur.press.file.done) assert.equal(g.conventionAct(c.id, 'file').ok, true, `${pos}: filing`);
      const pick = cur.options.find((o) => !o.acts && !o.regions && !['welcome:pointed'].includes(o.id));
      const r = cur.id === 'suites' && cur.pick ? g.conventionAct(c.id, 'beat', cur.options.slice(0, 2).map((o) => o.id).join(',')) : cur.id === 'workshops' && cur.options.length ? g.conventionAct(c.id, 'beat', `${cur.options[0].id}:speak_for`) : pick && cur.id !== 'speech' ? g.conventionAct(c.id, 'beat', pick.id) : g.conventionAct(c.id, 'next');
      assert.equal(r.ok, true, `${pos} at ${cur.id}: ${r.error}`);
    }
    sc = g.convention(c.id);
    assert.equal(sc.status, 'held', `${pos}: played to the end`);
    assert.deepEqual(g.invariants(), [], pos);
  }
  assert.deepEqual(parts, { mp: 'caucus', senator: 'caucus', candidate: 'delegate', staffer: 'delegate', organiser: 'delegate', mla: 'provincial', mayor: 'delegate', lobbyist: 'observer', union: 'labour', business: 'observer', media: 'press' });
  // a Tory watches the New Democrats: the coverage and a reaction, nothing from the suites or the count rooms
  const g = await game({ seed: 13 });
  await hold(g, (x) => convs(x).some((c) => c.party === 'NDP' && c.week === x.week));
  const c = convs(g).find((x) => x.party === 'NDP');
  let sc = g.convention(c.id);
  assert.equal(sc.role.id, 'watch');
  assert.ok(!sc.live.attendOptions && sc.live.current, 'watching needs no trip');
  assert.equal(sc.org, null, 'the organising is the party\'s own business');
  assert.equal(g.conventionAct(c.id, 'beat', 'lobby').ok, false, 'an outsider takes no part on the floor');
  let reacted = 0;
  for (let i = 0; i < 20; i++) { const cur = g.convention(c.id).live.current; if (!cur) break; assert.equal(cur.options.length, 0); if (cur.react?.options.length && !reacted) { assert.equal(g.conventionAct(c.id, 'react', cur.react.options[0].id).ok, true); reacted++; } assert.equal(g.conventionAct(c.id, 'next').ok, true); }
  assert.equal(reacted, 1);
  sc = g.convention(c.id);
  const suites = sc.live.beats.find((b) => b.id === 'suites'), night = sc.live.beats.find((b) => b.id === 'night');
  assert.ok(!suites.suites && suites.paras.length === 1, 'the suites are closed to outsiders');
  assert.ok(night.paras.length === 1 && !/blackboard/.test(night.paras[0]), 'and so are the count rooms');
  assert.equal(sc.memory.length, 0);
});

test('the vote follows from the game: band frequencies by the leader\'s condition, and what the player\'s organising is worth', async () => {
  const g = await game({ seed: 21 });
  await hold(g, (x) => !!pendingConv(x.state, 'NDP')?.host);
  const s = g.state, w = g.world;
  const base = pendingConv(s, 'NDP');
  const P = s.parties.NDP;
  const sim = (setup, n = 400) => {
    const keep = JSON.stringify([P, s.conventions.cycle.NDP, s.polls.latest, s.lastVote, base.org || null]);
    setup();
    const out = { out: 0, weak: 0, safe: 0, sum: 0 };
    for (let i = 0; i < n; i++) { const A = approvalTerms(s, w, { ...base, id: `sim${i}`, resolutions: [], speech: { stance: 'finesse', band: 'desk' } }, { noise: true }).value; out.sum += A; out[A <= 50 ? 'out' : A < 70 ? 'weak' : 'safe']++; }
    const [p0, c0, l0, v0, o0] = JSON.parse(keep);
    Object.assign(P, p0); for (const k of Object.keys(P)) if (!(k in p0)) delete P[k];
    s.conventions.cycle.NDP = c0; s.polls.latest = l0; s.lastVote = v0; if (o0) base.org = o0; else delete base.org;
    return { ...out, mean: out.sum / n, n };
  };
  const set = (poll, o = {}) => () => { s.polls.latest = { ...s.polls.latest, avg: { ...s.polls.latest.avg, NDP: poll } }; s.lastVote = { PC: 36, LIB: 40, NDP: 18, SC: 5 }; Object.assign(P, { cohesion: 64, leaderSecurity: 70, shocks: 0, leaderSince: -200 }, o.party || {}); if (o.org != null) base.org = { player: o.org, acts: [] }; };
  const strong = sim(set(22, { party: { cohesion: 74, leaderSecurity: 85 } }));
  const average = sim(set(17.5));
  const shaky = sim(set(13.5, { party: { cohesion: 54, shocks: 10 } }));
  // real trouble: the party has just lost office, the polls have collapsed, the caucus is splitting
  const lostOffice = { kind: 'general', week: s.week - 12, seats: { NDP: 12 }, prevSeats: { NDP: 140 }, government: 'PC', oldGov: 'NDP' };
  s.elections = [...(s.elections || []), lostOffice];
  const troubled = sim(set(11, { party: { cohesion: 46, leaderSecurity: 40, shocks: 20 } }));
  s.elections = s.elections.filter((e) => e !== lostOffice);
  assert.ok(strong.safe / strong.n > 0.97, `a strong leader is safe (${JSON.stringify(strong)})`);
  assert.ok(average.safe / average.n > 0.7 && average.out === 0, `an average leader is usually safe (${JSON.stringify(average)})`);
  assert.ok(shaky.weak / shaky.n > 0.6 && shaky.mean > 55 && shaky.mean < 70, `a shaky leader lands under seventy (${JSON.stringify(shaky)})`);
  assert.ok(troubled.out / troubled.n > 0.5 && troubled.mean < 52, `a leader in real trouble is voted out (${JSON.stringify(troubled)})`);
  const saved = sim(set(13.5, { party: { cohesion: 54, shocks: 10 }, org: 8 })), sunk = sim(set(13.5, { party: { cohesion: 54, shocks: 10 }, org: -8 }));
  assert.ok(saved.mean - shaky.mean > 6 && shaky.mean - sunk.mean > 6, 'the player\'s organising moves the vote by up to eight points either way');
  assert.ok(saved.safe > shaky.safe && sunk.out >= shaky.out);
  // the estimate the player is shown brackets the mean
  const e = estimate(s, w, base);
  const m = approvalTerms(s, w, base).mean;
  assert.ok(e.lo <= m + 6 && e.hi >= m - 6 && e.reasons.length >= 3);
  // an NPC leader in the weak band resigns more surely the lower the figure
  const pr = (A) => Math.min(VOTE.resign.max, Math.max(VOTE.resign.min, VOTE.resign.at50 - VOTE.resign.per * (A - 50)));
  assert.ok(pr(51) > 0.9 && pr(69) >= 0.55 && pr(69) < 0.6 && pr(55) > pr(65));
});

test('a leader voted out is out at once: an interim leader, a race, and a Prime Minister stays as caretaker; the old random review is gone', async () => {
  const g = await game({ seed: 4 });
  // the governing party's convention (whichever party governs by then: minorities live by play)
  await hold(g, (x) => !!pendingConv(x.state, x.state.government.party)?.done.book);
  const s = g.state, w = g.world;
  const K = s.government.party;
  const c = pendingConv(s, K);
  const old = s.parties[K].leaderId;
  assert.equal(s.government.pm, old);
  // a party in collapse: the delegates' ballot, not a quarterly roll, removes the leader
  Object.assign(s.parties[K], { cohesion: 40, leaderSecurity: 30, shocks: 30 });
  s.polls.latest.avg[K] = 14; s.lastVote = { PC: 36, LIB: 40, NDP: 18, SC: 5 };
  Object.assign(s.conventions.cycle[K], { ignored: 3, carry: -3 });   // and a leader who ignored the last convention and stayed on a weak vote
  s.week = c.week;
  finishConvention(s, w, c);
  assert.equal(c.vote.band, 'out', `voted out (${c.vote.pct})`);
  assert.equal(c.aftermath.decision, 'out');
  assert.notEqual(s.parties[K].leaderId, old, 'an interim leader leads the party');
  assert.equal(s.parties[K].interimLeaderId, s.parties[K].leaderId);
  const race = activeRace(s, K);
  assert.ok(race && race.cause === 'review' && !race.candidates.some((x) => x.id === s.parties[K].interimLeaderId), 'a race is open and the interim leader is not in it');
  assert.equal(s.government.pm, old, 'the Prime Minister is not changed by a party ballot');
  assert.ok(s.government.caretaker, 'and stays as a caretaker until the party has chosen');
  assert.ok(race.conventionWeek - s.week <= 14, 'a governing party chooses quickly');
  const src = (await import('node:fs')).readFileSync(new URL('../../engine/continuity.js', import.meta.url), 'utf8');
  assert.ok(!/leader-review/.test(src), 'no random leadership review remains in the weekly tick');
  assert.ok(/leader-quits/.test(src), 'resignations after an election defeat remain');
});

test('a player who leads: writes the speech, faces the vote, and chooses for themselves between half and seventy', async () => {
  const g = await as('ndp_steelworker_soo');
  g.state.parties.NDP.leaderId = g.state.player.id; g.state.parties.NDP.leaderSince = -100;
  await hold(g, (x) => x.week === x.convention().week);
  const s = g.state, w = g.world;
  const c = pendingConv(s, 'NDP');
  Object.assign(s.parties.NDP, { cohesion: 54, shocks: 8 });
  s.polls.latest.avg.NDP = 13.5; s.lastVote = { PC: 36, LIB: 40, NDP: 18, SC: 5 };
  assert.equal(g.convention(c.id).role.id, 'leader');
  assert.equal(g.conventionAct(c.id, 'attend', 'sunday').ok, true);
  let cur = g.convention(c.id).live.current;
  assert.equal(cur.id, 'lastvotes', 'Friday and Saturday went by without the leader');
  assert.equal(g.conventionAct(c.id, 'next').ok, true);
  cur = g.convention(c.id).live.current;
  assert.equal(cur.id, 'speech');
  assert.ok(cur.speech.stances.length === 3 && cur.speech.draft.length > 300, 'three ways to meet the floor, and a staff draft');
  assert.equal(g.conventionAct(c.id, 'next').ok, true, 'nobody writes the speech for a leader who will not give one');
  assert.equal(convById(s, c.id).speech.unheard, true);
  assert.equal(g.conventionAct(c.id, 'next').ok, true);
  assert.equal(g.conventionAct(c.id, 'next').ok, true);
  const sc = g.convention(c.id);
  if (sc.vote.band === 'weak') {
    assert.equal(sc.aftermath.decision, 'player_pending', 'the decision is the player\'s');
    assert.equal(s.parties.NDP.leaderId, s.player.id, 'and until it is made the player leads');
    assert.ok(sc.aftermath.choice.advice.length >= 2 && sc.aftermath.choice.options.length === 3);
    assert.ok(conventionStops(s, w).some((r) => r.kind === 'convention'), 'the clock does not run past it');
    const r = g.conventionAct(c.id, 'decide', 'rerun');
    assert.equal(r.ok, true);
    const race = activeRace(s, 'NDP');
    assert.ok(race.candidates.some((x) => x.id === s.player.id), 'resign and run again: the player is in the race');
    assert.equal(s.player.position || 'mp', 'mp', 'the same character, the same seat');
  } else assert.ok(['out', 'safe'].includes(sc.vote.band));
  assert.deepEqual(g.invariants(), []);
});

test('coverage and community: every paper carries the convention, the newscast has the count, the forum has the book, the game master has it all', async () => {
  const { conventionStories, conventionGraphics, forumThreads, forumFigure } = await import('../../engine/convpress.js');
  const { convSlots } = await import('../../engine/convscene.js');
  const { liveLines } = await import('../../engine/live.js');
  const g = await game({ seed: 7 });
  const kinds = new Set();
  let slots = 0, sawEstimate = false;
  while (g.week < 26) {
    await g.holdWeek(); g.nextWeek();
    for (const s of conventionStories(g.state, g.world, { odef: { id: 'O-test' } })) { kinds.add(s.headline.replace(/[\d.]+/g, '#')); assert.ok(s.body.length >= 2 && s.body.every((p) => p && !/undefined|NaN|\bcv_|\bnull\b/.test(p)), s.headline); }
    slots = Math.max(slots, convSlots(g.state, g.world).length);
    if (liveLines(g.state, g.world).some((l) => /^Policy convention.*organisers put approval/.test(l))) sawEstimate = true;
  }
  assert.ok(kinds.size >= 10, `the contest, the order paper and the three days all made the papers (${kinds.size} different stories)`);
  assert.ok(slots >= 3, 'the game master is offered the movers\' speeches for the week before');
  assert.ok(sawEstimate, 'and is told where the count stands');
  const c = g.state.conventions.list.find((x) => x.party === 'NDP');
  assert.equal(c.status, 'held');
  const st = conventionStories(g.state, g.world, { odef: { id: 'O-test' } }).filter((s) => s.must);
  assert.equal(st.length, 6, 'the result, the floor, a column, the opening, the rivals and the host city');
  assert.ok(st[0].body.join(' ').length > 1200 && st[1].body.join(' ').length > 1200, 'long pieces');
  assert.ok(st[0].body.some((p) => /^"|: "/.test(p)), 'the speech is quoted');
  const other = conventionStories(g.state, g.world, { odef: { id: 'O-other' } }).filter((s) => s.must);
  assert.notDeepEqual(other.map((s) => s.headline), st.map((s) => s.headline), 'each paper writes its own');
  const feed = g.state.press.feed[g.week - 1];
  const printed = feed.pages.flatMap((p) => [p.lead, ...(p.stories || [])]).filter((s) => s && /CONVENTION|ANALYSIS/.test(s.kicker || ''));
  assert.ok(printed.length >= 4, `the papers of the week carry it (${printed.length})`);
  const G = conventionGraphics(g.state, g.world);
  assert.ok(G.find((x) => /^G-conv-/.test(x.id)).rows[0].value === c.vote.pct && /50/.test(G[0].foot) && /70/.test(G[0].foot), 'the count graphic marks the two lines');
  assert.ok(liveLines(g.state, g.world).some((l) => new RegExp(`^Policy convention.*${String(c.vote.pct).replace('.', '\\.')} per cent`).test(l)), 'the result is in the game master\'s context');
  const inside = forumThreads(g.state, g.world, c, { inside: true }), outside = forumThreads(g.state, g.world, c, { inside: false });
  assert.ok(inside.length >= 5 && inside.some((t) => t.sticky && t.posts[0].figure === 'book') && inside.some((t) => /Sunday/.test(t.title)), 'the party\'s room: the book as a reference post, and daily threads');
  assert.ok(outside.length >= 4 && inside.flatMap((t) => t.posts).length > outside.flatMap((t) => t.posts).length, 'the public floor carries less than the party\'s own room');
  assert.ok(forumFigure(g.state, g.world, c, 'book').rows.length >= 5 && forumFigure(g.state, g.world, c, 'count').regions.length === 5);
  assert.ok(g.state.lastWrap.crossings?.some?.((x) => /convention/i.test(x.text)) || (g.state.continuityWire || []).some((x) => /convention/i.test(x.text)), 'and it is in the turn report');
});

test('long games: an old convention is kept as a summary that still opens, and speeches do not repeat', async () => {
  const g = await game({ seed: 5 });
  const s = g.state, w = g.world;
  const speeches = [];
  for (let wk = s.week; wk < 700; wk++) { s.week = wk; s.date = new Date(Date.UTC(1979, 5, 4) + (wk - 1) * 7 * 864e5).toISOString().slice(0, 10); tickConventions(s, w); tickRaces(s, w); }
  for (const c of s.conventions.list) { const sc = convScene(s, w, c.id); assert.ok(sc.id === c.id && sc.steps.length === 9, `${c.id} opens`); if (c.status === 'held') { assert.ok(sc.vote && !sc.live.current && (c.trimmed ? sc.book.items.length >= 3 : sc.live.beats.length >= 10), c.id); const sp = sc.live.beats.find((b) => b.id === 'speech'); if (sp?.lines) speeches.push(sp.lines.map((l) => l.text)); } }
  assert.ok(s.conventions.list.some((c) => c.trimmed) && speeches.length >= 4);
  const all = speeches.flat();
  const dup = all.length - new Set(all).size;
  assert.ok(dup <= all.length * 0.12, `speech passages are not repeated across conventions (${dup} of ${all.length})`);
});
