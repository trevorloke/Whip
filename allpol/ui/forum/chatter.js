// The living forum: words for the NPC posts that fill the boards every week. Presentation only. Everything is
// drawn deterministically (seeded by week and thread) from CONTENT's data: the party lines on the live issues,
// the canned lines, the anchors' documented outcomes, the provinces and cities, the TV/radio/gossip templates.
// Real people speak only in their public register on policy (DESIGN §12.4): party lines, procedure, courtesies.
// Words attributed to real people are invented and are never presented as quotations (the footer says so).
import { st, W, rng, who, extra, isoOf } from '../core.js';
import { issueLabel, lowerLead } from '../bridge.js';
export { issueLabel, lowerLead };

export const PARTY_WORD = { PC: 'Tory', LIB: 'Grit', NDP: 'Dipper', SC: 'Créditiste' };

export function liveIssues(week = st()?.week || 1) {
  const date = isoOf(week, 3);
  return (W()?.issues || []).filter((i) => (!i.live || i.live <= date) && (!i.until || i.until >= date));
}
export function partyLine(issue, party) {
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
    const n = w.npcs[r.mp];
    if (n && n.party === party) out.push(r.mp);
    void rid;
  }
  return out;
}
export function ministers() { return (W()?.ministry || []).filter((m) => m.house === 'Commons' && m.npcId).map((m) => m.npcId); }
export function ministerFor(keyword) {
  const m = (W()?.ministry || []).find((x) => (x.portfolios || [x.title]).some((p) => new RegExp(keyword, 'i').test(p)));
  return m?.npcId || null;
}
export const reporters = () => Object.values(W()?.npcs || {}).filter((n) => n.kind === 'reporter' || n.kind === 'media').map((n) => n.id);
export const leaders = () => W()?.partyLeaders || {};
export const officers = () => W()?.houseOfficers || {};
/** The whip of a party in the House (owner feedback 7 Dec: whip and party contacts follow the player's own party). */
export function whipOf(party, gov = 'PC') {
  const O = officers(), L = leaders();
  if (party === gov) return O.chiefGovernmentWhip || L[party] || null;
  if (party === 'LIB') return O.chiefOppositionWhip || L.LIB || null;
  if (party === 'NDP') return O.ndpWhip || O.ndpHouseLeader || L.NDP || null;
  return L[party] || null;
}
/** The House leader of a party. */
export function houseLeaderOf(party, gov = 'PC') {
  const O = officers(), L = leaders();
  if (party === gov) return O.governmentHouseLeader || L[party] || null;
  if (party === 'LIB') return O.oppositionHouseLeader || L.LIB || null;
  if (party === 'NDP') return O.ndpHouseLeader || L.NDP || null;
  return L[party] || null;
}
export const PARTY_HQ = { PC: ['PC Canada Fund', 'Party headquarters, Ottawa'], LIB: ['Liberal Party of Canada', 'Party headquarters, Ottawa'], NDP: ['New Democratic Party', 'Federal office, Ottawa'], SC: ['Ralliement créditiste', 'Party office'] };
export const PARTY_NAME = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
export const PARTY_ADJ = { PC: 'Tory', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' };
const ISSUE_MINISTER = { embassy: 'External Affairs', boat_people: 'Employment and Immigration|Immigration', petro_can: 'Energy', mortgage_deductibility: 'Finance', oil_pricing: 'Energy', gas_tax: 'Finance', referendum: 'Federal-Provincial|Justice', inflation_rates: 'Finance', freedom_of_information: 'Secretary of State|Justice', unemployment: 'Employment', fisheries: 'Fisheries', west_alienation: 'Energy' };
export const ministerOnIssue = (issue) => ministerFor(ISSUE_MINISTER[issue?.id] || 'Finance') || leaders().PC;

// ------------------------------------------------------------------------------------------------ canned lines
export function canned(archetype, { mood = null, intent = null, lang = 'en', r, vars = {} } = {}) {
  const list = (W()?.cannedLines || []).filter((x) => (x.archetype === archetype || (!archetype && x.archetype === 'any')) && (!mood || x.mood === mood) && (!intent || x.intent === intent) && (x.lang || 'en') === lang);
  const pool = list.length ? list : (W()?.cannedLines || []).filter((x) => x.archetype === 'any' && (!mood || x.mood === mood));
  const t = (r || rng(archetype, mood, intent)).pick(pool)?.text || 'Noted.';
  return fill(t, vars);
}
export function fill(t, vars = {}) {
  const s = st();
  const base = { player: s?.player?.name || 'you', topic: vars.topic || 'that', town: vars.town || townOf(), riding: W()?.ridingById?.[s?.player?.ridingId]?.name || 'the riding', ...vars };
  return String(t).replace(/\{(\w+)\}/g, (_, k) => (base[k] != null ? base[k] : ''));
}
export function townOf() { const r = W()?.ridingById?.[st()?.player?.ridingId]; return r ? r.name.split(/[—–-]/)[0].trim() : 'town'; }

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
  'I will support the leader on {issue}, but somebody in the PMO had better start returning calls from the backbench.',
  'My riding president tells me the membership is restless. A few announcements before Christmas would not hurt.',
  'We are six seats short of a majority. Every one of us should be in the House for every vote. No Friday flights.',
  'On {issue}: {line} We should be saying it louder.',
  'The Gallery is writing us off already. We can prove them wrong, but only if we stay disciplined.',
];
export function caucusLine(mpId, week, i = 0) {
  const r = rng('caucus', mpId, week, i);
  const issue = r.pick(liveIssues(week));
  return fill(r.pick(GRUMBLES), { issue: issue ? issueLabel(issue) : 'the budget', line: firstSentence(partyLine(issue, 'PC') || '') });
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
  return r.shuffle(T.callers || []).slice(0, n).map((t) => fill(t, { town: r.pick([townOf(), 'Lakefield', 'Norwood', 'Havelock', 'Bobcaygeon', 'Millbrook', 'Keene']) }));
}
export function gossipFill(week, n = 3) {
  const r = rng('gossip', week);
  return r.shuffle(W()?.templates?.gossipFallbacks || []).slice(0, n);
}
export function tvLeadIn(week) { const r = rng('tv', week); return r.pick(W()?.templates?.tvLeadIns || ['Good evening.']); }

