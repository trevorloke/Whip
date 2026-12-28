// Which back-bench seats may be held by an invented person from the first day: not in the hand-written cast, no office in 1979, not first tier.
import fs from 'node:fs'; const J=(f)=>JSON.parse(fs.readFileSync('/home/user/whip/allpol/data/'+f)); const arr=(x)=>Array.isArray(x)?x:(x.npcs||x.people||Object.values(x).find(Array.isArray));
const mps=arr(J('npcs-mps.json')), core=new Set(arr(J('npcs-core.json')).map((x)=>x.id)); const rid=Object.fromEntries(J('ridings-1979.json').map((r)=>[r.name,r]));
const ok=mps.filter((m)=>!core.has(m.id)&&!(m.roles1979||[]).length&&!['S','A'].includes(m.tier)); const no=mps.filter((m)=>!ok.includes(m));
const mg=(m)=>rid[m.riding]?.margin1979Pct??99; ok.sort((a,b)=>mg(a)-mg(b));
export const ELIGIBLE=ok.map((m)=>m.id);
if (process.argv[1].endsWith('eligible.mjs')) { console.log('seats',mps.length,'may be invented',ok.length,'kept for the real person',no.length); const by={}; for (const m of ok.slice(0,56)) by[m.party]=(by[m.party]||0)+1; console.log('the thinnest 56 of them by party',by,'widest margin',mg(ok[55])); console.log(ok.slice(0,64).map((m)=>`${m.name} ${m.party} ${m.riding} ${mg(m)}`).join('\n')); console.log('kept real among the 60 thinnest seats:',no.sort((a,b)=>mg(a)-mg(b)).slice(0,30).map((m)=>`${m.name} (${m.riding} ${mg(m)}; ${m.tier}; ${(m.roles1979||[]).map((r)=>r.office||r).join('/')})`).join('; ')); }
