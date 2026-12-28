import { loadWorld } from '/home/user/whip/allpol/engine/api.js'; import fs from 'node:fs';
import { confidenceCount } from '/home/user/whip/allpol/engine/confidence.js'; import { regard, relOf } from '/home/user/whip/allpol/engine/npc.js';
const world=await loadWorld(); const s=JSON.parse(fs.readFileSync(process.argv[2])); const p=s.player;
console.log('week',s.week,s.date,p.name,p.party,world.ridingById[p.ridingId]?.name,'| meters',JSON.stringify(p.meters));
console.log('gov',JSON.stringify(s.government)); console.log('seats',Object.entries(s.parties).map(([k,v])=>k+':'+v.seats).join(' '),'polls',JSON.stringify(s.polls?.latest?.avg));
console.log('pending',JSON.stringify(s.house.pendingVotes.map((v)=>({w:v.week,m:v.motion,c:v.confidence}))));
try { console.log('count',JSON.stringify(confidenceCount(s,world)).slice(0,900)); } catch(e) { console.log('count',e.message); }
console.log('rivals',(p.rivals||[]).map((id)=>(world.npcs[id]?.name||s.generated[id]?.name)+' '+(world.npcs[id]?.riding||'')));
for (const [id,x] of Object.entries(s.generated)) console.log(' ',id,x.name,'|',x.role,'|',x.party,'|',(x.traits||[]).join(','),'| born',x.born,'| hook',x.hook,'| reg',Math.round(regard(s,world,id)),'| mem',relOf(s,id).memory.map((m)=>m.what).join('; ').slice(0,160));
console.log('riding keys',(JSON.stringify(s.riding)||'none').slice(0,2500)); console.log('promises',(JSON.stringify(p.promises)||'none').slice(0,1500)); console.log('posts',JSON.stringify(p.posts)); console.log('staff',JSON.stringify(p.staff||s.office?.staff||null)?.slice(0,900)); console.log('association',JSON.stringify(p.association||s.association||null)?.slice(0,700));
console.log('calendar',JSON.stringify(p.calendar||null)?.slice(0,900)); console.log('keys',Object.keys(s).join(' ')); console.log('pkeys',Object.keys(p).join(' '));
