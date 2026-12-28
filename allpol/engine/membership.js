// Party membership (owner, 7 Dec: "Allow a player to become an independent, get booted from their party (automatic
// independent) and to apply to defect (pending approval from that party)"). One record, state.membership, says where
// the player stands: a member of a party, suspended from its caucus, or an independent; with any discipline case
// (discipline.js) and any application or invitation to join another party (defection.js) hanging on it.
//
// An independent, and a member suspended from caucus, sit under the party id 'OTH' (parties.js: the seat count, the
// chamber plan and the divisions already read that), so everything that reads player.party follows at once; the
// record keeps what 'OTH' cannot say: which party was left and how, the dated history, and the way back.
import { rngFor } from './rng.js';
import { applyDelta, setBar } from './effects.js';
import { partyOf, partyIds, recountSeats } from './parties.js';
import { card, dyn, regard, addMemory, isActive, generateNpc, pickRivals } from './npc.js';
import { leaderNow, partyWhip, officersNow } from './ministry.js';
import { logLive } from './liverecord.js';
import { issueLive } from './issues.js';
import { weekLabel, isSitting } from './time.js';
import { clamp, round, wordCount, truncWords, cap1 } from './util.js';
import { openRace, activeRace } from './continuity.js';

export const IND = 'OTH';
export const MAJORITY = 142;
const ADJ = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
const NICK = { PC: 'Tories', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes' };
export const partyAdj = (state, k) => ADJ[k] || state.parties?.[k]?.name || k;
export const partyNick = (state, k) => NICK[k] || state.parties?.[k]?.nickname || state.parties?.[k]?.short || k;
export const nameOf = (state, world, id) => (!id ? null : id === state.player?.id ? state.player.name : card(state, world, id)?.name || null);
export const regardOf = (state, world, id) => round(regard(state, world, id), 0);
const surname = (n) => String(n || '').trim().split(' ').slice(-1)[0];
const posOf = (state) => state.player?.position || 'mp';
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const num = (n) => (n >= 0 && n <= 12 ? NUM[n] : String(n));
const pk = (rng, arr) => arr[rng.int(0, arr.length - 1)];

// ------------------------------------------------------------------------------------------------ the record
/** Positions that carry a party card at all: a Gallery reporter has none, and never sees any of this. */
export const hasParty = (state) => !!state.player && posOf(state) !== 'media';
/** Positions that sit in a parliamentary caucus. */
export const caucusPos = (state) => ['mp', 'senator'].includes(posOf(state));
export const holdsSeat = (state) => Object.values(state.ridings || {}).some((r) => r.mp === state.player.id);

/**
 * The membership record, made on first use (an old save gets its record here: the party it was playing, and any
 * crossing it had already made under the old rules).
 */
export function mem(state) {
  if (state.membership) return state.membership;
  const p = state.player;
  const m = (state.membership = {
    v: 1, status: 'member', home: null, since: 0, history: [], heat: 0, stage: 0, offences: [], warnings: [], case: null, suspension: null,
    application: null, invitations: [], cooling: {}, expelledBy: {}, pending: [], stories: [], npcApps: [], npcCases: [], quests: [], courting: null, group: [], indepVote: null, seen: {},
  });
  if (!p || posOf(state) === 'media') { m.status = 'none'; return m; }
  const first = (p.crossedFloor || [])[0];
  m.history.push({ week: 0, date: '1979-06-04', party: first ? first.from : p.party, how: 'member' });
  for (const c of p.crossedFloor || []) m.history.push({ week: c.week, date: null, party: c.to, how: c.to === IND ? 'left' : 'joined', from: c.from });
  if (p.party === IND) { m.status = 'independent'; m.home = (p.crossedFloor || []).slice(-1)[0]?.from || null; m.since = (p.crossedFloor || []).slice(-1)[0]?.week || 0; }
  return m;
}
/** A new character starts a new record; the NPCs' own business between parties carries on. */
export function resetMembership(state) {
  const old = state.membership;
  state.membership = null;
  const m = mem(state);
  if (old) m.npcApps = (old.npcApps || []).filter((x) => x.status !== 'pending' || !x.held).map((x) => ({ ...x }));
  return m;
}
/** 'none' (no party card: the Gallery) | 'member' | 'suspended' | 'independent'. */
export function statusOf(state) {
  if (!hasParty(state)) return 'none';
  const m = mem(state);
  // a party that folded under the player, or a merger: the record follows the party id the rest of the game set
  if (m.status === 'member' && state.player.party === IND) { m.status = 'independent'; m.since = state.week; }
  if (m.status === 'independent' && state.player.party !== IND) { m.status = 'member'; m.home = null; }
  return m.status;
}
export const isMember = (state) => statusOf(state) === 'member';
export const isIndependent = (state) => statusOf(state) === 'independent';
export const isSuspended = (state) => statusOf(state) === 'suspended';
/** Sits outside every caucus (an independent, or suspended): free votes, no whip, no party rooms. */
export const outsideCaucus = (state) => ['independent', 'suspended'].includes(statusOf(state));
/** The party whose card the player carries: their own when a member, the one that suspended them, else null. */
export const cardParty = (state) => { const s = statusOf(state); return s === 'member' ? state.player.party : s === 'suspended' ? mem(state).home : null; };
/** The party the player last belonged to (for an independent: the one they left or were put out of). */
export const formerParty = (state) => { const m = mem(state); return m.home || m.history.slice().reverse().find((h) => h.party && h.party !== IND)?.party || null; };
const stamp = (state, m, e) => { m.history.push({ week: state.week, date: state.date, ...e }); if (m.history.length > 40) m.history.splice(1, m.history.length - 40); };

// ------------------------------------------------------------------------------------------------ people
/** Sitting members of a party's caucus (not the player), best known first. */
export function caucusOf(state, world, party) {
  const prof = (id) => card(state, world, id)?.stats?.profile || 0;
  return Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== state.player.id && isActive(state, world, id) && partyOf(state, world, id) === party)
    .sort((a, b) => prof(b) - prof(a) || (a < b ? -1 : 1));
}
/** The whip who speaks for a party to one of its members: the regional deputy the player knows, else the chief whip. */
export function whipOf(state, world, party) {
  if (!party || party === IND) return null;
  const p = state.player;
  if (p.people?.deputy_whip && partyOf(state, world, p.people.deputy_whip) === party && isActive(state, world, p.people.deputy_whip)) return p.people.deputy_whip;
  const pw = partyWhip(state, world, party);
  if (pw) return pw;
  const lead = leaderNow(state, party);
  return caucusOf(state, world, party).filter((id) => id !== lead)[2] || caucusOf(state, world, party)[0] || null;
}
/**
 * The whips the player deals with, from the party the player now sits with (owner batch 4): the party's regional
 * deputy whip where it has one for the player's region, else its whip (officersNow: the chief government whip, the
 * chief opposition whip, or the whip of a smaller party). Nobody outside a caucus. Called at creation and at every
 * change of party: crossing, joining, returning, reinstatement, sitting as an independent. With `rivals`, the caucus
 * rivals are drawn again from the new caucus.
 */
export function settleCaucus(state, world, { rivals = false } = {}) {
  const p = state.player, party = p.party;
  p.people ||= {};
  if (!party || party === IND || p.position === 'media') { p.people.deputy_whip = null; return null; }
  const region = world.ridingById?.[p.ridingId]?.region || null;
  const dw = region ? Object.values(world.npcs || {}).find((n) => n.kind === 'deputy_whip' && n.party === party && (n.region === region || n.regionKey === region) && isActive(state, world, n.id) && partyOf(state, world, n.id) === party) : null;
  const pw = partyWhip(state, world, party);
  p.people.deputy_whip = dw?.id || (pw && pw !== p.id ? pw : null);
  if (dw) dyn(state, dw.id).tier = 'S';
  if (rivals) pickRivals(state, world, { key: `${party}-${state.week}` });
  return p.people.deputy_whip;
}
/** The player's friends and critics in a caucus: [{id, name, regard}] (friends first). */
export function voicesIn(state, world, party, n = 6) {
  const lead = leaderNow(state, party), wh = whipOf(state, world, party);
  // the Speaker sits above party: not a caucus voice
  const spk = officersNow(state, world).speaker;
  const all = caucusOf(state, world, party).filter((id) => id !== lead && id !== wh && id !== spk);
  const known = all.map((id) => ({ id, name: nameOf(state, world, id), regard: round(regard(state, world, id), 0), mem: (state.npcs[id]?.rel?.memory || []).length }));
  // those who know the player first (a memory of them), then the best-known members of the caucus
  const pool = [...known.filter((x) => x.mem), ...known.filter((x) => !x.mem).slice(0, 14)];
  const sorted = pool.slice().sort((a, b) => b.regard - a.regard || (a.id < b.id ? -1 : 1));
  const top = sorted.slice(0, Math.ceil(n / 2)), bottom = sorted.slice(-Math.floor(n / 2)).filter((x) => !top.includes(x));
  return [...top, ...bottom];
}

