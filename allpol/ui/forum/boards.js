// The board index and every board's threads (FORUM-UX §1–§3, §8). A busy, living forum for the whole Canadian
// political world of 1979, built each render from the engine's state and views plus the client's own records
// (ui/forum/store.js). Procedure is expressed as separate boards, the way PolUK and PolCan did it. Reading is
// free everywhere; posting costs the hours the engine charges; locked boards say how to get in.
import { st, W, S, g, rng, who, extra, at, weekOfLabel, isoOf, ptag, dayIndex, esc, art } from '../core.js';
import { isSitting, sitsIn, DOC_KINDS, lowerKeep, partyTag, seatsWord, partyLine, ministerOnFile, stopped } from '../bridge.js';
import { postsFor, playerThreads, isUnread, ui } from './store.js';
import { npcHears } from './people.js';
import * as C from './chatter.js';
import { makeRooms, standing } from './rooms.js';
import { makeHomeRooms, HOME_ROOMS } from './homerooms.js';
import { makeCorner, suspendedNotice } from './corner.js';
import { makeConventionBoards } from './convboards.js';
import { instThreads } from './institutions.js';
import { placeName, plainName, PLAIN_WORDS, DISTRICTS } from './names.js';
import { INST_BY_ID, instShown, hasRiding, homeBase, clerkFile, arrivalSnap, boardAccess, hasColumn } from '../bridge.js';
import { recordProvinces, recordCity, hometownClipping, provinceLine, cityLine, instRecord } from './recordposts.js';
import { weekPressers } from '../../engine/gallery.js';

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
  cabinet_memo: { label: 'Memorandum to Cabinet', doc: 'cabinet_memo', post: 'post', hint: 'A memorandum to your colleagues (400–1,500 words): the problem, the options, the department\'s recommendation, what it costs and who will object. Cabinet confidence applies.' },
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
  // the riding, or (with none chosen) home: the region and province are home's, never a placeholder riding's
  const hb = homeBase(s, w), r = hb.riding;
  return { s, w, p, r, week: s.week, sitting: sitsIn(s, w, s.week), gov: p.party === s.government?.party, region: hb.region, prov: hb.prov, ...roleFlags(s) };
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
  const cabinet = boardAccess(s).cabinet;
  // party membership (owner, 7 Dec): an independent has no party rooms and sees the independents' corner instead; a
  // member suspended from caucus still sees the party's rooms, locked, with the way back on the door
  const ms = pos === 'media' ? 'none' : s.membership?.status || (p.party === 'OTH' ? 'independent' : 'member');
  const independent = ms === 'independent', suspended = ms === 'suspended';
  return { mp, gov, cabinet, partyMember: pos !== 'media' && !independent, caucus: (mp || pos === 'senator') && !independent, pmo: gov && (cabinet || pos === 'staffer'), media: pos === 'media', column: hasColumn(s), govParty: s.government?.party || 'PC', independent, suspended, outside: independent || suspended, cardParty: suspended ? s.membership?.home || p.party : p.party };
}
const weeksBack = (n, from = st().week) => Array.from({ length: n }, (_, i) => from - i).filter((x) => x >= 1);
const sittingWeeks = (n) => { const w = W(); return weeksBack(30).filter((x) => sitsIn(st(), w, x)).slice(0, n); };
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
    // one thread per conversation (forumSlots' thread key; older saves grouped by topic)
    for (const x of (forum[wk] || []).filter((y) => y.board === board && y.text)) { const k = x.thread || x.topic; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
    let i = 0;
    for (const [, posts] of by) {
      const topic = posts[0].topic;
      const title = String(topic).charAt(0).toUpperCase() + String(topic).slice(1);
      const textOf = new Map(posts.map((x) => [x.slotId, x.text]));
      out.push({ id: `${prefix}-talk${wk}-${i}`, title: label ? `${label}: ${title}` : title, starter: who(posts[0].npcId), week: wk, order: 5 - i, tags: posts.some((x) => x.replyTo) ? ['About you'] : ['This week'],
        posts: posts.map((x, j) => {
          // an answer carries the line it answers, quoted under the poster's name
          const prevText = x.replyToSlot ? textOf.get(x.replyToSlot) : null;
          const quote = prevText && x.prevNpcId ? { who: who(x.prevNpcId), text: C.firstSentence(prevText) } : null;
          // an answer to the player's own post has the date it has in the player's thread (engine/playerposts.js), after the post
          const own = x.playerPost ? postsFor((st().playerPosts?.weeks?.[wk] || []).find((y) => y.id === x.postId)?.threadId).find((y) => y.forumSlot === x.slotId) : null;
          return P('post', x.npcId, wk, own ? own.day : /\b(dies|died|dead|death|funeral)\b/i.test(topic) ? 4 + Math.min(2, Math.floor(j / 2)) : Math.min(4, (x.playerPost ? 3 : 2) + Math.floor(j / 2)), own ? own.time : `${String(11 + ((i * 2 + j * 3) % 8)).padStart(2, '0')}:${String((7 + j * 17 + i * 11) % 60).padStart(2, '0')}`, String(x.text).split(/\n+/).filter(Boolean), { id: `t${wk}_${x.slotId}`, ...(quote ? { quote } : {}), ...(x.aide ? { title: `Posted in your name by ${x.aide.name}, your ${x.aide.title}` } : {}) });
        }) });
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

// The standing rooms (bills, committees, the Senate, the party rooms, the ministries, by-elections, the lobbies, the
// world desk, PMO, cabinet, the department) are written from the game as it stands: rooms.js.
const R = makeRooms({ P, weeksBack, sittingWeeks, regionalName });
const HR = makeHomeRooms({ P });
const CV = makeConventionBoards({ P });
const CORNER = makeCorner({ P });

// ------------------------------------------------------------------------------------------------ the institutions
// The rooms around politics (owner feedback 7 Dec): each board is a real place with its own record, a reference post
// with graphics, the week's threads and things to do that cost hours (engine/institutions.js, ui/forum/institutions.js).
const instKinds = (id) => (c) => (['bank', 'court', 'auditor', 'fmc'].includes(id) ? (c.media ? ['news_story', ...(c.column ? ['column'] : []), 'post'] : ['statement', 'op_ed', 'post']) : ['post']);
const cap1 = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
function instBoard(id, o = {}) {
  const B = INST_BY_ID[id];
  return { id, name: B.name, icon: B.icon, inst: true, desc: `${cap1(B.plain)}. ${cap1(B.where)}.`, show: () => instShown(st(), W(), id), kinds: instKinds(id), threads: () => [...instRecord(id, instThreads(id, P), P), ...talkThreads(id, B.prefix, null)], ...o };
}
// ------------------------------------------------------------------------------------------------ the boards
// lock(c) → null | reason; kinds(c) → composer kinds for new threads and replies; threads(c) → ThreadDef[]
const CATS = [
  { id: 'hill', title: 'Arriving on the Hill', desc: 'The Clerk, the Library and the Archives: orientation, reference and history, in character.', boards: [
    { id: 'clerk', name: "The Clerk's Office", icon: 'scroll', desc: 'Swearing-in, your member\'s file, and how this place works.', kinds: () => [], threads: clerkThreads },
    { id: 'library', name: 'The Library of Parliament', icon: 'book', desc: 'Reference: procedure, the 1979 House in figures, the calendar. Every fact carries its confidence.', kinds: () => [], threads: libraryThreads },
    { id: 'archives', name: 'The Archives', icon: 'key', desc: 'Your weeks on the Hill, the divisions and your scrapbook.', kinds: () => [], threads: archiveThreads },
  ] },
  // batch 8: each position's own room, written from its running files; only that position sees it
  { id: 'yours', title: 'Where you work', desc: 'Your own place in the political world: the files on your desk and what you did with them.', boards: [
    { id: 'legislature', name: 'Your legislature', icon: 'courthouse', show: (c) => c.p.position === HOME_ROOMS.legislature, desc: 'The provincial order paper, Question Period in the legislature, your bills and the government\'s survival.', kinds: () => ['post'], threads: HR.legislatureThreads },
    { id: 'council', name: 'Council chamber', icon: 'gavel', show: (c) => c.p.position === HOME_ROOMS.council, desc: 'The council agenda, the by-laws, the minutes and the people around the table.', kinds: () => ['press_release', 'post'], threads: HR.councilThreads },
    { id: 'unionhall', name: 'The union hall', icon: 'people', show: (c) => c.p.position === HOME_ROOMS.unionhall, desc: 'The locals, the bargaining table, strike votes and the strike fund.', kinds: () => ['statement', 'post'], threads: HR.unionThreads },
    { id: 'boardroom', name: 'The boardroom', icon: 'dollar', show: (c) => c.p.position === HOME_ROOMS.boardroom, desc: 'The company, the board, the fundraising dinner and the trade file in Ottawa.', kinds: () => ['statement', 'post'], threads: HR.boardroomThreads },
    { id: 'firm', name: 'The firm', icon: 'handshake', show: (c) => c.p.position === HOME_ROOMS.firm, desc: 'The clients, what each wants from Ottawa, and who has heard the case.', kinds: () => ['post'], threads: HR.firmThreads },
    { id: 'warroom', name: 'War room', icon: 'telephone', show: (c) => c.p.position === HOME_ROOMS.warroom, desc: 'The principal, the Question Period book, the lines and the leaks.', kinds: () => ['post'], threads: HR.warRoomThreads },
    { id: 'natoffice', name: 'National office', icon: 'map', show: (c) => c.p.position === HOME_ROOMS.natoffice, desc: 'Members signed, nominations, poll captains and convention delegates.', kinds: () => ['post'], threads: HR.nationalOfficeThreads },
  ] },
  { id: 'parliament', title: 'Parliament', desc: 'The floor of the House, Question Period, statements, bills, committees, the recorded divisions, the Senate and Hansard.', boards: [
    { id: 'commons', name: 'House of Commons: the floor', icon: 'mace', desc: 'Debates on government business: the Address in Reply, bills, the budget. One thread per item.', readable: true, lock: (c) => (!c.mp ? NOT_MP : c.sitting || c.week >= 19 ? null : 'The House does not sit until the Speech from the Throne on 9 October 1979.'), kinds: (c) => !c.mp ? [] : [c.s.house.maidenSpeechOffered && !c.p.maiden.speech ? 'maiden_speech' : null, c.sitting ? 'debate_speech' : null].filter(Boolean), threads: commonsThreads },
    { id: 'business', name: 'Business of the House', icon: 'gavel', desc: 'The Government House Leader\'s Thursday statement; routine proceedings.', kinds: () => [], threads: businessThreads },
    { id: 'qp', name: 'Question Period', icon: 'microphone', desc: 'One thread per sitting week. The whip hands out the slots; the Speaker keeps order (mostly).', kinds: (c) => (c.mp && c.s.house.qpRoster[c.week] && !docDone('qp_question') ? ['qp_question'] : []), threads: qpThreads },
    { id: 'so43', name: 'Statements by Members (S.O. 43)', icon: 'speech', desc: 'Sixty seconds before Question Period: a riding, a tribute, a grievance.', kinds: (c) => (c.mp && c.sitting && !docDone('so43') ? ['so43'] : []), threads: so43Threads },
    { id: 'bills', name: 'Bills: first, second and third reading', icon: 'scroll', desc: 'The Order Paper: government bills by stage.', kinds: () => [], threads: R.billThreads },
    { id: 'committees', name: 'Standing committees', icon: 'people', desc: 'Agriculture; Finance, Trade and Economic Affairs; Transport; External Affairs and National Defence; Justice; Fisheries.', kinds: () => [], threads: R.committeeThreads },
    { id: 'division', name: 'Recorded Divisions (Yeas and Nays)', icon: 'ballot_box', desc: 'Every recorded vote, how each party voted, and the votes still to come. Members cast theirs here.', kinds: () => [], threads: divisionThreads },
    { id: 'senate', name: 'The Senate', icon: 'courthouse', desc: 'The Red Chamber. Read-mostly: Senators post.', lock: (c) => (c.p.position === 'senator' ? null : 'Senators only may post.'), readable: true, kinds: (c) => (c.p.position === 'senator' ? ['post'] : []), threads: R.senateThreads },
    { id: 'hansard', name: 'Hansard', icon: 'book', desc: 'The record: what you said in the House, and what was said back.', kinds: () => [], threads: hansardThreads },
  ] },
  { id: 'party', title: 'Your party', desc: 'Private to members of your caucus and party.', show: (c) => c.partyMember, boards: [
    { id: 'caucus', name: 'National caucus (Wednesdays, in camera)', icon: 'people', priv: true, show: (c) => c.caucus, desc: 'Wednesday mornings. What is said here stays here (mostly).', kinds: () => (docDone('caucus_speech') ? ['post'] : ['caucus_speech', 'post']), threads: caucusThreads },
    { id: 'regional_caucus', name: 'Regional caucus', icon: 'map', priv: true, show: (c) => c.caucus, desc: 'Your province\'s caucus members and the regional whip.', kinds: () => ['caucus_speech', 'post'], threads: R.regionalThreads },
    { id: 'caucus_committees', name: 'Caucus committees', icon: 'quill', priv: true, show: (c) => c.caucus && c.gov, desc: 'Policy committees of the government caucus. Submissions go to the ministers.', lock: (c) => (c.gov ? (c.p.meters.whip < 0 ? 'The whip has to be on side before a caucus committee will hear you.' : null) : 'Government caucus only.'), kinds: () => ['caucus_submission', 'post'], threads: R.caucusCommitteeThreads },
    { id: 'whip', name: "The Whip's office", icon: 'mace', priv: true, show: (c) => c.caucus, desc: 'Whip notices, vote instructions, pairing and discipline.', kinds: () => ['post'], threads: whipThreads },
    { id: 'pmo', name: "The Prime Minister's Office", icon: 'key', priv: true, show: (c) => c.pmo, desc: 'The Langevin Block. Staff and ministers.', kinds: () => ['post'], threads: R.pmoThreads },
    { id: 'hq', name: 'Party headquarters', icon: 'dollar', desc: 'Fundraising, membership, policy resolutions and the next convention.', kinds: () => ['post'], threads: R.hqThreads },
    { id: 'convention', name: 'The party convention', icon: 'ballot_box', priv: true, desc: 'Every two years: the contest for the host city, the resolutions book, the count on the leader, and the three days themselves.', kinds: () => ['post'], threads: CV.partyThreads },
    { id: 'party_forum', name: 'Party forum (grassroots)', icon: 'speech', desc: 'Members across the country: resolutions, complaints, leadership chatter.', kinds: () => ['post'], threads: (c) => [...R.partyForumThreads(c), ...talkThreads('party_forum', 'pf', null)] },
  ] },
  { id: 'independents', title: 'No party', desc: 'For members and others who sit outside every party.', show: (c) => c.outside, boards: [
    { id: 'corner', name: "The independents' corner", icon: 'people', desc: 'The far end of the opposition benches: who sits there, the votes that are your own, and the ways forward.', kinds: () => ['post'], threads: CORNER.threads },
    { id: 'membership', name: 'Your standing with the parties', icon: 'handshake', priv: true, desc: 'Where you stand, the way back, and applying to a party.', href: '#party', kinds: () => [], threads: () => [] },
  ] },
  { id: 'government', title: 'Government', desc: 'The ministry. Departmental announcements are public; cabinet and the departments are for ministers.', boards: [
    { id: 'cabinet', name: 'Cabinet room', icon: 'lock', priv: true, show: (c) => c.cabinet, desc: 'Cabinet and its committees (the inner cabinet first). A minister brings a memorandum to the table here.', kinds: () => ['cabinet_memo', 'post'], threads: R.cabinetThreads },
    { id: 'department', name: 'Your department: the deputy minister\'s office', icon: 'scroll', priv: true, show: (c) => c.cabinet, desc: 'The bureaucracy: briefing notes, memoranda to cabinet, and what the officials will and will not do.', kinds: () => ['post'], threads: R.departmentThreads },
    { id: 'ministries', name: 'The ministries', icon: 'courthouse', desc: 'Departmental announcements from each minister\'s office.', lock: () => 'Ministers and their parliamentary secretaries post here.', readable: true, kinds: () => [], threads: R.ministryThreads },
    instBoard('treasury', { priv: true }),
  ] },
  { id: 'institutions', title: 'The institutions', desc: 'The places around Parliament where the country is also run: each with its own figures, its own week and things for you to do there.', boards: [
    instBoard('bank'), instBoard('court'), instBoard('airport'), instBoard('rideau'), instBoard('elections'), instBoard('auditor'),
  ] },
  { id: 'media', title: 'Press Gallery and media', desc: 'The papers, the wire, radio and television. Note they might be biased.', boards: [
    { id: 'newsstand', name: 'The Newsstand', icon: 'newspaper', desc: 'Several full papers each week: front pages, articles, editorials, columns, letters, cartoons, polls.', href: '#news', kinds: () => [], threads: () => [] },
    { id: 'conventions', name: 'The convention floor', icon: 'ballot_box', desc: 'Every party\'s policy convention as the Gallery had it: the cities, the resolutions, the floor votes and the count on the leader.', kinds: () => ['post'], threads: CV.floorThreads },
    { id: 'editorials', name: 'Editorials and polls', icon: 'ballot_box', desc: 'What the papers think and what the pollsters say. Each pollster has a lean; each paper has a stance.', kinds: () => ['letter'], threads: editorialThreads },
    { id: 'releases', name: 'Press releases', icon: 'typewriter', desc: 'Every MP\'s and party\'s releases, one thread each. Only the Game Master answers a release; then it closes.', kinds: () => ['press_release'], threads: releaseThreads },
    { id: 'scrums', name: 'Scrums', icon: 'microphone', desc: 'Outside the Chamber after QP: reporters, notebooks and microphones.', kinds: () => [], threads: scrumThreads },
    { id: 'columns', name: 'Columns and op-eds', icon: 'quill', desc: 'The Commentariat, each with a voice, and your own op-eds: both staffers read them before the paper does.', kinds: (c) => (c.media ? ['news_story', ...(c.column ? ['column'] : [])] : ['op_ed', 'letter']), threads: columnThreads },
    { id: 'letters', name: 'Letters to the editor', icon: 'envelope', desc: 'Readers write in. So can you.', kinds: () => ['letter'], threads: letterThreads },
    { id: 'broadcast', name: 'Radio and television', icon: 'tv', desc: "CBC's The National, Radio-Canada's Téléjournal, CTV News, and the open-line show on your local AM station.", kinds: () => ['callin'], threads: broadcastThreads },
    { id: 'gossip', name: 'Gallery gossip', icon: 'eye', desc: 'What the Press Gallery hears in the corridors. Rumours, confirmed and denied.', kinds: () => [], threads: gossipThreads },
  ] },
  { id: 'country', title: 'Across the country', desc: 'Your riding, the provinces, the cities, the by-elections and the lobbies.', boards: [
    { id: 'riding', name: 'Your riding', icon: 'lamp', desc: 'Casework, the riding association, the local weekly, the in-tray.', show: (x) => !(x.media && !hasRiding(x.p)), kinds: () => ['press_release', 'post'], threads: ridingThreads },
    { id: 'provinces', name: 'The provinces and territories', icon: 'map', desc: 'Premiers, legislatures and provincial elections.', kinds: () => ['post'], threads: provinceThreads },
    { id: 'cities', name: 'The cities', icon: 'bridge', desc: 'Toronto, Montreal, Vancouver, Calgary, Edmonton, Winnipeg, Ottawa, Halifax…', kinds: () => ['post'], threads: cityThreads },
    { id: 'byelections', name: 'By-elections and Elections Canada', icon: 'ballot_box', desc: 'One campaign thread per by-election.', kinds: () => ['post'], threads: R.byelectionThreads },
    { id: 'lobbies', name: 'Interest groups and lobbies', icon: 'handshake', desc: 'Farmers, the oil patch, labour, business, churches, the fishery.', kinds: () => ['post'], threads: (c) => [...R.lobbyThreads(c), ...talkThreads('lobbies', 'lob', 'Across the floor')] },
    instBoard('clc', { priv: true }), instBoard('bcni', { priv: true }), instBoard('fmc'),
  ] },
  { id: 'world', title: 'The world', desc: 'Foreign affairs as Canada saw them in 1979.', boards: [
    { id: 'foreign', name: 'Foreign affairs', icon: 'globe', desc: 'Embassies, summits, allies, the Commonwealth and the UN.', kinds: () => ['post'], threads: R.foreignThreads },
  ] },
  { id: 'backrooms', title: 'Back rooms', desc: 'Private: invitation only.', boards: [
    { id: 'pm', name: 'Private messages', icon: 'telephone', priv: true, desc: 'Phone calls, notes passed in the House, letters, meetings and dinners.', href: '#pm', kinds: () => [], threads: () => [] },
    { id: 'groups', name: 'Group chats', icon: 'glass', priv: true, desc: 'Tables and cliques: your regional table, the Press Gallery bar, the Friday flight.', kinds: () => ['post'], threads: groupThreads },
  ] },
  { id: 'ottawa', title: 'Around Ottawa', desc: 'In-character venues where being seen together matters. Chance meetings happen here.', boards: [
    { id: 'venues', name: 'Venues on and off the Hill', icon: 'coffee', desc: 'The Members\' lounge, the Parliamentary Restaurant, the Château Laurier bar, the Rideau Club, the Press Club…', kinds: () => ['post'], threads: venueThreads },
    instBoard('pressclub'),
  ] },
  { id: 'gmdesk', title: "The Game Master's Desk", desc: 'The only out-of-character board.', boards: [
    { id: 'gm_ask', name: 'Ask the GM', icon: 'question', desc: 'Questions about the rules, the period or your position.', kinds: () => ['gm'], threads: gmThreads },
    { id: 'gm_suggest', name: 'Suggestions', icon: 'bell', desc: 'Ideas for the game. Kept with your save.', kinds: () => ['suggestion'], threads: () => [] },
  ] },
];
const HIDDEN = 'This room is not open to you in your present position.';
// a board hidden from the player's position is locked (never readable), and left off the index
export const BOARDS = Object.fromEntries(CATS.flatMap((c) => c.boards.map((b) => { const show = (x) => (!c.show || c.show(x)) && (!b.show || b.show(x)); return [b.id, { ...b, show, lock: (x) => (!show(x) ? HIDDEN : c.id === 'party' && x.suspended ? suspendedNotice() : b.lock?.(x) || null), readable: b.readable && !b.show && !c.show, cat: c.id, catTitle: c.title }]; })));
// Canadian names (owner feedback 7 Dec): a board is called by its Ottawa name for this player (names.js); its plain
// label leads its description, so the index and the head of the board always say what the place is.
const nameCtx = () => { const s = st(); return { party: s?.player?.party, media: (s?.player?.position || 'mp') === 'media', candidate: (s?.player?.position || 'mp') === 'candidate' }; };
export const boardName = (id) => (id === 'regional_caucus' ? regionalName() : id === 'riding' ? ridingBoardName() : placeName(id, nameCtx()) || BOARDS[id]?.name || id);
const capFirst = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
export const boardPlain = (id) => plainName(id, nameCtx()) || INST_BY_ID[id]?.plain || null;
export function boardDesc(id) { const b = BOARDS[id] || {}; const plain = plainName(id, nameCtx()); if (!plain) return b.desc || ''; const extra2 = newPart(`${plain} ${placeName(id, nameCtx()) || ''} ${b.name || ''}`, b.desc); return `${capFirst(plain)}.${extra2 ? ` ${extra2}` : ''}`; }
// the part of a board's description that its labels do not already say: a sentence (or the head of one, before a
// colon) whose words are mostly in the labels is dropped, so the index stops repeating itself
const STOP = new Set('the a an and or of in on to for with by at from its it is are be what who each one your you their this that'.split(' '));
const sig = (t) => String(t || '').toLowerCase().replace(/[^a-z\u00c0-\u017f ]+/g, ' ').split(/\s+/).filter((x) => x.length > 2 && !STOP.has(x)).map((x) => x.replace(/s$/, ''));
function newPart(labels, desc) {
  const have = new Set(sig(labels));
  const fresh = (x) => { const w = sig(x); return w.length > 0 && w.filter((y) => !have.has(y)).length / w.length > 0.6; };
  const out = [];
  for (const sent of String(desc || '').split(/(?<=[.!?])\s+/).filter(Boolean)) {
    const k = sent.indexOf(': ');
    if (k < 0) { if (fresh(sent)) out.push(sent); continue; }
    const head = sent.slice(0, k), tail = sent.slice(k + 2);
    const fh = fresh(head), ft = fresh(tail);
    if (fh && ft) out.push(sent); else if (ft) out.push(capFirst(tail)); else if (fh) out.push(`${head}.`);
  }
  return out.join(' ').replace(/([^.!?…])$/, '$1.').trim();
}
/** Everything a board can be found by: its Canadian name, its old plain one, and what it is about. */
export const boardWords = (id) => `${boardName(id)} ${BOARDS[id]?.name || ''} ${boardDesc(id)} ${PLAIN_WORDS[id] || ''} ${INST_BY_ID[id]?.words || ''}`.toLowerCase();
export const districtName = (catId) => (catId === 'party' ? `Your party: ${ptagLong(st()?.player?.party)}` : DISTRICTS[catId]?.[0] || CATS.find((c) => c.id === catId)?.title || '');
function ridingBoardName() { const p = st().player; if (!hasRiding(p) || ['mayor', 'mla'].includes(p.position)) return g().view('riding').home?.label || 'Home town (optional)'; const n = W().ridingById[p.ridingId]?.name; const pos = p.position || 'mp'; return `${n}: ${pos === 'mp' ? 'the constituency office' : pos === 'candidate' ? 'the campaign office' : 'home'}`; }
function regionalName() { const r = homeBase(st(), W()); return `${{ ON: 'Ontario', QC: 'Quebec', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'Yukon', NT: 'Northwest Territories' }[r?.prov] || r?.region} ${C.PARTY_ADJ[st().player.party] || ''} caucus`.replace(/\s+/g, ' '); }
function docDone(kind, week = st().week) { const s = st(); return Object.values(s.player.docs).some((d) => d.week === week && d.kind === kind && ['judged', 'aide', 'applied', 'held'].includes(d.status)); }

// ------------------------------------------------------------------------------------------------ memo
let memo = { key: null, threads: {} };
function key() { const s = st(); return `${S.version}|${s.week}|${s.phase}`; }
// ------------------------------------------------------------------------------------------------ frozen weeks
// A week's threads (Question Period, releases, scrums, columns, letters, the week's talk) are kept in the save once
// the week has passed (state.ui.frozen[threadId]) and shown from there: history stays put. Rolling rooms (the venues,
// the constituency office, the ministries, the cities) are rebuilt; their read markers keep a hash of the words.
const WEEKLY = /^(qp|so43|rel|scrum|col|let|tv|radio|gos|ed|poll|floor-w|div|vote|whip|reg|ccm)-|-talk\d+-/;
const FROZEN_FULL = 8, FROZEN_KEEP = 26;
// a week's thread: one of the weekly boards, or any thread whose id names its own week (cau-w3, rid-weekly-4, qp-12)
const weeklyThread = (t) => !!t && !t.player && !t.sticky && Number.isFinite(t.week) && (WEEKLY.test(t.id) || new RegExp(`(^|-)(?:w|talk|weekly-)?${t.week}(?:-|$)`).test(t.id));
const whoLite = (a) => (a && typeof a === 'object' ? { id: a.id || null, name: a.name || '', role: a.role || '', party: a.party || null, kind: a.kind || null } : null);
const whoBack = (a) => (a ? (a.id && who(a.id)) || a : null);
function freezePost(p, t) {
  const x = { ...p, author: whoLite(p.author) };
  if (!Number.isFinite(p.hears)) { const h = npcHears(p, t); x.hears = h.hear; x.heckles = h.heckle; }
  if (p.quote) x.quote = { who: whoLite(p.quote.who), text: p.quote.text };
  return x;
}
function thawPost(p) { return { ...p, author: whoBack(p.author), ...(p.quote ? { quote: { who: whoBack(p.quote.who), text: p.quote.text } } : {}) }; }
/** Keep a week's thread as it stands (once); later builds show the kept one. */
export function freezeThread(t) {
  const F = (ui().frozen ||= {});
  if (!weeklyThread(t) || F[t.id]) return;
  try { F[t.id] = JSON.parse(JSON.stringify({ week: t.week, title: t.title, starter: whoLite(t.starter), tags: t.tags || [], stage: t.stage || null, locked: !!t.locked, order: t.order || 0, posts: (t.posts || []).map((p) => freezePost(p, t)) })); } catch { /* not kept */ }
}
function frozenOf(t, week) {
  if (!weeklyThread(t)) return t;
  const f = ui().frozen?.[t.id];
  if (!f) { if (t.week < week) freezeThread(t); return t; }
  if (t.week >= week) return t;   // the live week is still being written
  return { ...t, title: f.title, starter: whoBack(f.starter), tags: f.tags, stage: f.stage, locked: f.locked, order: f.order, posts: f.summary ? [P('system', null, f.week, 0, '09:00', f.summary)] : f.posts.map(thawPost), frozen: true };
}
/** At the end of a turn: keep every week's thread built so far, and bound the store (summaries after eight weeks). */
export function freezeWeek() {
  const s = st();
  if (!s) return;
  for (const id of Object.keys(BOARDS)) { if (BOARDS[id].href) continue; let ts = []; try { ts = BOARDS[id].threads(ctx()) || []; } catch { ts = []; } for (const t of ts) if (t.week <= s.week) freezeThread(t); }
  const F = ui().frozen || {};
  for (const [id, f] of Object.entries(F)) {
    if (s.week - f.week > FROZEN_KEEP) delete F[id];
    else if (s.week - f.week > FROZEN_FULL && !f.summary) F[id] = { week: f.week, title: f.title, starter: f.starter, tags: f.tags, locked: true, order: f.order, posts: [], summary: `${f.posts.length} post${f.posts.length === 1 ? '' : 's'} in ${weekOfLabel(f.week)}. ${String((f.posts.find((x) => x.body)?.body ?? '')).replace(/,/g, ', ').slice(0, 200)}`.trim() };
  }
}
/** The generated threads of a board, built now with no lock and no safety net (tests and tools). */
export function buildThreads(boardId) { return BOARDS[boardId].threads(ctx()) || []; }
/** Every thread on a board (generated + the player's), newest first, sticky first. */
export function threadsOf(boardId) {
  if (memo.key !== key()) memo = { key: key(), threads: {} };
  if (memo.threads[boardId]) return memo.threads[boardId];
  const b = BOARDS[boardId];
  const c = ctx();
  let list = [];
  if (b && !(b.lock?.(c) && !b.readable && boardId !== 'commons')) { try { list = b.threads(c) || []; } catch (e) { console.warn('board', boardId, e); list = []; } }
  // past weeks are frozen: a week's thread is the one the player read that week, not a rebuild from today's game
  list = list.map((t) => frozenOf(t, c.week));
  for (const t of playerThreads(boardId)) list.push(playerThreadDef(t));
  for (const t of list) {
    t.board = t.board || boardId;
    const extraPosts = postsFor(t.id).map(resolvePost);
    t.allPosts = [...(t.posts || []), ...extraPosts];
    t.lastWeek = Math.max(t.week || 0, ...postsFor(t.id).map((x) => x.week || 0));
    // the room's applause, from where it stands (kept with a frozen week); a well-applauded thread rises
    t.hears = 0;
    for (const p of t.allPosts) { if (!Number.isFinite(p.hears)) { const h = npcHears(p, t); p.hears = h.hear; p.heckles = h.heckle; } t.hears += p.hears || 0; }
    t.hears += (t.extraHears || 0);
  }
  const loudness = (t) => Math.floor((t.hears || 0) / 10);
  list.sort((a, b) => (b.sticky ? 1 : 0) - (a.sticky ? 1 : 0) || (b.lastWeek - a.lastWeek) || (loudness(b) - loudness(a)) || (b.order || 0) - (a.order || 0));
  memo.threads[boardId] = list;
  return list;
}
/** Build the boards one at a time while the player reads (ui/app.js, in idle time), so the first look at the index
 *  finds them written. Answers whether there is another still to do. */
export function warmBoards() {
  if (memo.key !== key()) memo = { key: key(), threads: {} };
  const c = ctx();
  const next = Object.keys(BOARDS).find((id) => { if (BOARDS[id].href || memo.threads[id]) return false; try { return BOARDS[id].show(c); } catch { return false; } });
  if (next) threadsOf(next);
  return !!next;
}
export function findThread(id) {
  const [prefix] = String(id).split('-');
  const guess = THREAD_PREFIX[prefix];
  if (guess) { const t = threadsOf(guess).find((x) => x.id === id); if (t) return t; }
  for (const b of Object.keys(BOARDS)) { const t = threadsOf(b).find((x) => x.id === id); if (t) return t; }
  return null;
}
const THREAD_PREFIX = { ind: 'corner', qp: 'qp', so43: 'so43', rel: 'releases', cau: 'caucus', pmo: 'pmo', cab: 'cabinet', dept: 'department', reg: 'regional_caucus', whip: 'whip', div: 'division', vote: 'division', pt: null, hans: 'hansard', gos: 'gossip', tv: 'broadcast', radio: 'broadcast', ed: 'editorials', poll: 'editorials', col: 'columns', let: 'letters', venue: 'venues', grp: 'groups', prov: 'provinces', city: 'cities', lob: 'lobbies', for: 'foreign', by: 'byelections', bill: 'bills', com: 'committees', cl: 'clerk', lib: 'library', arc: 'archives', hq: 'hq', pf: 'party_forum', min: 'ministries', sen: 'senate', biz: 'business', floor: 'commons', rid: 'riding', scrum: 'scrums', gm: 'gm_ask', ccm: 'caucus_committees', boc: 'bank', scc: 'court', yow: 'airport', gg: 'rideau', pco: 'treasury', ec: 'elections', ag: 'auditor', npc: 'pressclub', clc: 'clc', bcni: 'bcni', fmc: 'fmc' };
function resolvePost(x) {
  const author = x.authorWho || (x.author ? who(x.author) : null);
  // an answer the engine wrote into the player's own thread quotes the player's post
  const quote = x.quote && !x.quote.who ? { who: x.quote.player ? who(st().player.id) : x.quote.npcId ? who(x.quote.npcId) : null, text: x.quote.text } : x.quote;
  return { ...x, author, ...(quote ? { quote } : {}), at: x.at || at(x.week || st().week, x.day ?? 2, x.time || null) };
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
  hq: ['convention', 'party_forum'],
  cabinet: ['department', 'treasury'],
  editorials: ['columns', 'letters'],
  broadcast: ['scrums', 'gossip'],
  provinces: ['cities', 'fmc'],
  elections: ['byelections'],
  lobbies: ['clc', 'bcni'],
  venues: ['pressclub'],
  pm: ['groups'],
};
export const PARENT = Object.fromEntries(Object.entries(SUBFORUMS).flatMap(([p, kids]) => kids.map((k) => [k, p])));
/** The visible subforums of a board, for the index row and the board page. */
export function subforumsOf(id, c = ctx()) {
  return (SUBFORUMS[id] || []).filter((k) => BOARDS[k]?.show(c)).map((k) => { const x = boardSummary(k, c); return { id: k, name: x.name, plain: x.plain, unread: x.unread, threads: x.threads, posts: x.posts, desc: x.desc, locked: x.locked }; });
}
export function indexView() {
  const c = ctx();
  return CATS.filter((cat) => !cat.show || cat.show(c)).map((cat) => ({
    id: cat.id, title: cat.id === 'party' ? `Your party: ${ptagLong(c.cardParty)}${c.suspended ? ' (you are suspended from caucus)' : ''}` : DISTRICTS[cat.id]?.[0] || cat.title, desc: cat.id === 'party' ? (c.suspended ? `You are outside the ${ptagLong(c.cardParty)} caucus rooms until the whip lifts your suspension. The way back is on each door.` : `Private to the ${ptagLong(c.cardParty)} caucus and party.`) : DISTRICTS[cat.id]?.[1] || cat.desc,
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
  const unread = ths.some((t) => isUnread(t));
  const special = id === 'newsstand' ? newsstandSummary() : id === 'pm' ? pmSummary() : null;
  return {
    id, name: boardName(id), desc: boardDesc(id), plain: boardPlain(id), icon: b.icon, private: !!b.priv, threads: special?.threads ?? ths.length, posts: special?.posts ?? posts,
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
  // the file is written from the position, as the player was on the day they arrived (engine/arrival.js); the first
  // character's file stays in the record after a successor, and each successor has an arrival of their own
  const arr = c.s.arrivals?.length ? c.s.arrivals : [{ id: c.p.id, week: 1, successor: false, carried: [], snap: arrivalSnap(c.s, c.w) }];
  const first = arr[0], F0 = clerkFile(first.snap), me = first.id === c.p.id;
  const priv = { actions: [] };   // the file is private: no hear-hears, no replies
  const out = [
    welcomeThread(c),
    { id: 'cl-oath', title: F0.oathTitle, starter: CLERK(), week: 1, posts: [
      P('system', null, 1, 0, '10:30', F0.oathLine),
      P('post', me ? c.p.id : extra(`gen_first_${first.id}`, first.snap.name, F0.role), 1, 0, '10:45', [F0.firstDay]),
      // the paper back home has run its profile of the newcomer
      ...(me && hometownClipping() ? [P('post', hometownClipping().who, 1, 1, '08:00', hometownClipping().body)] : []),
    ] },
    { id: 'cl-file', title: F0.fileTitle, starter: CLERK(), week: 1, tags: ['Private'], posts: [P('post', CLERK(), 1, 0, '11:00', F0.fileLines, priv), ...(me && c.p.gmNote ? [P('post', c.p.id, 1, 0, '11:05', [`For the game master: ${c.p.gmNote}`], priv)] : [])] },
  ];
  // each successor's arrival, dated the week they began: the oath, accreditation or appointment, what carried over
  // and the first turn
  for (const a of arr.slice(1)) {
    const F = clerkFile(a.snap), mine = a.id === c.p.id;
    out.push({ id: `cl-arrive-${a.id}`, title: F.oathTitle, starter: CLERK(), week: a.week, sticky: mine && c.week - a.week < 2, tags: mine ? ['Your arrival'] : [], posts: [
      P('system', null, a.week, 0, '10:30', F.oathLine),
      P('post', mine ? c.p.id : extra(`gen_arr_${a.id}`, a.snap.name, F.role), a.week, 0, '10:45', [F.firstDay]),
      P('post', CLERK(), a.week, 0, '11:00', [...(a.carried || []), 'What does not carry over: the in-tray, the hand of cards and any open conversation were the last character\'s; the people around you now are your own.', 'Your first turn: read the welcome in this office, answer whoever is waiting in the in-tray, and plan the fortnight in My Office.'], { figure: '<p><a class="ui-btn ui-btn--small" href="#office">Plan the turn ›</a> <a class="ui-btn ui-btn--small" href="#intray">The in-tray ›</a></p>' }),
      P('post', CLERK(), a.week, 0, '11:05', F.fileLines, priv),
    ] });
  }
  return out;
}
// The first turn's welcome (owner feedback 7 Dec: more intuitive, a community to join): what a turn is, where the
// hours go and three first things worth doing, as links, then a word from someone in the player's own world.
const WELCOME = {
  mp: 'Welcome to the 31st Parliament. You are a Member: the House, your caucus and your riding all have a claim on you, and none of them will wait politely.',
  candidate: 'Welcome to the campaign. You have no seat yet: the doors, the halls and the local paper are where you win one. The galleries of the House are open to you as to any citizen.',
  senator: 'Welcome to the Senate. The Red Chamber sits on its own calendar and reads every bill twice; your caucus meets with the Commons members on Wednesday.',
  staffer: 'Welcome to the Hill staff. Your principal needs lines by noon, briefs by six and someone who picks up the telephone on the first ring.',
  organiser: 'Welcome to the organisation. Nominations, memberships, money and the next campaign: every riding has a list, and every list has a weak spot.',
  media: 'Welcome to the Parliamentary Press Gallery. You belong to no party room: you cover all of them, interview anyone, and file before six.',
  mla: 'Welcome to the federal season. You hold a provincial seat; Ottawa decides half of what your constituents ask you about. Watch, be heard, and decide when to make the jump.',
  mayor: 'Welcome to the federal season. The town\'s case is made in Ottawa as much as at City Hall: grants, the post office, the highway and the railway.',
  lobbyist: 'Welcome to the trade. Your client\'s case is put plainly to the people who decide it: ministers, their staff, the backbench and the press.',
  union: 'Welcome to Ottawa. The members sent you with their case: wages, the UI cheque, the plant that might close. Make the government hear it.',
  business: 'Welcome to Ottawa. A payroll, a board and opinions about the budget: the government needs your confidence, and the party needs your dinners.',
};
// the third first action, per position (the other two are the in-tray and planning the turn)
function firstActions(c) {
  const pos = c.p.position || 'mp', home = hasRiding(c.p);
  const own = { mp: ['#board/caucus', 'Look into the caucus room: the invitation to Wednesday caucus is waiting'], senator: ['#board/caucus', 'Look into the caucus room: Wednesday caucus is an invitation, not a summons'],
    candidate: home ? ['#board/riding', 'Open your campaign office: the association is waiting'] : ['#office', 'Choose the riding you will run in'], media: ['#compose/columns/news_story', 'File your first story'],
    staffer: ['#party', 'Read the party page: who is up, who is down'], organiser: ['#party', 'Read the party page: the lists start there'],
    mla: ['#board/riding', 'Open the provincial office: the constituency is waiting'], mayor: ['#office', 'Open City Hall: the council agenda is on your desk'],
    lobbyist: ['#board/lobbies', 'Read the lobbies board: who else is in town this week'], union: ['#board/lobbies', 'Read the lobbies board: labour and business, side by side'], business: ['#board/lobbies', 'Read the lobbies board: the boards of trade and the CLC'] }[pos] || ['#index', 'Look around the forum'];
  const tray = pos === 'media' ? ['#office', 'Cover an event or interview someone, on the record'] : ['#intray', 'Answer whoever is waiting in the in-tray'];
  return [tray, own, ['#office', 'Plan the turn in My Office']];
}
function welcomeFrom(c) {
  const p = c.p, pos = p.position || 'mp', pp = p.people || {};
  const lead = c.s.parties?.[p.party]?.leaderId || null;
  if (pos === 'media') { const ed = g().office().press?.editor; return ed ? { by: extra('gen_my_editor', ed.name, `${ed.title.replace(/^the /, '')}`.replace(/^./, (m) => m.toUpperCase())), text: `Welcome aboard. The desk wants a story by Friday and a column when you have one worth reading. You can interview anyone in any party; nobody owns you, and that is the point. Bring me something the others do not have.` } : null; }
  if (pos === 'mp') { const w0 = pp.deputy_whip || lead; return w0 ? { by: w0, text: `Welcome to the caucus. My door is open and my telephone is on. Nothing is booked for you: caucus, House duty and committees are invitations, and I keep a list of who says yes. Come and see me before the House sits.` } : null; }
  if (pos === 'senator') return lead ? { by: lead, text: 'Welcome. The Senate is where the party\'s memory sits. Your experience is why you are here: use it on the bills, and on me.' } : null;
  if (pos === 'staffer' || pos === 'organiser') return lead ? { by: lead, text: pos === 'staffer' ? 'Glad to have you. Lines before Question Period, a brief I can read in the car, and the truth when nobody else will tell me.' : 'Glad to have you. I need ridings that can win and nominations that do not embarrass us. Start with the list.' } : null;
  if (pos === 'mayor' && pp.city_clerk) return { by: pp.city_clerk, text: 'Good morning, Your Worship. The council agenda is on your desk, and Ottawa has written about the grant for the arena. Both want an answer this fortnight.' };
  if (pos === 'mla' && (pp.mla_president || pp.mla_office)) return { by: pp.mla_president || pp.mla_office, text: 'Welcome back. The provincial association is behind you, and some of them are already asking whether you are going federal. Tell us first.' };
  if (pos === 'candidate' && pp.president) return { by: pp.president, text: 'Welcome. The association executive meets Thursday. Bring your nomination papers and a cheque book; we will bring the coffee.' };
  if (p.staff?.la) return { by: p.staff.la, text: pos === 'lobbyist' ? 'The office is open and the telephone works. The client wants a meeting with the minister; I have told them we will see.' : 'I have cleared the diary and the messages are on your desk. Ottawa first, or home?' };
  return null;
}
// who opens the door: the Clerk only for those who sit in the Commons
function welcomeHost(c) {
  const pos = c.p.position || 'mp', town = c.p.home?.town || 'the city';
  if (pos === 'mp' || pos === 'candidate') return CLERK();
  if (pos === 'senator') return extra('fic_clerk_of_the_senate', 'Office of the Clerk', 'The Senate', {});
  if (pos === 'media') return extra('fic_press_gallery_secretary', 'The Gallery secretary', 'Parliamentary Press Gallery', {});
  if (pos === 'mayor') return extra('fic_city_clerk_office', 'Office of the City Clerk', `City of ${town}`, {});
  if (pos === 'mla') return extra('fic_leg_clerk_office', 'Office of the Clerk', 'The provincial legislature', {});
  if (pos === 'staffer' || pos === 'organiser') return extra('fic_party_hq_desk', 'The front desk', 'Party headquarters', {});
  return extra('fic_hill_notice_board', 'The notice board', 'Parliament Hill', {});
}
const INVITES = { mp: 'caucus, committees and dinners', senator: 'caucus, committees and dinners', candidate: 'meetings, halls and dinners', media: 'briefings, scrums and dinners', mayor: 'council, delegations and dinners', mla: 'the legislature, delegations and dinners' };
function welcomeThread(c) {
  const pos = c.p.position || 'mp', wks = (c.s.settings?.turnWeeks ?? 2) >= 2 ? 2 : 1;
  const hrs = c.p.hours?.budget || 112;
  const acts = firstActions(c);
  const figure = `<ol class="ui-first-acts">${acts.map(([href, label]) => `<li><a class="pr-memo-link" data-first-act href="${esc(href)}">${esc(label)} ›</a></li>`).join('')}</ol>`;
  const from = welcomeFrom(c);
  const host = welcomeHost(c);
  return { id: 'cl-welcome', title: 'Welcome: read this first', starter: host, week: 1, sticky: true, tags: ['Sticky'], posts: [
    P('post', host, 1, 0, '09:00', [WELCOME[pos] || WELCOME.mp,
      `The game moves ${wks === 2 ? 'a fortnight at a time: each turn is two weeks' : 'a week at a time'}. You have ${hrs} hours a week, ${hrs * wks} in a turn, and nothing is booked for you: ${INVITES[pos] || 'meetings and dinners'} are invitations that wait for your yes. Reading is free; writing, telephone calls and travel cost hours. When the turn is planned, End the turn: the world moves, the papers come out and the next turn opens.`,
      'Three things worth doing first:'], { figure }),
    ...(from ? [P('post', from.by, 1, 0, '09:20', [from.text])] : []),
  ] };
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
  out.push(calendarThread(c));
  return out;
}
// The parliamentary calendar, from this game: the Throne Speech, the sitting weeks to come, the holidays, and a
// dissolution only if this game had one. Prose dates; the confidence tags stay in the data.
function calendarThread(c) {
  const s = c.s, w = c.w, cal = w.calendar || {};
  const sit = (cal.sittings || [])[0] || null;
  const day = (iso) => { try { return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^(\w+),? /, '$1 '); } catch { return iso; } };
  const lines = [];
  if (sit) lines.push(s.date >= sit.from ? `The Throne Speech opened the ${ordinal(sit.parliament || 31)} Parliament on ${day(sit.from)}.` : `The Throne Speech opens the ${ordinal(sit.parliament || 31)} Parliament on ${day(sit.from)}; until then the House stands adjourned and members are at home.`);
  const called = (s.log || []).filter((e) => e.type === 'election_called').slice(-1)[0];
  if (called) lines.push(`Parliament was dissolved in the ${weekOfLabel(called.week).replace(/^Week/, 'week')}${called.week_due ? `; polling day falls in the ${weekOfLabel(called.week_due).replace(/^Week/, 'week')}` : ''}.`);
  const ahead = [];
  if (!s.flags?.campaign) for (let k = s.week; k < s.week + 26 && ahead.length < 8; k++) if (sitsIn(s, w, k)) ahead.push(k);
  if (s.flags?.campaign) lines.push('The House does not sit while the campaign is on.');
  else if (ahead.length) lines.push(`Sitting weeks to come: ${ahead.map((k) => weekOfLabel(k).replace(/^Week of /, '')).join('; ')}${ahead.length === 8 ? ', and on' : ''}.`);
  else lines.push('No sittings are called in the next six months.');
  const hol = (cal.holidays || []).filter((h) => h.date >= s.date && (!h.scope || h.scope === 'national')).slice(0, 5);
  if (hol.length) lines.push(`Holidays ahead: ${hol.map((h) => `${h.name}, ${day(h.date)}`).join('; ')}.`);
  return { id: 'lib-calendar', title: 'The parliamentary calendar', starter: LIBRARY(), week: 1, posts: [P('post', LIBRARY(), 1, 2, '10:00', lines)] };
}
const ordinal = (n) => `${n}${[, 'st', 'nd', 'rd'][(n % 100 >> 3 ^ 1) && n % 10] || 'th'}`;
const PROV_PARTY_COL = { PC: '#1c3f94', LIB: '#d71920', NDP: '#f37021', SC: '#0b7a3e', PQ: '#3d8fd1', UN: '#7a5c2e' };
/** The reference desk's figure: a province table with legislature bars and premiers, then the notes by subject. */
function referenceFigure(c, topics) {
  const pv = c.w.provincesData || [];
  const fedTotal = pv.reduce((n, x) => n + (x.federalSeats || 0), 0) || 282;
  const bar = (st0, total) => `<span class="ui-ref-bar" role="img" aria-label="${esc(Object.entries(st0 || {}).map(([k, v]) => `${k} ${v}`).join(', '))}">${Object.entries(st0 || {}).map(([k, v]) => `<i style="width:${((100 * v) / Math.max(1, total)).toFixed(1)}%;background:${PROV_PARTY_COL[k] || PROV_PARTY_COL[mapParty(k)] || '#8a8f99'}" title="${esc(k)} ${esc(v)}"></i>`).join('')}</span>`;
  const rows = pv.map((x) => {
    const prem = x.premier?.npcId ? who(x.premier.npcId) : null;
    return `<tr${x.code === c.prov ? ' class="is-mine"' : ''}><th scope="row">${esc(x.name)}</th><td class="ui-ref-prem">${prem ? art.face(prem, { size: 'xs' }) : ''}<span>${esc(x.premier?.name || '—')}${x.premier?.party ? ` <b>${esc(x.premier.party)}</b>` : ''}</span></td><td>${bar(x.standings, x.seatsLegislature)}<small>${seatsWord(esc(x.seatsLegislature))}</small></td><td><span class="ui-ref-fed" style="width:${Math.max(4, (100 * (x.federalSeats || 0)) / fedTotal * 2.5).toFixed(0)}%"></span><small>${esc(x.federalSeats)}</small></td><td><span class="ui-ref-temp" style="--t:${Number(x.temperature) || 50}"></span><small>${esc(x.temperature)}</small></td></tr>`;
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
    const L = C.leaders(), F = standing(), gv = F.gov, op = F.opp || 'LIB', th = F.third?.[0] || null;
    const sp = C.officers().speaker;
    const iss = C.liveIssues(19);
    out.push({ id: 'floor-throne', title: 'The Speech from the Throne and the Address in Reply', starter: who(sp), week: 19, stage: 'Debate on the Address', tags: ['Government business'], posts: [
      P('speaker', sp, 19, 1, '15:00', 'Order. I have the honour to inform the House that when this House did attend His Excellency the Governor General this day in the Senate chamber, His Excellency was pleased to make a speech to both Houses of Parliament.'),
      P('post', F.pm || L[gv], 19, 2, '15:10', [`Mr. Speaker, Canadians voted for change. ${C.firstSentence(C.partyLine(iss[0], gv) || '')} ${C.firstSentence(C.partyLine(iss[1], gv) || '')}`]),
      P('post', L[op], 19, 2, '16:05', [`Mr. Speaker, a speech full of studies. ${C.firstSentence(C.partyLine(iss[0], op) || '')}`], { interjections: ['Some hon. Members: Hear, hear!'] }),
      ...(th && L[th] ? [P('post', L[th], 19, 2, '16:40', [`Mr. Speaker, ordinary working people will look in vain in this speech for anything about their jobs or their prices. ${C.firstSentence(C.partyLine(iss[2] || iss[0], th) || '')}`])] : []),
      ...((F.third || []).slice(1, 2).filter((k) => L[k]).map((k) => P('post', L[k], 19, 3, '11:20', [`Mr. Speaker, we will judge this government by what it does, not by what it reads from the Throne. ${C.firstSentence(C.partyLine(iss[0], k) || '')}`]))),
    ] });
  }
  // the week's business on the floor: the government's bill or estimates, and the opposition's allotted day (the
  // Order Paper as legislation.js draws it; a division taken reads as it went)
  for (const wk of sittingWeeks(4)) {
    const taken = (c.s.house.divisions || []).filter((d) => d.week === wk && !d.confidence);
    const pending = c.s.house.pendingVotes.filter((v) => v.week === wk && !v.confidence && !taken.some((d) => d.id === v.id));
    const F = standing();
    const pcs = C.mpsOf(F.gov), libs = C.mpsOf(F.opp || 'LIB'), ndps = C.mpsOf(F.third?.[0] || F.opp || 'NDP');
    const firstGov = [...taken, ...pending].find((x) => x.kind !== 'opposition' && x.sponsor !== 'opposition');
    for (const vote of [...taken, ...pending]) {
      const r = rng('floor', wk, vote.id);
      const motion = vote.title || vote.motion;
      const opp = vote.kind === 'opposition' || vote.sponsor === 'opposition';
      const res = vote.yeas != null ? P('system', null, wk, vote.day ?? 3, '17:45', `The House divided: yeas ${vote.yeas}, nays ${vote.nays}. ${vote.yeas > vote.nays ? 'Carried.' : 'Negatived.'}`) : null;
      if (opp) {
        const mover = vote.party && vote.party !== F.gov ? C.mpsOf(vote.party) : libs;
        out.push({ id: /-opp$/.test(vote.id) ? `floor-opp-w${wk}` : `floor-${vote.id}`, title: motion, starter: r.pick(mover) || null, week: wk, stage: 'Allotted day', tags: ['Opposition day'], posts: [
          P('post', r.pick(mover), wk, vote.day ?? 2, '15:30', [`Mr. Speaker, I move: ${vote.text || `that this House condemns the government on ${String(vote.short || motion).replace(/^the [A-Za-z ]+ motion on /, '')}.`}`]),
          P('post', r.pick(pcs), wk, vote.day ?? 2, '16:10', ['Mr. Speaker, the honourable member has found a subject and lost the facts. The government\'s record on it is on the public accounts for anyone who cares to read them.'], { interjections: ['Some hon. Members: Hear, hear!'] }),
          P('post', r.pick(ndps), wk, vote.day ?? 2, '16:50', [C.canned('any', { mood: 'hostile', intent: 'cooler', r, vars: { topic: lowerKeep(String(vote.short || motion)) } })]),
          ...(res ? [res] : []),
        ] });
        continue;
      }
      out.push({ id: vote === firstGov ? `floor-w${wk}` : `floor-${vote.id}`, title: `Government orders: ${motion}`, starter: who(C.officers().governmentHouseLeader), week: wk, stage: vote.stage === 'third' ? 'Third reading' : vote.stage === 'second' || /reading/i.test(motion) ? 'Second reading' : 'Debate', tags: ['Government bill'], posts: [
        P('post', C.officers().governmentHouseLeader, wk, 1, '15:30', [`Mr. Speaker, I move the motion standing in my name: ${lowerKeep(motion)}.`]),
        P('post', r.pick(libs), wk, 1, '15:50', [C.canned('any', { mood: 'hostile', intent: 'cooler', r, vars: { topic: lowerKeep(motion) } }), 'The government has not made its case.']),
        P('post', r.pick(pcs), wk, 2, '11:10', ['Mr. Speaker, the people of my riding sent me here to get things done, and this measure does exactly that.'], { interjections: ['Some hon. Members: Hear, hear!'] }),
        P('post', r.pick(ndps), wk, 2, '11:40', ['Mr. Speaker, we will judge it on whether it helps the people who are hurting. So far, it does not.']),
        ...(res ? [res] : []),
      ] });
    }
  }
  if (c.week >= 28 || c.s.flags?.budget_tabled) {
    const fin = C.ministerFor('Finance');
    const div = (c.s.house.divisions || []).find((d) => d.id === 'V-1979-12-13');
    out.push({ id: 'floor-budget', title: 'The budget: the Minister of Finance\'s motion, and the NDP subamendment', starter: who(fin), week: 28, stage: 'Budget debate', tags: ['Government bill', 'Breaking'], sticky: c.week === 28, posts: [
      P('post', fin, 28, 1, '20:00', ['Mr. Speaker, I move that this House approves in general the budgetary policy of the government. Short-term pain for long-term gain: the excise on transportation fuels, the mortgage-interest and property-tax credit, and a plan to bring the deficit down.'], { interjections: ['Some hon. Members: Hear, hear!', 'Some hon. Members: Oh, oh!'] }),
      P('post', C.leaders()[standing().opp || 'LIB'], 28, 2, '15:20', [C.partyLine(c.w.issueById?.gas_tax, standing().opp || 'LIB') || 'Eighteen cents a gallon. The government should be ashamed.']),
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
  // next week's slot, in a two-week turn: the whip's list is out and the question can be written now
  const ahead = c.week + 1, next = c.s.house.qpRoster?.[ahead];
  if (next && c.mp && g().runsOn?.()) {
    const m = who(next.ministerId);
    out.push({ id: `qp-${ahead}`, title: `Oral Questions: ${weekOfLabel(ahead)}`, starter: who(sp), week: ahead, tags: ['Next week'], posts: [P('system', null, c.week, 0, '09:30', docDone('qp_question', ahead) ? `Your question for ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][dayIndex(next.day)] || 'next week'} is with the Table.` : `The whip has put ${c.p.name} on next week's list for ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][dayIndex(next.day)] || 'a sitting day'}, to the ${m?.role || 'minister'} (${m?.name || ''})${next.maiden ? ': your maiden question' : ''}. This turn covers both weeks: write it now and it is put when the day comes.`)], slot: next });
  }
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
    const ids = r.shuffle(Object.keys(standing().seats || {}).filter((k) => k !== 'OTH').flatMap((k) => C.mpsOf(k))).slice(0, 4);
    return { id: `so43-${wk}`, title: `Statements by Members: ${weekOfLabel(wk)}`, starter: who(C.officers().speaker), week: wk, posts: ids.map((id, i) => P('statement', id, wk, i % 5, `14:0${i}`, [C.so43Statement(id, wk, i)])) };
  });
}
function divisionThreads(c) {
  const out = [];
  for (const v of c.s.house.pendingVotes || []) {
    if (c.outside) { out.push({ id: `vote-${v.id}`, title: `To be put: ${v.motion}`, starter: CLERK(), week: v.week, sticky: true, tags: ['Division', ...(v.confidence ? ['Breaking'] : [])], vote: v, posts: [P('post', CLERK(), v.week, 1, '10:00', `${v.confidence ? 'A matter of confidence. ' : ''}No whip instructs a member who sits with no party: this vote is your own. ${v.playerVote ? `You have told the Table: ${v.playerVote.toUpperCase()}.` : 'A member who rises for neither side is recorded as abstaining.'}`)] }); continue; }
    out.push({ id: `vote-${v.id}`, title: `To be put: ${v.motion}`, starter: who(myWhip(c)), week: v.week, sticky: true, tags: [v.confidence ? 'Whip notice' : 'Division', ...(v.confidence ? ['Breaking'] : [])], vote: v, posts: [
      P('whip', myWhip(c), v.week, 1, '10:00', `${v.confidence ? 'A confidence vote. ' : ''}${whipSays(c, v)} ${v.confidence ? 'All members in the House. No pairs.' : 'Members are expected in their places.'}`, { whipLines: v.confidence ? 3 : 2, title: 'Whip notice' }),
      ...(v.playerVote ? [P('system', null, v.week, 2, '11:00', `You have told the whip: ${v.playerVote.toUpperCase()}.`)] : []),
    ] });
  }
  for (const d of [...(c.s.house.divisions || [])].reverse().slice(0, 12)) {
    const byParty = Object.entries(d.byParty || {}).map(([party, x]) => ({ party, yeas: x.yea || 0, nays: x.nay || 0, absent: (x.absent || 0) + (x.abstain || 0) }));
    out.push({ id: `div-${d.id}`, title: `Division: ${d.title || d.motion}`, starter: who(C.officers().speaker), week: d.week, tags: [d.confidence ? 'Breaking' : 'Division'], posts: [
      { id: `div-${d.id}-p`, kind: 'division', at: at(d.week, 3, '22:15'), title: d.title || d.motion, division: { number: d.no != null ? String(d.no) : d.id.replace(/\D/g, '').slice(-3) || '', motion: d.title || d.motion, yeas: d.yeas, nays: d.nays, carried: d.confidence ? !d.survived : d.yeas > d.nays, byParty }, body: d.playerVote ? [`You voted ${String(d.playerVote).toUpperCase()}.`] : null },
    ] });
  }
  return out;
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
  // the weeks the member spoke in stay on the board: the record of what was said in caucus is not lost
  const spoke = Object.keys(c.s.ui?.posts || {}).map((k) => /^cau-w(\d+)$/.exec(k)).filter(Boolean).map((m) => +m[1]).filter((wk) => (c.s.ui.posts[`cau-w${wk}`] || []).length);
  const weeks = [...new Set([...weeksBack(4), ...spoke])].sort((a, b) => b - a);
  for (const wk of weeks) {
    const sit = sitsIn(c.s, c.w, wk);
    const r = rng('cau', wk);
    const pcs = r.shuffle(C.mpsOf(c.p.party)).slice(0, 3);
    const whipId = myWhip(c);
    out.push({ id: `cau-w${wk}`, title: sit ? `Wednesday caucus: ${weekOfLabel(wk)}` : `Caucus by conference call: ${weekOfLabel(wk)}`, starter: who(whipId) || HQ(), week: wk, tags: ['Private'], posts: [
      P('post', whipId, wk, 2, '09:30', [(() => { const li = C.liveIssues(wk); const one = li.length ? li[wk % li.length] : null, two = li.length > 1 ? li[(wk * 3 + 1) % li.length] : null; const minority = !!c.s.government?.minority; const vote = (c.s.house?.divisions || []).filter((d) => d.week === wk - 1).slice(-1)[0]; const close = sit ? (minority ? (c.gov ? ['Members are reminded that the government has no majority. Be in your seats.', 'The count is close on everything this week. Pairs are cancelled.', 'Nobody leaves the precinct on a voting day without telling the Whip.'][wk % 3] : ['Members are reminded that every vote can bring this government down. Be in your seats.', 'The government is counting on our empty chairs. Do not give it one.', 'If the bells ring, you run. That is the whole instruction.'][wk % 3]) : ['Attendance at committee was thin last week. The Whip has the list.', 'House duty rosters are on the board. Trades are arranged among yourselves, and reported.'][wk % 2]) : 'Members are asked to hold their riding events to the weekends where possible.'; return `Agenda: ${vote ? `last week's division (${vote.yeas} to ${vote.nays})` : 'the week in the House'}; ${one?.title || 'the economy'}${two && two !== one ? `; ${lowerKeep(two.title)}` : ''}; attendance. ${close}`; })()]),
      ...pcs.map((id, i) => P('post', id, wk, 2, `10:${String(5 + i * 12).padStart(2, '0')}`, [C.caucusLine(id, wk, i)])),
      ...(wk >= 25 && c.s.flags?.budget_tabled !== false && C.leaders()[c.p.party] && C.leaders()[c.p.party] !== c.p.id ? [P('post', C.leaders()[c.p.party], wk, 2, '11:30', [c.gov ? 'We will govern as if we had a majority. Budget day is coming. I need every one of you in the House.' : 'Budget day is coming. Read it, find what hurts people, and be in the House when the bells ring.'])] : []),
    ] });
  }
  return [...out, ...talkThreads('caucus', 'cau')];
}
/** The whip's instruction on a vote, in the whip's words, from the engine's line for this member (house.partyLine). */
function whipSays(c, v) {
  const l = partyLine(c.s, v);
  if (l === 'abstain') return 'The line is to ABSTAIN: members stay in their seats when the question is put.';
  if (l === 'free') return 'This is a free vote. The whip gives no instruction.';
  return `The line is ${l.toUpperCase()}.`;
}
function whipThreads(c) {
  const out = [];
  const whip = myWhip(c);
  const dw = c.p.people.deputy_whip;
  for (const v of c.s.house.pendingVotes || []) out.push({ id: `whip-${v.id}`, title: `${v.confidence ? 'Three-line whip' : 'Whip'}: ${v.motion}`, starter: who(whip), week: v.week, sticky: true, tags: ['Whip notice'], vote: v, posts: [P('whip', whip, v.week, 1, '09:00', `${whipSays(c, v)} ${v.confidence ? 'Every member in the House for the vote. No pairs. No exceptions.' : 'Members in their places, please.'}`, { whipLines: v.confidence ? 3 : 2, title: 'Whip notice' })] });
  out.push({ id: 'whip-duty', title: 'House duty and pairing', starter: who(dw) || who(whip), week: Math.min(c.week, 19), posts: [P('post', dw || whip, Math.min(c.week, 19), 0, '09:00', [`House duty is twelve hours a sitting week for every ${c.gov ? 'government' : 'caucus'} member: minority rules. If you must be away, ask for a pair through this office; the opposition whips decide whether to grant it. ${c.p.meters.whip < 0 ? 'Your attendance has been noted.' : ''}`])] });
  return out;
}
function editorialThreads(c) {
  const out = [];
  for (const wk of weeksBack(6).filter((w2) => c.s.press.feed?.[w2]?.pages)) {
    const f = c.s.press.feed[wk];
    if (f.poll) out.push({ id: `poll-w${wk}`, title: `Poll: ${Object.entries(f.poll.national || {}).filter(([k]) => k !== 'OTH').map(([k, v]) => `${ptag(k)} ${v}`).join(', ')} (${f.poll.pollster})`, starter: extra('fic_pollster_desk', f.poll.pollster || 'Pollster', 'Released to the press'), week: wk, tags: ['Poll'], posts: [P('post', extra('fic_pollster_desk', f.poll.pollster || 'Pollster', 'Released to the press'), wk, 4, '06:00', [`National vote intention, decided voters: ${Object.entries(f.poll.national || {}).map(([k, v]) => `${ptag(k) || k} ${v}%`).join(', ')}.`, ...(f.poll.footnote || [])])] });
    for (const pg of f.pages.slice(0, 3)) {
      const od = (c.w.outlets || []).find((o) => o.id === pg.outlet?.id);
      out.push({ id: `ed-${wk}-${pg.outlet?.id}`, title: `${pg.outlet?.name}: editorial, ${weekOfLabel(wk)}`, starter: extra(`fic_ed_${pg.outlet?.id}`, `The editors, ${pg.outlet?.name}`, od?.stance || 'Editorial board'), week: wk, posts: [P('post', extra(`fic_ed_${pg.outlet?.id}`, `The editors, ${pg.outlet?.name}`, 'Editorial board'), wk, 5, '05:00', [stopped(pg.lead?.headline), ...(pg.lead?.body || []), od?.stance ? `(This paper: ${od.stance}.)` : ''].filter(Boolean), { title: 'Editorial' })] });
    }
  }
  return out;
}
function releaseThreads(c) {
  const out = [];
  for (const wk of weeksBack(4)) {
    const r = rng('rel', wk);
    const posts = [];
    const F = standing(wk);
    // ministers speak their own party's line; the opposition parties of this House answer
    // a minister speaks for the department: the file is one the minister holds
    const held = C.liveIssues(wk).map((i) => [i, ministerOnFile(st(), W(), i.id)]).filter(([, id]) => id && who(id));
    for (const [i2, id] of r.shuffle(held).slice(0, 2)) { posts.push(P('release', id, wk, r.int(0, 4), '10:30', [`${who(id)?.name}, ${who(id)?.role}, said today: ${C.partyLine(i2, who(id)?.party || F.gov) || ''}`], { title: i2?.title })); }
    for (const party of [F.opp, ...(F.third || [])].filter(Boolean).slice(0, 2)) { const id = r.pick(C.mpsOf(party)); const i2 = r.pick(C.liveIssues(wk)); posts.push(P('release', id, wk, r.int(0, 4), '13:15', [C.partyLine(i2, party) || ''], { title: i2?.title, releaseFrom: `Office of ${who(id)?.name}, ${{ PC: 'Progressive Conservative Party of Canada', LIB: 'Liberal Party of Canada', NDP: 'New Democratic Party', SC: 'Ralliement créditiste' }[party] || ptag(party)}` })); }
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
      P('post', target, wk, 2, '15:06', [C.firstSentence(C.partyLine(issue, who(target)?.party || standing().gov) || 'We are looking at it.')]),
      P('post', rep[1], wk, 2, '15:06', [C.canned('reporter', { mood: 'guarded', intent: 'wants_something', r })]),
      P('post', target, wk, 2, '15:07', ['That is all for today. Thank you.']),
    ] };
  });
  // the week's press conferences (every week, sitting or not): a minister in the Press Theatre, the Opposition's answer
  const pressers = weeksBack(4).flatMap((wk) => { let L = []; try { L = weekPressers(c.s, c.w, wk); } catch { L = []; } return L.map((x) => presserThread(x, wk)); });
  // the player's own press conferences and scrums: who came, what they asked, what was said, the next day's paper
  const mine = (c.p.office?.appearances || []).filter((a) => a.id && a.week > c.week - 8).map((a) => myPresserThread(a, c));
  return [...mine, ...pressers, ...scrums, ...talkThreads('scrums', 'scrum', 'From the Gallery')];
}
function presserThread(x, wk) {
  const r = rng('presser', x.id);
  const iss = (W().issues || []).find((i) => i.id === x.issueId);
  const line = C.partyLine(iss, x.party) || '';
  const sents = C.sentsOf ? C.sentsOf(line) : [C.firstSentence(line)];
  const rep = r.shuffle(C.reporters()).slice(0, 2);
  const label = C.issueLabel(iss);
  return { id: x.id, title: `${x.kind === 'presser' ? 'Press conference' : 'News conference'}: ${x.title}`, starter: who(x.npcId), week: wk, order: 2, tags: [x.kind === 'presser' ? 'Press Theatre' : 'Opposition'], posts: [
    P('system', null, wk, 1, '11:00', `${x.kind === 'presser' ? 'The National Press Theatre, 150 Wellington Street' : 'The Opposition lobby'}: ${who(x.npcId)?.name || 'a speaker'}, ${rep.length} reporters with questions.`),
    P('post', x.npcId, wk, 1, '11:02', [sents[0] || `We have something to say on ${label}.`]),
    ...(rep[0] ? [P('post', rep[0], wk, 1, '11:10', [r.pick([`${who(x.npcId)?.name || 'Sir'}, on ${label}: what does it cost, and when?`, `On ${label}: is that the whole of it?`, `Who disagrees with you on ${label}, and why are they wrong?`])])] : []),
    P('post', x.npcId, wk, 1, '11:11', [sents[1] || (x.kind === 'presser' ? 'We will have more to say when the House sits.' : 'The government knows what it has to answer.')]),
  ] };
}
function myPresserThread(a, c) {
  const me = c.p.id;
  const kind = a.kind === 'scrum' ? 'Scrum' : 'Press conference';
  const came = (a.came || []).map((id) => who(id)?.name).filter(Boolean);
  const posts = [P('system', null, a.week, 2, '10:00', `${kind}${a.topic ? ` on ${a.topic}` : ''}. ${came.length ? `Came: ${came.join(', ')}.` : 'No reporters came.'}`)];
  if (a.statement) posts.push(P('post', me, a.week, 2, '10:05', [a.statement]));
  (a.questions || []).forEach((q, i) => { posts.push(P('post', q.by, a.week, 2, `10:${String(10 + i * 5).padStart(2, '0')}`, [q.q])); if (a.answers?.[i]) posts.push(P('post', me, a.week, 2, `10:${String(12 + i * 5).padStart(2, '0')}`, [a.answers[i]])); });
  const pk2 = a.pickup || {};
  posts.push(P('system', null, a.week, 3, '07:00', pk2.outlet ? `The next day, ${pk2.outlet}: "${pk2.headline}". ${pk2.line || ''}`.trim() : `The next day: ${pk2.line || 'nothing in the papers.'}`));
  return { id: a.id, title: `Your ${kind.toLowerCase()}${a.topic ? `: ${a.topic}` : ''}`, starter: who(me), week: a.week, order: 5, tags: ['Yours'], posts };
}
function columnThreads(c) {
  const out = [];
  for (const wk of weeksBack(4).filter((w2) => c.s.press.feed?.[w2])) {
    const r = rng('col', wk);
    const F = standing(wk);
    for (const v of r.shuffle((c.w.voices || []).filter((x) => x.bylineNpcId)).slice(0, 2)) {
      const issue = r.pick(C.liveIssues(wk));
      out.push({ id: `col-${wk}-${v.voice_id}`, title: `${who(v.bylineNpcId)?.name}: ${issue?.title || 'Notes from the Hill'}`, starter: who(v.bylineNpcId), week: wk, posts: [P('post', v.bylineNpcId, wk, 4, '06:00', [`${r.pick(['The trouble in Ottawa this week', 'Here is what nobody on the Hill will say out loud', 'Watch the backbench'])}: ${issue?.title?.toLowerCase()}. The ${C.PARTY_NAME[F.gov] || 'present'} government says "${C.firstSentence(C.partyLine(issue, F.gov) || '')}" The ${C.PARTY_NAME[F.opp] || 'official'} opposition says "${C.firstSentence(C.partyLine(issue, F.opp || 'LIB') || '')}"`, `${v.stance ? v.stance.charAt(0).toUpperCase() + v.stance.slice(1) + '.' : ''} ${r.pick(['Both sides are counting votes, not ideas.', 'A minority government lives week to week.', 'Christmas is coming and so, I suspect, is an election.'])}`])] });
    }
  }
  return out;
}
// Letters to the editor: written from the week they were printed in (the files that were live, the figures of the
// week, who governed and who opposed), from towns in the part of the country each file touches most.
const LETTER_TOWNS = { Ontario: ['Sudbury', 'Kitchener', 'Belleville', 'Sarnia', 'Thunder Bay', 'Oshawa'], Quebec: ['Sherbrooke', 'Trois-Rivières', 'Chicoutimi', 'Hull', 'Rimouski'], Atlantic: ['Truro', 'Moncton', 'Corner Brook', 'Summerside', 'Sydney'], Prairies: ['Brandon', 'Moose Jaw', 'Red Deer', 'Lethbridge', 'Yorkton'], BC: ['Kamloops', 'Nanaimo', 'Prince George', 'Kelowna'], North: ['Whitehorse', 'Yellowknife'] };
const LETTER_NAMES = ['H. Moreau', 'E. Fraser', 'D. Kowalchuk', 'M. Leblanc', 'J. Peters', 'A. MacNeil', 'R. Thibault', 'W. Chan', 'G. Halvorsen', 'I. Macdonald', 'P. Bélanger', 'S. Dhillon', 'T. O\'Rourke', 'L. Wasylenko', 'C. Arsenault', 'B. Friesen', 'N. Papadopoulos', 'F. Lalonde', 'V. Marchetti', 'K. Sinclair'];
const LETTER_JOBS = [['a hardware merchant', 'my line of credit costs more than my rent'], ['a nurse', 'the ward is short two people and nobody will say when they are coming'], ['a retired railwayman', 'the pension buys a little less every month'], ['a farmer', 'the operating loan came due before the crop did'], ['a schoolteacher', 'the children know more about it than the members do'], ['a mill hand', 'the second shift is gone and the first is nervous'], ['a pharmacist', 'people are splitting their prescriptions to make them last']];
const LETTERS = [
  (x) => `Sir: I read your account of ${x.say} with a pencil in my hand. Not one figure in it tells a family in ${x.town} what it will pay next winter.`,
  (x) => `Sir: With the bank rate at ${x.bank} per cent, my son and his wife have given up on a house. I would like the ${x.govAdj} government to explain ${x.say} to them, not to me.`,
  (x) => `Sir: ${x.opp} is very eloquent on ${x.say}. I recall that party being less eloquent when it had the power to act.`,
  (x) => `Sir: I voted for this government and would again. But on ${x.say} it is trying the patience of its friends in ${x.town}.`,
  (x) => `Sir: Nobody in Ottawa has asked the people of ${x.town} about ${x.say}. We have opinions, and unlike the experts we have to live here afterwards.`,
  (x) => `Sir: Unemployment is ${x.u} per cent and Parliament spent the week on ${x.say}. I leave your readers to draw the conclusion.`,
  (x) => `Sir: Your editorial on ${x.say} was fair, which is more than can be said for the speeches. Print more of the first and fewer of the second.`,
  (x) => `Sir: My late husband used to say that a government shows its character in a hard year. On ${x.say}, this one is showing it.`,
  (x) => `Sir: I am ${x.job[0]} in ${x.town}, and I can tell ${x.pm} exactly what ${x.say} means here: ${x.job[1]}.`,
  (x) => `Sir: Prices are up ${x.pi} per cent on the year. Whatever is decided about ${x.say}, could someone decide it before they go up again?`,
  (x) => `Sir: The members shout at one another about ${x.say} every afternoon and go to dinner together every evening. In ${x.town} we have noticed.`,
  (x) => `Sir: I am tired of being told that ${x.say} is complicated. So is my household budget, and I balance it.`,
];
/** The letter writers' home towns, kept with the save: the same reader always writes from the same town. */
function letterTowns() {
  const u = ui();
  if (!u.letterTowns) { u.letterTowns = {}; const regions = Object.keys(LETTER_TOWNS); LETTER_NAMES.forEach((n, i) => { const region = regions[i % regions.length]; const towns = LETTER_TOWNS[region]; u.letterTowns[n] = { region, town: towns[(i * 3) % towns.length] }; }); }
  return u.letterTowns;
}
function letterThreads(c) {
  const F = (() => { try { return standing(); } catch { return {}; } })();
  const fc = (id) => who(id)?.name ? `${who(id).gender === 'f' ? 'Mrs.' : 'Mr.'} ${who(id).name.split(' ').slice(-1)[0]}` : null;
  return weeksBack(4).map((wk) => {
    const r = rng('let', wk, c.s.seed || 0);
    const live = C.liveIssues(wk);
    const picks = r.shuffle(live.slice()).slice(0, 3);
    const tpls = r.shuffle(LETTERS.map((_, i) => i));
    const names = r.shuffle(LETTER_NAMES.slice());
    const usedNames = new Set();
    const posts = picks.map((iss, i) => {
      const region = Object.entries(iss.regionWeights || { Ontario: 1 }).sort((a, b) => b[1] - a[1])[(i + wk) % 2]?.[0] || 'Ontario';
      // a letter writer lives in one town for the whole game (a persistent name-to-town map in the save)
      const home = letterTowns();
      const nm0 = names.find((n) => !usedNames.has(n) && home[n]?.region === region) || names.find((n) => !usedNames.has(n)) || names[i];
      usedNames.add(nm0);
      home[nm0] ||= { region, town: r.pick(LETTER_TOWNS[region] || LETTER_TOWNS.Ontario) };
      const town = home[nm0].town;
      names[i] = nm0;
      const x = { say: iss.say || lowerKeep(iss.title), town, bank: F.bank ?? 12, u: F.u ?? 7.5, pi: F.pi ?? 9.5, govAdj: C.PARTY_NAME[F.gov] || 'present', opp: fc(F.L?.[F.opp]) || 'The Leader of the Opposition', pm: fc(F.pm) || 'the Prime Minister', job: r.pick(LETTER_JOBS) };
      return P('post', extra(`gen_letter_${names[i].toLowerCase().replace(/[^a-z]+/g, '_')}`, names[i], `Reader, ${town}`), wk, 5, `0${6 + i}:00`, [LETTERS[tpls[i]](x)]);
    });
    // what the player did in public is the kind of thing readers write in about
    const rec = wk === c.week ? (F.record || []).filter((e) => e.what && e.kind !== 'press').slice(-1)[0] : null;
    if (rec && c.p.position !== 'media') posts.push(P('post', extra(`gen_letter_${wk}_p`, names[4], 'Reader'), wk, 5, '09:00', [`Sir: I see that ${c.p.name} ${rec.what}. ${rec.won === true ? 'It is a change to read of a politician doing what we sent one to do.' : rec.won === false ? 'I would rather a member tried and failed than sat on their hands, and I say so as someone who voted the other way.' : 'I will wait to see what comes of it before I make up my mind.'}`]));
    if (!posts.length) posts.push(P('post', extra(`gen_letter_${wk}_0`, names[0], 'Reader'), wk, 5, '06:00', [`Sir: Prices are up ${F.pi ?? 9.5} per cent on the year, and I have yet to hear a member of any party say what they would do about it by Friday.`]));
    return { id: `let-${wk}`, title: `Letters: ${weekOfLabel(wk)}`, starter: extra('fic_letters_ed', 'The letters editor', 'Letters page'), week: wk, posts };
  });
}
function broadcastThreads(c) {
  const out = [];
  for (const wk of weeksBack(4).filter((w2) => c.s.press.feed?.[w2]?.tv)) {
    const f = c.s.press.feed[wk];
    out.push({ id: `tv-${wk}`, title: `${f.tv.show || 'The National'}: ${f.tv.lead?.headline || weekOfLabel(wk)}`, starter: f.tv.anchor, week: wk, tv: f.tv, posts: [P('post', f.tv.anchor?.id || f.tv.anchor, wk, 4, '22:00', [f.tv.lead?.text || '', ...(f.tv.items || []).map((x) => `${stopped(x.headline)} ${x.text || ''}`)].filter(Boolean))] });
    out.push({ id: `radio-${wk}`, title: `${f.radio?.show || 'The open-line show'}, ${f.radio?.station}: the callers`, starter: f.radio?.host, week: wk, radio: f.radio, posts: [P('post', f.radio?.host?.id || f.radio?.host, wk, 1, '09:05', [C.fill(rng('pat', wk).pick(c.w.templates?.radioPatter || ['You\'re on the air.']))]), ...(f.radio?.callers || []).map((x, i) => P('post', extra(`gen_caller_${wk}_${i}`, `Caller from ${x.from}`, 'Open Line'), wk, 1, `09:${String(10 + i * 6).padStart(2, '0')}`, [x.text]))] });
  }
  return out;
}
function gossipThreads(c) {
  const out = [];
  // the column rotates among the Gallery's reporters, week by week
  const gallery = C.reporters().slice().sort();
  for (const wk of weeksBack(5)) {
    const col = gallery[(wk * 7) % Math.max(1, gallery.length)] || Object.values(c.w.npcs).find((n) => n.id === 'fic_phil_garneau')?.id;
    const items = [...new Set((c.s.press.feed?.[wk]?.gossip?.items || []).map((x) => x.text))];
    const fill = C.gossipFill(wk, items.length ? 1 : 3, items);
    out.push({ id: `gos-${wk}`, title: `Gallery Gossip: ${weekOfLabel(wk)}`, starter: who(col), week: wk, posts: [P('post', col, wk, 4, '06:00', [...items, ...fill].map((t) => `• ${t}`))] });
  }
  return out;
}
function ridingThreads(c) {
  const p = c.p;
  const rv = g().view('riding');
  const out = [];
  if (rv.none) return homeThreads(c, rv);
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
// Home for a player with no riding (owner feedback 7 Dec: nobody outside Parliament is given a constituency): a
// mayor's City Hall, an MLA's provincial office, or the home town, which is optional. The people are home's own.
function homeThreads(c, rv) {
  const p = c.p, H = rv.home || {}, wk = c.week, pp = p.people || {};
  const by = (k) => (pp[k] ? pp[k] : null);
  const out = [];
  if (H.kind === 'city') {
    const clerk = by('city_clerk'), dep = by('deputy_mayor'), cr = by('council_critic');
    out.push({ id: 'home-council', title: `${H.label}: the council agenda`, starter: who(clerk) || who(p.id), week: wk, sticky: true, tags: ['Sticky'], posts: [
      ...(clerk ? [P('post', clerk, wk, 0, '08:30', [`Good morning, Your Worship. Council sits Tuesday evening; the agenda is on your desk. The roads budget, a rezoning on the east side and a letter from the province about transfer payments. Ottawa's grants come up whenever the province's do.`])] : []),
      ...(dep ? [P('post', dep, wk, 0, '09:15', ['I can carry the roads item if you would rather speak to the rezoning. Count the votes before Tuesday: it is closer than it looks.'])] : []),
      ...(cr ? [P('post', cr, wk, 1, '19:40', ['Some of us would like to know what the mayor is doing in Ottawa when the potholes are here.'])] : []),
    ] });
  } else if (H.kind === 'mla') {
    const off = by('mla_office'), pres = by('mla_president');
    out.push({ id: 'home-mla', title: H.label, starter: who(off) || who(p.id), week: wk, sticky: true, tags: ['Sticky'], posts: [
      ...(off ? [P('post', off, wk, 0, '09:00', [`Good morning. The provincial office has the usual: two people about the highway, a school board asking about the grant, and a reporter who wants to know whether you are thinking about Ottawa. I told her you were thinking about ${H.provName || 'the province'}.`])] : []),
      ...(pres ? [P('post', pres, wk, 1, '20:00', ['The provincial association meets the second Thursday. If you are going federal one day, tell me first, not the paper.'])] : []),
    ] });
  } else {
    out.push({ id: 'home-town', title: `${H.town || 'Home'}: home town news (optional)`, starter: who(by('local_editor')) || who(p.id), week: wk, sticky: true, tags: ['Sticky'], posts: [
      P('post', by('local_editor') || p.id, wk, 0, '07:30', [`The ${H.town || 'home'} paper keeps an eye on its own: a line about you when you are in the news, and a call when something at home needs a voice in Ottawa. You have no riding, so nothing here is a duty. Choose one from My Office if you ever want a seat to run in.`], { figure: '<p><a class="ui-btn ui-btn--small" href="#office">My Office ›</a></p>' }),
      ...(by('notable_community') ? [P('post', by('notable_community'), wk, 1, '12:10', ['If you are home at the end of the month, the hall supper would be glad of you. Nothing formal.'])] : []),
      ...(by('family') ? [P('post', by('family'), wk, 2, '21:30', ['Ring when you can. The week was long here too.'])] : []),
    ] });
  }
  return out;
}
function provinceThreads(c) {
  const pointer = { id: 'prov-reference', title: 'All the provinces at a glance: see the Library\'s reference desk', starter: LIBRARY(), week: 1, sticky: true, tags: ['Sticky'], locked: true, posts: [P('post', LIBRARY(), 1, 1, '09:00', ['The premiers, the legislatures, the federal seats and the temperature between each capital and Ottawa are on one page in the Library of Parliament: "The reference desk: Canada in 1979 at a glance". Below, a thread for each province with something happening: a provincial election, or your own province.'])] };
  // only provinces with news (an election this year so far) or the player's own keep a thread of their own
  const mineProv = recordProvinces();   // a province the player once sat for or led keeps its thread
  return [pointer, ...(c.w.provincesData || []).filter((pv) => pv.code === c.prov || mineProv.has(pv.code) || (pv.nextElection && pv.nextElection <= isoOf(c.week, 6) && pv.nextElection >= '1979-06-04')).map((pv) => {
    const wk = pv.nextElection && pv.nextElection <= isoOf(c.week, 6) && pv.nextElection >= '1979-06-04' ? Math.max(1, Math.min(c.week, weekOfIso(pv.nextElection))) : 1;
    const premier = pv.premier?.npcId ? who(pv.premier.npcId) : pv.premier ? extra(`gen_premier_${pv.code}`, pv.premier.name, `Premier of ${pv.name}`, { party: mapParty(pv.premier.party) }) : CLERK();
    const st0 = Object.entries(pv.standings || {}).map(([k, v]) => `${k} ${v}`).join(', ');
    const posts = [P('post', premier, wk, 1, '11:00', [`${pv.name}: ${seatsWord(pv.seatsLegislature)} in the legislature (${st0}; ${pv.standingsAsOf}). ${pv.federalSeats} federal seats.`, `Federal–provincial temperature: ${pv.temperature}/100 (a game estimate).`])];
    if (pv.nextEvent?.historicalResult && pv.nextElection && pv.nextElection <= isoOf(c.week, 6)) posts.push(P('system', null, weekOfIso(pv.nextElection), 1, '23:00', `${pv.nextEvent.event}, ${pv.nextElection}: ${Object.entries(pv.nextEvent.historicalResult).map(([k, v]) => `${k} ${v}`).join(', ')} [${pv.conf?.nextElection || 'firm'}].`));
    if (mineProv.has(pv.code) && provinceLine(pv)) posts.push(P('post', premier, Math.max(1, wk), 2, '15:30', [provinceLine(pv)]));
    return { id: `prov-${pv.code}`, title: `${pv.name}${pv.premier ? ` · Premier ${pv.premier.name} (${partyTag(pv.premier.party)})` : ''}`, starter: premier, week: posts.length > 1 ? weekOfIso(pv.nextElection) : 1, tags: pv.code === c.prov ? ['Your province'] : [], posts };
  })];
}
const mapParty = (p) => ({ PC: 'PC', LIB: 'LIB', NDP: 'NDP', SC: 'SC', SoCred: 'SC', 'Social Credit': 'SC', PQ: 'OTH', UN: 'OTH' }[p] || 'OTH');
function weekOfIso(iso) { return Math.max(1, Math.floor((Date.parse(iso) - Date.parse('1979-06-04')) / (7 * 864e5)) + 1); }
// City Hall, as the country stands: who the city sends to Ottawa in this Parliament, what it wants from the minister
// who holds the file now, the figures its council is living with, and a municipal election only while it is ahead.
const CITY_WANTS = [['transit', 'Transport', 'the subway extension and the bus garages'], ['housing', 'Finance', 'money for co-operative and rental housing'], ['the harbour', 'Transport', 'the port lands and who runs them'], ['the airport', 'Transport', 'the runway and the terminal'], ['policing costs', 'Justice', 'the federal share of policing'], ['the railway lands', 'Transport', 'the tracks that cut the downtown in two'], ['sewage treatment', 'Environment', 'the treatment plant the harbour needs'], ['winter works', 'Employment', 'work for the men laid off until spring']];
const CITY_REGION = { ON: 'Ontario', QC: 'Quebec', BC: 'BC', AB: 'Prairies', MB: 'Prairies', SK: 'Prairies', NS: 'Atlantic', NB: 'Atlantic', NL: 'Atlantic', PE: 'Atlantic' };
function cityThreads(c) {
  const F = (() => { try { return standing(); } catch { return {}; } })();
  const today = isoOf(c.week, 6);
  return (c.w.citiesData || []).slice(0, 12).map((ct, i) => {
    // the player's own city: a sitting mayor's name is on the door (the deputy mayor speaks for the office); a former one is remembered
    const tie = recordCity(ct.name);
    const mayor = tie?.present ? extra(`gen_deputy_${ct.id}`, 'The deputy mayor', `${ct.name} City Hall`) : ct.mayor?.npcId ? who(ct.mayor.npcId) : extra(`gen_mayor_${ct.id}`, ct.mayor?.name || 'The mayor', `Mayor of ${ct.name}`);
    const wk = Math.max(1, c.week - (i % 5));
    const r = rng('city', ct.id, wk);
    // the members the city sends to Ottawa, as the House stands
    const mine = (c.w.ridings || []).filter((x) => x.prov === ct.prov && new RegExp(`^${ct.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(x.name));
    const count = {};
    for (const x of mine) { const mp = c.s.ridings?.[x.id]?.mp; const pa = mp ? (mp === c.p.id ? c.p.party : who(mp)?.party) : null; if (pa) count[pa] = (count[pa] || 0) + 1; }
    const sends = Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${n === 1 ? (C.PARTY_ADJ[k] || k) : (C.PARTY_ADJ[k] || k) === 'Tory' ? 'Tories' : `${C.PARTY_ADJ[k] || k}s`}`).join(', ');
    const [what, word, long] = CITY_WANTS[(i * 3 + Math.floor(wk / 6)) % CITY_WANTS.length];
    const minId = C.ministerFor(word);
    const minName = who(minId)?.name || 'the minister';
    const ne = String(ct.nextElection || '').slice(0, 10).trim();
    const neIso = /^\d{4}-\d{2}/.test(ne) ? (ne.length === 7 ? `${ne}-15` : ne.slice(0, 10)) : null;
    const vote = neIso && neIso >= today ? ` The city votes in ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+neIso.slice(5, 7) - 1]} ${neIso.slice(0, 4)}, and council is counting the weeks.` : '';
    const posts = [P('post', mayor, wk, 1, '10:00', [`${ct.name} has asked Ottawa for ${long}, and has been asking since before this council was elected. I have written to ${minName} twice and telephoned once.${sends ? ` The city sends ${sends} to the House of Commons; I expect every one of them to remember where they live.` : ''}${vote}`])];
    posts.push(P('post', extra(`gen_councillor_${ct.id}`, `Councillor ${r.pick(['Hrynyshyn', 'Beaulieu', 'MacAskill', 'Petrenko', 'O\'Dell', 'Lachance', 'Whitcombe', 'Yee', 'Ferraro', 'Desrosiers'])}`, `${ct.name} city council`), wk, 2, '14:30', [r.pick([`With the bank rate at ${F.bank ?? 12} per cent the city cannot borrow for ${what} on its own, and the province says to ask Ottawa. Ottawa says to ask the province.`, `Unemployment is ${F.u ?? 7.5} per cent nationally and worse in the east end. ${cap0(what)} is not a frill; it is the only construction this city will see this year.`, `${F.minority ? `A minority government needs every seat it can hold in a city like ours, and ${what} is what holding them costs.` : `A government with a majority does not have to listen to a city council. It would be wise to all the same, on ${what}.`}`, `Every dollar for ${what} that goes to another city is noticed here. Council keeps a list.`])]));
    if (minId && wk < c.week) posts.push(P('post', minId, Math.min(c.week, wk + 1), 3, '16:00', [r.pick([`The request from ${ct.name} is before the department. I have said that the government will deal with the cities through the provinces, and that I will not make ${ct.name} wait on a constitutional argument.`, `I met the mayor's delegation. What ${ct.name} asks for on ${what} is reasonable; what the Treasury can find this year is another question, and I told them so.`, `${ct.name} will have an answer before the estimates are tabled. I would rather give a firm no than a soft maybe, and I hope to give neither.`])]));
    if (tie && !tie.present) posts.push(P('post', mayor, wk, 4, '17:15', [cityLine(ct, tie)]));
    return { id: `city-${ct.id}`, title: `${ct.name}: City Hall${tie?.present ? ` (Mayor ${c.p.name})` : ct.mayor?.name ? ` (Mayor ${ct.mayor.name})` : ''}`, starter: mayor, week: wk, posts };
  });
}
const cap0 = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
// The tables where people talk without notes: what they say is about the week (the vote that is coming, the poll, the
// race, the file in the papers) and they talk to the player as what the player is.
function groupThreads(c) {
  const r = rng('grp', c.week);
  const F = (() => { try { return standing(); } catch { return {}; } })();
  const press = c.p.position === 'media';
  const mates = r.shuffle(C.mpsOf(press ? (F.gov || 'PC') : c.p.party).filter((id) => press || !c.prov || c.w.ridingById[c.w.npcs[id]?.ridingId]?.prov === c.prov)).slice(0, 3);
  const pcs = mates.length ? mates : r.shuffle(C.mpsOf(press ? (F.gov || 'PC') : c.p.party)).slice(0, 3);
  const reps = r.shuffle(C.reporters()).slice(0, 3);
  const iss = C.liveIssues(c.week);
  const say = (k) => { const i = iss.length ? iss[(c.week + k) % iss.length] : null; return i ? i.say || lowerKeep(i.title) : 'the estimates'; };
  const vote = (c.s.house?.pendingVotes || [])[0];
  const lastDiv = (c.s.house?.divisions || []).slice(-1)[0];
  const TABLE = [
    () => (vote ? `The Whip wants every one of us in our seats for ${lowerKeep(String(vote.motion)).slice(0, 70)}. I have a funeral at home that day and no pair.` : null),
    () => (lastDiv ? `${lastDiv.yeas} to ${lastDiv.nays}. I counted three of ours missing, and I could name them.` : null),
    () => (F.poll ? `Have you seen the ${F.poll.pollster}? The government at ${F.poll.gov}. ${F.poll.lead === c.p.party ? 'I would call an election on that if it were mine to call.' : 'I am glad nobody asks me to explain it at home.'}` : null),
    () => ((F.races || []).some((x) => x.party === c.p.party) ? 'Three of the leadership people have telephoned me this week. I have told all three I am thinking.' : null),
    () => `Nobody at home asks me about procedure. They ask about ${say(0)}, and I have run out of ways to say "soon".`,
    () => `The soup is cold again, and the answer I got on ${say(1)} was colder.`,
    () => (F.minority ? `${F.short} short of a majority. Every time the bells ring I do the arithmetic and it has not changed.` : `With ${F.govSeats} seats nobody on the front bench needs to learn my name, and they have not.`),
    () => `My association wants a minister for its dinner. With ${say(2)} in the papers every day, I would settle for a parliamentary secretary.`,
    () => (F.bank ? `A bank rate of ${F.bank} per cent. My brother-in-law renews in the spring and has stopped speaking to me.` : null),
  ].map((f) => f()).filter(Boolean);
  const BAR = [
    () => `Off the record, the story this week is ${say(0)}. On the record nobody will say so, which is how you know.`,
    () => (F.poll ? `My desk wants eight hundred words on a ${F.poll.pollster} that moved two points. I have written it four times since the spring.` : null),
    () => (vote ? `If the government loses the vote on ${lowerKeep(String(vote.motion)).slice(0, 60)}, I have the lead written. If it wins, I have that one written too.` : null),
    () => `${who(F.pm)?.name || 'The Prime Minister'} gave the Gallery eleven minutes this week and four of them were about ${say(1)}.`,
    () => (F.races?.length ? 'The leadership people buy the drinks now. Enjoy it; it ends at the convention.' : null),
    () => `Whoever briefed against the minister on ${say(2)} had read the cabinet document. That narrows it to about thirty people.`,
    () => (press ? `You filed before I did on ${say(0)}. I have not forgiven you and I will not say so again.` : `A member who returns calls is a rare thing. Remember that the next time you have something on ${say(0)}.`),
  ].map((f) => f()).filter(Boolean);
  const tableLines = r.shuffle(TABLE).slice(0, pcs.length);
  const barLines = r.shuffle(BAR).slice(0, reps.length);
  const out = [];
  if (!press && pcs.length) out.push({ id: 'grp-table', title: `The ${c.p.ridingDeferred ? '' : `${regionalName().replace(/ \S+ caucus$/, '')} `}${C.PARTY_ADJ[c.p.party] || ''} table, Parliamentary Restaurant`.replace(/\s+/g, ' '), starter: who(pcs[0]), week: c.week, tags: ['Private'], posts: pcs.map((id, i) => P('chat', id, c.week, 1, `12:${String(10 + i * 5).padStart(2, '0')}`, [tableLines[i] || tableLines[0]])) });
  out.push({ id: 'grp-gallery-bar', title: press ? 'The Press Gallery bar (nothing on the record)' : 'The Press Gallery bar (members welcome, nothing on the record)', starter: who(reps[0]), week: c.week, tags: ['Private'], posts: reps.map((id, i) => P('chat', id, c.week, 3, `18:${String(10 + i * 9).padStart(2, '0')}`, [barLines[i] || barLines[0]])) });
  if ((c.p.position || 'mp') === 'mp' && !c.p.ridingDeferred) { const other = r.pick(C.mpsOf(c.p.party === F.gov ? F.opp || 'LIB' : F.gov || 'PC')); if (other) out.push({ id: 'grp-flight', title: 'The Friday flight home', starter: who(c.p.id), week: c.week, tags: ['Private'], posts: [P('chat', other, c.week, 4, '17:40', [r.pick([`Same row as last week. Did your Whip let you out early too, or is ${say(0)} keeping yours as busy as mine?`, `You people ${c.gov ? 'govern' : 'oppose'} all week and then fly home beside the enemy. I will not tell if you will not.`, `I read what you said this week. I disagreed with most of it, and I would not have put it better.`])])] }); }
  return out;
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
// Who is in each room this week, and what they are talking about: the vote, the poll, the file in the papers.
const VENUE_TALK = {
  lounge: [(x) => `The bells go at a quarter to six for ${x.vote || 'the adjournment'}. Sit down until then; nobody will look for you here.`, (x) => `${x.pmName} was in here this morning, which he never is. Something on ${x.say} is moving.`, (x) => `I have ${x.say} at committee tomorrow and I have not read a page of it. Have you?`],
  restaurant: [(x) => `Try the pea soup and avoid the subject of ${x.say}; the table behind you is the minister's office.`, (x) => (x.poll ? `The ${x.poll.pollster} came up before the rolls did: the government at ${x.poll.gov}. Nobody at this table has an appetite.` : `Nobody at this table has an appetite, and it is not the cooking.`), (x) => `Three ministers at the corner table and not one of them talking. That is what ${x.say} has done to them.`],
  chateau: [(x) => `Buy me one of those and I will tell you who is briefing against whom on ${x.say}.`, (x) => (x.minority ? `${x.short} votes short and they are in here drinking as if it were a majority.` : `A majority makes people careless about who they are seen drinking with.`), (x) => `Everyone you need to see about ${x.say} is in this room. None of them will remember it tomorrow, so make it short.`],
  rideau: [(x) => `The gentlemen at the window own two banks between them. With the rate at ${x.bank} per cent they have never been so cheerful or so worried.`, (x) => `Nobody here discusses ${x.say} before the port. It is the one rule that is kept.`, (x) => `A deputy minister lunches here on Thursdays. If ${x.say} matters to you, so does Thursday.`],
  pressclub: [(x) => `The desk wants ${x.say} again. I have six hundred words and no news in them.`, (x) => (x.poll ? `Put me down for a dollar: the government under ${Math.max(20, x.poll.gov - 2)} in the next ${x.poll.pollster}.` : `Put me down for a dollar that the government loses a vote before the month is out.`), (x) => `You missed it: a minister's assistant was in here an hour ago, talking far too freely about ${x.say}.`],
  embassy: [(x) => `The ambassador asked me, very politely, whether this government will last until ${x.nextMonth}. I said I was only a Canadian.`, (x) => `Canapés, and four people from External Affairs watching who talks to whom. ${cap0(x.say)} came up twice, both times in French.`, (x) => `Every embassy in Ottawa has filed a cable this week about ${x.say}. I would give a good deal to read one.`],
  legion: [(x) => `They want to know about ${x.say} here, and they want to know in plain words. Have another, and tell me yours.`, (x) => `The branch president has a list for you: the cenotaph, the pension forms, and ${x.say}, in that order.`, (x) => `Saturday night, and the talk at the bar is the bank rate: ${x.bank} per cent. Nobody here calls it monetary policy.`],
  curling: [(x) => `Their skip is a ${x.oppAdj} and he has last rock. Do not talk to him about ${x.say} until the tenth end.`, (x) => `We curl with the other side on Tuesdays and vote against them on Wednesdays. It is the only civilized arrangement in this town.`, (x) => `Sweep now, argue about ${x.say} afterwards. That is an order from your third.`],
};
function venueThreads(c) {
  const F = (() => { try { return standing(); } catch { return {}; } })();
  const iss = C.liveIssues(c.week);
  const vote = (c.s.house?.pendingVotes || [])[0];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const press = c.p.position === 'media', member = (c.p.position || 'mp') === 'mp' || c.p.position === 'senator';
  const rooms = VENUES.filter((v) => !(v.id === 'legion' && (press || c.p.ridingDeferred)) && !(v.id === 'lounge' && !member) && !(v.id === 'curling' && !member)).map((v, i) => {
    const r = rng('venue', v.id, c.week);
    const pool = v.id === 'pressclub' ? C.reporters() : v.id === 'legion' ? Object.values(c.p.people).filter(Boolean) : v.id === 'curling' ? [...C.mpsOf(F.gov || 'PC'), ...C.mpsOf(F.opp || 'LIB'), ...(F.third || []).flatMap((k) => C.mpsOf(k))] : v.id === 'embassy' ? C.ministers() : [...C.mpsOf(F.gov || 'PC'), ...C.mpsOf(F.opp || 'LIB')];
    const here = r.shuffle(pool).slice(0, 3);
    const x = { say: iss.length ? (iss[(c.week + i) % iss.length].say || lowerKeep(iss[(c.week + i) % iss.length].title)) : 'the estimates', vote: vote ? lowerKeep(String(vote.motion)).slice(0, 60) : null, pmName: who(F.pm)?.name || 'The Prime Minister', poll: F.poll || null, minority: !!F.minority, short: F.short, bank: F.bank ?? 12, nextMonth: MON[(MON.indexOf(F.month || 'June') + 2) % 12], oppAdj: C.PARTY_ADJ[F.opp] || 'Liberal' };
    const lines = r.shuffle((VENUE_TALK[v.id] || VENUE_TALK.chateau).slice());
    return { id: `venue-${v.id}`, title: v.name, starter: who(here[0]), week: c.week, venue: v, here, order: 10 - i, posts: [P('system', null, c.week, (i % 5), '19:00', `${v.desc} This week: ${here.map((id) => who(id)?.name).filter(Boolean).join(', ') || 'nobody you know'}.`), ...here.slice(0, 2).map((id, k) => P('chat', id, c.week, (i % 5), `19:${String(15 + k * 10)}`, [lines[k % lines.length](x)]))] };
  });
  return [...rooms, ...talkThreads('commons', 'venue', 'In the lobbies')];
}
function gmThreads(c) {
  const desk = extra('fic_gm', "The Game Master's desk", 'Out of character');
  const faq = { id: 'gm-faq', title: 'How to play: questions answered', starter: desk, week: 1, sticky: true, tags: ['GM'], posts: [P('gm', null, 1, 0, '09:00', ['Ask anything here: a rule, a person, an issue, who to see about something, or what to do next. The desk answers from your own game, the people in it and the state it is in.', 'Quick answers: hours are planned in My Office; writing is judged when you post it and its effects land when the turn ends; reading never costs anything; your regard with people shows as words, never numbers; the polls you see are simulated.'], { label: "The Game Master's desk · out of character" })] };
  // each private word from the desk is kept here, to reread
  const words = Object.entries(c.s.wraps || {}).filter(([, w]) => w?.advice).map(([k, w]) => ({ id: `gm-word-${k}`, title: `A private word: week ${k}`, starter: desk, week: +k, tags: ['Private'], private: true, posts: [P('gm', null, +k, 4, '18:00', String(w.advice).split(/\n+/).filter(Boolean), { label: "The Game Master's desk · out of character" })] }));
  return [faq, ...words];
}

// ------------------------------------------------------------------------------------------------ PMO, cabinet, department
