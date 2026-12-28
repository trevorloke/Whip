// How many fortnights have a count the player can still move? And how soon does the first one come?
import { load, makeHouse } from './house.mjs'; import * as R from './rules.mjs'; import { isOpen } from './bench.mjs';
const [a='221', b='250', T='78'] = process.argv.slice(2); const rows=[]; const first={};
for (let seed=+a; seed<=+b; seed++) { const L=load(seed), H=makeHouse(L); H.book=R.newBook(); const n=Math.min(+T,L.turns.length); const live=Array.from({length:n},()=>new Set());
  for (const v of L.votes) { if (v.turn>=n || !H.at(v)) continue; const C=R.openVote(H,v); if (isOpen(H,v,C)) live[v.turn].add('house'); }
  for (let t=0;t<n;t++) if (!live[t].has('house')) { const v0=L.votes.find((v)=>v.turn===t&&!v.minority&&v.sponsor==='government'&&!v.confidence&&v.kind!=='supply'); if (v0&&H.at(v0)) { const v={...v0,id:v0.id+'-ctte',committee:true,stage:'committee',money:false}; const C=R.openVote(H,v); if (isOpen(H,v,C)) live[t].add('committee'); } }
  const at=(w,k,back=3)=>{ for (let t=0;t<n;t++){ const [w0,w1]=L.turns[t]; if (w1>=w-back&&w0<=w && !L.turns[t][3]) live[t].add(k);} };
  for (let w=12;w<=156;w+=13) at(w,'post'); for (let w=6;w<=156;w+=13) at(w,'caucus',1); for (const w of [44,96,148]) at(w,'meeting'); for (const w of [88]) at(w,'convention',5);
  for (let t=0;t<n;t++) if (L.turns[t][3]) live[t].add('campaign');
  const gap=(ks)=>{let g=0,m=0;for(const s of live){if([...s].some((k)=>ks.includes(k)))g=0;else m=Math.max(m,++g);}return m;}, share=(ks)=>live.filter((s)=>[...s].some((k)=>ks.includes(k))).length/n;
  const H1=['house','committee'], H2=[...H1,'campaign'], H3=[...H2,'post'], H4=[...H3,'caucus'], H5=[...H4,'meeting','convention'];
  const rec=live.filter((s,t)=>!L.turns[t][2]&&!L.turns[t][3]);
  rows.push({share:[H1,H2,H3,H4,H5].map(share), gap:[H1,H2,H3,H4,H5].map(gap), recess:rec.length, recLive:rec.filter((s)=>s.size).length/rec.length, two:live.filter((s)=>s.size>1).length/n });
  const f=live.findIndex((s)=>s.has('house')); const sit=L.turns.findIndex((x)=>x[2]); first[seed]=[sit+1,f+1,L.turns[f]?.[0]]; }
const med=(x)=>[...x].sort((p,q)=>p-q)[Math.floor(x.length/2)], avg=(x)=>x.reduce((p,q)=>p+q,0)/x.length;
['House and committee','+ campaigns','+ posts every quarter','+ the caucus question every quarter','+ yearly meeting, a convention'].forEach((k,i)=>console.log(k.padEnd(38),'live',(100*avg(rows.map((r)=>r.share[i]))).toFixed(0)+'%','longest gap: median',med(rows.map((r)=>r.gap[i])),'worst',Math.max(...rows.map((r)=>r.gap[i]))));
console.log('recess fortnights with a live count',(100*avg(rows.map((r)=>r.recLive))).toFixed(0)+'%','| two at once',(100*avg(rows.map((r)=>r.two))).toFixed(0)+'%');
console.log('first sitting turn, first workable House vote turn, week:',JSON.stringify(Object.values(first))); console.log('first workable vote within 1 turn of the House opening:',Object.values(first).filter((x)=>x[1]&&x[1]-x[0]<=0).length,'within 2:',Object.values(first).filter((x)=>x[1]&&x[1]-x[0]<=1).length,'of',rows.length);
