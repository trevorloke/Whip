// The words about a turn that has just ended.
//
// A turn is finished first: code has decided everything in it, and the desk has written every page, every name and
// every line (turn.js, copydesk.js, press.js). Only then is the game master asked, once, about the finished turn, for
// the few pieces that count most (kind `world_turn`): the summary, what people did about the player and why, a private
// word, one letter, one answer on the boards, three stories, one column and a line from the wire.
//
//   askTurn   builds that one small request: the slots, and beside each slot the facts it may use
//   layTurn   puts every piece that came back whole over the desk's words, in its place
//
// A piece that did not come leaves the desk's words as they are, so nothing is ever missing; and no word that comes
// back changes what happened. A fast-forward of twelve weeks is asked about in the same way, in the same size.
import { tellPeople, deedText, answered, spoken, whoIs, cardLine, wantsOf, thePaper, TRIED_TWICE } from './deeds.js';
import { buildPayload } from './gmreq.js';
import { situation, storyFacts, landed, playerTag, deskAdvice, printable, quotesOf, ministerNamed, isDeath, PRIVATE_KINDS } from './copydesk.js';
import { issueInWords } from './applause.js';
import { leadNotes, columnSubjects } from './press.js';
import { ledgerName } from './writing.js';
import { openerBody } from './conversations.js';
import { ACTIVITIES, availableActivities } from './activities.js';
import { DOC_KINDS } from './rules/writing.js';
import { STYLED } from './life.js';
import { WORLD_WORDS } from './gm-schemas.js';
import { card, relOf } from './npc.js';
import { whoOf } from './who.js';
import { liveRecord, youDid, cameOff } from './liverecord.js';
import { stripTags } from './lint.js';
import { weekStart, weekEnd, longDate, isSitting, sittingInfo } from './time.js';
import { cap1, lowerKeep, lowerOpen, partyLong, surnameOf, truncWords, wordCount } from './util.js';
import { isLocalLeadHeadline } from './newsdesk.js';
import { doorstepBeside } from './riding.js';

