// What people did about the player this turn, and why.
//
// The game knows it already: who was called back and who was not, what a promise came to, how a talk ended, who printed
// the player and who talked the player down. weekDeeds gathers one week's deeds, each with its reasons as plain facts;
// tellPeople picks the few that matter most over the weeks of a turn and words them. Code decides every deed and every
// reason. The desk's words here always stand; the game master may word the same deeds again (turnwords.js).
// Nobody is added to fill the list: in a quiet turn it is short, or empty.
import { card, relOf, traitsOf } from './npc.js';
import { roleOf, ministerTitle } from './who.js';
import { partyWord } from './parties.js';
import { weekStart, longDate } from './time.js';
import { cap1, lowerKeep, lowerOpen, sentences, stopped, truncWords, words } from './util.js';
import { DOC_KINDS } from './rules/writing.js';
import { itsOwn } from './phrases.js';
import { makesSense } from './conversations.js';
import { SOCRED_DEAL } from './rules/balance.js';
import { rngFrom } from './rng.js';
import { act, because as becauseOf } from './acts.js';
import { newWeek } from './rules/claims.js';

const PRON = { f: ['she', 'her', 'her'], m: ['he', 'him', 'his'] };
/** he, him, his; a person whose gender the game does not know is named instead ("Hollis", "them", "their"). */
const pronouns = (gender, name = '') => PRON[gender] || (/^The /.test(name) ? [lowerOpen(name), 'it', 'its'] : [String(name).split(/\s+/).slice(-1)[0] || 'they', 'them', 'their']);
/**
 * The reason from the list of what the player did (acts.js), where there is one. A deed that comes out of how somebody
 * feels about the player is told by the last thing the player did to that person; a deed that answers one act keeps its
 * own words, and carries the act that it answers. A game with the old rules keeps no such list, and nothing changes.
 */
