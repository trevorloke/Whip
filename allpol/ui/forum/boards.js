// The board index and every board's threads (FORUM-UX §1–§3, §8). A busy, living forum for the whole Canadian
// political world of 1979, built each render from the engine's state and views plus the client's own records
// (ui/forum/store.js). Procedure is expressed as separate boards, the way PolUK and PolCan did it. Reading is
// free everywhere; posting costs the hours the engine charges; locked boards say how to get in.
import { st, W, S, g, rng, who, extra, at, weekOfLabel, isoOf, ptag, dayIndex, esc, art } from '../core.js';
import { isSitting, DOC_KINDS, lowerKeep } from '../bridge.js';
import { postsFor, playerThreads, readCount, ui } from './store.js';
import * as C from './chatter.js';

// ------------------------------------------------------------------------------------------------ composer kinds
export const KINDS = {
  qp_question: { label: 'Oral question', doc: 'qp_question', post: 'question', hint: 'One sharp question to the minister on the list (15–90 words). A supplementary goes in the second box.' },
  so43: { label: 'S.O. 43 statement', doc: 'so43', post: 'statement', hint: 'Sixty seconds on something in your riding (40–150 words).' },
  maiden_speech: { label: 'Maiden speech', doc: 'maiden_speech', post: 'post', hint: 'Your first speech in the House: who you are, where you are from, what you came to do (300–800 words).' },
  debate_speech: { label: 'Debate speech', doc: 'debate_speech', post: 'post', hint: 'A speech in the debate (300–1,200 words).' },
  caucus_speech: { label: 'Caucus speech', doc: 'caucus_speech', post: 'post', hint: 'In camera. Say what you could not say in the House (60–300 words).' },
  caucus_submission: { label: 'Caucus committee submission', doc: 'caucus_submission', post: 'post', hint: 'A policy submission to the caucus committee (200–600 words).' },
  press_release: { label: 'Press release', doc: 'press_release', post: 'release', hint: 'For the riding weeklies and the wire (150–400 words). Lead with the news; use a local hook.' },
  statement: { label: 'Public statement', doc: 'statement', post: 'post', hint: 'A statement to the press (80–300 words).' },
  op_ed: { label: 'Op-ed', doc: 'op_ed', post: 'post', hint: 'An opinion piece for a daily paper (600–900 words). One argument, your own voice, a local example.' },
  news_story: { label: 'News story for your outlet', doc: 'news_story', post: 'post', hint: 'A news story under your byline (250–800 words). Lead with what happened, source every claim, quote both sides.' },
  column: { label: 'Your column', doc: 'column', post: 'post', hint: 'A column under your name (500–900 words). One argument, reported, in your own voice.' },
  letter: { label: 'Letter to the editor', doc: 'statement', post: 'post', hint: 'A letter for the paper\'s letters page (80–300 words).' },
  callin: { label: 'Phone in to the open-line show', doc: 'statement', post: 'post', hint: 'You are on the air. Keep it short and plain (80–300 words).' },
  pitch_letter: { label: 'Pitch letter to a minister', doc: 'pitch_letter', post: 'post', hint: 'Make the case for your riding\'s project (150–500 words).' },
  town_hall: { label: 'Town hall remarks', doc: 'town_hall', post: 'post', hint: 'Remarks to a town hall in the riding (150–600 words).' },
  post: { label: 'Post (not judged)', doc: null, post: 'post', hint: 'An in-character post. Not judged by the game master; it moves nothing, but people read it.' },
  gm: { label: 'Question for the GM', doc: null, post: 'post', hint: 'Out of character: ask the game master about the rules, the period or your position.' },
  suggestion: { label: 'Suggestion', doc: null, post: 'post', hint: 'An idea for the game. It is kept with your save.' },
};
export const kindHours = (k) => (KINDS[k]?.doc ? DOC_KINDS[KINDS[k].doc]?.hours ?? 1 : 0);
export const kindBand = (k) => (KINDS[k]?.doc ? DOC_KINDS[KINDS[k].doc]?.wordBand || null : null);

// ------------------------------------------------------------------------------------------------ context
function ctx() {
  const s = st(), w = W();
  const p = s.player;
  const r = w.ridingById[p.ridingId];
  return { s, w, p, r, week: s.week, sitting: isSitting(w, s.week), gov: p.party === s.government?.party, region: r?.region, prov: r?.prov, ...roleFlags(s) };
}
/**
 * What the player's position lets them see and do (owner feedback 7 Dec): only MPs sit in the House; caucus is for
 * MPs and Senators of the party; the PMO for ministers and government staffers; cabinet and the department for
 * ministers; a journalist belongs to no party room.
 */
export function roleFlags(s = st()) {
  const p = s.player, pos = p.position || 'mp';
  const gov = p.party === (s.government?.party || 'PC');
  const mp = pos === 'mp';
  const cabinet = (mp || pos === 'senator') && (s.government?.pm === p.id || (p.posts || []).some((x) => /minister|cabinet/i.test(x.post || '')) || !!p.minister);
  return { mp, gov, cabinet, partyMember: pos !== 'media', caucus: mp || pos === 'senator', pmo: gov && (cabinet || pos === 'staffer'), media: pos === 'media', govParty: s.government?.party || 'PC' };
}
const weeksBack = (n, from = st().week) => Array.from({ length: n }, (_, i) => from - i).filter((x) => x >= 1);
const sittingWeeks = (n) => { const w = W(); return weeksBack(30).filter((x) => isSitting(w, x)).slice(0, n); };
let pid = 0;
/** A post shaped for ART's post(): author resolved to a Who. */
function P(kind, authorId, week, day, time, body, extra2 = {}) {
  const author = typeof authorId === 'object' ? authorId : authorId ? who(authorId) : null;
  return { id: extra2.id || `g${week}_${day}_${pid++}`, kind, author, at: at(week, day, time), body, ...extra2 };
}
/**
 * The week's talk, written by the Game Master (or by the engine's copy desk in desk mode) and kept in the save:
 * one thread per topic on a board, each post a member or reporter arguing about what actually happened that week,
 * including replies to what the player wrote (owner feedback 7 Dec: the people here post much more, and answer you).
 */
function talkThreads(board, prefix, label) {
  const forum = st().press?.forum || {};
  const out = [];
  for (const wk of Object.keys(forum).map(Number).sort((a, b) => b - a).slice(0, 4)) {
    const by = new Map();
    for (const x of (forum[wk] || []).filter((y) => y.board === board && y.text)) { if (!by.has(x.topic)) by.set(x.topic, []); by.get(x.topic).push(x); }
    let i = 0;
    for (const [topic, posts] of by) {
      const title = String(topic).charAt(0).toUpperCase() + String(topic).slice(1);
      out.push({ id: `${prefix}-talk${wk}-${i}`, title: label ? `${label}: ${title}` : title, starter: who(posts[0].npcId), week: wk, order: 5 - i, tags: posts.some((x) => x.replyTo) ? ['About you'] : ['This week'],
        posts: posts.map((x, j) => P('post', x.npcId, wk, Math.min(4, 2 + Math.floor(j / 2)), `${String(11 + ((i * 2 + j * 3) % 8)).padStart(2, '0')}:${String((7 + j * 17 + i * 11) % 60).padStart(2, '0')}`, String(x.text).split(/\n+/).filter(Boolean), { id: `t${wk}_${x.slotId}` })) });
      i++;
    }
  }
  return out;
}
const CLERK = () => extra('fic_office_of_the_clerk', 'Office of the Clerk', 'House of Commons', {});
const LIBRARY = () => extra('fic_library_research', 'Research Branch', 'Library of Parliament', {});
const HQ = () => { const pa = st().player.party; const [n, r] = C.PARTY_HQ[pa] || C.PARTY_HQ.PC; return extra(`fic_${pa.toLowerCase()}_headquarters`, n, r, { party: pa }); };
const myWhip = (c) => C.whipOf(c.p.party, c.govParty);
const NOT_MP = 'Only Members of Parliament speak and vote in the House. You can watch from the public gallery.';