const last = (xs) => xs[xs.length - 1];
const dayMonth = (iso) => longDate(iso, false).replace(/ \d{4}$/, '');
const inWeekOf = (wk) => `the week of ${dayMonth(weekStart(wk))}`;
const listOf = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${last(xs)}`);
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const num = (n) => NUM[n] ?? String(n);
const paras = (t) => String(t || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
/** An object without its empty places: what is not known is left out, not sent as "". */
const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null));
const heShe = (gender) => (gender === 'f' ? { he_or_she: 'she' } : gender === 'm' ? { he_or_she: 'he' } : {});

// ------------------------------------------------------------------------------------------------ the turn, read back
/** What an hour's work is called in a sentence about the turn ("You gave the two weeks to ..."). */
const HOURS = {
  clinic: 'the constituency clinic', events_circuit: 'the local events circuit', town_hall: 'a town hall', riding_exec: 'the riding executive', membership_drive: 'a membership drive', door_knock: 'the doors', take_credit: 'an announcement at home',
  whip_duty: 'the whip\'s office', house_duty_extra: 'extra House duty', petition: 'a petition', written_question: 'a question on the Order Paper', social_circuit: 'the receptions', scrum: 'the scrum outside the House', cultivate_journalist: 'lunch with a reporter', file_study: 'reading up on your file',
  arc_work: 'your project', byelection_help: 'the by-election', leader_tour_stop: 'the leader\'s tour', local_ads: 'the local advertising', all_candidates_debate: 'the all-candidates debate', canvass: 'the canvass', gotv: 'getting out the vote', school_visit: 'the schools', coffee_row: 'coffee row', phone_bank: 'the membership list',
  regional_tour: 'the neighbouring ridings', briefing_books: 'the briefing books', mentor_lunch: 'lunch with an old hand', work_sources: 'your sources', senate_sitting: 'the Senate', brief_principal: 'briefing your principal', exercise: 'the open air',
};
const RESTS = new Set(['rest', 'exercise', 'family_time']);
const hourName = (id) => HOURS[id] || lowerKeep(String(ACTIVITIES[id]?.label || id.replace(/_/g, ' ')).replace(/\s*[(:].*$/, ''));

/** What each measure is called in a sentence, and how much of it makes a point of the riding's standing. */
const MEASURES = {
  local: ['your standing at home', 1], association: ['the health of your riding association', 0.5], donors: ['your list of donors', 0.25], press: ['your standing with the press', 1], profile: ['how well your name is known', 1], caucus: ['your standing in caucus', 1], whip: ['your standing with the whip', 1],
  partyBase: ['your standing with the party\'s members', 1], leader: ['your standing with the leader', 1], 'leader.competence': ['how able the leader thinks you', 0.8], 'leader.loyalty': ['how loyal the leader thinks you', 0.8], stress: ['the strain on you', 0.2], family: ['things at home with the family', 0.5], health: ['your health', 0.8],
  'money.riding': ['the riding account', 1 / 800], 'money.personal': ['your own account', 1 / 800],
};
const measure = (path, label) => {
  if (MEASURES[path]) return MEASURES[path];
  const [head, id] = String(path).split('.'), name = String(id || '').replace(/_/g, ' ');
  if (head === 'groups') return [`your standing with ${/s$/.test(name) ? `the ${name}` : name}`, 0.5];
  if (head === 'file') return [`your grasp of the ${name} file`, 0.3];
  return [lowerKeep(String(label || path)), 0.5];
};
const amountOf = (path, n) => (/^money\./.test(path) ? `$${Math.round(n).toLocaleString('en-CA')}` : String(Math.round(n)));

/**
 * A reason from the ledger, ready for a sentence: [how it joins, the words]. "because" takes a clause ("nobody called
 * back"), "thing" a noun ("the doors": thanks to it, or after it); a reason this list does not know stands in brackets.
 */
const REASONS = [
  [/^Memories fade/, () => ['because', 'memories fade']], [/^Unbooked hours/, () => ['because', 'you left some hours free']], [/^No executive meeting/, () => ['because', 'you did not meet the executive']], [/^Rest(?:ed)?$/, () => ['because', 'you rested']], [/^A good week/, () => ['because', 'things went your way']],
  [/^Not at (.+)$/, (m) => ['because', `you were not at ${m[1]}`]], [/^Nobody called back/, () => ['because', 'nobody called back about a request for help']], [/^A letter went unanswered/, () => ['because', 'a letter went unanswered']], [/^Picked up/, () => ['because', 'the papers picked you up']], [/^\d+ cases? older than a month/, () => ['because', 'cases in your office have waited more than a month']],
  [/^Hear, hear! from (\d+): (.+)$/, (m) => ['because', `${num(+m[1])} people said "Hear, hear!" to your ${lowerKeep(m[2])}`]], [/^(.+?) sorted it:/, (m) => ['because', `${m[1]} settled a request for you`]], [/^.+ talks you down\b.*$/, (m) => ['because', m[0]]], [/^The riding expects/, (m) => ['because', lowerKeep(m.input)]],
  [/^Constituents objectives met/, () => ['because', 'you did what the riding asked of you']], [/^(.+?) objectives met/, (m) => ['because', `you did what the ${m[1].toLowerCase()} asked of you`]],
  [/^Constituents objectives missed/, () => ['because', 'what the riding asked of you was not done']], [/^(.+?) objectives missed/, (m) => ['because', `what the ${m[1].toLowerCase()} asked of you was not done`]],
  [/^Correspondence: (.+)$/, (m) => ['because', `your office dealt with a letter ("${m[1].replace(/[.]$/, '')}")`]],
  [/^(.+): fell through$/, (m) => ['because', `the work on "${m[1]}" fell through`]], [/^(.+): success$/, (m) => ['because', `the work on "${m[1]}" came off`]],
  [/^(?:Missed|Broke|Backed|Moved|Brokered|Took|Went|Stood|Worked|Put|Gave|Made|Needed|Faced|Resigned|Withdrew|Stayed|Organised|Helped|Came|Brought)\b.*$/, (m) => ['because', `you ${m[0].charAt(0).toLowerCase()}${m[0].slice(1)}`]],
  [/^(.+?) \((?:Triumph|Success|Muddle|Flop|Backfire)\)$/, (m) => ['thing', `your ${lowerKeep(m[1])}`]], [/^Retainer/, () => ['thing', 'your retainer']], [/^An? .+$/, (m) => ['thing', lowerKeep(m[0])]], [/^Plant layoffs/, () => ['thing', 'the layoffs at the plant']],
];
const LABELLED = Object.fromEntries(Object.entries(ACTIVITIES).map(([id, a]) => [a.label, id]));
export function reasonOf(label) {
  const t = String(label || '').trim();
  if (LABELLED[t]) return ['thing', hourName(LABELLED[t])];
  for (const [re, f] of REASONS) { const m = t.match(re); if (m) return f(m); }
  return ['', lowerKeep(t.replace(/\s*\([^)]*\)$/, ''))];
}
const joined = (why, up) => (!why ? '' : why[0] === 'because' ? `, mostly because ${why[1]}` : why[0] === 'thing' ? `, ${up ? 'thanks mostly to' : 'after'} ${why[1]}` : ` (${why[1]})`);

/** What moved over all the weeks, the most telling first, each with its reasons (the strongest in its own direction). */
function movements(wraps) {
  const by = new Map();
  for (const w of wraps) for (const l of w.ledger || []) {
    const a = by.get(l.path) || { path: l.path, label: l.label, before: l.before, why: new Map() };
    a.after = l.after;
    for (const r of l.reasons || []) { const why = reasonOf(r.label), k = why.join('|'); a.why.set(k, { why, n: (a.why.get(k)?.n || 0) + (r.amount || 0) }); }
    by.set(l.path, a);
  }
  return [...by.values()].map((a) => {
    const [name, per] = measure(a.path, a.label), change = a.after - a.before;
    const why = [...a.why.values()].filter((x) => Math.sign(x.n) === Math.sign(change)).sort((x, y) => Math.abs(y.n) - Math.abs(x.n)).map((x) => x.why);
    return { path: a.path, name, from: amountOf(a.path, a.before), to: amountOf(a.path, a.after), change, weight: Math.abs(change) * per, why };
  }).filter((a) => a.from !== a.to).sort((a, b) => b.weight - a.weight);
}

/**
 * What changed the player's own place this turn, said to them, the greatest first and two at most: a party founded,
 * left or joined, an office won or lost, a seat won or lost. The summary opens with it, whatever else the turn held.
 */
const TURNING = [
  /^office: was sworn in as Prime Minister\b/, /^race: won the\b/, /^party: (?:was expelled from|walked out of|left the|crossed the floor|joined the)\b/, /^seat: (?:won|lost) the .+ by-election\b/, /^campaign: (?:won|lost) the (?:municipal|provincial) election$/,
  /^office: (?:left the ministry|was sworn in|was given the portfolio)\b/, /^race: lost the\b/, /^nomination: (?:won|lost) the\b/, /^party: (?:won|lost|was suspended from|was readmitted to) the\b/,
];
export function turningPoints(state, world, weeks) {
  const p = state.player, at = new Set(weeks), out = [];
  const founded = (state.log || []).find((l) => at.has(l.week) && l.type === 'party_founded' && l.by === 'player');
  if (founded) out.push({ rank: 1.5, say: `You founded the ${state.parties?.[founded.party]?.name || 'party you wanted'}, and you lead it` });
  // the count in the player's own riding: the national result has a sentence of its own
  const mine = last((state.elections || []).filter((e) => e.kind === 'general' && at.has(e.week)))?.mine, own = mine?.ballot?.find((b) => b.id === p.id);
  if (own) out.push({ rank: 2.5, say: `You ${own.party === mine.winner ? 'won' : 'lost'} ${mine.name} in the general election${mine.marginVotes > 0 ? `, by ${mine.marginVotes === 1 ? 'one vote' : `${mine.marginVotes.toLocaleString('en-CA')} votes`}` : ''}` });
  for (const e of liveRecord(state, world, { weeks: state.week - weeks[0] + 1, publicOnly: true })) {
    const rank = e.what ? TURNING.findIndex((re) => re.test(`${e.kind}: ${e.what}`)) : -1;
    if (rank >= 0) out.push({ rank, what: e.what, say: `You ${youDid(e)}`, how: e.how || null });
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, 2).map(({ rank, ...x }) => x);
}

/** What a piece did for the player, as the ledger has it: the lines under its own name, all together. */
const broughtBy = (wraps, d) => {
  const name = DOC_KINDS[d.kind]?.label, own = name && ledgerName(d);
  return !name ? 0 : wraps.flatMap((w) => (w.ledger || []).flatMap((l) => l.reasons || [])).filter((r) => r.label === own || String(r.label).startsWith(`${name}: `)).reduce((t, r) => t + (r.amount || 0), 0);
};

/** The finished turn as this file reads it. */
function readTurn(state, world, wraps, away) {
  const p = state.player, weeks = wraps.map((w) => w.week), at = new Set(weeks);
  const S = situation(state, world);
  const printed = weeks.flatMap((w) => state.press.playerStories?.[w] || []);
  const led = (state.press.feed?.[state.week]?.pages || []).find((x) => x.lead?.tag === 'player' && x.lead.docId); // the paper that leads on a piece of the player's
  const open = new Set(S.docs.map((d) => d.id)); // what the papers can know: a private piece only when it leaked
  const docs = Object.values(p.docs || {}).filter((d) => at.has(d.week) && d.text && !d.aide && ['judged', 'applied'].includes(d.status)).map((d) => {
    const papers = [...new Set(printed.filter((x) => x.docId === d.id).map((x) => world.outletById?.[x.outletId]?.name).filter(Boolean))];
    // a poor piece that no more than the desk has read brings a little all the same: the words agree with the ledger
    const brought = broughtBy(wraps, d), band = landed(d) === 'bad' && brought > 0 ? 'mid' : landed(d), q = d.result?.Q ?? 0;
    // picked up by nobody, it is still the riding paper's lead (press.js homeStory)
    const home = !papers.length && led?.lead.docId === d.id ? led.outlet.name : null;
    return { d, papers, home, band, brought, hidden: PRIVATE_KINDS.has(d.kind) && !open.has(d.id), weight: (papers.length ? 3 : 0) + (band === 'good' ? 2 : band === 'bad' ? 1.5 : 0) + q };
  }).sort((a, b) => b.weight - a.weight);
  const live = (S.live || []).filter((e) => at.has(e.week) && !/^(watched|sat|thumped)/.test(e.what));
  const planned = new Map((p.hours?.plan || []).map((a) => [a.activityId, a.hours || 0]));
  const hours = Object.entries(p.actWeeks || {}).filter(([, ws]) => ws.some((w) => at.has(w))).map(([id]) => id).sort((a, b) => (RESTS.has(a) - RESTS.has(b)) || (planned.get(b) || 0) - (planned.get(a) || 0));
  const talked = Object.values(state.threads || {}).filter((t) => (t.exchanges || []).some((x) => at.has(x.week) && x.who === p.id && !x.aide)).map((t) => card(state, world, t.npcId)?.name).filter(Boolean);
  const turning = turningPoints(state, world, weeks), told = new Set(turning.map((x) => x.what));
  return { weeks, away, S, docs, live, deeds: live.filter((e) => !told.has(e.what)), turning, hours, talked: [...new Set(talked)], moved: movements(wraps), wrap: last(wraps), wraps };
}
const label = (d) => lowerKeep(DOC_KINDS[d.kind]?.label || 'piece').replace(/^qp question$/i, 'question in the House').replace(/^qp supplementary$/i, 'second question in the House').replace(/^s\.?o\.? ?43 statement$/i, 'statement in the House');
const span = (n) => (n === 1 ? 'the week' : `the ${num(n)} weeks`);

// ------------------------------------------------------------------------------------------------ the desk's own words
/** Whose request can still be answered when the next turn opens: first those who have had no word at all, the most pressing first. */
const waiting = (state) => (state.player.office?.requests || []).filter((q) => q.status === 'open' && q.who?.name && q.due > state.week).sort((a, b) => !!a.aide?.held - !!b.aide?.held || a.due - b.due);
/**
 * The desk's summary of a turn, to the player: what changed their own place, if anything did; what they did and how it
 * landed, what moved most and why, what the papers were full of, and who is still waiting. Plain sentences from the
 * record, in at most eighty words. The wording goes round with the weeks, so two turns running do not open alike.
 */
export function deskSummary(state, world, T) {
  const p = state.player, media = p.position === 'media', wk = Math.floor(state.week / T.weeks.length) + (state.seed || 0) % 7;
  const say = (xs, k = 0) => xs[(wk + k) % xs.length];
  const it = span(T.weeks.length), parts = [];
  const top = T.docs[0], act = T.deeds[0];
  const vote = T.S.reports.find((r) => r.kind === 'general' && T.weeks.includes(r.week));
  const voted = vote ? `The country voted. The ${String(vote.headline).replace(/[.]$/, '')}.` : null;
  if (T.turning.length) parts.push(...T.turning.map((x) => `${x.say}.`), ...(voted ? [voted] : []));
  if (top && !(act && act.won != null && top.band === 'mid' && !top.papers.length)) {
    const name = top.d.title ? `, "${truncWords(String(top.d.title).replace(/["“”]/g, '').replace(/[.,;:]$/, ''), 12)}",` : '';
    const piece = `your ${label(top.d)}${name}`, paper = (top.papers[0] || top.home) && thePaper(top.papers[0] || top.home), ran = top.papers[0] ? 'printed' : 'led with';
    const silent = top.hidden || media;
    parts.push({
      good: paper ? say([`${cap1(piece)} landed well, and ${paper} ${ran} it.`, `What counted was ${piece.replace(/,$/, '')}: it landed well, and ${paper} ${ran} it.`, ...(top.brought < 0 ? [] : [`${cap1(paper)} ${ran} ${piece.replace(/,$/, '')}, and it did you good.`])])
        : say([`${cap1(piece)} landed well.`, `The best thing in ${it} was ${piece.replace(/,$/, '')}, which landed well.`, `${cap1(piece)} did what it was meant to do.`]),
      bad: paper ? say([`${cap1(piece)} landed badly, and ${paper} ${ran} it all the same.`, `${cap1(paper)} ${ran} ${piece.replace(/,$/, '')}, and it did you no good.`]) : say([`${cap1(piece)} landed badly${silent ? '' : ', and no paper picked it up'}.`, `${cap1(piece)} did not come off${silent ? '' : ', and the papers let it pass'}.`]),
      mid: paper ? say([`${cap1(piece)} made no great stir, though ${paper} ${ran} it.`, `${cap1(paper)} ${ran} ${piece.replace(/,$/, '')}, and few people talked about it.`]) : say([`${cap1(piece)} made no great stir.`, `${cap1(piece)} went out, and few people noticed.`]),
    }[top.band]);
  } else if (act) parts.push(`You ${youDid(act)}${cameOff(act)}.`);
  else {
    const busy = T.hours.filter((id) => !RESTS.has(id) && !ACTIVITIES[id]?.writes).slice(0, 3).map(hourName);
    const talked = T.talked.slice(0, 3);
    const nothing = media ? 'nothing of yours was in the paper' : 'nothing went out under your name';
    parts.push(busy.length ? say([`You gave ${it} to ${listOf(busy)}, and ${nothing}.`, `The hours went to ${listOf(busy)}; ${nothing}.`, `It was a working turn: ${listOf(busy)}, and ${nothing}.`])
      : talked.length ? say([`You spent ${it} in talk, with ${listOf(talked)}, and ${nothing}.`, `You talked to ${listOf(talked)}; ${nothing}.`])
        : T.turning.length ? null : say([`You let ${it} go by: nothing was planned, and ${nothing}.`, `The diary was empty for ${it}, and ${nothing}.`, `Nobody saw much of you in ${it}, and ${nothing}.`]));
  }
  const m = T.moved.find((x) => x.path !== 'stress') || T.moved[0];
  if (m) {
    const up = m.change > 0, why = joined(m.why[0], up);
    parts.push(m.weight < 1.5 ? `Little moved: ${m.name} went from ${m.from} to ${m.to}${why}.` : `${cap1(m.name)} ${up ? say(['rose', 'went up', 'climbed'], 1) : say(['slipped', 'fell', 'went down'], 1)} from ${m.from} to ${m.to}${why}.`);
  }
  const chosen = T.S.decided.find((r) => r.winner);
  const big = T.wraps.flatMap((w) => w.anchors || []).filter((a) => a.fired);
  const lead = state.press.feed?.[state.week]?.top;
  if (voted) { if (!T.turning.length) parts.push(voted); } else if (chosen && !T.turning.some((x) => /leadership/.test(x.say))) parts.push(`${chosen.winner} won the ${chosen.name} leadership.`);
  else if (big.length) { const title = String((big.find((a) => a.id === lead?.id) || last(big)).title).replace(/[.]$/, ''); parts.push(say([`The story in all the papers was this: ${title}.`, `On the front pages: ${title}.`, `The papers had one thing above the rest: ${title}.`, `What people were reading about: ${title}.`], 2)); }
  const open = waiting(state);
  const calls = (state.openersNext || []).filter((o) => o.kind !== 'callback').map((o) => card(state, world, o.from)?.name).filter(Boolean);
  if (open.length) {
    const others = open.length - 1, who = open[0].who.name;
    parts.push(!others ? say([`${who} is still waiting for an answer from your office.`, `Your office still owes ${who} an answer.`]) : say([`${who} and ${others === 1 ? 'one other are' : `${num(others)} others are`} still waiting for an answer from your office.`, `Your office still owes an answer to ${who} and ${others === 1 ? 'one other' : `${num(others)} others`}.`, ...(open.some((q) => q.aide?.held) ? [] : [`${who} has not heard from your office yet, and ${others === 1 ? 'neither has one other' : `neither have ${num(others)} others`}.`])], 1));
  } else if (calls.length) parts.push(`${listOf(calls.slice(0, 2))} ${calls.length > 1 ? 'have' : 'has'} left word ${media ? 'at your desk' : 'at your office'}.`);
  let t = '';
  for (const x of parts.filter(Boolean)) { const next = t ? `${t} ${x}` : x; if (wordCount(next) <= WORLD_WORDS.week_summary) t = next; }
  return t || truncWords(parts.find(Boolean), WORLD_WORDS.week_summary);
}

