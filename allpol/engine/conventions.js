// Policy conventions (owner, 7 Dec): every party holds a national policy convention every two years, each on its
// own calendar and in its own city. This module is the model: the calendar (who meets when, and what puts a
// convention back), the bids for the host city (the cities, their people, the score, the shortlist, the site visit
// and the national executive's vote) and the weekly tick. The resolutions, the floor and the vote on the leader are
// in convfloor.js; the three days as the player meets them in convscene.js; the words in convlines.js.
//
// state.conventions = { cycle: {[party]: {slot, lastCity, lastRegion, count, runnerUp, carry, ignored}}, list: [conv] }
// A conv: {id, party, n, nominal, week, delegates, small, status, ms: {bids, shortlist, visit, award, call, deadline,
//   order, book}, done: {}, postponed: [], bids: [], exec: [], award: null, host: null, resolutions: [], ...}
import { rngFrom } from './rng.js';
import { clamp, round } from './util.js';
import { weekStart, addDays, longDate } from './time.js';
import { partyIds, partyOf } from './parties.js';
import { regionalOpinion } from './polls.js';
import { applyDelta, setBar, PROV_NAMES } from './effects.js';
import { logLive } from './liverecord.js';
import { isActive, gameYear, bornNow, nameDecade } from './npc.js';
import { freeHours } from './conversations.js';
import { CYCLE, SPACING, DELEGATE_SHARE, SMALL_PARTY, FIRST_SLOTS, LEAD, HOURS, AFTER_RACE, AFTER_ELECTION, CITIES, CITY_BY_ID, REGIONS, BID, LABOUR_PARTIES, LEADER_SINCE_1979 } from './rules/conventions.js';

const PN = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
export const partyName = (state, k) => PN[k] || state.parties?.[k]?.short || state.parties?.[k]?.name || 'party';
/** "the Liberal Party", "the New Democratic Party", "the Western Reform Movement". */
export const theParty = (state, k) => (PN[k] ? `the ${PN[k]} Party` : `the ${state.parties?.[k]?.name || 'party'}`);
export const nameOf = (state, world, id) => (!id ? null : id === state.player?.id ? state.player.name : state.generated?.[id]?.name || world.npcs?.[id]?.name || null);
const wire = (state, text) => (state.continuityWire ||= []).push({ week: state.week, text });
const store = (state) => (state.conventions ||= { cycle: {}, list: [] });
const REGION_OF_PROV = { NL: 'Atlantic', PE: 'Atlantic', NS: 'Atlantic', NB: 'Atlantic', QC: 'Quebec', ON: 'Ontario', MB: 'Prairies', SK: 'Prairies', AB: 'Prairies', BC: 'BC', YT: 'BC', NT: 'Prairies' };
export const regionOf = (prov) => REGION_OF_PROV[prov] || 'Ontario';
const posOf = (state) => state.player?.position || 'mp';

export const convById = (state, id) => store(state).list.find((c) => c.id === id) || null;
/** The party's convention that is still to come (or under way), if one has been called. */
export const pendingConv = (state, party) => store(state).list.find((c) => c.party === party && !['held', 'cancelled'].includes(c.status)) || null;
export const lastHeld = (state, party) => store(state).list.filter((c) => c.party === party && c.status === 'held').slice(-1)[0] || null;
export const activeParties = (state) => partyIds(state, { includeOther: false }).filter((k) => !['defunct', 'merged', 'bloc'].includes(state.parties[k].status));
/** Friday, Saturday and Sunday of the convention's week. */
export const convDays = (conv) => [4, 5, 6].map((d) => addDays(weekStart(conv.week), d));
// "23 to 25 November" (Canadian style; the year is understood, as a paper would print it)
export const convDates = (conv) => { const [f, , s] = convDays(conv); const a = longDate(f, false).replace(/,? \d{4}$/, ''), b = longDate(s, false).replace(/,? \d{4}$/, ''); return a.split(' ')[1] === b.split(' ')[1] ? `${a.split(' ')[0]} to ${b}` : `${a} to ${b}`; };
const sizeOf = (state, party) => Math.max(120, Math.round(((state.parties[party]?.delegates || 600) * DELEGATE_SHARE) / 10) * 10);

// ------------------------------------------------------------------------------------------------ people of the convention
/** A named person of the convention (an executive member, a bid chairman, a hall manager): the same name every time. */
export function person(state, world, key, { region = 'Ontario', lang = 'en', gender = null, decade = null } = {}) {
  const r = rngFrom(state.seed, 'cv-person', key);
  const g = gender || (r.chance(0.3) ? 'f' : 'm');
  // era-correct: a person of the convention is born 30 to 60 years before the game's date (a fixed decade asked for
  // by a caller is moved forward by as many decades as the game has run, so the "youth" of 1999 are not born in 1950)
  const shift = Math.max(0, Math.floor((gameYear(state) - 1979) / 10));
  const dec = decade ? nameDecade(+decade.slice(0, 4) + 10 * shift) : nameDecade(bornNow(state, r));
  const L = lang === 'fr' ? 'fr' : 'en';
  const names = world.names || {};
  const first = names.first?.[L]?.[g]?.[dec] || names.first?.en?.[g]?.[dec] || ['Pat'];
  const last = names.last?.[region]?.[L] || names.last?.[region]?.en || names.last?.Ontario?.en || ['Martin'];
  const real = (world._realNames ||= new Set(Object.values(world.npcs || {}).filter((x) => x.real).map((x) => x.name)));
  let name = `${r.pick(first)} ${r.pick(last)}`;
  for (let i = 0; i < 12 && real.has(name); i++) name = `${r.pick(first)} ${r.pick(last)}`;
  return { name, gender: g };
}
/** The mayor of a host city: the real mayor of 1979 while that term lasts, a generated successor afterwards. */
export function mayorOf(state, world, city) {
  const rec = (world.citiesData || []).find((c) => c.name === city.name);
  const until = rec ? String(rec.nextElection || '').slice(0, 7) : '';
  if (rec?.mayor?.name && until && String(state.date).slice(0, until.length) < until) return { name: rec.mayor.name.replace(/\s*\(.*\)$/, ''), real: true };
  const term = Math.floor((+String(state.date).slice(0, 4) - 1979) / 3);
  return { ...person(state, world, `mayor-${city.id}-${term}`, { region: city.region, lang: city.lang === 'fr' ? 'fr' : 'en' }), real: false };
}
/** The convention city nearest the player's home: their riding's own city if it is one, else the province's. */
export function homeCity(state, world) {
  const p = state.player;
  if (!p || p.ridingDeferred) return null;
  const r = world.ridingById?.[p.ridingId];
  if (!r) return null;
  const named = CITIES.find((c) => c.prov === r.prov && new RegExp(`\\b${c.name.replace(/[.']/g, '.')}`, 'i').test(r.name || ''));
  if (named) return { ...named, own: true };
  const inProv = CITIES.filter((c) => c.prov === r.prov);
  // otherwise the nearest city in the province with a hall (by the trip from Ottawa), the biggest if the riding gives no trip
  const trip = r.travel?.hours;
  if (inProv.length) { const c = inProv.sort((a, b) => (trip != null ? Math.abs(a.hours - trip) - Math.abs(b.hours - trip) : 0) || b.rooms - a.rooms)[0]; return { ...c, own: false }; }
  const inRegion = CITIES.filter((c) => c.region === (r.region === 'North' ? 'Prairies' : r.region));
  return inRegion.length ? { ...inRegion.sort((a, b) => b.rooms - a.rooms)[0], own: false } : null;
}
export const leaderProv = (state, world, party) => {
  const id = state.parties[party]?.leaderId;
  if (!id) return null;
  if (id === state.player?.id) return state.player.ridingDeferred ? null : world.ridingById?.[state.player.ridingId]?.prov || null;
  const rid = world.npcs?.[id]?.ridingId || state.generated?.[id]?.ridingId || Object.keys(state.ridings || {}).find((k) => state.ridings[k].mp === id);
  if (rid && world.ridingById?.[rid]) return world.ridingById[rid].prov;
  const reg = state.generated?.[id]?.region || world.npcs?.[id]?.region;
  return { Atlantic: 'NS', Quebec: 'QC', Ontario: 'ON', Prairies: 'AB', BC: 'BC' }[reg] || null;
};
/** When the party's leader took the job (a week of the game; the 1979 leaders took theirs before it began). */
export const leaderSince = (state, party) => state.parties[party]?.leaderSince ?? (state.parties[party]?.leaderId && !(state.races || []).some((r) => r.party === party && r.status === 'decided') ? LEADER_SINCE_1979[party] ?? -60 : -60);

