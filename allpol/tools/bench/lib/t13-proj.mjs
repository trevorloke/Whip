// Only the government's side may promise a project, whoever is asking. Does the table of close votes still stand? Normal setting, unseen games.
import * as R from './rules.mjs'; import { INV, keepReal } from './house.mjs'; import { career, summary } from './bench.mjs';
const [a = '221', b = '260'] = process.argv.slice(2); const f = (x) => (100 * x).toFixed(0);
keepReal(); INV.n = 56;
for (const projGov of [false, true]) { R.setT({ invHold: -8, realHold: 6, stayAway: true, stays: 1, brokerHours: { big: 3, small: 3 }, colleague: 2, projGov });
  const o = {}; for (const p of ['nothing', 'cheapest', 'sheet5']) { const rs = []; for (let s = +a; s <= +b; s++) rs.push(career(s, p)); o[p] = summary(rs); o[p].kept = rs.reduce((n, r) => n + r.kept, 0) / rs.length; o[p].broken = rs.reduce((n, r) => n + r.broken, 0) / rs.length; }
  console.log('only the government promises projects:', projGov, '| votes', o.nothing.n, '| won: silent', f(o.nothing.won), 'cheapest', f(o.cheapest.won), 'careful', f(o.sheet5.won), '| changed by careful', f(o.sheet5.changed), '| kept', o.sheet5.kept.toFixed(1), 'broken', o.sheet5.broken.toFixed(1)); }