// ------------------------------------------------------------------------------------------------ the arithmetic
/** Seats now, and what the government has against what it needs. */
export function arithmetic(state) {
  const gov = state.government?.party || 'PC';
  const seats = Object.fromEntries(partyIds(state).map((k) => [k, state.parties[k].seats || 0]));
  const total = Object.values(seats).reduce((s, x) => s + x, 0);
  const vacant = Object.values(state.ridings || {}).filter((r) => !r.mp).length;
  // a majority of the members now sitting, as the copy desk counts it (copydesk.situation): a vacant seat votes for nobody
  const majority = Math.floor(total / 2) + 1;
  const g = seats[gov] || 0;
  return { gov, seats, total, vacant, majority, govSeats: g, minority: g < majority, short: Math.max(0, majority - g), cushion: Math.max(0, g - majority), others: total - g };
}
/**
 * After anyone changes sides: recount the House, and let the government's standing follow the count at once (a
 * majority that loses its last spare seat is a minority from that hour, with a confidence test to face).
 */
export function refreshArithmetic(state, world) {
  const before = { ...arithmeticLite(state) };
  recountSeats(state, world);
  const A = arithmetic(state);
  const g = state.government;
  if (g) {
    const was = !!g.minority;
    g.minority = A.minority;
    if (!was && A.minority && !state.flags?.campaign) {
      state.house.nextConfidenceWeek = Math.min(state.house.nextConfidenceWeek ?? Infinity, state.week + 3);
      state.log.push({ week: state.week, type: 'majority_lost', seats: A.govSeats });
    }
    if (was && !A.minority) { state.house.nextConfidenceWeek = null; state.log.push({ week: state.week, type: 'majority_gained', seats: A.govSeats }); }
  }
  return { before, after: A };
}
const arithmeticLite = (state) => { const gov = state.government?.party || 'PC'; return { gov, govSeats: state.parties?.[gov]?.seats || 0, minority: !!state.government?.minority }; };
/** One sentence on what a move did to the count (for the news and the result the player reads). */
export function arithmeticLine(state, world, before) {
  const A = arithmetic(state);
  const g = partyNick(state, A.gov);
  if (before && before.govSeats !== A.govSeats) {
    if (!before.minority && A.minority) return `The ${g} are down to ${A.govSeats} in a House where ${A.majority} is a majority: the government has lost its majority, and the next vote of confidence is a real one.`;
    if (before.minority && !A.minority) return `The ${g} now have ${A.govSeats}, and ${A.majority} is a majority: the minority Parliament is over, by one member's choice.`;
    return A.minority ? `The government now has ${A.govSeats} of the ${A.majority} it needs, ${num(A.short)} short.` : `The government's majority is now ${A.govSeats} against ${A.others}, a cushion of ${num(A.cushion)}.`;
  }
  return A.minority ? `The government has ${A.govSeats} and needs ${A.majority}; the opposition benches and the independents hold ${A.others} between them.` : `The government keeps ${A.govSeats} of the House's seats, ${num(A.cushion)} more than a majority needs.`;
}
/** How much one seat is worth to a party today (0–30): a minority Parliament counts every one. */
export function seatWorth(state, world, party) {
  const A = arithmetic(state);
  if (!holdsSeat(state)) return 3 + (posOf(state) === 'senator' ? 3 : 0);
  let v = 6;
  if (party === A.gov) { if (A.minority) v += 8 + (A.short <= 3 ? 8 : 0) + (A.short === 1 ? 6 : 0); else if (A.cushion <= 2) v += 6; }
  else { if (A.minority) v += 6 + (A.short <= 3 ? 4 : 0); else if (A.cushion <= 2) v += 9; }
  return clamp(v, 0, 30);
}
/** The margin a confidence vote would turn on today, if everyone voted their side and the independents split. */
export function confidenceMargin(state, world) {
  const A = arithmetic(state);
  const ind = A.seats[IND] || 0;
  // the Créditistes vote with the government only when the Deal is made (house.dealScore); otherwise they sit it out
  const sc = A.gov === 'SC' ? 0 : A.seats.SC || 0;
  const scGov = (state.house?.deal?.SC?.score || 0) >= 60;
  const margin = A.govSeats + (scGov ? sc : 0) - (A.others - ind - sc);
  void world;
  return { ...A, independents: ind, margin, decisive: Math.abs(margin) <= Math.max(1, ind) };
}

// ------------------------------------------------------------------------------------------------ reading a statement
const INSULT = ['liar', 'coward', 'crook', 'fool', 'idiot', 'traitor', 'corrupt', 'disgrace', 'stupid', 'incompetent', 'pathetic'];
const PLEDGE = ['i will', 'i shall', 'i intend', 'i remain', 'continue to serve', 'continue to represent', 'i owe', 'my duty', 'promise'];
/**
 * Read a statement of reasons (leaving a party, defending oneself at a hearing, a letter asking to join one): how
 * well it is made (q, 0–1) and what the readers took from it. Judged like the desk judges other writing: length,
 * whether it is about anything real (the riding, a file that is live), whether it says what comes next, and whether
 * it stoops to abuse.
 * @returns {{q: number, words: number, notes: string[], attack: boolean}}
 */
export function readStatement(state, world, text, { about = null, wants = 'reason' } = {}) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const n = wordCount(t);
  const p = state.player;
  if (!n) return { q: 0.35, words: 0, notes: [wants === 'letter' ? 'No letter: the case is whatever the go-between remembers of it.' : wants === 'defence' ? 'You said nothing in your own words.' : 'No statement: the papers will supply your reasons for you, and they will not be kind ones.'], attack: false };
  const lower = t.toLowerCase();
  const r = p.ridingDeferred ? null : world.ridingById?.[p.ridingId];
  const town = r ? String(r.name).toLowerCase().split(/[—–-]/)[0].trim() : null;
  const local = (town && lower.includes(town)) || /constituen|riding|the people who (sent|elected)|back home|voters/.test(lower);
  const issues = (world.issues || []).filter((i) => issueLive(state, i));
  const iss = issues.find((i) => String(i.title || '').toLowerCase().replace(/^the /, '').split(' ').some((w) => w.length > 4 && lower.includes(w)) || lower.includes(String(i.id).replace(/_/g, ' ')));
  const pledge = PLEDGE.some((w) => lower.includes(w));
  const insult = INSULT.filter((w) => lower.includes(w));
  const abt = about && nameOf(state, world, leaderNow(state, about));
  const namesLeader = !!abt && lower.includes(surname(abt).toLowerCase());
  const sentences = t.split(/[.!?]+/).filter((s) => s.trim()).length || 1;
  let q = 0.3;
  const notes = [];
  if (n < 25) { q -= 0.05; notes.push(`At ${n} words it is a line, not a case: nobody can quote a reason from it.`); }
  else if (n <= 320) { q += 0.15; notes.push(n >= 60 ? 'It is long enough to carry an argument and short enough to be printed whole.' : 'It is brief, and a brief statement is quoted in full.'); }
  else { q += 0.02; notes.push(`At ${n} words the papers will cut it, and choose the cut themselves.`); }
  if (local) { q += 0.16; notes.push(r ? `It speaks to ${r.name}: the people at home hear a reason that is about them.` : 'It speaks to the people you answer to, not only to Ottawa.'); }
  else notes.push(r ? `It never mentions ${r.name}. The first question at home will be "what about us?"` : 'It never says whom you answer to now.');
  if (iss) { q += 0.14; notes.push(`It is about something real this month (${String(iss.title).replace(/^The /, 'the ')}), so it reads as a judgement and not a mood.`); }
  if (pledge) { q += 0.1; notes.push('It says what you will do next, which is what a reader looks for after the first shock.'); }
  if (n / sentences > 38) { q -= 0.06; notes.push('The sentences run long; a reason that needs a second reading sounds like an excuse.'); }
  if (insult.length) { q -= 0.12 * Math.min(2, insult.length); notes.push(`The word "${insult[0]}" will be the headline, and the argument will not be.`); }
  if (namesLeader && !insult.length && wants !== 'letter') notes.push(`It names ${abt} without abusing ${abt.split(' ')[0] === abt ? 'them' : 'the leader'}: that reads as a disagreement between adults.`);
  return { q: round(clamp(q, 0.08, 0.95), 2), words: n, notes: notes.slice(0, 5), attack: insult.length > 0 || (namesLeader && /must go|step down|resign|unfit|lost (my|our) confidence/.test(lower)) };
}

