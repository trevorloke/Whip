// Party discipline (owner, 7 Dec: "get booted from their party (automatic independent)"). A party puts a member out
// only for what the member did, and only after an escalation the member can see and act on: a private warning from
// the whip, a formal warning, then a hearing that is a playable scene, decided by the leader and the caucus from the
// record, the relationships, what the member is worth to the party and what was said in the room. The outcomes are
// cleared, suspended from caucus for a time (with a way back), or expelled (membership.becomeIndependent: the same
// machinery as leaving by choice). NPCs are disciplined by their parties under the same rules, and a player who
// leads a party (or is its whip) hears and decides such cases against named members.
import { rngFor } from './rng.js';
import { applyDelta } from './effects.js';
import { partyOf, partyIds } from './parties.js';
import { card, dyn, regard, addMemory, isActive } from './npc.js';
import { leaderNow, officersNow } from './ministry.js';
import { logLive } from './liverecord.js';
import { quarterOf } from './time.js';
import { mentionsAgainstLeader } from './conversations.js';
import { instructionsOf, aideTeam } from './aides.js';
import { clamp, round, truncWords } from './util.js';
import { mem, statusOf, hasParty, caucusPos, holdsSeat, cardParty, IND, partyAdj, partyNick, nameOf, whipOf, settleCaucus, voicesIn, caucusOf, seatWorth, arithmetic, refreshArithmetic, arithmeticLine, readStatement, becomeIndependent, tell, hold, release, num } from './membership.js';

const posOf = (state) => state.player?.position || 'mp';
const pk = (rng, arr) => arr[rng.int(0, arr.length - 1)];

// the clear lines (shown to the player as they are)
export const LINES = Object.freeze({ private: 25, formal: 50, hearing: 75, decay: 3, whipDanger: -35, caucusDanger: 15, clearedBelow: 36, expelledFrom: 64 });
export const OFFENCES = Object.freeze({
  vote_against: { w: 11, say: 'voted against the whip' },
  vote_abstain: { w: 5, say: 'abstained against the whip' },
  confidence_against: { w: 46, say: 'voted against the party on a matter of confidence' },
  confidence_abstain: { w: 22, say: 'abstained on a matter of confidence' },
  attack_leader: { w: 15, say: 'attacked the leader in public' },
  off_line: { w: 7, say: 'spoke against the party line in public' },
  helped_other: { w: 20, say: 'helped another party' },
  leaked_application: { w: 36, say: 'was found to have asked to join another party' },
  public_application: { w: 48, say: 'asked in public to join another party' },
  talks_other: { w: 18, say: 'was found bargaining with another party' },
  scandal: { w: 18, say: 'brought a scandal on the party' },
  broke_undertaking: { w: 30, say: 'broke an undertaking given to the caucus' },
  low_standing: { w: 5, say: 'has lost the confidence of the whip and of colleagues' },
  missed_hearing: { w: 6, say: 'did not come to the hearing' },
});
// what the room is called, by position
const ROOM = {
  mp: { body: 'the caucus', hearing: 'caucus hearing', chair: 'the caucus chair', out: 'expelled from caucus', hold: 'suspended from caucus', officer: 'the whip' },
  senator: { body: 'the Senate caucus', hearing: 'caucus hearing', chair: 'the caucus chair', out: 'read out of the caucus', hold: 'suspended from caucus', officer: 'the whip in the Senate' },
  candidate: { body: 'the riding executive and the party\'s national director', hearing: 'candidate review', chair: 'the national director', out: 'nomination revoked, membership lifted', hold: 'nomination put on hold', officer: 'the national director' },
  organiser: { body: 'the national director\'s office', hearing: 'disciplinary meeting', chair: 'the national director', out: 'dismissed, membership lifted', hold: 'suspended from your duties', officer: 'the national director' },
  staffer: { body: 'the leader\'s chief of staff and the national director', hearing: 'disciplinary meeting', chair: 'the chief of staff', out: 'dismissed, membership lifted', hold: 'suspended from your duties', officer: 'the chief of staff' },
};
export const roomOf = (state) => ROOM[posOf(state)] || { body: 'the party\'s national executive', hearing: 'membership review', chair: 'the party president', out: 'membership lifted', hold: 'membership suspended', officer: 'the party president' };
/** Who speaks for the party to this player on discipline (a person the player can telephone). */
export function officerOf(state, world, party = cardParty(state)) {
  if (!party) return null;
  if (caucusPos(state)) return whipOf(state, world, party);
  return leaderNow(state, party) || caucusOf(state, world, party)[0] || null;
}

// ------------------------------------------------------------------------------------------------ the record
/** Write an offence on the member's file. Only a member has a file; an independent answers to nobody. */
export function noteOffence(state, world, kind, { text = null, weight = null, line = null } = {}) {
  if (!hasParty(state)) return null;
  const st0 = statusOf(state);
  // a suspended member is outside the whip (a free vote is free) but still answers for words and for other parties
  if (st0 !== 'member' && !(st0 === 'suspended' && ['attack_leader', 'off_line', 'leaked_application', 'public_application', 'talks_other', 'missed_hearing', 'scandal'].includes(kind))) return null;
  const m = mem(state), O = OFFENCES[kind];
  if (!O) return null;
  // a leader is not whipped by the leader's own whip: the caucus removes a leader by other means (a review, a race)
  if (state.parties[cardParty(state)]?.leaderId === state.player.id) return null;
  const w = weight ?? O.w;
  const e = { week: state.week, kind, text: truncWords(text || O.say, 30), w, ...(line ? { line } : {}) };
  m.offences.push(e);
  if (m.offences.length > 24) m.offences.shift();
  m.heat = clamp(m.heat + w, 0, 140);
  m.lastOffenceWeek = state.week;
  if (m.undertaking && m.undertaking.until >= state.week && ['vote_against', 'confidence_against', 'attack_leader', 'off_line', 'public_application', 'leaked_application'].includes(kind) && !m.undertaking.broken) {
    m.undertaking.broken = state.week;
    m.offences.push({ week: state.week, kind: 'broke_undertaking', text: `broke the undertaking given at the hearing ("${m.undertaking.text}")`, w: OFFENCES.broke_undertaking.w });
    m.heat = clamp(m.heat + OFFENCES.broke_undertaking.w, 0, 140);
  }
  return e;
}
/** The player's vote on a division, against the line the whip set (house.js calls this for every recorded vote). */
export function noteVote(state, world, { vote, mine, line, confidence = false } = {}) {
  if (!hasParty(state) || !mine || mine === 'absent' || mine === 'speaker') return null;
  const m = mem(state);
  const what = String(vote?.motion || vote?.title || 'a division').replace(/\s*\(non-confidence\)/, '');
  if (statusOf(state) !== 'member') {
    // a free vote: it is the vote itself that is the news when the count is close
    if (confidence) m.lastFreeVote = { week: state.week, mine, what };
    return null;
  }
  if (mine === line) { if (confidence && m.heat > 0) m.heat = Math.max(0, m.heat - 4); return null; }
  const kind = confidence ? (mine === 'abstain' ? 'confidence_abstain' : 'confidence_against') : mine === 'abstain' ? 'vote_abstain' : 'vote_against';
  return noteOffence(state, world, kind, { text: `${OFFENCES[kind].say}: ${truncWords(what, 16)}` });
}
const ATTACK = ['weak', 'wrong', 'failure', 'incompetent', 'disaster', 'hopeless', 'betray', 'shameful', 'disgrace', 'out of touch', 'cannot support', 'will not support', 'oppose'];
/** Read the week's public writing for words against the leader or against the player's own party. */
function scanDocs(state, world) {
  const p = state.player, party = cardParty(state);
  if (!party) return;
  const leaderName = nameOf(state, world, leaderNow(state, party));
  const sur = leaderName ? leaderName.toLowerCase().split(' ').slice(-1)[0] : null;
  const AGAINST = ['weak', 'wrong', 'must go', 'replace', 'failure', 'incompetent', 'disaster', 'step down', 'hopeless', 'finished', 'resign'];
  const PUBLIC = ['press_release', 'statement', 'op_ed', 'debate_speech', 'maiden_speech', 'so43', 'qp_question', 'town_hall'];
  const names = [partyNick(state, party), partyAdj(state, party), state.parties[party]?.short].filter(Boolean).map((x) => String(x).toLowerCase());
  for (const d of Object.values(p.docs || {})) {
    if (d.week !== state.week || d.partyScan || !PUBLIC.includes(d.kind) || !d.text || !['applied', 'judged'].includes(d.status)) continue;
    d.partyScan = true;
    const t = String(d.text).toLowerCase();
    let hit = !!sur && (t.includes(sur) || t.includes('the leader') || t.includes('my leader')) && AGAINST.some((w) => t.includes(w));
    if (!hit && p.party === party) { try { hit = mentionsAgainstLeader(state, world, d.text); } catch { hit = false; } }
    const rivals = partyIds(state, { includeOther: false }).filter((k) => k !== party).flatMap((k) => [partyNick(state, k), partyAdj(state, k)]).map((x) => String(x).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const helped = rivals.length && new RegExp(`(i (will |shall )?(endorse|support|vote for|back|campaign for)|vote for|elect a|deserves? (your|our) (vote|support))[^.]{0,50}(${rivals.join('|')})`).test(t);
    if (helped) noteOffence(state, world, 'helped_other', { text: `endorsed another party in ${String(d.kind).replace(/_/g, ' ')}: "${truncWords(String(d.text).replace(/\s+/g, ' '), 14)}"` });
    if (hit) { noteOffence(state, world, 'attack_leader', { text: `attacked the leader in ${String(d.kind).replace(/_/g, ' ')}: "${truncWords(String(d.text).replace(/\s+/g, ' '), 14)}"` }); continue; }
    if (/\b(my|our) (own )?(party|government|caucus)\b/.test(t) && ATTACK.some((w) => t.includes(w)) || names.some((n) => ATTACK.some((w) => new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^.]{0,60}${w}|${w}[^.]{0,60}${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t)))) {
      noteOffence(state, world, 'off_line', { text: `spoke against the party in ${String(d.kind).replace(/_/g, ' ')}: "${truncWords(String(d.text).replace(/\s+/g, ' '), 14)}"` });
    }
  }
}

