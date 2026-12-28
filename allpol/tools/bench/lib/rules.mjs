// THE PRICE OF A VOTE: the rules, as pure functions. This is the file that would become engine/count.js.
// One number line for every member on every vote. Zero is "stays in the corridor". Positive leans Yea, negative Nay.
// `z` is the same number seen from one side: positive = with that side.
import { hashSeed, makeRng } from '/home/user/whip/allpol/engine/rng.js';
import { PARTY_IDEOLOGY, AXES } from '/home/user/whip/allpol/engine/rules/npcTraits.js';
import { ISSUES, issueKeyOf, rideStake } from './issues.mjs';

export const rng = (...k) => makeRng(hashSeed(...k));
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ------------------------------------------------------------------------------------------------ every number, in one place
export const DEFAULTS = {
  // how firmly the whip holds a member, by the kind of vote
  hold: { confidence: 52, major: 48, bill: 48, oppday: 48, free: 0 },
  band: 10,                 // a member between -band and +band stays away
  loyalSd: 5, viewK: 0.35, viewSd: 9, rideK: 0.9, rideSd: 5,
  committee: { size: 20, hold: 42 },
  security: 6,              // (leader's security - 70) / this
  fear: [[0, 26], [5, 20], [10, 11], [16, 5]], freshFear: 6,
  watch: 10,                // a member who broke ranks lately is watched: added hold, for watchWeeks
  watchWeeks: 26,
  wobble: 5,                // what nobody knows until the bells
  knownAway: { ordinary: 0.05, confidence: 0.015 }, surprise: { ordinary: 0.01, confidence: 0.003 },
  // the evenings before the bells
  rounds: 3, eveningHours: 5, brokerHours: { big: 4, small: 3 }, deputyHours: 2,
  colleague: 2,             // hours an evening of your own side's fixer, who works beside you or without you
  // what the moves do (points) and cost (hours now)
  h: { sound: 1, argue: 2, promise: 2, favour: 1, press: 2, steady: 2, fetch: 2, pair: 1 },
  argue: { base: 7, own: 0.7, cap: 14, trust: 8 },
  favour: 32, press: { base: 14, ride: 1.6, cap: 32, against: -6, backfire: -6 }, pressTrust: -8, steady: 14, pair: 18, pairReach: 36, pairsEach: 1, reachable: 0.2,
  fade: [1, 0.65, 0.35, 0.2],   // the first, second, third push from one side on one member
  bar: { bought: -8, pushed: -10 },
  fetchStanding: 3, pairStanding: 2, called: 0.45,
  // promises: what they are worth to a member who wants them, and what keeping them costs later
  kinds: {
    project: { v: 36, h: 8, s: 6, due: 13, label: 'a project for the riding' },
    vote: { v: 36, h: 0, s: 8, due: 26, label: 'your vote when he asks for it' },
    seat: { v: 34, h: 2, s: 10, due: 10, label: 'a seat on the committee he wants' },
    visit: { v: 30, h: 10, s: 0, due: 8, label: 'a day in his riding' },
    file: { v: 27, h: 6, s: 0, due: 4, label: 'his file off his desk' },
    cover: { v: 27, h: 3, s: 4, due: 2, label: 'cover if he is blamed' },
    credit: { v: 22, h: 0, s: 3, due: 1, label: 'his name on it, not yours' },
  },
  match: [1, 0.7, 0.35],
  cred: { per: 48, lo: 0.25, hi: 1.15, open: 0.05 },
  word: { start: 50, kept: 3, broken: -14, lo: 0.25, hi: 1.1, pair: 40, talk: 0.12 }, trust: { start: 40, kept: 12, broken: -30, friends: -8 },
  shut: 26,                 // weeks a member's door stays shut to somebody who broke his word to him
  standing: { start: 50, back: 2, won: 1.5, lost: -0.5 },
  goodTurn: { h: 4, trust: 8 },   // a kindness in a quiet fortnight: a favour in the bank
  invHold: 0, realHold: 0,
  projGov: false,           // true: only the government's side can promise a project, whoever is asking
  stays: false,             // on confidence the other side's fixer works every evening, whatever his count says
  oweStay: true,            // on confidence a member opposite who said he would stay away, and does, is owed what he was promised
  stayAway: false,          // on a question of confidence a member of the other side can be brought to stay away, never to cross the floor
  budget: 14,               // hours in a two-week turn a player gives to this (of 224); the rest is the rest of the job
  open: { ordinary: 5, confidence: 8 },   // how close on paper a vote must be to be worked at all
  notice: { own: 0.6, other: 0.25 },             // the chance, each evening, that the other side hears of a call
  allow: { pace: 0.4, last: 0.5, sd: 1.6 },   // the allowance built into the count you are shown: what the rival still has time to do
  err: { own: 6, other: 11, sounded: 3 }, brokerErr: { own: 5, other: 9 },
};
export let T = structuredClone(DEFAULTS);
export const setT = (patch) => { T = merge(structuredClone(DEFAULTS), patch || {}); return T; };
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a[k] || {}, v) : v; return a; };