// ------------------------------------------------------------------------------------------------ stories
/** Queue a story for the next papers (the weekly tick hands them to the turn as fired anchors). */
export function tell(state, { id, title, outcome, paras = [], urgent = true }) {
  const m = mem(state);
  m.stories.push({ id: `${id}-w${state.week}`, week: state.week, title, outcome, paras: paras.filter(Boolean), urgent });
  if (m.stories.length > 12) m.stories.shift();
}
/** A thing only the player can settle (a hearing, a decision received, an invitation): it stops fast-forward. */
export function hold(state, item) {
  const m = mem(state);
  if (!m.pending.some((x) => x.id === item.id)) m.pending.push({ week: state.week, ...item });
}
export function release(state, id) { const m = mem(state); m.pending = m.pending.filter((x) => x.id !== id); }

// ------------------------------------------------------------------------------------------------ leaving (P1)
export const REASONS = {
  principle: { label: 'A matter of principle', preview: 'You break with the party over a policy. Best when a file that is live this month really divides you from the line.' },
  riding: { label: 'The riding comes first', preview: 'You say the party has stopped serving the people who sent you. It lands if the riding knows you; it sounds hollow if it does not.' },
  leader: { label: 'No confidence in the leader', preview: 'You say what many say in the lobby. The press loves it; the leader and the leader\'s friends never forget it.' },
  conscience: { label: 'A matter of conscience', preview: 'You cannot vote as you are told on a question of belief. Respected, rarely front-page.' },
  quiet: { label: 'Without giving a reason', preview: 'A letter to the Speaker and nothing more. The papers will supply the reasons for you.' },
};
const JOB_AFTER = {
  organiser: ['Independent organiser', 'You resign as a party organiser. Your lists, your telephone and your reputation go with you: you work now for any campaign, nomination or cause that will hire you, and for an independent member if one asks.'],
  staffer: ['Political consultant', 'You resign from the party\'s staff. You become a consultant: strategy for hire, for an independent member, a candidate or a cause, with no leader\'s office behind you.'],
  business: ['Business leader', 'You resign from the party\'s finance committee and hand back the donor lists. Your own money and your own name are still yours to use.'],
  union: ['Labour leader', 'You tear up the party card. Your members did not elect you for it; some will cheer and some will ask who speaks for labour in Ottawa now.'],
  lobbyist: ['Lobbyist', 'You let the party membership lapse, publicly. Offices that opened to a friend of the party now open to a professional, or not at all.'],
  mla: ['Independent provincial member', 'You leave the party caucus in the legislature and sit as an independent member. The federal party strikes you from its list of prospects.'],
  mayor: ['Mayor', 'City Hall has no parties, but everyone knew your card. You give it up, and the federal riding association takes your name off its letterhead.'],
};
/** What leaving would do, in plain words, before it is done. */
export function leavePreview(state, world) {
  if (!hasParty(state)) return { can: false, why: 'A Press Gallery reporter belongs to no party.' };
  const st = statusOf(state), p = state.player, pos = posOf(state);
  if (st === 'independent') return { can: false, why: 'You already sit as an independent.' };
  if (state.flags?.campaign && holdsSeat(state)) return { can: false, why: 'Parliament is dissolved: there is no caucus to leave until the new House meets. A candidate may still give up the party\'s nomination.' , campaignCandidate: false };
  const party = cardParty(state);
  const A = arithmetic(state), seat = holdsSeat(state);
  const leads = state.parties[party]?.leaderId === p.id, pm = state.government?.pm === p.id;
  const out = [];
  const r = p.ridingDeferred ? null : world.ridingById?.[p.ridingId];
  if (pos === 'mp' || pos === 'senator') {
    out.push(st === 'suspended' ? `You are already outside the ${partyAdj(state, party)} caucus under suspension. Leaving gives up the way back: the party card, the nomination and any return except by applying like a stranger.` : `You leave the ${partyAdj(state, party)} caucus today: no caucus rooms, no regional caucus, no whip, no party research, and no question slots from the party's list.`);
    const posts = (p.posts || []).map((x) => x.post);
    if (pm) out.push('You are Prime Minister. You resign the office with the party: the Governor General will send for whoever the caucus names as interim leader.');
    else if (posts.length || p.house?.committee) out.push(`Every post you hold by the party's grace goes with it${p.house?.committee ? ', your committee seat included' : ''}.`);
    if (leads) out.push(`You are the leader. The ${partyAdj(state, party)} party names an interim leader tonight and opens a leadership race without you.`);
    if (pos === 'mp' && seat) {
      const g = party === A.gov;
      out.push(`The count changes at once: the ${partyNick(state, party)} go from ${A.seats[party]} seats to ${A.seats[party] - 1}${g ? (A.minority ? `, ${num(A.short + 1)} short of a majority` : A.cushion === 0 ? ', and the government loses its majority' : `, a cushion of ${num(A.cushion - 1)}`) : ''}. Your votes are your own, and in a close House both sides will come asking for them.`);
      out.push('You sit in the independents\' corner, at the far end of the opposition benches. The Speaker recognises an independent in Question Period when there is time, which is seldom.');
      if (r) out.push(`${r.name} elected you under the party's name. How the riding takes it depends on your reason and on how well it knows you (your local standing is ${Math.round(p.meters.local)} of 100); the riding association and most of its money stay with the party.`);
    }
    if (pos === 'senator') out.push('A Senator keeps the seat for life, or to 75. You sit as an independent Senator and vote as you please.');
  } else if (pos === 'candidate') {
    out.push(`You give up the ${partyAdj(state, party)} nomination${r ? ` in ${r.name}` : ''} and the party's money, signs and canvass lists. You stand as an independent candidate, with whoever follows you out of the association.`);
    out.push('Independents seldom win. Your vote will be what you can earn in person: your local standing, your own campaign, and whatever the party you leave loses with you.');
  } else out.push((JOB_AFTER[pos] || JOB_AFTER.lobbyist)[1]);
  out.push('Former colleagues will take sides: some stay friends, some turn. The press will ask why, and print what you say.');
  out.push('It is done at once and cannot be taken back. Returning later means applying to the party like anyone else.');
  return { can: true, party, partyName: partyAdj(state, party), consequences: out, reasons: Object.entries(REASONS).map(([id, x]) => ({ id, ...x })), leader: leads, pm, minister: (p.posts || []).some((x) => /minister|cabinet|parl_secretary/.test(x.post)) };
}

/** The player leaves their party and sits as an independent, at once. reason: a REASONS id; text: their own words. */
export function leaveParty(state, world, { reason = 'quiet', text = '' } = {}) {
  const pre = leavePreview(state, world);
  if (!pre.can) return { ok: false, error: pre.why };
  if (!REASONS[reason]) reason = 'quiet';
  const read = readStatement(state, world, reason === 'quiet' && !text ? '' : text, { about: pre.party });
  return becomeIndependent(state, world, { how: 'left', reason, text, read });
}

/**
 * The machinery every road out of a party uses (leaving by choice, expulsion, walking out of a hearing): the seat
 * moves, the posts and rooms go, the riding, the press, the donors and old colleagues react, and the papers get
 * their story. how: 'left' | 'expelled' | 'walked'.
 */