// ------------------------------------------------------------------------------------------------ the escalation
function slip(state, from, subject, text, id) {
  if (!from || state.inbox.slips.some((x) => x.id === id)) return;
  state.inbox.slips.push({ id, from, week: state.week, subject, text, options: ['R-call', 'R-noted'], lapseWeek: state.week + 3, kind: 'party', answered: false });
}
/** An offence said to the member: "you voted against the whip", or a clause of its own ("your standing with the whip is below the danger line"). */
export const youDid = (o, fallback = 'have been going your own way') => (o ? o.line || `you ${o.text}` : `you ${fallback}`);
const cap1s = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
const chargeList = (m, n = 4) => m.offences.slice(-n).map((o) => `${youDid(o)} (${o.week === undefined ? '' : `week ${o.week}`})`.replace(' ()', ''));

/**
 * The weekly step (continuity calls it at Resolve, after the House has voted and the week's writing has been read):
 * heat cools when nothing new was done; each line crossed brings the next stage, never more than one stage a week.
 * Returns news lines.
 */
export function tickDiscipline(state, world) {
  if (!hasParty(state)) return [];
  const m = mem(state), p = state.player, out = [];
  const st = statusOf(state);
  // a suspension runs its course (or lifts when the cloud does)
  if (st === 'suspended') { scanDocs(state, world); return tickSuspension(state, world); }
  if (st !== 'member') return out;
  const party = p.party, R = roomOf(state), officer = officerOf(state, world, party);
  const rng = rngFor(state, 'discipline', state.week);
  scanDocs(state, world);
  // a scandal that has put a member under a cloud: the whip withdraws the whip until it lifts (menaces.js sets the flag)
  if (p.outOfCaucus && caucusPos(state) && !m.case) {
    noteOffence(state, world, 'scandal', { text: 'is under a cloud the caucus will not sit beside' });
    suspend(state, world, { weeks: null, why: 'scandal', until: 'the cloud over your name lifts (bring Rumour below 5)' });
    return [`${p.name} is suspended from the ${partyAdj(state, party)} caucus until the allegations are answered.`];
  }
  // standing below the danger line is itself a ground (the line is on the Party page)
  // (once for each spell below the line, not every week of it: the file records the fall, conduct records the rest)
  const low = caucusPos(state) && ((p.meters.whip ?? 0) <= LINES.whipDanger || (p.meters.caucus ?? 50) <= LINES.caucusDanger);
  if (!low) m.lowStreak = null;
  else if (m.lowStreak == null) {
    m.lowStreak = state.week; m.lowWeek = state.week;
    const whipLow = (p.meters.whip ?? 0) <= LINES.whipDanger;
    noteOffence(state, world, 'low_standing', { text: whipLow ? 'fell below the danger line with the whip' : 'fell below the danger line in caucus', line: whipLow ? 'your standing with the whip is below the danger line' : 'your standing in caucus is below the danger line' });
  }
  // a warning nobody has answered: the aides answer it under the standing instructions (at once while the member is
  // away on a fast-forward; otherwise on the last day the slip allows)
  aidesAnswerWarning(state, world);
  // cooling: a quiet week takes heat off the file
  if ((m.lastOffenceWeek || -9) < state.week && !m.case) m.heat = Math.max(0, m.heat - LINES.decay);
  if (m.stage > 0 && m.stage < 3 && m.heat < 12 && state.week - (m.stageWeek || 0) >= 8) { m.stage = 0; m.warnings.push({ week: state.week, level: 'closed', text: `${R.officer === 'the whip' ? 'The whip' : 'The party'} has closed the file: a clean sheet.` }); }
  if (m.case && !m.case.decided) return out; // a hearing is called: nothing moves until it is held
  const oname = nameOf(state, world, officer) || R.officer;
  if (m.stage === 0 && m.heat >= LINES.private) {
    m.stage = 1; m.stageWeek = state.week;
    const text = pk(rng, [
      `A private word, and it stays private if this stops. I have a note here that ${youDid(m.offences.slice(-1)[0])}. Members are allowed a conscience; they are not allowed a habit. Come and see me before the next vote.`,
      `Nobody else has heard this from me yet. ${cap1s(youDid(m.offences.slice(-1)[0], 'are off the line'))}, and colleagues have noticed. I would rather fix it over coffee than in caucus. Call me back.`,
    ]);
    m.warnings.push({ week: state.week, level: 'private', from: officer, text, answered: null });
    slip(state, officer, 'a private warning', text, `s_party_private_${state.week}`);
    logLive(state, { kind: 'party', private: true, what: `was warned privately by ${oname}, ${R.officer} of the ${partyAdj(state, party)} party, after the member ${m.offences.slice(-1)[0]?.text || 'broke ranks'}` });
  } else if (m.stage === 1 && m.heat >= LINES.formal && (m.stageWeek || 0) < state.week) {
    m.stage = 2; m.stageWeek = state.week;
    const text = `This is a formal warning, in writing, copied to the leader's office. The file records that ${chargeList(m, 3).join('; that ')}. A further breach will be put before ${R.body}. You may answer this letter, and you would be wise to.`;
    m.warnings.push({ week: state.week, level: 'formal', from: officer, text, answered: null });
    slip(state, officer, 'a formal warning, in writing', text, `s_party_formal_${state.week}`);
    out.push(`${oname} has given ${p.name} a formal warning: the ${partyNick(state, party)} say the next breach goes to ${R.body}.`);
    logLive(state, { kind: 'party', what: `was given a formal written warning by the ${partyAdj(state, party)} ${R.officer.replace(/^the /, '')}`, how: `The file: ${m.offences.slice(-3).map((o) => o.text).join('; ')}.` });
  } else if (m.stage === 2 && m.heat >= LINES.hearing && (m.stageWeek || 0) < state.week) {
    m.stage = 3; m.stageWeek = state.week;
    openCase(state, world);
    out.push(`The ${partyNick(state, party)} have called ${p.name} before ${R.body}: a ${R.hearing} is set for ${m.case.hearingWeek === state.week + 1 ? 'next week' : 'the week after next'}.`);
  }
  return out;
}

