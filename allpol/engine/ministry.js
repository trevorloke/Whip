// Who holds what, as the game stands (owner feedback 7 Dec: not a simulation of history). The data lists the ministry
// sworn on 4 June 1979 and the House officers and leaders of that day. Those lists are only true while the same party
// governs and the same people still sit; after a change of government, a defeat, a retirement or a leadership race
// the game's own state decides. Everything here is read-only and derived from the state.
import { partyOf, partyIds } from './parties.js';
import { card, isActive, freshRoleOk } from './npc.js';

const CORE = [
  'Minister of Finance', 'Secretary of State for External Affairs', 'Minister of Energy, Mines, and Resources', 'Minister of Justice and Attorney General',
  'Minister of Employment and Immigration', 'Minister of Agriculture', 'Minister of Transport', 'Minister of National Health and Welfare', 'Minister of National Defence',
  'Minister of Fisheries and Oceans', 'Minister of Labour', 'Minister of the Environment', 'President of the Treasury Board', 'Minister of Indian Affairs and Northern Development',
  'Minister of Communications', 'Minister of Industry, Trade and Commerce', 'Leader of the Government in the House of Commons', 'Minister of Consumer and Corporate Affairs',
  'Minister of State (Federal-Provincial Relations)', 'Minister of Regional Economic Expansion', 'Minister of Veterans Affairs', 'Minister of Supply and Services',
];
const cache = new WeakMap();
const sits = (state, id) => !!id && Object.values(state.ridings || {}).some((r) => r.mp === id);
const profileOf = (state, world, id) => card(state, world, id)?.stats?.profile ?? 0;

/** The governing party now. */
export const govParty = (state) => state.government?.party || 'PC';
/** A party's leader now (the state's, never the 1979 list). */
export const leaderNow = (state, party) => state.parties?.[party]?.leaderId || null;
/** The Prime Minister now. */
export const pmNow = (state) => state.government?.pm || leaderNow(state, govParty(state));

/**
 * The ministry as it stands: [{npcId, name, title, portfolios, house, original}]. While the party that formed the 1979
 * ministry governs, its ministers keep their portfolios for as long as they are active and in the party; a portfolio
 * whose minister is gone, and every portfolio after a change of government, goes to the best-known members of the
 * governing caucus (stable for a given House).
 */
