// A real game for the paper play: Nora Breen, PC, Saint John (won by 673 votes). Records the House votes and saves the state each fortnight.
import { loadWorld, newGame, applyArchetype } from '../../prototypes/count/allpol-copy/engine/api.js';
import { memoryStore } from '../../prototypes/count/allpol-copy/engine/save.js';
import { members, partyLine } from '../../prototypes/count/allpol-copy/engine/house.js';
import { ministersNow } from '../../prototypes/count/allpol-copy/engine/ministry.js';
import { card } from '../../prototypes/count/allpol-copy/engine/npc.js';
import { isSitting } from '../../prototypes/count/allpol-copy/engine/time.js';
import fs from 'node:fs';
const [seedA='41', turns='17'] = process.argv.slice(2); const seed=+seedA;
globalThis.__FAST = true; globalThis.__CALL = -8;
const world = await loadWorld();
const c = { ...applyArchetype(world, 'pc_peterborough_teacher'), ridingId:'NB-008', name:'Nora Breen', gender:'f', age:46, family:'married_children', hometown:'Saint John', background:['small_business','municipal'], traits:['workhorse','local_legend','steady_hand'], baggage:[], skills:[{id:'file',file:'transport'},{id:'procedure'},{id:'campaign_mgmt'}], ambitions:['bring_home','finance_external'], gmNote:'Ran Breen and Son, ship chandlers on Water Street, and sat two terms on Common Council.', bio:'', look:null };
const g = await newGame(world, c, { seed, gmMode:'desk', store: memoryStore() }); g.noAutosave = true;
const L = { seed, epochs: [], gen: {}, votes: [], turns: [], falls: [] }; let sig=null;
for (let t=0;t<+turns;t++) {
  const s=g.state, w0=s.week, ms=members(s, world), last=(s.elections||[]).filter((e)=>e.kind!=='by').slice(-1)[0];
  const sg=ms.map((m)=>m.mpId+m.party).join('|')+(last?.week||0);
  if (sg!==sig) { sig=sg; const fixed=new Set([...ministersNow(s, world).map((m)=>m.npcId), ...Object.values(s.parties).map((p)=>p.leaderId), ...Object.values(world.houseOfficers||{})].filter(Boolean));
    L.epochs.push({ week:w0, members: ms.map((m)=>[m.mpId, m.ridingId, m.party, m.speaker?1:0, last?.ridings?.[m.ridingId]?.[2] ?? world.ridingById[m.ridingId]?.marginPct ?? 15]), fixed:[...fixed] });
    for (const m of ms) if (!world.npcs[m.mpId] && m.mpId!==s.player.id && !L.gen[m.mpId]) { const k=card(s, world, m.mpId); if (k) L.gen[m.mpId]={ name:k.name, party:k.party, region:k.region, ideology:k.ideology, traits:k.traits, ambition:k.ambition||null, stats:k.stats, born:k.born, real:false }; } }
  L.playerId=s.player.id;
  for (const v of s.house.pendingVotes.filter((x)=>x.week<=w0+1)) { if (L.votes.some((x)=>x.id===v.id)) continue; const lines={}; for (const k of Object.keys(s.parties)) if ((s.parties[k].seats||0)>0&&k!=='OTH') lines[k]=partyLine(s, v, { party:k });
    const b=v.bill?s.house.leg.bills.find((b)=>b.id===v.bill&&b.parl===s.house.leg.parl):null;
    L.votes.push({ id:v.id, week:v.week, turn:t, ep:L.epochs.length-1, parl:s.parliament||31, gov:s.government?.party, minority:!!s.government?.minority, motion:v.motion, short:v.short||null, kind:v.kind||(v.confidence?'budget':null), sponsor:v.sponsor||'government', confidence:!!v.confidence, issue:v.issue||null, key:b?.key||null, money:!!b?.money, stage:v.stage||null, party:v.party||null, free:!!v.free, lines, avg:{...(s.polls?.latest?.avg||{})}, was:{...(s.lastVote||{PC:35.9,LIB:40.1,NDP:17.9,SC:4.6})}, sec:Object.fromEntries(Object.entries(s.parties).map(([k,p])=>[k,p.leaderSecurity??70])), sinceEl:s.week-(s.lastElectionWeek??-2) }); }
  if ([19,21,23,25,27,29,31,33].includes(w0)) fs.writeFileSync(`state-${seed}-w${w0}.json`, JSON.stringify(s));
  const camp0=!!s.flags.campaign; try { g.useSuggestion(); } catch {}
  for (const v of s.house.pendingVotes) { try { const l=partyLine(s, v); g.setVote(v.id, l==='free'?'yea':l); } catch {} }
  await g.endWeek(); if (!camp0&&g.state.flags.campaign) L.falls.push(g.state.week);
  L.turns.push([w0, g.state.week, isSitting(world,w0)||isSitting(world,w0+1)?1:0, camp0?1:0]); g.nextWeek();
}
for (const v of L.votes) { const d=g.state.house.divisions.find((x)=>x.id===v.id); if (d) v.engine=[d.yeas,d.nays]; }
fs.writeFileSync(`game-${seed}.json`, JSON.stringify(L));
for (const v of L.votes) console.log(v.turn+1, 'w'+v.week, v.confidence?'CONF':'', v.motion.slice(0,90), JSON.stringify(v.lines), v.engine?.join('-')); console.log('falls',L.falls,'turns',JSON.stringify(L.turns));
