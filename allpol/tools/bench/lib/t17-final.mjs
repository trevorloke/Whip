// The table of B5 with every final rule at once: the longer list of kept seats, the government's side alone promises projects, both fixers stay to the end on confidence.
// node t17-final.mjs [first seed] [last seed]
import * as R from './rules.mjs'; import { INV, keepReal } from './house.mjs'; import { career, summary } from './bench.mjs';
const [a = '221', b = '300'] = process.argv.slice(2); const f = (x) => String(Math.round(100 * x)).padStart(3);
console.log('kept seats', keepReal().size, '| games', b - a + 1); INV.n = 56;
for (const [name, hrs, mates] of [['Easy', 2, 4], ['Normal', 3, 2], ['Hard', 4, 2]]) {
  R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 2, brokerHours: { big: hrs, small: hrs }, colleague: mates, projGov: true });
  const o = {}; for (const p of ['nothing', 'cheapest', 'sheet5']) { const rs = []; for (let s = +a; s <= +b; s++) rs.push(career(s, p)); o[p] = summary(rs); }
  console.log(name.padEnd(7), 'votes', o.nothing.n, '| won: silent', f(o.nothing.won), 'cheapest', f(o.cheapest.won), 'careful', f(o.sheet5.won), '| changed', f(o.sheet5.changed), '| confidence: silent', f(o.nothing.bigWon), 'careful', f(o.sheet5.bigWon), `(${o.nothing.bigN})`, '| hours', o.sheet5.hours.toFixed(1), 'kept', o.sheet5.kept.toFixed(1), 'broken', o.sheet5.broken.toFixed(1));
}
console.log('done');