function openCase(state, world) {
  const m = mem(state), p = state.player, party = p.party, R = roomOf(state);
  const officer = officerOf(state, world, party), leader = leaderNow(state, party);
  m.case = { id: `case_${state.week}`, party, calledWeek: state.week, hearingWeek: state.week + 2, charges: m.offences.slice(-6).map((o) => ({ ...o })), heatAtCall: m.heat, turns: [], friends: [], score: 0, adjourned: 0, decided: null };
  const text = `You are called before ${R.body} in two weeks. The charges are on the file: ${chargeList(m, 4).join('; ')}. You may answer them yourself, bring colleagues to speak for you, and offer an undertaking. ${leader && leader !== officer ? `${nameOf(state, world, leader)} will be in the chair's ear and will have the last word.` : ''}`;
  m.warnings.push({ week: state.week, level: 'hearing', from: officer, text });
  slip(state, officer, `you are called to a ${R.hearing}`, text, `s_party_hearing_${state.week}`);
  hold(state, { id: 'hearing', text: `Your ${R.hearing} before ${R.body}.`, href: '#party/hearing' });
  logLive(state, { kind: 'party', what: `was called to a ${R.hearing} before ${R.body} of the ${partyAdj(state, party)} party`, how: `The charges: ${m.offences.slice(-4).map((o) => o.text).join('; ')}.` });
  tell(state, { id: 'party-hearing-called', title: `${p.name} is called to account by the ${partyNick(state, party)}`, outcome: `The ${partyAdj(state, party)} party has called ${p.name} to a ${R.hearing}`, paras: [
    `${p.name} has been summoned to a ${R.hearing} before ${R.body}, the last step before a member is suspended or put out.`,
    `The complaints, as members describe them: the member ${m.offences.slice(-3).map((o) => o.text).join('; ')}.`,
    holdsSeat(state) ? `${arithmeticLine(state, world, null)} A caucus that counts its seats before it counts its grievances may find this one expensive.` : null,
  ] });
}

// ------------------------------------------------------------------------------------------------ answering a warning
const ANSWERS = {
  apologise: { label: 'Apologise and promise to hold the line', preview: 'Takes most of the heat off the file and pleases the whip. Colleagues who liked your independence like you a little less.' },
  explain: { label: 'Explain yourself, in your own words', preview: 'Write why you did it. A good reason cools the file and costs you nothing; a poor one changes nothing.' },
  defy: { label: 'Tell the whip you would do it again', preview: 'The file stays hot and gets a little hotter. The Gallery hears of it, and so does the riding.' },
};
/** Answer the latest warning (once). act: apologise | explain | defy; text: for 'explain'. */
export function answerWarning(state, world, act, text = '') {
  const m = mem(state), p = state.player;
  if (statusOf(state) !== 'member') return { ok: false, error: 'You are not under a party\'s discipline.' };
  const w = m.warnings.slice().reverse().find((x) => ['private', 'formal'].includes(x.level));
  if (!w) return { ok: false, error: 'No warning to answer.' };
  if (w.answered) return { ok: false, error: 'You have answered that warning. Words will not move it further; conduct will.' };
  if (!ANSWERS[act]) return { ok: false, error: 'Not one of the answers.' };
  const officer = officerOf(state, world), on = nameOf(state, world, officer) || 'the whip';
  const fx = [];
  const d = (path, amount, why) => { const a = applyDelta(state, { path, amount, reason: why, kind: 'event' }); if (a) fx.push({ path, amount: round(a, 1) }); };
  let out;
  if (act === 'apologise') {
    m.heat = Math.max(0, m.heat - (w.level === 'formal' ? 16 : 14));
    if (caucusPos(state)) d('whip', 6, 'Apologised to the whip');
    d('profile', -0.5, 'Backed down');
    if (officer) addMemory(state, world, officer, { what: 'took the warning and apologised', effect: 6, salience: 3, tags: ['party'] }, { spread: false });
    out = `${on} takes the apology and says the file will show it. "That is the end of it, if it is the end of it."`;
  } else if (act === 'explain') {
    const read = readStatement(state, world, text, { about: p.party, wants: 'defence' });
    const cool = Math.round((read.q - 0.35) * 30);
    m.heat = clamp(m.heat - cool, 0, 140);
    if (officer) addMemory(state, world, officer, { what: read.q >= 0.55 ? 'gave a reason the whip could repeat to the leader' : 'gave an explanation that explained little', effect: read.q >= 0.55 ? 4 : -2, salience: 3, tags: ['party'] }, { spread: false });
    out = `${on} reads it twice. ${read.q >= 0.55 ? 'It is a reason a whip can repeat upstairs, and the file cools.' : read.q >= 0.4 ? 'It is noted, and changes little.' : 'It reads as an excuse, and the file is no cooler for it.'} ${read.notes[0] || ''}`;
    w.read = read;
  } else {
    m.heat = clamp(m.heat + 6, 0, 140);
    d('profile', 1.5, 'Stood up to the whip');
    if (!p.ridingDeferred) d('local', 1, 'Stood up to the party');
    if (caucusPos(state)) d('whip', -6, 'Defied the whip');
    if (officer) addMemory(state, world, officer, { what: 'was told you would do it again', effect: -8, salience: 4, tags: ['party'] }, { spread: false });
    out = `${on} closes the folder. "Then we will be talking again, and not in my office." By evening two reporters have the story of the member who would not be told.`;
  }
  w.answered = act;
  logLive(state, { kind: 'party', what: `answered the ${w.level} warning from the ${partyAdj(state, p.party)} whip by ${act === 'apologise' ? 'apologising' : act === 'explain' ? 'explaining in writing' : 'refusing to back down'}`, quote: act === 'explain' ? text : null });
  return { ok: true, text: out, effects: fx, heat: Math.round(m.heat) };
}

// ------------------------------------------------------------------------------------------------ the aides answer
const AIDE_EXPLAIN = (P) => `${P} has asked me to answer your letter while ${P === 'The member' ? 'the member is' : 'they are'} away from the office. ${P} takes the whip's concerns seriously, will be in the House for the divisions when it sits, and will hold the party line on the votes that matter to the government's business. ${P} would welcome a word with you on return to Ottawa.`;
/**
 * A warning from the whip that the member has not answered: the staff answer it in the member's name under the
 * standing instructions for the party (aides.js): warm or brief, an apology and an undertaking to hold the line;
 * decline, a civil explanation; hold, nothing (it waits for the member). While the member is away on a fast-forward
 * they answer at once; otherwise on the last day the whip's slip allows. Returns the answer, or null.
 */
export function aidesAnswerWarning(state, world) {
  if (statusOf(state) !== 'member' || !caucusPos(state)) return null;
  const m = mem(state), p = state.player;
  const w = m.warnings.slice().reverse().find((x) => ['private', 'formal'].includes(x.level));
  if (!w || w.answered) return null;
  const slip = (state.inbox.slips || []).find((x) => x.id === `s_party_${w.level}_${w.week}`);
  if (slip?.answered) return null;
  const away = !!p.office?.away?.open;
  const due = away || state.week >= (slip?.lapseWeek ?? w.week + 3);
  if (!due || w.week === state.week) return null;
  const mode = instructionsOf(state).classes.party;
  if (!mode || mode === 'hold') return null;
  const team = aideTeam(state, world), aide = team.desk || team.home;
  const act = mode === 'decline' ? 'explain' : 'apologise';
  const r = answerWarning(state, world, act, act === 'explain' ? AIDE_EXPLAIN(p.name || 'The member') : '');
  if (!r.ok) return null;
  w.byAide = { name: aide?.name || 'your office', title: aide?.title || null, week: state.week, act };
  if (slip) { slip.answered = 'R-noted'; slip.answeredWeek = state.week; slip.aide = { name: aide?.name || null, filed: true, week: state.week, discipline: true }; }
  const note = `${aide?.name || 'Your office'}${aide?.title ? `, your ${aide.title},` : ''} answered the whip's ${w.level} warning in your name${act === 'apologise' ? ': an apology, and an undertaking to hold the line' : ': a civil explanation'}, on your standing instructions for the party.`;
  (state.inbox.slips ||= []).push({ id: `s_party_aide_${state.week}`, from: p.staff?.la || null, week: state.week, subject: 'Answered the whip for you', text: note, options: ['R-noted'], kind: 'note', answered: false, lapseWeek: state.week + 3 });
  state.log.push({ week: state.week, type: 'aide_answered_whip', level: w.level, act });
  return { ...r, by: aide?.name || null, act };
}