// ------------------------------------------------------------------------------------------------ replies to the player's own posts
/** Two or three NPC replies to a player's post on a board: colleagues, critics, reporters, members. */
export function repliesFor(board, text, { week, band = null, seed = '' } = {}) {
  const r = rng('reply', board, week, seed, text.length);
  const s = st();
  const mood = band === 'triumph' || band === 'success' ? 'friendly' : band === 'flop' || band === 'backfire' ? 'hostile' : r.pick(['friendly', 'neutral', 'guarded']);
  const topic = liveIssues(week)[0] ? issueLabel(liveIssues(week)[0]) : 'this';
  const pcs = mpsOf(s.player.party), libs = mpsOf('LIB'), ndps = mpsOf('NDP');
  const out = [];
  const add = (id, archetype, m, intent) => out.push({ author: id, text: canned(archetype, { mood: m, intent, r, vars: { topic } }), mood: m });
  switch (board) {
    case 'caucus': case 'regional_caucus': case 'caucus_committees':
      add(r.pick(pcs), 'any', mood, r.pick(['no_change', 'warmer'])); if (r.chance(0.6)) add(r.pick(pcs), 'any', r.pick(['neutral', 'guarded']), 'no_change'); break;
    case 'releases': case 'letters': case 'columns': case 'broadcast': case 'editorials': case 'riding':
      add(r.pick(reporters()), 'reporter', mood, r.pick(['no_change', 'wants_something'])); if (r.chance(0.5)) add(r.pick([...libs, ...ndps]), 'any', 'hostile', 'cooler'); break;
    case 'party_forum': case 'hq':
      out.push({ author: extra(`gen_member_${r.int(100, 999)}`, r.pick(['Doug Ferrier', 'Marion Keats', 'Ron Lesperance', 'Gwen Talbot', 'Hector MacRae']), 'Party member'), text: r.pick(['Well said. Some of us have been saying that since the spring.', 'Good to hear from an MP on here. Now tell the PMO.', 'Agreed, but who pays for it?', 'The people in my riding want exactly this.']), mood }); break;
    default:
      add(r.pick([...pcs.slice(0, 40), ...libs.slice(0, 20)]), 'any', mood, r.pick(['no_change', 'warmer', 'cooler'])); if (r.chance(0.4)) add(r.pick(ndps), 'any', 'guarded', 'no_change');
  }
  return out.filter((x) => x.author);
}
export { who };