// ------------------------------------------------------------------------------------------------ the calendar
const inHolidays = (w) => { const md = weekStart(w).slice(5); const end = addDays(weekStart(w), 6).slice(5); return md >= '12-12' || md <= '01-04' || end >= '12-15' || end <= '01-07'; };
/** The weeks an election campaign closes to conventions: from the call to eight weeks after polling day. */
const campaignBlock = (state) => (state.electionDue ? [state.electionDue.calledWeek ?? state.week, state.electionDue.week + AFTER_ELECTION.clear] : null);
/** A week this convention may be held in: clear of the holidays, of a campaign, and at least four weeks from every other party's. */
function clearWeek(state, conv, w) {
  const others = store(state).list.filter((c) => c.id !== conv.id && c.party !== conv.party && c.status !== 'cancelled');
  const blk = campaignBlock(state);
  let x = Math.max(w, state.week + 1);
  for (let i = 0; i < 200; i++) {
    if (blk && x >= blk[0] && x <= blk[1]) { x = state.electionDue.week + AFTER_ELECTION.hold; continue; }
    if (inHolidays(x) || others.some((c) => Math.abs(c.week - x) < SPACING)) { x += 2; continue; }
    return x;
  }
  return x;
}
const MS = ['bids', 'shortlist', 'visit', 'award', 'call', 'deadline', 'order', 'book'];
const MIN_GAP = { bids: 2, shortlist: 4, visit: 2, award: 2, call: 1, deadline: 2, order: 1, book: 1 };
/** Lay out (or lay out again) the milestones that are still to come, in order, between now and the convention. */
function schedule(state, conv) {
  const T = conv.week;
  let prev = state.week;
  const todo = MS.filter((k) => !conv.done[k]);
  todo.forEach((k) => { const w = Math.max(T - LEAD[k], prev + MIN_GAP[k]); conv.ms[k] = w; prev = w; });
  // too little time: squeeze from the back so that every step still falls before the convention, one week apart
  let cap = T - 1;
  for (let i = todo.length - 1; i >= 0; i--) { const k = todo[i]; if (conv.ms[k] > cap) conv.ms[k] = Math.max(state.week, cap); cap = conv.ms[k] - 1; }
}
/** Give every active party a cycle; cancel the conventions of parties that have gone. */
export function ensureConventions(state, world) {
  const S = store(state);
  if (!state.player || !state.parties) return S;
  const act = activeParties(state);
  for (const c of S.list) if (!['held', 'cancelled'].includes(c.status) && !act.includes(c.party)) { c.status = 'cancelled'; delete S.cycle[c.party]; wire(state, `${theParty(state, c.party)} has ceased to be active: its convention${c.host ? ` in ${c.host.name}` : ''} is cancelled.`); }
  for (const k of Object.keys(S.cycle)) if (!act.includes(k)) delete S.cycle[k];
  const missing = act.filter((k) => !S.cycle[k]);
  if (!missing.length) return S;
  const fresh = !Object.keys(S.cycle).length;
  if (fresh && state.week <= 4 && missing.every((k) => FIRST_SLOTS[k] != null)) {
    // a new game: the four parties of 1979 in four seasons; the player's own party is never the last to meet
    const slots = { ...FIRST_SLOTS };
    const order = Object.keys(slots).sort((a, b) => slots[a] - slots[b]);
    const mine = state.player.party;
    if (posOf(state) !== 'media' && order[order.length - 1] === mine) { const sw = order[order.length - 2]; [slots[mine], slots[sw]] = [slots[sw], slots[mine]]; }
    for (const k of missing) S.cycle[k] = { slot: slots[k], lastCity: null, lastRegion: null, count: 0, runnerUp: null, carry: 0, ignored: 0 };
    return S;
  }
  // a party that has just arisen (or a game begun before conventions were kept): a founding convention 30 to 40
  // weeks out, in the season farthest from the other parties'
  const taken = () => Object.values(S.cycle).map((c) => ((c.slot % CYCLE) + CYCLE) % CYCLE);
  const order = missing.slice().sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0));
  const mine = state.player.party;
  if (fresh && order.length > 1 && order[order.length - 1] === mine) order.unshift(order.pop());
  order.forEach((k, i) => {
    let slot;
    if (fresh) slot = state.week + 30 + i * 26;
    else {
      let best = state.week + 34, far = -1;
      for (let w = state.week + 30; w <= state.week + 40; w++) { const d = Math.min(...taken().map((t) => { const x = Math.abs(((w % CYCLE) + CYCLE) % CYCLE - t); return Math.min(x, CYCLE - x); }), 99); if (d > far) { far = d; best = w; } }
      slot = best;
    }
    S.cycle[k] = { slot, lastCity: null, lastRegion: null, count: 0, runnerUp: null, carry: 0, ignored: 0 };
  });
  return S;
}
/** Call a party's next convention: the date is set (clear of the others) and the steps to it laid out. */
function callConvention(state, world, party) {
  const S = store(state), cy = S.cycle[party];
  const n = cy.count + 1;
  const delegates = sizeOf(state, party);
  const conv = { id: `cv_${party}_${n}`, party, n, nominal: cy.slot, week: cy.slot, calledWeek: state.week, delegates, small: delegates < SMALL_PARTY, status: 'called', ms: {}, done: {}, postponed: [], bids: [], exec: [], award: null, host: null, resolutions: [], news: [] };
  conv.week = clearWeek(state, conv, Math.max(cy.slot, state.week + 12));
  schedule(state, conv);
  conv.exec = buildExecutive(state, world, conv);
  S.list.push(conv);
  note(state, conv, 'call', `${theParty(state, party)} will hold its national policy convention on the weekend of ${convDates(conv)}. Cities are invited to bid for it; the national executive will choose the host.`);
  return conv;
}
/** A line for the wire and for the convention's own record (what the papers, the forum and the game master read). */
export function note(state, conv, kind, text0) {
  const text = String(text0).charAt(0).toUpperCase() + String(text0).slice(1);
  (conv.news ||= []).push({ week: state.week, kind, text });
  if (conv.news.length > 40) conv.news.splice(0, conv.news.length - 40);
  wire(state, text);
}
/** Put a convention back (never forward): the host and the resolutions book are kept; the steps still to come move with it. */
export function postpone(state, world, conv, to, why) {
  const w = clearWeek(state, conv, to);
  if (w <= conv.week) return false;
  conv.postponed.push({ from: conv.week, to: w, why, week: state.week });
  conv.week = w;
  schedule(state, conv);
  note(state, conv, 'postponed', `${theParty(state, conv.party)} puts its policy convention back to the weekend of ${convDates(conv)}${conv.host ? `, still in ${conv.host.name}` : ''}: ${why}.`);
  return true;
}
/** A general election is called: any convention that would fall in the campaign or the eight weeks after it moves, in the order they stood. */
export function onElectionCalled(state, world) {
  const due = state.electionDue;
  if (!due) return;
  ensureConventions(state, world);
  const hit = store(state).list.filter((c) => !['held', 'cancelled'].includes(c.status) && c.week >= (due.calledWeek ?? state.week) && c.week <= due.week + AFTER_ELECTION.clear).sort((a, b) => a.week - b.week);
  for (const c of hit) postpone(state, world, c, due.week + AFTER_ELECTION.hold, 'the general election comes first');
}
/** A leadership race opens: the party's policy convention waits until the new leader has had six months. */
export function onRaceOpened(state, world, race) {
  if (!race) return;
  ensureConventions(state, world);
  const c = pendingConv(state, race.party);
  if (c && c.status !== 'live' && c.week < race.conventionWeek + AFTER_RACE) postpone(state, world, c, race.conventionWeek + AFTER_RACE, 'the party chooses a leader first, and the new leader will face the members six months on');
}

// ------------------------------------------------------------------------------------------------ the national executive
function buildExecutive(state, world, conv) {
  const k = conv.party, key = (r) => `${conv.id}-exec-${r}`;
  const fr = (state.parties[k]?.strength?.QC || 0) >= 40 || k === 'SC' || /qu[eé]b/i.test(state.parties[k]?.name || '');
  const mk = (role, region, extra = {}) => ({ key: role.toLowerCase().replace(/[^a-z]+/g, '_'), role, region, ...person(state, world, key(role), { region, lang: region === 'Quebec' || (fr && conv.small) ? 'fr' : 'en' }), loyal: rngFrom(state.seed, key(role), 'loyal').chance(clamp(((state.parties[k]?.leaderSecurity ?? 70) - 20) / 70, 0.25, 0.9)), lobby: {}, trade: null, ...extra });
  const home = regionOf(leaderProv(state, world, k) || 'ON');
  const out = [mk('President', conv.small ? home : rngFrom(state.seed, key('pres')).pick(REGIONS)), mk('Treasurer', conv.small ? home : 'Ontario')];
  if (conv.small) out.push(mk('Vice-president, East', home === 'Quebec' ? 'Quebec' : 'Atlantic'), mk('Vice-president, Centre', home === 'Quebec' ? 'Quebec' : 'Ontario'), mk('Vice-president, West', 'Prairies'), mk('Youth president', home));
  else {
    out.push(mk('Secretary', 'Quebec'));
    for (const r of REGIONS) out.push(mk(`Vice-president, ${r === 'BC' ? 'British Columbia' : r}`, r));
    out.push(mk('Youth president', rngFrom(state.seed, key('youth')).pick(REGIONS)), mk('President of the women\'s commission', rngFrom(state.seed, key('women')).pick(REGIONS), { gender: 'f', ...person(state, world, key('women-name'), { region: 'Ontario', gender: 'f' }) }), mk('Past president', rngFrom(state.seed, key('past')).pick(REGIONS)));
    // the caucus sends one of its own: a sitting member, by name
    const mps = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== state.player.id && id !== state.parties[k].leaderId && partyOf(state, world, id) === k && isActive(state, world, id));
    const chair = mps.length ? rngFrom(state.seed, key('caucus')).pick(mps) : null;
    out.push(chair ? { key: 'caucus_chair', role: 'Caucus chair', region: regionOf(world.ridingById?.[world.npcs?.[chair]?.ridingId || Object.keys(state.ridings).find((r) => state.ridings[r].mp === chair)]?.prov), name: nameOf(state, world, chair), npcId: chair, loyal: true, lobby: {}, trade: null } : mk('Caucus chair', 'Ontario'));
    if (LABOUR_PARTIES.includes(k)) out.push(mk('Labour vice-president (Steelworkers)', 'Ontario'), mk('Labour vice-president (Auto Workers)', 'Ontario'));
    else out.push(mk('Member at large', 'Prairies'), mk('Member at large', 'Atlantic'));
  }
  out.push(mk('Leader\'s representative', home, { loyal: true, leaders: true }));
  // a player who holds the office sits here in person (a party organiser; a labour leader where unions are affiliated)
  const seat = playerExecSeat(state, conv);
  if (seat) { const me = { key: 'player', role: seat, region: regionOf(world.ridingById?.[state.player.ridingId]?.prov || 'ON'), name: state.player.name, player: true, loyal: false, lobby: {}, trade: null }; const i = out.findIndex((m) => (seat.startsWith('Labour') ? /^Labour/.test(m.role) : /^Member at large/.test(m.role))); if (i >= 0) out[i] = me; else out.push(me); }
  out.forEach((m, i) => { m.key = `${m.key}_${i}`; });
  return out;
}
/** Does the player hold a seat on their party's national executive? A party organiser does; so does a labour leader where unions are affiliated. */
export function playerExecSeat(state, conv) {
  const p = state.player, pos = posOf(state);
  if (p.party !== conv.party) return null;
  if (pos === 'organiser') return 'National organiser';
  if (pos === 'union' && LABOUR_PARTIES.includes(conv.party)) return 'Labour vice-president';
  return null;
}

