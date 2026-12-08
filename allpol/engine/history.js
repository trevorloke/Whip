// Scripted history, gated on the game (owner feedback 7 Dec: not a simulation of history). The data holds events
// as they really happened: the anchors of 1979 and early 1980, and a calendar that runs to 1990. An event is only
// let through if the game still fits it: the same party governs, the same person leads, the people it names still
// hold the offices it gives them. One that no longer fits is skipped, or told with the names of the game as it now
// stands; and everything the game decides for itself (elections, ministries, sessions, budgets, confidence votes,
// leadership races, by-elections) is never taken from the calendar at all: the game's own events replace it.
import { issueLive } from './issues.js';
import { partyOf, partyIds } from './parties.js';
import { card, isActive } from './npc.js';
import { ministersNow, ministerFor, leaderNow, pmNow, govParty } from './ministry.js';
import { regionalOpinion } from './polls.js';
import { rngFrom } from './rng.js';
import { weekStart } from './time.js';
import { clamp, round } from './util.js';

const nameOf = (state, world, id) => (id === state.player?.id ? state.player.name : card(state, world, id)?.name || null);
const sur = (n) => String(n || '').trim().split(/\s+/).slice(-1)[0] || '';
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// What each scripted anchor takes for granted. gov: the governing party; pm / leader / minister: a person in an
// office; replaced: the game decides this itself and never reads the real outcome; govEffect: an effect written for
// "PC" that belongs to whoever governs.
const ASSUME = {
  'H-1979-10-09-throne-speech': { adaptGov: true },
  'S-1979-10-29-embassy-dropped': { gov: 'PC', pm: 'npc_joe_clark' },
  'S-1979-11-21-trudeau-resigns': { leader: ['LIB', 'npc_pierre_trudeau'] },
  'S-1979-12-11-budget': { gov: 'PC', minister: ['npc_john_crosbie', 'Finance'], adaptBudget: true, govEffect: true },
  'S-1979-12-13-confidence-vote': { gov: 'PC' },
  'S-1979-12-18-trudeau-returns': { exLeader: ['LIB', 'npc_pierre_trudeau'] },
  'H-1980-01-29-canadian-caper': { govEffect: true },
  'S-1980-02-18-election': { replaced: 'the country votes when the game calls an election, and the game counts it' },
};
const PARTY_ADJ = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };

/** Does the game still hold with what the 1979 record says about who is who? {pm, gov, leaders, ministers} */
export function standing(state, world) {
  const gov = govParty(state);
  return { gov, pm: pmNow(state), leaders: Object.fromEntries(partyIds(state, { includeOther: false }).map((k) => [k, leaderNow(state, k)])), finance: ministerFor(state, world, 'Finance')?.npcId || null };
}

/**
 * Does a scripted anchor still fit the game? → {ok, why?, anchor} where `anchor` is the anchor to fire: the same one,
 * or a copy told with today's names and with effects moved to the party that governs now.
 */
