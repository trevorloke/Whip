// The institutions around politics, as one register (owner feedback 7 Dec). Each has a board on the forum with a
// Canadian name and a plain one, moves with the game every week, shows a reference sheet and the week's threads, and
// offers each position its own things to do. This file is the seam the rest of the game uses: the week's opening
// (turn.js), the view and the acts (api.js), the news for the turn report, the lines the game master is sent
// (gmreq.js, turn.js), the forum slots the game master or the desk fills (copydesk.js), and who may see which room.
import { inst, roleOf } from './instcore.js';
import { openBank, viewBank, actBank, bankLine } from './bank.js';
import { openCourt, viewCourt, actCourt, courtLines } from './court.js';
import { viewAirport, tripGo, tripPick, meetVisitor, airportLines } from './airport.js';
import { openRideau, viewRideau, actRideau, openPco, viewPco, actPco, openElections, viewElections, actElections, openAuditor, viewAuditor, actAuditor, openPressClub, viewPressClub, actPressClub, openClc, viewClc, actClc, openBiz, viewBiz, actBiz, openFmc, viewFmc, actFmc, roomLines } from './instrooms.js';

const ALL = () => true;
/**
 * The rooms. `name` is the Canadian name the board carries; `plain` says what it is to a newcomer; `where` is the
 * address; `show(R)` is who may enter (ministers' rooms stay ministers-only); `words` are what a search should find.
 */
export const INSTITUTIONS = Object.freeze([
  { id: 'bank', name: 'The Bank of Canada', plain: 'the central bank: interest rates, the dollar, prices and jobs', where: '234 Wellington Street', icon: 'dollar', prefix: 'boc', show: ALL, open: openBank, view: viewBank, act: actBank, words: 'bank rate interest rates dollar inflation unemployment governor central bank economy mortgage' },
  { id: 'court', name: 'The Supreme Court of Canada', plain: 'the country\'s highest court: references, rulings and appointments', where: 'Wellington Street at Kent', icon: 'courthouse', prefix: 'scc', show: ALL, open: openCourt, view: viewCourt, act: actCourt, words: 'supreme court judges justice ruling reference appeal docket appointment vacancy constitution law' },
  { id: 'airport', name: 'Uplands', plain: 'Ottawa International Airport: trips abroad, and foreign visitors arriving', where: 'the Airport Parkway', icon: 'globe', prefix: 'yow', show: ALL, open: null, view: viewAirport, act: null, words: 'airport departures arrivals trips abroad travel delegation summit nato commonwealth united nations washington trade mission foreign visitors flight' },
  { id: 'rideau', name: 'Rideau Hall', plain: 'the Governor General: swearing-in, dissolution, the Throne Speech, honours', where: '1 Sussex Drive', icon: 'key', prefix: 'gg', show: ALL, open: openRideau, view: viewRideau, act: actRideau, words: 'governor general crown rideau hall throne speech dissolution prorogation swearing-in honours order of canada levee' },
  { id: 'treasury', name: 'The Privy Council Office and Treasury Board', plain: 'the centre of government: cabinet papers, spending and appointments (ministers only)', where: 'the Langevin Block', icon: 'lock', prefix: 'pco', show: (R) => R.cabinet, open: openPco, view: viewPco, act: actPco, words: 'privy council office treasury board cabinet orders in council appointments spending submission memorandum ministers bureaucracy' },
  { id: 'elections', name: 'Elections Canada', plain: 'the Chief Electoral Officer: writs, by-elections, returns and spending limits', where: '440 Coventry Road', icon: 'ballot_box', prefix: 'ec', show: ALL, open: openElections, view: viewElections, act: actElections, words: 'elections canada chief electoral officer writ by-election returns spending limits official agent voters list enumeration' },
  { id: 'auditor', name: 'The Auditor General', plain: 'Parliament\'s auditor: where the money went, and the Public Accounts Committee', where: '240 Sparks Street', icon: 'scroll', prefix: 'ag', show: ALL, open: openAuditor, view: viewAuditor, act: actAuditor, words: 'auditor general report public accounts committee waste spending audit findings' },
  { id: 'pressclub', name: 'The National Press Club', plain: 'the Gallery\'s own club: the Newsmaker Luncheon and the bar', where: '150 Wellington Street', icon: 'glass', prefix: 'npc', show: ALL, open: openPressClub, view: viewPressClub, act: actPressClub, words: 'national press club press gallery luncheon newsmaker bar reporters journalists media' },
  { id: 'clc', name: 'The Canadian Labour Congress', plain: 'organized labour\'s head office: the executive council and its campaigns', where: '2841 Riverside Drive', icon: 'people', prefix: 'clc', show: (R) => R.pos === 'union' || R.party === 'NDP' || R.labourMin || R.media, open: openClc, view: viewClc, act: actClc, words: 'canadian labour congress clc unions labour workers strike wages executive council' },
  { id: 'bcni', name: 'The Business Council on National Issues', plain: 'the chief executives\' council and the Chamber of Commerce: business speaks to Ottawa', where: 'Royal Bank Centre, Sparks Street', icon: 'handshake', prefix: 'bcni', show: (R) => R.pos === 'business' || R.pos === 'lobbyist' || R.cabinet || R.media, open: openBiz, view: viewBiz, act: actBiz, words: 'business council on national issues bcni chamber of commerce chief executives business investment confidence' },
  { id: 'fmc', name: 'The Government Conference Centre', plain: 'First Ministers\' Conferences and the provincial capitals: Ottawa and the premiers', where: 'the old Union Station, Confederation Square', icon: 'map', prefix: 'fmc', show: ALL, open: openFmc, view: viewFmc, act: actFmc, words: 'first ministers conference premiers provinces federal-provincial provincial capitals conference centre union station' },
]);
export const INST_BY_ID = Object.freeze(Object.fromEntries(INSTITUTIONS.map((b) => [b.id, b])));
export { roleOf as instRole };