const FEELS = new Set(['beat', 'move']);
function fromActs(state, wk, d) {
  if (!newWeek(state) || !d.id) return null;
  const x = (d.ref && becauseOf(state, d.id, { ref: d.ref, until: wk })) || (FEELS.has(d.kind) && becauseOf(state, d.id, { since: wk - 26, until: wk }, { him: pronouns(d.gender, d.name)[1] })) || null;
  if (!x) return null;
  const { line, ...a } = x;
  return { act: a, ...(FEELS.has(d.kind) ? { because: [line, ...d.because].slice(0, 2) } : {}) };
}
/** What the player did this week that somebody is about to answer, written down before the answers are gathered. */
export function weekActs(state, { promises = [], lapsed = [] } = {}) {
  if (!newWeek(state)) return;
  for (const r of promises) { const pr = (state.player.promises || []).find((x) => x.id === r.id); if (pr && ['kept', 'tried', 'broken'].includes(r.kind)) act(state, pr.to, { k: r.kind, n: matter(pr.text), ref: pr.id }); }
  for (const s of lapsed) act(state, typeof s.from === 'string' ? s.from : s.from?.id, { k: 'left', n: null, ref: s.id });
}
/** The text of a promise as a matter: "Attend the vote" is not one, and stands in inverted commas. */
const matter = (t) => (t ? `"${lowerOpen(String(t).replace(/[."\s]+$/, '').replace(/"/g, '\''))}"` : null);
/** An outlet's name in a sentence: "the Toronto Sun", "The Globe and Mail", "Le Devoir", "CBC Television". */
export const thePaper = (name) => (!name ? 'the paper' : /^(?:The|Le|La)\s|^(?:L['’]|CBC|CTV|Radio|Maclean|Saturday Night|Southam|Alberta Report)/.test(name) ? name : `the ${name}`);
const dayOf = (wk) => longDate(weekStart(wk), false).replace(/ \d{4}$/, '');
/** Does the player hold a seat in the House or seek one? Only then is anybody a rival for the player's nomination. */
const runs = (p) => ['mp', 'candidate'].includes(p.position || 'mp');
const HOME = { association_president: 'president of your riding association', treasurer_agent: 'treasurer of your riding association', legislative_assistant: 'your legislative assistant', constituency_staff: 'who runs your riding office', local_rival: 'who wants your nomination', family: 'your family', pmo_confidant: 'of the Prime Minister\'s Office' };

// ------------------------------------------------------------------------------------------------ what was asked of the office
/** The matter of a request in a few words, for "called back about ...": by its kind (office.js REQUESTS). */
const MATTER = {
  pension: (h) => `${h} pension cheque`, immigration: (h) => `${h} family's sponsorship`, ui: (h) => `${h} unemployment claim`, passport: (h) => `${h} passport`, veterans: (h) => `${h} disability pension`,
  farm: () => 'the Farm Credit loan', post: () => 'the village post office', grant: () => 'the grant for the arena', tax: (h) => `${h} tax reassessment`, complaint: () => 'your vote', wharf: () => 'the government wharf',
  licence: (h) => `${h} fishing licence`, branchline: () => 'the branch line', graincars: () => 'the grain cars', french: () => 'service in French', student: (h) => `${h} student loan`, customs: (h) => `${h} truck at the border`,
  housing: () => 'the housing co-op', noise: () => 'the aircraft noise', citizenship: (h) => `${h} citizenship ceremony`, smallbiz: () => 'a loan for the hardware store', band: () => 'a housing allocation from Indian Affairs', flood: () => 'the flood claims',
};
const ASKER = { pension: 'a pensioner', immigration: 'who runs the corner store', ui: 'laid off at the plant', veterans: 'a veteran', farm: 'who farms in the riding', grant: 'of the arena board', tax: 'a contractor', complaint: 'a party member for thirty years', layoff: 'who wrote for the local at the plant', student: 'a student', housing: 'of the housing co-op', smallbiz: 'who owns the hardware store' };
const matterOf = (q, his) => (MATTER[q.kind] ? MATTER[q.kind](his) : lowerOpen(q.subject || 'the matter'));
const BY_HAND = { call: (him, m) => `you called the department yourself about ${m}, and it was sorted`, letter: (him, m) => `you wrote to the minister about ${m}, and it was sorted`, visit: (him, m) => `you went to see ${him} about ${m}, and it was sorted` };
const TRIED = { call: (him, m) => `you called the department about ${m}, and it did not move`, letter: (him, m) => `you wrote to the minister about ${m}, and it did not move`, visit: (him, m) => `you went to see ${him} about ${m}, and it did not move`, staff: (him, m) => `your office tried to settle ${m}, and it did not move`, aide: (him, m) => `your office tried to settle ${m}, and it did not move` };
// two people never do the same thing in the same words: the wordings go round, first to last
const GAVE_UP = ['has stopped waiting for your office', 'is telling the neighbours that nobody called', 'has taken the matter to somebody else'];
const PLEASED = ['is telling the neighbours you came through', 'speaks well of you at the coffee counter', 'has put your name in the window'];

function requestDeeds(state, wk) {
  const o = state.player.office || {};
  const out = [];
  const done = new Map((o.requestLog || []).filter((l) => l.week === wk).map((l) => [l.subject, l]));
  for (const q of o.requests || []) {
    const name = q.who?.name || (q.kind === 'band' ? 'The band council' : null);
    if (!name || q.status === 'open') continue;
    const [he, him, his] = pronouns(q.who?.gender, name);
    const m = matterOf(q, his), asked = `${he} asked your office for help in the week of ${dayOf(q.week)}`;
    const base = { kind: 'request', id: null, name, gender: q.who?.gender || null, who: ASKER[q.kind] || 'a constituent', card: '', wants: m === 'your vote' ? 'to be heard about your vote' : `an answer about ${m}`, detail: q.text || '' };
    const lapsed = q.due === wk - 1 && ['lapsed', 'solved'].includes(q.status) && !(q.status === 'solved' && q.how !== 'staff');
    const log = done.get(q.subject);
    if (log) {
      const by = log.by || (q.how === 'staff' ? state.player.office?.staff?.riding?.name : null);
      if (q.status === 'solved') out.push({ ...base, weight: 4.5 + q.stakes * 0.8, pool: BY_HAND[q.how] ? PLEASED : null, did: `has an answer from your office`, because: [BY_HAND[q.how] ? BY_HAND[q.how](him, m) : `${by || 'your office'} sorted out ${m} for you`, asked] });
      else if (q.status === 'declined') out.push({ ...base, weight: 4 + q.stakes * 0.8, did: 'was told no, and will remember it', because: [log.by ? `${log.by} said for you that your office could not help with ${m}` : `you told ${him} you could not help with ${m}`, asked] });
      else if (q.status === 'failed') out.push({ ...base, weight: 4 + q.stakes * 0.8, did: 'is still waiting', because: [(TRIED[q.how] || TRIED.staff)(him, m), asked] });
    } else if (lapsed && q.status === 'solved') out.push({ ...base, weight: 3 + q.stakes * 0.5, did: 'got an answer in the end', because: [`${o.staff?.riding?.name || 'your riding office'} took up ${m} when you had not`, asked] });
    else if (lapsed && q.aide?.held) out.push({ ...base, weight: 3.5 + q.stakes * 0.6, did: 'has a letter from your office and no answer', because: [`your office wrote to say it had the file on ${m}, and nothing came after it`, asked] });
    else if (lapsed) out.push({ ...base, weight: 5 + q.stakes, pool: GAVE_UP, did: GAVE_UP[0], because: [`nobody in your office called ${him} back about ${m}`, asked, ...(q.stakes >= 3 ? ['it cost you in the riding'] : [])] });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ people with a card of their own
/** Who this person is to the player, in a few words. */
export function whoIs(state, world, id) {
  const n = card(state, world, id);
  if (!n) return '';
  const p = state.player;
  if (id === state.government?.pm) return 'the Prime Minister';
  if (id === state.parties?.[p.party]?.leaderId) return 'your party\'s leader';
  if (HOME[n.role] && (n.role !== 'local_rival' || runs(p))) return HOME[n.role];
  const paper = world.outletById?.[n.outlet]?.name;
  if (n.kind === 'reporter' || n.role === 'local_editor') return n.role === 'local_editor' ? 'editor of the local paper' : paper ? `of ${thePaper(paper)}` : 'a reporter';
  return ministerTitle(state, world, id) || roleWords(String(roleOf(state, world, id) || n.roleLabel || '').split(';')[0].trim());
}
// labels made for a card (conversations.js POS_CALLERS), as they are said in a sentence
const SAID = { 'National director, the party': 'the party\'s national director', 'Your editor, on the desk': 'your editor', 'Chief steward, the biggest local': 'chief steward of the biggest local', 'Caucus whip, the legislature': 'caucus whip at the legislature' };
const LED = { PC: 'Progressive Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Social Credit Party' };
/** A post as it stands inside a sentence: an office keeps its capitals ("Minister of Finance"), a job does not ("columnist"). */
function roleWords(t) {
  if (SAID[t]) return SAID[t];
  const lead = t.match(/^(Leader|Former leader), (\w+)/);
  if (lead) return `${lead[1].toLowerCase()} of the ${LED[lead[2]] || lead[2]}`;
  return /^(?:M[PL]|MNA|MPP|PMO|Hill|Press|Senator|Minister|Secretary of State|President of the|Speaker of|Prime|Deputy Prime|Attorney|Solicitor|Government|Opposition)/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);
}
/** How this person speaks and what they are like, for whoever writes their words. */
export function cardLine(state, world, id) {
  const n = card(state, world, id);
  if (!n) return '';
  const v = n.voice || {};
  const register = truncWords(String(v.register || '').replace(/^[^:]{3,60}: /, '').replace(runs(state.player) ? /$^/ : / who wants your nomination\b.*$/, ''), 24);
  return [traitsOf(n).slice(0, 3).join(', ').replace(/_/g, ' '), register, v.tics?.[0]].filter(Boolean).join('; ');
}
const personOf = (state, world, id, kind) => {
  const n = card(state, world, id);
  return n?.name && id !== state.player.id ? { kind, id, name: n.name, gender: n.gender || null, real: !!n.real, who: whoIs(state, world, id), card: cardLine(state, world, id), wants: truncWords(n.wants || '', 12) } : null;
};
/** What somebody said, ready to stand inside quotation marks: whole sentences, at most `max` words. */
export function spoken(text, max = 30) {
  const all = sentences(String(text || '').replace(/[“”]/g, '"').replace(/\s*[—–]\s*/g, ', '));
  const out = [];
  for (const x of all) { if (out.length && words([...out, x].join(' ')).length > max) break; out.push(x); }
  let t = out.join(' ');
  if (words(t).length > max) t = `${truncWords(t, max).replace(/[\s,;:…]+$/, '')}...`;
  return t.replace(/"([^"]*)"/g, '\'$1\'').replace(/"/g, '\'');
}
const bare = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** What somebody said in a talk, without the sentences that only hand the player's own words back; `end`: the last of it, where an offer or a request stands. */
function saidBy(text, mine, end) {
  const own = sentences(String(text || '')).filter((x) => !/^\p{L}+\?$/u.test(x) && !(x.match(/["“][^"“”]+["”]/g) || []).some((q) => bare(mine).includes(bare(q))));
  if (!own.length || !end) return spoken(own.length ? own.join(' ') : text);
  const out = [own.pop()];
  while (own.length && words(`${own[own.length - 1]} ${out.join(' ')}`).length <= 20) out.unshift(own.pop());
  return spoken(out.join(' '));
}
/** What somebody answered on a board (a post of press.forum), without the sentences in which they take up somebody else's words. */
export const answered = (f, max) => { const own = ownWords(f); return spoken(own.length ? own.join(' ') : f.text, max); };
const ownWords = (f) => sentences(String(f.text || '')).filter((x) => !/["“”]/.test(x)).map((x) => (f.prevNpcId ? itsOwn(x) : x)).filter(Boolean);
// what a caller wants (conversations.js chooseOpeners gives the purpose as a stage direction), now and afterwards
const CALLS = { 'has the committee\'s week': 'has the committee\'s plans for the week', 'sounds you out over coffee': 'wants to sound you out over coffee', 'checks in before the week': 'wants a word before the week begins', 'worries about the donor list': 'is worried about the donor list', 'calls for comment on a story': 'wants your comment on a story', 'checks the legislature\'s week': 'wants a word about the week in the legislature' };
/** "checks in before the week" as a reason to call: "wants a word before the week begins". */
export const wantsOf = (purpose) => { const t = String(purpose || '').trim(); return CALLS[t] || (/^(?:wants|has|needs|is)\b/.test(t) ? t : 'wants a word'); };
/** The same, afterwards: "wanted a word before the week began". */
export const wantedOf = (purpose) => wantsOf(purpose).replace(/^wants\b/, 'wanted').replace(/^has\b/, 'had').replace(/^needs\b/, 'needed').replace(/^is\b/, 'was').replace(/ begins$/, ' began');

const ENDED = {
  ends_meeting: [7, () => 'cut the talk short'], refuses: [7, () => 'turned you down'], cooler: [7, () => 'came away thinking less of you'], warmer: [6.5, () => 'came away thinking better of you'],
  offers_deal: [6, () => 'made you an offer and is waiting for your answer'], wants_something: [6, () => 'asked something of you and is waiting for your answer'], will_leak: [6.5, () => 'would not promise to keep your talk private'],
  no_change: [5, (his) => `has not made up ${his} mind about you`],
};
// what an offer or a request was, by its name on the books (conversations.js GENERIC_DEALS and GENERIC_ASKS)
const OFFERED = {
  'D-support-post': (he, him, his) => `${he} would put in a word for you with the whip, and you would back ${him} on ${his} file in caucus`,
  'D-trade-cases': (he, him) => `${he} would get two of your oldest cases moving, and you would owe ${him} a favour`,
  'D-joint-release': () => 'a joint statement next week on a matter the two of you share, with both names on it',
};
const ASKED = { 'A-event': (his) => `asked you to appear at one of ${his} events`, 'A-caucus-backing': (his) => `asked you to back ${his} point in caucus`, 'A-attend-vote': () => 'asked you to be in your seat for the next division' };
/** The desk has lines that name a matter of their own ("Cover two House duties for me and ..."): what is on the books is not put beside them. */
const namesItself = (world, x) => (world.cannedLines || []).some((l) => { const head = String(l.text).split('{')[0].trim(); return l.intent === x.intent && (l.archetype || 'any') !== 'any' && head.length > 12 && x.text.includes(head); });
/** Why a note to somebody who does not know the player had no answer (coldmail.js coldRelevance). */
const coldWhy = (why, he) => (why.includes('rude') ? 'it was not a civil note' : why.includes('too short') ? 'it was only a line, and did not say enough to answer' : !why.includes('issue') ? 'it did not say which matter it was about' : `${he} does not know you yet, and the mail is long`);
function talkDeeds(state, world, wk) {
  const out = [];
  for (const t of Object.values(state.threads || {})) {
    const person = personOf(state, world, t.npcId, t.coldAnswer ? 'note' : 'talk');
    if (!person) continue;
    const [he, him, his] = pronouns(person.gender, person.name);
    const said = (t.exchanges || []).filter((x) => x.week === wk && x.text);
    const mine = [...said].reverse().find((x) => x.who === state.player.id && !x.aide), theirs = [...said].reverse().find((x) => x.who === t.npcId && !x.staff);
    const forYou = [...said].reverse().find((x) => x.who === state.player.id && x.aide);
    if (t.coldAnswer?.week === wk) {
      const note = [...(t.exchanges || [])].find((x) => x.who === state.player.id);
      const wrote = note && `you wrote to ${him}: "${spoken(note.text)}"`;
      const held = [...(t.exchanges || [])].reverse().find((x) => x.staff);
      if (t.coldAnswer.reply) out.push({ ...person, weight: 5.5, did: 'called back about your note', because: [wrote, 'the message is on your desk, with a time to ring back'].filter(Boolean) });
      else out.push({ ...person, weight: 3.5, did: 'has not answered your note', because: [wrote, t.coldAnswer.held && held ? `${his} office replied: "${spoken(held.text)}"` : coldWhy(t.coldAnswer.why || [], he)].filter(Boolean) });
      continue;
    }
    if (!theirs || t.channel === 'scrum') continue;
    if (!mine && forYou) { out.push({ ...person, weight: 3, did: 'has heard from your office, and not from you', because: [`${he} left this word for you: "${spoken(theirs.text)}"`, `${forYou.aide.name} answered in your name`] }); continue; }
    // what the other person said comes first: the player knows what the player said
    const table = ['offers_deal', 'wants_something'].includes(theirs.intent);
    const words0 = [`${he} said to you: "${saidBy(theirs.text, mine?.text, table)}"`, mine && `you said to ${him}: "${spoken(mine.text)}"`].filter(Boolean);
    const deal = (relOf(state, t.npcId).memory || []).find((m) => m.wk === wk && /^(?:made a deal with you|agreed terms with you): /.test(m.what || ''));
    if (deal) { out.push({ ...person, weight: 8, did: 'has a deal with you', because: [`the two of you settled on this: ${lowerOpen(deal.what.replace(/^[^:]+: /, '').trim())}`, ...(/^made a deal/.test(deal.what) ? [`you owe ${him} a favour for it`] : []), ...words0] }); continue; }
    const [weight, did] = ENDED[theirs.intent] || ENDED.no_change;
    const item = table && !namesItself(world, theirs) && makesSense(state, world, t.npcId, theirs.item) ? theirs.item : null, price = SOCRED_DEAL.terms[item];
    const offer = price ? `${his} price: ${lowerOpen(price.label)}` : OFFERED[item]?.(he, him, his);
    out.push({ ...person, weight, did: ASKED[item] ? `${ASKED[item](his)}, and is waiting for your answer` : did(his), because: [offer, ...words0].filter(Boolean) });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ one week's deeds
const PATRON = { whip: 'deputy_whip', association: 'president', donors: 'treasurer', board: 'chairman', members: 'steward', clients: 'client', principal: 'principal', director: 'director', legislature: 'prov_whip', council: 'city_clerk' };
/**
 * Everything people did about the player in this week, as the week's resolution knows it (turn.js resolveWeek). The
 * second argument holds what the state no longer shows once the week is over: {promises, lapsed (the calls that lapsed),
 * moves, objectives, beats, applause, pages, sources}.
 * @returns {{kind, id, name, gender, who, card, wants, did, because: string[], weight, week}[]}
 */
export function weekDeeds(state, world, { promises = [], lapsed = [], moves = [], objectives = [], beats = [], applause = null, pages = [], sources = [] } = {}) {
  const p = state.player, wk = state.week;
  const out = [...requestDeeds(state, wk), ...talkDeeds(state, world, wk)];
  const add = (id, kind, weight, make) => { const x = personOf(state, world, id, kind); if (!x) return; const [he, him, his] = pronouns(x.gender, x.name); const d = make({ he, him, his, x }); if (d) out.push({ ...x, weight, ...d }); };
  for (const r of promises) {
    const pr = (p.promises || []).find((x) => x.id === r.id);
    if (!pr) continue;
    const what = lowerOpen(pr.text || 'a favour');
    add(pr.to, 'promise', r.kind === 'broken' ? 9 : 8, ({ him }) => ({ did: r.kind === 'broken' ? 'will remember that you broke your word' : 'will remember that you kept your word', ref: pr.id, because: [`you promised ${him}: ${what}`, r.kind === 'broken' ? `it was due by the week of ${dayOf(pr.due ?? wk)} and it was not done` : 'it was done in time'] }));
  }
  for (const s of lapsed) {
    const from = typeof s.from === 'string' ? s.from : s.from?.id;
    add(from, 'call', s.gatekeeper ? 6.5 : 5.5, ({ he }) => ({ did: s.aide?.held ? 'is still waiting for your call' : GIVEN_UP, ref: s.id, because: [`${he} left word because ${he} ${wantedOf(s.purpose)}`, s.aide?.held ? 'your office sent a polite reply, and you never followed it' : 'you never called back'] }));
  }
  for (const m of moves) if (m.action === 'undermine_rival' && m.target === p.id) add(m.npc_id, 'move', 6, ({ he }) => ({ did: 'has been talking you down in the lobby', because: [(p.position || 'mp') === 'mp' ? `${he} is after the same promotion as you` : `${he} counts you as a rival`] }));
  // a general election with the player on the ballot: whoever won the riding from the player, or came second
  const night = (state.elections || []).find((e) => e.kind === 'general' && e.week === wk)?.mine, own = night?.ballot?.find((b) => b.id === p.id), other = own && night.ballot.find((b) => b !== own && b.name);
  if (other) {
    const n = (x) => Number(x).toLocaleString('en-CA'), won = own.votes > other.votes, held = night.was && night.was !== night.winner;
    out.push({ ...(personOf(state, world, other.id, 'count') || { kind: 'count', id: null, name: other.name, gender: null, card: '', wants: '' }), who: `the ${partyWord(state, other.party)} candidate`, weight: 10, did: won ? `came second to you in ${night.name}` : `beat you in ${night.name}`, because: [`the count was ${n(Math.max(own.votes, other.votes))} votes to ${n(Math.min(own.votes, other.votes))}`, held ? `the seat was ${partyWord(state, night.was)} before the vote` : null].filter(Boolean) });
  }
  // who printed the player: the writer of a page that leads on the player, with the line that was quoted
  const stories = state.press?.playerStories?.[wk] || [];
  const turn = Math.floor(wk / (state.settings?.turnWeeks ?? 2));
  for (const pg of pages) {
    const by = pg.lead?.byline;
    if (pg.lead?.tag !== 'player' || !by?.name || by.id === p.id) continue;
    const paper = thePaper(world.outletById?.[pg.outlet?.id || pg.outlet]?.name || pg.outlet?.name);
    // (a page about the count, or about a moment of the player's career, is not about the piece that the same paper printed)
    const st = stories.find((x) => x.outletId === (pg.outlet?.id || pg.outlet) && (x.docId || null) === (pg.lead.docId || null));
    const doc = p.docs?.[st?.docId || pg.lead.docId], what = doc ? lowerKeep(DOC_KINDS[doc.kind]?.label || 'words') : null;
    // the line that the story opens on, or the first of the player's sentences in it
    const line = pg.lead.line || st?.quote || (doc ? (pg.lead.body || []).join(' ').match(/"([^"]{20,})"/)?.[1] : null);
    const known = by.id ? personOf(state, world, by.id, 'press') : null;
    out.push({ ...(known || { kind: 'press', id: null, name: by.name, gender: null, real: !!by.real, who: `of ${paper}`, card: '', wants: '' }), kind: 'press', weight: 6, outletId: pg.outlet?.id || pg.outlet, did: `${FRONT.did[turn % 3]} ${paper}`, because: [what ? FRONT[st || stories.length ? 'shared' : 'alone'][(turn + Math.floor(turn / 3)) % 3](what) : `the story: ${spoken(pg.lead.headline, 16)}`, line ? `${FRONT.line[(turn * 2) % 3]}: "${spoken(line)}"` : null].filter(Boolean) });
  }
  for (const s of sources) if (s.npcId) add(s.npcId, 'source', Math.abs(s.regard || 0) >= 2 ? 6.5 : 4.5, ({ he }) => ({ did: s.how === 'faithful' ? 'has read your piece and has no complaint' : 'has read your piece and is not pleased', because: [QUOTED[s.how] || QUOTED.invented, s.said ? `${he} wrote to you: "${spoken(s.said)}"` : null].filter(Boolean) }));
  for (const o of objectives) {
    const id = o.patron === 'leader' ? state.parties?.[p.party]?.leaderId : p.people?.[PATRON[o.patron]];
    const set = [...(p.objectives || [])].reverse().find((s) => s.patron === o.patron && s.status === o.kind);
    const items = (set?.items || []).filter((i) => (o.kind === 'done' ? i.done : !i.done)).map((i) => lowerOpen(String(i.text || '').replace(/\.$/, ''))).filter(Boolean);
    if (items.length) add(id, 'patron', o.kind === 'done' ? 6.5 : 7, ({ he }) => ({ did: o.kind === 'done' ? 'has nothing left to ask of you this quarter' : 'has not had what you were asked for', because: [`${he} asked for this by the end of the quarter: ${items.slice(0, 2).join('; ')}`, o.kind === 'done' ? 'it was all done' : 'it was not done'] }));
  }
  for (const b of beats) {
    const role = card(state, world, b.npc)?.role, why = role === 'local_rival' && !runs(p) ? null : BEAT_WHY[role]?.[(b.step || 1) - 1];
    if (why) add(b.npc, 'beat', role === 'local_rival' ? 5 : 4, ({ he, his }) => ({ did: String(b.text || '').slice(card(state, world, b.npc).name.length).trim().replace(/\.$/, ''), because: [why({ he, his, open: (p.office?.requests || []).filter((x) => x.status === 'open').length, local: p.meters?.local ?? 50 })] }));
  }
  // the boards: whoever answered the player's own post there
  for (const f of state.press?.forum?.[wk] || []) if (f.playerPost && f.npcId) {
    const post = (state.playerPosts?.weeks?.[wk] || []).find((x) => x.id === f.postId);
    // whoever only repeated the post comes after those who answered it
    add(f.npcId, 'board', ownWords(f).length ? 4.5 : 2, ({ he }) => ({ did: 'answered what you wrote on the board', because: [`${he} wrote: "${answered(f)}"`, post ? `you wrote: "${spoken(post.text)}"` : null].filter(Boolean) }));
  }
  for (const a of (state.player.office?.lobby?.ledger || []).filter((x) => x.week === wk && x.dir === 'in' && x.how)) {
    const ask = (state.player.office.lobby.asks || []).find((x) => x.name === a.name && x.ask === a.ask);
    const x = personOf(state, world, ask?.npcId, 'lobby') || { kind: 'lobby', id: null, name: a.name, gender: null, who: a.role || '', card: '', wants: '' };
    if (!x.name || x.name === a.client || /^\p{Ll}/u.test(x.name)) continue; // a client is not a caller, and "a colleague" is nobody
    const [, him] = pronouns(x.gender, x.name), want = lowerOpen(String(a.ask || '').replace(/\.$/, ''));
    out.push({ ...x, kind: 'lobby', weight: a.how === 'agree' ? 6 : 4, did: a.how === 'agree' ? `is counting on you to deliver for ${a.client}` : a.how === 'listen' ? 'left a card and will be back' : `has told ${a.client} that your door is shut`, because: [`${a.client} wanted this of you: ${want}`, a.how === 'agree' ? `you told ${him} yes` : a.how === 'listen' ? `you heard ${him} out and promised nothing` : `you told ${him} no`] });
  }
  const best = [...(applause?.received || [])].sort((a, b) => b.count - a.count)[0];
  if (best?.count >= 3 && best.names?.[0]) { const id = world._npcByName?.[best.names[0]]?.id || Object.values(world.npcs || {}).find((n) => n.name === best.names[0])?.id; add(id, 'applause', 2.5, () => ({ did: `said "Hear, hear!" to your ${lowerKeep(best.kind || 'speech')}`, because: [`it was one of the first of ${best.count}`] })); }
  for (const o of state.openersNext || []) if (o.kind !== 'callback') add(o.from, 'next', o.kind === 'whip' ? 3.5 : 3, ({ he }) => ({ did: 'has left word at your office', because: [`${he} ${wantsOf(o.purpose)}`] }));
  return out.map(({ ref, ...x }) => ({ ...x, week: wk, ...fromActs(state, wk, { ...x, ref }) }));
}
// an editor may lead on the player turn after turn: the wordings go round, and the facts in them are the same
const FRONT = {
  did: ['put you on the front page of', 'made you the lead story of', 'gave you the front page of'],
  alone: [(what) => `your ${what} gave the paper something to print, and no other paper had it`, (what) => `no other paper had printed your ${what}`, (what) => `the paper had your ${what} to itself`],
  shared: [(what) => `your ${what} gave the paper something to print`, (what) => `there was news in your ${what}`, (what) => `the paper had nothing stronger than your ${what}`],
  line: ['the line the paper used', 'the paper quoted this', 'the words that were printed'],
};
// a call that nobody returned: the caller has done with it, unless there is a new letter from the same person
const GIVEN_UP = 'will not be the first to call again';
export const TRIED_TWICE = 'has left word a second time';
const QUOTED = { faithful: 'the words were printed as they were said', clipped: 'half of the sentence was printed', burned: 'the talk was on background and the name was printed', invented: 'the words in print were never said' };
// why each step of a storyline is taken (npc.js advanceStorylines has the steps, in this order)
const BEAT_WHY = {
  association_president: [({ he, his }) => `${he} has given the riding association a good part of ${his} life`, ({ he }) => `${he} wants the association left in hands ${he} trusts`, () => 'whoever comes next will choose the executive you have to work with', ({ he }) => `${he} is loyal to the party first and to you second`, ({ he }) => `${he} wanted everybody to hear it at the same time`],
  legislative_assistant: [({ open }) => (open > 1 ? `there are ${open} people waiting for an answer from your office` : 'the files do not read themselves'), () => 'somebody who can write a brief is soon noticed on the Hill', () => 'a minister\'s office can pay more than yours', () => 'the other office will not wait for ever', () => 'the work in your office is worth staying for'],
  local_rival: [({ he }) => `${he} wants your nomination, and that is where the members eat`, ({ he }) => `${he} wants your nomination, and everybody reads the letters page`, () => 'whoever signs up the members owns the nomination meeting', ({ he }) => `${he} wants to know how soon you can be challenged`, ({ local }) => (local >= 55 ? 'you stand too well at home to be attacked yet' : 'you have slipped at home, and it has been noticed')],
};

// ------------------------------------------------------------------------------------------------ the few that matter
const CAP = { press: 1, beat: 1, applause: 1, move: 1 };
const sentence = (t) => stopped(cap1(String(t || '').trim()));
/** The name, with who that is to the player where the rest of the line does not say it ("Alex Jupp, MP for Mississauga North,"). */
function named(d) {
  const who = String(d.who || '').trim();
  const tail = who.toLowerCase().split(/\s+/).slice(-3).join(' ');
  if (!who || `${d.did} ${d.because.join(' ')}`.toLowerCase().includes(tail)) return d.name;
  return /^of /.test(who) ? `${d.name} ${who}` : `${d.name}, ${who},`;
}
/** The desk's words for a deed: the name, what the person did, and as many of the reasons as fit in fifty-odd words. */
export function deedText(d, max = 56) {
  const first = `${named(d)} ${d.did}.`;
  let t = first;
  for (const b of d.because) { const n = `${t} ${sentence(b)}`; if (words(n).length > max && t !== first) break; t = n; }
  return t;
}
/**
 * The people of a turn: the deeds of all its weeks, the strongest first; each person once, at most two of a kind.
 * @returns {{id, name, gender, who, card, wants, kind, did, because, text, week, outletId?, real?}[]}
 */
export function tellPeople(state, world, deeds, { max = 5 } = {}) {
  const last = Math.max(0, ...deeds.map((d) => d.week || 0));
  const order = [...deeds].filter((d) => d?.name && d.did && d.because?.length)
    .map((d, i) => ({ d, i, w: d.weight - Math.min(1.5, (last - (d.week || last)) * 0.25) })).sort((a, b) => b.w - a.w || a.i - b.i);
  const seen = new Set(), kinds = {}, used = new Set(), out = [];
  // whoever has left word again since the player did not call back has not given up
  const again = new Set(deeds.filter((d) => d.kind === 'next' && (d.week || last) === last).map((d) => d.id));
  for (const { d } of order) {
    if (out.length >= max) break;
    const key = d.name.toLowerCase();
    if (seen.has(key) || (kinds[d.kind] || 0) >= (CAP[d.kind] || 2)) continue;
    // the same deed in the same words is not told twice: the next wording of its pool, or the deed waits its turn
    let did = d.kind === 'call' && d.did === GIVEN_UP && again.has(d.id) ? TRIED_TWICE : d.did;
    if (d.pool) { const k = rngFrom(state.seed, 'deed', d.name, d.week || 0).int(0, d.pool.length - 1); did = [...d.pool.slice(k), ...d.pool.slice(0, k)].find((x) => !used.has(x)) || did; }
    if (used.has(did) && ['next', 'board', 'note', 'call'].includes(d.kind)) did = AGAIN[did] || did;
    seen.add(key); kinds[d.kind] = (kinds[d.kind] || 0) + 1; used.add(did);
    const { pool, weight, detail, ...rest } = d;
    // what the player wrote on a board stands on the page once, however many people answered it
    const because = d.because.filter((b) => !(/^you wrote: /.test(b) && used.has(b))).slice(0, 4);
    for (const b of because) used.add(b);
    const x = { ...rest, did, because, ...(detail ? { detail } : {}) };
    out.push({ ...x, text: deedText(x) });
  }
  return out;
}
const AGAIN = { 'has left word at your office': 'would like to hear from you as well', 'answered what you wrote on the board': 'took up your post on the board as well', 'has not answered your note': 'has sent no word about yours either', [GIVEN_UP]: 'has given up on hearing from you', 'is still waiting for your call': 'has had your office\'s reply and nothing more' };
