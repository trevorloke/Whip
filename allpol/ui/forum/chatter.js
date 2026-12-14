// The living forum: words for the NPC posts that fill the boards every week. Presentation only. Everything is
// drawn deterministically (seeded by week and thread) from CONTENT's data: the party lines on the live issues,
// the canned lines, the anchors' documented outcomes, the provinces and cities, the TV/radio/gossip templates.
// Real people speak only in their public register on policy (DESIGN §12.4): party lines, procedure, courtesies.
// Words attributed to real people are invented and are never presented as quotations (the footer says so).
import { st, W, rng, who, extra, isoOf } from '../core.js';
import { issueLabel, lowerLead, ministersNow, officersNow, leadersNow, issueLive, hasRiding, homeBase } from '../bridge.js';
import { lineOf } from '../../engine/copydesk.js';
export { issueLabel, lowerLead };

export const PARTY_WORD = { PC: 'Tory', LIB: 'Grit', NDP: 'Dipper', SC: 'Créditiste' };

export function liveIssues(week = st()?.week || 1) {
  const date = isoOf(week, 3);
  // by the game, not only by the calendar: an issue made by one of history's events needs that event to have happened here
  return (W()?.issues || []).filter((i) => (st() ? issueLive(st(), i, date) : (!i.live || i.live <= date) && (!i.until || i.until >= date)));
}
export function partyLine(issue, party) {
  // English only (owner feedback 7 Dec): the Créditistes' lines appear translated
  // the line a party speaks from its side of the House as it stands in this game, a different one from week to week
  const gov = st()?.government?.party || 'PC';
  if (issue?.id) { const l = lineOf(W(), issue.id, party, { gov, k: (st()?.week || 0) + String(party).length }); if (l) return l; if (issue.lines) return null; }
  if (party === 'SC' && issue?.id && issue?.partyLines?.SC) return lineOf(W(), issue.id, 'SC');
  return issue?.partyLines?.[party] || W()?.lexicon?.partyLines?.[party]?.[issue?.id] || null;
}
// split after . ! ? but never after a title or initial ("Mr.", "Mrs.", "Dr.", "St.", "U.S.", "J.")
export const firstSentence = (t) => String(t || '').split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|Hon|Rt|Sen|U\.S|[A-Z])\.)(?<=[.!?])\s+/)[0];