export function becomeIndependent(state, world, { how = 'left', reason = 'quiet', text = '', read = null, grounds = [] } = {}) {
  const m = mem(state), p = state.player, pos = posOf(state);
  const from = cardParty(state) || formerParty(state);
  const wasSuspended = m.status === 'suspended';
  const before = arithmeticLite(state);
  const rng = rngFor(state, 'leave', state.week, how);
  read = read || readStatement(state, world, text, { about: from });
  const q = read.q;
  const wasLeader = state.parties[from]?.leaderId === p.id, wasPm = state.government?.pm === p.id;
  const leaderId = leaderNow(state, from), whip = whipOf(state, world, from);
  const friendsBefore = voicesIn(state, world, from, 8);
  // --- the move
  p.party = IND;
  m.status = 'independent'; m.home = from; m.since = state.week; m.suspension = null;
  m.left = { week: state.week, from, how, reason, q, words: read.words, quote: text ? truncWords(String(text).replace(/\s+/g, ' ').trim(), 60) : null };
  if (how === 'expelled') m.expelledBy[from] = state.week;
  m.heat = 0; m.stage = 0; m.case = null; m.warnings = [];
  stamp(state, m, { party: IND, how, from, reason: how === 'expelled' ? (grounds[0] || null) : reason });
  p.crossedFloor = [...(p.crossedFloor || []), { week: state.week, from, to: IND }];
  // --- what the party gave, the party takes back
  const lostPosts = (p.posts || []).map((x) => x.post);
  p.posts = [];
  if (p.house) p.house.committee = null;
  p.people.deputy_whip = null;
  p.noSlots = false;
  delete p.outOfCaucus;
  for (const o of p.objectives || []) if (o.status === 'open' && ['leader', 'whip', 'caucus'].includes(o.patron)) o.status = 'void';
  if (pos === 'candidate' && p.contest) p.contest = p.ridingDeferred ? null : { kind: 'general', ridingId: p.contest.ridingId || p.ridingId, independent: true };
  if (JOB_AFTER[pos]) p.footing = JOB_AFTER[pos][0];
  // no vote and no candidacy in a party one is not in
  for (const race of (state.races || []).filter((x) => x.status === 'open' && x.party === from)) { race.candidates = race.candidates.filter((c) => c.id !== p.id); delete race.endorsements[p.id]; }
  // a leader who goes leaves a party to choose another; a Prime Minister leaves an office too
  let interim = null;
  if (wasLeader) interim = replaceLeader(state, world, from, { cause: how === 'expelled' ? 'removed' : 'leader_left' });
  if (wasPm && state.government) state.government.pm = interim || leaderNow(state, state.government.party) || null;
  // --- the count
  const ar = refreshArithmetic(state, world);
  // --- meters: the whip is gone; the caucus meter now says how former colleagues think of you
  const fx = [];
  const d = (path, amount, why) => { const a = applyDelta(state, { path, amount, reason: why, kind: 'event', noCurve: true }); if (a) fx.push({ path, amount: round(a, 1) }); };
  if (p.meters.whip) d('whip', -p.meters.whip, 'No whip: you sit as an independent');
  if (!wasSuspended) d('caucus', -(p.meters.caucus || 0) * (how === 'expelled' ? 0.4 : 0.5), how === 'expelled' ? 'Put out of caucus' : 'Left the caucus');
  if (p.meters.leader) p.meters.leader.loyalty = 0;
  const local = p.meters.local || 50;
  const hasHome = !p.ridingDeferred && ['mp', 'candidate', 'mla', 'mayor'].includes(pos);
  let homeAmt = 0, homeWhy = '';
  if (hasHome) {
    if (how === 'expelled') { const sympathy = grounds.some((g) => /scandal/.test(g)) ? -8 : local >= 55 ? 5 : 1; homeAmt = -4 + sympathy + q * 4; homeWhy = sympathy > 0 ? 'Expelled: the riding takes your side more than the party\'s' : 'Expelled from the party'; }
    else { homeAmt = -9 + q * 14 + (local >= 60 ? 3 : 0) + (reason === 'riding' ? (local >= 50 ? 3 : -3) : 0) + (reason === 'quiet' ? -2 : 0); homeWhy = homeAmt >= 0 ? 'Left the party: the riding accepts your reason' : 'Left the party: some who voted for the party feel betrayed'; }
    d('local', homeAmt, homeWhy);
  }
  d('profile', (how === 'expelled' ? 9 : 6) + q * 8 + (wasLeader ? 6 : 0), how === 'expelled' ? 'Expelled: front-page news' : 'Left the party: national news');
  d('press', 3 + q * 5, 'The Gallery wants to hear from you');
  d('partyBase', -(p.meters.partyBase || 0) * 0.8, 'No longer the party\'s');
  d('stress', how === 'expelled' ? 12 : 9, how === 'expelled' ? 'Put out of the party' : 'Walked away from the party');
  // --- the association, the donors, the money
  let followed = 0;
  if (p.association && hasHome) {
    const share = clamp(0.08 + local / 260 + q * 0.2 + (how === 'expelled' && local >= 55 ? 0.08 : 0), 0.05, 0.6);
    followed = Math.round((p.association.members || 0) * share);
    m.association = { party: from, membersBefore: p.association.members, healthBefore: p.association.health, followed };
    p.association.members = followed;
    setBar(state, 'association', clamp(28 + q * 24 + (local - 50) / 4, 10, 70), 'The people who came with you, and a new association');
    p.association.independent = true;
    // the association's president stays with the party; the people who came with the member choose a chair of their own
    const oldPres = p.association.presidentNpcId || p.people.president || null;
    m.association.oldPresident = oldPres;
    if (oldPres) addMemory(state, world, oldPres, { what: how === 'expelled' ? 'kept the association for the party when you were put out' : 'kept the association for the party when you left it', effect: -14, salience: 4, tags: ['party'] }, { spread: false });
    { const r0 = world.ridingById[p.ridingId]; const chair = generateNpc(state, world, { role: 'campaign_chair', region: r0?.region, lang: r0?.language === 'francophone' ? 'fr' : 'en', party: null, tier: 'S' }); p.association.presidentNpcId = chair; p.people.president = chair; addMemory(state, world, chair, { what: 'left the party association to chair your own committee', effect: 30, salience: 5, tags: ['party'] }, { spread: false }); }
    if (p.money) { const kept = Math.round((p.money.riding || 0) * share * 0.5); m.association.moneyLost = (p.money.riding || 0) - kept; p.money.riding = kept; }
  }
  if (p.money?.donors) { const keep = clamp(0.3 + q * 0.3 + (local - 50) / 300, 0.15, 0.75); m.donorsLost = Math.round(p.money.donors.count * (1 - keep)); p.money.donors.count = Math.round(p.money.donors.count * keep); p.money.donors.confidence = clamp((p.money.donors.confidence || 50) - 15 + q * 10, 0, 100); }
  // --- staff: the House pays a member's two staffers, so they may stay; a party loyalist may not want to
  const staffNotes = [];
  for (const role of ['hill', 'riding']) {
    const s = p.office?.staff?.[role];
    if (!s) continue;
    const goes = rng.chance(clamp(0.28 - q * 0.2 - ((s.morale ?? 60) - 50) / 200, 0.04, 0.4));
    if (goes) { staffNotes.push(`${s.name}, your ${role === 'hill' ? 'Hill' : 'riding'} staffer, came to you through the party and resigns rather than work for an independent. The House pays the salary: you can hire a replacement.`); p.office.staff[role] = null; }
    else { s.morale = clamp((s.morale ?? 60) - 8 + q * 10, 5, 100); staffNotes.push(`${s.name} stays: the House of Commons pays your staff, not the party.`); }
  }
  // --- old colleagues: some stay friends, some turn
  const stayed = [], turned = [];
  for (const f of friendsBefore) {
    const keep = f.regard + rng.int(0, 30) + q * 22 + (how === 'expelled' ? 8 : 0) - (reason === 'leader' ? 6 : 0) >= 58;
    if (keep) { addMemory(state, world, f.id, { what: how === 'expelled' ? 'thought the caucus was wrong to put you out, and said so' : 'stayed a friend when you left the caucus', effect: 26, salience: 4, tags: ['party'] }, { spread: false }); stayed.push(f.id); }
    else { addMemory(state, world, f.id, { what: how === 'expelled' ? 'voted to put you out of caucus' : 'felt you walked out on the caucus', effect: -12, salience: 4, tags: ['party'] }, { spread: false }); turned.push(f.id); }
  }
  if (leaderId && leaderId !== p.id) addMemory(state, world, leaderId, { what: how === 'expelled' ? 'had you put out of the caucus' : reason === 'leader' ? 'was told in public that you had no confidence in the leader' : 'lost you from the caucus', effect: reason === 'leader' ? -30 : -16, salience: 5, tags: ['party'] }, { spread: false });
  if (whip && whip !== leaderId) addMemory(state, world, whip, { what: how === 'expelled' ? 'read the caucus decision to you' : 'lost a member from the count', effect: -10, salience: 3, tags: ['party'] }, { spread: false });
  m.fallout = { week: state.week, stayed, turned, followed, staff: staffNotes, lostPosts, home: hasHome ? round(homeAmt, 1) : null };
  // --- the party left behind
  const P = state.parties[from];
  if (P) {
    P.cohesion = clamp((P.cohesion ?? 64) + (how === 'expelled' ? 3 : -4) - (wasLeader ? 8 : 0), 0, 100);
    P.discontent = clamp((P.discontent || 0) + (how === 'expelled' ? 2 : 4) + (reason === 'leader' ? 4 : 0), 0, 100);
    if (reason === 'leader' || (how === 'expelled' && local >= 60)) P.leaderSecurity = clamp((P.leaderSecurity ?? 70) - 4 - q * 4, 0, 100);
  }
  // --- the vote an independent can win at home
  setIndepVote(state, world);
  // --- the record, the wire, the papers
  const line = arithmeticLine(state, world, ar.before.govSeats === ar.after.govSeats ? null : before);
  const story = leavingStory(state, world, { how, from, reason, text, read, grounds, stayed, turned, interim, wasLeader, wasPm, line, followed, rng });
  tell(state, story);
  state.log.push({ week: state.week, type: how === 'expelled' ? 'expelled' : 'left_party', from, reason });
  logLive(state, { kind: 'party', what: how === 'expelled' ? `was expelled from the ${partyAdj(state, from)} caucus and now sits as an independent` : how === 'walked' ? `walked out of a caucus hearing and left the ${partyAdj(state, from)} party to sit as an independent` : `left the ${partyAdj(state, from)} party to sit as an independent (${REASONS[reason].label.toLowerCase()})`, quote: text || null, how: `${line}${hasHome ? ` At home the first reaction is ${homeAmt >= 2 ? 'better than feared' : homeAmt <= -4 ? 'angry' : 'divided'}.` : ''}` });
  (state.continuityWire ||= []).push({ week: state.week, text: story.outcome });
  m.cartoon = how === 'expelled'
    ? { week: state.week, scene: 'open_door', cast: [p.id], label: `the ${partyAdj(state, from)} caucus`, caption: pk(rng, [`Shown the door, ${p.name} finds that it opens outward.`, `"We wish the honourable member well," said the caucus, holding the door.`]) }
    : { week: state.week, scene: pk(rng, ['open_door', 'canoe_one_paddle']), cast: [p.id, leaderId].filter(Boolean), label: `the ${partyAdj(state, from)} caucus`, caption: pk(rng, [`${p.name} has left the room. The room is taking it personally.`, `"I did not leave my party," said ${p.name}. "I simply stopped being counted."`, 'One paddle fewer, and the same river.']) };
  m.aftermath = { week: state.week, kind: how === 'expelled' ? 'expelled' : 'left', from, done: {} };
  // things to do next
  openQuests(state, world);
  const text2 = [
    how === 'expelled' ? `You are out of the ${partyAdj(state, from)} party, and an independent from this hour.` : `It is done. You are an independent${pos === 'mp' ? ` member${p.ridingDeferred ? '' : ` for ${world.ridingById[p.ridingId]?.name}`}` : pos === 'senator' ? ' Senator' : pos === 'candidate' ? ' candidate' : ''}.`,
    holdsSeat(state) ? line : null,
    read.notes[0] || null,
    stayed.length ? `${stayed.slice(0, 3).map((id) => nameOf(state, world, id)).join(', ')} ${stayed.length === 1 ? 'sends' : 'send'} word that nothing changes between you.` : null,
    turned.length ? `${turned.slice(0, 2).map((id) => nameOf(state, world, id)).join(' and ')} will not be taking your calls for a while.` : null,
    ...staffNotes.slice(0, 2),
  ].filter(Boolean).join(' ');
  return { ok: true, from, how, text: text2, effects: fx, read, stayed, turned, interim, line };
}
/** An interim leader for a party whose leader has gone, and a race to follow. Returns the interim's id. */
function replaceLeader(state, world, party, { cause = 'leader_left' } = {}) {
  const P = state.parties[party];
  if (!P) return null;
  const going = P.leaderId;
  const fl = (P.formerLeaders ||= []);
  if (going && !fl.includes(going)) fl.push(going);
  // the race opens while the going leader is still on the books (so it is the one who goes that is barred from it)
  if (!activeRace(state, party)) openRace(state, world, party, { cause });
  const interim = caucusOf(state, world, party).filter((id) => !fl.includes(id))[0] || null;
  P.leaderId = interim; P.interimLeader = interim; P.leaderSecurity = 55;
  return interim;
}