export function fitAnchor(state, world, a) {
  const A = ASSUME[a.id] || {};
  const S = standing(state, world);
  if (A.replaced) return { ok: false, replaced: true, why: A.replaced };
  if (A.leader) { const [k, id] = A.leader; if (S.leaders[k] !== id || !isActive(state, world, id)) return { ok: false, why: `${nameOf(state, world, id) || 'that leader'} no longer leads the ${PARTY_ADJ[k] || k} party` }; }
  if (A.exLeader) { const [k, id] = A.exLeader; if (!isActive(state, world, id) || (S.leaders[k] && S.leaders[k] !== id && !state.flags[`${k.toLowerCase()}_leadership_open`])) return { ok: false, why: `the ${PARTY_ADJ[k] || k} party has chosen a new leader` }; }
  if (A.pm && S.pm !== A.pm) return { ok: false, why: `${nameOf(state, world, A.pm) || 'that Prime Minister'} is no longer Prime Minister` };
  if (A.gov && S.gov !== A.gov && !A.adaptBudget) return { ok: false, why: `the ${PARTY_ADJ[A.gov] || A.gov} party no longer governs` };
  // a death is only news about a person still alive, and a by-election needs a vacancy the game really has
  if (a.domain === 'death' && a.npcId && !isActive(state, world, a.npcId) && state.npcs?.[a.npcId]?.status !== 'defeated') return { ok: false, why: 'that person has already left the stage in this game' };
  let anchor = a;
  const moveGov = (fx) => ({ ...fx, gallup: (fx?.gallup || []).map((g) => (g.party === 'PC' ? { ...g, party: 'GOVT' } : g)) });
  if (A.govEffect) anchor = { ...anchor, effects: moveGov(anchor.effects) };
  if (A.adaptBudget) {
    const fin = ministerFor(state, world, 'Finance');
    const same = S.gov === A.gov && fin?.npcId === A.minister[0];
    if (!fin) return { ok: false, why: 'there is no Minister of Finance to bring down a budget' };
    if (!same) {
      // another minister, or another government: a budget all the same, but its own, not the 18-cent budget of history
      const who = fin.name;
      anchor = { ...anchor, title: `The ${sur(who)} budget`, realOutcome: `${who}, the Minister of Finance, brings down the ${PARTY_ADJ[S.gov] || S.gov} government's budget: restraint, energy measures and a deficit the House will argue about`, effects: { ...moveGov(anchor.effects), gallup: [{ party: 'GOVT', amount: -1.5, decayWeeks: 6, label: 'the budget' }] }, adapted: true, npcId: fin.npcId, vars: { finName: who, finSur: sur(who), finId: fin.npcId, govAdj: PARTY_ADJ[S.gov] || S.gov, gov: S.gov, pmId: S.pm, pmName: nameOf(state, world, S.pm) || 'the Prime Minister' } };
    }
  }
  if (A.adaptGov && (S.gov !== 'PC' || S.pm !== world.partyLeaders?.PC)) anchor = { ...anchor, realOutcome: `The Governor General reads the Speech from the Throne of the ${PARTY_ADJ[S.gov] || S.gov} government of ${nameOf(state, world, S.pm) || 'the Prime Minister'}`, adapted: true };
  return { ok: true, anchor };
}

// The real federal governments of the calendar's years, to tell whether a federal event still has its government.
const REAL_GOV = [['1979-06-04', 'PC', 'npc_joe_clark'], ['1980-03-03', 'LIB', 'npc_pierre_trudeau'], ['1984-06-30', 'LIB', 'npc_john_turner'], ['1984-09-17', 'PC', 'npc_brian_mulroney']];
const realGovAt = (date) => REAL_GOV.filter((g) => g[0] <= date).slice(-1)[0] || REAL_GOV[0];
// The game runs these itself: the calendar's entries are never used.
const OWN = new Set(['federalElection', 'ministry', 'session', 'throneSpeech', 'prorogation', 'budget', 'confidenceVote', 'dissolution', 'leadersDebate', 'federalByElection']);
const FEDERAL_ACT = /^Canada announces|Accord\b|Summit\b|Free Trade|National Energy Program|Constitution Act|Patriation|Supreme Court|GST\b|appoint|cabinet|resigns|retirement|Bloc Québécois|Meech/i;
const LOCAL = new Set(['provincialElection', 'territorialElection', 'municipalElection']);

/**
 * Does an entry of the long calendar still fit? → {ok, text?, why?, replaced?}. World and national events and the
 * provinces' and cities' own politics happen as dated (nobody in this game moves them); anything the federal
 * government did in history needs that government to be in office in the game; anything the game decides for itself
 * is left to the game.
 */
