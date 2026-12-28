// How often would a plain rule of the whip's name the better choice for a Prime Minister: leave it alone when it is lost by three or fewer, stake it when it is lost by four or more?
import * as R from './rules.mjs'; import { INV, keepReal, load, makeHouse } from './house.mjs';
import { play, newBroker } from './bench.mjs'; import { PLAYERS } from './players.mjs';
const [a = '221', b = '245', N = '12'] = process.argv.slice(2);
keepReal(); INV.n = 56; R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 1, brokerHours: { big: 3, small: 3 }, colleague: 2, eveningHours: 7, projGov: true });
const rows = [];
for (let s = +a; s <= +b; s++) { const L = load(s);
  for (const v of L.votes) { if (!v.minority || v.sponsor !== 'government' || v.confidence || v.free) continue; const H = makeHouse(L, { party: v.gov }); if (!H.at(v)) continue;
    const go = (vv, salt) => { H.salt = salt; const book = R.newBook(); book.standing = 70; book.word = 60; H.book = book; const C = R.openVote(H, vv); return { paper: C.paper.m, w: play(H, C, PLAYERS.sheet5, { side: 1, book, broker: newBroker(s, v.parl), hoursLeft: 21 }).res.carried ? 1 : 0 }; };
    const c = { ...v, confidence: true }, H0 = go(v, 0); if (H0.paper > 0 || H0.paper < -10) continue; let x = 0, y = 0; for (let k = 1; k <= +N; k++) { x += go(v, k).w / N; y += go(c, k).w / N; } rows.push({ p: H0.paper, x, y }); } }
for (const cut of [-3, -4, -5]) { const z = rows.filter((r) => Math.abs(r.y - r.x) >= 0.2); const ok = z.filter((r) => (r.p <= cut) === (r.y > r.x)); console.log(`stake it at ${cut} or worse: right in ${ok.length} of ${z.length} bills where it matters by 20 in 100 or more (${Math.round(100 * ok.length / z.length)} in 100); all bills ${rows.length}`); }
const g = (lo, hi) => { const z = rows.filter((r) => r.p >= lo && r.p <= hi); return `${lo}..${hi}: n ${z.length} as it is ${Math.round(100 * z.reduce((q, r) => q + r.x, 0) / z.length)} staked ${Math.round(100 * z.reduce((q, r) => q + r.y, 0) / z.length)}`; };
for (let p = -8; p <= 0; p++) console.log(g(p, p));
