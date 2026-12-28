// The Question that binds: five named people and one idea. Argument only (no promises, no favours), and one written piece that reaches everybody whose reason it answers at half strength.
const RIV=+(process.env.RIV||4);
import * as Ch from './chairs.mjs'; import * as R from './rules.mjs';
const f=(x)=>(100*x).toFixed(0).padStart(3)+'%'; const N=600;
const start=(seed,D,trust)=>{ const r=R.rng(seed,'q'); return ['a','b','c','d','e'].map((id)=>({ id, L:D+r.normal(0,8), them:0, trust: trust+r.normal(0,12), heads:1 })); };
const BOTS={
  silent:()=>0,
  aide:(H,C,b,round)=>Ch.BOTS.aide(H,C,b,round),
  argue:(H,C,b,round,hours)=>{ let left=hours; for(;left>=2;){ const V=Ch.reading(H,C); let best=null; for(const q of V.rows){ const m={k:'argue'}; if (q.x.pushes.some((p)=>p.by==='you'&&p.k==='argue'&&p.round===round)) continue; const w=Ch.worthIn(H,C,q.x,m,1,b,H.person(q.x.m),'you'); const u=V.swing(q,w); if(!best||u>best.u) best={u,x:q.x,m}; } if(!best||best.u<0.004) break; Ch.push(H,C,best.x,best.m,1,b,H.person(best.x.m),round,'you'); left-=2; } return hours-left; },
  essay:(H,C,b,round,hours)=>{ let left=hours; if(round===0){ for(const x of C.mem){ if(!x.answers) continue; const w=Ch.worthIn(H,C,x,{k:'argue'},1,b,H.person(x.m),'you')*0.5; x.S+=w; x.n[1]++; } left-=6; } return (hours-left)+(left>=2?BOTS.argue(H,C,b,round,left):0); },
};
for (const push of [0.4,0.5]) { Ch.setK({ push }); console.log('push x'+push);
  for (const D of [-10,-5,0,5,10]) { const o={}; for (const bot of Object.keys(BOTS)) { let w=0,used=0; for (let s=1;s<=N;s++){ const book=R.newBook(); const H=Ch.house({seed:s,book}); const C=Ch.open({seed:s,id:'q',week:1,people:start(s,D,50)}); const rr=R.rng(s,'ans'); for(const x of C.mem) x.answers=rr.chance(0.5); for(let r=0;r<2;r++){ Ch.rivalFortnight(H,C,r,RIV,undefined,'argue'); used+=BOTS[bot](H,C,book,r,7)||0; } if (Ch.decide(H,C,{}).won) w++; } o[bot]=f(w/N)+' '+(used/N).toFixed(0)+'h'; } console.log('  start',String(D).padStart(3),JSON.stringify(o)); } }