// ------------------------------------------------------------------------------------------------ the boards
// lock(c) → null | reason; kinds(c) → composer kinds for new threads and replies; threads(c) → ThreadDef[]
const CATS = [
  { id: 'hill', title: 'Arriving on the Hill', desc: 'The Clerk, the Library and the Archives: orientation, reference and history, in character.', boards: [
    { id: 'clerk', name: "The Clerk's Office", icon: 'scroll', desc: 'Swearing-in, your member\'s file, and how this place works.', kinds: () => [], threads: clerkThreads },
    { id: 'library', name: 'The Library of Parliament', icon: 'book', desc: 'Reference: procedure, the 1979 House in figures, the calendar. Every fact carries its confidence.', kinds: () => [], threads: libraryThreads },
    { id: 'archives', name: 'The Archives', icon: 'key', desc: 'Your weeks on the Hill, the divisions and your scrapbook.', kinds: () => [], threads: archiveThreads },
  ] },
  { id: 'parliament', title: 'Parliament', desc: 'The floor of the House, Question Period, statements, bills, committees, the recorded divisions, the Senate and Hansard.', boards: [
    { id: 'commons', name: 'House of Commons: the floor', icon: 'mace', desc: 'Debates on government business: the Address in Reply, bills, the budget. One thread per item.', readable: true, lock: (c) => (!c.mp ? NOT_MP : c.sitting || c.week >= 19 ? null : 'The House does not sit until the Speech from the Throne on 9 October 1979.'), kinds: (c) => !c.mp ? [] : [c.s.house.maidenSpeechOffered && !c.p.maiden.speech ? 'maiden_speech' : null, c.sitting ? 'debate_speech' : null].filter(Boolean), threads: commonsThreads },
    { id: 'business', name: 'Business of the House', icon: 'gavel', desc: 'The Government House Leader\'s Thursday statement; routine proceedings.', kinds: () => [], threads: businessThreads },
    { id: 'qp', name: 'Question Period', icon: 'microphone', desc: 'One thread per sitting week. The whip hands out the slots; the Speaker keeps order (mostly).', kinds: (c) => (c.mp && c.s.house.qpRoster[c.week] && !docDone('qp_question') ? ['qp_question'] : []), threads: qpThreads },
    { id: 'so43', name: 'Statements by Members (S.O. 43)', icon: 'speech', desc: 'Sixty seconds before Question Period: a riding, a tribute, a grievance.', kinds: (c) => (c.mp && c.sitting && !docDone('so43') ? ['so43'] : []), threads: so43Threads },
    { id: 'bills', name: 'Bills: first, second and third reading', icon: 'scroll', desc: 'The Order Paper: government bills by stage. Private members\' bills arrive in a later milestone.', kinds: () => [], threads: billThreads },
    { id: 'committees', name: 'Standing committees', icon: 'people', desc: 'Agriculture; Finance, Trade and Economic Affairs; Transport; External Affairs and National Defence; Justice; Fisheries.', kinds: () => [], threads: committeeThreads },
    { id: 'division', name: 'Recorded Divisions (Yeas and Nays)', icon: 'ballot_box', desc: 'Every recorded vote, how each party voted, and the votes still to come. Members cast theirs here.', kinds: () => [], threads: divisionThreads },
    { id: 'senate', name: 'The Senate', icon: 'courthouse', desc: 'The Red Chamber. Read-mostly: Senators post.', lock: (c) => (c.p.position === 'senator' ? null : 'Senators only may post.'), readable: true, kinds: (c) => (c.p.position === 'senator' ? ['post'] : []), threads: senateThreads },
    { id: 'hansard', name: 'Hansard', icon: 'book', desc: 'The record: what you said in the House, and what was said back.', kinds: () => [], threads: hansardThreads },
  ] },
  { id: 'party', title: 'Your party', desc: 'Private to members of your caucus and party.', show: (c) => c.partyMember, boards: [
    { id: 'caucus', name: 'National caucus (Wednesdays, in camera)', icon: 'people', priv: true, show: (c) => c.caucus, desc: 'Wednesday mornings. What is said here stays here (mostly).', kinds: () => (docDone('caucus_speech') ? ['post'] : ['caucus_speech', 'post']), threads: caucusThreads },
    { id: 'regional_caucus', name: 'Regional caucus', icon: 'map', priv: true, show: (c) => c.caucus, desc: 'Your province\'s caucus members and the regional whip.', kinds: () => ['caucus_speech', 'post'], threads: regionalThreads },
    { id: 'caucus_committees', name: 'Caucus committees', icon: 'quill', priv: true, show: (c) => c.caucus && c.gov, desc: 'Policy committees of the government caucus. Submissions go to the ministers.', lock: (c) => (c.gov ? (c.p.meters.whip < 0 ? 'The whip has to be on side before a caucus committee will hear you.' : null) : 'Government caucus only.'), kinds: () => ['caucus_submission', 'post'], threads: caucusCommitteeThreads },
    { id: 'whip', name: "The Whip's office", icon: 'mace', priv: true, show: (c) => c.caucus, desc: 'Whip notices, vote instructions, pairing and discipline.', kinds: () => ['post'], threads: whipThreads },
    { id: 'pmo', name: "The Prime Minister's Office", icon: 'key', priv: true, show: (c) => c.pmo, desc: 'The Langevin Block. Staff and ministers.', kinds: () => ['post'], threads: pmoThreads },
    { id: 'hq', name: 'Party headquarters', icon: 'dollar', desc: 'Fundraising, membership, policy resolutions and the next convention.', kinds: () => ['post'], threads: hqThreads },
    { id: 'party_forum', name: 'Party forum (grassroots)', icon: 'speech', desc: 'Members across the country: resolutions, complaints, leadership chatter.', kinds: () => ['post'], threads: partyForumThreads },
  ] },
  { id: 'government', title: 'Government', desc: 'The ministry. Departmental announcements are public; cabinet and the departments are for ministers.', boards: [
    { id: 'cabinet', name: 'Cabinet room', icon: 'lock', priv: true, show: (c) => c.cabinet, desc: 'Cabinet and its committees (the inner cabinet first).', kinds: () => ['post'], threads: cabinetThreads },
    { id: 'department', name: 'Your department: the deputy minister\'s office', icon: 'scroll', priv: true, show: (c) => c.cabinet, desc: 'The bureaucracy: briefing notes, memoranda to cabinet, and what the officials will and will not do.', kinds: () => ['post'], threads: departmentThreads },
    { id: 'ministries', name: 'The ministries', icon: 'courthouse', desc: 'Departmental announcements from each minister\'s office.', lock: () => 'Ministers and their parliamentary secretaries post here.', readable: true, kinds: () => [], threads: ministryThreads },
    { id: 'treasury', name: 'Treasury Board and Orders in Council', icon: 'dollar', priv: true, show: (c) => c.cabinet, desc: 'Spending decisions and appointments.', kinds: () => [], threads: () => [] },
  ] },
  { id: 'media', title: 'Press Gallery and media', desc: 'The papers, the wire, radio and television. Note they might be biased.', boards: [
    { id: 'newsstand', name: 'The Newsstand', icon: 'newspaper', desc: 'Several full papers each week: front pages, articles, editorials, columns, letters, cartoons, polls.', href: '#news', kinds: () => [], threads: () => [] },
    { id: 'editorials', name: 'Editorials and polls', icon: 'ballot_box', desc: 'What the papers think and what the pollsters say. Each pollster has a lean; each paper has a stance.', kinds: () => ['letter'], threads: editorialThreads },
    { id: 'releases', name: 'Press releases', icon: 'typewriter', desc: 'Every MP\'s and party\'s releases, one thread each. Only the Game Master answers a release; then it closes.', kinds: () => ['press_release'], threads: releaseThreads },
    { id: 'scrums', name: 'Scrums', icon: 'microphone', desc: 'Outside the Chamber after QP: reporters, notebooks and microphones.', kinds: () => [], threads: scrumThreads },
    { id: 'columns', name: 'Columns and op-eds', icon: 'quill', desc: 'The Commentariat, each with a voice, and your own op-eds: both staffers read them before the paper does.', kinds: (c) => (c.media ? ['news_story', 'column'] : ['op_ed', 'letter']), threads: columnThreads },
    { id: 'letters', name: 'Letters to the editor', icon: 'envelope', desc: 'Readers write in. So can you.', kinds: () => ['letter'], threads: letterThreads },
    { id: 'broadcast', name: 'Radio and television', icon: 'tv', desc: "CBC's The National, Radio-Canada's Téléjournal, CTV News, and the open-line show on your local AM station.", kinds: () => ['callin'], threads: broadcastThreads },
    { id: 'gossip', name: 'Gallery gossip', icon: 'eye', desc: 'What the Press Gallery hears in the corridors. Rumours, confirmed and denied.', kinds: () => [], threads: gossipThreads },
    { id: 'bookshop', name: 'The bookshop', icon: 'book', desc: 'A bookseller near the Hill where members publish memoirs and tracts.', lock: () => 'Writing a book arrives in a later milestone.', readable: true, kinds: () => [], threads: () => [] },
  ] },
  { id: 'country', title: 'Across the country', desc: 'Your riding, the provinces, the cities, the by-elections and the lobbies.', boards: [
    { id: 'riding', name: 'Your riding', icon: 'lamp', desc: 'Casework, the riding association, the local weekly, the in-tray.', kinds: () => ['press_release', 'post'], threads: ridingThreads },
    { id: 'provinces', name: 'The provinces and territories', icon: 'map', desc: 'Premiers, legislatures and provincial elections.', kinds: () => ['post'], threads: provinceThreads },
    { id: 'cities', name: 'The cities', icon: 'bridge', desc: 'Toronto, Montreal, Vancouver, Calgary, Edmonton, Winnipeg, Ottawa, Halifax…', kinds: () => ['post'], threads: cityThreads },
    { id: 'byelections', name: 'By-elections and Elections Canada', icon: 'ballot_box', desc: 'One campaign thread per by-election.', kinds: () => ['post'], threads: byelectionThreads },
    { id: 'lobbies', name: 'Interest groups and lobbies', icon: 'handshake', desc: 'Farmers, the oil patch, labour, business, churches, the fishery.', kinds: () => ['post'], threads: lobbyThreads },
  ] },
  { id: 'world', title: 'The world', desc: 'Foreign affairs as Canada saw them in 1979.', boards: [
    { id: 'foreign', name: 'Foreign affairs', icon: 'globe', desc: 'Embassies, summits, allies, the Commonwealth and the UN.', kinds: () => ['post'], threads: foreignThreads },
  ] },
  { id: 'backrooms', title: 'Back rooms', desc: 'Private: invitation only.', boards: [
    { id: 'pm', name: 'Private messages', icon: 'telephone', priv: true, desc: 'Phone calls, notes passed in the House, letters, meetings and dinners.', href: '#pm', kinds: () => [], threads: () => [] },
    { id: 'groups', name: 'Group chats', icon: 'glass', priv: true, desc: 'Tables and cliques: your regional table, the Press Gallery bar, the Friday flight.', kinds: () => ['post'], threads: groupThreads },
  ] },
  { id: 'ottawa', title: 'Around Ottawa', desc: 'In-character venues where being seen together matters. Chance meetings happen here.', boards: [
    { id: 'venues', name: 'Venues on and off the Hill', icon: 'coffee', desc: 'The Members\' lounge, the Parliamentary Restaurant, the Château Laurier bar, the Rideau Club, the Press Club…', kinds: () => ['post'], threads: venueThreads },
  ] },
  { id: 'gmdesk', title: "The Game Master's Desk", desc: 'The only out-of-character board.', boards: [
    { id: 'gm_ask', name: 'Ask the GM', icon: 'question', desc: 'Questions about the rules, the period or your position.', kinds: () => ['gm'], threads: gmThreads },
    { id: 'gm_suggest', name: 'Suggestions', icon: 'bell', desc: 'Ideas for the game. Kept with your save.', kinds: () => ['suggestion'], threads: () => [] },
  ] },
];
const HIDDEN = 'This room is not open to you in your present position.';
// a board hidden from the player's position is locked (never readable), and left off the index
export const BOARDS = Object.fromEntries(CATS.flatMap((c) => c.boards.map((b) => { const show = (x) => (!c.show || c.show(x)) && (!b.show || b.show(x)); return [b.id, { ...b, show, lock: (x) => (!show(x) ? HIDDEN : b.lock?.(x) || null), readable: b.readable && !b.show && !c.show, cat: c.id, catTitle: c.title }]; })));
export const boardName = (id) => (id === 'regional_caucus' ? regionalName() : id === 'riding' ? ridingBoardName() : BOARDS[id]?.name || id);
function ridingBoardName() { const p = st().player; if (p.ridingDeferred) return 'No riding chosen yet'; const n = W().ridingById[p.ridingId]?.name; const pos = p.position || 'mp'; return `${n}: ${pos === 'mp' ? 'the constituency office' : pos === 'candidate' ? 'the campaign office' : 'home'}`; }
function regionalName() { const r = W().ridingById[st().player.ridingId]; return `${{ ON: 'Ontario', QC: 'Quebec', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'Yukon', NT: 'Northwest Territories' }[r?.prov] || r?.region} ${C.PARTY_ADJ[st().player.party] || ''} caucus`.replace(/\s+/g, ' '); }
function docDone(kind) { const s = st(); return Object.values(s.player.docs).some((d) => d.week === s.week && d.kind === kind && ['judged', 'aide', 'applied', 'held'].includes(d.status)); }