export const KINDS = ['project', 'vote', 'seat', 'visit', 'file', 'cover', 'credit'];
const key = (t) => String(t || '').toLowerCase().replace(/[^a-z]+/g, '_');

// ------------------------------------------------------------------------------------------------ who a member is (dealt once a Parliament)
/** A member's private character in this game: loyalty, two wants, what puts them off. Same seed, same person. */
export function person(seed, parl, id, card, riding, margin, turnOver = 0) {
  const r = rng(seed, 'person', parl, id);
  const tr = new Set((card?.traits || []).map(key));
  const loyal = r.normal(0, T.loyalSd) + (tr.has('loyalist') ? 10 : 0) + (tr.has('cautious') ? 5 : 0) - (tr.has('maverick') ? 12 : 0) - (tr.has('proud') ? 3 : 0) - (tr.has('gambler') ? 5 : 0);
  const amb = card?.ambition || {}, drive = amb.drive ?? 50, rural = riding?.setting === 'rural';
  const w = {
    project: 1 + (rural ? 1.2 : 0) + (['Atlantic', 'Quebec'].includes(riding?.region) ? 0.8 : 0),
    vote: 0.8 + (tr.has('policy_wonk') ? 1.2 : 0) + (card?.party === 'NDP' || card?.party === 'SC' ? 0.8 : 0),
    seat: 0.4 + drive / 60 + (tr.has('ambitious') ? 1 : 0),
    visit: 0.5 + (margin < 10 ? 1.3 : 0) + (tr.has('clubbable') ? 0.7 : 0),
    file: 0.9 + (tr.has('tired') ? 1 : 0),
    cover: 0.7 + (tr.has('cautious') ? 1.2 : 0) + (tr.has('loyalist') ? 0.6 : 0) + (margin < 6 ? 0.6 : 0),
    credit: 0.5 + (tr.has('showboat') ? 1.5 : 0) + (tr.has('proud') ? 0.5 : 0) + ((card?.stats?.profile ?? 30) < 15 ? 0.4 : 0),
  };
  const q = rng(seed, 'want', parl, id, turnOver);
  const pick = (not) => q.weighted(KINDS.filter((k) => k !== not).map((k) => ({ k, w: w[k] }))).k;
  const w1 = pick(null), w2 = pick(w1);
  const b = r.next(), honest = tr.has('honest_broker') || (card?.stats?.integrity ?? 60) > 78;
  const bar = b < (honest ? 0.34 : 0.14) ? 'bought' : b < (honest ? 0.55 : 0.42) ? 'pushed' : null;
  return { loyal, wants: [w1, w2], bar: bar === 'bought' && ['project', 'seat'].includes(w1) ? 'pushed' : bar };
}

// ------------------------------------------------------------------------------------------------ the vote as it stands
const holdKind = (v) => (v.free ? 'free' : v.confidence ? 'confidence' : v.sponsor === 'opposition' ? 'oppday' : v.money || v.stage === 'third' || v.kind === 'supply' ? 'major' : 'bill');
export const importance = (v) => (v.committee ? 0.8 : v.confidence ? 3 : v.sponsor === 'opposition' ? 0.7 : v.money || v.stage === 'third' ? 1.5 : 1);
const mfOf = (m) => (m < 5 ? 1.3 : m < 10 ? 1 : m < 18 ? 0.7 : m < 30 ? 0.45 : 0.3);
/**
 * Every member's number on this vote, with its reasons. `H` is the House: {seed, parl, members: [{id, party, speaker,
 * fixed, margin, card, riding}], book, youId}. Returns the contest: {mem, paper, ...}.
 */
