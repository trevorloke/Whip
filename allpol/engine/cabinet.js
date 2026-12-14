// The ministry and the player (careers batch 6). A government member who holds a tier-1 post, has the leader's regard
// and the merit can be made a Minister of State, and later given a portfolio of their own. The ministry is shuffled
// when a new Prime Minister is sworn in, periodically (every six months or so), and when a minister dies, resigns or
// loses the seat. A minister answers in Question Period (live.js, role 'minister'), writes memoranda to cabinet, leads
// the department's bills, and sees the cabinet room and the department's boards. A Prime Minister who is the player
// builds the ministry (appointMinister). Everything the shuffle does is told on the wire and in the record.
import { ministersNow, playerMinister, pmNow, govParty, PORTFOLIOS } from './ministry.js';
import { POSTS, CABINET } from './rules/thresholds.js';
import { gates, merit, leaderScore } from './careers.js';
import { applyDelta } from './effects.js';
import { isActive, card, regard, queueRegard } from './npc.js';
import { partyOf } from './parties.js';
import { legState, sittingAfter } from './legislation.js';
import { logLive } from './liverecord.js';
import { round } from './util.js';
import { rngFor } from './rng.js';

const wire = (state, text) => (state.continuityWire ||= []).push({ week: state.week, text });
const nameOf = (state, world, id) => (id === state.player?.id ? state.player.name : card(state, world, id)?.name || id);
const book = (state) => { const C = (state.cabinet ||= {}); C.shuffles ||= []; C.picks ||= {}; C.dropped ||= []; return C; };
const sits = (state, id) => Object.values(state.ridings || {}).some((r) => r.mp === id);