export function ministersNow(state, world) {
  const gov = govParty(state);
  // the key follows anything that can change who is a minister: the government, the week, and who has left the stage
  const gone = (world.ministry || []).map((m) => (state.npcs?.[m.npcId]?.status || 'a')[0]).join('');
  const me = state.player || {};
  const key = `${gov}|${state.government?.since || ''}|${state.week}|${state.phase}|${pmNow(state)}|${gone}|${state.parties?.[gov]?.seats || 0}|${(state.parties?.[gov]?.formerLeaders || []).length}|${playerMinister(state) ? me.minister.title : ''}|${JSON.stringify(state.cabinet?.picks || {})}|${JSON.stringify(state.cabinet?.dropped || [])}`;
  const hit = cache.get(state);
  if (hit && hit.key === key) return hit.list;
  const pm = pmNow(state);
  const list = [];
  const taken = new Set([pm]);
  const original = gov === 'PC' && !state.government?.reshuffled;
  const vacant = [];
  if (original) {
    for (const m of world.ministry || []) {
      if (/^Prime Minister$/i.test(m.title || '')) continue;
      const ok = m.npcId && m.npcId !== pm && !(state.parties?.[gov]?.formerLeaders || []).includes(m.npcId) && isActive(state, world, m.npcId) && partyOf(state, world, m.npcId) === gov && (m.house === 'Senate' || sits(state, m.npcId));
      if (ok && !taken.has(m.npcId)) { taken.add(m.npcId); list.push({ npcId: m.npcId, name: card(state, world, m.npcId)?.name || m.name, title: m.title, portfolios: m.portfolios || [m.title], house: m.house || 'Commons', original: true }); }
      else if (!ok) vacant.push(m.title);
    }
  }
  const titles = original ? vacant : CORE;
  if (titles.length) {
    // a former leader does not serve under a successor
    const former = new Set(state.parties?.[gov]?.formerLeaders || []);
    // the Speaker sits above party: never at the cabinet table
    if (world.houseOfficers?.speaker && !state.house?.speakerChanged) former.add(world.houseOfficers.speaker);
    const bench = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== state.player?.id && !taken.has(id) && !former.has(id) && !state.npcs?.[id]?.leaderEmeritus && isActive(state, world, id) && partyOf(state, world, id) === gov && freshRoleOk(state, world, id))
      .sort((a, b) => profileOf(state, world, b) - profileOf(state, world, a) || (a < b ? -1 : 1));
    titles.forEach((title, i) => { const id = bench[i]; if (!id) return; taken.add(id); list.push({ npcId: id, name: card(state, world, id)?.name || id, title, portfolios: [title], house: 'Commons', original: false }); });
  }
  // shuffles (cabinet.js): members dropped from the ministry make way for the best of the bench
  const dropped = new Set(state.cabinet?.dropped || []);
  if (dropped.size) {
    const bench = () => Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== me.id && !list.some((m) => m.npcId === id) && id !== pm && !dropped.has(id) && !(id === world.houseOfficers?.speaker && !state.house?.speakerChanged) && !(state.parties?.[gov]?.formerLeaders || []).includes(id) && isActive(state, world, id) && partyOf(state, world, id) === gov)
      .sort((a, b) => profileOf(state, world, b) - profileOf(state, world, a) || (a < b ? -1 : 1));
    for (const m of list) if (dropped.has(m.npcId)) { const id = bench()[0]; if (id) Object.assign(m, { npcId: id, name: card(state, world, id)?.name || id, original: false }); }
  }
  // a Prime Minister who is the player chooses the ministry (cabinet.js appointMinister): each pick takes the portfolio
  if (pm && pm === me.id) {
    for (const [title, id] of Object.entries(state.cabinet?.picks || {})) {
      if (!id || id === me.id || !isActive(state, world, id) || partyOf(state, world, id) !== gov || !sits(state, id)) continue;
      const at = list.find((m) => m.title === title);
      const was = list.find((m) => m.npcId === id);
      if (was && at && was !== at) Object.assign(was, { npcId: at.npcId, name: at.name, original: false });
      if (at) Object.assign(at, { npcId: id, name: card(state, world, id)?.name || id, original: false, picked: true });
      else if (!was) list.push({ npcId: id, name: card(state, world, id)?.name || id, title, portfolios: [title], house: 'Commons', original: false, picked: true });
    }
  }
  // the player in the ministry (careers batch 6): p.minister {title, portfolio} takes that chair at the table
  if (playerMinister(state)) {
    // whoever held the portfolio gives it up (and leaves the ministry if it was their only one)
    const t = me.minister.title;
    for (const m of list) {
      const ps = m.portfolios || [m.title];
      if (!ps.includes(t) && m.title !== t) continue;
      const rest = ps.filter((x) => x !== t);
      if (rest.length) { m.portfolios = rest; if (m.title === t) m.title = rest[0]; } else m.gone = true;
    }
    for (let i = list.length - 1; i >= 0; i--) if (list[i].gone) list.splice(i, 1);
    list.push({ npcId: me.id, name: me.name, title: t, portfolios: [t], house: 'Commons', original: false, player: true });
  }
  if (pm) list.unshift({ npcId: pm, name: pm === state.player?.id ? state.player.name : card(state, world, pm)?.name || 'The Prime Minister', title: 'Prime Minister', portfolios: ['Prime Minister'], house: 'Commons', original: gov === 'PC' && pm === world.partyLeaders?.PC });
  cache.set(state, { key, list });
  return list;
}
/** Is the player a minister now: p.minister set, a member of the governing party with a seat, and not the Prime Minister. */
export function playerMinister(state) {
  const p = state.player;
  if (!p?.minister?.title) return false;
  if ((p.position || 'mp') !== 'mp' || p.party !== govParty(state) || pmNow(state) === p.id) return false;
  return sits(state, p.id);
}
/** The portfolios a ministry fills (the core titles, the 1979 list's included). */
export const PORTFOLIOS = CORE;
/** The minister's entry for a person, or null. */
export const ministerEntry = (state, world, id) => ministersNow(state, world).find((m) => m.npcId === id) || null;
export const isMinister = (state, world, id) => !!ministerEntry(state, world, id);
/** The minister who holds a file now (a word from the portfolio: "Finance", "Energy"), or null. */
export function ministerFor(state, world, word) {
  const re = new RegExp(String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  return ministersNow(state, world).find((m) => m.title !== 'Prime Minister' && (m.portfolios || [m.title]).some((p) => re.test(p))) || null;
}

/** Is this person still what the 1979 data says they were: a leader, a House officer, a minister? */
export function stillHolds(state, world, id, role) {
  if (!id || !isActive(state, world, id)) return false;
  if (role === 'pm') return pmNow(state) === id;
  if (role === 'leader') return partyIds(state).some((k) => leaderNow(state, k) === id);
  if (role === 'minister') return isMinister(state, world, id);
  if (role === 'mp') return sits(state, id);
  if (role === 'speaker') return world.houseOfficers?.speaker === id && sits(state, id) && !state.house?.speakerChanged;
  return true;
}
/** The roles a real person holds now, in order of rank: used to check that scripted history still fits. */
export function rolesNow(state, world, id) {
  const out = [];
  if (!id || !isActive(state, world, id)) return out;
  if (pmNow(state) === id) out.push('pm');
  if (partyIds(state).some((k) => leaderNow(state, k) === id)) out.push('leader');
  if (isMinister(state, world, id)) out.push('minister');
  if (sits(state, id)) out.push('mp');
  return out;
}

const ownCache = new WeakMap();
/**
 * The officers of the House as they stand: the 1979 officers keep their posts while their party holds the same side
 * of the House and they still sit; otherwise the post goes to a senior member of the party that now has it.
 * → {speaker, governmentHouseLeader, chiefGovernmentWhip, oppositionHouseLeader, chiefOppositionWhip, ndpHouseLeader, opposition}
 */
export function officersNow(state, world) {
  const gov = govParty(state);
  const key = `${gov}|${state.week}|${state.phase}|${Object.values(state.parties || {}).map((x) => `${x.seats || 0}${x.leaderId || ''}`).join(',')}`;
  const hit = ownCache.get(state);
  if (hit && hit.key === key) return hit.out;
  const O = world.houseOfficers || {};
  const mins = new Set(ministersNow(state, world).map((m) => m.npcId));
  const leaders = new Set(Object.values(state.parties || {}).map((x) => x.leaderId).filter(Boolean));
  const holds = (id, party) => !!id && sits(state, id) && isActive(state, world, id) && partyOf(state, world, id) === party;
  const bench = (party) => Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== state.player?.id && !leaders.has(id) && isActive(state, world, id) && partyOf(state, world, id) === party)
    .sort((a, b) => profileOf(state, world, b) - profileOf(state, world, a) || (a < b ? -1 : 1));
  const pick = (party, n, { notMinister = false } = {}) => { const b = bench(party).filter((id) => !notMinister || !mins.has(id)); return b[Math.min(n, Math.max(0, b.length - 1))] || null; };
  const opp = partyIds(state, { includeOther: false }).filter((k) => k !== gov).sort((a, b) => (state.parties[b]?.seats || 0) - (state.parties[a]?.seats || 0))[0] || null;
  const was = { PC: [O.governmentHouseLeader, O.chiefGovernmentWhip], LIB: [O.oppositionHouseLeader, O.chiefOppositionWhip] };
  const leaderOfHouse = (party, slot) => (holds(was[party]?.[slot], party) ? was[party][slot] : null);
  const out = {
    speaker: sits(state, O.speaker) && isActive(state, world, O.speaker) ? O.speaker : pick(gov, 6, { notMinister: true }),
    governmentHouseLeader: leaderOfHouse(gov, 0) || ministersNow(state, world).find((m) => /Leader of the Government in the House/.test(m.title))?.npcId || pick(gov, 0),
    chiefGovernmentWhip: leaderOfHouse(gov, 1) || pick(gov, 3, { notMinister: true }),
    oppositionHouseLeader: opp ? leaderOfHouse(opp, 0) || pick(opp, 0) : null,
    chiefOppositionWhip: opp ? leaderOfHouse(opp, 1) || pick(opp, 2) : null,
    ndpHouseLeader: holds(O.ndpHouseLeader, 'NDP') ? O.ndpHouseLeader : pick('NDP', 0),
    opposition: opp,
  };
  // every party in the House has its whip: the government's and the Official Opposition's chief whips, and for each
  // other party a senior member who is neither its leader nor its House leader
  out.whips = {};
  for (const k of partyIds(state, { includeOther: false })) {
    if (!(state.parties[k]?.seats > 0)) continue;
    if (k === gov) out.whips[k] = out.chiefGovernmentWhip;
    else if (k === opp) out.whips[k] = out.chiefOppositionWhip;
    else { const b = bench(k).filter((id) => id !== out.ndpHouseLeader && id !== out.governmentHouseLeader && id !== out.oppositionHouseLeader); out.whips[k] = b[Math.min(1, b.length - 1)] || b[0] || null; }
  }
  ownCache.set(state, { key, out });
  return out;
}
/** A party's whip now (officersNow): the member who keeps its members in line, or null. */
export const partyWhip = (state, world, party) => (party && party !== 'OTH' ? officersNow(state, world).whips?.[party] || null : null);
/** The leaders the parties have now: {party: id}. */
export const leadersNow = (state, world) => Object.fromEntries(partyIds(state, { includeOther: false }).map((k) => [k, leaderNow(state, k) || world.partyLeaders?.[k] || null]));