export function openVote(H, v) {
  const issue = issueKeyOf(v), def = ISSUES[issue], gov = v.gov;
  const kind = v.committee ? 'committee' : holdKind(v), D0 = v.committee ? T.committee.hold : T.hold[kind];
  const mean = {}, cnt = {};
  for (const m of H.members) { const I = m.card?.ideology; if (!I) continue; const a = (mean[m.party] ||= {}); cnt[m.party] = (cnt[m.party] || 0) + 1; for (const x of AXES) a[x] = (a[x] || 0) + (I[x] || 0); }
  for (const p of Object.keys(mean)) for (const x of AXES) mean[p][x] /= cnt[p];
  const govIdeo = PARTY_IDEOLOGY[gov] || PARTY_IDEOLOGY.OTH;
  const pass = v.sponsor === 'opposition' ? -1 : 1;     // the sign, in Yea points, of what helps the government
  const mem = [];
  const conf = v.confidence ? 'confidence' : 'ordinary';
  const roll = v.committee ? committee(H, v) : null;
  for (const m of H.members) {
    if (m.speaker || (roll && !roll.has(m.id))) continue;
    const r = rng(H.seed, v.id, m.id);
    const line = m.party === 'OTH' ? 'free' : v.lines[m.party] || 'free';
    const sign = line === 'yea' ? 1 : line === 'nay' ? -1 : 0;
    const P = H.person(m);
    const watched = (H.book.watch[m.id] || 0) > v.week ? T.watch : 0;
    const strength = sign ? Math.max(12, D0 + P.loyal + ((v.sec?.[m.party] ?? 70) - 70) / T.security + watched + (H.inv ? (H.inv.has(m.id) ? T.invHold : T.realHold) : 0)) : 0;
    // his own view of the matter, against his party's average (a free vote: against nobody's)
    let wv = 0, wt = 0;
    for (const [x, w] of Object.entries(def.axes)) { const d = (m.card?.ideology?.[x] || 0) - (v.free || !sign ? 0 : mean[m.party]?.[x] || 0); wv += w * d * Math.sign(govIdeo[x] || 1); wt += w; }
    const view = pass * ((wt ? wv / wt : 0) * T.viewK + rng(H.seed, 'view', m.id, issue).normal(0, T.viewSd));
    const st = rideStake(issue, m.riding || {});
    const ride = pass * ((st.n * T.rideK) * (0.6 + 0.5 * mfOf(m.margin)) + rng(H.seed, 'ride', m.riding?.id, issue).normal(0, T.rideSd));
    let fear = 0;
    if (v.confidence) {
      const proj = m.margin + ((v.avg[m.party] ?? 0) - (v.was[m.party] ?? 0));
      for (const [lim, n] of T.fear) if (proj < lim) { fear = n; break; }
      if (v.sinceEl < 40) fear += T.freshFear;
      if (m.party === gov) fear *= 0.4;
      fear *= pass;
    }
    const S = sign * strength + view + ride + fear + (line === 'free' ? r.normal(0, 8) : 0);
    const band = line === 'abstain' ? T.band + D0 * 0.45 : T.band;
    const away = !m.fixed && r.chance(T.knownAway[conf] + (m.party === gov && v.confidence ? 0.01 : 0));
    const canCome = away && r.chance(T.reachable);
    mem.push({ id: m.id, m, line, S, S0: S, band, away, canCome, fixed: !!m.fixed, you: m.id === H.youId, parts: { line: sign * strength, view, ride, fear }, why: { ride: st.why, issue }, pushes: [], n: { 1: 0, [-1]: 0 } });
  }
  // what everybody knows about a party's bench as a whole: the average member, and how much they differ
  const pr = {};
  for (const x of mem) { if (x.fixed) continue; const a = (pr[x.m.party] ||= { n: 0, s: 0, q: 0 }); a.n++; a.s += x.S; a.q += x.S * x.S; }
  for (const a of Object.values(pr)) { a.mu = a.s / a.n; a.sd = Math.sqrt(Math.max(25, a.q / a.n - a.mu * a.mu)); }
  return { v, issue, kind, conf, mem, paper: tally(mem), week: v.week, prior: pr };
}
/** Twenty members, seats by party strength (the government keeps its majority of one, if it has one in the House). */
export function committee(H, v) {
  const n = {}, pool = {}; for (const m of H.members) { if (m.speaker || m.fixed || m.party === 'OTH') continue; (pool[m.party] ||= []).push(m); }
  const all = Object.values(pool).reduce((s, x) => s + x.length, 0), N = T.committee.size;
  for (const p of Object.keys(pool)) n[p] = Math.round(N * pool[p].length / all);
  const others = Object.keys(pool).filter((p) => p !== v.gov);
  n[v.gov] = v.minority ? n[v.gov] : Math.min(12, Math.max(11, n[v.gov]));
  let left = N - n[v.gov]; for (const p of others.sort((a, b) => pool[b].length - pool[a].length)) { const k = p === others.at(-1) ? left : Math.min(left, Math.max(1, n[p])); n[p] = k; left -= k; }
  if (left > 0) n[others[0]] += left;
  const out = new Set(); for (const p of Object.keys(n)) for (const m of rng(H.seed, 'ctte', v.parl, v.key || v.issue || v.id, p).shuffle(pool[p].slice()).slice(0, n[p])) out.add(m.id);
  return out;
}
export const stateOf = (S, band) => (S > band ? 1 : S < -band ? -1 : 0);
/** Yeas less nays if the bells rang now, with no surprises. */
export function tally(mem) { let y = 0, n = 0, a = 0; for (const x of mem) { if (x.away) { a++; continue; } const s = stateOf(x.S, x.band); if (s > 0) y++; else if (s < 0) n++; else a++; } return { y, n, a, m: y - n }; }