function leavingStory(state, world, { how, from, reason, text, read, grounds, stayed, turned, interim, wasLeader, wasPm, line, followed, rng }) {
  const p = state.player, pos = posOf(state);
  const r = p.ridingDeferred ? null : world.ridingById?.[p.ridingId];
  const who = `${p.name}${pos === 'mp' && r ? `, the member for ${r.name},` : pos === 'senator' ? ', the Senator,' : pos === 'candidate' && r ? `, the party's candidate in ${r.name},` : ''}`;
  const P = partyAdj(state, from), N = partyNick(state, from);
  const leader = nameOf(state, world, interim ? null : leaderNow(state, from)) || (interim ? null : 'the leader');
  const quote = text && read.words >= 8 ? truncWords(String(text).replace(/\s+/g, ' ').trim(), 55) : null;
  const title = how === 'expelled' ? `${p.name} is expelled from the ${P} caucus` : wasLeader ? `${p.name} quits as ${P} leader and leaves the party` : `${p.name} leaves the ${N} to sit as an independent`;
  const outcome = how === 'expelled' ? `The ${P} caucus has expelled ${p.name}, who now sits as an independent` : how === 'walked' ? `${p.name} walked out of a ${P} caucus hearing and will sit as an independent` : `${p.name} has left the ${P} party and will sit as an independent`;
  const why = { principle: 'a break on principle', riding: 'a member choosing the riding over the party', leader: `a vote of no confidence in ${leader || 'the leadership'}`, conscience: 'a matter of conscience', quiet: 'a departure with no reason given' }[reason];
  const paras = [];
  if (how === 'expelled') {
    paras.push(pk(rng, [
      `${cap1(who)} was put out of the ${P} caucus this week after a hearing behind the closed doors of the caucus room, and sits from now on as an independent.`,
      `The ${N} have expelled one of their own. ${cap1(who)} was told the decision by the whip in a corridor outside the caucus room and walked from there to a desk at the far end of the opposition benches.`,
    ]));
    if (grounds.length) paras.push(`The party gave its reasons in one paragraph: ${grounds.slice(0, 3).join('; ')}. ${leader ? `${leader} said the caucus had "no pleasure in it, and no choice".` : ''}`);
  } else {
    paras.push(pk(rng, [
      `${cap1(who)} left the ${P} party this week${how === 'walked' ? ', walking out of a caucus hearing called to discipline ' + (p.gender === 'f' ? 'her' : p.gender === 'm' ? 'him' : 'the member') : ''} and will sit as an independent. Around the Hill it was read as ${why}.`,
      `There is one fewer ${partyNick(state, from).replace(/s$/, '')} in Ottawa tonight. ${cap1(who)} has left the party to sit as an independent: ${why}, by every account in the lobby.`,
    ]));
  }
  if (quote) paras.push(`"${quote}" ${p.name} said in a statement${read.q >= 0.6 ? ' that was being quoted in the Press Gallery within the hour' : read.q < 0.35 ? ' that raised more questions than it answered' : ''}.`);
  else paras.push(how === 'expelled' ? `${p.name} made no statement beyond saying that the riding, not the caucus, would have the last word.` : `${p.name} gave no reason in public. In the absence of one, the lobby supplied several, none of them flattering.`);
  if (holdsSeat(state)) paras.push(line);
  if (wasLeader) paras.push(`${wasPm ? 'The government is without the Prime Minister who formed it. ' : ''}The ${P} caucus named ${nameOf(state, world, interim) || 'an interim leader'} to lead for the time being and will choose a new leader at a convention.`);
  const fr = stayed.slice(0, 2).map((id) => nameOf(state, world, id)).filter(Boolean), en = turned.slice(0, 2).map((id) => nameOf(state, world, id)).filter(Boolean);
  if (fr.length || en.length) paras.push(`${fr.length ? `${fr.join(' and ')} said the friendship would outlast the politics. ` : ''}${en.length ? `${en.join(' and ')} ${en.length === 1 ? 'was' : 'were'} less generous: "${pk(rng, ['The voters sent a party to Ottawa, not a soloist.', 'You do not leave a team in the third period.', 'We will see how principle polls in the riding.', 'There is a word for people who leave when it gets hard.'])}"` : ''}`.trim());
  if (r && pos !== 'senator') paras.push(pk(rng, [
    `In ${r.name}, the riding association met the same night. ${followed ? `About ${Math.round(followed / 10) * 10 || followed} members signed a letter saying they would follow ${p.name}; the rest, and the bank account, stay with the party, which says it will nominate a candidate of its own.` : `It voted to stay with the party and to begin looking for a candidate.`}`,
    `The news reached ${r.name} by radio. ${followed ? `Some ${Math.round(followed / 10) * 10 || followed} association members are leaving with ${p.name}, the president is not, and the party has already asked for the keys to the campaign office.` : 'The association president asked for the keys to the campaign office by supper.'}`,
  ]));
  return { id: `party-${how}`, title, outcome, paras };
}

