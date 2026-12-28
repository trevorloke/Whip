// A Prime Minister's choice: the same government bill called as it is, or made a matter of confidence. Nobody works it. Party lines stay as they were recorded.
import * as R from './rules.mjs'; import { INV, keepReal, load, makeHouse, sideOf } from './house.mjs';
import { play, newBroker } from './bench.mjs'; import { PLAYERS } from './players.mjs';
const [a = '221', b = '250'] = process.argv.slice(2);
keepReal(); INV.n = 56; R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 1, brokerHours: { big: 3, small: 3 }, colleague: 2 });
const rows = [];
for (let s = +a; s <= +b; s++) {
  const L = load(s);
  for (const v of L.votes) {
    if (!v.minority || v.sponsor !== 'government' || v.confidence || v.free) continue;
    const H = makeHouse(L, { party: v.gov }); if (!H.at(v)) continue;
    const go = (vv) => { const book = R.newBook(); H.book = book; const C = R.openVote(H, vv); return { paper: C.paper.m, m: play(H, C, PLAYERS.nothing, { side: 1, book, broker: newBroker(s, v.parl), hoursLeft: 0 }).res.m }; };
    const x = go(v); if (Math.abs(x.paper) > 10) continue;
    const y = go({ ...v, confidence: true });
    rows.push({ p0: x.paper, p1: y.paper, m0: x.m, m1: y.m });
  }
}
const n = rows.length, av = (f) => (rows.reduce((t, r) => t + f(r), 0) / n).toFixed(1), pc = (f) => Math.round(100 * rows.filter(f).length / n);
console.log('bills within ten on paper', n, '| on paper, as it is', av((r) => r.p0), 'on confidence', av((r) => r.p1), '| at the bells', av((r) => r.m0), av((r) => r.m1));
console.log('carried as it is', pc((r) => r.m0 > 0), 'on confidence', pc((r) => r.m1 > 0), '| lost, but saved by confidence', pc((r) => r.m0 <= 0 && r.m1 > 0), '| carried, but lost on confidence', pc((r) => r.m0 > 0 && r.m1 <= 0));
const lost = rows.filter((r) => r.p0 < 0 && r.p0 >= -5); console.log('lost by one to five on paper:', lost.length, 'carried as it is', Math.round(100 * lost.filter((r) => r.m0 > 0).length / lost.length), 'on confidence', Math.round(100 * lost.filter((r) => r.m1 > 0).length / lost.length));
