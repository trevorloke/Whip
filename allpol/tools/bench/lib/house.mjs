// Turns a recorded game (lib/sN.json) into what the rules need. Reads the real world data, read only.
import fs from 'node:fs';
import { loadWorld } from '/home/user/whip/allpol/engine/api.js';
import * as R from './rules.mjs';
export const world = await loadWorld();
export const load = (seed) => JSON.parse(fs.readFileSync(new URL(`./lib/s${seed}.json`, import.meta.url)));
const PARTIES = ['PC', 'LIB', 'NDP', 'SC'];
/** The player's party in the bench: PC 4, LIB 4, NDP 1, SC 1 in ten, by seed. */
export const partyFor = (seed) => ['PC', 'LIB', 'PC', 'NDP', 'LIB', 'PC', 'LIB', 'SC', 'PC', 'LIB'][seed % 10];
export let INV = { n: 0, keep: new Set() };
/** The real members who always keep their seats: the hand-written cast, everybody with an office in 1979, and former ministers and names a reader would miss. Two Social Credit back-benchers are the exception, so that the smallest party has somebody to bargain with. */
export function keepReal() {
  const J = (f) => JSON.parse(fs.readFileSync('/home/user/whip/allpol/data/' + f)), arr = (x) => (Array.isArray(x) ? x : x.npcs || x.people || Object.values(x).find(Array.isArray));
  const core = new Set(arr(J('npcs-core.json')).map((x) => x.id)), known = ['Eugene Whelan', 'John Munro', 'Judd Buchanan', 'Mark MacGuigan', 'Jean-Jacques Blais', 'John Mercer Reid', 'Ed Lumley', 'Bill Rompkey', 'Keith Penner', 'Roy MacLaren', 'Svend Robinson', 'Margaret Mitchell', 'Art Phillips', 'Peter Ittinuar', 'Bob Andras',
    // named as sitting members in the game's calendar of 1979 to 1990, or ministers a few years later
    'Don Jamieson', 'John Diefenbaker', 'Walter Dinsdale', 'Raynald Guay', 'Peter Stollery', 'Roch La Salle', 'Bob Rae', 'Thomas Cossitt', 'Lincoln Alexander', 'Mark Rose', 'Elmer MacKay', 'Peter Elzinga', 'Jean Chrétien', 'James McGrath', 'Erik Nielsen', 'Ed Broadbent', 'Jean-Claude Malépart', 'Jean-Luc Pépin', 'Pierre Bussières', 'Charles Lapointe', 'Lloyd Axworthy', 'Serge Joyal', 'Charles Caccia', 'James Fleming', 'Rémi Bujold', 'Céline Hervieux-Payette', 'Bill McKnight', 'Thomas McMillan', 'Harvie Andre', 'Otto Jelinek', 'Michael Wilson', 'Frank Oberle Sr.', 'Robert Coates', 'Benno Friesen', 'Walter McLean', 'Paul Dick', 'Doug Lewis', 'John McDermid', 'Jack Murta', 'Charles Mayer', 'Tom Siddon'];
  INV.keep = new Set(arr(J('npcs-mps.json')).filter((m) => core.has(m.id) || (m.roles1979 || []).length || known.includes(m.name)).map((m) => m.id)); for (const id of ['npc_eudore_allard', 'npc_adrien_lambert']) INV.keep.delete(id); return INV.keep;
}
export function makeHouse(L, { party = partyFor(L.seed), seed = L.seed } = {}) {
  const cards = (id) => (id.startsWith('pc_') ? { party: 'PC', ideology: null, traits: [], ambition: null, stats: {} } : world.npcs[id] || L.gen[id] || { traits: [], stats: {} });
  const H = { seed, party, book: null, cache: {}, L, invN: INV.n };
  H.at = (v) => {
    const ep = L.epochs[v.ep];
    if (H.ep !== v.ep) {
      H.ep = v.ep; const fixed = new Set(ep.fixed);
      H.members = ep.members.map(([id, rid, p, sp, margin]) => ({ id, party: p, speaker: !!sp, margin, fixed: fixed.has(id), card: cards(id), riding: world.ridingById[rid] }));
      if (!H.members.some((m) => m.party === party)) return null;
      const mine = H.members.filter((m) => m.party === party && !m.fixed && !m.speaker);
      H.youId = mine.length ? mine[R.rng(seed, 'you', v.parl).int(0, mine.length - 1)].id : null;
      if (H.invN) { const n = H.members.length, tot = H.invN; H.inv = new Set(); const by = {}; for (const m of H.members) if (!m.fixed && !m.speaker && m.id !== H.youId && !INV.keep.has(m.id)) (by[m.party] ||= []).push(m);
        for (const [p, list] of Object.entries(by)) { const all = H.members.filter((m) => m.party === p).length, k = Math.max(p === 'NDP' ? 5 : p === 'SC' ? 2 : 0, Math.round(tot * all / n)); list.sort((a, b) => Math.abs(a.margin) - Math.abs(b.margin)); for (const m of list.slice(0, k)) H.inv.add(m.id); } }
    }
    H.parl = v.parl; H.canProject = v.gov === party;
    // the other side of the House, for a broker: the largest party voting the other way
    return H;
  };
  H.person = (m) => { const met = H.book?.met?.[m.id] || 0; const k = `${H.parl}|${m.id}|${met}`; return (H.cache[k] ||= R.person(seed, H.parl, m.id, m.card, m.riding, m.margin, met)); };
  H.name = (id) => cards(id).name || id;
  return H;
}
/** The side a member of `party` wants on this vote: +1 Yea, -1 Nay. A party that sits out wants the government to live. */
export function sideOf(v, party) { const l = v.lines[party]; if (l === 'yea') return 1; if (l === 'nay') return -1; return (v.sponsor === 'opposition') ? -1 : 1; }
export function otherParty(H, v, side) {
  const c = {}; for (const m of H.members) { const l = v.lines[m.party]; if ((side > 0 && l === 'nay') || (side < 0 && l === 'yea')) c[m.party] = (c[m.party] || 0) + 1; }
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
