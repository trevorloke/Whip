// Find a real recorded bill for a Prime Minister's fortnight: lost by a few as it is, about level with the government staked on it.
import * as R from '../rules.mjs'; import { INV, keepReal, load, makeHouse } from '../house.mjs';
keepReal(); INV.n = 56; R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 1, brokerHours: { big: 3, small: 3 }, colleague: 2 });
const [a = '221', b = '300'] = process.argv.slice(2);
for (let s = +a; s <= +b; s++) { const L = load(s);
  for (const v of L.votes) { if (!v.minority || v.sponsor !== 'government' || v.confidence || v.free) continue; const H = makeHouse(L, { party: v.gov }); if (!H.at(v)) continue;
    const p = (vv) => { H.book = R.newBook(); return R.openVote(H, vv).paper; }; const x = p(v), y = p({ ...v, confidence: true });
    if (x.m >= -4 && x.m <= -2 && y.m >= -1 && y.m <= 1) console.log(s, 'week', v.week, 'parl', v.parl, v.gov, v.id, '|', (v.motion || '').slice(0, 70), '| as it is', x.y, x.n, x.a, '| staked', y.y, y.n, y.a, '| lines', JSON.stringify(v.lines)); } }