/** The desk's words for the whole turn: its people, its summary and its private word, once each. */
function finishDesk(state, world, wraps, away) {
  const wrap = state.lastWrap, wk = state.week, keep = (state.wraps[wk] ||= {});
  wrap.people = tellPeople(state, world, wraps.flatMap((w) => w.deeds || []));
  for (const w of [...wraps, wrap]) delete w.deeds;
  const T = readTurn(state, world, wraps, away);
  setSummary(state, deskSummary(state, world, T), away);
  // the private word is the turn's: one that fell due in its first weeks is kept, and nobody comes back to none
  const word = last(wraps.map((w) => w.advice).filter(Boolean)) || (away && wraps.length > 2 ? deskAdvice(state, world, { S: T.S, record: true }) : null);
  wrap.advice = word;
  if (word) keep.advice = word;
  for (const w of wraps.slice(0, -1)) if (state.wraps[w.week]) delete state.wraps[w.week].advice;
  wrap.reveal = frontPage(state.press.feed?.[wk]) || wrap.reveal;
  return T;
}
function setSummary(state, text, away) {
  const keep = (state.wraps[state.week] ||= {});
  state.lastWrap.summary = text; keep.summary = text;
  if (away) keep.digest = text;
}
/** The page the turn is read back from: the one that leads on the player, unless something very big has happened. */
function frontPage(feed) {
  const pages = feed?.pages || [];
  return pages[0]?.lead?.tier === 'mega' ? pages[0] : pages.find((x) => x.lead?.tag === 'player') || pages[0] || null;
}

