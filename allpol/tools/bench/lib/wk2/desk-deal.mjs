// THE MERGED GAME, quick form: the tested week, with its set-pieces, favours and a part of each claim's hours asked for
// by PEOPLE. Six people a fortnight, each with hours; a routine in two versions (the two aides); a yes or a no to each.
// node --import ./register.mjs desk.mjs <from> <to> <turns> <out.jsonl> <bots> [json patch]
import { loadWorld, newGame, applyArchetype } from '/home/user/whip/allpol/engine/api.js';
import { memoryStore } from '/home/user/whip/allpol/engine/save.js';
import { makeRng, hashSeed } from '/home/user/whip/allpol/engine/rng.js';
import { applyDelta } from '/home/user/whip/allpol/engine/effects.js';
import { writeFileSync } from 'node:fs';
import * as WK from './week.mjs';
import * as MD from './model.mjs';
import { ALL, CLAIMS, RULES as R, SIDE } from './rules.mjs';
import { worthOf } from './bots.mjs';
import * as Ch from '../chairs.mjs';
import * as CR from '../rules.mjs';
const { asks, usable, clamp } = MD;
export const D = {
  ordered: true,                                       // the deal of section B4, step by step (dealO). false: the older random deal
  free: { sitting: 22, recess: 38, campaign: 30 },     // hours a week the aide leaves open for people (45, 78 and 60 a fortnight)
  recessHouse: false, homeMin: { sitting: 2, recess: 2, campaign: 2 }, // do the two keepers of the House come when it is shut (tried: it drains the riding, so no); how many of the six are from home at least
  over: 1.5,                                           // the six ask for this many times the open hours
  rest: 27,                                            // hours a week at home that the aide always leaves
  plain: [5, 24],                                      // hours in a fortnight for an ordinary ask
  vote: 0.35,                                          // the share of sitting fortnights in which the whip's ask IS a count: his hours are evenings, out of home
  voteHours: 10,
  later: { cap: 1, more: 1.0, turns: 2 },              // your word instead of your hours: how many a fortnight, at what price, how many turns later
  laterKept: 12,                                       // trust when the word is kept
  goes: 14, goesRival: 3,                              // who leaves takes this much of the standing he kept; the rival gains this
  noHour: 1,                                           // a no to his face takes an hour
  noSkip: true,                                        // no single answer takes anybody below 25 unless he is Going already
  voteSix: 4, voteFree: 15,                            // three-line fortnight: four people, and this many hours a week left open for them
  clash: true,                                         // two of the asks fall on the same evening, one from home and one from work
  clashOne: true,                                      // never the two marked days together: one of the pair at most is a marked day
};
export const P5 = { on: true, review: true, holder: 5, cal: 6, window: 3, hours: 7, rival: 2, looks: ['house', 'caucus', 'file', 'press', 'all'] };
const lookAt = (L, k) => (k === 'all' ? CLAIMS.reduce((n, c) => n + L[c], 0) / 6 : L[k]);
const rungOf = (p) => { const top = Math.max(0, ...p.posts.map((x) => x.tier ?? 0)); return top >= 2 ? null : top >= 1 ? 2 : top >= 0.5 ? 1 : 0.5; };
const themOf = (W, rung) => R.contest.tier[rung] + R.contest.s * (W.hillRival.s - 50) + (W.hillRival.form || 0) - P5.cal + (W.hillRival.up || 0);
export function newPost(s, circle, book, seed, { kind = 'post', rung = rungOf(s.player), week = s.player.claims.nextOpening } = {}) {
  const p = s.player, W = p.claims; if (rung == null) return null; const L = WK.levels(s), them = themOf(W, rung);
  const people = P5.looks.map((k) => { const cs = circle.filter((c) => (k === 'all' || c.claim === k) && c.gone == null); return { id: k, L: lookAt(L, k), them, trust: cs.length ? mean(cs.map((c) => c.t)) : 25 }; });
  const H = Ch.house({ seed, book }), Con = Ch.open({ seed, id: kind + week, week: s.week, people }); if (kind === 'review') for (const x of Con.mem) { x.S += P5.holder; x.S0 += P5.holder; } return { kind, week, H, C: Con, rung, round: 0, base: Object.fromEntries(people.map((q) => [q.id, q.L - q.them])) };
}
const CHAIR = { idle: 'none', sheetleft: 'none', sheetno: 'none', second: 'aide', accept: 'aide', home: 'aide', hill: 'aide', nobody: 'none', everybody: 'biggest', biggest: 'biggest', most: 'cheapest', weakest: 'cheapest', weakside: 'cheapest', random: 'cheapest', careful: 'careful', seat: 'careful', rise: 'careful', careful0: 'none', careful1: 'aide', careful2: 'biggest', careful3: 'cheapest' };
const PB = R.proposal.rest;
/** The circle: twelve people, each keeping one of the claims. Trust is one number, shown only as a word. */
/** Settled numbers: trust. */
export const C = { slots: ['riding', 'riding', 'riding', 'assoc', 'assoc', 'house', 'house', 'file', 'caucus', 'caucus', 'press', 'press'], start: 50, yes: 7, no: -9, silent: -13, drift: 0.08, above: 3, lost: 25, going: 33, friend: 70, replace: 6 };
export const newCircle = (rng) => C.slots.map((claim, i) => ({ id: i, claim, t: C.start + rng.int(-6, 6), last: -9, lost: 0, gone: null }));
/** Who brings which want: of those who keep that claim, the one who asked longest ago. */
export function faces(circle, people, t, rng) { const used = new Set(); for (const q of people) if (q.who) used.add(q.who.id); for (const q of people) { if (q.who) continue; let pool = circle.filter((c) => c.claim === q.claim && !used.has(c.id) && c.gone == null); if (!pool.length) pool = circle.filter((c) => !used.has(c.id) && c.gone == null); pool.sort((a, b) => a.last - b.last); q.who = pool[0]; if (q.who) { used.add(q.who.id); q.who.last = t; } } void rng; }
export function settleCircle(circle, people, yes, L, t, stat, polite = true) {
  for (const c of circle) c.was = c.t;
  people.forEach((q, i) => { if (!q.who) return; q.who.t += yes[i] ? C.yes : q.word ? 0 : polite ? C.no : C.silent; });
  for (const c of circle) { if (c.gone != null) { if (t - c.gone >= C.replace) { c.gone = null; c.t = 45; } continue; } const to = Math.min(100, L[c.claim] + C.above); c.t = clamp(c.t + C.drift * (to - c.t), 0, 100); if (D.noSkip && !c.broke && c.was >= C.going && c.t < C.lost) { c.t = C.lost; stat.held = (stat.held || 0) + 1; } c.broke = false; if (c.t < C.lost) { c.gone = t; stat.lost.push(t); (stat.warned ||= []).push(c.was < C.going ? 1 : 0); } }
  stat.friends.push(circle.filter((c) => c.gone == null && c.t >= C.friend).length);
}
/** Six people for the fortnight. Two carry the set-pieces the tested week already draws; one may be the friend. */
export function deal(M, W, rng) {
  const F = (W.fixtures || []).filter((f) => f.week === M.week), out = F.map((f) => ({ claim: f.claim, h: f.hours, f, swing: f.swing }));
  if (W.friend.favour?.week === M.week) out.push({ claim: 'caucus', h: R.friend.favourHours, friend: true, swing: 0 });
  const B = R.base[M.pos][M.phase], home = ['riding', 'riding', 'assoc'], hill = rng.shuffle(CLAIMS.filter((c) => SIDE[c] === 'hill' && B[c] > 0).concat(M.phase === 'campaign' ? ['riding'] : [])).slice(0, 3);
  for (const o of out) for (const L of [home, hill]) { const i = L.indexOf(o.claim); if (i >= 0) { L.splice(i, 1); break; } }
  const vote = D.voteAt ? D.voteAt(M.week) : D.vote && M.phase === 'sitting' && B.house > 0 && rng.chance(D.vote);
  if (vote) { for (const o of out) if (o.claim === 'house' && o.f) o.keep = true; const i = hill.indexOf('house'); if (i >= 0) hill.splice(i, 1); }
  const rest = rng.shuffle([...home, ...hill]).slice(0, (vote ? 5 : 6) - out.length);
  const want = D.over * 2 * D.free[M.phase] - out.reduce((n, o) => n + o.h, 0);
  const w = rest.map(() => rng.range(0.6, 1.4)), sw = w.reduce((a, b) => a + b, 0) || 1;
  rest.forEach((c, i) => out.push({ claim: c, h: clamp(Math.round(want * w[i] / sw), ...D.plain), swing: 0 }));
  if (vote) out.push({ claim: 'house', h: 0, eve: D.voteHours, swing: 0, vote: true });
  return out;
}
/** Hours a week a folder leaves open for people. */
export const openOf = (M) => (M.voteNow && D.voteFree ? D.voteFree : D.free[M.phase]);
/** THE ORDERED DEAL (direction, B4): people first, by a fixed list; each brings a want for the claim he keeps. */
export const LINE = { riding: 42, assoc: 42, house: 32, file: 32, caucus: 32, press: 32 };
export function dealO(M, W, rng, circle, t, { live = false, words = 0, busy = [] } = {}) {
  // A keeper whose claim asks for nothing now (the House in recess) still comes, and asks for something in the caucus. Who holds your word waits.
  const B = R.base[M.pos][M.phase], as = (c) => (B[c.claim] > 0 ? c.claim : 'caucus'), ok = (c) => c.gone == null && !busy.includes(c.id) && (B[c.claim] > 0 || (D.recessHouse && M.phase === 'recess' && c.claim === 'house' && B.caucus > 0)), used = new Set(), out = []; let places = 6 - Math.min(2, words);
  const wait = (f) => circle.filter((c) => ok(c) && !used.has(c.id) && f(c)).sort((a, b) => a.last - b.last || a.id - b.id);
  const fresh = (c) => t - c.last > 1, twice = (c) => c.last === t - 1 && (c.row || 1) >= 2; const put = (c, o) => { if (!c) return false; used.add(c.id); out.push({ claim: as(c), who: c, swing: 0, ...o }); return true; };
  const line = { ...LINE }; for (const h of W.held || []) if (h.claim && R.keep.line[h.tier] != null) line[h.claim] = Math.max(line[h.claim] ?? 0, R.keep.line[h.tier]);
  // 2 the one who keeps the count: evenings, not hours
  const vote = D.voteAt ? D.voteAt(M.week) : D.vote && M.phase === 'sitting' && B.house > 0 && rng.chance(D.vote);
  if (vote) places = Math.min(places, D.voteSix ?? 6); M.voteNow = vote;
  const teller = vote ? wait((c) => c.claim === 'house' && c.id === 5)[0] || wait((c) => c.claim === 'house')[0] : null; if (teller) used.add(teller.id); // the deputy whip, if he is still there
  // 3 the marked days
  for (const f of (W.fixtures || []).filter((f) => f.week === M.week)) { const c = wait((c) => c.claim === f.claim && !twice(c))[0] || wait((c) => SIDE[c.claim] === SIDE[f.claim] && !twice(c))[0] || wait((c) => c.claim === f.claim)[0] || wait((c) => SIDE[c.claim] === SIDE[f.claim])[0]; if (c) put(c, { claim: f.claim, h: f.hours, f, swing: f.swing }); else out.push({ claim: f.claim, h: f.hours, f, swing: f.swing }); }
  // 4 the friend
  if (W.friend.favour?.week === M.week) { const c = wait((c) => c.claim === 'caucus')[0]; out.push({ claim: 'caucus', h: R.friend.favourHours, friend: true, swing: 0, who: c }); if (c) used.add(c.id); }
  const n = () => out.length + (vote ? 1 : 0);
  // 5 people who will decide the next contest
  if (live) for (const c of wait((c) => ['house', 'caucus', 'file', 'press'].includes(c.claim) && fresh(c)).slice(0, D.deciders ?? 2)) if (n() < places) put(c, {});
  // 6 whoever keeps the claim nearest to its line
  if (n() < places) { const k = [...CLAIMS].filter((c) => B[c] > 0).sort((a, b) => (M.L[a] - line[a]) - (M.L[b] - line[b])).find((k) => wait((c) => c.claim === k && fresh(c)).length); if (k) put(wait((c) => c.claim === k && fresh(c))[0], {}); }
  // 7 whoever has waited longest, with two from home and two from work at least
  const side = (s) => out.filter((o) => SIDE[o.claim] === s).length + (vote && s === 'hill' ? 1 : 0);
  while (n() < places) { const left = places - n(), needH = Math.max(0, (D.homeMin[M.phase] ?? 2) - side('home')), needW = Math.max(0, 2 - side('hill')); const must = needH >= left && needH > 0 ? 'home' : needW >= left && needW > 0 ? 'hill' : null;
    const pool = wait((c) => (!must || SIDE[c.claim] === must) && fresh(c)); const c = pool[0] || wait((c) => (!must || SIDE[c.claim] === must) && !twice(c))[0] || (must && wait((c) => SIDE[c.claim] === must)[0]) || wait((c) => !twice(c))[0] || wait(() => true)[0]; if (!c) break; put(c, {}); }
  const plain = out.filter((o) => o.h == null), want = D.over * 2 * openOf(M) - out.reduce((x, o) => x + (o.h || 0), 0), w = plain.map(() => rng.range(0.6, 1.4)), sw = w.reduce((a, b) => a + b, 0) || 1;
  plain.forEach((o, i) => { o.h = clamp(Math.round(want * w[i] / sw), ...D.plain); });
  if (vote) out.push({ claim: 'house', h: 0, eve: D.voteHours, swing: 0, vote: true, who: teller || undefined });
  if (D.clash) { let best = null; const free = (o) => !o.vote && !o.friend && o.who; for (const a of out) for (const b of out) if (free(a) && free(b) && !(D.clashOne && a.f && b.f) && SIDE[a.claim] === 'home' && SIDE[b.claim] === 'hill') { const d = Math.abs(a.who.t - b.who.t); if (!best || d < best.d) best = { d, a, b }; } if (best) { best.a.clash = best.b; best.b.clash = best.a; } }
  for (const o of out) if (o.who) { o.who.row = o.who.last === t - 1 ? (o.who.row || 1) + 1 : 1; o.who.last = t; } return out;
}
/** An aide's fortnight: the routine, with the open hours left out of it. */
export function sheets(M) {
  const m = MD.clone(M); m.W.fixtures = []; m.W.friend.favour = null; R.proposal.rest = PB + openOf(M); const P = MD.proposals(m); R.proposal.rest = PB;
  const fx = (side) => (M.W.fixtures || []).filter((f) => f.week === M.week && SIDE[f.claim] === side).reduce((n, f) => n + f.swing, 0), d = fx('home') - fx('hill');
  const homeFirst = M.W.meeting || M.phase === 'campaign' || (d === 0 ? Math.floor(M.week / 2) % 2 === 0 : d > 0);
  const a = P.find((x) => x.id === 'home'), b = P.find((x) => x.id === 'hill'); return homeFirst ? [a, b] : [b, a];
}
/** Two weeks of hours, from a sheet and the people who get a yes. */
export function weeks(sheet, people, yes) {
  const w = [{ ...sheet }, { ...sheet }];
  people.forEach((q, i) => { if (!yes[i]) return; if (q.vote) { w[0].house += q.eve / 2; w[1].house += q.eve / 2; return; } if (q.f || q.friend) w[0][q.claim] += q.h; else { w[0][q.claim] += q.h / 2; w[1][q.claim] += q.h / 2; } });
  return w;
}
const spent = (people, yes) => people.reduce((n, q, i) => n + (yes[i] ? q.h : 0), 0);
export const noes = (people, yes) => (D.noHour ? D.noHour * people.filter((q, i) => !yes[i] && !q.word && q.who).length : 0);
const clashes = (people, yes) => people.some((q, i) => yes[i] && q.clash && yes[people.indexOf(q.clash)]);
const greedy1 = (people, order, room) => { const yes = people.map(() => false); let left = room; for (const i of order) if (people[i].h <= left + 0.5 && !(people[i].clash && yes[people.indexOf(people[i].clash)])) { yes[i] = true; left -= people[i].h; } return yes; };
/** Yes in this order while the hours last; every no takes its hour out of the same open hours. */
const greedy = (people, order, room) => { let r = room, yes = greedy1(people, order, r); for (let k = 0; k < 8 && spent(people, yes) + noes(people, yes) > room + 0.5; k++) { r -= 1; yes = greedy1(people, order, r); } return yes; };
const idx = (people, key) => people.map((q, i) => [key(q, i), i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
export function choose(bot, M, people, P, t, rng, next, owed = 0) {
  const room = 2 * openOf(M) - owed, side = P[0].id, L = M.L;
  const mine = (q, s) => (SIDE[q.claim] === s ? 100 : 0) + (q.swing || 0) * 2 + (q.friend ? 8 : 0);
  switch (bot) {
    case 'idle': return { sheet: Object.fromEntries(CLAIMS.map((c) => [c, 0])), yes: people.map(() => false) };
    case 'accept': return { sheet: P[0].plan, yes: greedy(people, idx(people, (q) => mine(q, side)), room) };
    case 'second': return { sheet: P[1].plan, yes: greedy(people, idx(people, (q) => mine(q, P[1].id)), room) };
    case 'home': case 'hill': return { sheet: P.find((x) => x.id === bot).plan, yes: greedy(people, idx(people, (q) => mine(q, bot)), room) };
    case 'nobody': case 'sheetleft': case 'sheetno': return { sheet: P[0].plan, yes: people.map(() => false) };
    case 'everybody': return { sheet: P[0].plan, yes: people.map(() => true) };
    case 'biggest': return { sheet: P[0].plan, yes: greedy(people, idx(people, (q) => (q.swing || 0) * 10 + (q.friend ? 50 : 0) + q.h), room) };
    case 'most': return { sheet: P[0].plan, yes: greedy(people, idx(people, (q) => -q.h), room) };
    case 'weakest': return { sheet: P[0].plan, yes: greedy(people, idx(people, (q) => -L[q.claim] + (q.swing ? 1 : 0)), room) };
    case 'weakside': { const h = (L.riding + L.assoc) / 2, k = (L.house + L.file + L.caucus) / 3, s = M.phase === 'campaign' || h < k ? 'home' : 'hill'; return { sheet: P.find((x) => x.id === s).plan, yes: greedy(people, idx(people, (q) => mine(q, s)), room) }; }
    case 'random': return { sheet: P[rng() < 0.5 ? 0 : 1].plan, yes: greedy(people, idx(people, () => rng()), room) };
    default: {
      const aim = { careful: 'balanced', careful0: 'balanced', careful1: 'balanced', careful2: 'balanced', careful3: 'balanced', seat: 'seat', rise: 'rise' }[bot]; let best = null;
      for (const s of P) for (let k = 0; k < 1 << people.length; k++) {
        const yes = people.map((_, i) => !!(k >> i & 1)), h = spent(people, yes) + noes(people, yes); if (h > room + 14 || clashes(people, yes)) continue;
        const v = value(M, s.plan, people, yes, aim, next); if (!best || v > best.v) best = { v, sheet: s.plan, yes };
      }
      return best || { sheet: P[0].plan, yes: people.map(() => false) };
    }
  }
}
function value(M, sheet, people, yes, aim, next) {
  const m = MD.clone(M), w = weeks(sheet, people, yes); let acc = 0; m.W.evening = noes(people, yes) / 2;
  m.W.fixtures = m.W.fixtures.map((f) => { const i = people.findIndex((q) => q.f === f); return i >= 0 ? { ...f, yes: yes[i] } : f; });
  if (m.W.friend.favour) { const i = people.findIndex((q) => q.friend); if (i >= 0) m.W.friend.favour.yes = yes[i]; }
  const go = (p) => { const r = MD.week(m, p, null); for (const c of ALL) m.L[c] = clamp(m.L[c] + r.dL[c], 0, 100); m.week += 1; if (m.phase === 'campaign') acc += clamp((r.given.riding - R.election.groundAt) / R.election.groundPer, -R.election.groundCap, R.election.groundCap) * (aim === 'rise' ? 3 : 5); };
  // a careful player reads the word on the plate: a no to somebody who is Going costs the standing he keeps
  if (D.aware !== false && D.goes) people.forEach((q, i) => { if (!q.who || yes[i] || q.word || q.who.t >= C.going) return; const c = q.who.claim; if (q.who.t + C.no + 1 < C.lost) { m.L[c] = clamp(m.L[c] - D.goes, 0, 100); const rv = SIDE[c] === 'home' ? m.W.challenger : m.W.hillRival; rv.s = Math.min(100, rv.s + D.goesRival); } });
  go(w[0]); go(w[1]); m.W.evening = 0; acc += worthOf(m, aim);
  for (let t = 1; t < 3; t++) { m.W.fixtures = []; if (t === 1 && M.nextPhase) m.phase = M.nextPhase; const p2 = MD.fill(m, [['riding', 0.85], ['house', 0.85], ['file', 0.85], ['assoc', 0.85], ['caucus', 0.8], ['press', 0.7]], 30); go(p2); go(p2); acc += worthOf(m, aim) * (1 - t * 0.2); }
  return acc;
}
export async function runDesk({ a, b, T = 60, bots, arch = 'pc_peterborough_teacher', hooks = {} }) {
  const world = await loadWorld(); const rows = [];
  for (let seed = +a; seed <= +b; seed++) {
    const g = await newGame(world, hooks.create ? hooks.create(applyArchetype(world, arch)) : applyArchetype(world, arch), { seed, gmMode: 'desk', store: memoryStore() }); const s0 = g.state;
    const js = JSON.stringify({ seed: s0.seed, nextGenId: s0.nextGenId, week: 1, flags: {}, player: s0.player, ridings: s0.ridings, npcs: s0.npcs, generated: s0.generated, parties: s0.parties, government: s0.government, house: { byElections: {} }, ledger: {}, log: [], polls: s0.polls, settings: s0.settings, stats: s0.stats, date: s0.date });
    const elections = () => { const E = makeRng(hashSeed(seed, 'fast-elections')), el = [], first = E.chance(0.45) ? 39 : E.int(44, 92), m = E.normal(-0.5, 4.5), gov = E.chance(0.4) ? 'PC' : 'LIB'; el.push({ week: first, m, gov }); const nx = first + (gov === 'PC' || E.chance(0.5) ? E.int(60, 110) : 200); el.push({ week: nx, m: E.normal(4, 8), gov: E.chance(0.5) ? 'PC' : 'LIB' }); return el; };
    for (const bot0 of bots) { const wordy = /\+[ws]$/.test(bot0), sparing = bot0.endsWith('+s'), bot = bot0.replace(/\+[ws]$/, '');
      const el = hooks.elections ? hooks.elections() : elections(), s = JSON.parse(js), p = s.player; WK.init(s, world); p.claims.hooks = undefined;
      const R_ = { bot: bot0, seed, weeks: [], seat: [], tier: [], L: [], strain: [], usable: [], asked: [], err: [], by: 0, turns: 0, yes: 0, of: 0, over: 0, asks6: [] };
      const N = makeRng(hashSeed(seed, 'fast-noise', bot)); let x = seed * 7919 % 2147483647; const rng = () => { x = (x * 48271) % 2147483647; return x / 2147483647; };
      const DR = makeRng(hashSeed(seed, 'deal')); let by = null; const book = CR.newBook(); R_.con = []; const cons = {}; const finish = (con, st) => { const L = WK.levels(st), th = themOf(st.player.claims, Math.min(3, con.rung)); for (const x of con.C.mem) x.S += Ch.K.look * (lookAt(L, x.id) - th - con.base[x.id]); const r = Ch.decide(con.H, con.C, { pen: 'all' }); for (const x of con.C.mem) for (const q of x.pushes) if (q.by === 'you' && q.k === 'promise' && r.how[x.id].s > 0) { const K = CR.T.kinds[q.kind]; book.promises.push({ to: x.id, kind: q.kind, made: st.week, due: st.week + K.due, h: K.h, s: K.s, status: 'open' }); } if (r.won && P5.up) st.player.claims.hillRival.up = Math.min(P5.upMax ?? 12, (st.player.claims.hillRival.up || 0) + P5.up); R_.con.push({ kind: con.kind, week: st.week, rung: con.rung, won: r.won, y: r.y, n: r.n, gap: +mean(Object.values(con.base)).toFixed(1), used: con.used || 0 }); return r; };
      WK.HOOK.opening = P5.on ? (st) => { const k = 'post' + st.player.claims.nextOpeningWas; const con = cons[k] || newPost(st, circle, book, seed, { week: st.week }); delete cons[k]; return con ? finish(con, st) : { won: false, y: 0, n: 5 }; } : null;
      WK.HOOK.review = P5.on && P5.review ? (st, M, o) => { const k = 'review' + o.post; const con = cons[k] || newPost(st, circle, book, seed, { kind: 'review', rung: Math.min(3, o.rung), week: st.week }); delete cons[k]; return finish(con, st); } : null; const circle = newCircle(makeRng(hashSeed(seed, 'circle'))); R_.people = { lost: [], friends: [] };
      for (let t = 0; t < T; t++) {
        const W = p.claims; if (t) WK.openTurn(s, world);
        if (bot !== 'idle' && !by) { const o = WK.seatRoad(s, world); if (o && o.lead >= -6) { by = { week: s.week + 6, lead: o.lead, rid: o.rid }; delete s.house.byElections[o.rid]; p.meters.local = Math.min(30, p.meters.local); p.contest = { kind: 'by' }; WK.newRiding(s, world); R_.by++; } }
        const M = WK.model(s, world); M.nextPhase = W.nextPhase; const A = asks(M); R_.asked.push([M.phase, Math.round(ALL.reduce((n, c) => n + A[c].total, 0))]);
        let owed = 0, away = 0; for (const q of book.promises.filter((z) => z.status === 'open' && z.kind !== 'vote' && z.due <= s.week + 1)) { if (owed + q.h <= 2 * D.free[M.phase] && bot !== 'idle') { owed += q.h; away += q.h; q.status = 'kept'; book.word = Math.min(100, book.word + 3); R_.kept = (R_.kept || 0) + 1; } else { q.status = 'broken'; book.word = Math.max(0, book.word - 14); R_.broke = (R_.broke || 0) + 1; } }
        for (const q of book.promises) if (q.kind === 'vote' && q.status === 'open' && q.due <= s.week) q.status = 'lapsed';
        const paid = []; for (const z of (book.later ||= []).filter((q) => !q.done && q.due <= s.week + 1)) { const c0 = circle.find((q) => q.id === z.id); if (owed + z.h <= 2 * D.free[M.phase] && bot !== 'idle') { owed += z.h; z.done = 'kept'; paid.push(z); book.word = Math.min(100, book.word + 3); c0.t = Math.min(100, c0.t + (D.laterKept ?? C.yes)); R_.lateKept = (R_.lateKept || 0) + 1; } else { z.done = 'broken'; book.word = Math.max(0, book.word - 14); c0.t = Math.max(0, c0.t - 30); c0.broke = true; R_.lateBroke = (R_.lateBroke || 0) + 1; } }
        const words_ = (book.later || []).filter((q) => q.due > s.week - 1 && q.due <= s.week + 1).length, live_ = P5.on && M.pos === 'mp' && ((W.nextOpening - s.week <= 3 && W.nextOpening >= s.week) || W.held.some((h) => h.review != null && h.review - s.week <= 3 && h.review >= s.week)); if (P5.up && W.hillRival.up) W.hillRival.up *= P5.fade ?? 0.96; const people = D.ordered ? dealO(M, W, DR, circle, t, { live: live_, words: words_, busy: (book.later || []).filter((q) => q.due > s.week + 1).map((q) => q.id) }) : deal(M, W, DR), P = sheets(M), bc = choose(bot, M, people, P, t, rng, W.next, owed); faces(circle, people, t, rng); const hum = hooks.decide ? hooks.decide({ t, s, M, W, people, P, circle, book, bc, room: 2 * openOf(M) - owed, owed, world, cons, L: M.L, A }) : null; const c = hum || bc; { const i = people.findIndex((q) => q.vote); if (i >= 0 && !hum && ['accept', 'second', 'home', 'hill', 'weakside'].includes(bot)) c.yes[i] = c.sheet === P.find((x) => x.id === 'hill').plan; if (i >= 0) { R_.votes = (R_.votes || 0) + 1; R_.worked = (R_.worked || 0) + (c.yes[i] ? 1 : 0); } } if (wordy && D.later.cap) { people.map((q, i) => ({ q, i })).filter(({ q, i }) => !c.yes[i] && !q.f && !q.friend && !q.vote && q.who && (!sparing || q.who.t < (D.spareAt ?? 33))).sort((a, b) => M.L[a.q.claim] - M.L[b.q.claim]).slice(0, D.later.cap).forEach(({ q }) => { q.word = true; book.later.push({ id: q.who.id, claim: q.claim, h: Math.round(q.h * D.later.more), due: s.week + 2 * D.later.turns }); }); }
        const w = weeks(c.sheet, people, c.yes); for (const z of paid) { w[0][z.claim] += z.h / 2; w[1][z.claim] += z.h / 2; }
        let chairHours = 0; if (P5.on && M.pos === 'mp' && M.phase !== 'campaign') { const live = []; if (W.nextOpening - s.week <= P5.window && W.nextOpening >= s.week) { const k = 'post' + W.nextOpening; if (cons[k] === undefined) cons[k] = newPost(s, circle, book, seed); if (cons[k]) live.push(cons[k]); }
          if (P5.review) for (const h of W.held) if (h.review != null && h.review - s.week <= P5.window && h.review >= s.week) { const k = 'review' + h.post; cons[k] ||= newPost(s, circle, book, seed, { kind: 'review', rung: Math.min(3, h.tier), week: h.review }); live.push(cons[k]); }
          for (const con of live) if (con.round < 2) { Ch.rivalFortnight(con.H, con.C, con.round, P5.rival); const u = (hum && hooks.chair ? hooks.chair({ con, t, s, W, circle, hours: Math.min(P5.hours, 14 - (hum?.eve || 0) - chairHours) }) : Ch.BOTS[CHAIR[bot]](con.H, con.C, book, con.round, Math.min(P5.hours, 14 - chairHours))) || 0; chairHours += u; con.used = (con.used || 0) + u; con.round++; } R_.live = (R_.live || 0) + (live.length ? 1 : 0); }
        settleCircle(circle, people, c.yes, M.L, t, R_.people, bot !== 'idle' && bot !== 'sheetleft');
        if (D.goes) for (const c0 of circle) if (c0.gone === t) { const path = { riding: 'local', assoc: 'association', house: 'whip', file: 'leader.competence', caucus: 'caucus', press: 'press' }[c0.claim]; applyDelta(s, { path, amount: -D.goes, reason: 'left', kind: 'system', noCurve: true }); const rv = c0.claim === 'riding' || c0.claim === 'assoc' ? W.challenger : W.hillRival; rv.s = Math.min(100, rv.s + D.goesRival); }
        people.forEach((q, i) => { if (q.f) q.f.yes = c.yes[i]; if (q.friend) W.friend.favour.yes = c.yes[i]; });
        for (const f of W.fixtures) if (f.yes === undefined) f.yes = false;
        R_.yes += c.yes.filter(Boolean).length; R_.of += people.length; const hh = people.reduce((n, q) => n + q.h, 0); R_.asks6.push([M.voteNow ? 'vote' : M.phase, hh, 2 * openOf(M)]); (R_.n6 ||= []).push([M.voteNow ? 1 : 0, people.length, c.yes.filter(Boolean).length]); if (people.some((q) => q.clash)) R_.clashes = (R_.clashes || 0) + 1; if (spent(people, c.yes) + noes(people, c.yes) > 2 * openOf(M) + 1) R_.over++;
        const eve = chairHours + (hum?.eve || 0) + (D.awayFree ? 0 : away) + (bot === 'idle' || bot === 'sheetleft' ? 0 : noes(people, c.yes)); R_.eve = (R_.eve || 0) + eve;
        for (let k = 0; k < 2; k++) {
          W.give = w[k]; W.evening = eve / 2;
          WK.resolveClaims(s, world); for (const c2 of ['local', 'association', 'whip', 'caucus', 'press']) applyDelta(s, { path: c2, amount: N.normal(0, c2 === 'whip' ? 2 : 1), reason: 'events', kind: 'system', noCurve: true });
          WK.settle(s, world);
          if (W.assign) { W.assign = false; p.house.committee = 'Committee'; p.posts.push({ post: 'committee_member', tier: 0, since: s.week, detail: 'Committee' }); }
          if (s.government.party === p.party && !s.flags.campaign && s.week % 26 === 10) { const L = WK.levels(s), one = p.posts.find((q) => (q.tier ?? 0) === 1 && s.week - q.since >= 13); if (one && L.file >= 50 && N.chance(0.6)) { p.posts = p.posts.filter((q) => q !== one); p.posts.push({ post: 'minister_of_state', tier: 2, since: s.week, detail: 'Minister of State', claim: 'file' }); } }
          const e = el[0];
          if (e && s.week >= e.week - 9 && s.week < e.week) { s.flags.campaign = true; s.electionDue = { week: e.week }; }
          if (e && s.week >= e.week) {
            const pts = WK.beforeElection(s, world); const add = pts ? Object.values(pts[p.ridingId])[0] : 0; const loc = clamp((p.meters.local - 50) / 8, -6, 6);
            const margin = e.m + (add + loc), was = p.claims.electionWasMp, runs = p.claims.nomination !== 'lost';
            const won = runs && margin > 0; if (won) { s.ridings[p.ridingId].mp = p.id; p.position = 'mp'; } else if (was || runs) { if (s.ridings[p.ridingId].mp === p.id) s.ridings[p.ridingId].mp = null; p.position = 'candidate'; p.contest = { kind: runs ? 'general' : 'lost', stayed: true }; }
            s.government.party = e.gov; if (e.gov !== p.party) p.posts = p.posts.filter((q) => (q.tier ?? 0) < 2 && q.post !== 'parl_secretary');
            WK.afterElection(s, world, { playerMargin: margin, playerShare: null }); s.flags.campaign = false; s.electionDue = null; s.lastElectionWeek = s.week; el.push(el.shift()); if (el[0].week <= s.week) el.length = 0;
          }
          if (by && s.week >= by.week) { const won = by.lead + 1.4 * clamp((p.meters.local - 50) / 8, -6, 6) + N.normal(0, 4) > 0; if (won) { for (const r of Object.values(s.ridings)) if (r.mp === p.id) r.mp = null; s.ridings[p.ridingId].mp = p.id; p.position = 'mp'; p.contest = null; } else { p.contest = { kind: 'general', nominated: true }; } by = null; WK.seatCheck(s); }
          s.week += 1; if (Object.keys(s.ledger).length > 3) s.ledger = {};
        }
        if (hum && hooks.after) hooks.after({ t, s, W, L: WK.levels(s), circle, book });
        const seat = WK.seatCheck(s), L = WK.levels(s);
        R_.weeks.push(s.week - 1); R_.seat.push(seat ? 1 : 0); R_.tier.push(Math.max(-1, ...p.posts.map((q) => q.tier ?? 0))); R_.L.push(ALL.map((c2) => Math.round(L[c2]))); R_.strain.push(Math.round(W.strain)); R_.usable.push(usable({ W }).hours); R_.turns++;
      }
      R_.elec = p.claims.elections || []; R_.story = p.claims.story.filter((q) => !q.minor); R_.fix = ['fixture_won', 'fixture_flat', 'fixture_missed'].map((k) => p.claims.story.filter((q) => q.kind === k).length); R_.nom = p.claims.nomination; R_.pos = p.position; if (hooks.extra) R_.extra = hooks.extra(s); rows.push(R_);
    }
  }
  return rows;
}
export const mean = (x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : NaN);
const TV = { '-1': 0, 0: 25, 0.5: 45, 1: 65, 2: 85, 3: 100 };
export const score = (r) => { const f = 9, seat = 100 * mean(r.seat.slice(f)), rise = mean(r.tier.slice(f).map((t) => TV[t])), stand = mean(r.L.slice(f).map((L) => mean(L.slice(0, 6)))); return { seat, rise, stand, overall: 0.4 * seat + 0.3 * rise + 0.3 * stand }; };
export function table(rows) {
  const bots = [...new Set(rows.map((r) => r.bot))], by = {}; for (const r of rows) (by[r.seed] ||= {})[r.bot] = { r, ...score(r) }; const full = Object.values(by), T = {};
  for (const b of bots) { const v = full.map((x) => x[b]), o = v.map((x) => x.overall), rank = full.map((x) => 1 + bots.filter((k) => x[k].overall > x[b].overall).length), rs = rows.filter((r) => r.bot === b), has = (k) => Math.round(100 * rs.filter((r) => r.story.some((s) => s.loss === k)).length / rs.length);
    T[b] = { score: +mean(o).toFixed(1), seat: +mean(v.map((x) => x.seat)).toFixed(0), posts: +mean(v.map((x) => x.rise)).toFixed(0), standing: +mean(v.map((x) => x.stand)).toFixed(0), place: +mean(rank).toFixed(1), 'first%': Math.round(100 * rank.filter((k) => k === 1).length / rank.length), 'beats accept%': Math.round(100 * full.filter((x) => x.accept && x[b].overall > x.accept.overall).length / full.length), 'lose seat': has('seat'), nomin: has('nomination'), post: has('post'), cttee: has('committee'), friend: has('friend'), 'people lost': +mean(rs.map((r) => r.people.lost.length)).toFixed(1), 'lost one%': Math.round(100 * rs.filter((r) => r.people.lost.length).length / rs.length), friends: +mean(rs.map((r) => mean(r.people.friends.slice(9)))).toFixed(1), 'posts won/tried': `${mean(rs.map((r) => (r.con || []).filter((q) => q.won).length)).toFixed(1)}/${mean(rs.map((r) => (r.con || []).length)).toFixed(1)}`, 'yes of 6': +(6 * mean(rs.map((r) => r.yes / r.of))).toFixed(1), 'home hrs over': +(mean(rs.map((r) => r.over / r.turns)) * 100).toFixed(0), strain: Math.round(mean(rs.flatMap((r) => r.strain.slice(9)))) }; }
  return T;
}
if (/desk(-play|-deal)?\.mjs$/.test(process.argv[1])) {
  const [a, b, T, out, bots = 'idle,accept,home,hill,everybody,biggest,most,weakest,weakside,random,careful', patch = '{}', cp = '{}', rp = '{}'] = process.argv.slice(2); Object.assign(D, JSON.parse(patch)); { const q = JSON.parse(cp); if (q.P5) { Object.assign(P5, q.P5); delete q.P5; } if (q.K) { Ch.setK(q.K); delete q.K; } Object.assign(C, q); } { const q = JSON.parse(rp); for (const [k, v] of Object.entries(q)) { if (Array.isArray(v)) R[k] = v; else Object.assign(R[k], v); } }
  const t0 = Date.now(), rows = await runDesk({ a, b, T: +T, bots: bots.split(',') }); writeFileSync(out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log(`${rows.length} games in ${Math.round((Date.now() - t0) / 1000)} s`); console.table(table(rows));
  const k = rows.flatMap((r) => r.asks6); for (const ph of ['sitting', 'recess', 'campaign', 'vote']) { const z = k.filter((q) => q[0] === ph); if (z.length) console.log(ph, 'asked', mean(z.map((q) => q[1])).toFixed(0), 'open', z[0][2]); } { const w = rows.filter((r) => r.bot === 'accept').flatMap((r) => r.people.warned || []); if (w.length) console.log('of those accept lost, had been Going the fortnight before:', Math.round(100 * mean(w)) + '%'); const n6 = rows.filter((r) => r.bot === 'accept').flatMap((r) => r.n6 || []); for (const v of [0, 1]) { const z = n6.filter((q) => q[0] === v); if (z.length) console.log(v ? 'vote fortnight' : 'plain fortnight', 'people', mean(z.map((q) => q[1])).toFixed(1), 'yes', mean(z.map((q) => q[2])).toFixed(1), 'n', z.length); } const cl = rows.filter((r) => r.bot === 'accept'); console.log('a clash in', Math.round(100 * mean(cl.map((r) => (r.clashes || 0) / r.turns))) + '% of fortnights'); }
}
