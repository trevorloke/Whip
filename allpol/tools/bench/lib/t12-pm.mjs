// Does a Prime Minister have a real choice? The same bills, called as they are or with the government staked on them, for a silent and for a careful Prime Minister with seven evening hours.
import * as R from './rules.mjs'; import { INV, keepReal, load, makeHouse } from './house.mjs';
import { play, newBroker } from './bench.mjs'; import { PLAYERS } from './players.mjs';
const [a = '221', b = '260', N = '3'] = process.argv.slice(2);
keepReal(); INV.n = 56; R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 1, brokerHours: { big: 3, small: 3 }, colleague: 2, eveningHours: 7, projGov: process.env.PG !== "0" });
const rows = [];
for (let s = +a; s <= +b; s++) { const L = load(s);
  for (const v of L.votes) { if (!v.minority || v.sponsor !== 'government' || v.confidence || v.free) continue; const H = makeHouse(L, { party: v.gov }); if (!H.at(v)) continue;
    const go = (vv, p, salt) => { H.salt = salt; const book = R.newBook(); book.standing = 70; book.word = 60; H.book = book; const C = R.openVote(H, vv); return { paper: C.paper.m, w: play(H, C, PLAYERS[p], { side: 1, book, broker: newBroker(s, v.parl), hoursLeft: 21 }).res.carried ? 1 : 0 }; };
    const c = { ...v, confidence: true }, x = go(v, 'nothing', 0); if (Math.abs(x.paper) > 10) continue;
    const r = { paper: x.paper, s0: 0, s1: 0, c0: 0, c1: 0 }; r.staked = go(c, 'nothing', 0).paper;
    for (let k = 1; k <= +N; k++) { r.s0 += go(v, 'nothing', k).w / N; r.s1 += go(c, 'nothing', k).w / N; r.c0 += go(v, 'sheet5', k).w / N; r.c1 += go(c, 'sheet5', k).w / N; }
    rows.push(r); } }
const show = (t, z) => { const n = z.length; if (!n) return; const m = (k) => String(Math.round(100 * z.reduce((q, r) => q + r[k], 0) / n)).padStart(3); console.log(t.padEnd(26), 'bills', String(n).padStart(4), '| silent: as it is', m('s0'), 'staked', m('s1'), '| careful: as it is', m('c0'), 'staked', m('c1')); };
show('all within ten', rows); for (const [lo, hi] of [[-10, -6], [-5, -4], [-3, -2], [-1, 1], [2, 5], [6, 10]]) show(`${lo} to ${hi} on paper`, rows.filter((r) => r.paper >= lo && r.paper <= hi));
console.log('better staked, for the careful one, by ten in 100 or more:', Math.round(100 * rows.filter((r) => r.c1 - r.c0 >= 0.1).length / rows.length), 'worse:', Math.round(100 * rows.filter((r) => r.c0 - r.c1 >= 0.1).length / rows.length));