// ------------------------------------------------------------------------------------------------ what a side can see
/** A side's reading of a member's number: hearsay, better about its own people, good after a sounding. */
/** People tell less to somebody whose word is poor: extra error on a sounding. */
const soured = (H) => Math.max(0, 50 - (H.book?.word ?? 50)) * T.word.talk;
export function seen(H, C, x, who, sounded = false) {
  const own = x.m.party === (who === 'you' ? H.party : H.otherParty);
  const e = who === 'you' ? (sounded ? T.err.sounded + soured(H) : own ? T.err.own : T.err.other) : own ? T.brokerErr.own : T.brokerErr.other;
  if (x.fixed) return x.S;
  // hearsay is weighed against what the whole bench does: a member nobody talks about is taken to vote with his party
  const pr = C.prior[x.m.party], k = pr.sd * pr.sd / (pr.sd * pr.sd + e * e);
  let S = pr.mu + k * (x.S0 + rng(H.seed, C.v.id, x.id, 'err', who).normal(0, 1) * e - pr.mu);
  for (const p of x.pushes) if (p.by === who || (who === 'you' && p.by === 'colleague') || p.heard?.[who] || (sounded && who === 'you')) S += p.n;
  return S;
}
/** How far off a reading may be (one standard deviation). */
export function doubt(H, C, x, who, sounded = false) {
  if (x.fixed) return 0.01;
  const own = x.m.party === (who === 'you' ? H.party : H.otherParty);
  const e = who === 'you' ? (sounded ? T.err.sounded + soured(H) : own ? T.err.own : T.err.other) : own ? T.brokerErr.own : T.brokerErr.other;
  const v = C.prior[x.m.party].sd ** 2; return e * Math.sqrt(v / (v + e * e));
}
const phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
export { phi };
/** Odds of one member: [with Yea, with Nay], given a reading and its error. */
export const odds = (S, band, sd) => [phi((S - band) / sd), phi((-S - band) / sd)];

