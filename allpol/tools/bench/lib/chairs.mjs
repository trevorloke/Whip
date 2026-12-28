// A COUNT OF A FEW NAMED PEOPLE, by the same rule as the House: one number for each person, a band in the middle that
// means "has not said", the same moves, the same promises, the same fading. Used for a post (five who decide), a hall
// (five who bring people with them) and an idea (five round a table). `heads` is what each person is worth in the count.
import * as R from './rules.mjs';
export const K = {
  band: 6, look: 1, trust: 4, sd: 5, wobble: 3,
  push: 0.4,                                  // no whip holds these people, so a push is worth less than on a member whose party has told him how to vote
  talk: [1, 0.6, 0.35, 0.2, 0.2],              // they talk to each other: your second promise in one contest is worth less than your first
  rounds: 2, hours: 7, rival: 3,             // the hours each side has in a fortnight
  kinds: ['project', 'vote', 'seat', 'visit', 'file', 'cover', 'credit'],
  loose: 0,                                    // people who come with nobody: their margin for you, before luck
};
export const setK = (p) => Object.assign(K, p);
const phi = R.phi, clamp = R.clamp;
/** people: [{id, name, L (your standing in what he looks at), them (the rival's), heads, trust, wants?, bar?}] */
export function open({ seed, id, week, people, loose = 0, looseSd = 0 }) {
  const mem = people.map((p) => {
    const r = R.rng(seed, id, p.id);
    const look = K.look * (p.L - p.them), own = r.normal(0, K.sd) + (p.trust - 50) / K.trust;
    const S = look + own;
    return { id: p.id, m: { id: p.id, party: 'us', riding: { prov: 'ON' }, margin: 15 }, p, heads: p.heads ?? 1, line: 'free', S, S0: S, band: K.band, away: false, fixed: false, parts: { view: own + look * 0.4, ride: 0, fear: 0, line: 0 }, pushes: [], n: { 1: 0, [-1]: 0 } };
  });
  return { v: { id, parl: 1 }, conf: 'ordinary', kind: 'chairs', mem, week, loose, looseSd, pairs: { 1: 0, [-1]: 0 } };
}
export function house({ seed, book, rivalStyle = 'steady' }) {
  const cache = {};
  const person = (m) => (cache[m.id] ||= (() => { const q = R.rng(seed, 'want', m.id); const a = q.pick(K.kinds), b = q.pick(K.kinds.filter((k) => k !== a)); const x = q.next(); return { loyal: 0, wants: [a, b], bar: x < 0.14 && !['project', 'seat'].includes(a) ? 'bought' : x < 0.3 ? 'pushed' : null }; })());
  return { seed, parl: 1, party: 'us', otherParty: 'us', side: 1, book, canProject: true, members: [], person, brokerStyle: rivalStyle };
}
/** What each side can see: the same error as for one's own bench in the House. */
export function reading(H, C, { sounded = true } = {}) {
  let mu = C.loose, va = C.looseSd ** 2; const rows = [];
  for (const x of C.mem) {
    const e = x.sounded ? 3 : 6, err = R.rng(H.seed, C.v.id, x.id, 'err').normal(0, 1) * e * 0.75;
    let S = x.S + err, sd = Math.sqrt(e * e * 0.5 + K.wobble ** 2);
    const [y, n] = R.odds(S, x.band, sd), h = x.heads;
    mu += h * (y - n); va += h * h * (y + n - (y - n) ** 2); rows.push({ x, S, sd, y, n });
  }
  const win = (m, v) => 1 - phi((0 - m) / Math.sqrt(Math.max(0.3, v)));
  const P = win(mu, va);
  const swing = (r, d) => { const [y, n] = R.odds(r.S + d, r.x.band, r.sd), h = r.x.heads; return win(mu + h * ((y - n) - (r.y - r.n)), va + h * h * ((y + n - (y - n) ** 2) - (r.y + r.n - (r.y - r.n) ** 2))) - P; };
  return { mu, va, P, rows, swing };
}
/** What a move is worth here: the House's own number, scaled, and thinner for each promise you have already made in this room. */
export function worthIn(H, C, x, m, side, book, P, by) {
  const w = R.worth(H, C, x, m, side, book, P) * K.push; if (m.k !== 'promise' || w <= 0) return w;
  const n = C.mem.reduce((s, y) => s + y.pushes.filter((p) => p.by === by && p.k === 'promise').length, 0); return w * K.talk[Math.min(n, K.talk.length - 1)];
}
export function push(H, C, x, m, side, book, P, round, by) {
  const n = worthIn(H, C, x, m, side, book, P, by) * side; if (m.k === 'favour') book.favours[x.id]--;
  x.n[side]++; x.pushes.push({ by, side, k: m.k, kind: m.kind || null, n, round, heard: {}, before: x.S }); x.S += n; return n;
}
const menu = [{ k: 'argue' }, ...K.kinds.map((kind) => ({ k: 'promise', kind })), { k: 'favour' }];
export function rivalFortnight(H, C, round, hours = K.rival, book = (C.rbook ||= R.newBook({ standing: 60, word: 55 })), only = null) {
  let left = hours; const did = [], r = R.rng(H.seed, C.v.id, 'rival', round);
  while (left >= 2) {
    const V = reading(H, C); let best = null;
    for (const q of V.rows) for (const m of [{ k: 'argue' }, { k: 'promise', kind: r.chance(0.6) ? H.person(q.x.m).wants[0] : r.pick(K.kinds) }]) {
      if (only && m.k !== only) continue;
      if (!R.legal(H, C, q.x, m, -1, book, round, 'rival')) continue;
      const w = worthIn(H, C, q.x, m, -1, book, H.person(q.x.m), 'rival'); if (w <= 0) continue;
      const u = -V.swing(q, -w) * (1 + 0.25 * r.normal(0, 1)); if (!best || u > best.u) best = { u, x: q.x, m };
    }
    if (!best || best.u < 0.003) break;
    const n = push(H, C, best.x, best.m, -1, book, H.person(best.x.m), round, 'rival'); did.push({ id: best.x.id, ...best.m, n }); left -= 2;
  }
  return did;
}
/** How much nearer to a yes a push brings a person, whatever it does to the total tonight. */
const lift = (q, d) => { const [y, n] = R.odds(q.S + d, q.x.band, q.sd); return ((y - n) - (q.y - q.n)) * 0.2; };
export const BOTS = {
  none: () => 0,
  /** What an aide can do in your name: speak to the two people nearest to making up their minds. No promises. */
  aide(H, C, book, round) { let left = 4; for (const q of reading(H, C).rows.sort((a, b) => Math.abs(a.S) - Math.abs(b.S))) { if (left < 2) break; if (R.legal(H, C, q.x, { k: 'argue' }, 1, book, round)) { const n = worthIn(H, C, q.x, { k: 'argue' }, 1, book, H.person(q.x.m), 'you') * 0.7; q.x.S += n; q.x.n[1]++; q.x.pushes.push({ by: 'you', side: 1, k: 'argue', n, round, before: q.x.S - n, heard: {} }); left -= 2; } } return 4 - left; },
  /** The biggest name first, always: a promise of whatever he wants. */
  biggest(H, C, book, round, hours) { let left = hours; for (const x of [...C.mem].sort((a, b) => b.heads - a.heads || a.id.localeCompare(b.id))) { if (left < 2) break; const m = { k: 'promise', kind: H.person(x.m).wants[0] }; if (!x.sounded) { x.sounded = true; left -= 1; } if (left >= 2 && R.legal(H, C, x, m, 1, book, round)) { push(H, C, x, m, 1, book, H.person(x.m), round, 'you'); left -= 2; } } return hours - left; },
  /** Whoever is nearest to yes, with an argument, then a promise. */
  cheapest(H, C, book, round, hours) { let left = hours; for (let g = 0; g < 6 && left >= 2; g++) { const q = reading(H, C).rows.filter((q) => q.S < q.x.band + 2).sort((a, b) => b.S - a.S).find((q) => [{ k: 'argue' }, { k: 'promise', kind: 'credit' }].some((m) => R.legal(H, C, q.x, m, 1, book, round))); if (!q) break; const m = R.legal(H, C, q.x, { k: 'argue' }, 1, book, round) ? { k: 'argue' } : { k: 'promise', kind: 'credit' }; push(H, C, q.x, m, 1, book, H.person(q.x.m), round, 'you'); left -= 2; } return hours - left; },
  /** Reads the count, asks what people want, weighs what a promise will cost. */
  careful(H, C, book, round, hours) {
    let left = hours;
    for (let g = 0; g < 8 && left > 0; g++) {
      const V = reading(H, C); if (V.P > 0.95) break; let best = null;
      for (const q of V.rows) {
        const x = q.x, P = H.person(x.m); let top = 0;
        for (const m of menu) {
          if (!R.legal(H, C, x, m, 1, book, round)) continue;
          const w = x.sounded || m.k === 'argue' ? worthIn(H, C, x, m, 1, book, P, 'you') : m.k === 'promise' ? worthIn(H, C, x, m, 1, book, { wants: [null, m.kind], bar: null }, 'you') * 0.7 : 0;
          if (w <= 0) continue; const d = V.swing(q, w) + 0.25 * lift(q, w); top = Math.max(top, d / 2);
          const c = m.k === 'promise' ? R.T.kinds[m.kind].h * 0.003 + R.T.kinds[m.kind].s * 0.003 : m.k === 'favour' ? 0.06 : 0;
          if (R.T.h[m.k] <= left) { const u = (d - c) / R.T.h[m.k] - 0.004; if (u > 0 && (!best || u > best.u)) best = { u, x, m }; }
        }
        if (!x.sounded && left >= 3) { const u = top * 1.25 - 0.004; if (u > 0 && (!best || u > best.u)) best = { u, x, m: { k: 'sound' } }; }
      }
      if (!best) break;
      if (best.m.k === 'sound') { best.x.sounded = true; left -= 1; } else { push(H, C, best.x, best.m, 1, book, H.person(best.x.m), round, 'you'); left -= R.T.h[best.m.k]; }
    }
    return hours - left;
  },
};
/** The day it is decided. Returns {won, y, n, how} ; a level count goes to whoever holds the pen. */
export function decide(H, C, { salt = 0, pen = null } = {}) {
  let y = 0, n = 0; const how = {};
  for (const x of C.mem) { const S = x.S + R.rng(H.seed, C.v.id, x.id, 'day', salt).normal(0, K.wobble); const s = S > x.band ? 1 : S < -x.band ? -1 : 0; how[x.id] = { s, S }; if (s > 0) y += x.heads; else if (s < 0) n += x.heads; }
  const loose = C.loose + R.rng(H.seed, C.v.id, 'loose', salt).normal(0, C.looseSd); if (loose > 0) y += loose; else n -= loose;
  const penS = pen ? how[pen].S : y - n; return { y, n, how, won: y > n || (y === n && penS > 0), level: y === n };
}
export function run(H, C, bot, { rounds = K.rounds, hours = K.hours, rival = K.rival, pen = null, book = H.book } = {}) {
  let used = 0; const log = [];
  for (let r = 0; r < rounds; r++) { log.push(rivalFortnight(H, C, r, rival)); used += BOTS[bot](H, C, book, r, hours) || 0; }
  return { ...decide(H, C, { pen }), used, promises: C.mem.flatMap((x) => x.pushes.filter((p) => p.by === 'you' && p.k === 'promise')).length, log };
}