// ------------------------------------------------------------------------------------------------ joining (the end of P3)
/** The player takes a seat in a party that has accepted them (an application or an invitation). */
export function joinParty(state, world, to, { terms = {}, via = 'application', style = 'walk' } = {}) {
  const m = mem(state), p = state.player, pos = posOf(state);
  if (!state.parties[to] || ['defunct', 'merged'].includes(state.parties[to].status) || to === IND) return { ok: false, error: 'No such party to join.' };
  const from = cardParty(state);
  const before = arithmeticLite(state);
  const rng = rngFor(state, 'join', to, state.week);
  const oldLeader = from ? leaderNow(state, from) : null;
  const oldFriends = from ? voicesIn(state, world, from, 6) : [];
  if (from && state.parties[from]?.leaderId === p.id) replaceLeader(state, world, from, { cause: 'leader_left' });
  if (from && state.government?.pm === p.id) state.government.pm = leaderNow(state, from);
  p.party = to;
  const returning = m.history.some((h) => h.party === to);
  m.status = 'member'; m.home = null; m.since = state.week; m.suspension = null; m.heat = 0; m.stage = 0; m.case = null; m.warnings = []; m.offences = [];
  m.application = null; m.invitations = []; m.courting = null; m.indepVote = null; m.group = [];
  stamp(state, m, { party: to, how: returning ? 'returned' : 'joined', from: from || IND, via });
  p.crossedFloor = [...(p.crossedFloor || []), { week: state.week, from: from || IND, to }];
  p.posts = []; if (p.house) p.house.committee = null;
  delete p.footing; delete p.outOfCaucus;
  if (p.association) p.association.independent = false;
  settleCaucus(state, world, { rivals: true });   // the new party's whip and caucus rivals
  const ar = refreshArithmetic(state, world);
  const fx = [];
  const d = (path, amount, why) => { const a = applyDelta(state, { path, amount, reason: why, kind: 'event', noCurve: true }); if (a) fx.push({ path, amount: round(a, 1) }); };
  const set = (path, target, why) => { const cur = path === 'leader.loyalty' ? p.meters.leader?.loyalty ?? 0 : p.meters[path] ?? 0; d(path, target - cur, why); };
  set('whip', 12, 'A new whip, a clean sheet');
  set('caucus', clamp(30 + (terms.sponsors || 0) * 4 + (style === 'walk' ? 4 : 0), 20, 55), 'The new caucus is wary, and curious');
  if (p.meters.leader) set('leader.loyalty', 55, 'The leader who took you in');
  d('profile', 8 + (style === 'press' ? 3 : 0), 'Crossed the floor: front-page news');
  d('stress', 8, 'Crossed the floor');
  const hasHome = !p.ridingDeferred && ['mp', 'candidate', 'mla', 'mayor'].includes(pos);
  if (hasHome) d('local', (from ? -9 : -2) + (style === 'riding' ? 5 : 0) + (returning ? 2 : 0), from ? 'Crossed the floor: some who voted for you feel betrayed' : 'Took a party\'s colours again');
  d('partyBase', 22 - (p.meters.partyBase || 0), 'New to the party\'s members');
  // terms agreed
  const got = [];
  if (terms.post && caucusPos(state)) {
    const gov = to === (state.government?.party || 'PC');
    const post = terms.post === 'cabinet' && gov ? 'parl_secretary' : 'critic';
    p.posts.push({ post, tier: 1, week: state.week, party: to });
    got.push(gov ? (terms.post === 'cabinet' ? 'a parliamentary secretary\'s post now, with a promise of cabinet at the next shuffle' : 'a parliamentary secretary\'s post') : 'a critic\'s chair on the front bench');
    m.promisedCabinet = terms.post === 'cabinet' ? { party: to, week: state.week } : null;
  }
  if (terms.nomination) {
    m.nominationGuarantee = { party: to, kind: terms.nomination, week: state.week };
    got.push(terms.nomination === 'other' ? 'the leader\'s signature on a nomination in another riding, yours to choose' : 'the leader\'s signature on your nomination papers');
    // another riding: the candidate gives up this one and picks the new one from My Office, nominated on arrival (office.chooseRiding)
    if (pos === 'candidate' && terms.nomination === 'other') { p.ridingDeferred = true; p.contest = null; }
    else if (pos === 'candidate' && !p.ridingDeferred) p.contest = { kind: 'general', ridingId: p.ridingId, nominated: true, heldWeek: state.week };
  }
  else if (pos === 'candidate' && !p.ridingDeferred) { const holder = state.ridings[p.ridingId]?.mp; p.contest = holder && partyOf(state, world, holder) === to ? { kind: 'nomination', ridingId: p.ridingId, incumbentNpcId: holder } : { kind: 'nomination', ridingId: p.ridingId }; }
  // a sitting member with no guarantee must still be chosen by the new party's members at home (defection.tickDefection holds the meeting)
  if (!terms.nomination && pos === 'mp' && hasHome) m.nominationVote = { party: to, week: state.week + 8, riding: p.ridingId };
  else m.nominationVote = null;
  if (terms.debts && p.money) { applyDelta(state, { path: 'money.personal', amount: 6000, reason: 'The party retires your campaign debt', kind: 'event' }); got.push('six thousand dollars toward your campaign debts'); }
  if (p.association && hasHome) {
    p.association.members = Math.max(p.association.members || 0, 300 + rng.int(0, 200)); setBar(state, 'association', clamp(42 + (terms.nomination ? 8 : 0), 0, 100), 'A new party\'s association in the riding');
    // the new party's association in the riding has a president of its own (or, on a return, the one who stayed)
    const back = returning && m.association?.party === to && m.association.oldPresident && isActive(state, world, m.association.oldPresident) ? m.association.oldPresident : null;
    const r0 = world.ridingById[p.ridingId];
    const pres = back || generateNpc(state, world, { role: 'association_president', region: r0?.region, lang: r0?.language === 'francophone' ? 'fr' : 'en', party: to, tier: 'S' });
    p.association.presidentNpcId = pres; p.people.president = pres;
  }
  if (p.money?.donors) p.money.donors.confidence = clamp((p.money.donors.confidence || 40) + 12, 0, 100);
  // those left behind
  for (const f of oldFriends) addMemory(state, world, f.id, { what: `watched you cross to the ${partyNick(state, to)}`, effect: f.regard >= 40 ? -6 : -14, salience: 4, tags: ['party'] }, { spread: false });
  if (oldLeader && oldLeader !== p.id) addMemory(state, world, oldLeader, { what: `lost you to the ${partyNick(state, to)}`, effect: -24, salience: 5, tags: ['party'] }, { spread: false });
  if (from && state.parties[from]) { state.parties[from].cohesion = clamp((state.parties[from].cohesion ?? 64) - 3, 0, 100); state.parties[from].leaderSecurity = clamp((state.parties[from].leaderSecurity ?? 70) - 3, 0, 100); }
  const newLeader = leaderNow(state, to);
  if (newLeader) addMemory(state, world, newLeader, { what: 'took you into the caucus', effect: 14, salience: 4, tags: ['party'] }, { spread: false });
  const line = arithmeticLine(state, world, ar.before.govSeats === ar.after.govSeats ? null : before);
  const r = p.ridingDeferred ? null : world.ridingById?.[p.ridingId];
  const walkLine = { walk: `At two o'clock, before Question Period, ${p.name} rose from ${from ? 'a seat on the other side' : 'the independents\' corner'}, walked the length of the green carpet past the Table and the Mace, and was met at the ${partyAdj(state, to)} benches by ${nameOf(state, world, newLeader) || 'the leader'} with a handshake the cameras had been told to expect.`, letter: `There was no walk across the floor: a letter to the Speaker, a new desk assigned overnight, and ${p.name} simply in a different seat when the House met.`, press: `${p.name} announced it at a press conference in the National Press Theatre an hour before the House sat, with ${nameOf(state, world, newLeader) || 'the leader'} standing alongside.`, riding: `${p.name} told ${r?.name || 'the riding'} first, at a meeting at home, and only then came back to Ottawa to take the new seat.` }[style] || '';
  const title = `${p.name} ${from ? 'crosses the floor to' : returning ? 'returns to' : 'joins'} the ${partyNick(state, to)}`;
  const outcome = `${p.name}${from ? ` has crossed the floor from the ${partyNick(state, from)} to the ${partyNick(state, to)}` : ` has ${returning ? 'returned to' : 'joined'} the ${partyAdj(state, to)} ${caucusPos(state) ? 'caucus' : 'party'}`}`;
  tell(state, { id: 'party-joined', title, outcome, paras: [
    `${p.name}${pos === 'mp' && r ? `, the member for ${r.name},` : ''} ${from ? `left the ${partyNick(state, from)} and` : 'ended a spell as an independent and'} ${returning ? 'went back to' : 'joined'} the ${partyAdj(state, to)} ${caucusPos(state) ? 'caucus' : 'party'} this week, after ${via === 'invitation' ? `an approach from ${nameOf(state, world, newLeader) || 'the leader'}'s office` : 'an application the party took its time over'}.`,
    walkLine,
    holdsSeat(state) ? line : null,
    got.length ? `The terms, as far as anyone will confirm them: ${got.join('; ')}.` : `${nameOf(state, world, newLeader) || 'The leader'}'s office said no promises had been asked for and none given.`,
    from && oldLeader ? `${nameOf(state, world, oldLeader)} said the ${partyNick(state, from)} "wish ${p.gender === 'f' ? 'her' : p.gender === 'm' ? 'him' : 'the member'} the career ${p.gender === 'f' ? 'she' : p.gender === 'm' ? 'he' : 'the member'} deserves", which the Gallery took the way it was meant.` : null,
    r && pos !== 'senator' ? `In ${r.name} the ${partyAdj(state, to)} association ${terms.nomination ? 'was told the nomination is settled, and did not all like being told' : 'will hold a nomination meeting like any other, and the newcomer will have to win it'}.` : null,
  ] });
  state.log.push({ week: state.week, type: 'crossed_floor', from: from || IND, to });
  logLive(state, { kind: 'party', what: `${from ? `crossed the floor from the ${partyNick(state, from)} to` : 'joined'} the ${partyNick(state, to)}`, how: `${line}${got.length ? ` Terms: ${got.join('; ')}.` : ''}` });
  (state.continuityWire ||= []).push({ week: state.week, text: outcome });
  m.cartoon = { week: state.week, scene: pk(rng, ['rowboat', 'seesaw']), cast: [p.id, newLeader].filter(Boolean), label: holdsSeat(state) ? 'one seat' : 'a new recruit', caption: pk(rng, [`"Room for one more," said ${nameOf(state, world, newLeader) || 'the leader'}. Nobody asked who would be rowing.`, `${p.name} changes seats, and the whole bench shifts along.`, 'The same member, a new set of colleagues to disappoint.']) };
  m.aftermath = { week: state.week, kind: 'joined', from: from || null, to, done: {} };
  closeQuests(state, 'joined');
  return { ok: true, from, to, text: `${walkLine} ${holdsSeat(state) ? line : ''} ${got.length ? `You have ${got.join(', ')}.` : ''}`.replace(/\s+/g, ' ').trim(), effects: fx, got, line };
}