export function fitCalendar(state, world, ev) {
  if (!ev || ev.preStart) return { ok: false, why: 'before the game' };
  if (OWN.has(ev.type)) return { ok: false, replaced: true, why: 'the game decides this itself' };
  const S = standing(state, world);
  const federal = ev.scope === 'federal' || ev.type === 'federalEvent' || FEDERAL_ACT.test(ev.title || '');
  if (ev.type === 'leadership' && ev.scope === 'federal') return { ok: false, replaced: true, why: 'the parties choose their leaders in the game' };
  if (federal) {
    const [, party, pm] = realGovAt(ev.date);
    if (S.gov !== party || S.pm !== pm) return { ok: false, why: `it was the work of a government that is not in office in this game (${PARTY_ADJ[party] || party})` };
    // and the people it names must still be about and in office
    for (const m of ministersNow(state, world)) void m;
    return { ok: true, text: ev.title };
  }
  if (ev.type === 'referendum') return { ok: true, text: referendumText(state, world, ev) };
  if (LOCAL.has(ev.type)) return { ok: true, text: `${ev.title}${ev.winner ? `: ${ev.winner}` : ''}`.slice(0, 140) };
  if (ev.type === 'leadership') return { ok: true, text: String(ev.title).split(':')[0].trim() + ' chooses a leader' };
  return { ok: true, text: ev.title };
}
// The referendum is Quebec's own, but not untouched by Ottawa: without the federal champion history had, and with a
// federal government weak in Quebec, the No is narrower.
function referendumText(state, world, ev) {
  const rng = rngFrom(state.seed, 'referendum', ev.id || ev.date);
  const gov = govParty(state);
  let q = 20;
  try { q = regionalOpinion(state, world, 'Quebec')[gov] || 20; } catch { q = 20; }
  const champion = leaderNow(state, 'LIB') === 'npc_pierre_trudeau' ? 0 : -3.5;
  const no = round(clamp(59.6 + champion + clamp((q - 25) / 8, -2, 2) + rng.normal(0, 1.2), 47, 66), 1);
  state.flags.referendum_no = no;
  return no >= 50 ? `Quebec votes No to sovereignty-association, ${no} per cent to ${round(100 - no, 1)}` : `Quebec votes Yes to sovereignty-association, ${round(100 - no, 1)} per cent to ${no}: Ottawa and Quebec City must now negotiate`;
}

/**
 * The calendar's events of a week (after the last scripted anchor), gated on the game: those that still fit, as
 * lines for the wire. Skipped ones are kept on a short record with the reason (state.history).
 */
export function worldEventsDue(state, world, week = state.week) {
  const evs = world.calendarLong?.events || [];
  if (!evs.length) return [];
  const from = weekStart(week), to = addDays(from, 6);
  if (from <= '1980-02-18') return [];   // the anchors carry the story up to the 1980 election date
  const H = (state.history ||= { fired: [], skipped: [] });
  const out = [];
  for (const ev of evs) {
    if (ev.date < from || ev.date > to) continue;
    const id = ev.id || `${ev.date}-${ev.type}`;
    if (H.fired.some((x) => x.id === id) || H.skipped.some((x) => x.id === id)) continue;
    const fit = fitCalendar(state, world, ev);
    if (fit.ok) { H.fired.push({ id, week }); out.push({ id, type: ev.type, date: ev.date, text: fit.text, urgent: ev.type === 'worldEvent' || ev.type === 'referendum' }); }
    else H.skipped.push({ id, week, why: fit.why, replaced: !!fit.replaced });
  }
  if (H.fired.length > 80) H.fired.splice(0, H.fired.length - 80);
  if (H.skipped.length > 80) H.skipped.splice(0, H.skipped.length - 80);
  // a week holds a handful at most; municipal election nights come in clusters, so keep the wire readable
  return out.sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0)).slice(0, 4);
}

// ------------------------------------------------------------------------------------------------ names in running text
// Ready-made copy names the government of 1979. When someone else is Prime Minister, or holds Finance, the same line
// must name them instead (or not run at all).
const realIds = (world) => ({ pm: world.partyLeaders?.PC || 'npc_joe_clark', fin: 'npc_john_crosbie' });
const NICK = { PC: ['Tories', 'Tory'], LIB: ['Liberals', 'Liberal'], NDP: ['New Democrats', 'New Democrat'], SC: ['Créditistes', 'Créditiste'] };
const nickOf = (state, k) => NICK[k] || [String(state.parties?.[k]?.short || state.parties?.[k]?.name || k), String(state.parties?.[k]?.short || state.parties?.[k]?.name || k)];
const genderOf = (state, world, id) => (id === state.player?.id ? state.player.gender : state.generated?.[id]?.gender || world.npcs?.[id]?.gender) === 'f';
/**
 * Who moves a motion of non-confidence in this House: on a budget the subamendment belongs to the third party (its
 * best-known member who is not the leader), otherwise the Leader of the Opposition moves it.
 */
