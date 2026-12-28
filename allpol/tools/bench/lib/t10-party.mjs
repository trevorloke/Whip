// Does the vote work for a member of a small party? The same games, with the player seated in each party in turn. Normal setting.
import * as R from './rules.mjs'; import { INV, keepReal } from './house.mjs'; import { career, summary } from './bench.mjs';
const [a = '221', b = '250'] = process.argv.slice(2); const f = (x) => (100 * x).toFixed(0);
keepReal(); INV.n = 56; R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 1, brokerHours: { big: 3, small: 3 }, colleague: 2 });
for (const party of ['PC', 'LIB', 'NDP', 'SC']) {
  const o = {};
  for (const p of ['nothing', 'cheapest', 'sheet5']) { const rs = []; for (let s = +a; s <= +b; s++) { try { rs.push(career(s, p, { party })); } catch (e) { if (p === 'nothing') console.log(party, s, String(e).slice(0, 90)); } } o[p] = summary(rs); o[p].turns = rs.map((r) => new Set(r.votes.map((v) => Math.floor((v.week - 1) / 2))).size).sort((x, y) => x - y); o[p].kept = rs.reduce((n, r) => n + r.kept, 0) / rs.length; }
  console.log(party.padEnd(4), 'votes a game', (o.nothing.n / (b - a + 1)).toFixed(1), '| won: silent', f(o.nothing.won), 'cheapest', f(o.cheapest.won), 'careful', f(o.sheet5.won), '| changed by careful', f(o.sheet5.changed), '| turns with one, middle game', o.nothing.turns[Math.floor(o.nothing.turns.length / 2)], '| words kept', o.sheet5.kept.toFixed(1));
}