// ------------------------------------------------------------------------------------------------ moves
/** What your word does to everything you say: 1 at 50, less below. */
export const weight = (book) => clamp(book.word / 50, T.word.lo, T.word.hi);
/** How much of a promise the member believes. */
export function belief(book, id) {
  const t = book.trust[id] ?? T.trust.start;
  const open = book.promises.filter((p) => p.status === 'open').length;
  return clamp((0.5 * book.word + 0.5 * t) / T.cred.per, T.cred.lo, T.cred.hi) * Math.max(0.5, 1 - T.cred.open * open);
}
/** What a move is worth on a member, in points toward the side `dir` (+1 Yea, -1 Nay). `K` is what the mover knows. */
export function worth(H, C, x, move, dir, book, P) {
  const fade = T.fade[Math.min(x.n[dir], T.fade.length - 1)];
  const trust = book.trust[x.id] ?? T.trust.start;
  switch (move.k) {
    case 'argue': { const own = Math.max(0, dir * (x.parts.view + x.parts.fear)); return Math.max(1, T.argue.base + Math.min(T.argue.cap, T.argue.own * own) + (trust - 40) / T.argue.trust) * fade * weight(book); }
    case 'promise': {
      if (P.bar === 'bought' && ['project', 'seat'].includes(move.kind)) return T.bar.bought;
      const i = P.wants.indexOf(move.kind);
      return T.kinds[move.kind].v * T.match[i < 0 ? 2 : i] * belief(book, x.id) * fade;
    }
    case 'favour': return T.favour * fade;
    case 'press': {
      if (P.bar === 'pushed') return T.bar.pushed;
      const home = dir * x.parts.ride;                       // is his riding on your side of this?
      if (home < T.press.against) return T.press.backfire;
      return Math.min(T.press.cap, (T.press.base + T.press.ride * Math.max(0, home)) * mfOf(x.m.margin)) * fade;
    }
    case 'steady': return T.steady * weight(book) * (0.5 + (book.standing ?? 50) / 100) * (P.bar === 'pushed' ? 0.3 : 1) * fade;
    case 'pair': return T.pair;
    default: return 0;
  }
}
/** Is the move open to this side on this member? */
export function legal(H, C, x, move, side, book, round, by = 'you') {
  if (x.fixed || x.you) return false;
  if (H.inv && !H.inv.has(x.id) && (by === 'you' || ['promise', 'favour', 'press', 'pair'].includes(move.k))) return false;
  const dir = side, own = x.m.party === (side === H.side ? H.party : H.otherParty);
  if (move.k === 'fetch') return x.away && x.canCome && !x.fetched && x.line !== 'abstain' && stateOf(x.S0, x.band) === dir && (book.standing ?? 50) >= T.fetchStanding;
  if (x.away) return false;
  if ((book.shut?.[x.id] || 0) > C.week && move.k !== 'press') return false;
  if (x.pushes.some((p) => p.by === by && p.k === move.k)) return false;
  switch (move.k) {
    case 'steady': return own;
    case 'favour': return (book.favours[x.id] || 0) > 0;
    case 'press': return round < T.rounds - 1;
    case 'pair': return book.word >= T.word.pair && (book.standing ?? 50) >= T.pairStanding && C.conf !== 'confidence' && !own && (C.pairs[side] || 0) > 0 && Math.abs(x.S) < T.pairReach && x.S * dir < 0;
    case 'promise': return !(move.kind === 'project' && (side === H.side ? !H.canProject : T.projGov && H.canProject));   // projGov: the other side cannot promise a government's project either
    default: return true;
  }
}
/** Make a move. Returns what was added (points toward Yea). */
export function play(H, C, x, move, side, book, P, round, by) {
  const hours = T.h[move.k];
  if (move.k === 'fetch') {
    book.standing = Math.max(0, (book.standing ?? 50) - T.fetchStanding);
    x.fetched = true;
    const near = ['ON', 'QC'].includes(x.m.riding?.prov) ? 0.85 : 0.65;
    const back = rng(H.seed, C.v.id, x.id, 'fetch', H.salt || 0).chance(near);
    if (back) x.away = false;
    x.pushes.push({ by, side, k: 'fetch', n: 0, round, back, hours });
    return 0;
  }
  const n = worth(H, C, x, move, side, book, P) * side;
  if (move.k === 'favour') book.favours[x.id]--;
  if (move.k === 'press') book.trust[x.id] = clamp((book.trust[x.id] ?? T.trust.start) + T.pressTrust, 0, 100);
  if (move.k === 'pair') { C.pairs[side]--; book.standing = Math.max(0, (book.standing ?? 50) - T.pairStanding); }
  x.n[side]++;
  x.pushes.push({ by, side, k: move.k, kind: move.kind || null, n, round, lands: move.k === 'press' ? round + 1 : round, hours, heard: {}, before: x.S });
  x.S += n;
  if (T.stayAway && C.conf === 'confidence' && ((x.line === 'yea' && side < 0) || (x.line === 'nay' && side > 0)) && x.S * side > x.band * 0.9) x.S = side * x.band * 0.9;
  if (move.k === 'pair') { const z = x.S * side; if (z > x.band) x.S = side * x.band * 0.9; }   // a pair can only keep a member away
  return n;
}
/** Which calls the other side hears about at the end of an evening. */
export function gossip(H, C, round) {
  for (const x of C.mem) for (const p of x.pushes) for (const who of ['you', 'broker']) {
    if (p.by === who || p.heard?.[who] || !p.heard) continue;
    const own = x.m.party === (who === 'you' ? H.party : H.otherParty);
    if (rng(H.seed, C.v.id, x.id, p.k, p.round, 'heard', who, round, H.salt || 0).chance(own ? T.notice.own : T.notice.other)) p.heard[who] = true;
  }
}
/** The bells. Everybody's last thought, who did not turn up, the result. `without` drops one side's work (same luck). */
export function bells(H, C, { without = null } = {}) {
  let y = 0, n = 0, a = 0; const how = {};
  for (const x of C.mem) {
    let S = x.S, away = x.away;
    if (without) { S = x.S; for (const p of x.pushes) if (p.by === without) { S -= p.n; if (p.k === 'fetch' && p.back) away = true; } }
    if (!x.fixed && !x.you) S += rng(H.seed, C.v.id, x.id, 'bells', H.salt || 0).normal(0, T.wobble);
    if (!x.fixed && !x.you && rng(H.seed, C.v.id, x.id, 'surprise', H.salt || 0).chance(T.surprise[C.conf])) away = true;
    if (x.you && C.lent) S = -C.lent * 60;
    if (T.stayAway && C.conf === 'confidence' && !x.you) { if (x.line === 'yea' && S < -x.band) S = -x.band * 0.9; if (x.line === 'nay' && S > x.band) S = x.band * 0.9; }
    const s = away ? 0 : stateOf(S, x.band);
    how[x.id] = away ? 'absent' : s > 0 ? 'yea' : s < 0 ? 'nay' : 'away';
    if (s > 0) y++; else if (s < 0) n++; else a++;
  }
  return { y, n, a, m: y - n, carried: y > n, how };
}