// ------------------------------------------------------------------------------------------------ memo
let memo = { key: null, threads: {} };
function key() { const s = st(); return `${S.version}|${s.week}|${s.phase}`; }
/** Every thread on a board (generated + the player's), newest first, sticky first. */
export function threadsOf(boardId) {
  if (memo.key !== key()) memo = { key: key(), threads: {} };
  if (memo.threads[boardId]) return memo.threads[boardId];
  const b = BOARDS[boardId];
  const c = ctx();
  let list = [];
  if (b && !(b.lock?.(c) && !b.readable && boardId !== 'commons')) { try { list = b.threads(c) || []; } catch (e) { console.warn('board', boardId, e); list = []; } }
  for (const t of playerThreads(boardId)) list.push(playerThreadDef(t));
  for (const t of list) {
    t.board = t.board || boardId;
    const extraPosts = postsFor(t.id).map(resolvePost);
    t.allPosts = [...(t.posts || []), ...extraPosts];
    t.lastWeek = Math.max(t.week || 0, ...postsFor(t.id).map((x) => x.week || 0));
  }
  list.sort((a, b) => (b.sticky ? 1 : 0) - (a.sticky ? 1 : 0) || (b.lastWeek - a.lastWeek) || (b.order || 0) - (a.order || 0));
  memo.threads[boardId] = list;
  return list;
}
export function findThread(id) {
  const [prefix] = String(id).split('-');
  const guess = THREAD_PREFIX[prefix];
  if (guess) { const t = threadsOf(guess).find((x) => x.id === id); if (t) return t; }
  for (const b of Object.keys(BOARDS)) { const t = threadsOf(b).find((x) => x.id === id); if (t) return t; }
  return null;
}
const THREAD_PREFIX = { qp: 'qp', so43: 'so43', rel: 'releases', cau: 'caucus', pmo: 'pmo', cab: 'cabinet', dept: 'department', reg: 'regional_caucus', whip: 'whip', div: 'division', vote: 'division', pt: null, hans: 'hansard', gos: 'gossip', tv: 'broadcast', radio: 'broadcast', ed: 'editorials', poll: 'editorials', col: 'columns', let: 'letters', venue: 'venues', grp: 'groups', prov: 'provinces', city: 'cities', lob: 'lobbies', for: 'foreign', by: 'byelections', bill: 'bills', com: 'committees', cl: 'clerk', lib: 'library', arc: 'archives', hq: 'hq', pf: 'party_forum', min: 'ministries', sen: 'senate', biz: 'business', floor: 'commons', rid: 'riding', scrum: 'scrums', gm: 'gm_ask', ccm: 'caucus_committees' };
function resolvePost(x) {
  const author = x.authorWho || (x.author ? who(x.author) : null);
  return { ...x, author, at: x.at || at(x.week || st().week, x.day ?? 2, x.time || null) };
}
function playerThreadDef(t) {
  return { id: t.id, board: t.board, title: t.title, starter: t.starterWho || who(t.starter), week: t.week, tags: t.tags || [], posts: [], player: true, order: 1, locked: !!t.meta?.locked };
}

