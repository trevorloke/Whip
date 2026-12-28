// A recorded House, as the tested rules want it (batch S2). It is lead-work/house.mjs for a page: nothing is read from
// a disk, the world is handed in, and no number is changed. Batch G4 puts engine/backbench.js in its place.
//
// The record, L, is what tools/bench writes: {seed, playerId, epochs: [{week, members: [[id, ridingId, party, speaker, margin]],
// fixed: [id]}], gen: {id: card}, votes: [{id, week, ep, parl, gov, lines, ...}]}.
import * as R from './rules.js';

/** The change of the direction (B5) to who holds the thin seats: 56 of them, by party size. */
export const SEATS = 56;
/** What each level of difficulty sets (Appendix 1). Everything else is as tested. */
export const LEVELS = Object.freeze({ easy: { broker: 2, colleague: 4 }, normal: { broker: 3, colleague: 2 }, hard: { broker: 4, colleague: 2 } });
export const settings = (level = 'normal') => { const l = LEVELS[level] || LEVELS.normal; return { invHold: -8, realHold: 6, stayAway: true, stays: 2, brokerHours: { big: l.broker, small: l.broker }, colleague: l.colleague, projGov: true }; };
/** The rules for this level. Call it before anything is counted: the numbers are shared by the modules here. */
export const useLevel = (level) => R.setT(settings(level));
useLevel('normal');

const KNOWN = ['Eugene Whelan', 'John Munro', 'Judd Buchanan', 'Mark MacGuigan', 'Jean-Jacques Blais', 'John Mercer Reid', 'Ed Lumley', 'Bill Rompkey', 'Keith Penner', 'Roy MacLaren', 'Svend Robinson', 'Margaret Mitchell', 'Art Phillips', 'Peter Ittinuar', 'Bob Andras',
  // named as sitting members in the game's calendar of 1979 to 1990, or ministers a few years later
  'Don Jamieson', 'John Diefenbaker', 'Walter Dinsdale', 'Raynald Guay', 'Peter Stollery', 'Roch La Salle', 'Bob Rae', 'Thomas Cossitt', 'Lincoln Alexander', 'Mark Rose', 'Elmer MacKay', 'Peter Elzinga', 'Jean Chrétien', 'James McGrath', 'Erik Nielsen', 'Ed Broadbent', 'Jean-Claude Malépart', 'Jean-Luc Pépin', 'Pierre Bussières', 'Charles Lapointe', 'Lloyd Axworthy', 'Serge Joyal', 'Charles Caccia', 'James Fleming', 'Rémi Bujold', 'Céline Hervieux-Payette', 'Bill McKnight', 'Thomas McMillan', 'Harvie Andre', 'Otto Jelinek', 'Michael Wilson', 'Frank Oberle Sr.', 'Robert Coates', 'Benno Friesen', 'Walter McLean', 'Paul Dick', 'Doug Lewis', 'John McDermid', 'Jack Murta', 'Charles Mayer', 'Tom Siddon'];
/**
 * The real members who always keep their seats: the hand-written cast (`core`, data/npcs-core.json), everybody with an
 * office in 1979, former ministers and names a reader would miss (`mps`, data/npcs-mps.json). Two Social Credit
 * back-benchers are the exception, so that the smallest party has somebody to bargain with.
 */
export function keepReal(core, mps) {
  const list = (x) => (Array.isArray(x) ? x : x?.npcs || x?.people || Object.values(x || {}).find(Array.isArray) || []);
  const ids = new Set(list(core).map((x) => x.id));
  const keep = new Set(list(mps).filter((m) => ids.has(m.id) || (m.roles1979 || []).length || KNOWN.includes(m.name)).map((m) => m.id));
  for (const id of ['npc_eudore_allard', 'npc_adrien_lambert']) keep.delete(id);
  return keep;
}

/**
 * makeHouse(L, { world, party, keep, seats, inv, seed }) → the House the rules count. `world` needs npcs and ridingById.
 * inv: the ids of the invented members when a save already knows them; else they are the thinnest seats, by party size,
 * and never one of `keep`. H.at(vote) seats the House of that vote and returns it (null when the player's party has no seat).
 */
export function makeHouse(L, { world, party, keep = new Set(), seats = SEATS, inv = null, seed = L.seed } = {}) {
  const cards = (id) => (id.startsWith('pc_') ? { party: 'PC', ideology: null, traits: [], ambition: null, stats: {} } : world.npcs[id] || L.gen[id] || { traits: [], stats: {} });
  const H = { seed, party, book: null, cache: {}, L, invN: seats };
  H.at = (v) => {
    const ep = L.epochs[v.ep];
    if (H.ep !== v.ep) {
      H.ep = v.ep; const fixed = new Set(ep.fixed);
      H.members = ep.members.map(([id, rid, p, sp, margin]) => ({ id, party: p, speaker: !!sp, margin, fixed: fixed.has(id), card: cards(id), riding: world.ridingById[rid] }));
      if (!H.members.some((m) => m.party === party)) return null;
      const mine = H.members.filter((m) => m.party === party && !m.fixed && !m.speaker);
      H.youId = mine.length ? mine[R.rng(seed, 'you', v.parl).int(0, mine.length - 1)].id : null;
      if (inv) H.inv = new Set(inv);
      else if (H.invN) {
        const n = H.members.length, tot = H.invN; H.inv = new Set(); const by = {};
        for (const m of H.members) if (!m.fixed && !m.speaker && m.id !== H.youId && !keep.has(m.id)) (by[m.party] ||= []).push(m);
        for (const [p, l] of Object.entries(by)) { const all = H.members.filter((m) => m.party === p).length, k = Math.max(p === 'NDP' ? 5 : p === 'SC' ? 2 : 0, Math.round(tot * all / n)); l.sort((a, b) => Math.abs(a.margin) - Math.abs(b.margin)); for (const m of l.slice(0, k)) H.inv.add(m.id); }
      }
    }
    H.parl = v.parl; H.canProject = v.gov === party;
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