/** May this player enter the room? */
export const instShown = (state, world, id) => { const b = INST_BY_ID[id]; return !!b && b.show(roleOf(state, world)); };

/** The institutions' week (beginWeek): each room does what it does whether or not the player ever walks in. */
export function openInstitutions(state, world) {
  const I = inst(state);
  if (I.opened === state.week) return I;
  I.opened = state.week;
  for (const b of INSTITUTIONS) { if (!b.open) continue; try { b.open(state, world); } catch (e) { (I.errors ||= []).push({ week: state.week, id: b.id, error: String(e?.message || e) }); if (I.errors.length > 5) I.errors.shift(); } }
  return I;
}
/** One room for the board: {id, threads, actions, topic, …}. Opens the week if an older save has not. */
export function institutionView(state, world, id) {
  const b = INST_BY_ID[id];
  if (!b) return null;
  openInstitutions(state, world);
  return b.view(state, world);
}
/** Do something in a room. kind: 'act' (id, arg) | 'trip-go' (key) | 'trip-pick' (option) | 'meet' (visitor). */
export function institutionAct(state, world, board, kind, id, arg = null) {
  const b = INST_BY_ID[board];
  if (!b || !b.show(roleOf(state, world))) return { ok: false, error: 'That room is not open to you in your present position.' };
  if (state.phase !== 'open') return { ok: false, error: 'The week is over: this waits for the next one.' };
  openInstitutions(state, world);
  if (board === 'airport') return kind === 'trip-go' ? tripGo(state, world, id) : kind === 'trip-pick' ? tripPick(state, world, id) : kind === 'meet' ? meetVisitor(state, world, id) : { ok: false, error: 'Nothing of that kind at the airport.' };
  return b.act(state, world, id, arg);
}
/** What the institutions did in a week, for the turn report and the wire. */
export const institutionNews = (state, week = state.week) => (state.inst?.news || []).filter((n) => n.week === week);
/** Short fact lines for the game master and the desk: where each institution stands now. */
export function institutionLines(state, world, { max = 12 } = {}) {
  if (!state.inst) return [];
  const out = [bankLine(state), ...courtLines(state), ...roomLines(state), ...airportLines(state)].filter(Boolean);
  return out.slice(0, max).map((t) => (t.length > 260 ? `${t.slice(0, 257)}…` : t));
}
/**
 * The talk the institutions give the forums this week: up to three topics, each for a board the player can see, for
 * a member of the Opposition, a member of the government side or a reporter to post about (the live game master
 * writes the posts; the desk writes them from `fact` when it is away).
 */