// ------------------------------------------------------------------------------------------------ an independent's vote at home
/**
 * What an independent can win in their own riding (seats.js adds it): a personal vote earned by local standing,
 * profile and the reason for the break, most of it taken from the party left behind. Honest odds: a well-liked
 * member can hold the seat; most cannot.
 */
export function setIndepVote(state, world) {
  const m = mem(state), p = state.player, pos = posOf(state);
  // a member still suspended when the writ drops has no party's signature: they stand on their own name too
  const runs = ['independent', 'suspended'].includes(statusOf(state)) && !p.ridingDeferred && p.ridingId && (pos === 'candidate' || (pos === 'mp' && holdsSeat(state)));
  if (!runs) { m.indepVote = null; return null; }
  const q = m.left?.q ?? 0.4;
  const pts = clamp(7 + (p.meters.local - 40) * 0.5 + (p.meters.profile || 0) / 12 + q * 6 + (pos === 'mp' ? 4 : 0) + (m.campaign?.pts || 0) + clamp((p.association?.members || 0) / 120, 0, 5), 2, 44);
  m.indepVote = { ridingId: p.ridingId, pts: round(pts, 1), from: m.home || null, take: 0.62 };
  return m.indepVote;
}
/** The riding as it would vote today with the player standing as an independent: [{party, share}] and the read. */
export function indepOdds(state, world, project) {
  const m = mem(state), p = state.player;
  if (!m.indepVote || !project) return null;
  const res = project(state, world, p.ridingId);
  const rows = Object.entries(res.shares).map(([party, s]) => ({ party, share: round(s * 100, 1), mine: party === IND })).filter((x) => x.share >= 1).sort((a, b) => b.share - a.share);
  const me = rows.find((x) => x.mine)?.share || 0, top = rows.find((x) => !x.mine)?.share || 0;
  const gap = round(me - top, 1);
  return { rows, mine: me, gap, read: gap >= 4 ? 'You would hold it today.' : gap >= -4 ? 'Too close to call: it would be decided at the doors.' : gap >= -12 ? 'You are behind, within reach of a hard campaign.' : 'An independent would lose here today. It takes a name the whole riding knows.' };
}