/** The portfolio a player's best file points to. */
export const FILE_PORTFOLIO = Object.freeze({
  energy: 'Minister of Energy, Mines, and Resources', finance: 'Minister of Finance', agriculture: 'Minister of Agriculture', fisheries: 'Minister of Fisheries and Oceans',
  health: 'Minister of National Health and Welfare', defence: 'Minister of National Defence', constitution: 'Minister of State (Federal-Provincial Relations)', labour: 'Minister of Labour',
  transport: 'Minister of Transport', regional_development: 'Minister of Regional Economic Expansion', justice: 'Minister of Justice and Attorney General', external: 'Secretary of State for External Affairs',
  indian_affairs: 'Minister of Indian Affairs and Northern Development', communications: 'Minister of Communications', environment: 'Minister of the Environment', urban_affairs: 'Minister of Consumer and Corporate Affairs',
});
const FILE_WORD = { energy: 'Energy', finance: 'Finance', agriculture: 'Agriculture', fisheries: 'Fisheries', health: 'Health and Welfare', defence: 'Defence', constitution: 'Federal-Provincial Relations', labour: 'Labour', transport: 'Transport', regional_development: 'Regional Development', justice: 'Justice', external: 'External Affairs', indian_affairs: 'Northern Affairs', communications: 'Communications', environment: 'Environment', urban_affairs: 'Urban Affairs' };
/** The department a portfolio title runs: the word a bill's file uses ("Finance", "Energy"). */
export function departmentOf(title) {
  const t = String(title || '');
  const m = t.match(/Minister of State \(([^)]+)\)/);
  if (m) return m[1];
  return t.replace(/^(Minister of (the )?|Secretary of State for |President of the )/, '').replace(/ and Attorney General$/, '').replace(/, Mines, and Resources$/, '') || 'the department';
}
const bestFile = (p) => Object.entries(p.fileMastery || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || 'transport';

/** The next periodic shuffle: six months after the last one (or after the ministry was sworn). */
export function shuffleDue(state) {
  const C = book(state);
  return Math.max(C.lastShuffle ?? 0, state.government?.pmSince ?? 0) + CABINET.shuffleWeeks;
}
export const nextShuffleWeek = (state) => Math.max(state.week + 1, shuffleDue(state));

/** Who the player is in the ministry now: {title, portfolio, department, since, tier} or null. */
export function ministerOf(state) {
  const p = state.player;
  if (!playerMinister(state)) return null;
  return { ...p.minister, department: departmentOf(p.minister.title), tier: p.minister.tier || 3 };
}
/** The boards a member of the ministry may enter (ui/forum/boards.js roleFlags reads it). */
export function boardAccess(state) {
  const p = state.player, pos = p.position || 'mp';
  const pm = pmNow(state) === p.id && p.party === govParty(state);
  const cabinet = (pos === 'mp' || pos === 'senator') && (pm || playerMinister(state));
  return { cabinet, department: cabinet, pmo: p.party === govParty(state) && (cabinet || pos === 'staffer') };
}

function setPosts(state, post, title) {
  const p = state.player;
  p.posts = p.posts.filter((x) => !['minister_of_state', 'minister'].includes(x.post) && !((x.tier ?? POSTS[x.post]?.tier ?? 0) >= 0.5 && (x.tier ?? POSTS[x.post]?.tier ?? 0) < 2 && post));
  if (post) p.posts.push({ post, detail: title, since: state.week, tier: POSTS[post].tier });
}
/** Out of the ministry: the seat lost, the government gone, the player now Prime Minister, or dropped in a shuffle. */
function leaveMinistry(state, world, why) {
  const p = state.player;
  if (!p.minister) return null;
  const was = p.minister.title;
  p.minister = null;
  p.posts = p.posts.filter((x) => !['minister_of_state', 'minister'].includes(x.post));
  state.log.push({ week: state.week, type: 'left_ministry', why });
  const words = { seat: `${p.name} is out of the ministry: no seat, no chair at the cabinet table.`, government: `${p.name} gives up the seals of office as ${was}: the government has changed hands.`, pm: null, dropped: `${p.name} is dropped from the ministry in the shuffle. ${was} goes to someone the Prime Minister trusts more.`, party: `${p.name} leaves the ministry on leaving the government party.` }[why];
  if (words) wire(state, words);
  if (why === 'dropped') { applyDelta(state, { path: 'profile', amount: -2, reason: 'Dropped from the ministry', kind: 'event', noCurve: true }); applyDelta(state, { path: 'stress', amount: 4, reason: 'Dropped from the ministry', kind: 'event' }); }
  logLive(state, { kind: 'office', won: false, what: `left the ministry (${was})`, how: words });
  return was;
}
function appoint(state, world, tier, cause) {
  const p = state.player;
  const file = bestFile(p);
  let title;
  if (tier === 2) title = `Minister of State (${FILE_WORD[file] || 'Economic Development'})`;
  else {
    // the portfolio the member's file points to; if the Prime Minister has already filled that one, another
    title = FILE_PORTFOLIO[file] || 'Minister of Supply and Services';
    if (pmNow(state) !== p.id && Object.values(book(state).picks).includes(title)) title = PORTFOLIOS.find((t) => !/Prime/.test(t)) || title;
  }
  const prevHolder = ministersNow(state, world).find((m) => m.npcId !== p.id && (m.portfolios || [m.title]).includes(title));
  p.minister = { title, portfolio: title, department: departmentOf(title), since: state.week, tier, file, party: p.party };
  setPosts(state, tier === 2 ? 'minister_of_state' : 'minister', title);
  // a minister sits on no standing committee: the department is the job
  if (p.house?.committee) { p.house.committee = null; p.posts = p.posts.filter((x) => x.post !== 'committee_member'); }
  state.log.push({ week: state.week, type: 'sworn_minister', title, tier, cause });
  const pm = nameOf(state, world, pmNow(state));
  wire(state, tier === 2 ? `${pm} brings ${p.name} into the ministry as ${title}, sworn at Rideau Hall this morning.` : `In the shuffle, ${p.name} becomes ${title}${prevHolder ? `, taking the portfolio from ${prevHolder.name}` : ''}.`);
  applyDelta(state, { path: 'profile', amount: tier === 2 ? 6 : 10, reason: tier === 2 ? 'Sworn in as a minister of state' : `Sworn in as ${title}`, kind: 'event', noCurve: true });
  applyDelta(state, { path: 'leader.loyalty', amount: 5, reason: 'Brought into the ministry', kind: 'event' });
  if (prevHolder && isActive(state, world, prevHolder.npcId)) queueRegard(state, prevHolder.npcId, -6, `Lost ${title} to you in a shuffle`, { source: 'system', salience: 4, tags: ['cabinet'] });
  logLive(state, { kind: 'office', won: true, what: tier === 2 ? `was sworn in as ${title}` : `was given the portfolio of ${title}`, how: cause === 'swearing' ? 'The new Prime Minister named the ministry the week of the swearing-in.' : cause === 'vacancy' ? 'A chair at the cabinet table fell vacant.' : 'The Prime Minister shuffled the ministry.' });
  return title;
}

/**
 * A shuffle (cause: 'swearing' | 'periodic' | 'vacancy'): the player is considered (a minister of state for a
 * portfolio, a tier-1 member for a minister of state; a minister whose leader has lost faith is dropped). Recorded
 * in state.cabinet.shuffles with who came in and who went out. → the record.
 */
export function shuffle(state, world, cause = 'periodic') {
  const C = book(state);
  const p = state.player;
  const before = new Set(ministersNow(state, world).map((m) => m.npcId));
  let mine = null;
  const pmIsPlayer = pmNow(state) === p.id;
  if (!pmIsPlayer && (p.position || 'mp') === 'mp' && p.party === govParty(state) && state.parties?.[p.party]?.leaderId !== p.id) {
    if (p.minister && leaderScore(p.meters) < CABINET.dropLeaderScore) mine = { out: leaveMinistry(state, world, 'dropped') };
    else if (p.minister?.tier === 2 && gates(state, world, 'minister').ok) mine = { up: appoint(state, world, 3, cause), tier: 3 };
    else if (!p.minister && gates(state, world, 'minister_of_state').ok) {
      // the Prime Minister weighs merit against the bench: the better the record, the surer the call
      const M = merit(state, world).merit, need = CABINET.stateMerit;
      const pmRegard = (() => { try { return regard(state, world, pmNow(state)); } catch { return 0; } })();
      const odds = Math.min(0.95, 0.45 + (M - need) / 30 + Math.max(0, pmRegard) / 200 + (cause === 'swearing' ? 0.15 : 0));
      if (rngChance(state, `shuffle-${state.week}`, odds)) mine = { up: appoint(state, world, 2, cause), tier: 2 };
      else mine = { passed: true, odds: round(odds, 2) };
    }
  }
  const after = ministersNow(state, world).map((m) => m.npcId);
  const rec = { week: state.week, cause, in: after.filter((id) => !before.has(id)), out: [...before].filter((id) => !after.includes(id)), mine };
  C.shuffles.push(rec);
  if (C.shuffles.length > 12) C.shuffles.shift();
  C.lastShuffle = state.week;
  C.seated = after;
  C.nextShuffle = nextShuffleWeek(state);
  state.log.push({ week: state.week, type: 'cabinet_shuffle', cause });
  return rec;
}
const rngChance = (state, key, p) => rngFor(state, key).chance(p);

/**
 * Each week (Resolve, after continuity): the player's place in the ministry is checked (a lost seat, a change of
 * government, the premiership itself end it), and a shuffle is held when a Prime Minister has just been sworn in, when
 * six months have passed, or when a minister has gone. Bills the player leads that moved this week are credited.
 */
export function tickCabinet(state, world) {
  const C = book(state);
  const p = state.player, g = state.government;
  if (!g) return null;
  if (p.minister && !playerMinister(state)) {
    const why = pmNow(state) === p.id ? 'pm' : p.minister.party && p.party !== p.minister.party ? 'party' : p.party !== govParty(state) ? 'government' : !sits(state, p.id) ? 'seat' : 'government';
    leaveMinistry(state, world, why);
  }
  if (p.minister && !p.minister.party) p.minister.party = p.party;
  let cause = null;
  if (g.pmSince === state.week && g.swornPm && C.lastShuffle !== state.week) cause = 'swearing';
  else if (state.week >= shuffleDue(state) && !state.flags?.campaign) cause = 'periodic';
  else if ((C.seated || []).some((id) => id !== p.id && (!isActive(state, world, id) || (!sits(state, id) && !(world.ministry || []).some((m) => m.npcId === id && m.house === 'Senate')) || partyOf(state, world, id) !== g.party))) cause = 'vacancy';
  const out = cause ? shuffle(state, world, cause) : null;
  if (!C.seated) C.seated = ministersNow(state, world).map((m) => m.npcId);
  if (C.nextShuffle == null) C.nextShuffle = nextShuffleWeek(state);
  creditBills(state, world);
  return out;
}

// ------------------------------------------------------------------------------------------------ the minister's work
/** The department's bills (by file) and whether the player leads each. */
export function departmentBills(state, world) {
  const me = ministerOf(state);
  if (!me) return [];
  const L = legState(state);
  const word = new RegExp(String(me.department).split(/[ ,(]/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  return L.bills.filter((b) => b.parl === L.parl && ['notice', 'active'].includes(b.status) && word.test(b.file || '')).map((b) => ({ id: b.id, title: b.title, at: b.at, status: b.status, led: b.lead === p0(state) }));
}
const p0 = (state) => state.player.id;
/** Take a bill of the department through the House: it moves up the Order Paper, and its stages are the minister's record. */
export function leadBill(state, world, billId) {
  const me = ministerOf(state);
  if (!me) return { ok: false, error: 'Only a minister leads a government bill.' };
  const L = legState(state);
  const b = L.bills.find((x) => x.id === billId && x.parl === L.parl);
  if (!b || !['notice', 'active'].includes(b.status)) return { ok: false, error: 'That bill is not before the House.' };
  if (!departmentBills(state, world).some((x) => x.id === b.id)) return { ok: false, error: `${b.title} belongs to another department.` };
  if (b.lead === state.player.id) return { ok: false, error: 'You are already leading it.' };
  b.lead = state.player.id;
  b.leadStages = b.history.length;
  if (b.due && b.due > state.week + 1) b.due = sittingAfter(world, state.week, 1);
  applyDelta(state, { path: 'leader.competence', amount: 1, reason: `Took charge of ${b.title}`, kind: 'event' });
  state.log.push({ week: state.week, type: 'bill_led', ref: b.id });
  return { ok: true, text: `${b.title} is yours to pilot. The House leader moves it up the Order Paper: its next stage comes at the next sitting.` };
}
function creditBills(state, world) {
  const L = state.house?.leg;
  if (!L) return;
  for (const b of L.bills) {
    if (b.lead !== state.player.id) continue;
    const n = b.history.length;
    if (n <= (b.leadStages ?? n)) continue;
    const fresh = b.history.slice(b.leadStages ?? n);
    b.leadStages = n;
    for (const h of fresh) {
      const lost = !!h.lost;
      applyDelta(state, { path: 'leader.competence', amount: lost ? -3 : h.stage === 'assent' ? 4 : 1.5, reason: lost ? `${b.title} defeated at ${h.stage}` : h.stage === 'assent' ? `${b.title} is law` : `${b.title}: ${h.stage} stage`, kind: 'event' });
      if (h.stage === 'assent') { applyDelta(state, { path: 'profile', amount: 3, reason: `${b.title} is law`, kind: 'event' }); (state.player.accomplishments ||= []).push({ id: `law-${b.id}-${b.parl}`, title: `Carried ${b.title} into law`, week: state.week, weight: 1 }); }
    }
  }
}

/** The cabinet page: the player's place, the department's business, the table, the shuffles, and (for a PM) the builder. */
export function cabinetView(state, world) {
  const p = state.player;
  const me = ministerOf(state);
  const pm = pmNow(state) === p.id && p.party === govParty(state);
  const table = ministersNow(state, world).map((m) => ({ id: m.npcId, name: m.name, title: m.title, player: m.npcId === p.id, picked: !!m.picked }));
  const C = book(state);
  const out = {
    minister: me, pm, access: boardAccess(state), table, nextShuffle: C.nextShuffle ?? nextShuffleWeek(state),
    shuffles: C.shuffles.slice(-4).reverse().map((s) => ({ week: s.week, cause: s.cause, in: s.in.map((id) => nameOf(state, world, id)), out: s.out.map((id) => nameOf(state, world, id)), mine: s.mine })),
    bills: me ? departmentBills(state, world) : [], door: me || pm ? null : gates(state, world, 'minister_of_state'),
  };
  if (pm) out.builder = builderView(state, world);
  return out;
}
/** The Prime Minister's builder: each portfolio, who holds it, and the bench to choose from (regard and record shown). */
export function builderView(state, world) {
  const p = state.player, gov = govParty(state);
  const list = ministersNow(state, world).filter((m) => m.npcId !== p.id);
  const inCab = new Set(list.map((m) => m.npcId));
  const bench = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== p.id && isActive(state, world, id) && partyOf(state, world, id) === gov)
    .map((id) => { const c = card(state, world, id); let rg = 0; try { rg = regard(state, world, id); } catch { rg = 0; } return { id, name: c?.name || id, profile: c?.stats?.profile ?? 0, debate: c?.stats?.debate ?? 50, regard: round(rg, 0), inCabinet: inCab.has(id) }; })
    .sort((a, b) => b.profile + b.debate / 2 - (a.profile + a.debate / 2));
  const portfolios = [...new Set([...PORTFOLIOS, ...list.map((m) => m.title)])].filter((t) => !/Prime Minister/.test(t));
  return { portfolios: portfolios.map((t) => { const h = list.find((m) => (m.portfolios || [m.title]).includes(t) || m.title === t); return { title: t, holder: h ? { id: h.npcId, name: h.name } : null, picked: !!book(state).picks[t] }; }), bench: bench.slice(0, 40) };
}
/** A Prime Minister who is the player names a minister: a sitting member of the party takes the portfolio. */
export function appointMinister(state, world, title, npcId) {
  const p = state.player, gov = govParty(state);
  if (!(pmNow(state) === p.id && p.party === gov)) return { ok: false, error: 'Only the Prime Minister names the ministry.' };
  if (!builderView(state, world).portfolios.some((x) => x.title === title)) return { ok: false, error: 'No such portfolio.' };
  if (!npcId || !isActive(state, world, npcId) || partyOf(state, world, npcId) !== gov || !sits(state, npcId)) return { ok: false, error: 'A minister must be a sitting member of the government party.' };
  const C = book(state);
  for (const [t, id] of Object.entries(C.picks)) if (id === npcId) delete C.picks[t];
  const prev = ministersNow(state, world).find((m) => (m.portfolios || [m.title]).includes(title) || m.title === title);
  C.picks[title] = npcId;
  queueRegard(state, npcId, 8, `Named ${title}`, { source: 'system', salience: 4, tags: ['cabinet'] });
  if (prev && prev.npcId !== npcId && prev.npcId !== p.id) queueRegard(state, prev.npcId, -6, `Moved out of ${title}`, { source: 'system', salience: 4, tags: ['cabinet'] });
  state.log.push({ week: state.week, type: 'minister_named', title, npcId });
  wire(state, `The Prime Minister names ${nameOf(state, world, npcId)} ${title}${prev && prev.npcId !== npcId ? `; ${prev.name} moves out of the portfolio` : ''}.`);
  return { ok: true, text: `${nameOf(state, world, npcId)} is your ${title}.` };
}
