// The living forum: words for the NPC posts that fill the boards every week. Presentation only. Everything is
// drawn deterministically (seeded by week and thread) from CONTENT's data: the party lines on the live issues,
// the canned lines, the anchors' documented outcomes, the provinces and cities, the TV/radio/gossip templates.
// Real people speak only in their public register on policy (DESIGN §12.4): party lines, procedure, courtesies.
// Words attributed to real people are invented and are never presented as quotations (Settings, About says so).
import { st, W, rng, who, extra, isoOf } from '../core.js';
import { issueLabel, lowerLead, ministersNow, officersNow, leadersNow, issueLive, hasRiding, homeBase } from '../bridge.js';
import { lineOf, situation } from '../../engine/copydesk.js';
import { issueOfText } from '../../engine/applause.js';
import { firstSentence as firstOf, stripLead, quotableSentences } from '../../engine/util.js';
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
export const firstSentence = (t) => stripLead(firstOf(t));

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
  const L = leaders(), s = st();
  // the House as it stands in this game: the opposition asks, the Prime Minister and the ministers answer
  const gov = s?.government?.party || 'PC';
  const opp = Object.keys(s?.parties || {}).filter((k) => k !== gov && k !== 'OTH' && (s.parties[k].seats || 0) > 0).sort((a, b) => (s.parties[b].seats || 0) - (s.parties[a].seats || 0));
  const askers = [...opp.slice(0, 2).map((k) => L[k]), ...r.shuffle(mpsOf(opp[0] || 'LIB')).slice(0, 2), ...r.shuffle(mpsOf(opp[1] || opp[0] || 'NDP')).slice(0, 1)].filter(Boolean);
  const pm = s?.government?.pm || L[gov];
  return iss.map((issue, i) => {
    const asker = askers[i % askers.length];
    const ap = s?.npcs?.[asker]?.party || W().npcs[asker]?.party || opp[0] || 'LIB';
    const answerer = i === 0 ? pm : ministerOnIssue(issue);
    const qLine = partyLine(issue, ap) || `What does the government intend to do about ${issueLabel(issue)}?`;
    const aLine = partyLine(issue, gov) || 'The government is studying the matter carefully.';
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
  'Can we please stop learning the leader\'s position on {issue} from the six o\'clock news? A phone call on Sunday night would do.',
  'On {issue}, the regional ministers were told on Tuesday and the backbench on Thursday. That is the wrong way round.',
  'I had a delegation from the chamber of commerce in my office on Monday. Their first question was about {issue}; their second was whether anybody in Ottawa was listening.',
  'If we are going to take a beating on {issue}, let us at least take it for something we believe in.',
  'My constituency secretary reads the papers more carefully than I do, and tells me we are losing the argument on {issue}. The secretary is usually right.',
  'Somebody should draft three sentences on {issue} that a member can say on open-line radio without a briefing book. I volunteer to test them.',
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
  // a thread's posts are drawn without replacement: the i-th voice takes the i-th line after the week's start
  const at = (hashN('grumble', week) + i * 5) % GRUMBLES.length;
  return fill(GRUMBLES[at], { issue: issue ? issueLabel(issue) : 'the budget', line: firstSentence(partyLine(issue, mine) || ''), arithmetic, office: mine === gov ? 'the PMO' : 'the leader\'s office' });
}

// ------------------------------------------------------------------------------------------------ grassroots and interest groups
const MEMBER_POSTS = [
  'Our association in {town} signed up thirty new members at the fall supper. When does the policy convention meet?',
  'Can someone at headquarters tell me where the lawn signs from May went? We will need them again sooner than anyone thinks.',
  'On {issue}: the people I talk to at the coffee shop are not convinced. We need a better answer than "we are studying it".',
  'Fundraising dinner in {town} on the 20th. Tickets fifty dollars. The MP has promised to say a few words.',
  'Is it true the national office wants to move the convention to Winnipeg? Some of us would rather it stayed in Ottawa.',
  'Letter to the members: the minority is fragile. Every riding should have a campaign committee on paper by Christmas.',
  'Our youth wing in {town} wants a resolution on {issue} for the convention floor. Who on the policy committee should they send it to?',
  'Three of us drove four hours to the regional meeting and the MP left after the lunch. I say this with love.',
  'The phone tree in {town} is ready. What we do not have is anything to say when people answer.',
  'Raffle in {town} raised six hundred dollars for the riding fund. The quilt went to the Liberal next door, which we are choosing to see as outreach.',
  'On {issue}: my neighbours are not ideologues. They want to know what it costs and when it happens.',
  'Can someone from the national office explain the new membership forms? Our secretary has been at it since August.',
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
export function gossipFill(week, n = 3, not = []) {
  const r = rng('gossip', week);
  // without replacement, and never an item the column already carries
  return r.shuffle([...new Set(W()?.templates?.gossipFallbacks || [])]).filter((t) => !not.includes(t)).slice(0, n);
}
export function tvLeadIn(week) { const r = rng('tv', week); return r.pick(W()?.templates?.tvLeadIns || ['Good evening.']); }

// ------------------------------------------------------------------------------------------------ replies to the player's own posts
export const sentsOf = (t) => quotableSentences(t, 4);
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
// ------------------------------------------------------------------------------------------------ the reply planner
// What the player said, sentence by sentence: a question gets an answer (the replier's party line on the issue, or
// a fact of the game), a proposal is weighed by what it costs and who pays, a claim is agreed with or rebutted by
// side, a fact is checked against the game's own figures.
const PROPOSAL = /\b(should|must|ought to|we need|i propose|i am calling|i call on|calling on|let us|let's|i will move|i would move|i'd like to see|bring (it|.+) forward|put .* on the table)\b/i;
const NUMBERISH = /\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion|per cent|percent|half)\b/i;
export function classify(sentence) {
  const s = String(sentence || '').trim();
  if (/\?["”']?$/.test(s)) return 'question';
  if (PROPOSAL.test(s)) return 'proposal';
  if (NUMBERISH.test(s)) return 'fact';
  return 'claim';
}
export function planReplies(text) {
  const sents = sentsOf(text);
  const order = { question: 0, proposal: 1, claim: 2, fact: 3 };
  return sents.map((s, i) => ({ s, kind: classify(s), i })).sort((a, b) => order[a.kind] - order[b.kind] || a.i - b.i);
}
// who pays for a proposal, by its words
function payer(t) {
  const x = String(t).toLowerCase();
  if (/tax|excise|levy|duty/.test(x)) return 'the taxpayer at the pump and the till';
  if (/loan|guarantee|bail|subsid|grant/.test(x)) return 'the Treasury, if the guarantee is ever called';
  if (/province|provincial|premier/.test(x)) return 'the provinces, which will want to be asked first';
  if (/rate|interest|mortgage|bank/.test(x)) return 'the borrowers, and the dollar';
  if (/job|plant|mill|worker|union|wage/.test(x)) return 'the employer first and the UI fund after';
  if (/farm|wheat|grain|fish|fisher/.test(x)) return 'the producers, through the boards';
  return 'somebody who has not been asked yet';
}
// a figure from the game, for an answer that needs one
function gameFact(k, about = '') {
  try {
    const S = situation(st(), W());
    const rate = S.econ?.prime != null ? `The prime rate is ${S.econ.prime} per cent this week.` : null, jobs = S.econ?.unemployment != null ? `Unemployment is ${S.econ.unemployment} per cent.` : null, prices = S.econ?.cpi != null ? `Prices are up ${S.econ.cpi} per cent on the year.` : null, seats = S.seats?.[S.gov] ? `The government has ${S.seats[S.gov]} seats of ${S.total}, and needs ${S.majority} to carry a vote alone.` : null;
    const x = String(about).toLowerCase();
    const fit = /rate|mortgage|interest|bank|borrow/.test(x) ? rate : /job|unemploy|plant|mill|layoff|work/.test(x) ? jobs : /price|inflation|cost of living|grocer/.test(x) ? prices : /vote|seat|minority|majority|election/.test(x) ? seats : null;
    if (fit) return fit;
    const f = [rate, jobs, prices, seats].filter(Boolean);
    return f.length ? f[k % f.length] : null;
  } catch { return null; }
}
const PLAN = {
  question: {
    same: ['To your question ("{q}"): our answer is "{line}" It is the line, and for once it is also the truth.', 'You asked "{q}" The short answer is "{line}" The long answer is in the leader\'s office, and I have asked for it.', '"{q}" Fair question. {fact} That is the number I would build the answer on.'],
    other: ['You asked "{q}" Here is our answer, since the government will not give one: "{line}"', '"{q}" I will answer it, because nobody on your side has. {fact}', 'On "{q}": we have been clear. "{line}" The member may not like the answer, but it is an answer.'],
    reporter: ['"{q}" I put the same question to the minister\'s office this morning. The answer was "{line}", which is not quite an answer. {fact}', 'You asked "{q}" The figure I have is this: {fact} Whether anyone in this building will stand behind it is another matter.'],
    member: ['"{q}" At our riding executive we asked the same thing. The answer we got was "{line}" I would like a better one.', 'You asked "{q}" {fact} That is what people at the coffee shop already know.'],
  },
  proposal: {
    same: ['"{q}" I would support it. The cost falls on {payer}, and we should say so before the other side does.', 'On "{q}": good, if we can put a price on it. It comes out of {payer}; caucus will want the figure.', '"{q}" I like it. Who carries it in committee? The money comes from {payer}, and the Treasury Board will ask.'],
    other: ['"{q}" And who pays? {payer}. The member has not said how much.', 'The member proposes "{q}" It sounds generous until you notice that the bill goes to {payer}.', '"{q}" We could support something like it, costed and with the provinces consulted. As written, it lands on {payer}.'],
    reporter: ['"{q}" What does it cost, and who pays? My guess is {payer}. Will you confirm a figure on the record?', 'You propose "{q}" Has anyone in your own party costed it? The bill would land on {payer}.'],
    member: ['"{q}" Fine, but who pays? At the plant gate they will say {payer}.', '"{q}" I would sign that petition. Just tell us what it costs before somebody else does.'],
  },
  claim: {
    same: ['"{q}" Agreed, and I will say it in my own riding this weekend.', 'You wrote "{q}" That is the argument, and you made it better than the leader\'s office did.', '"{q}" Yes. The trick is to keep saying it after the papers lose interest.'],
    other: ['"{q}" That is not how it looks from this side of the House. Our line is "{line}"', 'You wrote "{q}" The record says otherwise, and the record is printed.', '"{q}" A claim is not a policy. Show me the vote that backs it.'],
    reporter: ['"{q}" Is that the party\'s position or your own?', 'You wrote "{q}" Who in your own party disagrees? There is always somebody.'],
    member: ['"{q}" Good. Now say it where the leader can hear it.', '"{q}" We have been saying that in the riding associations since the spring.'],
  },
  fact: {
    same: ['"{q}" The figure is right, and it should be on every leaflet. {fact}', 'You wrote "{q}" Good: a number. {fact} Put the two side by side and the argument makes itself.'],
    other: ['"{q}" The figure is selective. {fact}', 'You cite "{q}" Here is the other number the member left out: {fact}'],
    reporter: ['"{q}" I checked. {fact} The member\'s figure holds, as far as I can tell.', '"{q}" Where does the figure come from? I will need the source before I print it.'],
    member: ['"{q}" That is the number people at home feel. {fact}', '"{q}" Put that on a card for the canvassers.'],
  },
};
// press pieces: the people it is about and the people who read it (only on pieces the player published)
const hashN = (...parts) => { let h = 2166136261; for (const c of parts.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
const MEMBER_NAMES = [['Doug Ferrier', 'Brandon'], ['Marion Keats', 'Truro'], ['Ron Lesperance', 'Sudbury'], ['Gwen Talbot', 'Kamloops'], ['Hector MacRae', 'Antigonish'], ['Lorna Pettigrew', 'Owen Sound'], ['Stan Wojcik', 'Thunder Bay'], ['Yvette Daigle', 'Moncton'], ['Bill Kostiuk', 'Yorkton'], ['Ruth Ainslie', 'Belleville']];
/** A party member who posts: one fixed person per thread and slot (the same id every time, so the sidebar's count holds). */
function memberOf(tid, slot) {
  const [name, town] = MEMBER_NAMES[hashN(tid, 'member', slot) % MEMBER_NAMES.length];
  return extra(`gen_member_${name.toLowerCase().replace(/[^a-z]+/g, '_')}`, name, `Party member, ${town}`);
}
/**
 * Three to five NPC replies to a player's post on a board, each answering what the post actually said (the reply
 * planner above). One fixed person per role and slot in a thread (seeded by the thread's id), never the same template
 * twice in a thread (`prior`: the thread's posts so far), and the press's own reactions only on pieces the player
 * published (`published`).
 */
export function repliesFor(board, text, { week, band = null, seed = '', threadId = null, prior = [], published = false } = {}) {
  const tid = threadId || seed || board;
  const r = rng('reply', board, week, seed, text.length);
  const s = st();
  const mood = band === 'triumph' || band === 'success' ? 'friendly' : band === 'flop' || band === 'backfire' ? 'hostile' : r.pick(['friendly', 'neutral', 'guarded']);
  const mine = s.player.party;
  const pcs = mpsOf(mine), others = ['PC', 'LIB', 'NDP'].filter((p) => p !== mine).flatMap((p) => mpsOf(p).slice(0, 30));
  const plan = planReplies(text);
  const priorText = prior.map((x) => String(x || '')).join('\n');
  const out = [], used = new Set(), usedT = new Set();
  const fixed = (pool, role, slot) => { if (!pool.length) return null; for (let i = 0; i < pool.length; i++) { const id = pool[(hashN(tid, role, slot) + i * 7) % pool.length]; if (!used.has(id)) return id; } return null; };
  // a template is used once in a thread: its longest fixed fragment must not be in the thread already
  const pickT = (arr, k) => { for (let i = 0; i < (arr || []).length; i++) { const t = arr[(k + i) % arr.length]; const frag = t.split(/\{[a-z]+\}/).sort((a, b) => b.length - a.length)[0].trim(); if (usedT.has(t) || (frag.length > 12 && priorText.includes(frag))) continue; usedT.add(t); return t; } return null; };
  const issue = (() => { try { return issueOfText(s, W(), text); } catch { return null; } })() || liveIssues(week)[0] || null;
  // a reporter's published piece is answered by the people it is about and the people who read it
  const press = s.player.position === 'media' && published;
  const reply = (id, role, m) => {
    if (!id || (typeof id === 'string' && used.has(id))) return;
    used.add(typeof id === 'string' ? id : id.id);
    const k = hashN(tid, typeof id === 'string' ? id : id.id, out.length);
    const item = plan.length ? plan[out.length % plan.length] : null;
    const q = item ? clip(item.s, 18) + (/[.!?…]$/.test(clip(item.s, 18)) ? '' : item.kind === 'question' ? '?' : '.') : null;
    if (press) {
      const pool = ENGAGE[role === 'reporter' ? 'peer' : 'subject'];
      const e0 = q ? (pickT(pool[m] || pool.neutral, k) || pickT(pool.neutral, k) || '').replace('{q}', q) : '';
      out.push({ author: id, text: [e0, pickT(FOLLOW[role === 'reporter' ? 'peer' : 'subject'], k)].filter(Boolean).join(' '), mood: m });
      return;
    }
    const party = typeof id === 'string' ? (s.npcs?.[id]?.party || W().npcs[id]?.party || null) : mine;
    const side = role === 'reporter' ? 'reporter' : role === 'member' ? 'member' : party === mine ? 'same' : 'other';
    const line = firstSentence(partyLine(issue, side === 'reporter' ? s.government?.party || 'PC' : party || mine) || '');
    const fact = gameFact(k, `${item?.s || ''} ${text}`);
    const kinds = item ? [item.kind, 'claim', 'question', 'proposal', 'fact'] : ['claim'];
    let t = null;
    for (const kd of kinds) { t = pickT((PLAN[kd][side] || []).filter((x) => (line || !x.includes('{line}')) && (fact || !x.includes('{fact}')) && (q || !x.includes('{q}'))), k); if (t) break; }
    const body = (t || `${s.player.name} has a point, and I want to think about it before I answer.`).replace('{q}', q || '').replace('{line}', line).replace('{fact}', fact || '').replace('{payer}', item ? payer(item.s) : 'somebody').replace(/\{name\}/g, s.player.name).replace(/\s+/g, ' ').trim();
    out.push({ author: id, text: body, mood: m });
  };
  const reps = reporters();
  switch (board) {
    case 'caucus': case 'regional_caucus': case 'caucus_committees':
      reply(fixed(pcs, 'colleague', 0), 'colleague', mood); reply(fixed(pcs, 'colleague', 1), 'colleague', r.pick(['neutral', 'guarded'])); reply(fixed(pcs, 'colleague', 2), 'colleague', mood === 'hostile' ? 'guarded' : 'friendly'); if (r.chance(0.5)) reply(fixed(pcs, 'colleague', 3), 'colleague', 'guarded'); break;
    case 'releases': case 'letters': case 'columns': case 'broadcast': case 'editorials': case 'riding':
      reply(fixed(reps, 'reporter', 0), 'reporter', mood); reply(fixed(others, 'rival', 0), 'rival', mood === 'friendly' ? 'guarded' : 'hostile'); reply(fixed(reps, 'reporter', 1), 'reporter', r.pick(['neutral', 'guarded'])); if (r.chance(0.6)) reply(fixed(pcs, 'colleague', 0), 'colleague', mood === 'hostile' ? 'guarded' : 'friendly'); break;
    case 'party_forum': case 'hq':
      reply(memberOf(tid, 0), 'member', mood); reply(memberOf(tid, 1), 'member', r.pick(['neutral', 'guarded'])); if (r.chance(0.7)) reply(memberOf(tid, 2), 'member', mood === 'hostile' ? 'hostile' : 'friendly'); if (r.chance(0.5)) reply(fixed(pcs, 'colleague', 0), 'colleague', 'friendly'); break;
    default:
      reply(fixed(pcs.slice(0, 40), 'colleague', 0), 'colleague', mood); reply(fixed(others, 'rival', 0), 'rival', mood === 'friendly' ? 'neutral' : r.pick(['guarded', 'hostile'])); reply(fixed(pcs.slice(0, 40), 'colleague', 1), 'colleague', r.pick(['neutral', 'guarded'])); if (r.chance(0.5)) reply(fixed(reps, 'reporter', 0), 'reporter', r.pick(['neutral', 'guarded']));
  }
  return out.filter((x) => x.author && x.text);
}
export { who };