// ------------------------------------------------------------------------------------------------ what is asked
const clean = (t, max = 1400) => stripTags(String(t || '')).replace(/[ \t]+/g, ' ').trim().slice(0, max);
/** The player's text as paragraphs, whole, up to nine thousand characters over the turn (about 1,600 words). */
function paragraphs(text, room) {
  const out = [];
  let left = room;
  for (const x of paras(stripTags(text))) {
    for (let rest = x; rest && left > 0;) { const cut = rest.length <= 1400 ? rest.length : rest.lastIndexOf(' ', 1400) > 0 ? rest.lastIndexOf(' ', 1400) : 1400; const bit = rest.slice(0, Math.min(cut, left)); out.push(bit); left -= bit.length; rest = rest.slice(bit.length).trim(); }
    if (left <= 0) break;
  }
  return out;
}
function wroteOf(state, world, T) {
  let room = 9000;
  return T.docs.slice(0, 3).map(({ d, papers, home, band, hidden }) => {
    const text = paragraphs(d.text, room);
    room -= text.join('').length;
    const how = { good: 'well', bad: 'badly', mid: 'without much notice' }[band];
    const r = d.result || {};
    return { what: label(d), ...(d.title ? { title: clean(d.title, 160) } : {}), text, quotes: quotesOf(state, world, d).map((q) => clean(q, 400)), landed: hidden ? how : `${how}; ${papers.length ? `printed by ${listOf(papers.slice(0, 3).map(thePaper))}` : home ? `only ${thePaper(home)} took it up` : 'no paper picked it up'}`, ...(r.strongest ? { strongest: clean(r.strongest, 240) } : {}), ...(r.weakest ? { weakest: clean(r.weakest, 240) } : {}), ...(hidden ? { private: true } : {}) };
  }).filter((x) => x.text.length);
}
/** How the player is spoken to: "Mrs. Hollis", "Senator Hollis"; the whole name where the form is not known. */
function calledOf(p) {
  const sur = surnameOf(p.name), st = STYLED[p.life?.styled || p.styled]?.label;
  if (p.position === 'senator') return `Senator ${sur}`;
  if (p.position === 'mayor') return `Mayor ${sur}`;
  return st ? `${st} ${sur}` : p.gender === 'm' ? `Mr. ${sur}` : p.gender === 'f' ? `Ms. ${sur}` : p.name;
}
function datesOf(weeks) {
  const a = weekStart(weeks[0]), b = weekEnd(last(weeks));
  const A = longDate(a, false), B = longDate(b, false);
  return a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)} to ${B}` : a.slice(0, 4) === b.slice(0, 4) ? `${A.replace(/ \d{4}$/, '')} to ${B}` : `${A} to ${B}`;
}
/** Where the House stands: whether it sits, and when it next meets. */
function houseOf(state, world) {
  if (isSitting(world, state.week)) return isSitting(world, state.week + 1) ? 'sitting' : 'has just risen; not sitting next week';
  for (let n = state.week + 1; n < state.week + 40; n++) { const s = sittingInfo(world, n); if (s) return `not sitting; it meets again on ${longDate(s.from > weekStart(n) ? s.from : weekStart(n), false)}`; }
  return 'not sitting';
}
/** A person for a slot: who they are and how they talk. */
const personFor = (state, world, id) => { const n = card(state, world, id); return n ? filled({ name: n.name, ...heShe(n.gender), who: whoIs(state, world, id), card: cardLine(state, world, id), real: n.real ? true : null }) : null; };
const slantOf = (od) => String(od?.stance || 'the local paper: the riding first').replace(/\s*\[[^\]]*\]/g, '').replace(/,? from \w{3} \d{4}/g, '').trim();

/** The matters that the game master was asked to write up in the last two turns, or in the one so many turns ago. */
const toldOf = (state, ago = 0) => (ago ? (state.press.told || []).at(-ago) || [] : (state.press.told || []).flat());
/**
 * The three pages the game master writes: where the paper leads on the player, that one first (behind only a very big
 * event); if no paper does and the player was seen in public, the riding's own paper takes it up in place of its news of
 * the week; then the turn's biggest events, and after them the pages with the most to tell. No two in one paper, on one
 * subject or, while there is another, on one topic. A reporter's own article is never written again.
 */
function pickPages(state, world, T) {
  const feed = state.press.feed?.[state.week], media = state.player.position === 'media';
  const pages = (feed?.pages || []).filter((x) => x.lead?.headline && !(media && x.lead.tag === 'player'));
  const lead = pages.find((x) => x.lead.tag === 'player');
  const home = !lead && !media && T.live.length ? pages.find((x) => /^O-local-/.test(x.outlet.id) && isLocalLeadHeadline(x.lead.headline)) : null;
  const mine = lead || home;
  const openDoc = T.docs.find((x) => x.d.id === lead?.lead.docId) || (lead ? null : T.docs.find((x) => !x.hidden));
  const subject = ({ lead: L }) => (L.tag === 'player' ? 'player' : L.anchorId || L.issueId || (L.tier === 'mega' ? 'mega' : L.headline));
  // an event with little on the record behind it (a parade, a sitting) gives way to a matter with two sides to it
  // and a matter that was written up in the last two turns to one that was not
  const told = (id) => (toldOf(state, 1).includes(id) ? 2 : toldOf(state, 2).includes(id) ? 1 : 0);
  const rank = (x) => (x.lead.tier === 'mega' ? 0 : x.lead.tier === 'big' ? 1 : x.lead.tag === 'riding' ? 5 : x.lead.issueId ? 3 + told(x.lead.issueId) / 4 : leadNotes(state, x).length >= 2 ? 2 : 4);
  const rest = pages.filter((x) => x !== mine).map((x, i) => ({ x, i, r: rank(x) })).sort((a, b) => a.r - b.r || a.i - b.i);
  const order = rest[0]?.r === 0 ? [rest[0].x, mine, ...rest.slice(1).map(({ x }) => x)] : [mine, ...rest.map(({ x }) => x)];
  // the player's own piece is about a matter of its own: no second paper leads on that one
  const own = mine && openDoc ? issueInWords(state, world, openDoc.d)?.id : null;
  const out = [], seen = new Set([own].filter(Boolean)), topics = new Set();
  // the riding's paper likes to say what its member did: nothing that the player did not do is written up at length
  const vouched = (x) => x === mine || x.lead.tag !== 'riding' || !/\bmember\b/i.test([x.lead.headline, ...leadNotes(state, x)].join(' '));
  for (const { newTopic, newMatter } of [{ newTopic: true, newMatter: true }, { newMatter: true }, { newTopic: true }, {}]) for (const x of order) {
    if (!x || out.length >= 3 || out.some((y) => y.page === x)) continue;
    const key = x === mine ? 'player' : subject(x), topic = x === mine ? null : x.lead.topic;
    if (seen.has(key) || (newTopic && topic && topics.has(topic)) || (newMatter && (told(key) || !vouched(x)))) continue;
    seen.add(key); topics.add(topic); out.push({ page: x, mine: x === mine });
  }
  // the riding's own small news is the shortest of them
  const small = (x) => !x.mine && x.page.lead.tag === 'riding';
  return [...out.filter((x) => !small(x)), ...out.filter(small)];
}
/** What a story is about, and the facts it may use. */
function storySlot(state, world, T, { page, mine }, slot) {
  const L = page.lead, S = T.S, p = state.player, od = world.outletById?.[page.outlet.id] || {};
  const base = { slot, paper: page.outlet.name, slant: slantOf(od), by: L.byline?.name || 'a staff reporter', date: page.dateLine };
  if (mine) {
    const x = T.docs.find((y) => y.d.id === L.docId);
    // a paper that has already taken the piece up has a headline that the player was shown on that day: it stays
    if (x?.papers.includes(page.outlet.name)) base.headline = clean(L.headline, 160);
    const tag = playerTag(state, world);
    if (x) {
      // the matter its own words name; a piece about something else brings at least the minister it calls on
      const issueId = issueInWords(state, world, x.d)?.id || null, min = issueId ? null : ministerNamed(state, world, x.d.text);
      return { ...base, subject: `${p.name}, ${tag}: ${label(x.d)}${x.d.title ? ` "${clean(x.d.title, 120)}"` : ''}`, facts: [`it went ${{ good: 'well', bad: 'badly', mid: 'without much notice' }[x.band]}`, x.papers.length ? `printed by ${listOf(x.papers.slice(0, 3).map(thePaper))}` : 'no other paper took it up', ...(min ? [`the minister on that file is ${min.name}, ${min.title}`] : []), ...storyFacts(state, world, { S, issueId, topic: 'economy', max: 5 })], quotes: [...new Set([L.line, ...quotesOf(state, world, x.d)])].filter((q) => q && printable(world, q)).slice(0, 4).map((q) => clean(q, 400)) };
    }
    const e = T.live[0];
    if (!L.tier && e && L.tag !== 'player') return { ...base, subject: `${p.name}, ${tag}, ${clean(e.what, 200)}`, facts: [e.how, cameOff(e) ? (e.won ? 'it came off' : 'it did not come off') : e.won == null ? 'it changed no votes' : null, ...storyFacts(state, world, { S, topic: 'house', max: 4 })].filter(Boolean).map((f) => clean(f)), quotes: e.quote && printable(world, e.quote) ? [clean(String(e.quote).replace(/"/g, '\''), 400)] : [] };
    // a career moment, a maiden speech, a vote: the page's own words are the facts
    return { ...base, subject: clean(L.headline, 200), facts: [...leadNotes(state, page), ...storyFacts(state, world, { S, topic: 'house', max: 3 })].map((f) => clean(f)), quotes: [] };
  }
  const event = T.wraps.flatMap((w) => w.anchors || []).find((a) => a.id === L.anchorId);
  const issue = L.issueId ? (world.issueById?.[L.issueId] || (world.issues || []).find((i) => i.id === L.issueId)) : null;
  const notes = leadNotes(state, page).map((f) => clean(f));
  const k = page.outlet.id.length + state.week;
  const more = isDeath(`${L.topic || ''} ${event?.title || L.headline}`) ? [] : storyFacts(state, world, { S, issueId: L.issueId, topic: L.topic || (L.tag === 'riding' ? 'economy' : null), k, max: notes.length >= 4 ? 2 : 6 }).map((f) => clean(f));
  return { ...base, subject: clean(event?.title || issue?.title || L.headline, 200), facts: [...(event?.outcome && !notes.some((x) => x.includes(event.outcome)) ? [clean(event.outcome)] : []), ...notes, ...more].slice(0, 8), quotes: [] };
}
/**
 * The columnist who writes this turn, on the subject nearest to the paper's own beat that no story of the three has
 * taken, nor one of the two columnists whom the desk writes (press.js: they take the second matter and the third).
 */
function columnSlot(state, world, T, taken) {
  const feed = state.press.feed?.[state.week];
  const v = (T.wrap.commentary || []).filter((c) => c.kind === 'column').map((c) => (world.voices || []).find((x) => x.voice_id === c.voice_id)).find((x) => x && feed?.pages.some((pg) => pg.outlet.id === x.outlet && pg.columns?.length));
  if (!v) return null;
  const od = world.outletById?.[v.outlet] || {}, beat = od.beat || [];
  const near = (x) => { const i = beat.indexOf(x.topic); return i < 0 ? 99 : i; };
  const matters = columnSubjects(state.press.plans?.[state.week]?.stories || []), free = matters.filter((x, i) => i !== 1 && i !== 2 && !taken.has(x.title));
  const told = (x) => toldOf(state).includes(x.issueId);
  const s = [...free].sort((a, b) => !a.issueId - !b.issueId || told(a) - told(b) || near(a) - near(b) || free.indexOf(a) - free.indexOf(b))[0] || matters[0];
  if (!s) return null;
  const by = card(state, world, v.bylineNpcId)?.name || feed.pages.find((pg) => pg.outlet.id === v.outlet)?.columns[0]?.voice?.name;
  const event = T.wraps.flatMap((w) => w.anchors || []).find((a) => a.id === s.id);
  const facts = [event?.outcome, ...storyFacts(state, world, { S: T.S, issueId: s.issueId || null, topic: s.topic || 'house', k: state.week + 1, max: 5 })].filter(Boolean).map((f) => clean(f));
  return by && facts.length ? { voiceId: v.voice_id, outletId: v.outlet, issueId: s.issueId || null, ask: filled({ by, paper: od.name, stance: v.stance, voice: String(v.register || '').replace(/,? in French\b/, ''), subject: clean(s.title, 200), facts }) } : null;
}
/** The caller whose letter waits in the next turn's tray. */
function letterSlot(state, world) {
  const o = (state.openersNext || []).find((x) => x.kind !== 'callback' && card(state, world, x.from));
  if (!o) return null;
  const { name, ...who } = personFor(state, world, o.from);
  const he = who.he_or_she || name.split(' ').slice(-1)[0];
  let gist = null;
  try { gist = openerBody(state, world, o, card(state, world, o.from)).text; } catch { gist = null; }
  const past = (relOf(state, o.from).memory || []).slice(-3).map((m) => `in ${inWeekOf(m.wk)}: ${clean(m.what, 240).replace(/,? (?:in )?week \d+$/, '')}`);
  const twice = (state.lastWrap.people || []).some((x) => x.id === o.from && x.did === TRIED_TWICE) && !past.some((x) => /never called back/.test(x));
  return { slotId: o.slotId, ask: { from: name, ...who, purpose: wantsOf(o.purpose), facts: [gist ? `what ${he} means to say: ${clean(gist, 500)}` : null, twice ? `${he} left word before, and you never called back` : null, ...past].filter(Boolean), you_can: ['call back', 'leave it'] } };
}
/**
 * The one answer to the player's own post on a board that the game master writes: the last under the latest post, because
 * everybody there takes up the words of the one before. What the others said goes with it.
 */
function replySlot(state, world, T) {
  for (const wk of [...T.weeks].reverse()) {
    const all = (state.press.forum?.[wk] || []).filter((x) => x.playerPost && x.npcId && card(state, world, x.npcId));
    const post = last((state.playerPosts?.weeks?.[wk] || []).filter((x) => all.some((f) => f.postId === x.id)));
    if (!post) continue;
    const there = all.filter((f) => f.postId === post.id), f = last(there);
    const before = there.slice(0, -1).map((x) => `${card(state, world, x.npcId).name}: "${answered(x.text, 40)}"`);
    return { wk, slotId: f.slotId, npcId: f.npcId, threadId: post.threadId, ask: { slot: 'reply_1', ...personFor(state, world, f.npcId), title: clean(post.title, 160), post: clean(post.text), ...(before.length ? { before } : {}) } };
  }
  return null;
}
/** What somebody wrote on a board, among the reasons on the page (deeds.js weekDeeds: "he wrote: ..."). */
const onBoard = (x, npcId) => x.kind === 'board' && x.id === npcId;
const theirWords = (b) => /^(?!you )[^":]{1,40} wrote: "/.test(b);
/** What the player could do next, as the game offers it: the desk's own steps, then the pieces that can be written. */
function nextSteps(state, world, word) {
  const steps = String(word || '').split(/For next turn:/)[1]?.split(/\s*\(\d\)\s*/).map((x) => clean(x, 300)).filter(Boolean) || [];
  let pieces = [];
  try { pieces = availableActivities({ ...state, week: state.week + 1, date: weekStart(state.week + 1) }, world).filter((a) => a.available && a.writes).map((a) => label({ kind: a.writes })); } catch { pieces = []; }
  return [...steps, ...(pieces.length ? [`write: ${[...new Set(pieces)].slice(0, 6).join(', ')}`] : []), 'call or write to anyone named here', ...(waiting(state).length ? ['answer an open request'] : [])];
}
function stillOpen(state, world) {
  const p = state.player;
  return [
    ...waiting(state).slice(0, 3).map((q) => `${q.who.name}${q.who.gender === 'f' ? ' (she)' : q.who.gender === 'm' ? ' (he)' : ''}: ${lowerOpen(clean(q.subject, 160))}; an answer is due by ${inWeekOf(q.due)}`),
    ...(p.promises || []).filter((x) => x.status === 'open').slice(0, 2).map((x) => `you promised ${card(state, world, x.to)?.name || 'somebody'}: ${clean(x.text, 160)}${x.due != null ? `; due by ${inWeekOf(x.due)}` : ''}`),
    ...(state.house?.pendingVotes || []).filter((v) => v.week > state.week && v.week <= state.week + 2).slice(0, 1).map((v) => `a vote is coming in ${inWeekOf(v.week)}: ${clean(v.motion, 160)}`),
  ];
}

/**
 * The one request of a turn: what is asked (ctx, as the server and the validator read it) and where each piece goes
 * when it comes back (plan). Everything in ctx is the finished turn's; nothing else goes, and no id of the program's.
 */
export function askTurn(state, world, T) {
  const p = state.player, S = T.S, wrap = state.lastWrap;
  const pages = pickPages(state, world, T);
  const stories = pages.map((x, i) => storySlot(state, world, T, x, `story_${i + 1}`));
  const column = columnSlot(state, world, T, new Set(stories.map((x) => x.subject)));
  const letter = letterSlot(state, world), reply = replySlot(state, world, T);
  // the stories are those of the last week: a front page of the weeks before is another story
  const seeing = (x) => { const i = x.outletId && (x.week ?? state.week) === state.week ? pages.findIndex(({ page }) => page.outlet.id === x.outletId) : -1; return i >= 0 ? { see: `story_${i + 1}` } : reply && onBoard(x, reply.npcId) ? { see: 'reply_1' } : {}; };
  // the answer that is about to be written is not quoted as it stood before; the reason is the post that it answers
  const reasons = (x) => { const left = reply && onBoard(x, reply.npcId) ? x.because.filter((b) => !theirWords(b)) : x.because; return left.length || !reply ? left : [`you wrote: "${spoken(reply.ask.post)}"`]; };
  const told = new Set(stories.map((x) => x.subject));
  // the wire: what stands nowhere else on the page first; the institutions have a panel of their own right beside it
  const wire = [...T.wraps.flatMap((w) => w.anchors || []).filter((a) => a.fired && !told.has(a.title)).map((a) => a.outcome || a.title), ...(wrap.crossings || []).map((x) => x.text)].filter(Boolean).slice(-4);
  const world_ = [...new Set([...wire, ...(wire.length < 2 ? (wrap.institutions || []).map((x) => x.text) : [])].filter(Boolean).map((x) => clean(x, 400)))].slice(0, 4);
  const ctx = {
    turn: { weeks: T.weeks, dates: datesOf(T.weeks), house: houseOf(state, world), seats: `${S.ids.map((k) => `${partyLong(k)} ${S.seats[k]}`).join(', ')}; ${S.majority} for a majority; the government is ${partyLong(S.gov)}, the Prime Minister ${S.pm}` },
    you: { name: `${p.name}, ${playerTag(state, world)}`, called: calledOf(p), ...heShe(p.gender), ...(T.turning.length ? { turning_point: T.turning.map((x) => clean(`${x.say}${x.how ? `. ${x.how}` : ''}`, 400)) } : {}), hours_went_to: T.hours.slice(0, 6).map(hourName), moved: T.moved.slice(0, 5).map((m) => `${m.name}: ${m.from} to ${m.to}${m.why.length ? ` (${m.why.slice(0, 3).map((x) => x[1]).join('; ')})` : ''}`), wrote: wroteOf(state, world, T), ...(T.deeds.length ? { seen_doing: T.deeds.slice(0, 3).map((e) => clean(`${e.what}${e.how ? `. ${e.how}` : ''}`, 400)) } : {}) },
    people: (wrap.people || []).map((x, i) => filled({ slot: `person_${i + 1}`, name: x.name, ...heShe(x.gender), who: x.who, card: x.card, wants: x.wants, did: x.did, because: reasons(x).map((b) => clean(b, 500)), about: x.detail && clean(x.detail, 700), real: x.real ? true : null, ...seeing(x) })),
    advice: wrap.advice ? { due: true, still_open: stillOpen(state, world), can_do: nextSteps(state, world, wrap.advice) } : { due: false },
    ...(letter ? { letter: letter.ask } : {}),
    ...(reply ? { replies: [reply.ask] } : {}),
    stories,
    ...(column ? { column: column.ask } : {}),
    ...(world_.length ? { world: { facts: world_ } } : {}),
  };
  const matters = [...pages.map(({ page, mine }) => (mine ? null : page.lead.issueId)), column?.issueId].filter(Boolean);
  return { ctx, plan: { away: T.away, matters, pages: pages.map(({ page, mine }) => ({ outletId: page.outlet.id, mine })), letter: letter?.slotId || null, reply: reply && { wk: reply.wk, slotId: reply.slotId, npcId: reply.npcId, threadId: reply.threadId }, column: column && { voiceId: column.voiceId, outletId: column.outletId } } };
}

// ------------------------------------------------------------------------------------------------ what comes back
/** Lay the pieces that came back over the desk's words. Returns how many were used. */
export function layTurn(state, world, plan, out) {
  const wrap = state.lastWrap, wk = state.week, keep = (state.wraps[wk] ||= {}), feed = state.press.feed?.[wk];
  const got = (k) => (typeof out?.[k] === 'string' ? out[k].trim() : '');
  let used = 0;
  if (got('week_summary')) { setSummary(state, got('week_summary'), plan.away); used++; }
  if (plan.reply && got('reply_1')) {
    const f = (state.press.forum?.[plan.reply.wk] || []).find((x) => x.slotId === plan.reply.slotId);
    const post = (state.ui?.posts?.[plan.reply.threadId] || []).find((x) => x.forumSlot === plan.reply.slotId);
    if (f) { f.text = got('reply_1'); f.gm = true; used++; }
    if (post) post.body = [got('reply_1')];
    // the page quotes what stands on the board
    const x = f && (wrap.people || []).find((y) => onBoard(y, f.npcId));
    if (x) { x.because = x.because.map((b) => (theirWords(b) ? `${b.split(' wrote: ')[0]} wrote: "${answered(f.text)}"` : b)); x.text = deedText(x); }
  }
  // a person's line opens with the name, as it stands on the page; one that opens otherwise is about somebody else
  (wrap.people || []).forEach((x, i) => { const t = got(`person_${i + 1}`); if (t && t.startsWith(x.name)) { x.text = t; used++; } });
  if (got('gm_advice') && wrap.advice) { wrap.advice = got('gm_advice'); keep.advice = wrap.advice; used++; }
  if (plan.letter && got('letter_body')) { (state.openerBodies ||= {})[plan.letter] = { subject: cap1(got('letter_subject')), body: got('letter_body') }; used++; }
  plan.pages.forEach((where, i) => { if (layStory(state, world, feed, where, { headline: got(`story_${i + 1}_headline`), deck: got(`story_${i + 1}_deck`), body: paras(got(`story_${i + 1}_body`)) })) used++; });
  if (plan.column && got('column')) {
    const text = got('column'), body = paras(text);
    const c = (wrap.commentary || []).find((x) => x.voice_id === plan.column.voiceId);
    const col = feed?.pages.find((x) => x.outlet.id === plan.column.outletId)?.columns?.[0];
    const old = col?.text;
    if (c) { c.text = text; wrap.commentary = [c, ...wrap.commentary.filter((x) => x !== c)]; }
    if (col) { col.text = text; col.body = body; }
    for (const x of feed?.commentariat || []) if (x.text === old || (col && x.voice?.id && x.voice.id === col.voice?.id)) x.text = text;
    if (c || col) used++;
  }
  if (got('world_desk')) { wrap.worldDesk = got('world_desk'); wrap.nextBriefing = wrap.worldDesk; keep.nextBriefing = wrap.worldDesk; used++; }
  // a story that came may have put the player at the head of the riding's paper
  if (feed) { wrap.doorstep = doorstepBeside(state, wrap.doorstep, feed.pages); wrap.reveal = frontPage(feed); keep.headlines = feed.pages.map((x) => x.lead.headline); }
  if (used) wrap.source = 'remote';
  return used;
}
/** One story, on its page and wherever the page's headline is repeated (the wire, the list of front pages). */
function layStory(state, world, feed, where, { headline, deck, body }) {
  const page = feed?.pages.find((x) => x.outlet.id === where.outletId);
  if (!page || !body.length) return false;
  const wk = state.week, before = page.lead.headline, loud = before === before.toUpperCase() && /[A-Z]/.test(before);
  // a story whose headline could not be used runs under the page's own, unless that one is about something else
  if (!headline && where.mine && page.lead.tag !== 'player') return false;
  const text = !headline ? before : loud ? headline.toUpperCase() : headline;
  const lead = { ...page.lead, headline: text, deck: deck || null, body, long: true, gm: true };
  if (where.mine && lead.tag !== 'player') {
    // the riding's news of the week moves down the page, and the small items about the player give way to the story
    lead.tag = 'player'; lead.photo = whoOf(state, world, state.player.id);
    page.stories = [{ headline: before, deck: null, body: page.lead.body.slice(0, 1), byline: null, photo: null, tag: 'riding', long: true }, ...(page.stories || []).filter((x) => x.tag !== 'player')];
  }
  page.lead = lead;
  for (const t of feed.ticker || []) if (t.outletId === where.outletId && t.plain === before) { t.plain = text; t.text = text.toUpperCase(); }
  for (const x of state.press.frontPages?.[wk] || []) if (x.outletId === where.outletId) { x.headline = text; x.tag = lead.tag; }
  for (const x of state.press.recentLeads || []) if (x.week === wk && x.outletId === where.outletId) x.headline = text;
  return true;
}

// ------------------------------------------------------------------------------------------------ the turn's last step
/**
 * Finish the words of a turn: the desk's first, whole; then one request about all of its weeks, and what came of it.
 * @param {object} o wraps: one for each week, the last being state.lastWrap (turn.js resolveWeek); away: the weeks ran
 *   on without the player (a fast-forward); onDesk: called when the desk's turn is whole and before anything is asked
 *   (the game saves there: whoever leaves while waiting keeps the turn); onProgress: the waiting screen's.
 */
export async function tellTurn(state, world, gm, { wraps, away = false, onDesk = null, onProgress = null } = {}) {
  const T = finishDesk(state, world, wraps, away);
  state.lastWrap.source = 'desk';
  if (onDesk) await onDesk(state);
  if (onProgress) onProgress({ step: 19, label: 'The wrap' });
  try {
    const { ctx, plan } = askTurn(state, world, T);
    state.press.told = [...(state.press.told || []).slice(-1), plan.matters];
    const res = await gm.call('world_turn', buildPayload(state, world, 'world_turn', { ctx }));
    if (res?.ok && !res.desk) layTurn(state, world, plan, res.result);
  } catch { /* the desk's turn stands, whole */ }
  return state;
}