// ------------------------------------------------------------------------------------------------ side quests (P5)
const QUESTS = {
  association: { title: 'Win back the riding association', goal: 'Rebuild your own association at home to 400 members and good health (local events, door-knocking, the executive).', test: (s) => (s.player.association?.members || 0) >= 400 && (s.player.association?.health || 0) >= 55, reward: 'Your own machine at home: a larger personal vote and donors who give again.' },
  balance: { title: 'Hold the balance of power', goal: 'Cast the deciding vote on a confidence motion, or be courted for it by both sides.', test: (s) => !!mem(s).decided || !!mem(s).courtedKept, reward: 'A name the whole country knows, and a favour owed by whichever side you saved.' },
  group: { title: 'Build a group of independents', goal: 'Bring two more sitting members into a group that votes and asks questions together.', test: (s) => (mem(s).group || []).length >= 2, reward: 'A recognised group: a regular place in Question Period and more weight in every count.' },
  return: { title: 'Found the conditions for a return', goal: 'Mend things with the leader and two members of your old caucus, and let the cooling-off run out.', test: (s, w) => { const m = mem(s), h = m.home; if (!h) return false; const l = leaderNow(s, h); return (m.cooling[h] || 0) <= s.week && (!l || regard(s, w, l) >= 5) && voicesIn(s, w, h, 6).filter((x) => x.regard >= 20).length >= 2; }, reward: 'An application to return that the leader will hear.' },
};
function openQuests(state, world) {
  const m = mem(state), pos = posOf(state);
  const want = [];
  if (!state.player.ridingDeferred && ['mp', 'candidate'].includes(pos)) want.push('association');
  if (pos === 'mp' && holdsSeat(state)) want.push('balance', 'group');
  if (m.home) want.push('return');
  for (const id of want) if (!m.quests.some((x) => x.id === id && x.status === 'open')) m.quests.push({ id, status: 'open', week: state.week });
  void world;
}
function closeQuests(state, why) { for (const x of mem(state).quests) if (x.status === 'open') { x.status = why === 'joined' && x.id === 'return' ? 'done' : 'closed'; x.closedWeek = state.week; } }
function tickQuests(state, world) {
  const m = mem(state), out = [];
  if (statusOf(state) !== 'independent') return out;
  for (const x of m.quests.filter((y) => y.status === 'open')) {
    const Q = QUESTS[x.id];
    let ok = false; try { ok = Q.test(state, world); } catch { ok = false; }
    if (!ok) continue;
    x.status = 'done'; x.doneWeek = state.week;
    if (x.id === 'association') { m.campaign = { pts: (m.campaign?.pts || 0) + 4 }; if (state.player.money?.donors) state.player.money.donors.confidence = clamp(state.player.money.donors.confidence + 15, 0, 100); applyDelta(state, { path: 'local', amount: 3, reason: 'Your own association at home', kind: 'event' }); }
    if (x.id === 'balance') applyDelta(state, { path: 'profile', amount: 8, reason: 'The member who held the balance of power', kind: 'event', noCurve: true });
    if (x.id === 'group') { m.groupRecognised = state.week; applyDelta(state, { path: 'profile', amount: 5, reason: 'Leads a group of independents', kind: 'event', noCurve: true }); }
    if (x.id === 'return') m.returnReady = state.week;
    out.push(`${Q.title}: done. ${Q.reward}`);
    logLive(state, { kind: 'party', what: `${{ association: 'rebuilt a riding association of their own', balance: 'held the balance of power on a confidence vote', group: 'formed a group of independent members', return: 'mended fences with the old party' }[x.id]}, as an independent` });
  }
  return out;
}
export const questsView = (state) => mem(state).quests.map((x) => ({ ...x, ...QUESTS[x.id], test: undefined }));

/** Sound out another sitting member about sitting with you as an independent (the group quest). 3 hours. */
export function soundOut(state, world, npcId, freeHours) {
  const m = mem(state), p = state.player;
  if (statusOf(state) !== 'independent' || posOf(state) !== 'mp' || !holdsSeat(state)) return { ok: false, error: 'Only an independent member of the House can gather a group of independents.' };
  if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
  if ((m.soundedWeek || 0) === state.week) return { ok: false, error: 'One such conversation a week: these things are noticed.' };
  if (freeHours != null && freeHours < 3) return { ok: false, error: 'Needs 3 free hours this week.' };
  const party = partyOf(state, world, npcId);
  if (!npcId || !isActive(state, world, npcId) || !Object.values(state.ridings).some((r) => r.mp === npcId)) return { ok: false, error: 'Not a sitting member.' };
  if (leaderNow(state, party) === npcId) return { ok: false, error: 'A party leader does not leave the party.' };
  if (officersNow(state, world).speaker === npcId) return { ok: false, error: 'The Speaker sits above party and joins no group.' };
  m.soundedWeek = state.week;
  p.hours.cardHours = (p.hours.cardHours || 0) + 3;
  const rng = rngFor(state, 'sound-out', npcId, state.week);
  const name = nameOf(state, world, npcId);
  const rg = regard(state, world, npcId);
  if (party === IND) {
    if ((m.group || []).includes(npcId)) return { ok: false, error: `${name} already sits with you.` };
    const yes = rg + rng.int(0, 40) >= 25;
    if (yes) { m.group.push(npcId); addMemory(state, world, npcId, { what: 'agreed to sit and vote with you as a group', effect: 10, salience: 4, tags: ['party'] }, { spread: false }); tell(state, { id: `group-${npcId}`, title: `${name} joins ${p.name}'s group of independents`, outcome: `${name} will sit and vote with ${p.name} in a group of independent members`, paras: [`${name}, who sits as an independent, said this week that ${name.split(' ')[0]} and ${p.name} would "compare notes before every division and share whatever questions the Speaker allows us". There are now ${num(m.group.length + 1)} of them at the far end of the opposition benches, which is ${num(m.group.length + 1)} more than either whip can count on.`] }); return { ok: true, text: `${name} agrees: you will compare notes before every division and share your questions. Your group is now ${num(m.group.length + 1)}.` }; }
    return { ok: true, text: `${name} hears you out over coffee in the West Block and says an independent who joins a group is not an independent. Perhaps later.` };
  }
  const P = state.parties[party];
  const restless = (P?.discontent || 0) / 2 + Math.max(0, 60 - (P?.cohesion ?? 64)) / 2 + (state.npcs[npcId]?.restless ? 20 : 0);
  const yes = rg >= 20 && rg / 2 + restless + rng.int(0, 30) >= 58;
  if (yes) {
    if (state.generated?.[npcId]) state.generated[npcId].party = IND; else dyn(state, npcId).party = IND;
    m.group.push(npcId);
    const ar = refreshArithmetic(state, world);
    addMemory(state, world, npcId, { what: 'left the caucus to sit with you', effect: 12, salience: 5, tags: ['party'] }, { spread: false });
    const L = leaderNow(state, party); if (L) addMemory(state, world, L, { what: `lost ${name} to your group of independents`, effect: -22, salience: 5, tags: ['party'] }, { spread: false });
    const line = arithmeticLine(state, world, ar.before);
    tell(state, { id: `group-${npcId}`, title: `${name} quits the ${partyNick(state, party)} to sit with ${p.name}`, outcome: `${name} has left the ${partyAdj(state, party)} caucus to sit as an independent alongside ${p.name}`, paras: [`${name} left the ${partyAdj(state, party)} caucus this week to sit as an independent beside ${p.name}, the second member to make that walk in this Parliament and the first to be talked into it.`, line, `"I was not recruited," ${name.split(' ')[0]} said. "I was listened to, which had not happened in some time."`] });
    state.log.push({ week: state.week, type: 'npc_crossed', id: npcId, from: party, to: IND, via: 'player' });
    return { ok: true, text: `${name} will do it. ${line}`, joined: true };
  }
  addMemory(state, world, npcId, { what: 'was asked to leave the caucus and sit with you', effect: rg >= 20 ? 1 : -4, salience: 3, tags: ['party'] }, { spread: false });
  return { ok: true, text: rg < 20 ? `${name} does not know you well enough for this conversation, and ends it politely. It may get back to the whip.` : `${name} is tempted and says so, and is not ready. "Ask me again after the next caucus."` };
}

// ------------------------------------------------------------------------------------------------ the week
/** Stories waiting for the papers, handed over once. */
export function drainStories(state) {
  const m = mem(state);
  const out = m.stories.map((s) => ({ id: s.id, title: s.title, fired: true, domain: 'parliament', outcome: s.outcome, paras: s.paras }));
  m.stories = [];
  return out;
}
/** Keep the record honest each week (the House may have changed under it) and move the quests on. */
export function tickMembershipBase(state, world) {
  if (!hasParty(state)) return { news: [] };
  const m = mem(state);
  statusOf(state);
  // a seat lost at an election ends a suspension from a caucus the player no longer sits in
  setIndepVote(state, world);
  if (m.status === 'independent' && !m.quests.length) openQuests(state, world);
  return { news: tickQuests(state, world) };
}
/** Things that must stop a fast-forward and keep a two-week turn to one: anything only the player can settle. */
export function membershipStops(state, world, w = state.week + 1) {
  if (!hasParty(state)) return [];
  const m = mem(state), out = [];
  for (const x of m.pending) out.push({ kind: 'party', ref: x.id, text: x.text });
  if (m.case?.hearingWeek != null && !m.case.decided && m.case.hearingWeek <= w) out.push({ kind: 'party', ref: 'hearing', text: 'Your caucus hearing.' });
  if (m.application?.status === 'pending' && m.application.decisionWeek <= w) out.push({ kind: 'party', ref: 'application', text: `The ${partyNick(state, m.application.party)} decide on your application.` });
  void world;
  return out.filter((x, i, a) => a.findIndex((y) => y.ref === x.ref) === i);
}
export { weekLabel, isSitting };