// ------------------------------------------------------------------------------------------------ the book: what lasts
export function newBook({ standing = null, word = null } = {}) {
  return { word: word ?? T.word.start, trust: {}, favours: {}, promises: [], standing: standing ?? T.standing.start, watch: {}, shut: {}, met: {}, known: {}, kept: 0, broken: 0, log: [] };
}
/** After the bells: who owes whom. A promise is owed only if the member did what was asked. */
export function owe(H, C, res, book, by, side) {
  const made = [];
  for (const x of C.mem) for (const p of x.pushes) {
    if (p.by !== by || p.k !== 'promise') continue;
    const s = res.how[x.id], z = s === 'yea' ? 1 : s === 'nay' ? -1 : 0;
    const from = stateOf(p.before, x.band);
    const opposite = (x.line === 'yea' && side < 0) || (x.line === 'nay' && side > 0);
    const did = z * side > from * side || (from * side > 0 && z * side > 0) || (T.oweStay && T.stayAway && C.conf === 'confidence' && opposite && s !== 'absent' && z * side >= 0);
    if (!did) continue;
    const K = T.kinds[p.kind];
    made.push({ to: x.id, party: x.m.party, region: x.m.riding?.region, kind: p.kind, made: C.week, due: C.week + K.due, h: K.h, s: K.s, status: 'open', vote: C.v.id });
  }
  book.promises.push(...made);
  // whoever broke ranks is watched by his own whip for half a year
  for (const x of C.mem) { const s = res.how[x.id]; const want = x.line === 'yea' ? 'yea' : x.line === 'nay' ? 'nay' : null; if (want && x.pushes.length && s !== want && s !== 'absent') H.book.watch[x.id] = C.week + T.watchWeeks; }
  return made;
}
export function keep(H, book, p) {
  p.status = 'kept'; book.kept++;
  book.standing = clamp((book.standing ?? 50) - p.s, 0, 100);
  book.word = clamp(book.word + T.word.kept, 0, 100);
  book.trust[p.to] = clamp((book.trust[p.to] ?? T.trust.start) + T.trust.kept, 0, 100);
  book.met[p.to] = (book.met[p.to] || 0) + 1;
  if (book.trust[p.to] >= 60) book.favours[p.to] = Math.min(1, (book.favours[p.to] || 0) + 1);
}
export function breakIt(H, book, p, week = p.due) {
  book.shut[p.to] = week + T.shut;
  p.status = 'broken'; book.broken++;
  book.word = clamp(book.word + T.word.broken, 0, 100);
  book.trust[p.to] = clamp((book.trust[p.to] ?? T.trust.start) + T.trust.broken, 0, 100);
  for (const m of H.members) if (m.party === p.party && m.riding?.region === p.region && m.id !== p.to) book.trust[m.id] = clamp((book.trust[m.id] ?? T.trust.start) + T.trust.friends, 0, 100);
}
