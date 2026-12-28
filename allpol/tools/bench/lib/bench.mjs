// Three years of close votes, played by a computer player against the broker, on recorded real votes.
import { load, makeHouse, sideOf, otherParty } from './house.mjs';
import * as R from './rules.mjs';
import { PLAYERS, brokerEvening, colleagueEvening, deputyEvening, STYLES } from './players.mjs';
export function newBroker(seed, parl) { const r = R.rng(seed, 'broker', parl); return { style: r.pick(Object.keys(STYLES)), book: R.newBook({ standing: 60, word: 55 }) }; }
const clone = (x) => JSON.parse(JSON.stringify(x));
/** Work one vote through to the bells. */
export function play(H, C, P, { side, book, broker, hoursLeft, ctx = {} }) {
  const T = R.T; H.side = side; H.otherParty = otherParty(H, C.v, side); H.brokerStyle = broker.style;
  C.pairs = { [side]: 0, [-side]: 0 };
  for (const x of C.mem) if (x.away) { const s = R.stateOf(x.S0, x.band); if (s) C.pairs[s] = Math.min(T.pairsEach, C.pairs[s] + 1); }
  let used = 0; const big = R.importance(C.v) >= 1.5, bh = big ? T.brokerHours.big : T.brokerHours.small;
  for (let round = 0; round < T.rounds; round++) {
    deputyEvening(H, C, side, H.party, round, book); if (H.otherParty) deputyEvening(H, C, -side, H.otherParty, round, broker.book);
    const you = () => { used += P.evening(H, C, side, book, round, Math.min(T.eveningHours, hoursLeft - used), ctx) || 0; };
    const he = () => { if (H.otherParty) brokerEvening(H, C, -side, broker.book, round, { hours: bh }); };
    // the side that wants the Yeas moved the question, so it has the last word every evening
    const mate = () => colleagueEvening(H, C, side, round);
    if (side > 0) { he(); mate(); you(); } else { mate(); you(); he(); }
    R.gossip(H, C, round);
  }
  return { res: R.bells(H, C), used };
}
export function contest(H, C, P, o) {
  const { side, book, broker } = o;
  // the same vote, the same luck, with the player silent: what would have happened
  const C0 = R.openVote(H, C.v), b0 = { style: broker.style, book: clone(broker.book) }, k0 = clone(book);
  const hold = H.book; H.book = k0; const wo = play(H, C0, PLAYERS.nothing, { ...o, book: k0, broker: b0 }).res; H.book = hold;
  C.lent = o.lent ? side : 0;
  const { res, used } = play(H, C, P, o);
  const won = side > 0 ? res.carried : !res.carried, wonWo = side > 0 ? wo.carried : !wo.carried;
  const mine = R.owe(H, C, res, book, 'you', side); R.owe(H, C, res, broker.book, 'broker', -side);
  const moves = C.mem.flatMap((x) => x.pushes.filter((p) => p.by === 'you').map((p) => ({ id: x.id, k: p.k, kind: p.kind, n: p.n * side, round: p.round })));
  return { id: C.v.id, week: C.week, imp: R.importance(C.v), kind: C.kind, minority: C.v.minority, parl: C.v.parl, side, paper: C.paper.m * side, m: res.m * side, mWo: wo.m * side, won, wonWo, changed: won !== wonWo, used, moves, promised: mine.length, lent: !!o.lent, C, res, wo };
}
export const isOpen = (H, v, C) => v.committee ? Math.abs(C.paper.m) <= R.T.open.ordinary : v.free || Math.abs(C.paper.m + (sideOf(v, H.party) < 0 ? 0 : -1)) <= R.T.open[C.conf];
export function career(seed, who, { party, turns = 78, keepC = false, L = null, P = null, onVote = null, ctte = true } = {}) {
  L ||= load(seed); const H = makeHouse(L, party ? { party } : {}); P ||= PLAYERS[who]; const T = R.T;
  const book = R.newBook(); H.book = book; let broker = null, parl = null;
  const out = { seed, who, party: H.party, votes: [], words: [], standing: [], goodTurns: 0, owedPeak: 0, all: 0, called: 0, lent: 0, short: 0 };
  for (let t = 0; t < L.turns.length && t < turns; t++) {
    const [w0] = L.turns[t]; let hours = T.budget;
    book.standing = Math.min(100, book.standing + (book.standing < 60 ? T.standing.back : 0));
    const ord = (p) => p.status === 'open' && p.kind !== 'vote';
    const due = () => book.promises.filter((p) => ord(p) && p.due <= w0 + 1).sort((a, b) => a.due - b.due);
    for (const p of book.promises) if (p.status === 'open' && p.kind === 'vote' && p.due <= w0) p.status = 'lapsed';
    const open = L.votes.filter((v) => v.turn === t).map((v) => { if (!H.at(v)) return null; out.all++; const C = R.openVote(H, v); return isOpen(H, v, C) ? { v, m: Math.abs(C.paper.m) } : null; }).filter(Boolean);
    // a majority House decides little on the floor: the close count is upstairs, in the committee on the same bill
    if (!open.length && ctte) { const b = L.votes.find((v) => v.turn === t && !v.minority && v.sponsor === 'government' && !v.confidence && v.kind !== 'supply'); if (b && H.at(b)) { const v = { ...b, id: b.id + '-ctte', committee: true, stage: 'committee', money: false }; const C = R.openVote(H, v); if (isOpen(H, v, C)) open.push({ v, m: Math.abs(C.paper.m) }); } }
    const tryKeep = (p, floor = 0) => { if (hours - p.h < floor || book.standing < p.s) return false; hours -= p.h; R.keep(H, book, p); return true; };
    if (P.keep === 'all') for (const p of due()) if (!tryKeep(p)) R.breakIt(H, book, p);
    if (P.keep === 'half') for (const p of due()) if (!(R.rng(seed, 'half', p.to, p.due).chance(0.5) && tryKeep(p))) R.breakIt(H, book, p);
    if (P.keep === 'none') for (const p of due()) R.breakIt(H, book, p);
    if (P.pick) open.sort((a, b) => R.importance(b.v) - R.importance(a.v) || a.m - b.m);
    let i = 0;
    for (const { v } of open.slice(0, 3)) {
      H.at(v); if (parl !== v.parl) { parl = v.parl; broker = newBroker(seed, parl); }
      const C = R.openVote(H, v), side = sideOf(v, H.party), rest = open.length - ++i;
      // a member who was promised the player's vote may ask for it now
      let lent = false; const rl = R.rng(seed, v.id, 'called');
      const p = book.promises.find((q) => q.status === 'open' && q.kind === 'vote' && q.made < v.week && (v.lines[q.party] === (side > 0 ? 'nay' : 'yea')));
      if (p && rl.chance(T.called)) { out.called++; if (P.lend(rl, C.paper.m * side, R.importance(v)) && book.standing >= 0) { p.s = Math.min(p.s, book.standing); R.keep(H, book, p); lent = true; out.lent++; } else R.breakIt(H, book, p, v.week); }
      const owedHours = book.promises.filter((q) => q.status === 'open').reduce((s, q) => s + q.h, 0);
      if (onVote) onVote(H, C, { side, book, broker, hours, lent, owedHours });
      const res = contest(H, C, P, { side, book, broker, lent, hoursLeft: P.pick && rest ? Math.min(hours, 12) : hours, ctx: { owedHours } });
      hours -= res.used; book.standing = R.clamp(book.standing + (res.used ? (res.won ? T.standing.won : T.standing.lost) : 0), 0, 100);
      if (!keepC) { delete res.C; delete res.res; delete res.wo; } res.style = broker.style; out.votes.push(res);
      const br = STYLES[broker.style].breaks; for (const q of broker.book.promises.filter((z) => z.status === 'open' && z.due <= v.week)) (R.rng(seed, 'bbreak', q.to, q.due).chance(br) ? R.breakIt : R.keep)(H, broker.book, q);
      out.owedPeak = Math.max(out.owedPeak, book.promises.filter((q) => q.status === 'open').length);
    }
    if (P.keep === 'leftover') for (const p of due()) if (!tryKeep(p)) R.breakIt(H, book, p);
    if (P.quiet && H.members) {
      if (P.keep !== 'none') for (const p of book.promises.filter(ord).sort((a, b) => a.due - b.due)) if (hours >= p.h) tryKeep(p, 0);
      const owed = Object.values(book.favours).reduce((s, n) => s + n, 0);
      if (hours >= T.goodTurn.h && owed < 5 && book.word >= 25) {
        const c = H.members.filter((m) => !m.fixed && !m.speaker && m.id !== H.youId && !(book.favours[m.id] > 0) && book.known[`${H.parl}|${m.id}`]).map((m) => ({ m, u: H.person(m).loyal + (m.party === H.party ? 6 : 0) })).sort((a, b) => a.u - b.u)[0];
        if (c) { hours -= T.goodTurn.h; book.favours[c.m.id] = 1; book.trust[c.m.id] = R.clamp((book.trust[c.m.id] ?? 40) + T.goodTurn.trust, 0, 100); out.goodTurns++; }
      }
    }
    if (hours <= 1) out.short++;
    out.words.push(Math.round(book.word)); out.standing.push(Math.round(book.standing));
  }
  out.kept = book.kept; out.broken = book.broken; out.lapsed = book.promises.filter((p) => p.status === 'lapsed').length; out.made = book.promises.length; out.book = book; return out;
}
export function summary(runs) {
  const V = runs.flatMap((r) => r.votes), n = V.length, w = V.filter((v) => v.won).length, av = (f) => runs.reduce((s, r) => s + f(r), 0) / runs.length;
  const big = V.filter((v) => v.imp >= 3), S = V.reduce((s, v) => s + v.imp * v.won, 0), M = V.reduce((s, v) => s + v.imp, 0);
  return { n, won: w / n, score: S / M, bigN: big.length, bigWon: big.filter((v) => v.won).length / big.length, changed: V.filter((v) => v.changed).length / n, helped: V.filter((v) => v.changed && v.won).length / n, hurt: V.filter((v) => v.changed && !v.won).length / n, close: V.filter((v) => Math.abs(v.m) <= 4).length / n, hours: V.reduce((s, v) => s + v.used, 0) / n, made: av((r) => r.made), kept: av((r) => r.kept), broken: av((r) => r.broken), called: av((r) => r.called), word: av((r) => r.words.at(-1)), standing: av((r) => r.standing.at(-1)), short: av((r) => r.short) };
}