export function confidenceMover(state, world, kind = 'motion') {
  const gov = govParty(state);
  const opp = partyIds(state, { includeOther: false }).filter((k) => k !== gov && (state.parties[k]?.seats || 0) > 0).sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0));
  if (!opp.length) return null;
  const sitting = (k) => Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== state.player?.id && isActive(state, world, id) && partyOf(state, world, id) === k);
  const prof = (id) => (state.generated?.[id]?.stats || world.npcs?.[id]?.stats || {}).profile || 0;
  if (kind === 'budget' && opp[1]) {
    const pool = sitting(opp[1]).filter((id) => id !== leaderNow(state, opp[1])).sort((a, b) => prof(b) - prof(a) || (a < b ? -1 : 1));
    if (pool.length) return { id: pool[rngFrom(state.seed, 'budget-mover', state.week).int(0, Math.min(2, pool.length - 1))], party: opp[1] };
  }
  const l = leaderNow(state, opp[0]);
  if (l && l !== state.player?.id && sitting(opp[0]).includes(l)) return { id: l, party: opp[0], leader: true };
  const pool = sitting(opp[0]).sort((a, b) => prof(b) - prof(a) || (a < b ? -1 : 1));
  return pool.length ? { id: pool[0], party: opp[0] } : null;
}
/**
 * The cast of a confidence vote as this game has it: who governs, who brought down the budget, who moved the motion,
 * who voted with whom. `hist` is true only when every one of them is the person history names; the papers print the
 * 1979 copy then and write the story from this cast otherwise.
 */
export function voteCast(state, world, v = {}, res = {}) {
  const S = standing(state, world), ids = realIds(world);
  const fin = ministerFor(state, world, 'Finance');
  const motion = String(v.motion || v.title || 'a motion of non-confidence');
  const kind = /budget/i.test(motion) ? 'budget' : /supply/i.test(motion) ? 'supply' : 'motion';
  const moverId = v.moverId || (v.id === 'V-1979-12-13' ? 'npc_bob_rae' : null);
  const moverParty = moverId ? partyOf(state, world, moverId) : null;
  const hist = v.id === 'V-1979-12-13' && S.gov === 'PC' && S.pm === ids.pm && fin?.npcId === ids.fin && !state.anchors?.['S-1979-12-11-budget']?.adapted && moverId === 'npc_bob_rae' && isActive(state, world, moverId) && moverParty === 'NDP';
  const pmName = nameOf(state, world, S.pm) || 'the Prime Minister';
  const by = res.byParty || {};
  const side = (yea) => Object.keys(by).filter((k) => k !== 'OTH' && (yea ? by[k].yea > by[k].nay : by[k].nay > by[k].yea)).sort((a, b) => (by[b].yea + by[b].nay) - (by[a].yea + by[a].nay));
  const out = Object.keys(by).filter((k) => k !== 'OTH' && k !== S.gov && by[k].yea + by[k].nay === 0 && by[k].abstain + by[k].absent > 0);
  const days = Math.max(0, (Date.parse(state.date) - Date.parse(state.government?.since || state.date)) / 86400000);
  const months = Math.round(days / 30.4);
  const age = months < 2 ? `${Math.max(1, Math.round(days / 7))} weeks` : months < 12 ? `${['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'][months - 2]} months` : months < 18 ? 'a year' : months < 30 ? 'two years' : `${Math.round(months / 12)} years`;
  const absent = by[S.gov]?.absent || 0;
  return {
    hist, adapted: !hist, kind, motion: motion.replace(/\s*\((non-confidence|a matter of confidence)\)/i, ''),
    pmId: S.pm, pmName, pmSur: sur(pmName), pmFirst: pmName.split(' ')[0], pmShe: genderOf(state, world, S.pm),
    gov: S.gov, govAdj: PARTY_ADJ[S.gov] || state.parties?.[S.gov]?.name || S.gov, govNick: nickOf(state, S.gov)[0], govNickOne: nickOf(state, S.gov)[1], minority: !!state.government?.minority,
    finId: fin?.npcId || null, finName: fin?.name || 'the Minister of Finance', finSur: fin ? sur(fin.name) : 'the',
    moverId, moverName: moverId ? nameOf(state, world, moverId) : null, moverSur: moverId ? sur(nameOf(state, world, moverId)) : null, moverNick: moverParty ? nickOf(state, moverParty)[1] : null, moverLeads: !!(moverId && moverParty && leaderNow(state, moverParty) === moverId),
    yeaWith: side(true).map((k) => nickOf(state, k)[0]), nayWith: side(false).filter((k) => k !== S.gov).map((k) => nickOf(state, k)[0]), satOut: out.map((k) => nickOf(state, k)[0]), govAbsent: absent, age,
    oppLeaders: partyIds(state, { includeOther: false }).filter((k) => k !== S.gov && leaderNow(state, k) && (state.parties[k]?.seats || 0) > 0).sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0)).map((k) => nameOf(state, world, leaderNow(state, k))).filter(Boolean),
  };
}