// ------------------------------------------------------------------------------------------------ the index
// Subforums (owner feedback 7 Dec: "use subforums to simplify the main index"): these boards sit under a parent on
// the index, listed as links beneath it; the parent's counts and New flag include them.
export const SUBFORUMS = {
  clerk: ['library', 'archives'],
  commons: ['business', 'bills', 'committees', 'hansard', 'senate'],
  qp: ['so43'],
  caucus: ['regional_caucus', 'caucus_committees', 'whip'],
  hq: ['party_forum'],
  cabinet: ['department', 'treasury'],
  editorials: ['columns', 'letters', 'bookshop'],
  broadcast: ['scrums', 'gossip'],
  provinces: ['cities', 'byelections'],
  pm: ['groups'],
};
export const PARENT = Object.fromEntries(Object.entries(SUBFORUMS).flatMap(([p, kids]) => kids.map((k) => [k, p])));
/** The visible subforums of a board, for the index row and the board page. */
export function subforumsOf(id, c = ctx()) {
  return (SUBFORUMS[id] || []).filter((k) => BOARDS[k]?.show(c)).map((k) => { const x = boardSummary(k, c); return { id: k, name: x.name, unread: x.unread, threads: x.threads, posts: x.posts, desc: x.desc, locked: x.locked }; });
}
export function indexView() {
  const c = ctx();
  return CATS.filter((cat) => !cat.show || cat.show(c)).map((cat) => ({
    id: cat.id, title: cat.id === 'party' ? `Your party: ${ptagLong(c.p.party)}` : cat.title, desc: cat.id === 'party' ? `Private to the ${ptagLong(c.p.party)} caucus and party.` : cat.desc,
    boards: cat.boards.filter((b) => BOARDS[b.id].show(c) && !(PARENT[b.id] && BOARDS[PARENT[b.id]].show(c))).map((b) => {
      const x = boardSummary(b.id, c);
      const sub = subforumsOf(b.id, c);
      return sub.length ? { ...x, sub, threads: x.threads + sub.reduce((n, k) => n + k.threads, 0), posts: x.posts + sub.reduce((n, k) => n + k.posts, 0), unread: x.unread || sub.some((k) => k.unread) } : x;
    }),
  })).filter((cat) => cat.boards.length);
}
const ptagLong = (p) => ({ PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' }[p] || p);
export function boardSummary(id, c = ctx()) {
  const b = BOARDS[id];
  const lockReason = b.lock?.(c) || null;
  const ths = b.href ? [] : threadsOf(id);
  const posts = ths.reduce((n, t) => n + t.allPosts.length, 0);
  // the latest thread, signed by its last poster or (a Clerk's record with no author) by whoever started it
  const latestT = ths.filter((t) => t.allPosts.length).sort((a, x) => (x.lastWeek ?? x.week ?? 0) - (a.lastWeek ?? a.week ?? 0))[0];
  const lp0 = latestT ? [...latestT.allPosts].reverse().find((x) => x.author) : null;
  const lp = lp0 || (latestT?.starter ? { author: latestT.starter, at: latestT.allPosts[latestT.allPosts.length - 1]?.at } : null);
  const unread = ths.some((t) => t.allPosts.length > readCount(t.id));
  const special = id === 'newsstand' ? newsstandSummary() : id === 'pm' ? pmSummary() : null;
  return {
    id, name: boardName(id), desc: b.desc, icon: b.icon, private: !!b.priv, threads: special?.threads ?? ths.length, posts: special?.posts ?? posts,
    unread: special ? special.unread : unread, locked: lockReason && !b.readable ? { reason: lockReason } : null,
    latest: special?.latest || (lp && lp.author ? { who: lp.author, threadId: latestT.id, threadTitle: latestT.title, at: lp.at } : null),
  };
}
function newsstandSummary() {
  const s = st();
  const weeks = Object.keys(s.press.feed || {}).map(Number).sort((a, b) => b - a);
  const f = s.press.feed[weeks[0]];
  const lead = f?.pages?.[0];
  return { threads: weeks.length, posts: weeks.reduce((n, w2) => n + (s.press.feed[w2]?.pages?.length || 0), 0), unread: weeks[0] && (ui().seen.news || 0) < weeks[0], latest: lead ? { who: lead.lead.byline || lead.lead.photo, threadId: '', threadTitle: lead.lead.headline, at: lead.dateLine } : null };
}
function pmSummary() {
  const s = st();
  const ts = Object.values(s.threads || {});
  const last = ts.sort((a, b) => (b.lastWeek || 0) - (a.lastWeek || 0))[0];
  const unread = s.inbox.slips.some((x) => !x.answered && x.kind === 'opener');
  return { threads: ts.length, posts: ts.reduce((n, t) => n + (t.exchanges?.length || 0), 0), unread, latest: last ? { who: who(last.npcId), threadId: '', threadTitle: last.topic || 'Conversation', at: `Week ${last.lastWeek ?? s.week}` } : null };
}

// ================================================================================================ thread builders
// Each returns ThreadDef[]: {id, title, starter: Who, week, tags, sticky, stage, posts: Post[], floor?, panel?}

function clerkThreads(c) {
  const p = c.p, r = c.r;
  const sheet = [
    `${p.name}, ${p.age}, ${p.gender === 'f' ? 'Member' : 'Member'} of Parliament for ${r.name} (${r.prov}). ${ptagLong(p.party)}. Elected 22 May 1979; ${p.priorService === 'first' ? 'first term' : p.priorService === 'second' ? 'second term (first elected 1974)' : 'a veteran of three Parliaments or more'}.`,
    `Background: ${(p.background || []).map((b) => b.replace(/_/g, ' ')).join(', ') || '—'}. Traits: ${(p.traits || []).map((t) => t.replace(/_/g, ' ')).join(', ') || '—'}. Languages: English ${p.lang.en ?? 0}/3, French ${p.lang.fr ?? 0}/3.`,
    `Ambitions on file: ${(p.ambitions || []).map((a) => a.replace(/_/g, ' ')).join(', ') || '—'}.`,
    p.bio ? `Biography: ${p.bio}` : 'No biography lodged.',
  ];
  return [
    { id: 'cl-welcome', title: 'Welcome to the 31st Parliament: read this first', starter: CLERK(), week: 1, sticky: true, tags: ['Sticky'], posts: [
      P('post', CLERK(), 1, 0, '09:00', ['Welcome to Ottawa. This is a forum for the whole political world of 1979: the House, your party, the press, the provinces and the back rooms. Go anywhere and read anything. Post wherever your role allows.', 'Each week you have a budget of hours. Writing in the House, to the papers or to caucus costs the hours the form takes; a phone call costs a little; reading is free. Plan the rest of your week in My Office (the Desk). When you are done, End the week: the game master turns the world, the papers come out, and the next week opens.', 'Your words are judged by the game master on a published rubric. Numbers are kept by the game, never by the game master. In Desk mode (offline) your aide reads your work instead, at half strength, and never calls it a flop.', 'The House rises for the summer. It returns with the Speech from the Throne on Tuesday 9 October 1979. Until then you may fast-forward quiet weeks; the calendar stops you when something happens.']),
      P('gm', null, 1, 0, '09:05', ['Out of character, once: everything in AllPol is a work of fiction. Real people of 1979 appear in their public roles; words the game puts in their mouths are invented, not quotations. The newspapers and networks are real outlets of the period, but every story and quote they carry here is invented, and the reporters and many minor characters are fictional.'], { label: 'Game Master' }),
    ] },
    { id: 'cl-oath', title: `Sworn in: ${p.name}, ${r.name}`, starter: CLERK(), week: 1, posts: [
      P('system', null, 1, 0, '10:30', (!p.position || p.position === 'mp' ? `${p.name} took the oath of allegiance before the Clerk and signed the Test Roll as Member for ${r.name}.` : `${p.name} starts work this week (${({ candidate: 'candidate in ' + r.name, senator: 'Senator', staffer: 'party staffer', organiser: 'party organiser', media: 'Press Gallery' })[p.position] || p.position}).`)),
      P('post', p.id, 1, 0, '10:45', ['Thank you. I intend to earn it.']),
    ] },
    { id: 'cl-file', title: `Member's file: ${p.name}`, starter: CLERK(), week: 1, posts: [P('post', CLERK(), 1, 0, '11:00', sheet), ...(p.gmNote ? [P('post', p.id, 1, 0, '11:05', [`For the game master: ${p.gmNote}`])] : [])] },
  ];
}
function libraryThreads(c) {
  const fp = c.w.factpack || [];
  const topics = {};
  for (const f of fp) for (const t of (f.topics || ['general']).slice(0, 1)) (topics[t] ||= []).push(f);
  const out = [{ id: 'lib-procedure', title: 'How the House works: a primer for new members', starter: LIBRARY(), week: 1, sticky: true, tags: ['Sticky'], posts: [
    P('post', LIBRARY(), 1, 0, '09:00', ['The House of Commons sits Monday to Friday when in session. Each day begins with routine proceedings; members may rise under Standing Order 43 to make a short statement; then comes the oral question period, about forty minutes, in which the opposition questions the ministry.', 'Government business follows: bills at first reading (introduced without debate), second reading (the principle), committee and report stage (the detail), and third reading. A recorded division is called when five members rise; the bells ring, and members stand in their places to be counted, the yeas first, then the nays.', 'A minority government survives as long as it keeps the confidence of the House. Defeat on a confidence motion, such as the budget or a want-of-confidence amendment, normally means dissolution and an election.', 'Wednesday mornings belong to the party caucuses, which meet in private. The whip assigns duty, pairs absent members and keeps the list for Question Period.']),
  ] }];
  // one graphic-rich reference post in place of a thread per topic and per province (owner feedback 7 Dec)
  out.push({ id: 'lib-reference', title: 'The reference desk: Canada in 1979 at a glance', starter: LIBRARY(), week: 1, sticky: true, tags: ['Sticky'], locked: true, posts: [
    P('post', LIBRARY(), 1, 1, '09:00', ['Everything a new member asks the Library for in the first month, in one place: the provinces and their premiers, the legislatures, the federal seats, and the reference notes by subject. Each fact carries its confidence.'], { figure: referenceFigure(c, topics) }),
  ] });
  const cal = c.w.calendar || {};
  out.push({ id: 'lib-calendar', title: 'The parliamentary calendar, 1979', starter: LIBRARY(), week: 1, posts: [P('post', LIBRARY(), 1, 2, '10:00', [
    ...(cal.sittings || []).map((x) => `Sitting: ${x.from} to ${x.to} (${x.note || 'session ' + x.session}) [${x.conf}]`),
    ...(cal.holidays || []).slice(0, 8).map((h) => `${h.date}: ${h.name}${h.scope && h.scope !== 'national' ? ` (${h.scope})` : ''} [${h.conf}]`),
    cal.recessNote || '',
  ].filter(Boolean))] });
  return out;
}
const PROV_PARTY_COL = { PC: '#1c3f94', LIB: '#d71920', NDP: '#f37021', SC: '#0b7a3e', PQ: '#3d8fd1', UN: '#7a5c2e' };
/** The reference desk's figure: a province table with legislature bars and premiers, then the notes by subject. */
function referenceFigure(c, topics) {
  const pv = c.w.provincesData || [];
  const fedTotal = pv.reduce((n, x) => n + (x.federalSeats || 0), 0) || 282;
  const bar = (st0, total) => `<span class="ui-ref-bar" role="img" aria-label="${esc(Object.entries(st0 || {}).map(([k, v]) => `${k} ${v}`).join(', '))}">${Object.entries(st0 || {}).map(([k, v]) => `<i style="width:${((100 * v) / Math.max(1, total)).toFixed(1)}%;background:${PROV_PARTY_COL[k] || PROV_PARTY_COL[mapParty(k)] || '#8a8f99'}" title="${esc(k)} ${esc(v)}"></i>`).join('')}</span>`;
  const rows = pv.map((x) => {
    const prem = x.premier?.npcId ? who(x.premier.npcId) : null;
    return `<tr${x.code === c.prov ? ' class="is-mine"' : ''}><th scope="row">${esc(x.name)}</th><td class="ui-ref-prem">${prem ? art.face(prem, { size: 'xs' }) : ''}<span>${esc(x.premier?.name || '—')}${x.premier?.party ? ` <b>${esc(x.premier.party)}</b>` : ''}</span></td><td>${bar(x.standings, x.seatsLegislature)}<small>${esc(x.seatsLegislature)} seats</small></td><td><span class="ui-ref-fed" style="width:${Math.max(4, (100 * (x.federalSeats || 0)) / fedTotal * 2.5).toFixed(0)}%"></span><small>${esc(x.federalSeats)}</small></td><td><span class="ui-ref-temp" style="--t:${Number(x.temperature) || 50}"></span><small>${esc(x.temperature)}</small></td></tr>`;
  }).join('');
  const table = pv.length ? `<figure class="ui-ref"><figcaption>The provinces and territories. Legislature standings as of each one's last general election; federal seats under the 1976 representation order; federal–provincial temperature is a game estimate (0 cold, 100 warm).</figcaption><div class="ui-ref-scroll"><table class="ui-table ui-ref-table"><thead><tr><th scope="col">Province</th><th scope="col">Premier</th><th scope="col">Legislature</th><th scope="col">Federal seats</th><th scope="col">Temperature</th></tr></thead><tbody>${rows}</tbody></table></div></figure>` : '';
  const notes = Object.entries(topics).slice(0, 12).map(([t, list]) => `<details class="ui-ref-notes"><summary>${esc(t.replace(/_/g, ' ').replace(/^./, (m) => m.toUpperCase()))} <small>${list.length} note${list.length === 1 ? '' : 's'}</small></summary><ul>${list.slice(0, 12).map((f) => `<li>${esc(f.text)} <span class="ui-conf">${esc(f.conf || '')}</span></li>`).join('')}</ul></details>`).join('');
  return `${table}${notes ? `<h4 class="ui-ref-h">Reference notes by subject</h4>${notes}` : ''}`;
}
function archiveThreads(c) {
  const out = [];
  for (const wk of weeksBack(40).filter((x) => x < c.week)) {
    const wr = c.s.wraps?.[wk];
    if (!wr) continue;
    const body = [wr.summary || wr.nextBriefing || 'A quiet week.'];
    if (wr.headlines?.length) body.push('Headlines: ' + wr.headlines.slice(0, 3).map((h) => h.text || h.headline || h).join(' · '));
    out.push({ id: `arc-w${wk}`, title: `${weekOfLabel(wk)}: the week in review`, starter: CLERK(), week: wk, posts: [P('gm', null, wk, 6, '18:00', body, { label: 'Week in review', title: weekOfLabel(wk) })] });
  }
  return out;
}

function commonsThreads(c) {
  const out = [];
  if (c.week >= 19) {
    const L = C.leaders();
    const sp = C.officers().speaker;
    const iss = C.liveIssues(19);
    out.push({ id: 'floor-throne', title: 'The Speech from the Throne and the Address in Reply', starter: who(sp), week: 19, stage: 'Debate on the Address', tags: ['Government business'], posts: [
      P('speaker', sp, 19, 1, '15:00', 'Order. I have the honour to inform the House that when this House did attend His Excellency the Governor General this day in the Senate chamber, His Excellency was pleased to make a speech to both Houses of Parliament.'),
      P('post', L.PC, 19, 2, '15:10', [`Mr. Speaker, Canadians voted in May for change. ${C.firstSentence(C.partyLine(iss[0], 'PC') || '')} ${C.firstSentence(C.partyLine(iss[1], 'PC') || '')}`]),
      P('post', L.LIB, 19, 2, '16:05', [`Mr. Speaker, a speech full of studies. ${C.firstSentence(C.partyLine(iss[0], 'LIB') || '')}`], { interjections: ['Some hon. Members: Hear, hear!'] }),
      P('post', L.NDP, 19, 2, '16:40', [`Mr. Speaker, ordinary working people will look in vain in this speech for anything about their jobs or their prices. ${C.firstSentence(C.partyLine(iss[2] || iss[0], 'NDP') || '')}`]),
      P('post', L.SC, 19, 3, '11:20', [`Mr. Speaker, we will judge this government by what it does, not by what it reads from the Throne. ${C.firstSentence(C.partyLine(iss[0], 'SC') || '')}`]),
    ] });
  }
  for (const wk of sittingWeeks(4)) {
    const vote = (c.s.house.divisions || []).find((d) => d.week === wk && !d.confidence) || c.s.house.pendingVotes.find((v) => v.week === wk && !v.confidence);
    if (!vote) continue;
    const r = rng('floor', wk);
    const pcs = C.mpsOf('PC'), libs = C.mpsOf('LIB'), ndps = C.mpsOf('NDP');
    const motion = vote.title || vote.motion;
    out.push({ id: `floor-w${wk}`, title: `Government orders: ${motion}`, starter: who(C.officers().governmentHouseLeader), week: wk, stage: /reading/i.test(motion) ? 'Second reading' : 'Debate', tags: ['Government bill'], posts: [
      P('post', C.officers().governmentHouseLeader, wk, 1, '15:30', [`Mr. Speaker, I move the motion standing in my name: ${lowerKeep(motion)}.`]),
      P('post', r.pick(libs), wk, 1, '15:50', [C.canned('any', { mood: 'hostile', intent: 'cooler', r, vars: { topic: lowerKeep(motion) } }), 'The government has not made its case.']),
      P('post', r.pick(pcs), wk, 2, '11:10', ['Mr. Speaker, the people of my riding sent me here to get things done, and this measure does exactly that.'], { interjections: ['Some hon. Members: Hear, hear!'] }),
      P('post', r.pick(ndps), wk, 2, '11:40', ['Mr. Speaker, we will judge it on whether it helps the people who are hurting. So far, it does not.']),
    ] });
  }
  if (c.week >= 28 || c.s.flags?.budget_tabled) {
    const fin = C.ministerFor('Finance');
    const div = (c.s.house.divisions || []).find((d) => d.id === 'V-1979-12-13');
    out.push({ id: 'floor-budget', title: 'The budget: the Minister of Finance\'s motion, and the NDP subamendment', starter: who(fin), week: 28, stage: 'Budget debate', tags: ['Government bill', 'Breaking'], sticky: c.week === 28, posts: [
      P('post', fin, 28, 1, '20:00', ['Mr. Speaker, I move that this House approves in general the budgetary policy of the government. Short-term pain for long-term gain: the excise on transportation fuels, the mortgage-interest and property-tax credit, and a plan to bring the deficit down.'], { interjections: ['Some hon. Members: Hear, hear!', 'Some hon. Members: Oh, oh!'] }),
      P('post', C.leaders().LIB, 28, 2, '15:20', [C.partyLine(c.w.issueById?.gas_tax, 'LIB') || 'Eighteen cents a gallon. The government should be ashamed.']),
      P('post', 'npc_bob_rae', 28, 2, '16:40', ['Mr. Speaker, I move, seconded by the member for Winnipeg North Centre, that the amendment be amended by adding thereto the words: "and this House unreservedly condemns the government for its betrayal of its election promises."'], { quote: null }),
      ...(div ? [P('system', null, 28, 3, '22:15', `The question was put on the subamendment: yeas ${div.yeas}, nays ${div.nays}. ${div.survived ? 'Negatived. The government survives.' : 'Carried. The government is defeated.'}`)] : [P('whip', myWhip(c), 28, 2, '18:00', 'All members are to be in the House Thursday evening for the vote on the subamendment. No pairs. No exceptions.', { whipLines: 3, title: 'Three-line whip' })]),
    ] });
  }
  return out;
}
function businessThreads() {
  return sittingWeeks(5).map((wk) => {
    const r = rng('biz', wk);
    const gl = C.officers().governmentHouseLeader, ol = C.officers().oppositionHouseLeader;
    const items = r.shuffle(['the Address in Reply', 'second reading of a government bill', 'the supply motion for an opposition day', 'concurrence in committee reports', 'the estimates', 'a take-note debate on energy']).slice(0, 3);
    return { id: `biz-w${wk}`, title: `Business of the House: ${weekOfLabel(wk)}`, starter: who(gl), week: wk, posts: [
      P('post', ol, wk, 3, '15:00', ['Mr. Speaker, would the Government House Leader tell us the business for the rest of this week and next week?']),
      P('post', gl, wk, 3, '15:02', [`Mr. Speaker, this afternoon we will continue with ${items[0]}. Tomorrow we will take up ${items[1]}, and on Monday ${items[2]}.`]),
    ] };
  });
}
function qpThreads(c) {
  const out = [];
  const sp = C.officers().speaker;
  for (const wk of sittingWeeks(6)) {
    const slot = c.s.house.qpRoster[wk];
    const ex = C.qpExchanges(wk, 3);
    const posts = [P('speaker', sp, wk, 1, '14:15', 'Order, please. Oral questions.')];
    ex.forEach((e, i) => {
      posts.push(P('question', e.asker, wk, 1 + (i % 3), `14:${String(16 + i * 4).padStart(2, '0')}`, [e.q], { interjections: e.interjections }));
      posts.push(P('answer', e.answerer, wk, 1 + (i % 3), `14:${String(18 + i * 4).padStart(2, '0')}`, [e.a]));
    });
    if (slot && wk === c.week && !docDone('qp_question')) posts.push(P('system', null, wk, 0, '09:30', `The whip has put ${c.p.name} on the list for ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][dayIndex(slot.day)] || 'this week'}, to the ${who(slot.ministerId)?.role || 'minister'} (${who(slot.ministerId)?.name || ''})${slot.maiden ? ': your maiden question' : ''}.`));
    out.push({ id: `qp-${wk}`, title: `Oral Questions: ${weekOfLabel(wk)}`, starter: who(sp), week: wk, tags: wk === c.week ? ['Breaking'] : [], floor: wk === c.week ? who(ex[0]?.asker) : null, posts, slot: wk === c.week ? slot : null });
  }
  return out;
}
function so43Threads(c) {
  return sittingWeeks(5).map((wk) => {
    const r = rng('so43t', wk);
    const ids = r.shuffle([...C.mpsOf('PC'), ...C.mpsOf('LIB'), ...C.mpsOf('NDP')]).slice(0, 4);
    return { id: `so43-${wk}`, title: `Statements by Members: ${weekOfLabel(wk)}`, starter: who(C.officers().speaker), week: wk, posts: ids.map((id, i) => P('statement', id, wk, i % 5, `14:0${i}`, [C.so43Statement(id, wk, i)])) };
  });
}
function billThreads(c) {
  if (c.week < 19) return [{ id: 'bill-order-paper', title: 'The Order Paper is empty until the House meets', starter: CLERK(), week: 1, posts: [P('system', null, 1, 0, '09:00', 'Bills are introduced when Parliament opens on 9 October 1979. The government\'s legislative programme will be set out in the Speech from the Throne.')] }];
  const iss = C.liveIssues(c.week).filter((i) => ['mortgage_deductibility', 'petro_can', 'freedom_of_information', 'oil_pricing', 'gas_tax'].includes(i.id));
  return iss.map((i, k) => {
    const stage = c.week >= 19 + 2 + k * 2 ? (c.week >= 25 + k ? 'Committee stage' : 'Second reading') : 'First reading';
    const minister = C.ministerOnIssue(i);
    return { id: `bill-${i.id}`, title: `Government measure: ${i.title}`, starter: who(minister), week: 19 + k, stage, tags: ['Government bill'], posts: [
      P('post', minister, 19 + k, 1, '15:00', [`Mr. Speaker, on ${C.issueLabel(i)}: ${C.partyLine(i, 'PC') || 'the government will set out its measure in due course.'}`]),
      P('post', C.mpsOf('LIB')[k] || C.leaders().LIB, 19 + k, 2, '16:00', [C.partyLine(i, 'LIB') || 'We oppose it.']),
      P('system', null, 19 + k, 2, '16:30', `Stage: ${stage}. (Bill numbers and stages are game-generated, not the historical Order Paper.)`),
    ] };
  });
}
function committeeThreads(c) {
  const list = [['agri', 'Agriculture'], ['fin', 'Finance, Trade and Economic Affairs'], ['trans', 'Transport and Communications'], ['ext', 'External Affairs and National Defence'], ['just', 'Justice and Legal Affairs'], ['fish', 'Fisheries and Forestry']];
  const mine = c.p.house?.committee;
  return list.map(([id, name], i) => ({ id: `com-${id}`, title: `Standing Committee on ${name}`, starter: CLERK(), week: Math.max(1, Math.min(c.week, 20 + i)), tags: mine && String(mine).toLowerCase().includes(id) ? ['Your committee'] : [], posts: [
    P('system', null, 20, 1, '09:30', c.week >= 20 ? `The committee met in Room ${112 + i * 5}-N to hear officials and witnesses.` : 'The committee will be struck when the House meets.'),
    ...(c.week >= 20 ? [P('post', rng('com', id).pick(C.mpsOf('LIB')), 20 + (i % 3), 2, '10:15', ['Could the officials tell the committee what this will cost, and who will pay for it?'])] : []),
    ...(mine && String(mine).toLowerCase().includes(id) ? [P('system', null, c.week, 1, '09:00', 'You sit on this committee. Committee work is planned in My Office.')] : []),
  ] }));
}
function divisionThreads(c) {
  const out = [];
  for (const v of c.s.house.pendingVotes || []) {
    out.push({ id: `vote-${v.id}`, title: `To be put: ${v.motion}`, starter: who(myWhip(c)), week: v.week, sticky: true, tags: [v.confidence ? 'Whip notice' : 'Division', ...(v.confidence ? ['Breaking'] : [])], vote: v, posts: [
      P('whip', myWhip(c), v.week, 1, '10:00', `${v.confidence ? 'A confidence vote. ' : ''}The line is ${(c.gov ? String(v.line || 'yea') : String(v.line || 'yea') === 'yea' ? 'nay' : 'yea').toUpperCase()}. ${v.confidence ? 'All members in the House. No pairs.' : 'Members are expected in their places.'}`, { whipLines: v.confidence ? 3 : 2, title: 'Whip notice' }),
      ...(v.playerVote ? [P('system', null, v.week, 2, '11:00', `You have told the whip: ${v.playerVote.toUpperCase()}.`)] : []),
    ] });
  }
  for (const d of [...(c.s.house.divisions || [])].reverse().slice(0, 12)) {
    const byParty = Object.entries(d.byParty || {}).map(([party, x]) => ({ party, yeas: x.yea || 0, nays: x.nay || 0, absent: (x.absent || 0) + (x.abstain || 0) }));
    out.push({ id: `div-${d.id}`, title: `Division: ${d.title || d.motion}`, starter: who(C.officers().speaker), week: d.week, tags: [d.confidence ? 'Breaking' : 'Division'], posts: [
      { id: `div-${d.id}-p`, kind: 'division', at: at(d.week, 3, '22:15'), title: d.title || d.motion, division: { number: d.id.replace(/\D/g, '').slice(-3) || '', motion: d.title || d.motion, yeas: d.yeas, nays: d.nays, carried: d.confidence ? !d.survived : d.yeas > d.nays, byParty }, body: d.playerVote ? [`You voted ${String(d.playerVote).toUpperCase()}.`] : null },
    ] });
  }
  return out;
}
function senateThreads(c) {
  return sittingWeeks(3).map((wk) => ({ id: `sen-w${wk}`, title: `The Senate sits: ${weekOfLabel(wk)}`, starter: CLERK(), week: wk, posts: [P('system', null, wk, 1, '14:00', 'The Senate met and gave first reading to bills from the Commons. The Government Leader in the Senate answered questions from the Liberal majority with courtesy and very little information.')] }));
}
function hansardThreads(c) {
  const out = [];
  const docs = c.p.docs;
  for (const h of [...(c.s.press.hansard || [])].reverse().slice(0, 20)) {
    const d = docs[h.docId];
    if (!d) continue;
    const day = d.kind === 'qp_question' ? c.s.house.qpRoster?.[d.week]?.day ?? 2 : 2;
    const posts = [P(d.kind === 'qp_question' ? 'question' : 'post', c.p.id, h.week || d.week, day, '14:20', [d.text], { title: DOC_KINDS[d.kind]?.label })];
    if (d.qp?.minister_reply) posts.push(P('answer', d.qp.ministerId, d.week, day, '14:24', [d.qp.minister_reply]));
    out.push({ id: `hans-${h.docId}`, title: `${DOC_KINDS[d.kind]?.label || 'Speech'}: ${c.p.name}, ${weekOfLabel(d.week)}`, starter: who(c.p.id), week: d.week, posts });
  }
  if (!out.length) out.push({ id: 'hans-empty', title: 'Hansard: the Debates of the House of Commons', starter: CLERK(), week: 1, posts: [P('system', null, 1, 0, '09:00', 'Nothing of yours is in Hansard yet. When the House sits, your questions, statements and speeches are printed here the next morning.')] });
  return out;
}

function caucusThreads(c) {
  const out = [];
  for (const wk of weeksBack(4)) {
    const sit = isSitting(c.w, wk);
    const r = rng('cau', wk);
    const pcs = r.shuffle(C.mpsOf(c.p.party)).slice(0, 3);
    const whipId = myWhip(c);
    out.push({ id: `cau-w${wk}`, title: sit ? `Wednesday caucus: ${weekOfLabel(wk)}` : `Caucus by conference call: ${weekOfLabel(wk)}`, starter: who(whipId), week: wk, tags: ['Private'], posts: [
      P('post', whipId, wk, 2, '09:30', [`Agenda: the week in the House; ${C.liveIssues(wk)[0]?.title || 'the economy'}; attendance. ${sit ? (c.gov ? 'Members are reminded that the government has no majority. Be in your seats.' : 'Members are reminded that every vote can bring this government down. Be in your seats.') : 'Members are asked to hold their riding events to the weekends where possible.'}`]),
      ...pcs.map((id, i) => P('post', id, wk, 2, `10:${String(5 + i * 12).padStart(2, '0')}`, [C.caucusLine(id, wk, i)])),
      ...(wk >= 25 && c.s.flags?.budget_tabled !== false ? [P('post', C.leaders()[c.p.party], wk, 2, '11:30', [c.gov ? 'We will govern as if we had a majority. Budget day is coming. I need every one of you in the House.' : 'Budget day is coming. Read it, find what hurts people, and be in the House when the bells ring.'])] : []),
    ] });
  }
  return [...out, ...talkThreads('caucus', 'cau')];
}
function regionalThreads(c) {
  const dw = c.p.people.deputy_whip;
  const r = rng('reg', c.week);
  const mates = C.mpsOf(c.p.party).filter((id) => c.w.npcs[id]?.prov === c.prov || c.w.ridingById[c.w.npcs[id]?.ridingId]?.prov === c.prov);
  return weeksBack(3).map((wk) => ({ id: `reg-w${wk}`, title: `${regionalName()}: ${weekOfLabel(wk)}`, starter: who(dw) || who(mates[0]), week: wk, tags: ['Private'], posts: [
    ...(dw ? [P('post', dw, wk, 2, '08:00', [`Breakfast in the Parliamentary Restaurant before caucus. ${r.pick(['Bring your riding numbers.', 'I want to know who is booking the Friday flight.', 'The province is watching us on energy prices.'])}`])] : []),
    ...r.shuffle(mates).slice(0, 2).map((id, i) => P('post', id, wk, 2, `08:${String(10 + i * 7).padStart(2, '0')}`, [C.caucusLine(id, wk, i + 5)])),
  ] }));
}
function caucusCommitteeThreads(c) {
  return ['Energy', 'Economic development', 'Social policy', 'Justice and legal affairs'].map((name, i) => ({ id: `ccm-${i}`, title: `Caucus committee on ${name.toLowerCase()}`, starter: who(rng('ccm', i).pick(C.mpsOf(c.p.party))), week: Math.max(1, c.week - i), tags: ['Private'], posts: [P('post', rng('ccm', i).pick(C.mpsOf(c.p.party)), Math.max(1, c.week - i), 1, '17:30', [`The committee meets Tuesday at 17:30. Submissions on ${name.toLowerCase()} by noon Monday; the minister's staff will attend.`])] }));
}
function whipThreads(c) {
  const out = [];
  const whip = myWhip(c);
  const dw = c.p.people.deputy_whip;
  const lineOf = (v) => { const l = String(v.line || 'yea'); return c.gov ? l : l === 'yea' ? 'nay' : 'yea'; };
  for (const v of c.s.house.pendingVotes || []) out.push({ id: `whip-${v.id}`, title: `${v.confidence ? 'Three-line whip' : 'Whip'}: ${v.motion}`, starter: who(whip), week: v.week, sticky: true, tags: ['Whip notice'], vote: v, posts: [P('whip', whip, v.week, 1, '09:00', `The line is ${lineOf(v).toUpperCase()}. ${v.confidence ? 'Every member in the House for the vote. No pairs. No exceptions.' : 'Members in their places, please.'}`, { whipLines: v.confidence ? 3 : 2, title: 'Whip notice' })] });
  out.push({ id: 'whip-duty', title: 'House duty and pairing', starter: who(dw) || who(whip), week: Math.min(c.week, 19), posts: [P('post', dw || whip, Math.min(c.week, 19), 0, '09:00', [`House duty is twelve hours a sitting week for every ${c.gov ? 'government' : 'caucus'} member: minority rules. If you must be away, ask for a pair through this office; the opposition whips decide whether to grant it. ${c.p.meters.whip < 0 ? 'Your attendance has been noted.' : ''}`])] });
  return out;
}
function hqThreads(c) {
  const r = rng('hq', c.week);
  return [
    { id: 'hq-fund', title: 'PC Canada Fund: the fall dinner circuit', starter: HQ(), week: Math.min(c.week, 12), posts: [P('post', HQ(), Math.min(c.week, 12), 1, '10:00', ['Every riding is asked to hold one fundraising dinner before Christmas. Tickets at $50 and $100. Headquarters will supply a minister for the larger dinners, subject to the House.'])] },
    { id: 'hq-members', title: 'Membership drive and the policy convention', starter: HQ(), week: Math.min(c.week, 15), posts: [P('post', HQ(), Math.min(c.week, 15), 2, '10:00', ['Membership cards are $5. The national executive will set the date of the next general meeting; resolutions from riding associations are welcome.']), P('post', extra('gen_hq_member', r.pick(['Gord Halvorsen', 'Pat Fennell', 'Lise Boucher']), 'Riding association secretary'), Math.min(c.week, 15), 3, '20:10', [C.memberPost('hq', c.week, 1)])] },
  ];
}
function partyForumThreads(c) {
  return weeksBack(4).map((wk, i) => {
    const r = rng('pf', wk);
    const names = ['Doug Ferrier', 'Marion Keats', 'Ron Lesperance', 'Gwen Talbot', 'Hector MacRae', 'Aldo Pirelli', 'Sandra Wiebe', 'Yvon Gagné'];
    const a = extra(`gen_pf_${wk}a`, r.pick(names), 'Party member'), b = extra(`gen_pf_${wk}b`, r.pick(names), 'Party member');
    return { id: `pf-w${wk}`, title: r.pick(['What is the government\'s plan on energy?', 'Signs, money and the next campaign', 'Grassroots resolution: interest rates', 'Is anybody in Ottawa listening?', 'Convention chatter']), starter: a, week: wk, posts: [P('post', a, wk, 1, '19:30', [C.memberPost('a', wk, i)]), P('post', b, wk, 2, '21:05', [C.memberPost('b', wk, i + 3)])] };
  });
}
function ministryThreads(c) {
  const r = rng('min', c.week);
  return r.shuffle(C.ministers()).slice(0, 6).map((id, i) => {
    const wk = Math.max(1, c.week - (i % 3));
    const issue = r.pick(C.liveIssues(wk));
    return { id: `min-${id}-${wk}`, title: `${who(id)?.role || 'Minister'}: a statement`, starter: who(id), week: wk, posts: [P('release', id, wk, 1 + (i % 4), '11:00', [`The minister today reaffirmed the government's approach. ${C.partyLine(issue, 'PC') || ''}`, 'Further details will be announced in due course.'], { releaseFrom: `Office of the ${who(id)?.role || 'Minister'}` })] };
  });
}
function editorialThreads(c) {
  const out = [];
  for (const wk of weeksBack(6).filter((w2) => c.s.press.feed?.[w2]?.pages)) {
    const f = c.s.press.feed[wk];
    if (f.poll) out.push({ id: `poll-w${wk}`, title: `Poll: ${Object.entries(f.poll.national || {}).filter(([k]) => k !== 'OTH').map(([k, v]) => `${ptag(k)} ${v}`).join(', ')} (${f.poll.pollster})`, starter: extra('fic_pollster_desk', f.poll.pollster || 'Pollster', 'Released to the press'), week: wk, tags: ['Poll'], posts: [P('post', extra('fic_pollster_desk', f.poll.pollster || 'Pollster', 'Released to the press'), wk, 4, '06:00', [`National vote intention, decided voters: ${Object.entries(f.poll.national || {}).map(([k, v]) => `${ptag(k) || k} ${v}%`).join(', ')}.`, ...(f.poll.footnote || [])])] });
    for (const pg of f.pages.slice(0, 3)) {
      const od = (c.w.outlets || []).find((o) => o.id === pg.outlet?.id);
      out.push({ id: `ed-${wk}-${pg.outlet?.id}`, title: `${pg.outlet?.name}: editorial, ${weekOfLabel(wk)}`, starter: extra(`fic_ed_${pg.outlet?.id}`, `The editors, ${pg.outlet?.name}`, od?.stance || 'Editorial board'), week: wk, posts: [P('post', extra(`fic_ed_${pg.outlet?.id}`, `The editors, ${pg.outlet?.name}`, 'Editorial board'), wk, 5, '05:00', [`${pg.lead?.headline}.`, ...(pg.lead?.body || []), od?.stance ? `(This paper: ${od.stance}.)` : ''].filter(Boolean), { title: 'Editorial' })] });
    }
  }
  return out;
}
function releaseThreads(c) {
  const out = [];
  for (const wk of weeksBack(4)) {
    const r = rng('rel', wk);
    const posts = [];
    for (const id of r.shuffle([...C.ministers()]).slice(0, 2)) { const i2 = r.pick(C.liveIssues(wk)); posts.push(P('release', id, wk, r.int(0, 4), '10:30', [`${who(id)?.name}, ${who(id)?.role}, said today: ${C.partyLine(i2, 'PC') || ''}`], { title: i2?.title })); }
    for (const party of ['LIB', 'NDP']) { const id = r.pick(C.mpsOf(party)); const i2 = r.pick(C.liveIssues(wk)); posts.push(P('release', id, wk, r.int(0, 4), '13:15', [C.partyLine(i2, party) || ''], { title: i2?.title, releaseFrom: `Office of ${who(id)?.name}, ${{ LIB: "Liberal Party of Canada", NDP: "New Democratic Party" }[party] || ptag(party)}` })); }
    // one thread per release, closed: a release is read, not argued with (owner feedback 7 Dec)
    posts.forEach((x, i) => out.push({ id: `rel-${wk}-${i}`, title: x.title ? `${x.author?.name || 'Release'}: ${x.title}` : `Release from ${x.author?.name || 'an MP'}`, starter: x.author, week: wk, posts: [x], locked: true, tags: ['Press release'] }));
  }
  return out;
}
function scrumThreads(c) {
  const scrums = sittingWeeks(4).map((wk) => {
    const r = rng('scrum', wk);
    const rep = r.shuffle(C.reporters()).slice(0, 3);
    const target = r.pick(C.ministers());
    const issue = r.pick(C.liveIssues(wk));
    return { id: `scrum-${wk}`, title: `Scrum after QP: ${who(target)?.name} on ${C.issueLabel(issue)}`, starter: who(rep[0]), week: wk, scrum: wk === c.week, posts: [
      P('post', rep[0], wk, 2, '15:05', [`Minister, on ${C.issueLabel(issue)}: yes or no?`]),
      P('post', target, wk, 2, '15:06', [C.firstSentence(C.partyLine(issue, 'PC') || 'We are looking at it.')]),
      P('post', rep[1], wk, 2, '15:06', [C.canned('reporter', { mood: 'guarded', intent: 'wants_something', r })]),
      P('post', target, wk, 2, '15:07', ['That is all for today. Thank you.']),
    ] };
  });
  return [...scrums, ...talkThreads('scrums', 'scrum', 'From the Gallery')];
}
function columnThreads(c) {
  const out = [];
  for (const wk of weeksBack(4).filter((w2) => c.s.press.feed?.[w2])) {
    const r = rng('col', wk);
    for (const v of r.shuffle((c.w.voices || []).filter((x) => x.bylineNpcId)).slice(0, 2)) {
      const issue = r.pick(C.liveIssues(wk));
      out.push({ id: `col-${wk}-${v.voice_id}`, title: `${who(v.bylineNpcId)?.name}: ${issue?.title || 'Notes from the Hill'}`, starter: who(v.bylineNpcId), week: wk, posts: [P('post', v.bylineNpcId, wk, 4, '06:00', [`${r.pick(['The trouble in Ottawa this week', 'Here is what nobody on the Hill will say out loud', 'Watch the backbench'])}: ${issue?.title?.toLowerCase()}. The government says "${C.firstSentence(C.partyLine(issue, 'PC') || '')}" The opposition says "${C.firstSentence(C.partyLine(issue, 'LIB') || '')}"`, `${v.stance ? v.stance.charAt(0).toUpperCase() + v.stance.slice(1) + '.' : ''} ${r.pick(['Both sides are counting votes, not ideas.', 'A minority government lives week to week.', 'Christmas is coming and so, I suspect, is an election.'])}`])] });
    }
  }
  return out;
}
function letterThreads(c) {
  return weeksBack(4).map((wk) => {
    const r = rng('let', wk);
    const lines = C.callers(wk, 3).map((t) => t.replace(/^Caller from ([^:]+):\s*/, (m0, town) => `[${town}] `));
    return { id: `let-${wk}`, title: `Letters: ${weekOfLabel(wk)}`, starter: extra('fic_letters_ed', 'The letters editor', 'Letters page'), week: wk, posts: lines.map((t, i) => P('post', extra(`gen_letter_${wk}_${i}`, r.pick(['H. Moreau', 'E. Fraser', 'D. Kowalchuk', 'M. Leblanc', 'J. Peters', 'A. MacNeil']), 'Reader'), wk, 5, `0${6 + i}:00`, [t])) };
  });
}
function broadcastThreads(c) {
  const out = [];
  for (const wk of weeksBack(4).filter((w2) => c.s.press.feed?.[w2]?.tv)) {
    const f = c.s.press.feed[wk];
    out.push({ id: `tv-${wk}`, title: `${f.tv.show || 'The National'}: ${f.tv.lead?.headline || weekOfLabel(wk)}`, starter: f.tv.anchor, week: wk, tv: f.tv, posts: [P('post', f.tv.anchor?.id || f.tv.anchor, wk, 4, '22:00', [f.tv.lead?.text || '', ...(f.tv.items || []).map((x) => `${x.headline}. ${x.text || ''}`)].filter(Boolean))] });
    out.push({ id: `radio-${wk}`, title: `${f.radio?.show || 'The open-line show'}, ${f.radio?.station}: the callers`, starter: f.radio?.host, week: wk, radio: f.radio, posts: [P('post', f.radio?.host?.id || f.radio?.host, wk, 1, '09:05', [C.fill(rng('pat', wk).pick(c.w.templates?.radioPatter || ['You\'re on the air.']))]), ...(f.radio?.callers || []).map((x, i) => P('post', extra(`gen_caller_${wk}_${i}`, `Caller from ${x.from}`, 'Open Line'), wk, 1, `09:${String(10 + i * 6).padStart(2, '0')}`, [x.text]))] });
  }
  return out;
}
function gossipThreads(c) {
  const out = [];
  const col = Object.values(c.w.npcs).find((n) => n.id === 'fic_phil_garneau')?.id || C.reporters()[0];
  for (const wk of weeksBack(5)) {
    const items = (c.s.press.feed?.[wk]?.gossip?.items || []).map((x) => x.text);
    const fill = C.gossipFill(wk, items.length ? 1 : 3);
    out.push({ id: `gos-${wk}`, title: `Gallery Gossip: ${weekOfLabel(wk)}`, starter: who(col), week: wk, posts: [P('post', col, wk, 4, '06:00', [...items, ...fill].map((t) => `• ${t}`))] });
  }
  return out;
}
function ridingThreads(c) {
  const p = c.p;
  const rv = g().view('riding');
  const out = [];
  if (rv.none) return [{ id: 'rid-none', title: 'You have not chosen a riding', starter: who(p.id), week: c.week, sticky: true, tags: ['Sticky'], posts: [
    P('post', p.id, c.week, 0, '09:00', ['You put off choosing a riding, so there is nothing here yet: no constituency office, no association, no local paper and no standing at home. Nothing you do builds a name in any riding until you choose one.'], { figure: '<p><a class="ui-btn" href="#office">Choose a riding from My Office ›</a></p>' })] }];
  out.push({ id: 'rid-office', title: `The constituency office, ${rv.riding.name}`, starter: who(p.staff.secretary) || who(p.id), week: c.week, sticky: true, tags: ['Sticky'], posts: [
    P('post', p.staff.secretary, c.week, 0, '08:45', [`Good morning. ${rv.cases.open} open cases on the desk; the oldest has waited ${rv.cases.oldest} week${rv.cases.oldest === 1 ? '' : 's'}. ${rv.cases.cleared} cleared since the election.`, `Riding account: $${rv.money.riding.toLocaleString('en-CA')}. Donors on the list: ${rv.money.donors.count}.`]),
    ...(p.staff.constituency?.[0] ? [P('post', p.staff.constituency[0], c.week, 0, '09:10', [rng('case', c.week).pick(['Mrs. Pilkey called again about her pension cheque.', 'The Legion wants a letter of congratulations for the anniversary dinner.', 'Two passport files, one UIC appeal and a fellow who wants the post office moved back.', 'The mayor\'s office asked whether you will be at the ribbon-cutting on Saturday.'])])] : []),
  ] });
  out.push({ id: 'rid-assoc', title: 'The riding association executive', starter: rv.association.president, week: Math.max(1, c.week - 1), posts: [
    P('post', p.association.presidentNpcId, Math.max(1, c.week - 1), 1, '19:30', [`Association health ${Math.round(rv.association.health)}/100 by my count; ${rv.association.members} members on the books. ${rv.association.health < 40 ? 'People are drifting. Come to a meeting.' : 'The executive is in good heart.'}`]),
    ...(p.people.local_rival ? [P('post', p.people.local_rival, Math.max(1, c.week - 1), 2, '21:00', [rng('rival', c.week).pick(['Some of us wonder whether the member remembers where the riding is.', 'Good turnout at the supper. Pity the MP could not stay.', 'I am only saying what people are saying.'])])] : []),
  ] });
  const lp = (c.s.press.feed?.[c.week - 1]?.pages || []).find((x) => x.outlet?.kind === 'weekly');
  if (lp) out.push({ id: `rid-weekly-${c.week - 1}`, title: `${lp.outlet.name}: ${lp.lead.headline}`, starter: lp.lead.byline || who(p.people.local_editor), week: c.week - 1, posts: [P('post', lp.lead.byline?.id || p.people.local_editor, c.week - 1, 3, '06:00', [lp.lead.headline, ...(lp.lead.body || [])])] });
  return out;
}
function provinceThreads(c) {
  const pointer = { id: 'prov-reference', title: 'All the provinces at a glance: see the Library\'s reference desk', starter: LIBRARY(), week: 1, sticky: true, tags: ['Sticky'], locked: true, posts: [P('post', LIBRARY(), 1, 1, '09:00', ['The premiers, the legislatures, the federal seats and the temperature between each capital and Ottawa are on one page in the Library of Parliament: "The reference desk: Canada in 1979 at a glance". Below, a thread for each province with something happening: a provincial election, or your own province.'])] };
  // only provinces with news (an election this year so far) or the player's own keep a thread of their own
  return [pointer, ...(c.w.provincesData || []).filter((pv) => pv.code === c.prov || (pv.nextElection && pv.nextElection <= isoOf(c.week, 6) && pv.nextElection >= '1979-06-04')).map((pv) => {
    const wk = pv.nextElection && pv.nextElection <= isoOf(c.week, 6) && pv.nextElection >= '1979-06-04' ? Math.max(1, Math.min(c.week, weekOfIso(pv.nextElection))) : 1;
    const premier = pv.premier?.npcId ? who(pv.premier.npcId) : pv.premier ? extra(`gen_premier_${pv.code}`, pv.premier.name, `Premier of ${pv.name}`, { party: mapParty(pv.premier.party) }) : CLERK();
    const st0 = Object.entries(pv.standings || {}).map(([k, v]) => `${k} ${v}`).join(', ');
    const posts = [P('post', premier, wk, 1, '11:00', [`${pv.name}: ${pv.seatsLegislature} seats in the legislature (${st0}; ${pv.standingsAsOf}). ${pv.federalSeats} federal seats.`, `Federal–provincial temperature: ${pv.temperature}/100 (a game estimate).`])];
    if (pv.nextEvent?.historicalResult && pv.nextElection && pv.nextElection <= isoOf(c.week, 6)) posts.push(P('system', null, weekOfIso(pv.nextElection), 1, '23:00', `${pv.nextEvent.event}, ${pv.nextElection}: ${Object.entries(pv.nextEvent.historicalResult).map(([k, v]) => `${k} ${v}`).join(', ')} [${pv.conf?.nextElection || 'firm'}].`));
    return { id: `prov-${pv.code}`, title: `${pv.name}${pv.premier ? ` · Premier ${pv.premier.name} (${pv.premier.party})` : ''}`, starter: premier, week: posts.length > 1 ? weekOfIso(pv.nextElection) : 1, tags: pv.code === c.prov ? ['Your province'] : [], posts };
  })];
}
const mapParty = (p) => ({ PC: 'PC', LIB: 'LIB', NDP: 'NDP', SC: 'SC', SoCred: 'SC', 'Social Credit': 'SC', PQ: 'OTH', UN: 'OTH' }[p] || 'OTH');
function weekOfIso(iso) { return Math.max(1, Math.floor((Date.parse(iso) - Date.parse('1979-06-04')) / (7 * 864e5)) + 1); }
function cityThreads(c) {
  return (c.w.citiesData || []).slice(0, 12).map((ct, i) => {
    const mayor = ct.mayor?.npcId ? who(ct.mayor.npcId) : extra(`gen_mayor_${ct.id}`, ct.mayor?.name || 'The mayor', `Mayor of ${ct.name}`);
    return { id: `city-${ct.id}`, title: `${ct.name}: City Hall${ct.mayor?.name ? ` (Mayor ${ct.mayor.name})` : ''}`, starter: mayor, week: Math.max(1, c.week - (i % 5)), posts: [P('post', mayor, Math.max(1, c.week - (i % 5)), 1, '10:00', [`${ct.name} wants its share: transit, housing and the port. Federal–municipal temperature ${ct.temperature}/100 (a game estimate). Next municipal election: ${ct.nextElection || 'not set'}.`])] };
  });
}
function byelectionThreads(c) {
  const out = [];
  if (c.week >= 11) {
    const arc = Object.values(c.s.arcs || {}).find((a) => /prince albert/i.test(a.title || ''));
    const res = (c.w.anchors || []).find((a) => a.id === 'S-1979-11-19-prince-albert');
    const posts = [P('system', null, 11, 3, '12:00', 'John Diefenbaker, member for Prince Albert since 1953, has died. The seat is vacant.'),
      ...(c.week >= 20 ? [P('post', C.leaders()[c.p.party] || C.leaders().PC, 20, 1, '10:00', ['We will fight for Prince Albert. Every member who can spare a weekend should be in Saskatchewan.'])] : []),
      ...(arc ? [P('system', null, c.week, 0, '09:00', `Campaign work for the by-election is planned in My Office (${arc.title}).`)] : []),
      ...(c.week > 25 && res ? [P('system', null, 25, 0, '23:30', c.s.flags?.pa_won ? 'Prince Albert: the PC candidate is elected.' : `Prince Albert: ${res.realOutcome}.`)] : [])];
    out.push({ id: 'by-prince-albert', title: 'Prince Albert by-election (19 November 1979)', starter: CLERK(), week: Math.min(c.week, 25), tags: c.week >= 20 && c.week <= 25 ? ['Breaking'] : [], posts });
  }
  if (c.week >= 12) out.push({ id: 'by-burin', title: 'Burin—St. George\'s by-election (19 September 1979)', starter: CLERK(), week: 16, posts: [P('system', null, 16, 2, '23:00', c.week >= 16 ? 'Roger Simmons (Liberal) holds the seat Don Jamieson left to lead the Newfoundland Liberals [firm].' : 'Polling day is 19 September.')] });
  return out;
}
function lobbyThreads(c) {
  return C.LOBBIES.map((l, i) => ({ id: `lob-${l.id}`, title: `${l.name}: ${c.w.issueById?.[l.issue]?.title || ''}`, starter: extra(`gen_lobby_${l.id}`, l.who, 'Lobby'), week: Math.max(1, c.week - (i % 4)), posts: [P('post', extra(`gen_lobby_${l.id}`, l.who, 'Lobby'), Math.max(1, c.week - (i % 4)), 2, '10:00', [l.text]), P('post', extra('fic_bryce_halloran', 'Bryce Halloran', 'Government relations'), Math.max(1, c.week - (i % 4)), 3, '17:00', ['Happy to set up a meeting with any member who wants to hear more. Lunch is on us.'])] }));
}
function foreignThreads(c) {
  return (c.w.anchors || []).filter((a) => a.week <= c.week && ['foreign', 'international', 'immigration'].includes(a.domain)).map((a) => ({ id: `for-${a.id}`, title: a.title, starter: who(C.ministerFor('External Affairs')), week: a.week, posts: [P('post', extra('fic_wire_service', 'Canadian Wire Service', 'Wire'), a.week, 1, '07:00', [`${a.realOutcome} [${a.conf}]`])] }))
    .concat(c.week >= 1 ? [{ id: 'for-embassy', title: 'The Jerusalem embassy promise', starter: who(C.ministerFor('External Affairs')), week: Math.min(c.week, 22), posts: [P('post', C.ministerFor('External Affairs'), 2, 1, '11:00', [C.partyLine(c.w.issueById?.embassy, 'PC') || '']), P('post', C.leaders().LIB, 2, 2, '15:00', [C.partyLine(c.w.issueById?.embassy, 'LIB') || ''])] }] : []);
}
function groupThreads(c) {
  const r = rng('grp', c.week);
  const pcs = r.shuffle(C.mpsOf(c.p.party).filter((id) => c.w.ridingById[c.w.npcs[id]?.ridingId]?.prov === c.prov)).slice(0, 3);
  const reps = r.shuffle(C.reporters()).slice(0, 3);
  return [
    { id: 'grp-table', title: `The ${regionalName().replace(/ \S+ caucus$/, '')} ${C.PARTY_ADJ[c.p.party] || ''} table, Parliamentary Restaurant`, starter: who(pcs[0]), week: c.week, tags: ['Private'], posts: pcs.map((id, i) => P('chat', id, c.week, 1, `12:${String(10 + i * 5).padStart(2, '0')}`, [r.pick(['Who has the whip\'s ear this week?', 'Soup is cold again.', 'Did anyone else get the call from the PMO?', 'My riding president wants a minister for the dinner. Fat chance.', 'Is it true about the Créditistes?'])])) },
    { id: 'grp-gallery-bar', title: 'The Press Gallery bar (members welcome, nothing on the record)', starter: who(reps[0]), week: c.week, tags: ['Private'], posts: reps.map((id, i) => P('chat', id, c.week, 3, `18:${String(10 + i * 9).padStart(2, '0')}`, [C.canned('reporter', { mood: r.pick(['friendly', 'neutral']), r })])) },
    { id: 'grp-flight', title: 'The Friday flight home', starter: who(c.p.id), week: c.week, tags: ['Private'], posts: [P('chat', r.pick(C.mpsOf('LIB')), c.week, 4, '17:40', ['Same row as last week. Do you people never go home?'])] },
  ];
}
export const VENUES = [
  { id: 'lounge', name: "The Members' lounge", channel: 'meeting', desc: 'Leather chairs behind the Chamber. Members only.' },
  { id: 'restaurant', name: 'The Parliamentary Restaurant', channel: 'meeting', desc: 'Sixth floor, Centre Block. The soup is famous; so are the conversations.' },
  { id: 'chateau', name: 'The Château Laurier bar', channel: 'dinner', desc: 'Where the Hill goes after the bells.' },
  { id: 'rideau', name: 'The Rideau Club', channel: 'dinner', desc: 'Old Ottawa, old money, old leather.' },
  { id: 'pressclub', name: 'The National Press Club', channel: 'meeting', desc: 'Reporters, cheap beer and long memories.' },
  { id: 'embassy', name: 'An embassy reception, Rockcliffe', channel: 'meeting', desc: 'Canapés, diplomats, and a minister or two.' },
  { id: 'legion', name: 'The Legion hall back home', channel: 'meeting', desc: 'Saturday night in the riding. Everybody knows the MP.' },
  { id: 'curling', name: 'MPs\' curling, the Rideau rink', channel: 'meeting', desc: 'Cross-party, mostly friendly, very competitive.' },
];
function venueThreads(c) {
  const rooms = VENUES.map((v, i) => {
    const r = rng('venue', v.id, c.week);
    const pool = v.id === 'pressclub' ? C.reporters() : v.id === 'legion' ? Object.values(c.p.people).filter(Boolean) : v.id === 'curling' ? [...C.mpsOf('PC'), ...C.mpsOf('LIB'), ...C.mpsOf('NDP')] : v.id === 'embassy' ? C.ministers() : [...C.mpsOf('PC'), ...C.mpsOf('LIB')];
    const here = r.shuffle(pool).slice(0, 3);
    return { id: `venue-${v.id}`, title: v.name, starter: who(here[0]), week: c.week, venue: v, here, order: 10 - i, posts: [P('system', null, c.week, (i % 5), '19:00', `${v.desc} This week: ${here.map((id) => who(id)?.name).filter(Boolean).join(', ')}.`), ...here.slice(0, 2).map((id, k) => P('chat', id, c.week, (i % 5), `19:${String(15 + k * 10)}`, [r.pick(['Evening.', 'Pull up a chair.', 'You look like a member with something on your mind.', 'Buy a fellow a drink and I will tell you what the whip really thinks.', 'Not here. Too many ears.', 'Have you heard the latest?'])]))] };
  });
  return [...rooms, ...talkThreads('commons', 'venue', 'In the lobbies')];
}
function gmThreads(c) {
  return [{ id: 'gm-faq', title: 'How to play: questions answered', starter: extra('fic_gm', 'The Game Master', 'Out of character'), week: 1, sticky: true, tags: ['GM'], posts: [P('gm', null, 1, 0, '09:00', ['Ask anything here. In Desk mode (offline) the desk answers from the rulebook; with the AI game master online, questions are answered in the next weekly turn.', 'Quick answers: hours are planned in My Office; writing is judged when you post it and its effects land when the week ends; reading never costs anything; your regard with people shows as words, never numbers; the polls you see are simulated.'], { label: 'Game Master' })] }];
}

// ------------------------------------------------------------------------------------------------ PMO, cabinet, department
const PMO_STAFF = () => extra('fic_pmo_principal_secretary', 'Principal Secretary', "Prime Minister's Office", { party: st().government?.party || 'PC' });
const DEPUTY = (c) => extra('fic_deputy_minister', 'The Deputy Minister', `Deputy minister${c.p.posts?.slice(-1)[0]?.file ? `, ${c.p.posts.slice(-1)[0].file}` : ''}`, {});
const CLERK_PC = () => extra('fic_clerk_privy_council', 'Clerk of the Privy Council', 'Privy Council Office', {});
function pmoThreads(c) {
  return weeksBack(3).map((wk) => { const r = rng('pmo', wk); const iss = C.liveIssues(wk); return { id: `pmo-w${wk}`, title: `Morning issues meeting: ${weekOfLabel(wk)}`, starter: PMO_STAFF(), week: wk, tags: ['Private'], posts: [
    P('post', PMO_STAFF(), wk, 0, '08:15', [`Three things this week. One: ${iss[0]?.title || 'the economy'}. Two: ${iss[1]?.title || 'the House calendar'}. Three: ${r.pick(['the caucus is restless', 'the polls are soft in Ontario', 'the Quebec ministers want to be heard', 'the press gallery smells a story'])}.`, 'Ministers: lines to the issues desk by noon. Nobody freelances in the scrum.']),
  ] }; });
}
function cabinetThreads(c) {
  return weeksBack(3).map((wk) => { const iss = C.liveIssues(wk); return { id: `cab-w${wk}`, title: `Cabinet: ${weekOfLabel(wk)}`, starter: CLERK_PC(), week: wk, tags: ['Secret'], posts: [
    P('post', CLERK_PC(), wk, 3, '09:00', [`Agenda: ${iss.slice(0, 3).map((i) => i.title).join('; ') || 'the fiscal framework'}. Memoranda to cabinet circulate Monday; ministers who want an item added see the Privy Council Office.`, 'Cabinet confidence applies to everything said in this room.']),
  ] }; });
}
function departmentThreads(c) {
  return weeksBack(3).map((wk) => { const r = rng('dept', wk); const i = r.pick(C.liveIssues(wk)) || null; return { id: `dept-w${wk}`, title: `Briefing note: ${i?.title || 'the estimates'}`, starter: DEPUTY(c), week: wk, tags: ['Private'], posts: [
    P('post', DEPUTY(c), wk, 1, '07:30', [`Minister, the department's advice on ${(i?.title ? lowerKeep(i.title) : 'the estimates')}: ${r.pick(['proceed, but slowly; the provinces have not been consulted', 'the cost is higher than the platform assumed', 'it can be done by regulation, without a bill', 'we would recommend a task force first'])}.`, r.pick(['Officials stand ready to draft a memorandum to cabinet.', 'Your exempt staff and the department should not be briefing the press separately.', 'We can have options on your desk by Friday.'])]),
  ] }; });
}
