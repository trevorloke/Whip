import { loadWorld, newGame, applyArchetype } from '/home/user/whip/allpol/engine/api.js';
const world = await loadWorld(); const A = world.archetypes || world.data?.archetypes; console.log(Object.keys(world).join(' '));
const c = applyArchetype(world, 'pc_south_shore_fisheries'); console.log(JSON.stringify(c,null,1).slice(0,5200));
const r=world.ridings.find((x)=>x.name==='Saint John'); console.log(JSON.stringify(r).slice(0,1500));