// ------------------------------------------------------------------------------------------------ the hearing (a live scene)
const HEARING_ACTS = {
  apologise: { label: 'Apologise to the room', preview: 'Plain contrition. It always helps; it helps most the first time, and it is on the record afterwards.' },
  defend: { label: 'Defend yourself, in your own words', preview: 'Answer the charges in writing. The room reads it as carefully as the press would: speak to the charges, to the riding, and to what you will do next.' },
  rally: { label: 'Call a colleague to speak for you', preview: 'A named member rises for you. A respected friend moves the room; it costs you a favour owed.' },
  bargain: { label: 'Offer an undertaking', preview: 'Bind yourself for twelve weeks: every whipped vote, and silence on the leader. It buys leniency; breaking it is itself a ground for expulsion.' },
  walk: { label: 'Walk out and leave the party first', preview: 'You resign before they can decide. You sit as an independent by your own choice, not theirs, and say so on the steps.' },
};
/** The people in the room and where each leans, in words. */
function panel(state, world, c) {
  const p = state.player, party = c.party;
  const leader = leaderNow(state, party), officer = officerOf(state, world, party);
  const voices = caucusPos(state) ? voicesIn(state, world, party, 6) : [];
  const lean = (rg) => (rg >= 25 ? 'for you' : rg >= 0 ? 'undecided' : 'against you');
  const rows = [];
  if (leader && leader !== p.id) rows.push({ id: leader, name: nameOf(state, world, leader), role: 'the leader', lean: lean(regard(state, world, leader) + ((p.meters.leader?.loyalty ?? 50) - 50) / 2) });
  if (officer && officer !== leader) rows.push({ id: officer, name: nameOf(state, world, officer), role: roomOf(state).officer, lean: lean(regard(state, world, officer) + (p.meters.whip ?? 0) / 4) });
  for (const v of voices) rows.push({ id: v.id, name: v.name, role: 'a colleague', lean: lean(v.regard + (c.friends.includes(v.id) ? 30 : 0)), spoke: c.friends.includes(v.id) });
  return rows;
}
/** What the room will weigh, as the player may know it. */
function weigh(state, world, c) {
  const p = state.player, m = mem(state);
  const worth = seatWorth(state, world, c.party) + (p.meters.profile || 0) / 8 + (holdsSeat(state) && !p.ridingDeferred ? (p.meters.local - 50) / 6 : 0);
  const standing = ((p.meters.leader?.loyalty ?? 50) - 50) / 4 + ((p.meters.caucus ?? 50) - 50) / 4 + (p.meters.whip ?? 0) / 8;
  const gravity = Math.max(c.heatAtCall || 0, m.heat);
  return { gravity: round(gravity, 1), worth: round(worth, 1), standing: round(standing, 1), room: round(c.score || 0, 1), total: round(gravity - worth - standing - (c.score || 0), 1) };
}
export function hearingScene(state, world) {
  if (!hasParty(state)) return null;
  const m = mem(state), c = m.case, p = state.player;
  if (!c) return null;
  const R = roomOf(state);
  const W = weigh(state, world, c);
  const left = c.hearingWeek - state.week;
  const friends = caucusPos(state) ? voicesIn(state, world, c.party, 8).filter((v) => v.regard >= 15 && !c.friends.includes(v.id)).slice(0, 4) : [];
  const used = new Set(c.turns.map((t) => t.act));
  const acts = Object.entries(HEARING_ACTS).filter(([id]) => (id === 'rally' ? friends.length > 0 : id === 'walk' ? true : !used.has(id))).map(([id, a]) => ({ id, ...a }));
  const A = arithmetic(state);
  return {
    kind: c.decided ? 'decided' : left > 0 ? 'called' : 'live', party: c.party, partyName: partyAdj(state, c.party), room: R, hearingWeek: c.hearingWeek, weeksLeft: Math.max(0, left), adjourned: c.adjourned,
    charges: c.charges.map((o) => ({ week: o.week, text: o.text })), panel: panel(state, world, c), turns: c.turns.slice(), turnsLeft: Math.max(0, 3 - c.turns.filter((t) => t.act !== 'walk').length),
    actions: acts, friends: friends.map((f) => ({ id: f.id, name: f.name, regard: f.regard >= 40 ? 'a friend' : 'well disposed' })),
    weighs: [
      { label: 'The record against you', word: W.gravity >= 95 ? 'grave' : W.gravity >= 75 ? 'serious' : 'thin', note: `${num(Math.min(12, c.charges.length))} matter${c.charges.length === 1 ? '' : 's'} on the file.` },
      { label: 'What you are worth to the party', word: W.worth >= 22 ? 'a great deal' : W.worth >= 12 ? 'something' : 'little', note: holdsSeat(state) ? (A.minority ? `In this Parliament every seat is counted: the government has ${A.govSeats} and needs ${A.majority}.` : 'A seat is a seat, and a by-election is a risk.') : 'You hold no seat for them to lose.' },
      { label: 'Your standing with the leader, the whip and colleagues', word: W.standing >= 6 ? 'good' : W.standing >= -6 ? 'middling' : 'poor', note: 'Loyalty to the leader, the whip\'s book and your friends in the room.' },
      { label: 'What has been said in the room', word: W.room >= 14 ? 'it has gone your way' : W.room >= 4 ? 'it has helped a little' : W.room <= -4 ? 'it has hurt you' : 'nothing yet', note: `${c.turns.length} of 3 turns taken.` },
    ],
    outlook: W.total < LINES.clearedBelow - 4 ? 'The room leans to clearing you.' : W.total < LINES.expelledFrom - 4 ? 'The room leans to a suspension.' : 'The room leans to putting you out.',
    result: c.decided || null, canDecide: left <= 0 && !c.decided, undertaking: m.undertaking || null,
    name: p.name,
  };
}
/** The player's part in the hearing. act: a HEARING_ACTS id, or 'decide' to ask for the decision. */
export function hearingAct(state, world, act, arg = null) {
  const m = mem(state), c = m.case, p = state.player;
  if (!c || c.decided) return { ok: false, error: 'No hearing is waiting for you.' };
  if (act === 'walk') {
    const r = becomeIndependent(state, world, { how: 'walked', reason: 'principle', text: arg || '', read: readStatement(state, world, arg || '', { about: c.party }) });
    release(state, 'hearing');
    return { ...r, walked: true, text: `You stand before the chair can finish, say that you will save them the vote, and walk out past the reporters waiting in the corridor. ${r.text}` };
  }
  if (c.hearingWeek > state.week) return { ok: false, error: `The hearing is ${c.hearingWeek - state.week === 1 ? 'next week' : `in ${c.hearingWeek - state.week} weeks`}. Use the time: mend things with the people who will be in the room.` };
  if (act === 'decide') return decideCase(state, world);
  if (!HEARING_ACTS[act]) return { ok: false, error: 'Not possible in the room.' };
  if (c.turns.filter((t) => t.act !== 'walk').length >= 3) return { ok: false, error: 'You have had your three turns. Ask for the decision.' };
  if (act !== 'rally' && c.turns.some((t) => t.act === act)) return { ok: false, error: 'You have done that once; the room will not hear it twice.' };
  const rng = rngFor(state, 'hearing', c.id, c.turns.length);
  const R = roomOf(state);
  let delta = 0, text = '';
  if (act === 'apologise') {
    delta = 12 - (c.turns.some((t) => t.act === 'defend' && t.delta < 0) ? 3 : 0);
    text = pk(rng, [`You say it without notes: you were wrong to do it the way you did it, and the room is owed better. Nobody applauds an apology in ${R.body}, but the pens stop moving.`, `You apologise, to the room and by name to the whip. Someone at the back says "hear, hear" quietly, which in this room is a great deal.`]);
  } else if (act === 'defend') {
    const read = readStatement(state, world, arg || '', { about: c.party, wants: 'defence' });
    const answers = c.charges.some((o) => String(arg || '').toLowerCase().includes(String(o.text).toLowerCase().split(' ').find((w) => w.length > 6) || '~'));
    delta = Math.round((read.q - 0.4) * 34) + (answers ? 3 : 0) - (read.attack ? 8 : 0);
    text = `${read.words ? `You speak for yourself. ${read.q >= 0.6 ? 'It is heard in silence, and two members who came in against you are looking at the table.' : read.q >= 0.42 ? 'It is heard politely.' : 'It does not land: the room hears a grievance where it wanted an answer.'}` : 'You stand and say you have nothing to add to the record. The room takes that as it sounds.'} ${read.notes.slice(0, 2).join(' ')}${read.attack ? ' Going after the leader in the leader\'s own caucus room costs you the undecided.' : ''}`;
    c.defence = { quote: read.words ? truncWords(String(arg).replace(/\s+/g, ' ').trim(), 50) : null, q: read.q };
  } else if (act === 'rally') {
    const friends = voicesIn(state, world, c.party, 8).filter((v) => v.regard >= 15 && !c.friends.includes(v.id));
    const f = friends.find((x) => x.id === arg) || friends[0];
    if (!f) return { ok: false, error: 'Nobody in the room will rise for you. Friends are made before the hearing.' };
    const weight = (card(state, world, f.id)?.stats?.profile || 30) / 12 + f.regard / 12;
    delta = Math.round(clamp(3 + weight + rng.normal(0, 1.5), 2, 12));
    c.friends.push(f.id);
    const rel = dyn(state, f.id).rel; rel.owedByPlayer = (rel.owedByPlayer || 0) + 1;
    text = pk(rng, [`${f.name} rises. "I have sat beside this member through worse weeks than this one. Put ${p.gender === 'f' ? 'her' : p.gender === 'm' ? 'him' : 'the member'} out and you can explain it in my riding as well." It moves the room, and you owe ${f.name.split(' ')[0]} for it.`, `${f.name} asks for the floor and gets it. The speech is four sentences long and the last is "we are not so many that we can spare one." You owe ${f.name.split(' ')[0]} a favour.`]);
  } else if (act === 'bargain') {
    delta = 10;
    m.undertaking = { week: state.week, until: state.week + 12, text: 'every whipped vote for twelve weeks, and no public word against the leader' };
    text = `You offer the chair an undertaking, in writing: every whipped vote for twelve weeks, and not a public word against the leader. ${nameOf(state, world, leaderNow(state, c.party)) || 'The leader'} reads it and passes it down the table. It is on the file now, and it binds you whatever they decide.`;
  }
  c.score = round((c.score || 0) + delta, 1);
  c.turns.push({ act, delta, text, who: act === 'rally' ? c.friends[c.friends.length - 1] : null });
  logLive(state, { kind: 'party', private: true, what: `at the ${R.hearing}, ${{ apologise: 'apologised to the room', defend: 'defended the record in their own words', rally: `had ${nameOf(state, world, c.friends[c.friends.length - 1])} speak for them`, bargain: 'offered a written undertaking to hold the line' }[act]}`, quote: act === 'defend' ? arg : null });
  return { ok: true, text, delta, turnsLeft: Math.max(0, 3 - c.turns.length) };
}
/** The room decides (asked for by the player once the hearing is live). */
function decideCase(state, world) {
  const m = mem(state), c = m.case, p = state.player, R = roomOf(state);
  const rng = rngFor(state, 'hearing-decision', c.id);
  const W = weigh(state, world, c);
  const total = W.total + rng.normal(0, 3);
  const rows = panel(state, world, c);
  const leader = nameOf(state, world, leaderNow(state, c.party)) || 'the leader';
  const outcome = total < LINES.clearedBelow ? 'cleared' : total < LINES.expelledFrom ? 'suspended' : 'expelled';
  const forMe = rows.filter((x) => x.lean === 'for you').map((x) => x.name), against = rows.filter((x) => x.lean === 'against you').map((x) => x.name);
  const reasons = [
    W.gravity >= 95 ? 'the record was too grave to pass over' : W.gravity >= 75 ? 'the record was serious' : 'the record was thinner than the whip made it sound',
    W.worth >= 22 ? `the party cannot spare ${holdsSeat(state) ? 'the seat' : 'you'}` : W.worth < 12 ? 'the party did not think it was losing much' : null,
    W.room >= 14 ? 'what was said in the room told in your favour' : W.room <= -4 ? 'what you said in the room told against you' : c.turns.length === 0 ? 'you said nothing for yourself' : null,
    W.standing <= -6 ? 'you had few friends at the table' : W.standing >= 6 ? 'you had friends at the table' : null,
  ].filter(Boolean);
  c.decided = { week: state.week, outcome, reasons, for: forMe.slice(0, 4), against: against.slice(0, 4) };
  release(state, 'hearing');
  m.stage = 0; m.stageWeek = state.week;
  let text, res = null;
  if (outcome === 'cleared') {
    m.heat = Math.min(m.heat, 20); m.offences = m.offences.slice(-2);
    applyDelta(state, { path: 'stress', amount: -4, reason: 'Cleared by the hearing', kind: 'event' });
    if (caucusPos(state)) applyDelta(state, { path: 'caucus', amount: 3, reason: 'Came through the hearing', kind: 'event' });
    text = `${R.chair === 'the caucus chair' ? 'The caucus chair' : cap(R.chair)} reads the decision: the matter is closed and nothing further will be done. ${leader} shakes your hand on the way out, for the benefit of the room. The reasons, as they reach you afterwards: ${reasons.join('; ')}.`;
    tell(state, { id: 'party-cleared', title: `${p.name} is cleared by the ${partyNick(state, c.party)}`, outcome: `A ${partyAdj(state, c.party)} ${R.hearing} has cleared ${p.name}`, paras: [`${p.name} came out of a ${R.hearing} this week still a ${partyNick(state, c.party).replace(/s$/, '')} in good standing. The party says the matter is closed.`, c.defence?.quote ? `Members who were in the room say the turning point was the member's own defence: "${c.defence.quote}"` : c.friends.length ? `${nameOf(state, world, c.friends[0])} spoke for the member, and is said to have carried two of the undecided.` : null, `The reasons given privately: ${reasons.join('; ')}.`] });
  } else if (outcome === 'suspended') {
    const weeks = clamp(Math.round(4 + (total - LINES.clearedBelow) / 3), 4, 12);
    res = suspend(state, world, { weeks, why: 'hearing', until: `${num(weeks)} weeks without a fresh breach` });
    text = `The decision is a suspension from ${R.body} for ${num(weeks)} weeks. You keep your party card${posOf(state) === 'candidate' ? '; your nomination is on hold' : ''}; you lose the rooms, the whip and the party's question slots until it is lifted. ${holdsSeat(state) ? res.line : ''} The reasons: ${reasons.join('; ')}. The way back is on your Party page.`;
  } else {
    const grounds = c.charges.slice(-3).map((o) => o.text);
    res = becomeIndependent(state, world, { how: 'expelled', reason: 'quiet', text: c.defence?.quote || '', grounds });
    text = `The decision is expulsion. ${cap(R.chair)} reads it in one sentence and nobody looks at you while it is read. ${against.length ? `${against.slice(0, 2).join(' and ')} spoke for it. ` : ''}${forMe.length ? `${forMe.slice(0, 2).join(' and ')} voted against and will say so. ` : ''}The reasons: ${reasons.join('; ')}. ${res.text}`;
  }
  state.log.push({ week: state.week, type: 'hearing', outcome });
  logLive(state, { kind: 'party', what: `came out of the ${R.hearing}: ${outcome}`, how: `The reasons: ${reasons.join('; ')}.` });
  return { ok: true, outcome, text, reasons, for: forMe, against };
}
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

