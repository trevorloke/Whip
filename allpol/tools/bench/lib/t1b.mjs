// Does the tested vote still work when only invented back-benchers in thin seats can be bargained with?
import * as R from './rules.mjs'; import { INV, keepReal } from './house.mjs'; import { career, summary } from './bench.mjs';
const [a='221', b='340'] = process.argv.slice(2);
const f=(x)=>(100*x).toFixed(0)+'%';
keepReal(); const SET=JSON.parse(process.argv[4]||'[[56,-8,6,0],[56,-8,6,1]]');
for (const [n, inv, real, stay, stays, big, small, mates] of SET) {
  INV.n=n; R.setT({ invHold: inv, realHold: real, stayAway: !!stay, stays: +stays || 0, brokerHours: { big: big || 4, small: small || 3 }, colleague: mates ?? 2 });
  const o={}; for (const p of ['nothing','cheapest','sheet5','ahead']) { const rs=[]; for (let s=+a;s<=+b;s++) rs.push(career(s,p)); o[p]=summary(rs); o[p].turns=rs.map(r=>new Set(r.votes.map(v=>Math.floor((v.week-1)/2))).size).sort((x,y)=>x-y); }
  const q=(p,z)=>o[p].turns[Math.floor(z*(o[p].turns.length-1))];
  console.log(`invented ${String(n).padStart(2)} hold ${inv}/${real}${stay?' stay away on confidence':''}${stays?', he never goes home early '+stays+' hours '+(big||4)+'/'+(small||3)+' colleague '+(mates??2):''}: votes a game ${(o.nothing.n/(b-a+1)).toFixed(1)} | won: silent ${f(o.nothing.won)} cheapest ${f(o.cheapest.won)} five names ${f(o.sheet5.won)} all names ${f(o.ahead.won)} | changed by five names ${f(o.sheet5.changed)} | confidence: silent ${f(o.nothing.bigWon)} five names ${f(o.sheet5.bigWon)} (${o.nothing.bigN} votes) | turns with a live vote p10 ${q('nothing',.1)} median ${q('nothing',.5)} p90 ${q('nothing',.9)} | hours ${o.sheet5.hours.toFixed(1)} kept ${o.sheet5.kept.toFixed(1)} broken ${o.sheet5.broken.toFixed(1)}`);
}
