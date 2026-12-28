// Produce a real engine state on the eve of the December 1979 confidence vote and print the people in it.
// node state.mjs <archetype> <seed> <stopWeek>
import { loadWorld, newGame, applyArchetype } from '/home/user/whip/allpol/engine/api.js';
import { memoryStore } from '/home/user/whip/allpol/engine/save.js';
import { partyLine, members, confidenceStance } from '/home/user/whip/allpol/engine/house.js';
import { confidenceCount, appetite } from '/home/user/whip/allpol/engine/confidence.js';
import { regard, regardView, relOf } from '/home/user/whip/allpol/engine/npc.js';
import fs from 'node:fs';
const [arch='pc_south_shore_fisheries', seedA='1979', stop='27'] = process.argv.slice(2);
const world = await loadWorld();
const g = await newGame(world, applyArchetype(world, arch), { seed:+seedA, gmMode:'desk', store: memoryStore() });
g.noAutosave = true;
while (g.state.week < +stop) {
  g.useSuggestion();
  for (const v of g.state.house.pendingVotes) { const l = partyLine(g.state, v); g.setVote(v.id, l==='free'?'yea':l); }
  await g.endWeek(); g.nextWeek();
}
const s=g.state,p=s.player;
console.log('week',s.week,s.date,'player',p.name,p.party,world.ridingById[p.ridingId]?.name,'pos',p.position);
console.log('meters',JSON.stringify(p.meters));
console.log('hours',JSON.stringify(p.hours).slice(0,1500));
console.log('gov',JSON.stringify(s.government));
console.log('seats',Object.entries(s.parties).map(([k,v])=>k+':'+v.seats).join(' '));
console.log('polls',JSON.stringify(s.polls?.latest?.avg));
console.log('pending',JSON.stringify(s.house.pendingVotes,null,0));
const c=confidenceCount(s,world); console.log('count',JSON.stringify(c));
console.log('rivals',(p.rivals||[]).map(id=>world.npcs[id]?.name+' merit '+s.npcs[id].merit+' '+world.npcs[id].riding));
console.log('generated:'); for(const [id,x] of Object.entries(s.generated)) console.log(' ',id,x.name,'|',x.role,'|',x.party,'|',x.traits,'|hook',x.hook,'|reg',regard(s,world,id).toFixed(0),'trust',relOf(s,id).trust,'| mem',relOf(s,id).memory.map(m=>m.what+'('+m.effect+')').join('; '));
console.log('people keys',JSON.stringify(p.people||s.riding?.people||{}));
console.log('promises',JSON.stringify(p.promises)); console.log('posts',JSON.stringify(p.posts));
console.log('state keys',Object.keys(s).join(','));
fs.writeFileSync(`state-${arch}-${seedA}-w${s.week}.json`,JSON.stringify(s));