export function institutionTopics(state, world) {
  if (!state.inst) return [];
  const R = roleOf(state, world);
  const out = [];
  const b = state.inst.bank?.hist?.slice(-1)[0];
  if (b && !b.before) out.push({ board: 'bank', topic: `the Bank Rate at ${b.rate} per cent`, fact: `The Bank Rate is ${b.rate} per cent${b.move ? `, ${b.move > 0 ? 'raised' : 'cut'} on Thursday` : ', unchanged on Thursday'}; the dollar is at ${b.cad} U.S. cents and prices are up ${b.cpi} per cent on the year.`, issueId: 'inflation_rates', urgent: !!b.move });
  const c = state.inst.court;
  const ruled = c?.docket?.find((k) => k.status === 'decided' && k.decidedWeek === state.week);
  const vac = c?.vacancies?.[0];
  const heard = c?.docket?.find((k) => k.status !== 'decided');
  if (ruled) out.push({ board: 'court', topic: `the Supreme Court's ruling on ${ruled.short}`, fact: `The Supreme Court ruled ${ruled.split[0]} to ${ruled.split[1]} that ${ruled.law}.`, issueId: ruled.issueId, urgent: true });
  else if (vac) out.push({ board: 'court', topic: 'the vacancy on the Supreme Court', fact: `${vac.from}'s seat on the Supreme Court is vacant; the names spoken of are ${vac.shortlist.map((x) => x.name).join(', ')}.`, urgent: vac.week >= state.week - 1 });
  else if (heard) out.push({ board: 'court', topic: `${heard.short} before the Supreme Court`, fact: `The Supreme Court ${heard.status === 'heard' ? 'has heard argument and reserved judgment' : 'will hear argument'} on ${heard.short}, a question brought by ${heard.by}.`, issueId: heard.issueId });
  const f = state.inst.fmc?.confs?.slice(-1)[0];
  if (f && (f.status === 'called' || state.week - f.week <= 1)) out.push({ board: 'fmc', topic: `the First Ministers' Conference on ${f.subject}`, fact: f.status === 'called' ? `The premiers come to Ottawa for a conference on ${f.subject} in week ${f.week}.` : `The First Ministers' Conference on ${f.subject} ended in ${{ deal: 'an agreement', partial: 'a communiqué without agreement', collapse: 'failure' }[f.outcome]}.`, issueId: f.issueId, urgent: f.status === 'held' });
  const a = state.inst.auditor?.findings?.slice(-1)[0];
  if (a && state.week - a.week <= 1 && a.week > 0) out.push({ board: 'auditor', topic: `the Auditor General on ${a.say}`, fact: `The Auditor General has reported on ${a.say}: ${a.amt.toLocaleString('en-CA')} dollars in question at ${a.dept}.`, issueId: a.issueId, urgent: true });
  return out.filter((t) => INST_BY_ID[t.board].show(R)).sort((x, y) => (y.urgent ? 1 : 0) - (x.urgent ? 1 : 0)).slice(0, 3);
}
/** Something on the player's plate at an institution (the briefing's hooks): at most two. */
export function institutionHooks(state, world) {
  if (!state.inst) return [];
  const R = roleOf(state, world);
  const out = [];
  const vac = state.inst.court?.vacancies?.[0];
  if (vac && R.just) out.push({ id: `h_inst_vac_${vac.id}`, label: `A seat on the Supreme Court is vacant: the choice is yours`, action: { type: 'board', ref: 'court' } });
  const b = state.inst.bank?.hist?.slice(-1)[0];
  if (b?.move && b.week === state.week) out.push({ id: `h_inst_rate_${state.week}`, label: `The Bank Rate ${b.move > 0 ? 'went up' : 'came down'} to ${b.rate} per cent on Thursday`, action: { type: 'board', ref: 'bank' } });
  const ruled = state.inst.court?.docket?.find((k) => k.status === 'decided' && k.decidedWeek === state.week);
  if (ruled) out.push({ id: `h_inst_rule_${ruled.id}`, label: `The Supreme Court has ruled on ${ruled.short}`, action: { type: 'board', ref: 'court' } });
  const f = state.inst.fmc?.confs?.find((x) => x.status === 'called' && x.week - state.week <= 1);
  if (f) out.push({ id: `h_inst_fmc_${f.id}`, label: `The premiers are in Ottawa: the conference on ${f.subject}`, action: { type: 'board', ref: 'fmc' } });
  return out.slice(0, 2);
}
