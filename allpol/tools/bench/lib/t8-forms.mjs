// The same count for the other positions. Three forms, one arithmetic:
//  council  : ten councillors and a mayor who votes only to break a tie (mayor, union executive, board of nine)
//  confirm  : five people who know; two must say yes before the deadline (reporter)
//  hall     : five named people who bring people with them, and a floor that comes by itself (nomination, ratification vote, delegates)
// node t8-forms.mjs [N] ; prints how often each kind of player carries it, by how far ahead or behind he starts
import * as R from './rules.mjs'; import * as Ch from './chairs.mjs';
const N=+(process.argv[2]||300); const f=(x)=>String(Math.round(100*x)).padStart(3);
const FORMS={
  council:{ people:(r,D)=>Array.from({length:10},(_,i)=>({ id:'c'+i, L:50+D+r.normal(0,9), them:50, trust:48+r.normal(0,10), heads:1 })), rival:4, won:(z)=>z.y>=z.n },
  confirm:{ people:(r,D)=>Array.from({length:5},(_,i)=>({ id:'s'+i, L:50+D+r.normal(0,9), them:50, trust:48+r.normal(0,12), heads:1 })), rival:3, won:(z)=>z.y>=2 },
  hall:{ people:(r,D)=>[30,24,18,14,10].map((heads,i)=>({ id:'h'+i, L:50+D+r.normal(0,9), them:50, trust:48+r.normal(0,12), heads })), rival:3, loose:(D)=>D*1.6, looseSd:14, won:(z)=>z.won },
};
const book0=()=>R.newBook();
for (const [name,F] of Object.entries(FORMS)) { console.log('\n'+name+', the rival has '+F.rival+' h a fortnight, two fortnights of at most 7 h');
  for (const D of (name==='confirm'?[-15,-10,-5,0,5]:[-10,-5,0,5,10])) { const o=[]; for (const bot of ['none','aide','biggest','cheapest','careful']) { let w=0,h=0,p=0; for (let s=1;s<=N;s++) { const r=R.rng(s,'form',name); const H=Ch.house({ seed:s, book:book0() }); const C=Ch.open({ seed:s, id:name, week:1, people:F.people(r,D), loose:F.loose?F.loose(D):0, looseSd:F.looseSd||0 }); const z=Ch.run(H,C,bot,{ rival:F.rival }); if (F.won(z)) w++; h+=z.used; p+=z.promises; } o.push(`${bot} ${f(w/N)} (${(h/N).toFixed(0)}h ${(p/N).toFixed(1)}p)`); } console.log('  start',String(D).padStart(3),'|',o.join(' | ')); } }