/** A hearing the player did not come to is adjourned, never decided in their absence (continuity calls this weekly). */
export function tickHearing(state, world) {
  const m = mem(state), c = m.case;
  if (!c || c.decided || c.closed || statusOf(state) === 'independent') return [];
  if (state.week < c.hearingWeek) return [];
  // the week of the hearing has ended without a decision asked for: the chair adjourns
  c.adjourned = (c.adjourned || 0) + 1;
  c.hearingWeek = state.week + 1;
  noteOffence(state, world, 'missed_hearing', {});
  if (c.adjourned >= 2 && statusOf(state) === 'member') {
    suspend(state, world, { weeks: null, why: 'pending', until: 'you come to the hearing' });
    return [`${state.player.name} has twice failed to appear before ${roomOf(state).body}; the ${partyNick(state, c.party)} have withdrawn the whip until the hearing is held.`];
  }
  return [];
}

// ------------------------------------------------------------------------------------------------ suspension: the middle state
/** Suspend the player from caucus: outside the rooms and the whip, the card kept, a stated way back. */
export function suspend(state, world, { weeks = 6, why = 'hearing', until = '' } = {}) {
  const m = mem(state), p = state.player;
  const party = cardParty(state);
  if (!party || m.status !== 'member') return { ok: false };
  m.status = 'suspended'; m.home = party; m.since = state.week;
  m.suspension = { party, week: state.week, weeks, until: weeks ? state.week + weeks : null, why, way: until, asked: null };
  m.history.push({ week: state.week, date: state.date, party, how: 'suspended', reason: why });
  p.party = IND;
  m.heat = Math.min(m.heat, 40);
  const posts = (p.posts || []).length;
  p.posts = []; if (p.house) p.house.committee = null;
  if (posOf(state) === 'candidate' && p.contest) p.contest = { ...p.contest, onHold: true };
  const ar = refreshArithmetic(state, world);
  const line = arithmeticLine(state, world, ar.before);
  if (caucusPos(state)) applyDelta(state, { path: 'caucus', amount: -6, reason: 'Suspended from caucus', kind: 'event', noCurve: true });
  applyDelta(state, { path: 'stress', amount: 7, reason: 'Suspended from caucus', kind: 'event' });
  applyDelta(state, { path: 'profile', amount: 4, reason: 'Suspended from caucus: in the news', kind: 'event', noCurve: true });
  const R = roomOf(state);
  tell(state, { id: 'party-suspended', title: `${p.name} is ${why === 'scandal' ? 'suspended from the ' + partyAdj(state, party) + ' caucus under a cloud' : 'suspended by the ' + partyNick(state, party)}`, outcome: `${p.name} has been ${R.hold.replace(/^suspended/, 'suspended').replace(/^nomination put on hold/, 'suspended as a candidate')} by the ${partyAdj(state, party)} party${weeks ? ` for ${num(weeks)} weeks` : ''}`, paras: [
    why === 'scandal' ? `The ${partyAdj(state, party)} whip withdrew the whip from ${p.name} this week "until the questions hanging over the member are answered".` : why === 'pending' ? `${p.name} is outside the ${partyAdj(state, party)} caucus until a hearing the member has twice not attended can be held.` : `${p.name} was ${R.hold} this week${weeks ? ` for ${num(weeks)} weeks` : ''} after a ${R.hearing}: not out of the party, but out of its rooms.`,
    holdsSeat(state) ? `For the length of the suspension the member sits apart and votes as ${p.gender === 'f' ? 'she' : p.gender === 'm' ? 'he' : 'the member'} likes. ${line}` : null,
    posts ? 'The posts the member held in the party\'s gift are vacant.' : null,
    `The way back, according to the whip's office: ${until}.`,
  ] });
  state.log.push({ week: state.week, type: 'suspended', party, why });
  logLive(state, { kind: 'party', what: `was suspended from the ${partyAdj(state, party)} caucus${weeks ? ` for ${num(weeks)} weeks` : ''}`, how: `The way back: ${until}.` });
  return { ok: true, line, weeks };
}
/** What stands between a suspended member and the caucus room: [{text, met}]. */
export function wayBack(state, world) {
  const m = mem(state), s = m.suspension, p = state.player;
  if (!s) return [];
  const rows = [];
  if (s.why === 'scandal') rows.push({ text: 'The cloud over your name has lifted (Rumour below 5).', met: !p.outOfCaucus });
  else if (s.why === 'pending') rows.push({ text: 'Come to the hearing and let it be decided.', met: false });
  else if (state.flags?.campaign) rows.push({ text: 'An election has been called: the party wants every candidate the leader can sign, and waives the rest of the term.', met: true });
  else rows.push({ text: `Serve the suspension: ${s.until > state.week ? `${num(s.until - state.week)} more week${s.until - state.week === 1 ? '' : 's'}` : 'served'}.`, met: s.until <= state.week });
  rows.push({ text: 'No fresh breach while outside (voting with another party\'s whip on confidence, attacking the leader, talking to another party).', met: !(m.offences || []).some((o) => o.week > s.week && o.kind !== 'missed_hearing') });
  if (m.undertaking) rows.push({ text: `Keep the undertaking you gave: ${m.undertaking.text}.`, met: !m.undertaking.broken });
  return rows;
}
/** Ask the whip to lift the suspension (when the way back is walked), or take it up early with an apology. */
export function askReturn(state, world) {
  const m = mem(state), s = m.suspension, p = state.player;
  if (statusOf(state) !== 'suspended' || !s) return { ok: false, error: 'You are not suspended.' };
  if (s.why === 'pending') return { ok: false, error: 'The whip is waiting for you at the hearing. Go to it.' };
  const rows = wayBack(state, world);
  if (!rows.every((r) => r.met)) return { ok: false, error: `Not yet: ${rows.find((r) => !r.met).text}` };
  return reinstate(state, world, { asked: true });
}
function reinstate(state, world, { asked = false } = {}) {
  const m = mem(state), p = state.player, party = m.home;
  if (!party || !state.parties[party] || ['defunct', 'merged'].includes(state.parties[party].status)) { m.status = 'independent'; m.suspension = null; return { ok: false, error: 'The party you were suspended from no longer exists. You sit as an independent.' }; }
  p.party = party; m.status = 'member'; m.suspension = null; m.home = null; m.since = state.week;
  m.history.push({ week: state.week, date: state.date, party, how: 'reinstated' });
  m.heat = Math.min(m.heat, 20); m.stage = 0; if (m.case) m.case.closed = true;
  if (p.contest?.onHold) delete p.contest.onHold;
  settleCaucus(state, world);   // back under the party's whip
  const ar = refreshArithmetic(state, world);
  const line = arithmeticLine(state, world, ar.before);
  if (caucusPos(state)) applyDelta(state, { path: 'whip', amount: 5 - (p.meters.whip || 0), reason: 'Back under the whip', kind: 'event', noCurve: true });
  tell(state, { id: 'party-reinstated', title: `${p.name} is back in the ${partyAdj(state, party)} caucus`, outcome: `The ${partyNick(state, party)} have lifted ${p.name}'s suspension`, paras: [`${p.name} walked back into the ${partyAdj(state, party)} caucus room this week${asked ? ', having asked the whip to lift the suspension and been told that the time had been served' : ''}. ${holdsSeat(state) ? line : ''}`, 'Nobody made a speech. A chair had been left empty, and it was filled.'] });
  logLive(state, { kind: 'party', what: `was readmitted to the ${partyAdj(state, party)} caucus after a suspension`, how: holdsSeat(state) ? line : null });
  state.log.push({ week: state.week, type: 'reinstated', party });
  return { ok: true, text: `The whip lifts the suspension. You are back in the caucus room on Wednesday, and nobody mentions it. ${holdsSeat(state) ? line : ''}`, line };
}
function tickSuspension(state, world) {
  const m = mem(state), s = m.suspension, p = state.player;
  if (!s) { m.status = 'independent'; return []; }
  // a fresh breach while outside: a free vote is free, but an attack on the leader or talks with another party are noted
  if (s.why === 'scandal' && !p.outOfCaucus) { const r = reinstate(state, world); return r.ok ? [`The ${partyNick(state, s.party)} have restored the whip to ${p.name}.`] : []; }
  if (s.why === 'hearing' && s.until != null && (state.week >= s.until + 4 || state.flags?.campaign) && wayBack(state, world).every((r) => r.met)) {
    // the term is long served and the member never asked: the whip offers the way back (held for the player to take up)
    hold(state, { id: 'reinstate', text: 'Your suspension is served: the whip will have you back if you ask.', href: '#party' });
  }
  return [];
}

