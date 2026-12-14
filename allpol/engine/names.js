// Names for the people the institutions need in the long run (batch 9): a governor's shortlist, a judge, a provincial
// premier. generateNpc's rules without making an NPC record: the first name from the decade the person was born in,
// the surname from the region, never a real person's name, and never the same name twice in one list.
import { rngFrom } from './rng.js';
import { nameDecade } from './npc.js';

/** A fictional person of the game's era: {name, gender, born}. `age` is their age now (born = this year - age). */
export function eraPerson(state, world, key, { region = 'Ontario', lang = 'en', gender = null, age = 50, avoid = [] } = {}) {
  const r = rngFrom(state.seed, 'era-person', key);
  const g = gender || (r.chance(0.4) ? 'f' : 'm');
  const born = +String(state.date).slice(0, 4) - age;
  const dec = nameDecade(born);
  const names = world?.names || {};
  const L = lang === 'fr' ? 'fr' : 'en';
  const first = names.first?.[L]?.[g]?.[dec] || names.first?.en?.[g]?.[dec] || names.first?.en?.[g]?.['1950s'] || ['Pat', 'Chris', 'Lee'];
  const last = names.last?.[region]?.[L] || names.last?.[region]?.en || names.last?.Ontario?.en || ['Martin', 'Campbell', 'Leblanc'];
  const real = world ? (world._realNames ||= new Set(Object.values(world.npcs || {}).filter((x) => x.real).map((x) => x.name))) : new Set();
  const taken = new Set([...avoid, ...Object.values(state.generated || {}).map((x) => x.name)]);
  const lastN = new Map(), firstN = new Map();
  for (const n of taken) { const w = String(n || '').split(/\s+/); if (w.length < 2) continue; lastN.set(w[w.length - 1], (lastN.get(w[w.length - 1]) || 0) + 1); firstN.set(w[0], (firstN.get(w[0]) || 0) + 1); }
  let f = r.pick(first), l = r.pick(last);
  for (let i = 0; i < 40; i++) {
    const nm = `${f} ${l}`;
    if (!real.has(nm) && !taken.has(nm) && (i >= 24 || ((lastN.get(l) || 0) < 1 && (firstN.get(f) || 0) < 2))) break;
    f = r.pick(first); l = r.pick(last);
  }
  const name = `${f} ${l}`;
  return { name, gender: g, born };
}