// ------------------------------------------------------------------------------------------------ the bids
const hostedNear = (state, conv, cityId) => store(state).list.some((c) => c.id !== conv.id && c.party !== conv.party && c.status !== 'cancelled' && c.host?.id === cityId && Math.abs(c.week - conv.week) < 52);
/** How the choice of a city would play politically for this party: points and the reasons, in words. */
export function politicsOf(state, world, conv, city) {
  const k = conv.party, P = state.parties[k], cy = store(state).cycle[k] || {};
  const reasons = [];
  let pts = 0;
  const ro = regionalOpinion(state, world, city.region);
  const mine = ro[k] || 0;
  const top = Math.max(...Object.entries(ro).filter(([x]) => x !== k && x !== 'OTH').map(([, v]) => v), 0);
  const gap = mine - top;
  const RL = { BC: 'British Columbia', Prairies: 'the Prairies', Atlantic: 'Atlantic Canada' }[city.region] || city.region;
  if (gap > 12) { pts += BID.granted; reasons.push(`${RL} is the party's heartland and feels taken for granted`); }
  else {
    // a party behind everywhere measures a region against its own best: where it is nearest to winning seats
    const gapIn = (reg) => { const x = regionalOpinion(state, world, reg); return (x[k] || 0) - Math.max(...Object.entries(x).filter(([y]) => y !== k && y !== 'OTH').map(([, v]) => v), 0); };
    const best = Math.max(...REGIONS.map(gapIn));
    const trailing = best < -3;   // the party leads nowhere
    const rel = trailing ? gap - best : gap;
    const mw = BID.mustWin * (1 - Math.min(1, Math.abs(rel) / BID.mustWinGap));
    pts += mw;
    if (trailing) reasons.push(rel >= -3 ? `${RL} is where the party is nearest to new seats (behind by ${Math.abs(round(gap, 0))}, its best showing anywhere)` : rel >= -10 ? `the party is behind by ${Math.abs(round(gap, 0))} in ${RL}: ground that could be made up` : `the party trails badly in ${RL} (by ${Math.abs(round(gap, 0))}); a convention there would be a statement of intent`);
    else if (mw >= 7) reasons.push(`${RL} is where the next election is won or lost (${gap >= 0 ? 'ahead' : 'behind'} by ${Math.abs(round(gap, 0))} there)`);
    else if (gap < -BID.mustWinGap) reasons.push(`the party is far behind in ${RL} and has to be seen there`);
  }
  if (city.lang !== 'en' && ((P.strength?.QC ?? 50) < 45 || k === 'SC')) { pts += BID.language; reasons.push(k === 'SC' ? 'a French-speaking hall for a party whose members are in Quebec' : 'a convention held partly in French, in a province where the party is weak'); }
  const lp = leaderProv(state, world, k);
  if (lp && lp === city.prov) { const weak = (P.leaderSecurity ?? 70) < 55; pts += weak ? BID.leaderHomeWeak : BID.leaderHome; reasons.push(weak ? 'the leader\'s own province, which a leader in trouble should not be seen to hide in' : 'the leader\'s own province'); }
  if (cy.lastRegion && cy.lastRegion === city.region) { pts += BID.sameRegion; reasons.push(`the last convention was in ${{ BC: 'British Columbia', Prairies: 'the Prairies', Atlantic: 'Atlantic Canada' }[cy.lastRegion] || cy.lastRegion} too`); }
  if (cy.runnerUp === city.id) { pts += BID.runnerUp; reasons.push('it lost narrowly last time and was promised a hearing'); }
  return { pts: round(clamp(pts, -8, BID.politics), 1), reasons, gap: round(gap, 1) };
}
const fitOf = (conv, city) => Math.min(1, city.rooms / (0.55 * conv.delegates)) * Math.min(1, city.cap / conv.delegates);
function makeBid(state, world, conv, city, { player = null } = {}) {
  const r = rngFrom(state.seed, conv.id, 'bid', city.id);
  const k = conv.party, P = state.parties[k];
  const lang = city.lang === 'fr' ? 'fr' : 'en';
  const who = (role) => person(state, world, `${conv.id}-${city.id}-${role}`, { region: city.region, lang });
  const seatsHere = Object.entries(state.ridings || {}).filter(([rid, x]) => x.mp && world.ridingById?.[rid]?.prov === city.prov && partyOf(state, world, x.mp) === k);
  const allHere = (world.ridings || []).filter((x) => x.prov === city.prov).length || 1;
  const assocRiding = (() => { const pool = (world.ridings || []).filter((x) => x.prov === city.prov && new RegExp(city.name.split(/[ .']/)[0], 'i').test(x.name)); const pick = pool.length ? r.pick(pool) : r.pick((world.ridings || []).filter((x) => x.prov === city.prov)); return pick?.name || city.name; })();
  const pol = politicsOf(state, world, conv, city);
  const guarantee = Math.round((conv.delegates * BID.guaranteePerDelegate * r.range(0.45, 1.1)) / 500) * 500;
  const parts = {
    fit: round(BID.fit * fitOf(conv, city), 1),
    money: round(BID.money * Math.min(1, guarantee / (BID.guaranteePerDelegate * conv.delegates)), 1),
    politics: pol.pts,
    pitch: player ? 0 : r.int(6, 13),
    machine: round((player ? 0 : r.int(0, 3)) + 3 * clamp((P.strength?.[city.prov] ?? 30) / 60, 0, 1) + 4 * clamp((seatsHere.length / allHere) * 1.5, 0, 1), 1),
  };
  return {
    city: city.id, chair: { ...who('chair'), role: `chairman of the ${city.name} bid` }, people: { mayor: mayorOf(state, world, city), hall: { ...who('hall'), role: `manager, ${city.hall.replace(/^the /, '')}` }, hotel: { ...who('hotel'), role: `sales director, ${city.hotel.replace(/^the /, '')}` }, wing: { ...who('wing'), role: `treasurer of the party in ${PROV_NAMES[city.prov] || city.prov}` }, assoc: { ...who('assoc'), role: `president, ${assocRiding} riding association` } },
    guarantee, parts, reasons: pol.reasons, gap: pol.gap, status: 'in', visit: null, player: player || null, noise: {},
  };
}
export const bidTotal = (b) => round(Object.values(b.parts).reduce((s, x) => s + x, 0) + (b.visit?.delta || 0) + (b.noise?.shortlist || 0), 1);
export const cityOf = (b) => CITY_BY_ID[b.city || b.id || b] || CITY_BY_ID[b];
/** The cities that may bid for this convention at all: big enough, not last time's host, not another party's host this year. */
export function eligibleCities(state, world, conv) {
  const cy = store(state).cycle[conv.party] || {};
  return CITIES.filter((c) => c.id !== cy.lastCity && !hostedNear(state, conv, c.id) && fitOf(conv, c) >= 0.5);
}
function openBids(state, world, conv) {
  const r = rngFrom(state.seed, conv.id, 'bids');
  const n = conv.small ? 3 : r.int(4, 5);
  const P = state.parties[conv.party];
  const local = (c) => clamp((P.strength?.[c.prov] ?? 30) / 60, 0, 1);
  const best = Math.max(...CITIES.map(local));
  // a city bids where the party has riding associations to carry it: a party of one region is courted by that region
  let pool = eligibleCities(state, world, conv).filter((c) => local(c) >= best * 0.45).map((c) => ({ c, w: Math.max(0.5, politicsOf(state, world, conv, c).pts + 6) ** 1.6 * fitOf(conv, c) * (0.3 + local(c)) }));
  if (pool.length < 2) pool = eligibleCities(state, world, conv).map((c) => ({ c, w: (0.3 + local(c)) * fitOf(conv, c) }));
  const picked = [];
  while (picked.length < n && pool.length) { const x = r.weighted(pool, (y) => y.w * (picked.some((p) => p.region === y.c.region) ? 0.45 : 1)); pool.splice(pool.indexOf(x), 1); picked.push(x.c); }
  conv.bids = picked.map((c) => makeBid(state, world, conv, c));
  conv.status = 'bidding';
  note(state, conv, 'bids', `${conv.bids.length} cities bid for the ${partyName(state, conv.party)} convention of ${convDates(conv)}: ${listOf(conv.bids.map((b) => cityOf(b).name))}. The national executive draws up its shortlist in ${Math.max(1, conv.ms.shortlist - state.week)} weeks.`);
}
export const listOf = (a) => (a.length <= 1 ? a.join('') : a.length === 2 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
function shortlist(state, world, conv) {
  const r = rngFrom(state.seed, conv.id, 'shortlist');
  for (const b of conv.bids) b.noise.shortlist = round(r.normal(0, BID.shortlistNoise), 1);
  const order = conv.bids.slice().sort((a, b) => bidTotal(b) - bidTotal(a));
  const keep = order.length <= 3 ? 2 : 3;
  order.forEach((b, i) => { b.status = i < keep ? 'short' : 'cut'; });
  conv.status = 'shortlist';
  const cut = order.slice(keep).map((b) => cityOf(b).name);
  note(state, conv, 'shortlist', `The ${partyName(state, conv.party)} executive shortlists ${listOf(order.slice(0, keep).map((b) => cityOf(b).name))} for its convention${cut.length ? `; ${listOf(cut)} ${cut.length === 1 ? 'is' : 'are'} out` : ''}. Two members of the executive visit each city before the vote.`);
  for (const b of order.slice(keep)) if (b.player && ['lead', 'join'].includes(b.player.role)) bidLost(state, world, conv, b, 'cut from the shortlist');
}
const VISIT_STOPS = {
  hall: { label: 'Walk the hall', lined: 'hall', good: (c) => `The floor of ${c.hall} was laid out with tables for every province, and the manager had the sound system running.`, bad: (c) => `At ${c.hall} the manager admitted a boat show is booked for the same weekend and "could probably be moved".` },
  hotel: { label: 'The hotel and the rooms', lined: 'hotel', good: (c) => `${cap(c.hotel)} had a block of rooms held in writing, at a rate the treasurer wrote down twice.`, bad: (c) => `${cap(c.hotel)} could promise the ballroom but not the rooms: a dental convention has an option on four floors.` },
  supper: { label: 'Supper with the riding associations', lined: 'assoc', good: () => 'Two hundred members turned out to a church-hall supper for two visitors from the executive, and nobody made a speech longer than three minutes.', bad: () => 'The association supper drew forty people and one long complaint about headquarters, delivered by the president himself.' },
  mayor: { label: 'The mayor\'s office', lined: 'mayor', good: () => 'The mayor met them at the door, promised the buses and the police overtime, and had the council resolution already typed.', bad: () => 'The mayor was at a conference; an alderman read a letter of welcome and could not say who would pay for the buses.' },
  press: { label: 'Lunch at the press club', lined: null, good: (c) => `${cap(c.paper)} ran a friendly piece on the bid the morning the visitors arrived, and they read it over breakfast.`, bad: (c) => `${cap(c.paper)} asked the visitors, in print, why a party in its position was shopping for ballrooms.` },
  road: { label: 'The drive in from the airport', lined: null, good: () => 'A volunteer in a clean car had them from the gate to the hotel in twenty minutes and knew every riding on the way.', bad: (c) => `Nobody could do anything about ${c.road}, and the visitors experienced it in full.` },
};
export const visitStops = () => Object.entries(VISIT_STOPS).map(([id, s]) => ({ id, label: s.label }));
const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
function siteVisits(state, world, conv) {
  const visitors = conv.exec.filter((m) => !m.leaders).slice(1, 3).map((m) => m.name);
  for (const b of conv.bids.filter((x) => x.status === 'short')) {
    const r = rngFrom(state.seed, conv.id, 'visit', b.city);
    const c = cityOf(b);
    let delta = r.normal(0, BID.visitNoise);
    const seen = [];
    const mine = b.player && ['lead', 'join'].includes(b.player.role);
    const stops = mine && b.player.stops?.length ? b.player.stops.slice(0, 3) : r.shuffle(Object.keys(VISIT_STOPS)).slice(0, 3);
    for (const id of stops) {
      const S = VISIT_STOPS[id];
      // what was lined up beforehand decides whether a stop pays: a player's own work, or the local machine's
      const ready = mine ? (S.lined ? !!b.player.lined?.[S.lined] : r.chance(0.5)) : r.chance(clamp(0.35 + b.parts.machine / 14, 0.2, 0.9));
      if (mine) delta += ready ? 1.4 : -1.2;
      seen.push({ id, ok: ready, text: (ready ? S.good : S.bad)(c) });
    }
    b.visit = { delta: round(clamp(delta, -10, 10), 1), stops: seen, visitors };
  }
  conv.status = 'visited';
  const best = conv.bids.filter((x) => x.status === 'short').sort((a, b) => b.visit.delta - a.visit.delta)[0];
  note(state, conv, 'visit', `${listOf(visitors)} of the ${partyName(state, conv.party)} executive have toured the shortlisted cities. Word from the party is that ${cityOf(best).name} showed best; the executive votes in ${Math.max(1, conv.ms.award - state.week)} weeks.`);
}
/** How one member of the executive weighs one bid, term by term. */
export function memberView(state, conv, m, b) {
  const c = cityOf(b);
  const tip = conv.tip && conv.tip === b.city ? (m.loyal ? BID.member.tipLoyal : BID.member.tipNot) : 0;
  const terms = { merit: bidTotal(b) / 10, region: m.region === c.region ? BID.member.region : 0, tip, lobby: clamp(m.lobby?.[b.city] || 0, -BID.member.lobbyMax, BID.member.lobbyMax), trade: m.trade === b.city ? BID.member.trade : 0, mood: rngFrom(state.seed, conv.id, 'member', m.key, b.city).normal(0, BID.member.noise) };
  return { terms, total: Object.values(terms).reduce((s, x) => s + x, 0) };
}
const REASON = {
  merit: (c, b) => (b.parts.politics >= 10 ? `the politics: ${b.reasons[0] || `the party needs ${c.region}`}` : b.parts.fit >= 17 ? `${c.hall} and the rooms are the best on offer` : b.parts.money >= 11 ? `the guarantee: $${b.guarantee.toLocaleString('en-CA')} on the table` : 'the strongest bid on paper'),
  region: (c, b, m) => `wants it in ${m.region === 'BC' ? 'British Columbia' : m.region === 'Prairies' ? 'the West' : m.region}`,
  tip: () => 'the leader\'s office let its preference be known',
  lobby: () => 'was asked, more than once, by someone who took the trouble',
  trade: () => 'gave a word and kept it',
  mood: (c) => `liked ${c.name} on the visit and will not be argued out of it`,
};
/** Where each member of the executive stands today, for the tally board: For, Leaning, Undecided or Against each bid. */
export function tallyBoard(state, conv) {
  const short = conv.bids.filter((b) => ['short', 'won', 'lost'].includes(b.status));
  return conv.exec.map((m) => {
    const views = short.map((b) => ({ city: b.city, ...memberView(state, conv, m, b) })).sort((a, b) => b.total - a.total);
    const lead = views[0], second = views[1];
    const margin = lead && second ? lead.total - second.total : 9;
    const top = lead ? Object.entries(lead.terms).filter(([k]) => k !== 'mood' || margin < 0.6).sort((a, b) => b[1] - a[1])[0] : null;
    const b = lead ? short.find((x) => x.city === lead.city) : null;
    return { key: m.key, name: m.player ? state.player.name : m.name, role: m.role, region: m.region, player: !!m.player, npcId: m.npcId || null, first: lead?.city || null, firm: margin >= 1.6 ? 'for' : margin >= 0.6 ? 'leaning' : 'undecided', margin: round(margin, 1), reason: lead && top ? REASON[top[0]](cityOf(b), b, m) : '', lobbied: Object.keys(m.lobby || {}).length > 0, traded: m.trade || null };
  });
}
/** The executive votes: an exhaustive ballot of named members, the last city dropping off until one has a majority. */
function award(state, world, conv) {
  let alive = conv.bids.filter((b) => b.status === 'short');
  if (!alive.length) alive = conv.bids.slice(0, 1);
  // an NPC leader tips a city where the leader's office has a reason to (home, or the region the party must win)
  const k = conv.party, leaderIsPlayer = state.parties[k]?.leaderId === state.player.id;
  if (!leaderIsPlayer && conv.tip === undefined) { const lp = leaderProv(state, world, k); const home = alive.find((b) => cityOf(b).prov === lp); conv.tip = home && (state.parties[k].leaderSecurity ?? 70) >= 55 ? home.city : rngFrom(state.seed, conv.id, 'tip').chance(0.5) ? alive.slice().sort((a, b) => b.parts.politics - a.parts.politics)[0].city : null; }
  const voters = conv.exec.filter((m) => !m.player || conv.playerVote);
  const rounds = [];
  for (let n = 1; n <= 5 && alive.length; n++) {
    const votes = Object.fromEntries(alive.map((b) => [b.city, []]));
    for (const m of voters) {
      let choice;
      if (m.player) choice = alive.some((b) => b.city === conv.playerVote) ? conv.playerVote : null;
      else if (m.leaders && conv.tip && alive.some((b) => b.city === conv.tip)) choice = conv.tip;
      else choice = alive.map((b) => ({ city: b.city, t: memberView(state, conv, m, b).total })).sort((a, b) => b.t - a.t)[0].city;
      if (choice) votes[choice].push(m.key);
    }
    const tally = alive.map((b) => ({ city: b.city, votes: votes[b.city].length, who: votes[b.city] })).sort((a, b) => b.votes - a.votes || bidTotal(alive.find((x) => x.city === b.city)) - bidTotal(alive.find((x) => x.city === a.city)));
    const cast = tally.reduce((s, x) => s + x.votes, 0);
    const rec = { n, tally };
    rounds.push(rec);
    if (tally[0].votes * 2 > cast || alive.length <= 1 || (alive.length === 2 && tally[0].votes !== tally[1].votes)) break;
    if (alive.length === 2) { rec.note = 'A tie: the president casts the deciding vote.'; const pres = conv.exec[0]; const pick = alive.map((b) => ({ city: b.city, t: memberView(state, conv, pres, b).total })).sort((a, b) => b.t - a.t)[0].city; tally.sort((a) => (a.city === pick ? -1 : 1)); break; }
    rec.dropped = tally[tally.length - 1].city;
    alive = alive.filter((b) => b.city !== rec.dropped);
  }
  const last = rounds[rounds.length - 1];
  const winner = last.tally[0].city, runner = last.tally[1]?.city || null;
  const board = tallyBoard(state, conv);
  conv.award = { week: state.week, rounds, winner, runnerUp: runner, tip: conv.tip || null, reasons: Object.fromEntries(board.map((m) => [m.key, m.reason])) };
  for (const b of conv.bids) if (b.status === 'short') b.status = b.city === winner ? 'won' : 'lost';
  const c = CITY_BY_ID[winner];
  conv.host = { id: c.id, name: c.name, prov: c.prov, region: c.region, hall: c.hall, hotel: c.hotel, paper: c.paper, lang: c.lang, hours: c.hours, mayor: mayorOf(state, world, c).name };
  conv.status = 'awarded';
  const cy = store(state).cycle[k];
  cy.nextRunnerUp = runner;
  const P = state.parties[k];
  P.strength[c.prov] = clamp((P.strength[c.prov] ?? 30) + 3, 0, 100);
  if (conv.tip && conv.tip !== winner) P.leaderSecurity = clamp((P.leaderSecurity ?? 70) - 2, 0, 100);
  note(state, conv, 'award', `${c.name} will host the ${partyName(state, k)} policy convention on ${convDates(conv)}: the national executive chose it ${last.tally[0].votes} to ${last.tally[1]?.votes ?? 0}${runner ? ` over ${CITY_BY_ID[runner].name}` : ''} on the ${['first', 'second', 'third', 'fourth', 'fifth'][rounds.length - 1]} ballot. ${cap(c.hall)} is booked; so is ${c.hotel}.${conv.tip && conv.tip !== winner ? ` The leader's office had let it be known it preferred ${CITY_BY_ID[conv.tip].name}.` : ''}`);
  for (const b of conv.bids) {
    if (!b.player) continue;
    if (b.city === winner) bidWon(state, world, conv, b);
    else if (['lead', 'join', 'client', 'back'].includes(b.player.role) && b.status === 'lost') bidLost(state, world, conv, b, `lost to ${c.name} in the executive's vote`);
  }
  if (conv.execSeat && conv.playerVote) logLive(state, { kind: 'convention', what: `voted for ${CITY_BY_ID[conv.playerVote]?.name || 'a city'} on the ${partyName(state, k)} national executive`, how: conv.playerVote === winner ? 'It was the winning side.' : `${c.name} won.` });
}
function bidWon(state, world, conv, b) {
  const c = cityOf(b), p = state.player, role = b.player.role, fx = [];
  const lead = role === 'lead', own = homeCity(state, world)?.id === c.id;
  const give = (path, amount, reason) => { const got = applyDelta(state, { path, amount, reason, source: 'live', kind: 'event', noCurve: true }); if (got) fx.push({ path, amount: round(got, 1) }); };
  if (role === 'lead' || role === 'join') {
    if (own && !p.ridingDeferred) give('local', lead ? 6 : 3, `${c.name} won the ${partyName(state, conv.party)} convention`);
    if (p.party === conv.party) give('partyBase', lead ? 5 : 2.5, `Brought the convention to ${c.name}`);
    give('profile', lead ? 3 : 1, `The ${c.name} bid`);
    if (p.party === conv.party && p.association && own) setBar(state, 'association', clamp((p.association.health || 50) + (lead ? 8 : 4), 0, 100), `${c.name} won the ${partyName(state, conv.party)} convention`, 'live');
    if (posOf(state) === 'mayor') give('groups.business', 1.5, `Two thousand delegates and their hotel bills are coming to ${c.name}`);
  } else if (role === 'client') { give('money.personal', b.player.fee || 1500, `Success fee: ${c.hotel.replace(/^the /, '')} lands the ${partyName(state, conv.party)} convention`); give('profile', 1, 'Landed a convention for a client'); }
  else if (role === 'back') give('partyBase', 1, `Backed the winning city, ${c.name}`);
  b.player.outcome = { won: true, fx };
  logLive(state, { kind: 'convention', won: true, what: `${role === 'lead' ? 'led' : role === 'join' ? 'worked on' : role === 'client' ? 'lobbied for a client in' : 'backed'} the ${c.name} bid for the ${partyName(state, conv.party)} policy convention, and it won`, how: `The national executive chose ${c.name} on ${conv.award.rounds.length === 1 ? 'the first ballot' : `ballot ${conv.award.rounds.length}`}.` });
}
function bidLost(state, world, conv, b, how) {
  if (b.player.outcome) return;
  const c = cityOf(b), p = state.player, role = b.player.role, fx = [];
  const give = (path, amount, reason) => { const got = applyDelta(state, { path, amount, reason, source: 'live', kind: 'event', noCurve: true }); if (got) fx.push({ path, amount: round(got, 1) }); };
  if (role === 'lead' || role === 'join') { if (p.party === conv.party) give('partyBase', 1, `Fought for ${c.name}: the party saw the work`); if (homeCity(state, world)?.id === c.id && !p.ridingDeferred) give('local', -1, `${c.name} lost the convention`); }
  b.player.outcome = { won: false, fx, how };
  logLive(state, { kind: 'convention', won: false, what: `${role === 'lead' ? 'led' : role === 'join' ? 'worked on' : role === 'client' ? 'lobbied for a client in' : 'backed'} the ${c.name} bid for the ${partyName(state, conv.party)} policy convention`, how: `${c.name} was ${how}.` });
}

// ------------------------------------------------------------------------------------------------ the player's part in a bid
/** What the player may do in this bid contest, by position: {role, home, canStart, ...}. */
export function bidRole(state, world, conv) {
  const p = state.player, pos = posOf(state);
  const own = p.party === conv.party && pos !== 'media';
  const home = homeCity(state, world);
  const mine = conv.bids.find((b) => b.player);
  const leader = state.parties[conv.party]?.leaderId === p.id;
  return { own, pos, press: pos === 'media', mayor: pos === 'mayor', lobbyist: pos === 'lobbyist', donor: ['union', 'business'].includes(pos), leader, execSeat: playerExecSeat(state, conv), home, mine: mine || null,
    // a party member bids for their own city; a mayor may bid for any party's convention
    canBid: (own || pos === 'mayor') && !!home && !leader && !playerExecSeat(state, conv) };
}
const BID_TASKS = {
  mayor: { label: 'Line up the mayor', preview: 'City hall behind the bid: the buses, the police overtime, a council resolution. Worth 3 points and a good site visit.', attr: 'backroom' },
  hall: { label: 'Book the hall', preview: 'A signed hold on the hall for the weekend, with the floor plan. Up to 4 points on the fit, and a good site visit.', attr: 'organization' },
  hotel: { label: 'Hold the rooms', preview: 'A block of rooms in writing at a delegate rate. The visitors will ask to see the letter.', attr: 'organization' },
  money: { label: 'Raise the guarantee', preview: 'Pledges from local business and the provincial wing: every $10,000 is a point, to 5.', attr: 'organization' },
  assoc: { label: 'Bring in the riding associations', preview: 'Volunteers, billets and a supper for the visitors. Up to 2 points on the local machine.', attr: 'retail' },
};
export const bidTasks = () => Object.entries(BID_TASKS).map(([id, t]) => ({ id, label: t.label, preview: t.preview }));
const attr = (state, k) => state.player.attrs?.[k] ?? 5;
function spend(state, hours) {
  if (hours > freeHours(state) + 1e-9) return `Needs ${hours} free hours this week; you have ${Math.max(0, round(freeHours(state), 1))}.`;
  const h = state.player.hours;
  h.cardHours = (h.cardHours || 0) + hours;
  return null;
}
/** The player acts in a bid: start or join one, line things up, lobby and trade, tip, vote, cover it, back a city. */
export function bidAct(state, world, convId, act, arg = null, arg2 = null) {
  const conv = convById(state, convId);
  if (!conv) return { ok: false, error: 'No such convention.' };
  if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
  const R = bidRole(state, world, conv), p = state.player;
  const open = ['bidding', 'shortlist', 'visited'].includes(conv.status);
  if (!open) return { ok: false, error: conv.status === 'called' ? `Bids open the week of ${longDate(weekStart(conv.ms.bids), false)}.` : 'The site has been chosen.' };
  const pn = partyName(state, conv.party);
  const mine = R.mine;
  if (act === 'start' || act === 'join') {
    if (!R.canBid) return { ok: false, error: R.leader ? 'The leader does not bid: the leader tips.' : R.execSeat ? 'You sit on the executive that chooses: you cannot bid as well.' : R.home ? 'Only a member of the party, or a mayor, can bring a bid.' : 'Choose a riding first: a bid needs a home.' };
    if (mine) return { ok: false, error: `You are already with the ${cityOf(mine).name} bid.` };
    const city = R.home;
    let b = conv.bids.find((x) => x.city === city.id);
    if (b && b.status === 'cut') return { ok: false, error: `${city.name} is off the shortlist.` };
    if (!b) {
      if (conv.status !== 'bidding') return { ok: false, error: 'The shortlist is drawn: no new bids.' };
      if (!eligibleCities(state, world, conv).some((c) => c.id === city.id)) return { ok: false, error: store(state).cycle[conv.party]?.lastCity === city.id ? `${city.name} hosted the last one: the same city never hosts twice running.` : hostedNear(state, conv, city.id) ? `${city.name} is hosting another party's convention that year.` : `${city.name} has not the hall or the rooms for ${conv.delegates.toLocaleString('en-CA')} delegates.` };
      const err = spend(state, HOURS.bidTask);
      if (err) return { ok: false, error: err };
      b = makeBid(state, world, conv, city, { player: { role: 'lead', lined: {}, acts: {}, stops: [] } });
      b.chair = { name: p.name, role: `chairman of the ${city.name} bid`, player: true };
      conv.bids.push(b);
      logLive(state, { kind: 'convention', what: `put ${city.name} forward to host the ${pn} policy convention and took the chair of the bid` });
      note(state, conv, 'bid-entered', `${city.name} enters the contest to host the ${pn} convention, with ${p.name} in the chair of its bid committee.`);
      return { ok: true, text: `${city.name} is in. You chair the bid: line up the mayor, the hall, the rooms and the money, and write the pitch before the shortlist.` };
    }
    const err = spend(state, 1);
    if (err) return { ok: false, error: err };
    b.player = { role: 'join', lined: {}, acts: {}, stops: [] };
    logLive(state, { kind: 'convention', what: `joined the ${city.name} committee bidding for the ${pn} policy convention` });
    return { ok: true, text: `${b.chair.name} makes room for you on the ${city.name} committee. What you line up counts for the bid.` };
  }
  if (act === 'task') {
    const T = BID_TASKS[arg];
    if (!T || !mine || !['lead', 'join'].includes(mine.player.role)) return { ok: false, error: 'You are not on a bid committee.' };
    if (mine.status === 'cut' || conv.status === 'visited' && arg !== 'money') return { ok: false, error: mine.status === 'cut' ? 'Your city is off the shortlist.' : 'The visitors have been and gone: only the money can still move.' };
    if (mine.player.lined[arg]) return { ok: false, error: 'That is already lined up.' };
    if ((mine.player.acts[state.week] || 0) >= 3) return { ok: false, error: 'Three calls for the bid this week is all the committee can absorb. More next week.' };
    const err = spend(state, HOURS.bidTask);
    if (err) return { ok: false, error: err };
    mine.player.acts[state.week] = (mine.player.acts[state.week] || 0) + 1;
    const c = cityOf(mine), r = rngFrom(state.seed, conv.id, 'task', arg, state.week);
    const skill = attr(state, T.attr) + (posOf(state) === 'mayor' && arg === 'mayor' ? 4 : 0) + r.normal(0, 1.8);
    const ok = skill >= 4.2;
    let text;
    if (arg === 'mayor') { if (ok) { mine.parts.machine = round(Math.min(BID.machine, mine.parts.machine + 3), 1); mine.player.lined.mayor = true; } text = posOf(state) === 'mayor' && c.own !== false ? 'You are the mayor. Council passed the resolution of welcome on a show of hands, and the transit commission will run the buses.' : ok ? `Mayor ${mine.people.mayor.name} will welcome the convention in person and has asked the works department about the buses.` : `Mayor ${mine.people.mayor.name} was pleasant and promised nothing. Council meets again next month.`; }
    if (arg === 'hall') { if (ok) { mine.parts.fit = round(Math.min(BID.fit, mine.parts.fit + 4), 1); mine.player.lined.hall = true; } text = ok ? `${mine.people.hall.name} signed a hold on ${c.hall} for the weekend and threw in the meeting rooms for the workshops.` : `${mine.people.hall.name} has another booking pencilled in for that weekend and will not move it for a hold without a deposit.`; }
    if (arg === 'hotel') { if (ok) { mine.parts.fit = round(Math.min(BID.fit, mine.parts.fit + 1.5), 1); mine.player.lined.hotel = true; } text = ok ? `${mine.people.hotel.name} put a block of rooms at ${c.hotel} in writing, at a rate a riding association can afford.` : `${mine.people.hotel.name} offered the ballroom and a "best efforts" letter on the rooms. The executive has seen those letters before.`; }
    if (arg === 'money') { const raised = ok ? Math.round((10 + attr(state, 'organization') * 4 + r.int(0, 14)) / 5) * 5 : r.int(1, 2) * 5; const pts = Math.min(5, raised / 10); mine.guarantee += raised * 1000; mine.parts.money = round(Math.min(BID.money, mine.parts.money + pts), 1); if (ok) mine.player.lined.money = true; text = `${mine.people.wing.name} and four local businesses pledged $${(raised * 1000).toLocaleString('en-CA')} toward the guarantee${ok ? '' : '; it is less than was hoped'}. The bid now guarantees $${mine.guarantee.toLocaleString('en-CA')}.`; }
    if (arg === 'assoc') { if (ok) { mine.parts.machine = round(Math.min(BID.machine, mine.parts.machine + 2), 1); mine.player.lined.assoc = true; } text = ok ? `${mine.people.assoc.name} has a list of two hundred volunteers and eighty billets, and the women of three associations will cater the supper for the visitors.` : `${mine.people.assoc.name} is willing, but two of the city's riding associations are not speaking to each other and will not share a committee.`; }
    logLive(state, { kind: 'convention', won: ok ? null : false, what: `worked on the ${c.name} bid for the ${pn} convention: ${T.label.toLowerCase()}`, how: text });
    return { ok: true, text, landed: ok };
  }
  if (act === 'stops') {
    if (!mine || !['lead', 'join'].includes(mine.player.role)) return { ok: false, error: 'You are not on a bid committee.' };
    if (conv.status !== 'shortlist' || mine.status !== 'short') return { ok: false, error: conv.status === 'bidding' ? 'The itinerary is set once the shortlist is out.' : 'The visit is over.' };
    const ids = String(arg || '').split(',').filter((x) => VISIT_STOPS[x]).slice(0, 3);
    if (ids.length !== 3) return { ok: false, error: 'Choose three stops for the visitors.' };
    mine.player.stops = ids;
    return { ok: true, text: `The visitors' day in ${cityOf(mine).name}: ${listOf(ids.map((x) => VISIT_STOPS[x].label.toLowerCase()))}.` };
  }
  if (act === 'lobby' || act === 'trade') {
    const m = conv.exec.find((x) => x.key === arg);
    const city = arg2 || mine?.city || conv.backing;
    const b = conv.bids.find((x) => x.city === city && x.status !== 'cut');
    if (!m || !b) return { ok: false, error: b ? 'No such member of the executive.' : 'Choose a city that is still in it.' };
    if (!R.own && !R.mayor && !R.lobbyist) return { ok: false, error: 'The executive takes calls from its own party, from mayors and from the people it hires.' };
    if (m.leaders) return { ok: false, error: `${m.name} votes as the leader's office tells him to.` };
    conv.lobbyActs ||= {};
    if ((conv.lobbyActs[state.week] || 0) >= 3) return { ok: false, error: 'Three calls to the executive a week is the limit before it becomes a story.' };
    if (act === 'trade') {
      if (m.trade) return { ok: false, error: `${m.name} has already given a word on this.` };
      const err = spend(state, HOURS.lobby);
      if (err) return { ok: false, error: err };
      conv.lobbyActs[state.week] = (conv.lobbyActs[state.week] || 0) + 1;
      const want = rngFrom(state.seed, conv.id, 'want', m.key).pick(['a workshop chair for someone from the region', 'a place on the order paper for a resolution', 'your vote, some day, on something not yet named', 'a seat at the head table on the Saturday night']);
      m.trade = b.city;
      (conv.favours ||= []).push({ member: m.key, name: m.name, want, city: b.city, week: state.week, kept: null });
      logLive(state, { kind: 'convention', private: true, what: `traded a favour with ${m.name} of the ${pn} executive for a vote for ${cityOf(b).name}`, how: `The price: ${want}.` });
      return { ok: true, text: `${m.name} will vote for ${cityOf(b).name}. The price is ${want}, and ${m.gender === 'f' ? 'she' : 'he'} will remember that you owe it.` };
    }
    if (m.lobby[b.city] != null && m.lobbyWeek === state.week) return { ok: false, error: `You have made your case to ${m.name} this week.` };
    const err = spend(state, HOURS.lobby);
    if (err) return { ok: false, error: err };
    conv.lobbyActs[state.week] = (conv.lobbyActs[state.week] || 0) + 1;
    const r = rngFrom(state.seed, conv.id, 'lobby', m.key, state.week);
    const gain = clamp(0.5 + (attr(state, 'backroom') - 3) * 0.3 + r.normal(0.3, 0.5), 0.3, BID.member.lobbyMax);
    m.lobby[b.city] = round(clamp((m.lobby[b.city] || 0) + gain, 0, BID.member.lobbyMax), 2);
    m.lobbyWeek = state.week;
    const c = cityOf(b);
    const text = gain >= 1.5 ? `${m.name} heard you out and asked about ${c.hall}; by the end ${m.gender === 'f' ? 'she' : 'he'} was arguing your case back to you.` : gain >= 0.8 ? `${m.name} took notes and promised to "look hard at ${c.name}", which from the ${m.role.toLowerCase()} is something.` : `${m.name} was polite. "${m.region === c.region ? 'You are preaching to the choir, but the choir has other hymns.' : `Everybody has a city. Tell me why ${c.name} wins us seats.`}"`;
    logLive(state, { kind: 'convention', private: true, what: `lobbied ${m.name}, ${m.role.toLowerCase()} of the ${pn}, for ${c.name} to host the convention`, how: text });
    return { ok: true, text };
  }
  if (act === 'back') {
    const b = conv.bids.find((x) => x.city === arg && x.status !== 'cut');
    if (!b) return { ok: false, error: 'That city is not in it.' };
    if (!R.own) return { ok: false, error: 'You back a city in your own party\'s contest.' };
    if (mine) return { ok: false, error: `You are already with ${cityOf(mine).name}.` };
    const err = spend(state, 1);
    if (err) return { ok: false, error: err };
    b.player = { role: 'back', lined: {}, acts: {}, stops: [] };
    conv.backing = b.city;
    b.parts.machine = round(Math.min(BID.machine, b.parts.machine + clamp((p.meters.caucus || 30) / 60, 0.3, 1.5)), 1);
    logLive(state, { kind: 'convention', what: `signed the public letter backing ${cityOf(b).name} to host the ${pn} policy convention` });
    return { ok: true, text: `Your name is on the letter for ${cityOf(b).name}. ${b.chair.name} telephoned within the hour to say thank you; the other committees will have read it too.` };
  }
  if (act === 'pledge') {
    const b = conv.bids.find((x) => x.city === arg && x.status !== 'cut');
    if (!b || !R.donor) return { ok: false, error: R.donor ? 'That city is not in it.' : 'A pledge comes from a union or a company.' };
    if (conv.pledged) return { ok: false, error: 'You have made your pledge.' };
    const err = spend(state, 2);
    if (err) return { ok: false, error: err };
    conv.pledged = b.city;
    b.guarantee += 20000;
    b.parts.money = round(Math.min(BID.money, b.parts.money + 2), 1);
    if (!b.player) b.player = { role: 'back', lined: {}, acts: {}, stops: [] };
    logLive(state, { kind: 'convention', what: `pledged $20,000 toward ${cityOf(b).name}'s guarantee for the ${pn} policy convention` });
    return { ok: true, text: `${posOf(state) === 'union' ? 'The local' : 'The company'} puts $20,000 behind ${cityOf(b).name}. The bid's guarantee is now $${b.guarantee.toLocaleString('en-CA')}, and ${b.chair.name} knows where it came from.` };
  }
  if (act === 'client') {
    const b = conv.bids.find((x) => x.city === arg && x.status !== 'cut');
    if (!b || !R.lobbyist) return { ok: false, error: R.lobbyist ? 'That city is not in it.' : 'Only a lobbyist takes a client into this.' };
    if (mine) return { ok: false, error: `You already act for ${cityOf(mine).hotel}.` };
    const err = spend(state, 2);
    if (err) return { ok: false, error: err };
    const c = cityOf(b);
    b.player = { role: 'client', lined: {}, acts: {}, stops: [], fee: 1500 };
    logLive(state, { kind: 'convention', private: true, what: `took ${c.hotel.replace(/^the /, '')} as a client in the contest to host the ${pn} policy convention` });
    return { ok: true, text: `${b.people.hotel.name} of ${c.hotel} signs: a success fee if ${c.name} wins. You may now make the hotel's case to the executive, member by member.` };
  }
  if (act === 'tip') {
    if (!R.leader) return { ok: false, error: 'Only the leader tips the executive.' };
    const b = arg === 'none' ? null : conv.bids.find((x) => x.city === arg && x.status !== 'cut');
    if (arg !== 'none' && !b) return { ok: false, error: 'That city is not in it.' };
    conv.tip = b ? b.city : null;
    logLive(state, { kind: 'convention', private: true, what: b ? `let the ${pn} executive know the leader's office prefers ${cityOf(b).name} for the convention` : 'told the executive the leader\'s office has no preference among the cities' });
    return { ok: true, text: b ? `Your representative will vote for ${cityOf(b).name} and say why. Loyal members will follow; the others will count it against the city. If ${cityOf(b).name} loses, it is your loss too.` : 'The leader\'s office stays out of it.' };
  }
  if (act === 'vote') {
    if (!R.execSeat) return { ok: false, error: 'Only a member of the national executive votes.' };
    const b = conv.bids.find((x) => x.city === arg && x.status === 'short');
    if (!b) return { ok: false, error: conv.status === 'bidding' ? 'There is no shortlist to vote on yet.' : 'That city is not on the shortlist.' };
    conv.playerVote = b.city; conv.execSeat = true;
    return { ok: true, text: `Your ballot is marked for ${cityOf(b).name}. It is counted with the rest the week of ${longDate(weekStart(conv.ms.award), false)}; you can change it until then.` };
  }
  if (act === 'cover') {
    if (!R.press) return { ok: false, error: 'Filing on the contest is a reporter\'s work.' };
    conv.covered ||= {};
    if (conv.covered[state.week]) return { ok: false, error: 'You have filed on the contest this week.' };
    const err = spend(state, 3);
    if (err) return { ok: false, error: err };
    conv.covered[state.week] = true;
    const board = conv.status === 'bidding' ? null : tallyBoard(state, conv);
    const lead = board ? Object.entries(board.reduce((a, m) => { if (m.first) a[m.first] = (a[m.first] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1])[0] : null;
    const r = rngFrom(state.seed, conv.id, 'cover', state.week);
    const scoop = r.chance(0.3 + attr(state, 'media') * 0.05);
    applyDelta(state, { path: 'press', amount: scoop ? 1.6 : 0.8, reason: `Filed on the ${pn} site contest`, source: 'live', kind: 'event' });
    applyDelta(state, { path: 'profile', amount: scoop ? 0.8 : 0.3, reason: `Filed on the ${pn} site contest`, source: 'live', kind: 'event' });
    const text = lead && scoop ? `A member of the executive, not for attribution, counts ${lead[1]} of ${conv.exec.length} votes for ${CITY_BY_ID[lead[0]].name}. Your desk runs it above the fold of the national page, and two bid committees telephone to say it is wrong.` : `Your piece on the cities courting the ${pn} runs inside: the halls, the guarantees, and who on the executive owes what to whom.`;
    logLive(state, { kind: 'convention', what: `filed a story on the contest to host the ${pn} policy convention`, how: text });
    return { ok: true, text };
  }
  return { ok: false, error: 'Not possible.' };
}
/** The player's pitch for their city has been judged: its band becomes the bid's pitch score. */
export function applyPitch(state, world, conv, band, text = '') {
  const mine = conv.bids.find((b) => b.player && ['lead', 'join'].includes(b.player.role));
  if (!mine) return null;
  mine.player.pitchBand = band;
  mine.player.pitch = String(text).slice(0, 400);
  mine.parts.pitch = BID.pitchBand[band] ?? BID.pitchBand.desk;
  logLive(state, { kind: 'convention', won: ['triumph', 'success'].includes(band) ? true : ['flop', 'backfire'].includes(band) ? false : null, what: `wrote the pitch for ${cityOf(mine).name} to host the ${partyName(state, conv.party)} policy convention`, quote: text, how: `The executive's reading of it: ${{ triumph: 'the best pitch in the file', success: 'a strong pitch', desk: 'a workmanlike pitch', muddle: 'a muddled pitch', flop: 'a pitch that hurt the bid', backfire: 'a pitch that hurt the bid' }[band] || 'received'}.` });
  return mine;
}

// ------------------------------------------------------------------------------------------------ the weekly tick
/** An older convention kept as a summary: where, the vote, what was carried; the working papers are dropped. */
export function summarize(c) {
  c.trimmed = true;
  c.bids = c.bids.filter((b) => ['won', 'lost'].includes(b.status)).map((b) => ({ city: b.city, status: b.status, parts: b.parts, guarantee: b.guarantee, chair: { name: b.chair.name, role: b.chair.role }, people: { mayor: b.people.mayor, assoc: b.people.assoc, wing: b.people.wing, hall: b.people.hall, hotel: b.people.hotel }, reasons: b.reasons.slice(0, 2), noise: {}, visit: null, player: b.player ? { role: b.player.role, outcome: b.player.outcome || null, lined: {}, acts: {}, stops: [] } : null }));
  c.exec = [];
  if (c.award) c.award = { week: c.award.week, winner: c.award.winner, runnerUp: c.award.runnerUp, tip: c.award.tip, reasons: {}, rounds: c.award.rounds.map((r) => ({ n: r.n, dropped: r.dropped || null, tally: r.tally.map((t) => ({ city: t.city, votes: t.votes, who: [] })) })) };
  c.news = (c.news || []).slice(-4);
  delete c.scene; delete c.lobbyActs; delete c.comLobby; delete c.covered;
  c.resolutions = (c.resolutions || []).filter((x) => x.order).map((x) => ({ id: x.id, no: x.no, order: x.order, key: x.key, issueId: x.issueId, title: x.title, short: x.short, noun: x.noun, clause: x.clause, pole: x.pole, stance: x.stance, kind: x.kind, sponsor: { wing: x.sponsor.wing, name: x.sponsor.name, role: x.sponsor.role, region: x.sponsor.region }, leaderSide: x.leaderSide, memberLean: x.memberLean, caucusLean: x.caucusLean, salience: x.salience, room: x.room, status: x.status, plenary: x.plenary, result: x.result ? { pct: x.result.pct, yes: x.result.yes, no: x.result.no, members: x.result.members, caucus: x.result.caucus, carried: x.result.carried, atOdds: x.result.atOdds, bound: x.result.bound, need: x.result.need, byRegion: [] } : null }));
  if (c.vote) c.vote.terms = (c.vote.terms || []).slice(0, 4);
}
/** A convention has been held: the party's cycle moves on two years (never less than eighteen months after a late one). */
export function rollCycle(state, conv) {
  const cy = store(state).cycle[conv.party];
  if (!cy || cy.count >= conv.n) return;
  cy.count = conv.n; cy.lastCity = conv.host?.id || null; cy.lastRegion = conv.host?.region || null; cy.runnerUp = cy.nextRunnerUp || null; cy.nextRunnerUp = null;
  cy.slot = Math.max(conv.nominal + CYCLE, conv.week + CYCLE - 26);
}
/** Hooks the floor module fills in (kept apart so that this file is only the calendar and the bids). */
export const stages = { call: null, deadline: null, order: null, book: null, hold: null, weekly: null, afterClose: null };
/** Once a week, from continuity: call conventions that are due, and move each one through its steps. Returns news lines. */
export function tickConventions(state, world) {
  const S = ensureConventions(state, world);
  const out = [];
  for (const k of activeParties(state)) {
    const cy = S.cycle[k];
    if (cy && !pendingConv(state, k) && state.week >= cy.slot - LEAD.announce) callConvention(state, world, k);
  }
  for (const conv of S.list) {
    if (['held', 'cancelled'].includes(conv.status)) { if (conv.status === 'held') stages.weekly?.(state, world, conv); continue; }
    // a race that opened without telling us (a flag raised elsewhere), or a campaign: the convention waits
    const race = (state.races || []).find((r) => r.party === conv.party && r.status === 'open');
    if (race && conv.week < race.conventionWeek + AFTER_RACE) postpone(state, world, conv, race.conventionWeek + AFTER_RACE, 'the party chooses a leader first, and the new leader will face the members six months on');
    const blk = campaignBlock(state);
    if (blk && conv.week >= blk[0] && conv.week <= blk[1]) postpone(state, world, conv, state.electionDue.week + AFTER_ELECTION.hold, 'the general election comes first');
    for (const step of MS) {
      if (conv.done[step]) continue;
      if (state.week < conv.ms[step]) break;
      conv.done[step] = state.week;
      if (step === 'bids') openBids(state, world, conv);
      else if (step === 'shortlist') shortlist(state, world, conv);
      else if (step === 'visit') siteVisits(state, world, conv);
      else if (step === 'award') award(state, world, conv);
      else stages[step]?.(state, world, conv);
    }
    if (state.week === conv.week - 4 && conv.host) note(state, conv, 'soon', `Four weeks to the ${partyName(state, conv.party)} convention in ${conv.host.name}: ${conv.delegates.toLocaleString('en-CA')} delegates are registered and ${conv.host.hotel} is full.`);
    if (state.week >= conv.week && conv.done.book) {
      stages.hold?.(state, world, conv);
    }
  }
  // keep the save small: full detail for each party's latest convention, a summary of the two before it, the log for the rest
  for (const k of Object.keys(S.cycle)) {
    const held = S.list.filter((c) => c.party === k && c.status === 'held');
    for (const c of held.slice(0, -1)) if (!c.trimmed) summarize(c);
    for (const c of held.slice(0, -3)) S.list.splice(S.list.indexOf(c), 1);
  }
  for (const c of S.list.filter((x) => x.status === 'cancelled' && state.week - x.calledWeek > 60)) S.list.splice(S.list.indexOf(c), 1);
  return out;
}

// ------------------------------------------------------------------------------------------------ views
const STAGE_LABEL = { called: 'Called: bids open soon', bidding: 'Cities are bidding', shortlist: 'Shortlist drawn: site visits next', visited: 'Site visits done: the executive votes next', awarded: 'Site chosen', resolutions: 'Resolutions are being submitted', order: 'The order paper is set', book: 'The resolutions book is out', live: 'In session', held: 'Held', cancelled: 'Cancelled' };
const nextStep = (state, conv) => { const k = MS.find((s) => !conv.done[s]); const what = { bids: 'bids open', shortlist: 'the shortlist', visit: 'the site visits', award: 'the executive chooses the city', call: 'the call for resolutions', deadline: 'resolutions close', order: 'the committee sets the order paper', book: 'the resolutions book and the first count of delegates' }[k]; return k ? { step: k, week: conv.ms[k], label: what, weeks: Math.max(0, conv.ms[k] - state.week) } : { step: 'convention', week: conv.week, label: 'the convention', weeks: Math.max(0, conv.week - state.week) }; };
/** The calendar: every party's next convention (and its last), as anyone may know it. */
export function calendarView(state, world) {
  const S = ensureConventions(state, world);
  const mine = posOf(state) === 'media' ? null : state.player.party;
  return activeParties(state).map((k) => {
    const cy = S.cycle[k] || {};
    const c = pendingConv(state, k), last = lastHeld(state, k);
    return {
      party: k, name: partyName(state, k), mine: k === mine, id: c?.id || null, week: c?.week ?? cy.slot ?? null, nominal: cy.slot ?? null, firm: !!c, dates: c ? convDates(c) : null, weeksLeft: c ? Math.max(0, c.week - state.week) : cy.slot != null ? Math.max(0, cy.slot - state.week) : null,
      status: c?.status || 'not_called', stage: c ? STAGE_LABEL[c.status] || c.status : 'Not yet called', next: c ? nextStep(state, c) : cy.slot != null ? { step: 'announce', week: cy.slot - LEAD.announce, label: 'the date is announced', weeks: Math.max(0, cy.slot - LEAD.announce - state.week) } : null,
      host: c?.host?.name || null, hall: c?.host?.hall || null, delegates: c?.delegates ?? sizeOf(state, k), small: (c?.delegates ?? sizeOf(state, k)) < SMALL_PARTY, bidders: c && !c.host ? c.bids.filter((b) => b.status !== 'cut').map((b) => cityOf(b).name) : [], postponed: c?.postponed?.slice(-1)[0] || null,
      last: last ? { id: last.id, week: last.week, host: last.host?.name || null, approval: last.vote?.pct ?? null, outcome: last.vote?.band || null } : null,
    };
  }).sort((a, b) => (a.week ?? 9e9) - (b.week ?? 9e9));
}
/** Entries for the desk diary: the convention weekend, and the bid and resolution steps of the player's own party. */
export function conventionDiary(state, world) {
  const out = [];
  for (const c of store(state).list) {
    if (['held', 'cancelled'].includes(c.status)) continue;
    const own = c.party === state.player.party && posOf(state) !== 'media';
    if (c.week === state.week && c.host) convDays(c).forEach((date, i) => out.push({ date, time: i === 0 ? '13:00' : '09:00', label: `${partyName(state, c.party)} convention, ${c.host.name}: ${['opening and workshops', 'the plenary', 'the leader\'s speech and the vote'][i]}`, kind: 'event', ref: `convention/${c.id}` }));
    if (!own) continue;
    for (const k of MS) if (c.ms[k] === state.week && !c.done[k]) out.push({ date: addDays(weekStart(state.week), 3), time: '17:00', label: `Convention: ${{ bids: 'bids open', shortlist: 'the shortlist is drawn', visit: 'the site visits', award: 'the executive votes on the city', call: 'the call for resolutions goes out', deadline: 'resolutions close', order: 'the order paper is set', book: 'the resolutions book is mailed' }[k]}`, kind: 'event', ref: `convention/${c.id}` });
  }
  return out;
}
/**
 * What stops the clock at week w (fast-forward, and the second week of a two-week turn): the player's own party's
 * convention weekend, and the steps the player has a part in (a bid they are on, a seat on the executive, a
 * resolution to file). Nothing here is decided for the player: the game waits.
 */
export function conventionStops(state, world, w = state.week + 1) {
  const out = [], p = state.player;
  if (!p) return out;
  const mine = posOf(state) === 'media' ? null : p.party;
  for (const c of store(state).list) {
    if (['held', 'cancelled'].includes(c.status)) { if (c.aftermath?.decision === 'player_pending' && c.aftermath.leader === p.id) out.push({ kind: 'convention', ref: c.id, text: 'The party is waiting to hear whether you will stay as leader.' }); continue; }
    const pn = partyName(state, c.party);
    if (c.week === w && c.host && c.party === mine) out.push({ kind: 'convention', ref: c.id, text: `The ${pn} convention opens in ${c.host.name}.` });
    const onBid = c.bids.some((b) => b.player && ['lead', 'join'].includes(b.player.role) && b.status !== 'cut');
    const seat = c.party === mine && !!playerExecSeat(state, c);
    const leader = c.party === mine && state.parties[c.party]?.leaderId === p.id;
    for (const k of ['shortlist', 'visit', 'award']) if (c.ms[k] === w && !c.done[k] && (onBid || ((seat || leader) && k === 'award'))) out.push({ kind: 'convention', ref: c.id, text: `The ${pn} convention: ${{ shortlist: 'the executive draws its shortlist this week', visit: 'the executive\'s visitors are in town this week', award: 'the executive chooses the city this week' }[k]}.` });
    if (c.party === mine && c.ms.bids === w && !c.done.bids && !seat && !leader) out.push({ kind: 'convention', ref: c.id, text: `Cities may bid for the ${pn} convention from this week.` });
    if (c.party === mine && c.ms.call === w && !c.done.call) out.push({ kind: 'convention', ref: c.id, text: `The ${pn} convention calls for resolutions this week.` });
  }
  return out;
}
/** The bid contest as the player may see it. Another party's contest shows what the papers know; the tally board is the party's own. */
export function bidView(state, world, conv) {
  const R = bidRole(state, world, conv);
  const inside = R.own || !!R.mine;      // a member of the party, or someone working on one of its bids
  const showScores = inside || R.press;
  const bids = conv.bids.map((b) => {
    const c = cityOf(b);
    return {
      city: b.city, name: c.name, prov: c.prov, region: c.region, hall: c.hall, cap: c.cap, hotel: c.hotel, rooms: c.rooms, paper: c.paper, status: b.status, chair: b.chair, people: b.people, guarantee: b.guarantee, reasons: b.reasons,
      parts: showScores ? b.parts : null, total: showScores ? bidTotal(b) : null, visit: b.visit ? { stops: b.visit.stops, visitors: b.visit.visitors, good: b.visit.delta >= 1.5, bad: b.visit.delta <= -1.5 } : null,
      mine: b.player ? { role: b.player.role, lined: b.player.lined, pitchBand: b.player.pitchBand || null, stops: b.player.stops || [], outcome: b.player.outcome || null, actsLeft: Math.max(0, 3 - (b.player.acts?.[state.week] || 0)) } : null,
    };
  }).sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
  const open = ['bidding', 'shortlist', 'visited'].includes(conv.status) && state.phase === 'open';
  const acts = { can: open, start: null, tasks: [], pitch: false, stops: null, lobby: false, trade: false, back: false, pledge: false, client: false, tip: null, vote: null, cover: false, why: !open ? (state.phase !== 'open' ? 'The week is done: your next move opens with the next turn.' : conv.status === 'called' ? `Bids open the week of ${longDate(weekStart(conv.ms.bids), false)}.` : null) : null };
  if (open) {
    const mine = R.mine;
    const onCommittee = mine && ['lead', 'join'].includes(mine.player.role) && mine.status !== 'cut';
    if (R.canBid && !mine) { const exists = conv.bids.find((b) => b.city === R.home.id); acts.start = exists ? (exists.status === 'cut' ? null : { act: 'join', city: R.home.name, label: `Join the ${R.home.name} bid committee`, preview: `${exists.chair.name} chairs it. An hour to sign on; what you line up afterwards counts for the bid.`, own: R.home.own }) : conv.status === 'bidding' && eligibleCities(state, world, conv).some((c) => c.id === R.home.id) ? { act: 'start', city: R.home.name, label: `Put ${R.home.name} forward and chair the bid`, preview: `${HOURS.bidTask} hours to file. ${R.home.own ? 'Your own city' : `The nearest city to your riding with a hall big enough (${R.home.hall})`}: ${politicsOf(state, world, conv, R.home).reasons[0] || 'the executive will want to hear why'}.`, own: R.home.own } : null; if (!acts.start) acts.startWhy = !R.home ? null : exists?.status === 'cut' ? `${R.home.name} is off the shortlist.` : conv.status !== 'bidding' ? 'The shortlist is drawn: no new bids.' : store(state).cycle[conv.party]?.lastCity === R.home.id ? `${R.home.name} hosted the last one: the same city never hosts twice running.` : hostedNear(state, conv, R.home.id) ? `${R.home.name} hosts another party that year.` : `${R.home.name} has not the hall or the rooms for this convention.`; }
    if (onCommittee) {
      acts.tasks = bidTasks().map((t) => ({ ...t, done: !!mine.player.lined[t.id], hours: HOURS.bidTask, closed: conv.status === 'visited' && t.id !== 'money' }));
      acts.pitch = !mine.player.pitchBand && conv.status !== 'visited';
      if (conv.status === 'shortlist' && mine.status === 'short') acts.stops = { options: visitStops(), chosen: mine.player.stops || [] };
    }
    acts.lobby = (R.own || R.mayor || R.lobbyist) && conv.status !== 'bidding' && (!!mine || !!conv.backing || R.own);
    acts.trade = acts.lobby && !!mine;
    acts.back = R.own && !mine && !R.leader && !R.execSeat;
    acts.pledge = R.donor && !conv.pledged;
    acts.client = R.lobbyist && !mine;
    if (R.leader) acts.tip = { chosen: conv.tip ?? null };
    if (R.execSeat) acts.vote = { chosen: conv.playerVote || null, open: conv.status !== 'bidding' };
    acts.cover = R.press && !conv.covered?.[state.week];
    acts.lobbyLeft = Math.max(0, 3 - (conv.lobbyActs?.[state.week] || 0));
  }
  const board = inside && ['shortlist', 'visited', 'awarded'].includes(conv.status) || (conv.award && inside) ? tallyBoard(state, conv).map((m) => ({ ...m, firstName: m.first ? CITY_BY_ID[m.first].name : null })) : null;
  const awardV = conv.award ? { winner: CITY_BY_ID[conv.award.winner].name, runnerUp: conv.award.runnerUp ? CITY_BY_ID[conv.award.runnerUp].name : null, tip: conv.award.tip ? CITY_BY_ID[conv.award.tip].name : null,
    rounds: conv.award.rounds.map((r) => ({ n: r.n, note: r.note || null, dropped: r.dropped ? CITY_BY_ID[r.dropped].name : null, tally: r.tally.map((t) => ({ city: CITY_BY_ID[t.city].name, votes: t.votes, who: inside ? t.who.map((key) => { const m = conv.exec.find((x) => x.key === key); return m ? { name: m.player ? state.player.name : m.name, role: m.role, reason: conv.award.reasons[key] || '' } : null; }).filter(Boolean) : [] })) })) } : null;
  return { role: { own: R.own, inside, press: R.press, leader: R.leader, execSeat: R.execSeat, home: R.home ? { name: R.home.name, own: R.home.own } : null, mine: R.mine ? cityOf(R.mine).name : null, mineRole: R.mine?.player.role || null }, bids, acts, board, award: awardV, favours: inside ? (conv.favours || []) : [], exec: inside ? conv.exec.map((m) => ({ key: m.key, name: m.player ? state.player.name : m.name, role: m.role, region: m.region, leaders: !!m.leaders, traded: m.trade ? CITY_BY_ID[m.trade].name : null })) : [] };
}
export { HOURS, STAGE_LABEL, MS };