// ------------------------------------------------------------------------------------------------ what the player sees
export function disciplineView(state, world) {
  if (!hasParty(state)) return null;
  const m = mem(state), p = state.player, st = statusOf(state);
  const R = roomOf(state);
  const officer = st === 'member' ? officerOf(state, world) : null;
  const last = m.warnings.slice().reverse().find((x) => ['private', 'formal'].includes(x.level));
  const stage = m.case && !m.case.decided && !m.case.closed ? 3 : m.stage;
  return {
    status: st, stage, heat: Math.round(m.heat), lines: LINES, room: R, officer: officer ? { id: officer, name: nameOf(state, world, officer) } : null,
    stageWord: ['In good standing', 'Privately warned', 'Formally warned', 'Called to a hearing'][stage] || 'In good standing',
    next: stage === 0 ? `A private warning comes at ${LINES.private} on the whip's file.` : stage === 1 ? `A formal warning comes at ${LINES.formal}.` : stage === 2 ? `A ${R.hearing} is called at ${LINES.hearing}.` : `The ${R.hearing} decides.`,
    offences: m.offences.slice(-8).reverse().map((o) => ({ week: o.week, text: o.text, line: o.line || null, weight: o.w })),
    warnings: m.warnings.slice(-4).reverse().map((w) => ({ week: w.week, level: w.level, text: w.text, answered: w.answered || null, from: w.from ? nameOf(state, world, w.from) : null })),
    canAnswer: st === 'member' && !!last && !last.answered && !(m.case && !m.case.decided), answers: Object.entries(ANSWERS).map(([id, a]) => ({ id, ...a })),
    danger: caucusPos(state) && st === 'member' ? { whip: Math.round(p.meters.whip ?? 0), whipLine: LINES.whipDanger, caucus: Math.round(p.meters.caucus ?? 0), caucusLine: LINES.caucusDanger } : null,
    weights: Object.entries(OFFENCES).filter(([k]) => !['missed_hearing', 'broke_undertaking', 'low_standing', 'talks_other'].includes(k)).map(([, o]) => ({ say: o.say, w: o.w })),
    hearing: m.case && !m.case.closed ? { week: m.case.hearingWeek, decided: m.case.decided } : null,
    suspension: st === 'suspended' ? { ...m.suspension, partyName: partyAdj(state, m.suspension.party), rows: wayBack(state, world), canAsk: m.suspension.why !== 'pending' && wayBack(state, world).every((r) => r.met) } : null,
    undertaking: m.undertaking && m.undertaking.until >= state.week ? m.undertaking : null,
  };
}

