// The computer players. Each returns hours for the six claims; what is left is home.
import { RULES as R, CLAIMS, ALL } from './rules.mjs';
import * as MD from './model.mjs';
const cl = MD.clamp;
/** What the player who looks ahead wants: a balanced career (seat, posts, standing), read only from what the desk shows. */
export function worthOf(M, aim) {
  const L = M.L, W = M.W;
  let v = 0;
  const w = aim === 'seat' ? { riding: 1.6, assoc: 1.1, house: .5, file: .4, caucus: .5, press: .5, home: .4 } : aim === 'rise' ? { riding: .7, assoc: .7, house: 1, file: 1.4, caucus: 1.1, press: .8, home: .4 } : { riding: 1, assoc: .9, house: .8, file: 1, caucus: .9, press: .7, home: .4 };
  // people see their chance of a post: the rival's number is on the desk
  if (M.phase === 'campaign') v += (aim === 'rise' ? 1.2 : 2) * L.riding;
  v += (aim === 'seat' ? 9 : aim === 'rise' ? 1.5 : 4) * MD.namePts(M);
  for (const c of ALL) { const x = L[c]; v += w[c] * (x < 30 ? x * 1.6 : 48 + (x - 30) * 1.0 - Math.max(0, x - 70) * 0.5); }
    // a shuffle is coming: how far ahead of the rival am I?
  for (const h of W.held) if (h.tier >= 1) { const S = MD.contestScores(M, h); v += cl(S.mine - S.theirs, -15, 15) * (aim === 'seat' ? 0.4 : 0.9); }
  for (const h of W.held) { const gap = MD.lineFor(h) - L[h.claim]; v -= gap > -4 ? (gap + 4) * (1.2 + h.tier * 1.5) : 0; if (L.house < R.keep.house + 4) v -= (R.keep.house + 4 - L.house) * 1.5; }
  v -= Math.max(0, W.strain - 30) * 1.1 + Math.max(0, W.strain - 50) * 1.2;
  if (aim !== 'seat') v -= Math.max(0, R.contest.minHouse + 2 - L.house) * 1.5;   // under this no post is offered: the desk says so
  v -= Math.max(0, W.challenger.s - 42) * 2.5;
  if (W.meeting) v += cl(MD.hall(M) - 50, -12, 12) * 4;
  else if (M.pos === 'mp' && W.nomination !== 'lost' && aim !== 'rise') v += cl(MD.hall(M) - 50, -12, 4) * (globalThis.HALL ?? 2);   // the desk prints the count of the hall every fortnight, called or not

  // what is lost can be won back: the desk says what it takes
  if (W.nomination === 'lost') v -= Math.max(0, R.reopen.assoc + 5 - L.assoc) * 2.5;
  if (W.friend.lost) v -= Math.max(0, R.friend.back - W.friend.t) * 0.6;
  if (M.pos === 'mp' && M.week > 20 && !W.held.some((h) => h.tier === 0)) v -= Math.max(0, R.committeeAgain.file + 2 - L.file) * 1.2 + Math.max(0, R.committeeAgain.house + 2 - L.house) * 1.2;
  if (M.pos !== 'mp') v -= Math.max(0, R.seatOffer.caucus + 4 - L.caucus) * 2;
  return v;
}
const SHARES = [];
for (const a of [0.4, 0.75, 1.02, 1.3]) for (const b of [0.4, 0.75, 1.02, 1.3]) for (const s of [0.4, 0.8, 1.05]) for (const r of [18, 26, 34, 44]) SHARES.push([a, b, s, r]);
export function lookAhead(M, { aim = 'balanced', turns = 3, next = [], cards = null } = {}) {
  const value = (plan) => {
    const m = MD.clone(M); let acc = 0;
    const go = (p) => { const r = MD.week(m, p, null); for (const c of ALL) m.L[c] = cl(m.L[c] + r.dL[c], 0, 100); m.week += 1; if (m.phase === 'campaign') acc += cl((r.given.riding - R.election.groundAt) / R.election.groundPer, -R.election.groundCap, R.election.groundCap) * (aim === 'rise' ? 3 : 5); };
    go(plan); go(plan); acc += worthOf(m, aim);
    for (let t = 1; t < turns; t++) {
      m.W.fixtures = t === 1 ? next.map((f) => ({ ...f, week: m.week })) : []; if (t === 1 && M.nextPhase) m.phase = M.nextPhase;
      const p2 = MD.fill(m, [['riding', 0.85], ['house', 0.85], ['file', 0.85], ['assoc', 0.85], ['caucus', 0.8], ['press', 0.7]], 30);
      go(p2); go(p2); acc += worthOf(m, aim) * (1 - t * 0.2);
    }
    return acc;
  };
  if (cards) { const v = cards.map(value); return cards[v[1] > v[0] ? 1 : 0]; }
  let best = null, bv = -1e9; const seen = new Set();
  for (const [a, b, s, rest] of SHARES) for (const order of [0, 1]) {
    const steps = order ? [['riding', a], ['assoc', a], ['house', b], ['file', b], ['caucus', s], ['press', s]] : [['house', b], ['file', b], ['caucus', s], ['riding', a], ['assoc', a], ['press', s]];
    const plan = MD.fill(M, steps, rest); const sig = CLAIMS.map((c) => plan[c]).join(); if (seen.has(sig)) continue; seen.add(sig);
    const v = value(plan); if (v > bv) { bv = v; best = plan; }
  }
  // then move a few hours at a time from one claim to another, as a careful player does
  const U = MD.usable(M).hours - (M.pos === 'mp' || M.phase === 'campaign' ? 0 : R.living);
  for (let round = 0; round < 6; round++) {
    let gain = null;
    for (const from of ALL) for (const to of ALL) {
      if (from === to) continue; const st = 3; const p = { ...best };
      const home = U - MD.travelFor(M, best) - CLAIMS.reduce((n, c) => n + best[c], 0);
      if (from === 'home' ? home < st + 10 : p[from] < st) continue;
      if (from !== 'home') p[from] -= st; if (to !== 'home') p[to] += st;
      if (CLAIMS.reduce((n, c) => n + p[c], 0) + MD.travelFor(M, p) > U) continue;
      const v = value(p); if (v > bv + 0.05) { bv = v; gain = p; }
    }
    if (!gain) break; best = gain;
  }
  return best;
}
/** The same share of every ask, whatever fits. */
function evenSteps(M, rest) { let lo = 0, hi = 1.5; for (let i = 0; i < 8; i++) { const x = (lo + hi) / 2; const p = MD.fill(M, CLAIMS.map((c) => [c, x]), -400); const n = CLAIMS.reduce((s, c) => s + p[c], 0) + MD.travelFor(M, p); if (n <= MD.usable(M).hours - rest - (M.pos === 'mp' ? 0 : R.living)) lo = x; else hi = x; } return CLAIMS.map((c) => [c, lo]); }
export function plan(bot, M, turn, next, rng) {
  if (bot === 'idle') return {};
  if (bot === 'late') return turn < 20 ? {} : lookAhead(M, { next });   // does nothing for 40 weeks, then plays well
  if (bot === 'grind') return MD.fill(M, [['riding', 1.1], ['assoc', 1.1], ['house', 1.1], ['file', 1.1], ['caucus', 1.1], ['press', 1.1]], 12);   // never rests
  if (bot === 'even') return MD.fill(M, evenSteps(M, 32), 32);
  if (bot.startsWith('fix:')) { const v = bot.slice(4).split(':').map(Number); return MD.fill(M, CLAIMS.map((c, i) => [c, v[i]]).sort((p, q) => q[1] - p[1]), v[6]); }
  if (bot === 'ahead' || bot === 'seat' || bot === 'rise') return lookAhead(M, { aim: bot === 'ahead' ? 'balanced' : bot, next });
  const P = MD.proposals(M);
  const by = (id) => P.find((x) => x.id === id).plan;
  if (bot === 'accept') return P[0].plan;
  if (bot === 'chooser') return lookAhead(M, { next, cards: P.map((x) => x.plan) });   // compares the two cards with care, never moves an hour
  if (bot === 'second') return P[1].plan;
  if (bot === 'home') return by('home');
  if (bot === 'hill') return by('hill');
  const trouble = M.W.meeting || M.W.nomination === 'lost' || M.W.challenger.s >= 48 || M.phase === 'campaign';
  // the Hill week every time, except when the riding is in open trouble
  if (bot === 'hillwise') return by(trouble ? 'home' : 'hill');
  // reads the two cards and the warnings, and picks one of the two; never moves an hour by hand
  if (bot === 'reader') {
    if (trouble) return by('home');
    if (M.W.held.some((h) => MD.under(M, h)) || M.W.friend.t < R.friend.line + 8) return by('hill');
    if (M.W.held.some((h) => h.review != null && h.review - M.week <= 4)) return by('hill');
    return by(M.L.riding < 58 || M.L.assoc < 45 ? 'home' : 'hill');
  }
  if (bot === 'alternate') return by(turn % 2 ? 'hill' : 'home');
  if (bot === 'random') return P[rng() < 0.5 ? 0 : 1].plan;
  throw new Error(bot);
}