// ------------------------------------------------------------------------------------------------ people pools
export function mpsOf(party, { exclude = [] } = {}) {
  const s = st(), w = W();
  if (!s || !w) return [];
  const out = [];
  for (const [rid, r] of Object.entries(s.ridings || {})) {
    if (!r.mp || exclude.includes(r.mp) || r.mp === s.player.id) continue;
    const n = w.npcs[r.mp] || s.generated?.[r.mp];
    const k = s.npcs?.[r.mp]?.party || n?.party;   // a member who crossed the floor sits with the new party
    if (n && k === party && !['dead', 'retired', 'defeated', 'absent_from_world'].includes(s.npcs?.[r.mp]?.status)) out.push(r.mp);
    void rid;
  }
  return out;
}
// The ministry, the leaders and the officers of the House as they stand in this game (never the 1979 lists on trust).
const ministry = () => (st() && W() ? ministersNow(st(), W()) : []);
export function ministers() { return ministry().filter((m) => m.house === 'Commons' && m.npcId && m.title !== 'Prime Minister' && m.npcId !== st().player.id).map((m) => m.npcId); }
export function ministerFor(keyword) {
  const m = ministry().find((x) => x.title !== 'Prime Minister' && (x.portfolios || [x.title]).some((p) => new RegExp(keyword, 'i').test(p)));
  return m?.npcId || null;
}
/** A minister's title as it stands now ("Minister of Finance"), or null. */
export const ministerTitle = (id) => ministry().find((m) => m.npcId === id)?.title || null;
export const reporters = () => Object.values(W()?.npcs || {}).filter((n) => n.kind === 'reporter' || n.kind === 'media').map((n) => n.id);
export const leaders = () => (st() && W() ? leadersNow(st(), W()) : W()?.partyLeaders || {});
export const officers = () => (st() && W() ? officersNow(st(), W()) : W()?.houseOfficers || {});
/** The whip of a party in the House (owner feedback 7 Dec: whip and party contacts follow the player's own party). */
export function whipOf(party, gov = st()?.government?.party || 'PC') {
  const O = officers(), L = leaders();
  if (party === gov) return O.chiefGovernmentWhip || L[party] || null;
  if (party === O.opposition) return O.chiefOppositionWhip || L[party] || null;
  if (party === 'NDP') return O.ndpWhip || O.ndpHouseLeader || L.NDP || null;
  return L[party] || null;
}
/** The House leader of a party. */
export function houseLeaderOf(party, gov = st()?.government?.party || 'PC') {
  const O = officers(), L = leaders();
  if (party === gov) return O.governmentHouseLeader || L[party] || null;
  if (party === O.opposition) return O.oppositionHouseLeader || L[party] || null;
  if (party === 'NDP') return O.ndpHouseLeader || L.NDP || null;
  return L[party] || null;
}
export const PARTY_HQ = { PC: ['PC Canada Fund', 'Party headquarters, Ottawa'], LIB: ['Liberal Party of Canada', 'Party headquarters, Ottawa'], NDP: ['New Democratic Party', 'Federal office, Ottawa'], SC: ['Ralliement créditiste', 'Party office'] };
export const PARTY_NAME = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
export const PARTY_ADJ = { PC: 'Tory', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' };
const ISSUE_MINISTER = { embassy: 'External Affairs', boat_people: 'Employment and Immigration|Immigration', petro_can: 'Energy', mortgage_deductibility: 'Finance', oil_pricing: 'Energy', gas_tax: 'Finance', referendum: 'Federal-Provincial|Justice', inflation_rates: 'Finance', freedom_of_information: 'Secretary of State|Justice', unemployment: 'Employment', fisheries: 'Fisheries', west_alienation: 'Energy' };
export const ministerOnIssue = (issue) => ministerFor(ISSUE_MINISTER[issue?.id] || issue?.file || 'Finance') || st()?.government?.pm || leaders()[st()?.government?.party || 'PC'];

// ------------------------------------------------------------------------------------------------ canned lines
export function canned(archetype, { mood = null, intent = null, lang = 'en', r, vars = {} } = {}) {
  const list = (W()?.cannedLines || []).filter((x) => (x.archetype === archetype || (!archetype && x.archetype === 'any')) && (!mood || x.mood === mood) && (!intent || x.intent === intent) && (x.lang || 'en') === 'en');
  const pool = list.length ? list : (W()?.cannedLines || []).filter((x) => x.archetype === 'any' && (!mood || x.mood === mood) && (x.lang || 'en') === 'en');
  const t = (r || rng(archetype, mood, intent)).pick(pool)?.text || 'Noted.';
  return fill(t, vars);
}
export function fill(t, vars = {}) {
  const s = st();
  const base = { player: s?.player?.name || 'you', topic: vars.topic || 'that', town: vars.town || townOf(), riding: (hasRiding(s?.player) ? W()?.ridingById?.[s.player.ridingId]?.name : null) || (s?.player ? homeBase(s, W()).town : null) || 'the riding', ...vars };
  return String(t).replace(/\{(\w+)\}/g, (_, k) => (base[k] != null ? base[k] : ''));
}
/** The player's town: the riding's, or (with none chosen) home's. */
export function townOf() { const s = st(); if (!s?.player) return 'town'; return homeBase(s, W()).town || 'town'; }

// ------------------------------------------------------------------------------------------------ Question Period (the NPC exchanges)
/** A sitting week's QP: opposition questions on the live issues, answered with the government's line. */
export function qpExchanges(week, n = 3) {
  const r = rng('qp', week);
  const iss = r.shuffle(liveIssues(week)).slice(0, n);
  const L = leaders();
  const askers = [L.LIB, L.NDP, ...r.shuffle(mpsOf('LIB')).slice(0, 2), ...r.shuffle(mpsOf('NDP')).slice(0, 1)];
  return iss.map((issue, i) => {
    const asker = askers[i % askers.length];
    const ap = W().npcs[asker]?.party || 'LIB';
    const answerer = i === 0 ? L.PC : ministerOnIssue(issue);
    const qLine = partyLine(issue, ap) || `What does the government intend to do about ${issueLabel(issue)}?`;
    const aLine = partyLine(issue, 'PC') || 'The government is studying the matter carefully.';
    return {
      issue, asker, answerer,
      q: `Mr. Speaker, my question is for the ${i === 0 ? 'Prime Minister' : 'minister'}. ${firstSentence(qLine)} ${r.pick(['Will the government come clean with this House?', 'When will the government act?', 'Why should Canadians believe a word of it?', 'Is that the policy, or is it not?'])}`,
      a: `Mr. Speaker, ${r.pick(['the hon. member knows perfectly well that', 'I would remind the hon. member that', 'as I told the House yesterday,', 'the answer is simple:'])} ${lowerLead(aLine)}`,
      interjections: r.pick([['Some hon. Members: Hear, hear!'], ['Some hon. Members: Oh, oh!'], ['An hon. Member: Answer!', 'Some hon. Members: Order!'], []]),
    };
  });
}

// ------------------------------------------------------------------------------------------------ S.O. 43 and riding colour
const SO43_TOPICS = [
  'the volunteers of the {riding} fall fair, who raised more than four thousand dollars for the hospital auxiliary',
  'the Legion branch in {riding}, which marks its fiftieth year this week',
  'the minor hockey association in {riding}, whose bantam team will play in the provincial final',
  'a family farm in {riding} that has been worked by the same family for a hundred years',
  'the church groups of {riding} that have sponsored refugee families from Southeast Asia this summer',
  'the plant workers of {riding}, who are waiting for word on the layoffs',
  'the curling club in {riding} and its new artificial ice',
  'the {riding} library board, which has opened a branch in the old post office',
];
export function so43Statement(mpId, week, i = 0) {
  const r = rng('so43', mpId, week, i);
  const riding = W().ridingById?.[W().npcs[mpId]?.ridingId]?.name || W().npcs[mpId]?.riding || 'my riding';
  return `Mr. Speaker, I rise to pay tribute to ${fill(r.pick(SO43_TOPICS), { riding })}. ${r.pick(['They are the best of this country.', 'I know all members will join me in congratulating them.', 'Ottawa could learn a thing or two from them.', 'They deserve the thanks of this House.'])}`;
}

// ------------------------------------------------------------------------------------------------ caucus
const GRUMBLES = [
  'The phones in my constituency office have not stopped about {issue}. We need something to say by the weekend.',
  'With respect, the people back home did not elect us to be careful. They elected us to change things. {line}',
  'I will support the leader on {issue}, but somebody in {office} had better start returning calls from the backbench.',
  'My riding president tells me the membership is restless. A few announcements before Christmas would not hurt.',
  '{arithmetic}',
  'On {issue}: {line} We should be saying it louder.',
  'The Gallery is writing us off already. We can prove them wrong, but only if we stay disciplined.',
];
export function caucusLine(mpId, week, i = 0) {
  const r = rng('caucus', mpId, week, i);
  const issue = r.pick(liveIssues(week));
  // a colleague speaks for the player's own party, and the arithmetic is this House's
  const s = st();
  const mine = s?.player?.party || 'PC', gov = s?.government?.party || 'PC';
  const total = Object.values(s?.parties || {}).reduce((n, x) => n + (x.seats || 0), 0) || 282, have = s?.parties?.[gov]?.seats || 0, short = Math.max(0, Math.floor(total / 2) + 1 - have);
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const arithmetic = mine === gov ? (short > 0 ? `We are ${NUM[short] || short} ${short === 1 ? 'seat' : 'seats'} short of a majority. Every one of us should be in the House for every vote. No Friday flights.` : 'We have a majority, and majorities get lazy. Every one of us should be in the House for every vote.') : (short > 0 ? `The government is ${NUM[short] || short} ${short === 1 ? 'seat' : 'seats'} short of a majority. Every one of us in the House for every vote, and one Thursday it falls.` : 'They have their majority. Our job is to make them pay for every clause, in committee and in the papers.');
  return fill(r.pick(GRUMBLES), { issue: issue ? issueLabel(issue) : 'the budget', line: firstSentence(partyLine(issue, mine) || ''), arithmetic, office: mine === gov ? 'the PMO' : 'the leader\'s office' });
}

// ------------------------------------------------------------------------------------------------ grassroots and interest groups
const MEMBER_POSTS = [
  'Our association in {town} signed up thirty new members at the fall supper. When does the policy convention meet?',
  'Can someone at headquarters tell me where the lawn signs from May went? We will need them again sooner than anyone thinks.',
  'On {issue}: the people I talk to at the coffee shop are not convinced. We need a better answer than "we are studying it".',
  'Fundraising dinner in {town} on the 20th. Tickets fifty dollars. The MP has promised to say a few words.',
  'Is it true the national office wants to move the convention to Winnipeg? Some of us would rather it stayed in Ottawa.',
  'Letter to the members: the minority is fragile. Every riding should have a campaign committee on paper by Christmas.',
];
export function memberPost(id, week, i = 0) {
  const r = rng('member', id, week, i);
  const issue = r.pick(liveIssues(week));
  return fill(r.pick(MEMBER_POSTS), { issue: issue ? issueLabel(issue) : 'prices', town: r.pick(['Brandon', 'Kamloops', 'Truro', 'Belleville', 'Red Deer', 'Moncton', 'Owen Sound', 'Lethbridge', 'Sherbrooke', 'Nanaimo']) });
}
export const LOBBIES = [
  { id: 'farm', name: 'The farm groups', icon: 'tractor', who: 'Prairie wheat pool delegate', issue: 'inflation_rates', text: 'Input costs are up again and interest on operating loans is murder. The Wheat Board and the rail rates are the only things that matter on our side of the Shield.' },
  { id: 'oil', name: 'The oil patch', icon: 'pipe', who: 'Calgary petroleum association', issue: 'oil_pricing', text: 'World price is the only price that makes sense. Every dollar Ottawa keeps below it is a dollar that does not get drilled.' },
  { id: 'labour', name: 'Organized labour', icon: 'hard_hat', who: 'Labour congress staff', issue: 'unemployment', text: 'Unemployment insurance cuts and high interest rates are a one-two punch for working families. We will be on the Hill in force.' },
  { id: 'business', name: 'Business councils', icon: 'dollar', who: 'Chamber of commerce', issue: 'inflation_rates', text: 'Get the deficit down and the rest follows. Restraint now beats pain later.' },
  { id: 'churches', name: 'Churches and service clubs', icon: 'church', who: 'Refugee sponsorship committee', issue: 'boat_people', text: 'Our congregations have filled the forms and found the apartments. We need Immigration to move faster on the files.' },
  { id: 'fish', name: 'The fishery', icon: 'fish', who: 'Inshore fishermen\'s union', issue: 'fisheries', text: 'The two-hundred-mile limit was supposed to be ours. The draggers are still out there and the plants are still short.' },
];

// ------------------------------------------------------------------------------------------------ radio callers, gossip, TV
export function callers(week, n = 4) {
  const r = rng('callers', week);
  const T = W()?.templates || {};
  return r.shuffle(T.callers || []).slice(0, n).map((t) => fill(t, { town: /^Peterborough/.test(townOf()) ? r.pick([townOf(), 'Lakefield', 'Norwood', 'Havelock', 'Bobcaygeon', 'Millbrook', 'Keene']) : townOf() }));
}
export function gossipFill(week, n = 3) {
  const r = rng('gossip', week);
  return r.shuffle(W()?.templates?.gossipFallbacks || []).slice(0, n);
}
export function tvLeadIn(week) { const r = rng('tv', week); return r.pick(W()?.templates?.tvLeadIns || ['Good evening.']); }

// ------------------------------------------------------------------------------------------------ replies to the player's own posts
const sentsOf = (t) => String(t || '').replace(/\s+/g, ' ').split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|Hon|Rt)\.)(?<=[.!?])\s+/).map((x) => x.trim().replace(/^(Mr\.|Madam)\s+Speaker\s*[,:.!]?\s*/i, '')).filter((x) => x.split(' ').length >= 4);
const clip = (t, n = 16) => { const w = String(t).split(' '); return w.slice(0, n).join(' ').replace(/[.,;:!?]+$/, '') + (w.length > n ? '…' : ''); };
// Every reply takes up something the player actually wrote (owner feedback 7 Dec: thoughtful and responsive, never generic).
const ENGAGE = {
  colleague: {
    friendly: ['"{q}" That is the sentence I will be using at home this weekend.', 'I marked one line: "{q}" It is the first time I have heard one of us say it that plainly.', 'You wrote "{q}" and I agree. I would add only that the people who most need to hear it sit in our own front row.'],
    neutral: ['You wrote "{q}" I would want to know what the leader\'s office thinks before I repeat it.', '"{q}" Perhaps. In my riding that sentence would need a number after it.', 'I read "{q}" twice. I think I agree with the first half.'],
    guarded: ['"{q}" Careful. That reads differently in the Gallery than it does in this room.', 'You wrote "{q}" Has the whip seen it? I ask as a friend.', '"{q}" I see what you are trying to do. I am not sure this is the week to do it.'],
    hostile: ['"{q}" With respect, that is not what we agreed, and you know it.', 'You wrote "{q}" and now every one of us will be asked whether we agree. A word beforehand would have been courteous.', '"{q}" I have had three calls about that sentence already, none of them kind.'],
  },
  rival: {
    friendly: ['"{q}" I did not expect to agree with anyone from that side, and I am not certain I do, but it is a fair sentence.', '{name} writes "{q}" Half of that we could support. The other half is where the argument is.'],
    neutral: ['{name} writes "{q}" I would like to see that in a bill before I believe it.', '"{q}" An interesting sentence. I notice it does not say who pays.'],
    guarded: ['"{q}" We have heard that from {name}\'s side before. It did not survive contact with the Estimates.', '{name} writes "{q}" Noted. We will see whether the front bench has read it.'],
    hostile: ['"{q}" Fine words. I will watch what happens when the bells ring.', '{name} writes "{q}" The same party has said the opposite twice this month.', '"{q}" If that were a position and not a press line, we would have seen it on the Order Paper.'],
  },
  reporter: {
    friendly: ['"{q}" That is quotable, and I intend to quote it. What is the figure behind it?', 'I have "{q}" in my notebook now. Are you free for ten minutes tomorrow?'],
    neutral: ['You wrote "{q}" Is that the party\'s position or your own? I am asking before my editor does.', '"{q}" Who in your own party disagrees? There is always somebody.'],
    guarded: ['"{q}" I have heard a version of that from four people this week. What makes yours different?', 'You wrote "{q}" On the record? All of it?'],
    hostile: ['"{q}" I read it three times looking for the news. Where is it?', 'You wrote "{q}" Your leader said something rather different on Tuesday. Which of you should I believe?'],
  },
  member: {
    friendly: ['"{q}" Well said. Some of us in the riding associations have been saying that since the spring.', 'I read "{q}" aloud at our executive meeting. Nobody argued, which never happens.', '"{q}" Good. Now say it where the leader can hear it.'],
    neutral: ['You wrote "{q}" Agreed, but who pays for it? That is what I am asked at the plant gate.', '"{q}" Fine. What do we tell the canvassers to say on a doorstep, in one sentence?'],
    guarded: ['"{q}" We have been promised that before. I will believe it when it reaches the riding.', 'You wrote "{q}" My association will want that in writing before the next meeting.'],
    hostile: ['"{q}" I knocked on doors for this party for twenty years, and I do not recognise it in that sentence.', 'You wrote "{q}" Come and say it at our annual meeting. Bring a thick coat.'],
  },
};
ENGAGE.subject = {
  friendly: ['You wrote "{q}" That is fair, and fairer than we usually get.', '"{q}" You quoted me accurately, which I notice because it is rare.', 'I read "{q}" twice. You have understood the file, which is more than some of my colleagues have.'],
  neutral: ['You wrote "{q}" That is one way to read it. Ours is on the record, and I hope you will print it as prominently.', '"{q}" I would have put it differently, and I would have been asked first.'],
  guarded: ['"{q}" My office was not called before that ran. It will remember.', 'You wrote "{q}" I hope the person who told you that is as sure of it as you sound.'],
  hostile: ['"{q}" That is not reporting, it is an editorial with a dateline.', 'You wrote "{q}" I have a letter to your editor half drafted.'],
};
ENGAGE.peer = {
  friendly: ['"{q}" I wish I had had that line first.', 'You wrote "{q}" Good. The desk will be asking the rest of us why we did not.'],
  neutral: ['"{q}" Solid. Who is your second source?', 'You wrote "{q}" It stands up. Whether it leads is another matter.'],
  guarded: ['"{q}" I would have wanted a name beside that before I filed it.', 'You wrote "{q}" Careful: that office has a long memory.'],
  hostile: ['"{q}" I heard the same thing and did not print it, for a reason.', 'You wrote "{q}" If it is wrong, we all wear it.'],
};
const FOLLOW = {
  subject: ['Will you print our reply at the same length?', 'Did you call the minister\'s office before it ran?', 'Who was your source for that?', 'Is there a second part coming, and may we see it first?', 'You are welcome to ring me before the next one.'],
  peer: ['Is there more where that came from?', 'Who else has it?', 'What did your editor cut?', 'Are you following it up tomorrow?'],
  colleague: ['What do you need from the rest of us to make it stick?', 'Will you bring it to regional caucus? I will second it.', 'Who else have you shown this to?', 'What is the answer when they ask what it costs?'],
  rival: ['Will the government side put it to a vote?', 'What would it cost, and whose budget does it come from?', 'Does the leader agree, in those words?'],
  reporter: ['What is the number?', 'When does it happen?', 'Who is against it?', 'Can I have that on the record?'],
  member: ['When will we see it in the riding?', 'Who do we write to?', 'Will the leader say the same thing?'],
};
/** Three to five NPC replies to a player's post on a board: colleagues, critics, reporters, members, each answering the post itself. */
export function repliesFor(board, text, { week, band = null, seed = '' } = {}) {
  const r = rng('reply', board, week, seed, text.length);
  const s = st();
  const mood = band === 'triumph' || band === 'success' ? 'friendly' : band === 'flop' || band === 'backfire' ? 'hostile' : r.pick(['friendly', 'neutral', 'guarded']);
  const topic = liveIssues(week)[0] ? issueLabel(liveIssues(week)[0]) : 'this';
  const mine = s.player.party;
  const pcs = mpsOf(mine), others = ['PC', 'LIB', 'NDP'].filter((p) => p !== mine).flatMap((p) => mpsOf(p).slice(0, 30));
  const sents = sentsOf(text);
  const ranked = sents.slice().sort((a, b) => Math.abs(a.split(' ').length - 13) - Math.abs(b.split(' ').length - 13));
  const out = [];
  const used = new Set();
  // a reporter's piece is answered by the people it is about and the people who read it, never by "caucus colleagues"
  const press = s.player.position === 'media';
  const add = (id, role0, m, intent, archetype0 = role0 === 'reporter' ? 'reporter' : 'any') => {
    if (!id || used.has(id)) return; used.add(id);
    const role = press && (role0 === 'colleague' || role0 === 'rival') ? 'subject' : role0;
    const archetype = archetype0;
    if (press) { const q0 = ranked.length ? ranked[out.length % ranked.length] : null; const e0 = q0 ? r.pick(ENGAGE[role === 'reporter' ? 'peer' : 'subject'][m] || ENGAGE[role === 'reporter' ? 'peer' : 'subject'].neutral).replace('{q}', clip(q0) + (/[.!?…]$/.test(clip(q0)) ? '' : '.')) : ''; out.push({ author: id, text: [e0, r.pick(FOLLOW[role === 'reporter' ? 'peer' : 'subject'])].filter(Boolean).join(' '), mood: m }); return; }
    const q = ranked.length ? ranked[out.length % ranked.length] : null;
    const base = canned(archetype, { mood: m, intent, r, vars: { topic } });
    const eng = q ? r.pick(ENGAGE[role]?.[m] || ENGAGE[role]?.neutral || ENGAGE.colleague.neutral).replace('{q}', clip(q) + (/[.!?…]$/.test(clip(q)) ? '' : '.')).replace(/\{name\}/g, s.player.name) : '';
    const follow = /\?\s*$/.test(base) || /\?\s*$/.test(eng) ? '' : r.pick(FOLLOW[role] || FOLLOW.colleague);
    out.push({ author: id, text: [eng, base, follow].filter(Boolean).join(' '), mood: m });
  };
  const member = () => extra(`gen_member_${r.int(100, 999)}`, r.pick(['Doug Ferrier', 'Marion Keats', 'Ron Lesperance', 'Gwen Talbot', 'Hector MacRae', 'Lorna Pettigrew', 'Stan Wojcik', 'Yvette Daigle']), 'Party member');
  const memberPost = (m) => { const q = ranked.length ? ranked[out.length % ranked.length] : null; const w = member(); out.push({ author: w, text: q ? `${r.pick(ENGAGE.member[m] || ENGAGE.member.neutral).replace('{q}', clip(q) + (/…$/.test(clip(q)) ? '' : '.'))}` : r.pick(['Good to hear from you on here. Now tell the leader.', 'Agreed, but who pays for it?']), mood: m }); };
  switch (board) {
    case 'caucus': case 'regional_caucus': case 'caucus_committees':
      add(r.pick(pcs), 'colleague', mood, r.pick(['no_change', 'warmer'])); add(r.pick(pcs), 'colleague', r.pick(['neutral', 'guarded']), 'no_change'); add(r.pick(pcs), 'colleague', mood === 'hostile' ? 'guarded' : r.pick(['friendly', 'neutral']), 'no_change'); if (r.chance(0.5)) add(r.pick(pcs), 'colleague', 'guarded', 'wants_something'); break;
    case 'releases': case 'letters': case 'columns': case 'broadcast': case 'editorials': case 'riding':
      add(r.pick(reporters()), 'reporter', mood, r.pick(['no_change', 'wants_something'])); add(r.pick(others), 'rival', mood === 'friendly' ? 'guarded' : 'hostile', 'cooler'); add(r.pick(reporters()), 'reporter', r.pick(['neutral', 'guarded']), 'no_change'); if (r.chance(0.6)) add(r.pick(pcs), 'colleague', mood === 'hostile' ? 'guarded' : 'friendly', 'warmer'); break;
    case 'party_forum': case 'hq':
      memberPost(mood); memberPost(r.pick(['neutral', 'guarded'])); if (r.chance(0.7)) memberPost(mood === 'hostile' ? 'hostile' : 'friendly'); if (r.chance(0.5)) add(r.pick(pcs), 'colleague', 'friendly', 'warmer'); break;
    default:
      add(r.pick(pcs.slice(0, 40)), 'colleague', mood, r.pick(['no_change', 'warmer'])); add(r.pick(others), 'rival', mood === 'friendly' ? 'neutral' : r.pick(['guarded', 'hostile']), r.pick(['no_change', 'cooler'])); add(r.pick(pcs.slice(0, 40)), 'colleague', r.pick(['neutral', 'guarded']), 'no_change'); if (r.chance(0.5)) add(r.pick(reporters()), 'reporter', r.pick(['neutral', 'guarded']), 'wants_something');
  }
  return out.filter((x) => x.author);
}
export { who };