// ------------------------------------------------------------------------------------------------ NPCs under the same rules
const npcSetParty = (state, id, to) => { if (state.generated?.[id]) state.generated[id].party = to; else dyn(state, id).party = to; };
/** How much trouble a member of a caucus is to its leader (0–100): their restlessness, their distance from the line. */
export function troubleOf(state, world, id) {
  const d = dyn(state, id), n = card(state, world, id), party = partyOf(state, world, id), P = state.parties[party];
  if (!n || !P) return 0;
  const dist = Object.keys(P.ideology || {}).reduce((s, k) => s + Math.abs((n.ideology?.[k] || 0) - (P.ideology[k] || 0)), 0) / Math.max(1, Object.keys(P.ideology || {}).length);
  return clamp(Math.round(dist * 0.9 + (d.restless || 0) + (d.rebel || 0) * 12 + (1 - (d.attendanceMult ?? 1)) * 60), 0, 100);
}
/**
 * Each quarter a party with a restless caucus disciplines its worst case by the same lines the player lives under:
 * a warning (no news), a suspension, or an expulsion (the member then sits as an independent). A case in the
 * player's own caucus, when the player is the leader, is never decided here: it waits for the player.
 */
export function npcDiscipline(state, world) {
  const out = [];
  if (quarterOf(state.week) === quarterOf(state.week - 1) || state.flags.campaign) return out;
  const m = mem(state);
  for (const k of partyIds(state, { includeOther: false })) {
    const P = state.parties[k];
    if (!P.leaderId) continue;
    const rng = rngFor(state, 'npc-discipline', k, state.week);
    const strain = Math.max(0, 62 - (P.cohesion ?? 64)) / 100 + (P.discontent || 0) / 250;
    if (!rng.chance(0.1 + strain)) continue;
    const cands = caucusOf(state, world, k).filter((id) => id !== P.leaderId).map((id) => ({ id, t: troubleOf(state, world, id) })).sort((a, b) => b.t - a.t || (a.id < b.id ? -1 : 1)).slice(0, 5);
    if (!cands.length) continue;
    const c = cands[rng.int(0, Math.min(2, cands.length - 1))];
    const d = dyn(state, c.id);
    d.rebel = (d.rebel || 0) + 1;
    const name = nameOf(state, world, c.id);
    if (state.parties[k].leaderId === state.player.id && statusOf(state) === 'member') {
      // the player leads this party: the whip brings the case to the leader, who hears it
      if (!m.npcCases.some((x) => x.npc === c.id && x.status === 'open')) { m.npcCases.push({ id: `nc_${c.id}_${state.week}`, npc: c.id, party: k, week: state.week, status: 'open', trouble: c.t, by: 'whip', why: pk(rng, ['voted against the whip twice this session', 'has been briefing the Gallery against the front bench', 'told a riding meeting the party had lost its way']) }); hold(state, { id: `npc-case-${c.id}`, text: `Your whip brings you a case against ${name}.`, href: '#party/cases' }); }
      continue;
    }
    const worth = arithmetic(state).minority ? 14 : 5;
    const score = c.t + d.rebel * 10 - worth - (card(state, world, c.id)?.stats?.profile || 30) / 6 + rng.normal(0, 8);
    if (score >= 62) {
      npcSetParty(state, c.id, IND);
      const ar = refreshArithmetic(state, world);
      const text = `The ${partyAdj(state, k)} caucus has expelled ${name}, who will sit as an independent. ${arithmeticLine(state, world, ar.before)}`;
      state.log.push({ week: state.week, type: 'npc_expelled', id: c.id, from: k });
      out.push({ text, id: c.id, from: k, to: IND, kind: 'expelled' });
    } else if (score >= 40) {
      d.suspended = { party: k, until: state.week + rng.int(5, 10) };
      npcSetParty(state, c.id, IND);
      refreshArithmetic(state, world);
      const text = `${name} has been suspended from the ${partyAdj(state, k)} caucus for ${pk(rng, ['voting against the whip', 'remarks about the leader', 'breaking caucus confidence'])}; the party says the door is open to a return.`;
      state.log.push({ week: state.week, type: 'npc_suspended', id: c.id, from: k });
      out.push({ text, id: c.id, from: k, kind: 'suspended' });
    }
  }
  // suspensions end
  for (const [id, d] of Object.entries(state.npcs || {})) {
    if (d.suspended && d.suspended.until <= state.week) { const nm = nameOf(state, world, id); const k = d.suspended.party; delete d.suspended; if (partyOf(state, world, id) === IND && state.parties[k] && !['defunct', 'merged'].includes(state.parties[k].status)) { npcSetParty(state, id, k); refreshArithmetic(state, world); } if (nm && isActive(state, world, id)) out.push({ text: `${nm} is back in the ${partyAdj(state, k)} caucus after a suspension.`, id, kind: 'reinstated' }); }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the player as leader (or whip)
/** May the player bring and decide cases: the leader of a party, or a member holding its whip's post. */
export const leadsDiscipline = (state) => { const p = state.player; return hasParty(state) && statusOf(state) === 'member' && (state.parties[p.party]?.leaderId === p.id || (p.posts || []).some((x) => /whip/.test(x.post))); };
/** The caucus as its leader sees it: who is trouble, and any case open. */
export function casesView(state, world) {
  if (!leadsDiscipline(state)) return null;
  const m = mem(state), p = state.player, k = p.party;
  const A = arithmetic(state);
  const rows = caucusOf(state, world, k).map((id) => ({ id, name: nameOf(state, world, id), trouble: troubleOf(state, world, id), regard: round(regard(state, world, id), 0), suspended: !!state.npcs[id]?.suspended })).sort((a, b) => b.trouble - a.trouble).slice(0, 8);
  const word = (t) => (t >= 60 ? 'a standing problem' : t >= 40 ? 'restless' : t >= 25 ? 'grumbling' : 'steady');
  return {
    party: k, partyName: partyAdj(state, k), seats: A.seats[k], arithmetic: arithmeticLine(state, world, null),
    members: rows.map((r) => ({ ...r, word: word(r.trouble), friend: r.regard >= 25 })),
    open: m.npcCases.filter((x) => x.status === 'open').map((x) => ({ ...x, name: nameOf(state, world, x.npc), word: word(x.trouble), weighs: caseWeighs(state, world, x) })),
    past: m.npcCases.filter((x) => x.status !== 'open').slice(-5).reverse().map((x) => ({ ...x, name: nameOf(state, world, x.npc) })),
    options: [{ id: 'clear', label: 'Clear the member', preview: 'The file is closed. The whip loses face; the member owes you.' }, { id: 'suspend', label: 'Suspend from caucus', preview: 'Eight weeks outside the room. A warning to the rest; the seat is lost to you for those weeks.' }, { id: 'expel', label: 'Expel from the party', preview: 'The member sits as an independent for good. Discipline is restored; the seat, the member\'s friends and perhaps the riding are lost.' }],
  };
}
function caseWeighs(state, world, x) {
  const A = arithmetic(state), k = x.party;
  const friends = caucusOf(state, world, k).length ? Math.round((card(state, world, x.npc)?.stats?.profile || 30) / 10) : 0;
  return [
    `${nameOf(state, world, x.npc)} ${x.why}.`,
    k === A.gov ? (A.minority ? `You govern with ${A.govSeats} and need ${A.majority}: an expulsion or a suspension is one vote fewer on every division.` : A.cushion <= 2 ? `Your majority has a cushion of ${num(A.cushion)}: losing one seat is felt at once.` : `Your majority can afford it (a cushion of ${num(A.cushion)}).`) : `You have ${A.seats[k]} seats; one fewer is one fewer question and one fewer vote against the government.`,
    friends >= 5 ? 'A well-known member with friends in the room: putting them out will cost you regard in caucus.' : 'Not a member the caucus would go to the wall for.',
  ];
}
/** The leader opens a case against a named member of the caucus. */
export function openNpcCase(state, world, npcId, why = '') {
  if (!leadsDiscipline(state)) return { ok: false, error: 'Only a party\'s leader or whip can bring a member before caucus.' };
  const m = mem(state), k = state.player.party;
  if (!npcId || partyOf(state, world, npcId) !== k || !isActive(state, world, npcId)) return { ok: false, error: 'Not a member of your caucus.' };
  if (m.npcCases.some((x) => x.npc === npcId && x.status === 'open')) return { ok: false, error: 'That case is already open.' };
  const t = troubleOf(state, world, npcId);
  m.npcCases.push({ id: `nc_${npcId}_${state.week}`, npc: npcId, party: k, week: state.week, status: 'open', trouble: t, by: 'leader', why: truncWords(why, 20) || (t >= 40 ? 'has been voting and talking against the line' : 'is said to be disloyal, on thin evidence') });
  addMemory(state, world, npcId, { what: 'was called before caucus by you', effect: -10, salience: 4, tags: ['party'] }, { spread: false });
  return { ok: true, text: `${nameOf(state, world, npcId)} is told to come before caucus. ${t < 25 ? 'The whip remarks, carefully, that the file is thin.' : 'The whip says it is not before time.'}` };
}
/** The leader decides a case: clear | suspend | expel. Costs and benefits are real and follow the member's standing. */
export function decideNpcCase(state, world, caseId, decision) {
  if (!leadsDiscipline(state)) return { ok: false, error: 'Not yours to decide.' };
  const m = mem(state), x = m.npcCases.find((y) => y.id === caseId && y.status === 'open');
  if (!x) return { ok: false, error: 'No such case is open.' };
  if (!['clear', 'suspend', 'expel'].includes(decision)) return { ok: false, error: 'Clear, suspend or expel.' };
  const k = x.party, P = state.parties[k], name = nameOf(state, world, x.npc), prof = card(state, world, x.npc)?.stats?.profile || 30;
  const just = x.trouble >= 40; // was the case a real one?
  const fx = [];
  const d = (path, amount, why) => { const a = applyDelta(state, { path, amount, reason: why, kind: 'event' }); if (a) fx.push({ path, amount: round(a, 1) }); };
  let text;
  x.status = decision === 'clear' ? 'cleared' : decision === 'suspend' ? 'suspended' : 'expelled'; x.decidedWeek = state.week;
  release(state, `npc-case-${x.npc}`);
  if (decision === 'clear') {
    P.cohesion = clamp((P.cohesion ?? 64) + (just ? -3 : 1), 0, 100);
    addMemory(state, world, x.npc, { what: 'was cleared by you when the whip wanted a scalp', effect: 16, salience: 4, tags: ['party'] }, { spread: false });
    dyn(state, x.npc).rebel = Math.max(0, (dyn(state, x.npc).rebel || 0) - 1);
    const rel = dyn(state, x.npc).rel; rel.owedToPlayer = (rel.owedToPlayer || 0) + 1;
    text = `You close the file. ${name} owes you one and knows it. ${just ? 'The whip says nothing, in the way whips say nothing; the next rebel will have noticed that rebellion is free.' : 'The caucus is relieved: the case was thin.'}`;
  } else if (decision === 'suspend') {
    dyn(state, x.npc).suspended = { party: k, until: state.week + 8 };
    npcSetParty(state, x.npc, IND);
    refreshArithmetic(state, world);
    P.cohesion = clamp((P.cohesion ?? 64) + (just ? 4 : -2), 0, 100);
    addMemory(state, world, x.npc, { what: 'was suspended from caucus by you', effect: -14, salience: 4, tags: ['party'] }, { spread: false });
    d('caucus', just ? 1.5 : -2, just ? 'Disciplined a rebel' : 'Suspended a member on thin grounds');
    text = `${name} is suspended from caucus for eight weeks. ${just ? 'The room accepts it.' : 'The room thinks it harsh, and says so in the lobby.'} For those weeks the whip counts one fewer.`;
    tell(state, { id: `npc-suspended-${x.npc}`, title: `${name} is suspended from the ${partyAdj(state, k)} caucus`, outcome: `${state.player.name} has suspended ${name} from the ${partyAdj(state, k)} caucus for eight weeks`, paras: [`${state.player.name}, the ${partyAdj(state, k)} leader, suspended ${name} from caucus this week. The member ${x.why}.`, just ? 'Members leaving the room said the leader had little choice.' : 'Several members said privately that the punishment was heavier than the offence.'] });
  } else {
    npcSetParty(state, x.npc, IND);
    const ar = refreshArithmetic(state, world);
    const line = arithmeticLine(state, world, ar.before);
    P.cohesion = clamp((P.cohesion ?? 64) + (just ? 6 : -5), 0, 100);
    P.leaderSecurity = clamp((P.leaderSecurity ?? 70) + (just ? 2 : -5) - (prof >= 50 ? 3 : 0), 0, 100);
    addMemory(state, world, x.npc, { what: 'was expelled from the party by you', effect: -40, salience: 5, tags: ['party'], public: true });
    d('caucus', just ? 1 : -4 - (prof >= 50 ? 2 : 0), just ? 'Put out a rebel' : 'Expelled a member the caucus liked');
    d('profile', 2, 'Expelled a member: a leader in the news');
    text = `${name} is out of the party and sits as an independent. ${line} ${just ? 'The caucus closes ranks behind you.' : `The caucus is shaken: ${name.split(' ')[0]} had friends, and they are looking at you differently.`}`;
    tell(state, { id: `npc-expelled-${x.npc}`, title: `${state.player.name} expels ${name} from the ${partyNick(state, k)}`, outcome: `${state.player.name} has expelled ${name} from the ${partyAdj(state, k)} party; ${name} will sit as an independent`, paras: [`${name} was expelled from the ${partyAdj(state, k)} party this week on the decision of the leader, ${state.player.name}, and now sits as an independent. The member ${x.why}.`, line, just ? `"A caucus is a team or it is nothing," ${state.player.name} said.` : `"I was not expelled for disloyalty to the party," ${name.split(' ')[0]} said, "but for disloyalty to one person, which is a different thing."`] });
    state.log.push({ week: state.week, type: 'npc_expelled', id: x.npc, from: k, by: 'player' });
  }
  logLive(state, { kind: 'party', what: `${decision === 'clear' ? 'cleared' : decision === 'suspend' ? 'suspended' : 'expelled'} ${name} in a caucus discipline case, as leader` });
  return { ok: true, text, effects: fx };
}
void officersNow;