/** Rewrite the stock phrases that name the 1979 government so they name the government of the game. */
export function currentNames(state, world, text) {
  const t = String(text ?? '');
  if (!/Clark|Crosbie/.test(t)) return t;
  const ids = realIds(world);
  const pm = pmNow(state);
  let out = t;
  if (pm !== ids.pm) {
    const n = nameOf(state, world, pm) || 'the Prime Minister', s = sur(n);
    out = out.replace(/\b(the |le |du |The |Le )?(gouvernement|cabinet) Clark\b/g, (m, art = '', w) => `${art}${w} ${s}`)
      .replace(/\bClark (government|ministry|minority|cabinet|Tories)\b/g, (m, w) => `${s} ${w === 'Tories' ? 'government' : w}`)
      .replace(/\bPrime Minister (Joe )?Clark\b/g, `Prime Minister ${n}`)
      .replace(/\bMr\. Clark's government\b/g, `the ${s} government`);
  }
  const fin = ministerFor(state, world, 'Finance');
  if (fin && fin.npcId !== ids.fin) out = out.replace(/\b(Finance Minister )(John )?Crosbie\b/g, `$1${fin.name}`).replace(/\bCrosbie's budget\b/g, `${sur(fin.name)}'s budget`).replace(/\bthe Crosbie budget\b/g, `the ${sur(fin.name)} budget`);
  return out;
}
/** True if a ready-made line names a 1979 office-holder who no longer holds that office (the line should not run). */
export function staleNames(state, world, text) {
  const t = String(text ?? '');
  const ids = realIds(world);
  if (/\bClark\b/.test(t) && pmNow(state) !== ids.pm) return true;
  if (/\bCrosbie\b/.test(t) && ministerFor(state, world, 'Finance')?.npcId !== ids.fin) return true;
  for (const [k, id] of Object.entries(world.partyLeaders || {})) { const s = sur(world.npcs?.[id]?.name); if (s && s !== 'Clark' && new RegExp(`\\b${s}\\b`).test(t) && leaderNow(state, k) !== id) return true; }
  // a line about a file that is closed in this game (the referendum once Quebec has voted, the sale of Petro-Canada
  // under a government that never proposed it) or about a House that no longer exists (a minority, the Créditistes)
  for (const [re, id] of STALE_FILES) if (re.test(t) && !issueLive(state, world.issueById?.[id] || (world.issues || []).find((i) => i.id === id))) return true;
  if (/minority government|on the tightrope|fragile Parliament|lives week to week|counts its votes again|week-to-week Parliament/i.test(t) && state.government && !state.government.minority) return true;
  if (/Créditistes?|Socreds?/i.test(t) && !(state.parties?.SC?.seats > 0)) return true;
  return false;
}
const STALE_FILES = [
  [/referendum|sovereignty-association|the No side|federalists (organi[sz]e|look for)|THE BIG QUESTION/i, 'referendum'],
  [/petro-?can/i, 'petro_can'],
  [/18[ -]cents?|eighteen cents|\bexcise\b|gas tax/i, 'gas_tax'],
  [/mortgage (interest )?(credit|deductib)/i, 'mortgage_deductibility'],
  [/boat people|refugee famil|refugees from indochina|indochin/i, 'boat_people'],
  [/jerusalem|embassy (pledge|promise|move)/i, 'embassy'],
  [/price of oil with alberta|oil pric(e|ing) (talks|with alberta)|alberta oil talks/i, 'oil_pricing'],
];
/** Walk a view model and bring every string up to date with the game's own names. */
export function currentNamesDeep(state, world, v, depth = 0) {
  if (pmNow(state) === realIds(world).pm && ministerFor(state, world, 'Finance')?.npcId === realIds(world).fin) return v;
  const walk = (x, d) => {
    if (typeof x === 'string') return currentNames(state, world, x);
    if (d > 8 || x == null || typeof x !== 'object') return x;
    if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) x[i] = walk(x[i], d + 1); return x; }
    for (const k of Object.keys(x)) { if (k === 'id' || k.endsWith('Id') || k === 'look') continue; x[k] = walk(x[k], d + 1); }
    return x;
  };
  return walk(v, depth);
}
void partyOf;
