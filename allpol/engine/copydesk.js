// The copy desk (owner feedback 7 Dec, "writing needs to 100x"): long, varied, English copy built from the state of
// play when the live GM is not writing (desk mode, a fallback, or a field the GM left empty). Everything here reads
// the week's real facts: the seat count, the latest published poll, the economy, the divisions, the races and
// campaigns under way, the party lines on the live issues and what the player did. It never invents a number.
// French outlets and francophone people appear in English, as if translated; names and mastheads stay French.
// Pure functions of (state, world); no randomness beyond a hash of week and outlet, so a save replays the same paper.
import { conventionStories, conventionGraphics, conventionTopic } from './convpress.js';
import { im, linesFor } from './issuemeta.js';
import { ministersNow } from './ministry.js';
import { whoOf } from './who.js';
import { isSitting, longDate } from './time.js';
import { round, cap1, truncWords, words, partyTag, seatsWord, firstSentence, stripLead, quotableSentences, sentences, lowerKeep } from './util.js';
import { liveRecord, youDid, cameOff } from './liverecord.js';
import { partyHints, partyAdvice } from './party.js';
import { sitsOutside } from './parties.js';
import { institutionTopics } from './institutions.js';
import { announcedRate } from './bank.js';
import { recordHints, recordAdvice, recordTopic, recordForumPost } from './recordplay.js';
import { ACCUSING, realPersonHits } from './lint.js';
import { issueInWords } from './applause.js';

// ------------------------------------------------------------------------------------------------ small helpers
const hash = (...parts) => { let h = 2166136261; for (const c of parts.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
const pk = (arr, ...key) => (arr && arr.length ? arr[hash(...key) % arr.length] : '');
const PN = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
const NICK = { PC: 'Tories', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes' };
const ADJ = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' };
export const partyNick = (state, k) => NICK[k] || state?.parties?.[k]?.nickname || state?.parties?.[k]?.short || k;
const partyAdj = (state, k) => ADJ[k] || state?.parties?.[k]?.short || k;
const partyName = (state, k) => PN[k] || state?.parties?.[k]?.name || k;
const nm = (state, world, id) => (id ? whoOf(state, world, id)?.name || null : null);
const sur = (n) => String(n || '').split(' ').slice(-1)[0];
const first = (t) => stripLead(firstSentence(t)).trim();
/** The sentence of the player's piece a reply quotes: a whole sentence of six words or more, never a dateline. */
const quoteOf = (t) => quotableSentences(t)[0] || first(t);
/** A line that accuses a real person of something is the player's own risk: no paper is handed it to print. */
export const printable = (world, q) => !realPersonHits(world, q, { terms: ACCUSING }).length;
/**
 * The sentences of a piece that a paper could quote as the player's: in a press release what it quotes of them, and
 * nobody else it quotes; in anything else, or a release that quotes nobody, what they say in it themselves. Never the
 * dateline, the title, a line with other people's words in it, or one that accuses somebody.
 */
export function quotesOf(state, world, d) {
  if (d.result?.flags?.includes('defamatory_real_person')) return [];
  const spoken = d.kind === 'press_release' ? spokenBy(state.player, String(d.text || '')) : [];
  const own = spoken.length ? spoken.flatMap((t) => quotableSentences(t, 2)) : quotableSentences(d.text, 4).filter((q) => q !== d.title && !/["“”]/.test(q));
  return [...new Set(own.map((q) => q.replace(/,$/, '.').trim()))].filter((q) => { const n = words(q).length; return n >= 6 && n <= 45 && printable(world, q); }).slice(0, 4);
}
const GIVEN_TO = /\b(?:said|says|added|adds|told|wrote|noted|explained|continued|stated|asked|declared)\b/;
const KNOWN_AS = { mp: /\bthe (?:member|MP)\b/i, candidate: /\bthe candidate\b/i, senator: /\bthe senator\b/i, mayor: /\bthe mayor\b/i };
/** What stands between quotation marks in a release and is given to the player ("said Mrs. Hollis", "the member said", "she added"). */
function spokenBy(p, text) {
  const sur = p.name.split(' ').slice(-1)[0], out = [];
  let last = 0, own = true;
  for (const m of text.matchAll(/["“]([^"”]{12,600})["”]/g)) {
    const end = m.index + m[0].length;
    const after = text.slice(end, end + 90).split(/[\n"“]/)[0], before = text.slice(Math.max(last, m.index - 90), m.index).split('\n').pop();
    const by = GIVEN_TO.test(after) ? after : GIVEN_TO.test(before) ? before : '';
    if (by.includes(sur) || KNOWN_AS[p.position || 'mp']?.test(by)) own = true;
    else if (by && !/\b(?:he|she|they|I)\b/i.test(by)) own = false; // somebody else; a "he added", or nothing at all, goes on with the last speaker
    if (own) out.push(m[1]);
    last = end;
  }
  return out;
}
const COMMON = new Set(['the', 'a', 'an', 'no', 'more', 'new', 'who', 'what', 'where', 'when', 'why', 'how', 'after', 'time', 'it', 'its', 'there', 'they', 'their', 'this', 'that', 'in', 'on', 'for', 'with', 'both', 'every', 'some', 'our', 'we', 'jobs', 'rates', 'inflation', 'unemployment', 'oil', 'gas', 'mortgage', 'homeowners', 'refugee', 'fishermen', 'fish', 'business', 'churches', 'towns', 'motorists', 'consumers', 'leaders', 'parties', 'delegates', 'election', 'campaign', 'pressure', 'opposition', 'ministers', 'backbenchers', 'premiers', 'caucus', 'plant', 'young', 'secrets', 'access', 'freedom', 'sponsorship', 'polls', 'dollar', 'bank', 'embassy', 'federalists', 'referendum', 'restraint']);
const lower1 = (t) => { const w = String(t || '').split(/[\s:,]/)[0]; return COMMON.has(w.toLowerCase()) && !/^[A-Z]{2,}/.test(w) ? String(t).charAt(0).toLowerCase() + String(t).slice(1) : String(t || ''); };
/** A quotation followed by its attribution: the full stop inside becomes a comma. */
const qa = (line) => `"${first(line).replace(/[.]$/, ',')}"`;
const num = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const sgn = (x) => (x > 0 ? `up ${round(x, 1)}` : x < 0 ? `down ${round(-x, 1)}` : 'unchanged');
const ridingOf = (state, world) => (state.player.ridingDeferred ? 'Ottawa' : world.ridingById?.[state.player.ridingId]?.name || 'the riding');
const POSITION = { mp: 'the member for', candidate: 'the candidate in', senator: 'the Senator from', staffer: 'a party strategist from', organiser: 'a party organiser from', media: 'the Gallery reporter from' };
export const playerTag = (state, world) => {
  const p = state.player;
  if (p.position !== 'media' && state.government?.pm === p.id) return 'the Prime Minister';
  if (p.position !== 'media' && state.parties?.[p.party]?.leaderId === p.id) return `the ${ADJ[p.party] || state.parties[p.party]?.short || p.party} leader`;
  // a record goes with the name on first reference: "the member for Brandon—Souris and former mayor of Brandon"
  const styled = p.styledAs ? String(p.styledAs).replace(/^the /, '') : '';
  if (styled && ['mayor', 'mla', 'lobbyist', 'union', 'business'].includes(p.position)) return `the ${styled}`;
  if (p.ridingDeferred && p.position && p.position !== 'mp') return ({ candidate: 'a candidate still looking for a riding', staffer: 'a party strategist', organiser: 'a party organiser', media: 'of the Press Gallery' }[p.position] || 'a party figure') + (styled && p.position !== 'media' ? ` and ${styled}` : '');
  const base = POSITION[p.position || 'mp'] ? `${POSITION[p.position || 'mp']} ${ridingOf(state, world)}` : ({ mayor: 'a mayor', mla: 'a provincial member', lobbyist: 'an Ottawa lobbyist', union: 'a labour leader', business: 'a business leader' }[p.position] || `the member for ${ridingOf(state, world)}`);
  return styled ? `${base} and ${styled}` : base;
};

// The Créditistes' lines in the data are in French; the game prints English (as if translated).
const SC_EN = {
  embassy: 'Election promises must not cost Quebecers their jobs.', boat_people: 'Let us welcome them, but help our own unemployed first.', petro_can: 'Petro-Canada should serve consumers, not bureaucrats.',
  mortgage_deductibility: 'A good start for families who own their homes.', oil_pricing: 'Quebec consumers must not pay for Alberta.', gas_tax: 'Eighteen cents a gallon is too much for the regions.',
  referendum: 'Quebec must stay in Canada, with more respect.', inflation_rates: 'Social credit means cheap money for families.', freedom_of_information: 'More openness, less bureaucracy.',
  unemployment: 'Jobs in the regions, not only in Montreal.', fisheries: 'The fishermen of the Gaspé deserve better.', west_alienation: 'The West and Quebec have the same problem: Ottawa.',
};
const FRENCHY = /[éèêàçùûôîï]|\b(les|des|du|pas|pour|doit|doivent)\b/i;
/** A party's line on an issue, in English. */
export function lineOf(world, issueId, party, { gov = null, k = 0 } = {}) {
  const i = world.issueById?.[issueId] || (world.issues || []).find((x) => x.id === issueId);
  if (!i) return null;
  // with the government named, the line is the one the party would speak from its side of this House
  if (gov && (i.lines || !(gov === 'PC'))) { const v = linesFor(i, party, gov); return v.length ? v[Math.abs(Math.trunc(k)) % v.length] : null; }
  if (i.lines) { const v = linesFor(i, party, gov || 'PC'); if (v.length) return v[Math.abs(Math.trunc(k)) % v.length]; }
  const l = i?.partyLines?.[party];
  if (!l) return null;
  return FRENCHY.test(l) ? SC_EN[issueId] || null : l;
}
const issueOf = (world, id) => world.issueById?.[id] || (world.issues || []).find((x) => x.id === id) || null;
const ISSUE_MIN = { embassy: 'External Affairs', boat_people: 'Immigration', petro_can: 'Energy', mortgage_deductibility: 'Finance', oil_pricing: 'Energy', gas_tax: 'Finance', referendum: 'Federal-Provincial', inflation_rates: 'Finance', freedom_of_information: 'Justice', unemployment: 'Employment', fisheries: 'Fisheries', west_alienation: 'Energy' };
const ISSUE_PHRASE = { embassy: 'the Jerusalem embassy promise', boat_people: 'the Indochinese refugees', petro_can: 'the sale of Petro-Canada', mortgage_deductibility: 'the mortgage interest credit', oil_pricing: 'the price of Alberta oil', gas_tax: 'the 18-cent excise on gasoline', referendum: 'the Quebec referendum', inflation_rates: 'inflation and interest rates', freedom_of_information: 'freedom of information', unemployment: 'jobs', fisheries: 'the Atlantic fishery', west_alienation: 'the anger in the West' };
export const issuePhrase = (world, id) => ISSUE_PHRASE[id] || im(id)?.say || lower1(issueOf(world, id)?.title || 'the matter');
/** The npc id of the minister who holds a file in this game, or null (a minister speaks only on the files they hold). */
export function ministerOnFile(state, world, issueId) {
  const key = ISSUE_MIN[issueId] || im(issueId)?.file;
  if (!key) return null;
  const m = ministersNow(state, world).find((x) => (x.portfolios || [x.title]).some((p) => new RegExp(key, 'i').test(p)));
  return m?.npcId || null;
}
function ministerOn(state, world, issueId) {
  // the minister who holds the file in this game (a new government names its own: ministry.js)
  const key = ISSUE_MIN[issueId] || im(issueId)?.file;
  const m = key && ministersNow(state, world).find((x) => (x.portfolios || [x.title]).some((p) => new RegExp(key, 'i').test(p)));
  const w = m?.npcId ? whoOf(state, world, m.npcId) : null;
  const port = m ? (m.portfolios || [m.title]).find((p) => new RegExp(key, 'i').test(p)) || m.title : null;
  return w?.name ? { name: w.name, title: /^(Minister|Secretary|President|Solicitor|Postmaster|Leader|Prime)/.test(port || '') ? port : `${port || key} Minister` } : null;
}

/**
 * The minister whom a text calls on by the name of the office ("the Minister of Transport", "the finance minister"), as
 * the posts are held now, or null: nobody is guessed at, and a province's minister is not Ottawa's.
 */
export function ministerNamed(state, world, text) {
  const t = String(text || '').toLowerCase();
  if (state.player?.position === 'mla') return null;
  let best = null;
  for (const m of ministersNow(state, world)) {
    if (!m.npcId || m.npcId === state.player?.id || m.title === 'Prime Minister') continue;
    for (const post of m.portfolios?.length ? m.portfolios : [m.title]) {
      if (/\(|^Minister (?:of State|responsible|for)\b|^Leader/.test(post)) continue;
      const files = post.replace(/^(?:Minister of|Secretary of State for) (?:the )?/, '').toLowerCase().split(/,? and |, /).map((x) => x.replace(/^national /, ''));
      for (const f of files) {
        const at = t.search(new RegExp(/general$|^president|^secretary/.test(f) ? `\\b${f}\\b` : `\\b(?:minister of (?:the )?(?:national )?${f}|${f} minister)\\b`));
        if (at < 0 || (best && at >= best.at) || /(?:provincial|ontario|quebec|alberta|manitoba|saskatchewan|columbia|scotia|brunswick|newfoundland|island|queen's park)(?:'s)?\s[^.]{0,12}$/.test(t.slice(Math.max(0, at - 34), at))) continue;
        best = { at, id: m.npcId, title: post };
      }
    }
  }
  const name = best && whoOf(state, world, best.id)?.name;
  return name ? { name, title: best.title } : null;
}

export const PRIVATE_KINDS = new Set(['caucus_speech', 'caucus_submission', 'pitch_letter', 'private_note', 'letter_private', 'application_letter']);
/** How a judged piece landed: 'good', 'bad' or 'mid' (a desk read has no band, so its quality stands in). */
export function landed(d) { const b = d?.result?.band; if (b === 'triumph' || b === 'success') return 'good'; if (b === 'flop' || b === 'backfire') return 'bad'; if (b === 'desk') return (d.result.Q ?? 0.5) >= 0.62 ? 'good' : (d.result.Q ?? 0.5) < 0.38 ? 'bad' : 'mid'; return 'mid'; }

// ------------------------------------------------------------------------------------------------ the situation
/** The facts every piece draws on this week. */
export function situation(state, world) {
  const ids = Object.keys(state.parties || {}).filter((k) => (state.parties[k].seats || 0) > 0).sort((a, b) => state.parties[b].seats - state.parties[a].seats);
  const seats = Object.fromEntries(ids.map((k) => [k, state.parties[k].seats]));
  const total = ids.reduce((t, k) => t + seats[k], 0) || 282;
  const majority = Math.floor(total / 2) + 1;
  const gov = state.government?.party || ids[0] || 'PC';
  const opp = ids.filter((k) => k !== gov);
  const pub = state.polls?.published || [];
  const poll = pub[pub.length - 1] || null, prevPoll = pub[pub.length - 2] || null;
  const econ = state.economy?.weekly ? { ...state.economy.weekly, bankRate: announcedRate(state) } : null;
  const wk = state.week;
  const divisions = (state.house?.divisions || []).filter((d) => d.week === wk || d.week === wk - 1);
  const races = (state.races || []).filter((r) => r.status === 'open').map((r) => raceFacts(state, world, r));
  const decided = (state.races || []).filter((r) => r.status === 'decided' && (state.log || []).some((l) => l.type === 'race_decided' && l.party === r.party && l.week >= wk - 1 && l.winner === r.winner)).map((r) => raceFacts(state, world, r));
  const reports = (state.elections || []).filter((e) => e.week === wk || e.week === wk - 1);
  const due = state.electionDue || null;
  const campaign = state.flags?.campaign ? { weeksLeft: due ? due.week - wk : null, cause: due?.cause || null, beats: (state.campaign?.events || []).filter((e) => e.week === wk || e.week === wk - 1) } : null;
  const byCalled = Object.values(state.house?.byElections || {}).filter((b) => b.status === 'called').map((b) => ({ name: world.ridingById[b.ridingId]?.name, week: b.pollingWeek, player: !!b.playerCandidate }));
  const p = state.player;
  // what the papers can know: a caucus speech, a note to caucus or a private letter is not public unless it leaked
  const leaked = new Set((state.log || []).filter((l) => l.type === 'leak' || l.type === 'caucus_leak').map((l) => l.ref));
  const docs = Object.values(p.docs || {}).filter((d) => (d.week === wk || d.week === wk - 1) && d.text && !d.aide && ['judged', 'applied'].includes(d.status) && (!PRIVATE_KINDS.has(d.kind) || leaked.has(d.id)));
  const leader = (k) => nm(state, world, state.parties[k]?.leaderId);
  // what the player did in the turn's live scenes, in public (liverecord.js): Question Period, races, the trail, scrums
  let liveRec = [];
  try { liveRec = liveRecord(state, world, { publicOnly: true }).filter((e) => e.what); } catch { liveRec = []; }
  const weight = (e) => (e.quote ? 3 : 0) + (e.won != null ? 2 : 0) + (e.kind === 'qp' && /^(asked|answered|directed|set)/.test(e.what) ? 2 : 0) + (/^(won|lost|fought|spoke)/.test(e.what) ? 3 : 0) + (/^(watched|sat|thumped)/.test(e.what) ? -3 : 0) + (e.week === wk ? 1 : 0) + (e.kind === 'party' ? 5 : 0);
  const live = liveRec.slice().sort((a, b) => weight(b) - weight(a)).slice(0, 4);
  return { live, wk, date: state.date, ids, seats, total, majority, gov, opp, minority: seats[gov] < majority, short: Math.max(0, majority - (seats[gov] || 0)), pm: nm(state, world, state.government?.pm) || leader(gov), leader, poll, prevPoll, econ, divisions, races, decided, reports, campaign, byCalled, docs, sitting: isSitting(world, wk), sittingNext: isSitting(world, wk + 1) };
}
const PLANKS = [
  'a balanced budget inside four years and no new taxes on gasoline', 'an industrial strategy with Canadian ownership at its centre', 'a new deal with the provinces, starting with energy revenues',
  'a party rebuilt from the riding associations up, not from the leader\'s office down', 'jobs first: a national employment program aimed at the regions', 'a constitution brought home, with Quebec at the table',
  'tax relief for families squeezed by mortgage rates', 'an elected Senate and a stronger voice for the West', 'a foreign policy that pays its way: trade first, speeches second', 'a guaranteed price floor for farmers and fishermen',
];
const STYLE = ['a platform orator who fills a hall', 'a kitchen-table campaigner who remembers names', 'the organisers\' candidate, with a list in every riding', 'the caucus favourite, careful with every word', 'the outsider, running against the party\'s own backrooms', 'the policy candidate, with a paper for every question'];
const STOPS = { Ontario: ['Sudbury', 'London', 'Kingston', 'Thunder Bay', 'Hamilton'], Quebec: ['Trois-Rivières', 'Sherbrooke', 'Chicoutimi', 'Rimouski', 'Hull'], Atlantic: ['Moncton', 'Sydney', 'Corner Brook', 'Charlottetown', 'Truro'], Prairies: ['Brandon', 'Saskatoon', 'Red Deer', 'Lethbridge', 'Yorkton'], BC: ['Kamloops', 'Prince George', 'Nanaimo', 'Kelowna', 'Burnaby'] };
const ALLSTOPS = Object.values(STOPS).flat();
function raceFacts(state, world, r) {
  const tot = r.candidates.reduce((t, c) => t + Math.max(0, c.support), 0) || 1;
  const delegates = state.parties[r.party]?.delegates || 3000;
  const cands = r.candidates.map((c) => {
    const w = whoOf(state, world, c.id) || {};
    const g = state.generated?.[c.id] || world.npcs?.[c.id] || {};
    const region = g.region || 'Ontario';
    return { id: c.id, name: c.id === state.player.id ? state.player.name : w.name || 'A candidate', player: c.id === state.player.id, share: round((c.support / tot) * 100, 1), delegates: Math.round((c.support / tot) * delegates), plank: pk(PLANKS, r.id, c.id), second: pk(PLANKS, c.id, r.id, 2), style: pk(STYLE, c.id), region, stop: pk(STOPS[region] || ALLSTOPS, c.id, state.week), newcomer: !!g.rising };
  }).sort((a, b) => b.share - a.share);
  return { id: r.id, party: r.party, name: partyName(state, r.party), nick: partyNick(state, r.party), cause: r.cause, weeksLeft: Math.max(0, r.conventionWeek - state.week), cands, ballots: r.ballots || [], winner: nm(state, world, r.winner) || (r.winner === state.player.id ? state.player.name : null), endorsed: r.endorsements?.[state.player.id] ? nm(state, world, r.endorsements[state.player.id]) : null, delegates };
}

// ------------------------------------------------------------------------------------------------ paragraphs
function pollLine(S, state) {
  const P = S.poll;
  if (!P?.national) return null;
  const order = Object.keys(P.national).filter((k) => k !== 'OTH' && P.national[k] != null).sort((a, b) => P.national[b] - P.national[a]);
  const parts = order.slice(0, 4).map((k) => `the ${partyNick(state, k)} at ${round(P.national[k], 0)}`);
  const d = S.prevPoll?.national ? round((P.national[S.gov] || 0) - (S.prevPoll.national[S.gov] || 0), 0) : 0;
  return { text: `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`, lead: order[0], govDelta: d, gap: round(P.national[order[0]] || 0, 0) - round(P.national[order[1]] || 0, 0), pollster: /Gallup/i.test(P.pollster || '') ? 'Gallup poll' : /^polling average$/i.test(P.pollster || '') ? 'polling average' : P.pollster || 'Gallup poll', govAt: round(P.national[S.gov] || 0, 0) };
}
function arithmetic(S, state, k) {
  const g = partyNick(state, S.gov);
  const others = S.opp.slice(0, 3).map((x) => `${num(S.seats[x])} ${partyNick(state, x)}`.replace(/^one (.*)s$/, 'one $1'));
  if (!S.minority) return pk([`With ${S.seats[S.gov]} of the ${seatsWord(S.total)}, the ${g} can pass what they like; the only arithmetic that matters is inside their own caucus room.`, `The ${g} hold a majority of ${S.seats[S.gov]} in a House of ${S.total}. The opposition can delay and embarrass. It cannot defeat.`], k);
  return pk([
    `${S.seats[S.gov]} seats on the government side. ${S.majority} needed. Everything else in this story follows from those two numbers.`,
    `Count the House before reading the speeches: ${S.seats[S.gov]} ${g}, ${others.join(', ')}.`,
    `The government whip's tally sheet still reads ${S.seats[S.gov]} against ${S.total - S.seats[S.gov]}.`,
    `Nothing moves in this Parliament without a count. The ${g} hold ${S.seats[S.gov]} of ${seatsWord(S.total)}; ${S.majority} is a majority; the difference is made up, or not, one conversation at a time.`,
    `Behind every speech is the same sum: ${S.seats[S.gov]} government members, ${S.total - S.seats[S.gov]} others, and a majority that begins at ${S.majority}.`,
    `The government survives on the opposition's unwillingness to combine. Should ${others.slice(0, 2).join(' and ')} ever vote together with the rest, ${S.seats[S.gov]} ${g} would not be enough.`,
    `The arithmetic has not changed: ${S.seats[S.gov]} ${g} in a House of ${S.total}, ${num(S.short)} short of a majority, with ${others.join(', ')} across the floor. Every division is a negotiation.`,
    `The ${g} have ${seatsWord(S.seats[S.gov])} and need ${S.majority}. The gap of ${num(S.short)} has to be found, vote by vote, among ${others.join(' and ')}, and none of them is selling cheaply.`,
    `In a ${S.total}-seat House the government sits ${num(S.short)} short with ${S.seats[S.gov]}. That is why a file like this one is counted before it is debated, and why the whips of all ${num(Math.max(2, Object.keys(S.seats).filter((x) => x !== 'OTH' && S.seats[x] > 0).length))} parties were busier this week than the ministers.`,
  ], k);
}
function econLine(S, slant, k) {
  const e = S.econ;
  if (!e) return null;
  const bits = { prime: e.prime != null ? `a prime rate of ${e.prime} per cent` : null, cad: e.cad != null ? `a dollar worth ${e.cad} U.S. cents` : null, cpi: e.cpi != null ? `prices running ${e.cpi} per cent above last year` : null, u: e.unemployment != null ? `unemployment at ${e.unemployment} per cent` : null };
  const all = Object.values(bits).filter(Boolean);
  if (!all.length) return null;
  // two of the week's figures, a different pair for each paper, so no two stories recite the same list
  const r0 = hash(slant, k) % all.length;
  const have = all.length > 2 ? [all[r0], all[(r0 + 1 + (hash(k, slant) % (all.length - 1))) % all.length]] : all;
  const list = have.length > 1 ? `${have.slice(0, -1).join(', ')} and ${have[have.length - 1]}` : have[0];
  const by = {
    establishment: [`The numbers that frame the argument are not in dispute: ${list}. Bay Street's question is what any of this does to the deficit, and whether the bond market believes the answer.`, `Behind the politics sit the figures the Finance Department watches: ${list}. Investors want to hear a number for the deficit before they hear another speech.`, `On Bay Street the week was read in figures, not speeches: ${list}.`, `The figures on the deputy minister's desk this week: ${list}. None of them moved because of anything said in the House.`, `For the record, the economy the politicians are arguing about: ${list}.`, `Set beside ${list}, the week's speeches look smaller than they sounded.`],
    populist_right: [`Here is what it looks like from the kitchen table: ${list}. Nobody on the Hill pays their own mortgage out of a pay packet that shrinks every month.`, `Do the math Ottawa will not: ${list}. That is the bill, and the taxpayer gets it.`],
    liberal_progressive: [`For a family renewing a mortgage this fall the debate is not abstract: ${list}. The people paying for the delay do not sit in the House.`, `The human arithmetic is harsher than the parliamentary kind: ${list}, and a winter coming.`],
    western: [`From Calgary it reads differently. With ${list}, the West is asked once more to wait while the East decides what its oil is worth.`, `The oilpatch keeps its own ledger: ${list}, and every month of indecision in Ottawa is a rig that does not move.`],
    nationalist_fr: [`Seen from Montreal, the figures are the same and the meaning is not: ${list}. Quebec is told to wait for a federal answer while its own question, the one that matters, is put off again.`, `In Quebec the debate is heard through another one. With ${list}, each party in Ottawa is also speaking, whether it admits it or not, to the referendum that is coming.`],
    atlantic: [`Down here the figures land harder: ${list}. A region that lives on freight rates, fish and federal cheques reads every Ottawa decision twice.`, `In the Atlantic provinces, ${list} is not a statistic. It is the price of staying.`],
  };
  return pk(by[slant] || by[{ federalist_fr: 'liberal_progressive', populist_fr: 'populist_right', prairie: 'western', pacific: 'western', capital: 'establishment', anglo_quebec: 'establishment', acadian: 'atlantic' }[slant]] || by.establishment, slant, k);
}
const SAID = ['said', 'told reporters', 'insisted', 'said in the foyer', 'replied', 'argued'];
function reaction(S, state, world, issueId, k, { max = 3 } = {}) {
  const out = [];
  const gl = lineOf(world, issueId, S.gov, { gov: S.gov, k });
  const min = ministerOn(state, world, issueId);
  if (gl) out.push(min ? `${qa(gl)} ${min.name}, the ${min.title}, ${pk(SAID, k, 1)}.` : `${qa(gl)} a government spokesman ${pk(SAID, k, 1)}.`);
  const opps = S.opp.filter((x) => lineOf(world, issueId, x, { gov: S.gov, k }));
  const order = [opps[k % Math.max(1, opps.length)], ...opps.filter((_, i) => i !== k % Math.max(1, opps.length))].filter(Boolean).slice(0, max - 1);
  const VERB = { 0: ['were having none of it', 'called that an evasion', 'said the answer changes nothing'], 1: ['went further', 'came at it from the other side', 'had their own grievance'], 2: ['added a warning of their own', 'spoke for the regions'] };
  order.forEach((x, i) => { const l = lineOf(world, issueId, x, { gov: S.gov, k: k + i }); out.push(i === 0 ? `The ${partyNick(state, x)} ${pk(VERB[0], k, x)}. ${qa(l)} ${pk(['a front-bencher said', 'the party\'s critic said', 'one of its members said in the foyer'], k, i)}.` : `The ${partyNick(state, x)} ${pk(VERB[i] || VERB[1], k, x)}: "${first(l)}"`); });
  return out;
}
function playerPara(S, state, world, issueId, k) {
  const p = state.player;
  if ((p.position || 'mp') === 'media') return null; // the Gallery reports the argument; it is not a party to it
  // heard from on this matter: the piece has to be about it
  const d = (issueId && S.docs.find((x) => issueInWords(state, world, x)?.id === issueId)) || null;
  if (!d) return null;
  const sents = quotesOf(state, world, d);
  const q = sents[hash(k, d.id) % Math.max(1, Math.min(3, sents.length))] || sents[0];
  if (!q) return null;
  const how = { press_release: 'in a statement from the office', qp_question: 'on the floor in Question Period', so43: 'rising under Standing Order 43', maiden_speech: 'in a maiden speech', debate_speech: 'in debate', op_ed: 'in an article offered to the papers', town_hall: 'at a public meeting at home', news_story: 'in print', column: 'in a column', caucus_speech: 'in a closed caucus meeting, according to a member who was in the room', caucus_submission: 'in a note to caucus that has found its way to the Gallery' }[d.kind] || 'this week';
  const band = landed(d);
  const tail = band === 'good' ? pk([' The line was being repeated in the lobbies by evening.', ' It was noticed on both sides of the House.', ' Reporters asked for copies.'], k) : band === 'bad' ? pk([' It did not travel far.', ' The front bench did not pick it up.'], k) : '';
  return `Among those heard from was ${p.name}, ${playerTag(state, world)}, ${how}: "${truncWords(q, 40)}"${tail}`;
}
// The player's live scene as the papers saw it (desk mode's answer to the live GM's use of ctx.liveScenes).
const LIVE_WHERE = { qp: 'In the Commons', race: 'On the leadership trail', campaign: 'On the campaign trail', nomination: 'In the riding', press: 'On the Hill', seat: 'In the by-election' };
const LIVE_READ = {
  good: ['It was the exchange the Gallery was still talking about at the dinner hour.', 'Members on both sides took note.', 'The other parties\' researchers were seen asking for the transcript.', 'It will be clipped, quoted and used.', 'By evening the line was being repeated in the lobbies.'],
  bad: ['It will be remembered for the wrong reasons.', 'The other side could hardly believe its luck.', 'Friends called it a bad day; rivals called it a pattern.', 'It was not the week\'s best moment, and those close by did not pretend otherwise.'],
  mid: ['It changed no votes and made no enemies.', 'It was noted, if not much more.', 'The Gallery filed it and moved on.', 'It is the kind of work that shows up later, or not at all.'],
};
export function livePara(S, state, world, k = 0, { which = null } = {}) {
  const L = S.live || [];
  if (!L.length) return null;
  const e = which ?? L[hash(k, S.wk, 'lv') % Math.min(2, L.length)];
  const p = state.player, tag = playerTag(state, world), name = p.name;
  const q = e.quote ? `"${String(e.quote).replace(/"/g, '\'')}"` : null;
  const band = e.won === true ? 'good' : e.won === false ? 'bad' : 'mid';
  const read = pk(LIVE_READ[band], k, e.what, 'r');
  const how = e.how || '';
  const where = LIVE_WHERE[e.kind] || 'This week';
  const forms = [
    `${where}, ${name}, ${tag}, ${e.what}${q ? `, saying: ${q}` : '.'} ${how} ${read}`,
    `${name}, ${tag}, ${e.what}${q ? `: ${q}` : '.'} ${how} ${read}`,
    `It was also the week ${name}, ${tag}, ${e.what}. ${q ? `The words were these: ${q} ` : ''}${how} ${read}`,
    `${how ? `${how} That was the upshot when ${name}, ${tag}, ${e.what}.` : `${name}, ${tag}, ${e.what}.`}${q ? ` The record has it as: ${q}` : ''} ${read}`,
  ];
  return forms[hash(k, e.week, e.what) % forms.length].replace(/\s+/g, ' ').replace(/\.\./g, '.').trim();
}
function nextPara(S, state, world, k) {
  const bits = [];
  if (S.campaign) bits.push(S.campaign.weeksLeft != null && S.campaign.weeksLeft > 0 ? `Polling day is ${num(S.campaign.weeksLeft)} week${S.campaign.weeksLeft === 1 ? '' : 's'} away, and everything said this week was said with that in mind.` : 'The country votes next, and nothing else will be decided until it has.');
  else if (S.races[0]) { const r = S.races[0]; bits.push(`All of it plays out against the ${r.name} leadership race, where ${r.cands[0].name} leads the delegate estimates with about ${r.cands[0].share} per cent and the convention is ${r.weeksLeft <= 1 ? 'days' : `${num(r.weeksLeft)} weeks`} away.`); }
  if (!S.campaign) bits.push(S.sittingNext ? pk(['The House sits again next week, and the opposition has served notice it will return to the subject at the first Question Period.', 'The matter comes back to the floor when the House resumes; the whips have already begun counting.', 'Next week brings the file back before the House, and with it the next count of heads.', 'Members return to the chamber next week. The first test will be whether the minister says anything on Monday that was not said on Friday.', 'The opposition House leaders meet before the next sitting to decide whether to spend a supply day on it.', 'Expect it at two o\'clock on the first sitting day, when the questions begin.'], k) : pk(['The House is not sitting next week. Members go home to hear about it from the people who sent them.', 'With members in their ridings next week, the argument moves from the chamber to the Legion halls and the open-line shows.', 'Parliament is in recess next week, which settles nothing and gives everyone time to count.', 'There is no sitting next week. Ministers will be in their departments; their critics will be on the radio.', 'The recess gives the government a week without Question Period. It rarely gives it a week without questions.', 'Next week the Hill is quiet and the ridings are not.'], k));
  return bits.join(' ');
}
function pollPara(S, state, slant, k) {
  const L = pollLine(S, state);
  if (!L) return null;
  const trend = L.govDelta ? `The government party is ${sgn(L.govDelta)} from the previous published sounding.` : 'The government party has not moved since the previous published sounding.';
  const read = !L.gap ? 'Nothing separates the first two parties, and both of them know it.' : L.lead === S.gov ? pk([`A lead of ${L.gap} is thin comfort for a government ${S.minority ? 'without a majority' : 'with this much on its plate'}.`, `It leads, but by ${L.gap}, and leads of that size have melted before.`], k) : pk([`Trailing by ${L.gap}, the government has every reason to avoid an election and the opposition every reason to wonder whether to force one.`, `A gap of ${L.gap} is the fact that sits behind every calculation on the opposition benches.`], k);
  return `${/^polling average$/i.test(String(L.pollster || '')) ? 'The polling average puts' : `The latest ${L.pollster} figures put`} ${L.text}. ${trend} ${read}`;
}

// What a reader needs to know to follow the file (well-established background only; the figures are code's).
function background(S, world, issueId, k) {
  const e = S.econ || {};
  const B = {
    embassy: ['The promise to move Canada\'s embassy in Israel from Tel Aviv to Jerusalem was made in the heat of the 1979 campaign. In office it met warnings from Arab governments and from Canadian firms with contracts in the region, and Robert Stanfield was asked to study how, or whether, to carry it out.'],
    boat_people: ['Church basements, service clubs and groups of neighbours have been signing sponsorship forms for families fleeing Vietnam, Laos and Cambodia faster than the Immigration Department can process them. The question for Ottawa is no longer whether Canadians will open their doors, but whether the government can keep up with them.'],
    petro_can: ['Petro-Canada was created as a Crown corporation in 1975 to give Ottawa a window on the oil industry. The Conservatives campaigned on returning it to private hands; the company has since become more popular with the public than the promise to sell it.'],
    mortgage_deductibility: ['The plan to let homeowners deduct mortgage interest and property tax was the centrepiece of the Conservative campaign. Its cost to the treasury, and the fact that renters get nothing from it, have made it harder to deliver than to promise.'],
    oil_pricing: [`Canadian crude is held by federal-provincial agreement far below the world price${e.oilDomestic != null && e.oilWorldUsd != null ? `: $${e.oilDomestic} a barrel at the wellhead against roughly $${e.oilWorldUsd} U.S. abroad` : ''}. Alberta owns the resource and wants the gap closed; Ontario, which burns the oil, wants it closed slowly; Ottawa must find a number both will sign.`],
    gas_tax: ['The budget\'s excise of 18 cents on a gallon of gasoline was meant to cut consumption and the deficit together. It lands hardest where there is no bus to take instead.'],
    referendum: ['The Parti Québécois government elected in 1976 has promised Quebecers a referendum on sovereignty-association. Every federal party says it wants a No; they do not agree on who should say so, or how loudly, from Ottawa.'],
    inflation_rates: [`The Bank of Canada has followed American rates upward to defend the dollar${e.bankRate != null ? `, taking the bank rate to ${e.bankRate} per cent` : ''}. The cost arrives in every mortgage renewal, farm operating loan and small-business line of credit in the country.`],
    freedom_of_information: ['A law giving citizens a right to see government files was promised by the Conservatives in opposition. Governments that promise openness in opposition tend to discover the virtues of discretion in office, and the drafting has been slow.'],
    unemployment: [`${e.unemployment != null ? `With the jobless rate at ${e.unemployment} per cent, the` : 'The'} burden is not evenly shared: it is heaviest among the young and in the Atlantic provinces, eastern Quebec and the single-industry towns of the North.`],
    fisheries: ['Canada declared its 200-mile fishing limit on 1 January 1977. Who fishes inside it, how much, and which plants get the catch have been argued over in every port since.'],
    west_alienation: ['The West sent Conservatives to Ottawa from almost every seat it has, and expects the result to count for something. The old complaint has not changed: decisions about Western resources are taken where the votes are, and the votes are in Ontario and Quebec.'],
  };
  return pk(B[issueId] || im(issueId)?.body || [], issueId, k) || null;
}
/**
 * What a story on this subject may rest on, in short plain lines, for whoever writes it at the end of a turn
 * (turnwords.js): the background, where the parties stand, the figures that belong to it. Every line is code's.
 */
export function storyFacts(state, world, { S = situation(state, world), issueId = null, topic = null, k = 0, max = 7 } = {}) {
  const out = [];
  const add = (t) => { if (t && out.length < max && !out.includes(t)) out.push(t); };
  const t = topic || (issueId ? issueTopic(issueId) : null);
  if (issueId) {
    add(background(S, world, issueId, k));
    const min = ministerOn(state, world, issueId);
    const line = (x) => { const l = lineOf(world, issueId, x, { gov: S.gov, k }); return l ? first(l) : null; };
    const g = line(S.gov);
    if (g || min) add(`${min ? `the minister on the file is ${min.name}, ${min.title}; ` : ''}${g ? `the government's position: ${g}` : ''}`.replace(/; $/, ''));
    for (const x of S.opp.slice(0, 2)) { const l = line(x); if (l) add(`the ${partyNick(state, x)}: ${l}`); }
  }
  const e = S.econ;
  if (e && ['economy', 'energy', 'west', 'atlantic', 'money'].includes(t)) add([e.cpi != null && `prices up ${e.cpi} per cent in a year`, e.unemployment != null && `unemployment ${e.unemployment} per cent`, e.prime != null && `the banks' prime rate ${e.prime} per cent`, e.cad != null && `the dollar at ${e.cad} U.S. cents`].filter(Boolean).join('; '));
  if (['house', 'unity', 'election', 'leadership', 'politics'].includes(t)) { const L = pollLine(S, state); if (L) add(`the last ${/^Polling average/i.test(L.pollster) ? 'average of the polls' : L.pollster}: ${L.text}`); }
  if (S.campaign) add(S.campaign.weeksLeft > 0 ? `a general election is on: polling day is ${num(S.campaign.weeksLeft)} week${S.campaign.weeksLeft === 1 ? '' : 's'} away` : null);
  else if (S.races[0] && ['house', 'leadership', 'politics'].includes(t)) { const r = S.races[0]; add(`the ${r.name} party is choosing a leader: ${r.cands.slice(0, 2).map((c) => `${c.name} at about ${c.share} per cent of delegates`).join(', ')}; the convention is ${r.weeksLeft <= 1 ? 'days' : `${num(r.weeksLeft)} weeks`} away`); }
  return out;
}
// A fictional local voice for the human angle (invented people; no real person is quoted here).
const VOX = {
  economy: [['a mortgage broker', 'People come in, look at the rate on the board and walk out again. I have not written a new mortgage in three weeks.'], ['a hardware store owner', 'My line of credit costs more than my rent. Somebody in Ottawa should try meeting a payroll.'], ['a mother of three renewing this fall', 'We did everything right. Now the payment goes up two hundred dollars and nobody can tell me why.']],
  energy: [['an independent trucker', 'Every cent at the pump comes out of my pocket before it comes out of anyone else\'s.'], ['a drilling contractor', 'Tell me the price and I will tell you how many rigs I am running. Nobody will tell me the price.'], ['a pensioner who heats with oil', 'I turn the thermostat down and the bill goes up anyway.']],
  social: [['a refugee sponsor at a parish hall', 'We have the apartment, the winter coats and the volunteers. What we do not have is the paperwork.'], ['a settlement worker', 'The families are ready to work. What they need is language classes, and the classes are full.']],
  unity: [['a schoolteacher in Trois-Rivières', 'They talk about us in Ottawa as a problem to be managed. We would settle for being listened to.'], ['a shop owner in Hull', 'Whatever they decide, I will still have customers on both sides of the river.']],
  world: [['an exporter with contracts in the Middle East', 'I do not have a foreign policy. I have forty employees and an order book.'], ['a retired diplomat', 'A promise made on the hustings has a way of arriving at the embassy door.']],
  atlantic: [['a fish plant foreman', 'We get the speeches every election. What we would like is the fish.'], ['an inshore fisherman', 'The limit is two hundred miles. My boat goes twelve.']],
  west: [['a grain farmer near Brandon', 'We grow it, we ship it, and they set the freight rate in a room we are not in.'], ['an oilfield supplier in Red Deer', 'Out here we do not hate Ottawa. We just notice it never calls first.']],
  house: [['a Commons page', 'You can tell how close a vote is by how fast the whips are walking.'], ['a veteran of the Parliamentary Restaurant', 'When they stop eating with each other, there is an election coming.']],
};
function vox(odef, topic, k) {
  const v = pk(VOX[topic] || VOX.house, odef.id, topic, k);
  const place = odef.city && !/Ottawa/.test(odef.city) ? pk([`In ${odef.city}`, `Closer to home in ${odef.city}`, `Away from the Hill, in ${odef.city}`], odef.id, k) : pk(['Away from the Hill', 'Outside the chamber', 'In the real economy'], odef.id, k);
  return v ? `${place}, ${pk(['the argument sounds different', 'they put it more simply', 'nobody is waiting for the communiqué', 'the view is shorter and sharper'], odef.id, k, 2)}. "${v[1].replace(/[.]$/, ',')}" said ${v[0]}.` : null;
}

// ------------------------------------------------------------------------------------------------ stories
const ORDER = {
  establishment: ['react', 'bg', 'arith', 'econ', 'poll', 'player', 'next'], capital: ['arith', 'react', 'bg', 'player', 'poll', 'next'], liberal_progressive: ['vox', 'react', 'bg', 'econ', 'player', 'next'], populist_right: ['vox', 'react', 'econ', 'arith', 'player', 'next'],
  nationalist_fr: ['react', 'econ', 'bg', 'arith', 'poll', 'next'], federalist_fr: ['react', 'vox', 'arith', 'bg', 'player', 'next'], populist_fr: ['vox', 'econ', 'react', 'arith', 'player', 'next'], western: ['econ', 'react', 'vox', 'bg', 'arith', 'next'], atlantic: ['vox', 'react', 'bg', 'econ', 'player', 'next'],
};
/**
 * A full story for one outlet: the lede the engine already has (anchor copy, the GM's narration or the issue's
 * opening), then the paragraphs that paper would add. Returns an array of paragraphs (four to seven for a lead).
 */
const ISSUE_TOPIC = { embassy: 'world', boat_people: 'social', petro_can: 'energy', mortgage_deductibility: 'economy', oil_pricing: 'energy', gas_tax: 'energy', referendum: 'unity', inflation_rates: 'economy', freedom_of_information: 'house', unemployment: 'economy', fisheries: 'atlantic', west_alienation: 'west' };
const issueTopic = (id) => ISSUE_TOPIC[id] || im(id)?.topic || 'house';
export function composeStory(state, world, { S = situation(state, world), odef = {}, lede = [], issueId = null, topic = null, lead = true, k = 0, mega = false, mine = false } = {}) {
  const slant = odef.slant || 'establishment';
  const body = lede.filter(Boolean).map(String);
  // a death is not a policy story: no seating-plan reaction, no arithmetic, no economy; the House's tributes instead
  if (isDeath(`${topic || ''} ${body.join(' ')}`)) {
    const i = hash(odef.id, S.wk, k), j = hash(odef.id, S.wk, k, 2);
    const add = (t) => { if (t && !body.some((b) => b.includes(t.slice(0, 30)))) body.push(t); };
    const said = S.sitting ? TRIBUTE : TRIBUTE_AWAY, next = S.sitting ? TRIBUTE2 : TRIBUTE2_AWAY;
    add(said[i % said.length]);
    // a lead is a full obituary page: two scenes from the Hill and two lines on what follows
    if (lead) { add(said[(i + 1 + (j % (said.length - 1))) % said.length]); add(next[j % next.length]); add(next[(j + 1) % next.length]); }
    return body;
  }
  const order = (ORDER[slant] || ORDER[{ prairie: 'western', pacific: 'western', anglo_quebec: 'establishment', acadian: 'atlantic', regional_en: 'capital' }[slant]] || ORDER.establishment).slice(0, lead ? 7 : 2);
  const has = (t) => body.some((b) => t && b.includes(String(t).slice(0, 32)));
  for (const step of order) {
    let para = null;
    if (step === 'arith') para = arithmetic(S, state, hash(odef.id, S.wk, k));
    else if (step === 'react' && issueId) para = reaction(S, state, world, issueId, hash(odef.id, S.wk, k) % 7, { max: lead ? 3 : 2 }).filter((x) => !has(x.match(/"([^"]+)"/)?.[1])).join(' ');
    else if (step === 'react' && mega) para = megaReaction(S, state, world, hash(odef.id, S.wk));
    else if (step === 'react') para = mine ? null : anchorReaction(S, state, hash(odef.id, S.wk, k)); // nobody has reacted to a piece on a matter of its own
    else if (step === 'bg' && !issueId && !order.includes('poll')) para = pollPara(S, state, slant, hash(odef.id, S.wk, k));
    else if (step === 'econ' && (issueId || !mega)) para = econLine(S, slant, `${odef.id}${S.wk}${k}`);
    else if (step === 'bg' && issueId) para = background(S, world, issueId, k);
    else if (step === 'vox' && !mega && !(mine && !issueId)) para = vox(odef, topic || (issueId ? issueTopic(issueId) : 'house'), hash(S.wk, k));
    else if (step === 'poll') para = pollPara(S, state, slant, hash(odef.id, S.wk, k));
    else if (step === 'player') para = mine ? null : playerPara(S, state, world, issueId, hash(odef.id, S.wk));
    else if (step === 'next') para = nextPara(S, state, world, hash(odef.id, S.wk, k));
    if (para && !has(para)) body.push(para);
  }
  // the player's live scene (Question Period, a debate, the trail, a scrum): two outlets in three carry it in the lead
  if (lead && S.live?.length && !mega && hash(odef.id, S.wk, 'live') % 3 !== 0) {
    const lp = livePara(S, state, world, hash(odef.id, S.wk));
    if (lp && !has(lp)) body.splice(Math.max(1, body.length - 1), 0, lp);
  }
  return body;
}
/** Whether a story is about a death (an obituary is never read as a policy win or loss). */
export const isDeath = (t) => /\b(dies|died|dead|death|funeral|obituar\w*|passes away|passed away|mourn\w*|lies in state|state funeral)\b/i.test(String(t || ''));
const TRIBUTE = [
  'The tributes in the House crossed every bench. Members who had spent years opposing each other spoke of a colleague, and for an afternoon nobody kept score.',
  'Flags on the Peace Tower were lowered. The party leaders spoke in turn, briefly and well, and the Speaker let the silence that followed run longer than the rules provide.',
  'In the corridors of the Centre Block the talk was of old campaigns and old kindnesses. The politics, everyone agreed, could wait a week.',
  'Telegrams of condolence came from every provincial capital. Members from all parties signed the book of condolence in the Hall of Honour.',
];
const TRIBUTE2 = [
  'Arrangements for the funeral are to be announced by the family. The House is expected to adjourn early on the day.',
  'Those who served alongside recalled a working life given to Parliament and to the people at home, and to the long days in between.',
  'The assessments of a career will come later. This week belonged to the family and to the people who knew the person behind the title.',
];
// the same with no House sitting: nobody rises, and there is nothing to adjourn
const TRIBUTE_AWAY = [
  'With no House sitting, the tributes came by telephone and by telegram, from members of every party in their own ridings. People who had spent years opposing each other spoke of a colleague, and for an afternoon nobody kept score.',
  'Flags on the Peace Tower were lowered. The party leaders put out their statements within the hour, brief and warm, and none of them mentioned a vote.',
  'On Parliament Hill, half empty in these weeks, the talk was of old campaigns and old kindnesses. The politics, everyone agreed, could wait a week.',
  TRIBUTE[3],
];
const TRIBUTE2_AWAY = ['Arrangements for the funeral are to be announced by the family. Members of every party are expected to be there.', TRIBUTE2[1], TRIBUTE2[2]];
/** Reaction to a story with no party line on file: paraphrase by party, never an invented quotation. */
function anchorReaction(S, state, k) {
  const g = partyNick(state, S.gov), a = partyNick(state, S.opp[0] || 'LIB'), b = S.opp[1] ? partyNick(state, S.opp[1]) : null;
  return pk([
    `The ${g} treated it as proof the government is at work. The ${a} called it overdue and asked what took so long${b ? `; the ${b} asked who would pay for it` : ''}.`,
    `On the government side it was described as a good day. Across the floor the ${a} said good days were becoming rare enough to be news${b ? `, and the ${b} said the test was whether anything changed for people outside Ottawa` : ''}.`,
    `Reaction followed the seating plan. The ${g} applauded; the ${a} found the flaw before the applause ended${b ? `; the ${b} said both old parties had missed the point` : ''}.`,
    `In the lobbies the ${g} were pleased with themselves, the ${a} were unimpressed on principle${b ? `, and the ${b} wanted to know why it had taken a minority Parliament to produce it` : ''}.`,
  ], k);
}
function megaReaction(S, state, world, k) {
  const g = S.leader(S.gov), o = S.leader(S.opp[0]);
  return pk([
    `${g ? `${g} ` : 'The government '}spoke of responsibility and ${o ? `${o} ` : 'the opposition '}of judgement; in the lobbies the talk was only of numbers, and of who had been seen speaking to whom in the hour before.`,
    `Reaction divided on party lines within minutes. ${partyNick(state, S.gov)} members said the country would judge who had been reckless; the ${partyNick(state, S.opp[0] || 'LIB')} said the country already had.`,
  ], k);
}

/** A leadership race, written up: platforms, tours, the delegate estimates, what the week changed. */
export function raceStory(state, world, r, { S, odef = {}, k = 0 } = {}) {
  const [a, b, c] = r.cands;
  const headline = pk([`${sur(a.name)} leads ${r.nick} race; ${sur(b?.name || a.name)} closes`, `${r.nick} contenders take their case to the regions`, `${r.cands.length} names, one job: the ${partyAdj(state, r.party)} race at week's end`, `Delegates weigh ${sur(a.name)} against the field`], odef.id, S.wk);
  const body = [
    `The race to lead the ${r.name} Party has ${r.weeksLeft <= 1 ? 'days' : `${num(r.weeksLeft)} weeks`} to run, and the estimates circulating among organisers this week put ${a.name} in front with roughly ${a.delegates} of ${r.delegates} delegates, about ${a.share} per cent${b ? `, ahead of ${b.name} at ${b.share}${c ? ` and ${c.name} at ${c.share}` : ''}` : ''}. Nobody has a first-ballot majority, which is the only number that matters at a convention.`,
    ...r.cands.slice(0, 4).map((x, i) => `${x.name}${x.player ? `, ${playerTag(state, world)},` : x.newcomer ? ', a newcomer to the national stage,' : ''} is ${x.style}. ${pk(['The pitch', 'The platform', 'The offer to delegates'], x.id, i)}: ${x.plank}${i < 2 ? `, and ${x.second}` : ''}. ${pk(['The tour was in', 'This week\'s stop was', 'The campaign bus reached'], x.id, S.wk)} ${x.stop}, ${pk(['where a hall of two hundred heard the speech and stayed for the questions', 'where the candidate spent an hour on an open-line show', 'for a breakfast with riding presidents and an afternoon of delegate calls', 'where the local association split almost evenly'], x.id, S.wk, 1)}.`),
    r.endorsed ? `${state.player.name}, ${playerTag(state, world)}, has endorsed ${r.endorsed}, and organisers for the other camps have noticed.` : null,
    pk([
      `The debate so far has turned on who can win the country rather than who can hold the room. ${sur(a.name)} is the candidate the others attack, which is the surest sign of who is ahead; ${b ? `${sur(b.name)} is the one they court, which is the surest sign of where second-ballot support will go.` : 'the question is whether anyone can stop a first-ballot win.'}`,
      `What the front-runner lacks is a second choice: delegates committed elsewhere name ${b ? sur(b.name) : 'others'} more often than ${sur(a.name)} when asked where they go next. Conventions are won on the ballot after the one everybody planned for.`,
    ], r.id, S.wk),
    r.cause === 'review' ? 'The vacancy was the caucus\'s doing as much as the leader\'s, and members who helped open it are now being asked, pointedly, whom they are for.' : null,
  ].filter(Boolean);
  return { headline, deck: `${a.name} about ${a.share} per cent in delegate estimates; convention in ${r.weeksLeft <= 1 ? 'days' : `${r.weeksLeft} weeks`}`, body, topic: 'leadership' };
}
/** Convention night: every ballot, the winner, the room. */
export function conventionStory(state, world, r, { S, odef = {}, k = 0 } = {}) {
  const name = (id) => r.cands.find((c) => c.id === id)?.name || nm(state, world, id) || (id === state.player.id ? state.player.name : 'a candidate');
  const rounds = r.ballots.map((b, i) => `On the ${ORD[i] || `${i + 1}th`} ballot: ${b.results.map((x) => `${name(x.id)} ${x.share} per cent`).join(', ')}.${i < r.ballots.length - 1 ? ` ${name(b.results[b.results.length - 1].id)} dropped off and the floor began to move.` : ''}`);
  const body = [
    `${r.winner} is the new leader of the ${r.name} Party, chosen on the ${ORD[r.ballots.length - 1] || 'final'} ballot of a convention that ${r.ballots.length > 2 ? 'went late into the night and was not settled until the last delegation moved' : r.ballots.length === 2 ? 'needed a second ballot and one decisive walk across the floor' : 'was over almost before the hall had filled'}.`,
    ...rounds,
    `The winner's speech promised ${r.cands.find((c) => c.name === r.winner)?.plank || 'a united party'} and asked the defeated camps to "come home tonight, not next year". The losers came to the stage; not all of them smiled.`,
    r.endorsed ? `${state.player.name} had endorsed ${r.endorsed}${r.endorsed === r.winner ? ', and will be remembered for it' : '. That, too, will be remembered'}.` : null,
    S.gov === r.party ? `The new leader becomes Prime Minister, inheriting ${seatsWord(S.seats[r.party])}${S.minority ? ', a minority' : ''} and every problem the old one left on the desk.` : `The new leader inherits ${seatsWord(S.seats[r.party] || 0)} in the House and a caucus that must now be persuaded it chose well. The first test is the next Question Period.`,
  ].filter(Boolean);
  return { headline: `${sur(r.winner)} wins ${partyAdj(state, r.party)} leadership on ${ORD[r.ballots.length - 1] || 'final'} ballot`, deck: `${r.ballots.length} ballot${r.ballots.length === 1 ? '' : 's'}; ${r.cands.length} candidates`, body, topic: 'leadership' };
}
/** The campaign trail: the week's beat, the tours, the polling and the seat projection code computed. */
export function campaignStory(state, world, { S, odef = {}, brief = null, k = 0 } = {}) {
  const C = S.campaign;
  const beat = C.beats[C.beats.length - 1] || null;
  const L = pollLine(S, state);
  const tours = S.ids.slice(0, 3).map((p, i) => `${S.leader(p) || `The ${partyAdj(state, p)} leader`} ${pk(['spent the week in', 'worked', 'took the campaign through', 'was in'], p, S.wk)} ${pk(ALLSTOPS, p, S.wk)} and ${pk(ALLSTOPS, p, S.wk, 2)}, ${pk(['hammering', 'returning again and again to', 'building every speech around'], p, S.wk, 3)} ${[lineOf(world, pk((world.issues || []).map((x) => x.id), p, S.wk), p)].filter(Boolean).map((l) => `one line: "${first(l)}"`)[0] || 'the cost of living'}`);
  const proj = brief?.seats && Object.keys(brief.seats).length ? `Translated into seats on this week's regional figures, the projection is ${Object.entries(brief.seats).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${partyNick(state, p)} ${n}`).join(', ')}; ${S.majority} are needed for a majority.` : null;
  const regional = brief?.regions?.length ? `Region by region: ${brief.regions.map((r) => `${r.region} leans ${partyAdj(state, r.leader)}`).join('; ')}.` : null;
  const body = [
    beat ? beat.text : `The campaign ${C.weeksLeft != null && C.weeksLeft <= 2 ? 'is in its final days' : 'ground on'}, with ${C.weeksLeft != null ? `${num(Math.max(0, C.weeksLeft))} week${C.weeksLeft === 1 ? '' : 's'}` : 'little time'} to polling day.`,
    ...tours.map((t) => `${t}.`),
    L ? `The published polls have ${L.text}. ${L.lead === S.gov ? 'The government leads, and is campaigning like a party that knows a lead is not a majority.' : `The ${partyNick(state, L.lead)} lead by ${L.gap}, and the government is campaigning from behind.`}` : null,
    proj, regional,
    pk(['Organisers in all camps say the same thing in private: the election will be decided in fewer than forty ridings, most of them in Ontario and Quebec, and the leaders\' itineraries prove it.', 'Signs are up, halls are booked and the phone banks are running. What no war room can buy is a turnout, and the weather on polling day is in nobody\'s platform.'], S.wk, odef.id),
  ].filter(Boolean);
  const headline = beat?.id === 'debate' ? 'Leaders clash in television debate' : beat?.id === 'platform' ? 'Parties lay out their platforms' : pk([`Leaders criss-cross country with ${num(Math.max(0, C.weeksLeft ?? 1))} weeks left`, 'Campaign turns on a handful of ridings', 'On the trail: three leaders, one arithmetic'], odef.id, S.wk);
  return { headline, deck: L ? `Polls: ${L.text}` : null, body, topic: 'election' };
}
/** Election night, from the report code computed. */
export function electionStory(state, world, rep, { S, odef = {}, k = 0 } = {}) {
  if (rep.kind === 'by') {
    const b = rep.ballot || [];
    return { headline: truncWords(rep.headline, 14), deck: rep.reading ? first(rep.reading) : null, topic: 'election', body: [
      `${rep.headline}.`,
      b.length ? `The count: ${b.map((x) => `${x.name || x.candidate || 'the candidate'} (${partyTag(x.party)}) ${x.votes != null ? `${Number(x.votes).toLocaleString('en-CA')} votes` : `${round((x.share || 0) * (x.share <= 1 ? 100 : 1), 1)} per cent`}`).join('; ')}.` : null,
      rep.reading || null,
      ...Object.entries(rep.debrief || {}).slice(0, 4).map(([p, d]) => `${partyName(state, p)}: ${d.feedback} ${d.advice}`),
      arithmetic(S, state, hash(odef.id, S.wk)),
    ].filter(Boolean) };
  }
  const order = Object.entries(rep.seats || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const votes = Object.entries(rep.vote || {}).filter(([p]) => (rep.seats || {})[p] > 0).sort((a, b) => b[1] - a[1]).map(([p, v]) => `${partyNick(state, p)} ${round(v, 1)} per cent (${(rep.swing?.[p] || 0) >= 0 ? '+' : ''}${round(rep.swing?.[p] || 0, 1)})`);
  const ch = (rep.changes || []).slice(0, 6).map((c) => `${c.name} (${partyAdj(state, c.from)} to ${partyAdj(state, c.to)}, by ${c.margin} ${+c.margin === 1 ? "point" : "points"})`);
  const provs = Object.entries(rep.provs || {}).map(([pv, P]) => `${pv}: ${Object.entries(P.seats).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${n}`).join(', ')}`);
  const win = rep.government;
  return { headline: truncWords(rep.headline, 14), deck: `${order.map(([p, n]) => `${p} ${n}`).join(', ')}; turnout ${rep.turnout} per cent`, topic: 'election', body: [
    `The ${partyNick(state, win)} will form ${rep.majority ? 'a majority government' : 'a minority government'} after a general election that ${rep.oldGov && rep.oldGov !== win ? `turned the ${partyNick(state, rep.oldGov)} out of office` : 'returned the government to office'}: ${order.map(([p, n]) => `${partyNick(state, p)} ${n}`).join(', ')} in a House of ${order.reduce((t, [, n]) => t + n, 0)}.`,
    `The popular vote: ${votes.join('; ')}. Turnout was ${rep.turnout} per cent.`,
    ch.length ? `${seatsWord((rep.changes || []).length)} changed hands. The closest: ${ch.join('; ')}.` : 'Remarkably few seats changed hands.',
    provs.length ? `By province: ${provs.join('. ')}.` : null,
    `${S.leader(win) || 'The winner'} told a hall of supporters the country had "asked for a government that listens"; ${rep.oldGov && rep.oldGov !== win ? `${S.leader(rep.oldGov) || 'the defeated leader'} conceded shortly before midnight and said the party would "take its lesson and its time".` : `the opposition leaders conceded one by one and promised to hold the result to account.`}`,
    ...Object.entries(rep.debrief || {}).slice(0, 4).map(([p, d]) => `${partyName(state, p)}: ${[d.feedback, d.advice].filter(Boolean).join(' ')}`),
    rep.majority ? 'With a majority, the new Parliament will be run from the Prime Minister\'s Office. The opposition\'s work now is the long kind.' : `Without a majority, the first confidence vote of the new Parliament is already being counted: ${seatsWord(rep.seats[win])}, ${S.majority} needed.`,
  ].filter(Boolean) };
}
/** The stories the week's races, campaigns and results add to the papers (most newsworthy first). */
export function specialStories(state, world, { S = situation(state, world), odef = {}, brief = null } = {}) {
  const out = [];
  for (const rep of S.reports) out.push(electionStory(state, world, rep, { S, odef }));
  // the parties' policy conventions: the three days, the count, the contest for the host city (convpress.js)
  try { out.push(...conventionStories(state, world, { odef })); } catch { /* the paper goes to press without it */ }
  for (const r of S.decided) if (r.ballots.length) out.push(conventionStory(state, world, r, { S, odef }));
  if (S.campaign) out.push(campaignStory(state, world, { S, odef, brief }));
  for (const r of S.races) out.push(raceStory(state, world, r, { S, odef }));
  for (const b of S.byCalled.slice(0, 1)) out.push({ headline: `${b.name}: by-election campaign under way`, deck: null, topic: 'election', body: [`Voters in ${b.name} go to the polls in ${num(Math.max(1, b.week - S.wk))} week${b.week - S.wk === 1 ? '' : 's'} to fill the vacant seat, and every party has sent organisers.${b.player ? ` ${state.player.name} is on the ballot.` : ''}`, `In a House where the government has ${seatsWord(S.seats[S.gov])} and needs ${S.majority}, a single by-election is read as a national verdict whether it is one or not. ${arithmetic(S, state, hash(b.name, S.wk))}`] });
  return out;
}

// ------------------------------------------------------------------------------------------------ columns
const COL_THESIS = {
  establishment: ['The trouble with {issue} is not that the government lacks a policy. It has several, and they do not agree with one another.', 'There is a rule in Ottawa that a file nobody will own becomes a file everybody must answer for. With {issue} we have reached that stage.', 'It is the mark of a serious government that it can say what a thing will cost. On {issue}, we are still waiting for the invoice.', 'Every Parliament has a file that tells you what kind of Parliament it is. This one\'s is {issue}.', 'Ottawa likes to say the question of {issue} is complicated. It is, but not in the way Ottawa means: the policy is simple, and the politics are not.', 'The briefing books on {issue} are thick and the speeches are thin. Usually it is the other way round.'],
  populist_right: ['Here is a number for the geniuses on the Hill: {prime}. That is what the bank wants from you. Now ask what they did about {issue} this week. Nothing you can spend.', 'They talked about {issue} again. Talk is free. Everything else just went up.', 'You want to know who won the week on {issue}? Not you, pal.'],
  liberal_progressive: ['Somewhere tonight a family is doing its sums, and there is nothing abstract about {issue} at that table. There should be nothing abstract about it in the House.', 'The measure of a Parliament is who it forgets. On {issue} this week, it forgot the people with the least room to wait.', 'It takes a particular talent to turn {issue} into a procedural argument. Ottawa has that talent in abundance.'],
  nationalist_fr: ['Ottawa spent the week on {issue} and believes it was not talking about Quebec. It was. It always is.', 'From here, the handling of {issue} looks like one more demonstration of a federation that decides first and consults afterwards.', 'There are two debates in this country and only one of them is held in the House of Commons. The question of {issue} belongs, whether Ottawa knows it or not, to the other.'],
  western: ['Another week, another lecture from the East about {issue}. The West has heard the sermon. It would like to see the collection plate passed the other way for once.', 'If {issue} were a problem in Toronto it would have been solved by Tuesday.'],
  atlantic: ['Nobody asked us about {issue}. Nobody does. We will get the bill all the same.', 'The view of {issue} from a wharf is different from the view from Wellington Street, chiefly because the wharf is real.'],
};
const COL_TURN = [
  'And yet the conventional wisdom is wrong on one point. {gov} are not weak because they are a minority; they are weak because they behave as though they were not one.',
  'The clever people say the opposition gains from all this. I am not sure. A party that wins every argument and offers no alternative is rehearsing for a role it has not been offered.',
  'What nobody says aloud is that the timetable suits everyone. The government buys weeks; the opposition buys grievances; the bill is sent to the voter.',
  'The interesting people this week were not on the front benches. They were the backbenchers who went home, listened, and came back saying things their leaders would rather they did not.',
  'Watch the small parties. With the House this close, a handful of members who agree on little else can decide what the country does next, and they know it.',
  'It is worth remembering who is not in the room. The provinces, the banks and the unions will each have a say on this, and none of them has to stand for election in this Parliament.',
  'There is a version of this story in which everyone in the House is right about the problem and wrong about the timing. It is the most likely version.',
  'Spend an hour in the cafeteria of the West Block and you will hear the real debate: not whether, but who goes first and who gets the blame.',
  'One measure of a government is what it does on a Friday afternoon when nobody is watching. On this file, Friday afternoons have been very quiet.',
  'The senior officials are, as usual, ahead of their ministers. The question is whether the ministers know it.',
];
const COL_KICK = ['The House will be counted before it is persuaded. It usually is.', 'Somebody will blink. The polls suggest who.', 'We will know more when the bells ring. We usually know less.', 'That is not a prediction. It is arithmetic.', 'The voters, as ever, are ahead of the people asking for their votes.', 'File it under things everyone knows and no one will say at the microphone.', 'The question will be asked again next week, by people who already know the answer.', 'Ottawa can live with a bad answer. It cannot live for long without any answer at all.', 'In this town the second draft is the one that counts. We are still reading the first.', 'Somewhere in the Langevin Block a memo already says how this ends. Nobody has read it aloud yet.', 'Keep the clipping. It will be useful when they say they always knew.', 'The rest is footnotes, and footnotes have a way of becoming headlines in a minority.'];
/**
 * A full column (three or four paragraphs) on the week's top story, in the voice's stance. `said` holds the sentences
 * the week's other columnists have written already: they are not written again, and this column adds its own.
 */
export function composeColumn(state, world, voice = {}, { S = situation(state, world), issueId = null, topTitle = null, k = 0, said = new Set() } = {}) {
  const od = world.outletById?.[voice.outlet || voice.outletId] || {};
  const slant = od.slant || 'establishment';
  const fam = COL_THESIS[slant] ? slant : { federalist_fr: 'liberal_progressive', populist_fr: 'populist_right', prairie: 'western', pacific: 'western', capital: 'establishment', anglo_quebec: 'establishment', acadian: 'atlantic', regional_en: 'establishment' }[slant] || 'establishment';
  const iss = issueId ? issuePhrase(world, issueId) : lower1(topTitle || 'the week\'s business');
  const key = `${voice.voice_id || od.id}|${S.wk}|${k}`;
  const fillv = (t) => t.replace(/\{issue\}/g, iss).replace(/\{Issue\}/g, cap1(iss)).replace(/\{prime\}/g, S.econ?.prime != null ? `${S.econ.prime} per cent` : 'more than you have').replace(/\{gov\}/g, `The ${partyNick(state, S.gov)}`);
  const own = (t) => sentences(t).filter((x) => words(x).length >= 5);
  const fresh = (t) => !own(fillv(t)).some((x) => said.has(x));
  const pick = (arr, ...at) => { const from = hash(...at) % arr.length; for (let i = 0; i < arr.length; i++) if (fresh(arr[(from + i) % arr.length])) return arr[(from + i) % arr.length]; return arr[from]; };
  const paras = [fillv(pick(COL_THESIS[fam], key, 1))];
  const gl = issueId && lineOf(world, issueId, S.gov, { gov: S.gov, k: hash(key, 5) }), ol = issueId && lineOf(world, issueId, S.opp[hash(key) % Math.max(1, S.opp.length)] || 'LIB', { gov: S.gov, k: hash(key, 6) });
  const L = pollLine(S, state);
  // the middle: two or three of the week's facts, a different set and order for every columnist
  const pool = [];
  if (gl && ol) pool.push(pick([`The government's line is "${first(gl)}" The other side answers: "${first(ol)}" Each is true as far as it goes, which is not far.`, `Ministers say, "${first(gl)}" Their critics say, "${first(ol)}" Notice that neither sentence contains a date or a dollar figure.`, `"${first(ol)}" That is the opposition. "${first(gl)}" That is the government. You could set your watch by either.`], key, 11));
  else if (gl) pool.push(`The official line is "${first(gl)}" It has the virtue of being short.`);
  if (S.divisions[0]) { const d = S.divisions[S.divisions.length - 1]; pool.push(pick([`The House, for its part, voted ${d.yeas} to ${d.nays} on ${lower1(d.title || d.motion || 'the motion before it')}, which tells you more than either speech.`, `Count the division, not the adjectives: ${d.yeas} to ${d.nays} on ${lower1(d.title || d.motion || 'the motion')}.`], key, 12)); }
  else pool.push(arithmetic(S, state, hash(key, 2)));
  if (L) pool.push(pick([`And the public? The ${L.pollster} has ${L.text}${L.govDelta ? `, the government ${sgn(L.govDelta)}` : ''}.`, `The voters have been asked, as they are every few weeks: ${L.text}. ${!L.gap ? 'The first two are level, and neither behaves like it.' : L.lead === S.gov ? 'The government leads and does not behave like it.' : 'The government trails and does not behave like it.'}`, `Out in the country the ${L.pollster} finds ${L.text}. ${L.gap ? `A gap of ${L.gap} is either a cushion or a countdown, depending on which bench you sit on.` : 'With nothing between the first two, every bench is an uneasy place to sit.'}`], key, 13));
  const el = econLine(S, slant, key);
  if (el) pool.push(el);
  const facts = pool.some(fresh) ? pool.filter(fresh) : pool;
  const start = hash(key, 14) % facts.length;
  const mid = [0, 1, 2].slice(0, Math.min(facts.length, 2 + (hash(key, 15) % 2))).map((j) => facts[(start + j) % facts.length]);
  paras.push(mid.join(' '));
  // a piece of the player's on this matter is a voice in the argument; one on something else is one columnist's aside
  const onIt = (d) => !!issueId && issueInWords(state, world, d)?.id === issueId, good = S.docs.filter((d) => landed(d) === 'good');
  const mine = good.find(onIt) || (hash(key, 3) % 3 === 0 ? S.docs.find(onIt) || good[0] || S.docs[0] : null);
  let turn = fillv(pick(COL_TURN, key, 4));
  if (mine) {
    // each columnist who quotes the player brings the line in with words of their own
    const way = pk(['put it this way', 'said it in one sentence', 'had a plainer way of putting it'].filter((w) => ![...said].some((x) => x.includes(w))), key, 21) || 'put it this way';
    const lines = quotesOf(state, world, mine), put = (q) => `${state.player.name}, ${playerTag(state, world)}, ${way}: "${truncWords(q, 30)}"`;
    const q = lines.length ? pick(lines.map(put), key, 20) : put(quoteOf(mine.text));
    if (fresh(q) && !onIt(mine)) turn = `${turn} ${pick([`On another matter altogether, ${q}`, `One line had nothing to do with any of this and is worth keeping. ${q}`, `A word on another subject. ${q}`], key, 5)} ${landed(mine) === 'good' ? pick(['Nobody had to ask what it meant.', 'It was a plain sentence in a week that was short of them.', 'More of the same, please, from every side of the House.'], key, 6) : pick(['It deserved a better hearing than it got.', 'One may disagree and still wish the leaders spoke as plainly.', 'It will not change a vote this month, and it ought to.'], key, 6)}`;
    else if (fresh(q)) turn = `${pick(['One voice cut through.', 'Credit where it is due.', 'A footnote that deserves better than a footnote.'], key, 5)} ${q} ${landed(mine) === 'good' ? pick(['That is the argument the front bench should have been making.', 'It was the plainest thing said on the subject all week.', 'Nobody on either front bench put it better.'], key, 6) : pick(['It deserved a better hearing than it got.', 'One may disagree and still wish the leaders spoke as plainly.', 'It will not change a vote this month, and it ought to.'], key, 6)} ${turn}`;
  }
  if (!mine && S.live?.length && hash(key, 16) % 3 !== 2) {
    const e = S.live[hash(key, 17) % Math.min(2, S.live.length)];
    const verdict = e.won === true ? pick(['That is how it is done, and the front benches on both sides should have been taking notes.', 'Give the credit where it is earned: it worked, and it worked because it was prepared.', 'It was the one moment of the week that looked like politics practised by someone who means it.'], key, 18) : e.won === false ? pick(['It did not come off, and it is no kindness to pretend otherwise. The idea was sound; the execution was not.', 'It failed in public, which is the only way anything is learned in that place.', 'A bad day. The test is whether the same mistake is made twice.'], key, 18) : pick(['Nobody will write a history of it. But the careers that last are built out of weeks like that one.', 'It was neither triumph nor disaster, which in this Parliament counts as a good week.'], key, 18);
    const scene = `${state.player.name}, ${playerTag(state, world)}, ${e.what}${e.quote ? `: "${truncWords(String(e.quote).replace(/"/g, '\''), 30)}"` : '.'}`;
    if (fresh(scene)) turn = `${pick(['Consider one small scene.', 'One moment deserves a second look.', 'A scene from the week, for the record.'], key, 19)} ${scene} ${e.how || ''} ${verdict} ${turn}`.replace(/\s+/g, ' ').replace(/\.\./g, '.');
  }
  const also = (t) => { if (fresh(t)) turn += ` ${t}`; };
  if (S.races[0] && hash(key, 7) % 2 === 0) also(`Meanwhile the ${S.races[0].name} race grinds on, with ${S.races[0].cands[0].name} ahead and the others agreed only on stopping the front-runner.`);
  if (S.campaign) also('With an election on, every one of these sentences is also a campaign leaflet.');
  paras.push(turn);
  paras.push(pick(COL_KICK, key, 8));
  for (const t of paras) for (const x of own(t)) said.add(x);
  return paras;
}

// ------------------------------------------------------------------------------------------------ television
/** The graphics a newscast can put on screen. Every number is code's. */
export function tvGraphics(state, world, { S = situation(state, world), brief = null } = {}) {
  const out = [];
  const bar = (p, value, note = null) => ({ label: partyNick(state, p), party: p, value, note });
  for (const rep of S.reports.filter((r) => r.kind === 'general')) out.push({ id: 'G-election', kind: 'bars', title: 'Election result: seats won', max: S.total, rows: Object.entries(rep.seats).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p, n]) => bar(p, n, rep.prevSeats?.[p] != null ? `${n - rep.prevSeats[p] >= 0 ? '+' : ''}${n - rep.prevSeats[p]}` : null)), foot: `${S.majority} needed for a majority` });
  for (const r of [...S.decided, ...S.races].slice(0, 1)) out.push(r.ballots.length ? { id: `G-ballot-${r.party}`, kind: 'bars', title: `${r.name} convention: final ballot`, max: 100, unit: '%', rows: r.ballots[r.ballots.length - 1].results.map((x) => ({ label: r.cands.find((c) => c.id === x.id)?.name || 'Candidate', party: r.party, value: x.share })), foot: `Ballot ${r.ballots.length}` } : { id: `G-race-${r.party}`, kind: 'bars', title: `${r.name} leadership: delegate estimates`, max: 100, unit: '%', rows: r.cands.slice(0, 5).map((c) => ({ label: c.name, party: r.party, value: c.share, note: `${c.delegates}` })), foot: `${r.delegates} delegates; convention in ${r.weeksLeft} week${r.weeksLeft === 1 ? '' : 's'}` });
  try { out.push(...conventionGraphics(state, world)); } catch { /* no graphic */ }
  if (S.divisions.length) { const d = S.divisions[S.divisions.length - 1]; out.push({ id: 'G-division', kind: 'tally', title: truncWords(d.title || d.motion || 'The division', 10), rows: [{ label: 'Yeas', value: d.yeas }, { label: 'Nays', value: d.nays }], foot: d.confidence ? (d.survived ? 'The government survives' : 'The government is defeated') : d.yeas > d.nays ? 'Carried' : 'Negatived' }); }
  if (S.poll?.national) out.push({ id: 'G-poll', kind: 'bars', title: `${S.poll.pollster || 'Gallup'}: voting intention`, max: 60, unit: '%', rows: Object.keys(S.poll.national).filter((p) => p !== 'OTH' && S.poll.national[p] >= 1).sort((a, b) => S.poll.national[b] - S.poll.national[a]).map((p) => bar(p, round(S.poll.national[p], 0), S.prevPoll?.national?.[p] != null ? `${round(S.poll.national[p] - S.prevPoll.national[p], 0) >= 0 ? '+' : ''}${round(S.poll.national[p] - S.prevPoll.national[p], 0)}` : null)), foot: S.poll.published ? `Published ${(() => { try { return longDate(String(S.poll.published).slice(0, 10), false); } catch { return S.poll.published; } })()}` : '' });
  if (S.campaign && brief?.seats && Object.keys(brief.seats).length) out.push({ id: 'G-projection', kind: 'bars', title: 'Seat projection on this week\'s polls', max: S.total, rows: Object.entries(brief.seats).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p, n]) => bar(p, n)), foot: `${S.majority} needed for a majority` });
  out.push({ id: 'G-seats', kind: 'bars', title: 'Standings in the House', max: S.total, rows: S.ids.map((p) => bar(p, S.seats[p])), foot: `${S.majority} needed for a majority` });
  if (S.econ) out.push({ id: 'G-econ', kind: 'table', title: 'The economy this week', rows: [S.econ.prime != null && { label: 'Prime rate', value: `${S.econ.prime}%` }, S.econ.cad != null && { label: 'Dollar', value: `${S.econ.cad}¢ U.S.` }, S.econ.cpi != null && { label: 'Inflation', value: `${S.econ.cpi}%` }, S.econ.unemployment != null && { label: 'Unemployment', value: `${S.econ.unemployment}%` }].filter(Boolean), foot: 'Bank of Canada; Statistics Canada' });
  return out.slice(0, 6);
}
const readGraphic = (g) => (g.kind === 'table' ? g.rows.map((r) => `${r.label.toLowerCase()} ${r.value}`).join(', ') : g.rows.map((r) => `${r.label} ${r.value}${g.unit === '%' ? ' per cent' : ''}${r.note && /^[+-]/.test(r.note) ? ` (${r.note})` : ''}`).join(', '));
const PANEL = [
  { name: 'Murray Fennimore', tag: 'The Globe and Mail', pos: 'establishment' }, { name: 'Anne-Marie Kostecki', tag: 'Toronto Star', pos: 'liberal_progressive' }, { name: 'Rusty Banfield', tag: 'Toronto Sun', pos: 'populist_right' },
];
function panelists(state, world) {
  const vs = (world.outletsRaw?.voices || world.voices || []).filter((v) => v.kind === 'column' && v.bylineNpcId && world.npcs?.[v.bylineNpcId]);
  const got = vs.slice(0, 4).map((v) => ({ name: world.npcs[v.bylineNpcId].name, tag: world.outletById?.[v.outlet]?.name || '', pos: world.outletById?.[v.outlet]?.slant || 'establishment', id: v.bylineNpcId }));
  return got.length >= 2 ? got : PANEL;
}
const PANEL_LINE = {
  establishment: ['I would resist the drama. {fact} What has changed is confidence: the markets will forgive a government for being wrong, never for being uncertain.', 'Look at the numbers and not the noise. {fact} A government in that position does not need a triumph. It needs a quiet month, and it has not had one.'],
  liberal_progressive: ['With respect, that misses the people in it. {fact} Nobody at a kitchen table cares who won the exchange; they care whether anything changes before the rent is due.', 'I think the opposition is winning the argument and losing the country. {fact} Outrage is not a platform.'],
  populist_right: ['You two are overthinking it. {fact} Folks see a bunch of people in good suits arguing while the price of everything goes up. Whoever says one plain thing first wins.', 'Can I say what they say in the coffee shops? {fact} They think the whole lot of them are playing games, and they are not wrong.'],
  nationalist_fr: ['From Quebec this looks like a rehearsal. {fact} Every party is positioning for the referendum whether it says so or not, and Ottawa\'s indecision is the best argument the other side has.'],
  western: ['Nobody has mentioned the West, which is the West\'s whole complaint. {fact} Out there this is one more decision taken somewhere else.'],
};
/**
 * A full newscast: open, two or three filed reports, a graphic read aloud, the panel and the close.
 * items: [{headline, text, topic, issueId, who}] in running order (the lead first).
 */
export function composeBroadcast(state, world, { S = situation(state, world), outletId = 'O-national', show = 'The National', anchor = 'the anchor', items = [], graphics = [], special = [], playerStory = null, k = 0 } = {}) {
  const ctv = outletId === 'O-ctvnews', fr = outletId === 'O-telejournal';
  const seg = [];
  const lead = items[0] || { headline: 'A quiet night on the Hill', text: 'It was a quiet week in Ottawa.' };
  const heads = [lead, ...special, ...items.slice(1)].map((x) => x.headline).filter(Boolean).filter((h, i, a) => a.indexOf(h) === i).slice(0, 3);
  seg.push({ kind: 'open', title: 'Tonight', speaker: anchor, graphicId: null, text: `${ctv ? 'Good evening. Here is the news.' : fr ? 'Good evening, ladies and gentlemen. This is Le Téléjournal.' : `Good evening. This is ${show}.`} ${heads.map((h, i) => `${['Tonight', 'Also tonight', 'And'][i]}: ${lower1(h).replace(/\.$/, '')}.`).join(' ')}` });
  const CORR = ctv ? ['on Parliament Hill', 'in the foyer of the House of Commons', 'outside the Langevin Block'] : fr ? ['on Parliament Hill', 'in the corridor outside the caucus room'] : ['on Parliament Hill', 'in the Commons foyer', 'on Wellington Street', 'outside the Centre Block'];
  const report = (x, i) => {
    const react = x.issueId ? reaction(S, state, world, x.issueId, hash(outletId, S.wk, i) % 5, { max: 2 }) : [];
    const where = x.topic === 'west' || x.topic === 'energy' ? pk(['in Calgary', 'in Edmonton'], outletId, S.wk) : x.topic === 'atlantic' ? pk(['in Halifax', 'in St. John\'s'], outletId, S.wk) : x.topic === 'unity' ? pk(['in Quebec City', 'in Montreal'], outletId, S.wk) : pk(CORR, outletId, S.wk, i);
    const name = pk(ctv ? ['Craig Ellison', 'Marjorie Tate', 'Don Abernethy'] : fr ? ['Lucie Paquin', 'Marc-André Fiset'] : ['Elaine Prowse', 'Hugh Carmody', 'Peter Vanstone', 'Louise Arcand'], outletId, i, S.wk);
    const text = [`${x.text || `${x.headline}.`}`, react.length ? `${react[0]}${react[1] ? ` ${react[1]}` : ''}` : megaReaction(S, state, world, hash(outletId, i)), i === 0 ? arithmetic(S, state, hash(outletId, S.wk, 9)) : null, `${name}, ${ctv ? 'CTV News' : fr ? 'Radio-Canada' : 'CBC News'}, ${where.replace(/^(in|on|outside) /, '')}.`].filter(Boolean).join(' ');
    return { kind: 'report', title: truncWords(x.headline, 12), speaker: `${name}, ${where}`, graphicId: null, text };
  };
  seg.push(report(lead, 0));
  const g1 = graphics.find((g) => /election|ballot|race|division/.test(g.id)) || graphics.find((g) => g.id === 'G-poll') || graphics[0];
  if (g1) seg.push({ kind: 'graphic', title: g1.title, speaker: anchor, graphicId: g1.id, text: `${pk(['Here is how that looks in numbers.', 'The figures, as they stand tonight.', 'Put on the board, it looks like this.'], outletId, S.wk)} ${cap1(readGraphic(g1))}. ${g1.foot ? `${g1.foot}.` : ''}`.trim() });
  for (const sp of special.slice(0, 2)) seg.push({ kind: 'report', title: truncWords(sp.headline, 12), speaker: sp.topic === 'convention' ? (ctv ? 'Marjorie Tate, at the convention' : 'Louise Arcand, at the convention hall') : pk(ctv ? ['Marjorie Tate, on the campaign'] : ['Hugh Carmody, with the campaign', 'Louise Arcand, at the convention hall'], outletId, sp.headline), graphicId: sp.topic === 'convention' ? (graphics.find((g) => /^G-conv-/.test(g.id))?.id || null) : null, text: sp.body.slice(0, sp.topic === 'convention' ? 4 : 3).join(' ') });
  if (items[1]) seg.push(report(items[1], 1));
  const g2 = graphics.find((g) => g !== g1 && (g.id === 'G-poll' || g.id === 'G-econ' || g.id === 'G-seats' || g.id === 'G-projection'));
  if (g2) seg.push({ kind: 'graphic', title: g2.title, speaker: anchor, graphicId: g2.id, text: `${cap1(readGraphic(g2))}.${g2.id === 'G-econ' ? ' Those are the figures every household budget in the country is built on.' : g2.id === 'G-seats' ? ` ${S.minority ? `The government is ${num(S.short)} short.` : 'The government has its majority.'}` : ''}` });
  if (playerStory) seg.push({ kind: 'interview', title: truncWords(playerStory.headline, 12), speaker: state.player.name, graphicId: null, text: `${anchor.split(' ').slice(-1)[0] === anchor ? 'Q' : 'Q'}: You made news this week. What did you mean by it? A: ${playerStory.quote ? `"${playerStory.quote}"` : 'Exactly what I said.'} Q: And if your own leader disagrees? A: ${pk(['Then we will have that conversation in caucus, where it belongs.', 'My leader knows where I stand, and so do the people who sent me here.', 'I was not sent to Ottawa to agree with everybody.'], state.player.id, S.wk)}` });
  if (S.live?.length && seg.length < 7) {
    const e = S.live[0];
    const rep = pk(ctv ? ['Don Abernethy', 'Marjorie Tate'] : fr ? ['Lucie Paquin', 'Marc-André Fiset'] : ['Elaine Prowse', 'Peter Vanstone', 'Louise Arcand'], outletId, S.wk, 'live');
    const place = { qp: 'in the Commons foyer', race: 'with the leadership campaign', campaign: 'on the campaign trail', nomination: 'in the riding', press: 'on Parliament Hill', seat: 'in the by-election riding' }[e.kind] || 'on Parliament Hill';
    seg.push({ kind: 'report', title: truncWords(`${state.player.name}: ${LIVE_WHERE[e.kind] ? LIVE_WHERE[e.kind].replace(/^(In|On) /, '') : 'the week'}`, 12), speaker: `${rep}, ${place}`, graphicId: null, text: `${livePara(S, state, world, hash(outletId, S.wk), { which: e })} ${rep}, ${ctv ? 'CTV News' : fr ? 'Radio-Canada' : 'CBC News'}, ${place.replace(/^(in|on|with) /, '')}.` });
  }
  if (items[2] && seg.length < 7) seg.push(report(items[2], 2));
  // the panel: three positions on the top story, each with a fact from the week
  const L = pollLine(S, state);
  const facts = [L ? `The ${L.pollster} has ${L.text}.` : null, S.minority ? `The government has ${seatsWord(S.seats[S.gov])} and needs ${S.majority}.` : `The government has ${seatsWord(S.seats[S.gov])}, a majority.`, S.divisions[0] ? `The House divided ${S.divisions[S.divisions.length - 1].yeas} to ${S.divisions[S.divisions.length - 1].nays} this week.` : null, S.econ?.prime != null ? `The prime rate is ${S.econ.prime} per cent.` : null, S.races[0] ? `${S.races[0].cands[0].name} leads the ${S.races[0].name} race at about ${S.races[0].cands[0].share} per cent.` : null, S.campaign?.weeksLeft != null ? `There are ${num(Math.max(0, S.campaign.weeksLeft))} weeks to polling day.` : null].filter(Boolean);
  if (S.live?.[0]) { const e = S.live[0]; facts.unshift(`${state.player.name}, ${playerTag(state, world)}, ${e.what}.${e.how ? ` ${e.how}` : ''}`); }
  const ps = panelists(state, world).slice(0, 3);
  const turns = ps.map((p, i) => { const fam = PANEL_LINE[p.pos] ? p.pos : ['establishment', 'liberal_progressive', 'populist_right'][i % 3]; return `${p.name} (${p.tag}): ${pk(PANEL_LINE[fam], outletId, S.wk, i).replace('{fact}', facts[(i + hash(outletId, S.wk)) % Math.max(1, facts.length)] || '')}`; });
  seg.push({ kind: 'panel', title: `The panel: ${truncWords(lower1(lead.headline), 8)}`, speaker: 'Panel', graphicId: null, text: `${anchor}: ${pk(['What did this week actually change?', 'Who came out of this ahead?', 'Is this as serious as it looks?'], outletId, S.wk)}\n${turns.join('\n')}` });
  seg.push({ kind: 'close', title: 'Good night', speaker: anchor, graphicId: null, text: `${S.campaign ? `Polling day is ${num(Math.max(0, S.campaign.weeksLeft ?? 0))} weeks off; we will be on the trail every night until then.` : S.sittingNext ? 'The House sits again next week, and we will be watching the count.' : 'The House is away next week; the argument goes home with the members.'} ${ctv ? 'That is the news. Good night.' : fr ? 'Thank you for watching. Good night.' : `For ${show}, good night.`}` });
  return { segments: seg.slice(0, 9) };
}

// ------------------------------------------------------------------------------------------------ the forums
const BOARD_OF = { colleague: 'caucus', rival: 'commons', reporter: 'scrums', member: 'party_forum' };
/** Forum posts a turn may carry (the world_turn budget: gm-schemas LIMITS.world_turn.forumPosts). */
export const FORUM_CAP = 36;
/** How many posts of a thread the desk writes when the GM did not: the opening and two answers. */
export const DESK_THREAD_POSTS = 3;
/**
 * The slots the turn's forum talk fills (owner feedback 7 Dec: the people here post much more, and answer you). Three
 * to five topics (the player's own piece or post first, then the top stories), each a thread on one board with three
 * to six posters in order, from both sides plus a reporter: slot.prev and reply_to_slot make every post after the
 * first an answer to the one before, by name. Each board has its own mix: caucus is the player's own party only, the
 * lobbies are cross-party, the scrums are reporters and a minister. The institutions' boards add a reporter and a
 * member from each side.
 */
export function forumSlots(state, world, { S = situation(state, world), stories = [], playerPosts = [] } = {}) {
  const p = state.player, pos = p.position || 'mp';
  const alive = (id) => !['dead', 'retired', 'defeated', 'absent_from_world'].includes(state.npcs?.[id]?.status);
  const sitting = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== p.id && world.npcs?.[id] && alive(id));
  const partyOf = (id) => state.npcs?.[id]?.party || world.npcs[id]?.party || null;
  const mine = sitting.filter((id) => partyOf(id) === p.party), others = sitting.filter((id) => partyOf(id) && partyOf(id) !== p.party);
  const govSide = sitting.filter((id) => partyOf(id) === S.gov), oppSide = sitting.filter((id) => partyOf(id) && partyOf(id) !== S.gov);
  const reps = Object.values(world.npcs || {}).filter((n) => n.kind === 'reporter').map((n) => n.id);
  const mins = ministersNow(state, world).filter((m) => m.npcId && m.npcId !== p.id && world.npcs?.[m.npcId] && (m.house || 'Commons') === 'Commons').map((m) => m.npcId);
  const rot = (arr, n, salt) => { const out = []; for (let i = 0; i < arr.length && out.length < n; i++) { const x = arr[(hash(salt, S.wk) + i * 7) % arr.length]; if (!out.includes(x)) out.push(x); } return out; };
  // the player's own: a piece, a free post, a live moment; then the week's stories and races
  const own = [];
  for (const d of S.docs.slice(0, 2)) own.push({ topic: d.title || `${p.name}'s ${String(d.kind).replace(/_/g, ' ')}`, reply_to: truncWords(quoteOf(d.text), 28), docId: d.id, issueId: issueInWords(state, world, d)?.id || null, mine: true });
  for (const x of (playerPosts || []).slice(-2)) own.push({ topic: x.title, reply_to: truncWords(quotableSentences(x.full || x.text, 6)[0] || x.text, 28), postBoard: x.board, issueId: x.issueId || null, addressed: x.addressed || [], postId: x.id, mine: true, post: true });
  for (const e of (S.live || []).slice(0, 1)) own.push({ topic: truncWords(`${p.name} ${{ qp: 'in Question Period', race: 'and the leadership race', campaign: 'on the campaign trail', nomination: 'and the nomination', press: 'and the press', seat: 'and the by-election', party: 'and the party' }[e.kind] || 'this week'}`, 12), reply_to: e.quote ? truncWords(e.quote, 28) : null, live: { what: e.what, how: e.how || null, won: e.won ?? null, kind: e.kind }, mine: true });
  const news = [];
  for (const r of S.reports.slice(0, 1)) news.push({ topic: r.kind === 'by' ? `the ${r.name} by-election` : 'the election result' });
  for (const r of [...S.decided, ...S.races].slice(0, 1)) news.push({ topic: `the ${r.name} leadership`, raceId: r.id });
  if (S.campaign) news.push({ topic: 'the campaign' });
  try { const cv = conventionTopic(state, world); if (cv) news.push(cv); } catch { /* no topic */ }
  const talk = state.playerPosts?.talk || {};
  for (const st of stories.slice(0, 6).map((x, i) => [x, i - (talk[x?.issueId] || 0) * 2]).sort((a, b) => a[1] - b[1]).map(([x]) => x).slice(0, 4)) if (st?.title) news.push({ topic: st.title, issueId: st.issueId || null });
  try { const rt = recordTopic(state, world); if (rt) news.splice(0, 0, rt); } catch { /* no record */ }
  const topics = [...own.slice(0, 3), ...news].filter((t, i, a) => a.findIndex((u) => u.topic === t.topic) === i).slice(0, 5);
  while (topics.length < 3) topics.push({ topic: ['the week in the House', 'what the minority can still pass', 'the mood back home'][topics.length] });
  // where each topic is talked about: the player's own where the player can read it; the rest across the rooms
  const caucusRoom = ['mp', 'senator'].includes(pos) && mine.length >= 3 && !sitsOutside(state);
  const partyRoom = pos !== 'media' && mine.length >= 3 && !sitsOutside(state);
  // the party's own room first (caucus, or the party forum for those outside caucus), then the floor in rotation
  const ROOMS = ['commons', 'scrums', 'lobbies'], spin = S.wk % ROOMS.length;
  const ROT = [caucusRoom ? 'caucus' : partyRoom ? 'party_forum' : null, ...ROOMS.slice(spin), ...ROOMS.slice(0, spin)].filter(Boolean);
  let ni = 0;
  const boardFor = (t, i) => {
    // another party's own business (its convention, its race) is talked about on the floor, never in this party's room
    if (t.party && t.party !== p.party && !t.mine) return ROOMS[(spin + i) % ROOMS.length];
    const pb0 = { regional_caucus: 'caucus', caucus_committees: 'caucus', whip: 'caucus', hq: 'party_forum', convention: 'party_forum' }[t.postBoard] || t.postBoard;
    if (t.mine && pb0 !== t.postBoard) t = { ...t, postBoard: pb0 };
    if (t.mine) return pos === 'media' ? 'scrums' : t.postBoard && ['caucus', 'party_forum', 'commons', 'scrums', 'lobbies'].includes(t.postBoard) && (t.postBoard !== 'caucus' || caucusRoom) && (t.postBoard !== 'party_forum' || partyRoom) ? t.postBoard : 'commons';
    if (t.raceId) { const r = [...S.decided, ...S.races].find((x) => x.id === t.raceId); return r && r.party === p.party && caucusRoom ? 'caucus' : 'commons'; }
    if (t.record) return 'commons';
    return ROT[ni++ % ROT.length];
  };
  const used = new Set();
  const take = (arr, salt) => { const x = rot(arr.filter((id) => !used.has(id)), 1, salt)[0] || null; if (x) used.add(x); return x; };
  // the cast of a thread, in posting order: [role, id]
  const castFor = (board, t, i) => {
    const n = 3 + (hash('n', S.wk, i, t.topic) % 4);            // 3 to 6 posters
    // the people a free post addressed answer it first (a reporter, a minister or a member, on any board)
    const first = (t.addressed || []).filter((id) => !used.has(id) && world.npcs[id] && alive(id) && (board !== 'caucus' || partyOf(id) === p.party)).slice(0, 1).map((id) => { used.add(id); return [world.npcs[id].kind === 'reporter' ? 'reporter' : 'colleague', id]; });
    const minister = t.issueId ? (() => { const m = ministerOn(state, world, t.issueId); const id = m && mins.find((x) => world.npcs[x]?.name === m.name); return id && !used.has(id) ? id : null; })() : null;
    const seq = [];
    if (board === 'caucus' || board === 'party_forum') for (let j = 0; j < n; j++) seq.push(['colleague', take(mine, `c${i}${j}`)]);
    else if (board === 'scrums') {
      const m = minister || take(mins, `m${i}`);
      for (let j = 0; j < n; j++) seq.push(j === 1 && m ? ['minister', (used.add(m), m)] : ['reporter', take(reps, `g${i}${j}`)]);
    } else if (board === 'lobbies') for (let j = 0; j < n; j++) seq.push(j % 2 ? ['rival', take(oppSide, `lo${i}${j}`)] : ['colleague', take(govSide, `lg${i}${j}`)]);
    else for (let j = 0; j < n; j++) seq.push(j === n - 1 ? ['reporter', take(reps, `r${i}${j}`)] : j % 2 ? ['rival', take(others, `o${i}${j}`)] : ['colleague', take(mine.length ? mine : others, `m${i}${j}`)]);
    // the side of the House decides the role: a colleague is of the player's party; a lobby's government member is a rival to an opposition player
    return [...first, ...seq].slice(0, Math.max(n, first.length)).filter(([, id]) => id).map(([role, id]) => [role === 'minister' || role === 'reporter' ? role : partyOf(id) === p.party ? 'colleague' : 'rival', id]);
  };
  const slots = [];
  let k = 0;
  topics.forEach((t, i) => {
    const board = boardFor(t, i);
    const cast = castFor(board, t, i);
    let prev = null;
    cast.forEach(([role, id], j) => {
      if (slots.length >= FORUM_CAP - 6) return;
      const sl = { slot_id: `F${S.wk}-${++k}`, npc_id: id, role: role === 'minister' ? 'rival' : role, minister: role === 'minister' || undefined, board, topic: t.topic, thread: `T${i}`, order: j,
        reply_to: (j === 0 || (j === 2 && t.mine)) ? t.reply_to || null : null, issueId: t.issueId || null, raceId: t.raceId || null, live: j === 0 ? t.live || null : null,
        prev: prev ? world.npcs[prev.npc_id]?.name || null : null, prev_npc_id: prev?.npc_id || null, reply_to_slot: prev?.slot_id || null,
        ...(t.record && j <= 1 ? { record: t.record } : {}), ...(t.post ? { playerPost: true, postId: t.postId, addressed: t.addressed } : {}) };
      slots.push(sl); prev = sl;
    });
  });
  // the institutions' boards (the Bank of Canada, the Supreme Court, the Conference Centre, the Auditor General): a
  // reporter and a member from each side of the House talk about what the institution did this week
  let inst = [];
  try { inst = institutionTopics(state, world); } catch { inst = []; }
  inst.slice(0, 2).forEach((t, q) => {
    let prev = null;
    for (const [role, id] of [['reporter', take(reps, `ir${q}`)], ['rival', take(oppSide, `io${q}`)], ['colleague', take(govSide, `ig${q}`)]]) {
      if (!id || slots.length >= FORUM_CAP) continue;
      const sl = { slot_id: `F${S.wk}-i${slots.length + 1}`, npc_id: id, role: role === 'reporter' ? 'reporter' : partyOf(id) === p.party ? 'colleague' : 'rival', board: t.board, topic: t.topic, thread: `I${q}`, order: prev ? prev.order + 1 : 0, reply_to: null, issueId: null, raceId: null, live: null,
        prev: prev ? world.npcs[prev.npc_id]?.name || null : null, prev_npc_id: prev?.npc_id || null, reply_to_slot: prev?.slot_id || null, inst: { board: t.board, fact: t.fact, issueId: t.issueId || null } };
      slots.push(sl); prev = sl;
    }
  });
  return slots;
}
// How a poster takes up the post before (the desk's answers; the live GM writes its own): by name, quoting a clause.
const ANSWER = {
  agree: ['{prev} is right, and I would go further: "{q}" should be the first line of everything we say on this.', 'I agree with {prev}. "{q}" is the sentence; now we need the figure that goes with it.', '{prev} writes "{q}" Yes. And the people at home have been saying it longer than we have.', 'Picking up from {prev}: "{q}" is fair, as far as it goes. It does not yet say who does the work.', '{prev} has put it better than the leader\'s office managed all week: "{q}"'],
  rebut: ['{prev} writes "{q}" I have heard that sentence from that side of the House before, and it was not true then either.', 'With respect to {prev}: "{q}" is a slogan. Show me the vote that backs it.', '{prev} says "{q}" Then why did the member\'s own front bench vote the other way?', 'I read {prev}\'s post twice. "{q}" Fine words. Nobody at home can spend them.', '{prev} would have us believe "{q}" The record says otherwise, and the record is printed.'],
  ask: ['{prev} writes "{q}" Is that on the record, and can I use the name?', 'A question for {prev}, since the post invites one: "{q}" By when, and at what cost?', '{prev} says "{q}" My readers will want to know who disagrees. Somebody always does.', 'I have {prev}\'s line in my notebook: "{q}" What is the number behind it?'],
  minister: ['{prev} asks a fair question, and I will answer it plainly.', 'To {prev}\'s question: the government has a position, and I will give it to you on the record.', '{prev} knows I cannot comment on every rumour in the Gallery. On the substance, though:', 'I will take {prev}\'s question, since nobody else on this side will.'],
};
const ANSWER_FIXED = Object.values(ANSWER).flat().flatMap((t) => sentences(t)).filter((x) => !/[{}]/.test(x));
// the openers of desk posts: they introduce a post and are never the thing an answer quotes
const OPENER_RE = /(?:^|\s)(?:Speaking as one of the people who has to defend this at home:|I will say here what I said in the lobby\.|Before Wednesday's caucus, a thought\.|Not for the Gallery, but:|Members opposite will not like this\.|From across the floor:|Let me put our case plainly\.|I have listened to a week of this\.|One observation, and then I will leave it\.|From the Gallery, for what it is worth:|A reporter's question, since nobody answered it in the scrum:|What I could not fit in tomorrow's paper:|For the record, before the spin sets:|A reporter's note:|Filed an hour ago, and here is what would not fit:|From the government side:|Let me say what the minister cannot:|Before the opposition writes the headline:|Speaking for nobody but myself and my constituents:|The government will not like this:|Our side has been saying this for months:|One question for the Treasury benches:|A word from the back row\.|Off the top, and then I will listen:|For what a backbencher's view is worth:|For the record, from this side:|A plain word to the Treasury benches:|Notes from the foyer:|Between deadlines:)/g;
const META_RE = /\b(post|writes|wrote|says|asks|question for|picking up|agree with|with respect to|read .* twice|in my notebook)\b|["“”]/i;
/** The point of a post worth answering: its own words, not its opener, its quotations or its answer to someone else. */
export function pointOf(text, avoid = '') {
  const own = String(text || '').replace(OPENER_RE, ' ');
  const skip = new Set([...quotableSentences(avoid, 1), ...ANSWER_FIXED].map((x) => x.toLowerCase()));
  const c = quotableSentences(own, 7).filter((x) => words(x).length <= 24 && !/^(tell me where i am wrong|who else here has declared)/i.test(x) && !META_RE.test(x) && !skip.has(x.toLowerCase()));
  return c.find((x) => /\d|\b(cost|pay|vote|plan|figure|number)\b/i.test(x)) || c[0] || null;
}
/** The opening of an answer to the post before: by name, quoting the point it made. */
export function answerLead(state, world, slot, prevText, body = '') {
  if (!slot.prev) return '';
  if (isDeath(slot.topic)) return pk([`${slot.prev} said it well.`, `I would only add a word to what ${slot.prev} wrote.`, `Like ${slot.prev}, I have a memory of my own.`], `${slot.slot_id}|${slot.npc_id}`, 'tr');
  const q0 = pointOf(prevText, body);
  const q = q0 ? (/[?!]$/.test(q0) ? q0 : q0.replace(/[.,;:]+$/, '') + '.') : null;
  const mineP = world.npcs?.[slot.npc_id]?.party, prevP = world.npcs?.[slot.prev_npc_id]?.party || null;
  const key = `${slot.slot_id}|${slot.npc_id}|${S_WK(state)}`;
  const kind = slot.minister ? 'minister' : slot.role === 'reporter' ? 'ask' : !prevP ? 'ask' : prevP === mineP ? 'agree' : 'rebut';
  const pool = (ANSWER[kind] || ANSWER.agree).filter((t) => q || !t.includes('{q}'));
  const t = pk(pool.length ? pool : [`${slot.prev} has a point, though I would put it differently.`, `I take ${slot.prev}'s point, and I want to add to it.`, `${slot.prev} is right about the problem and, I think, wrong about the cure.`], key, 'ans');
  return t.replace(/\{prev\}/g, slot.prev).replace('{q}', q || '');
}
const S_WK = (state) => state.week || 0;
const INST_OPEN = { reporter: ['From the Gallery:', 'Filed an hour ago, and here is what would not fit:', 'For the record, before the spin sets:', 'A reporter\'s note:'], gov: ['From the government side:', 'Let me say what the minister cannot:', 'Before the opposition writes the headline:', 'Speaking for nobody but myself and my constituents:'], opp: ['From across the floor:', 'The government will not like this:', 'Our side has been saying this for months:', 'One question for the Treasury benches:'] };
const INST_TAKE = {
  bank: { reporter: ['The Governor\'s statement is three paragraphs long and the second is the one to read: he is telling the government, politely, that he is doing this alone.', 'I asked the Minister of Finance\'s office for a comment and got one sentence about the Bank\'s independence. I asked the critic and got four pages.', 'The number that matters to my readers is the mortgage renewal, and nobody on the Hill would put one on the record today.'], gov: ['Nobody on this side enjoys it. But the member who wants politicians setting the Bank Rate should say so plainly, and then explain what happens to the dollar the morning after.', 'Rates follow inflation and the American market. The government can do something about the first, and is; I would like the opposition to tell us which spending it would cut to help.', 'I have farmers and builders at home who cannot carry this. I have told the minister so. I will not tell them the Governor is the villain, because he is not.'], opp: ['The Bank does what it must because the government will not do what it should. The Minister of Finance has one tool and it belongs to somebody else.', 'Every Thursday this is announced as though it were the weather. It is a policy, and somebody chose it, and the people paying for it did not.', 'I will give the Governor this: he at least turns up to the committee. I would like the same of the minister.'] },
  court: { reporter: ['Nine judges, and the government\'s lawyers were asked the same question by three of them. That is usually a sign.', 'The judgment will be parsed for weeks. What it changes on Monday is who needs whose signature, and that is the whole story.', 'I have covered that courtroom for some time: the side that looks pleased on the steps is not always the side that won.'], gov: ['The government respects the Court and will live with what it says. I notice the opposition respects the Court on the days it agrees with them.', 'Whatever the judges decide, somebody still has to govern on this file on Monday, and it will be us.', 'I would rather have the question answered than argued for another decade. Now we know where the line is.'], opp: ['A government sure of its ground does not need nine judges to tell it what it may do. This one keeps finding out in court.', 'The Court has done its job. The question for the House is why the government did not do its own and sit down with the provinces first.', 'I will not comment on the judges. I will comment on a cabinet that takes its legal advice from its hopes.'] },
  fmc: { reporter: ['Eleven delegations, eleven press secretaries, and the only people who told me anything useful were the drivers.', 'The communiqué is drafted before the premiers arrive. What changes over two days is the adjectives.', 'Watch who leaves by the side door. It has been a reliable guide to these conferences since they were held in the Railway Committee Room.'], gov: ['The Prime Minister went to the table with room to move, which is more than can be said for one or two of the premiers.', 'Federalism is eleven governments in a room. It is slow, it is public, and it is still better than the alternative.', 'My province will get a fair hearing. I intend to see that it does, from inside the government caucus and not from a microphone.'], opp: ['The Prime Minister calls the premiers to Ottawa when he needs a photograph. The premiers have noticed.', 'You do not settle a file like this on television in two days. You settle it in the six months before, and nothing was done in them.', 'I take no pleasure in a conference that fails. I take some interest in who was warned that it would.'] },
  auditor: { reporter: ['The Auditor General writes in the driest prose in Ottawa, and this is the angriest report of his I have read.', 'The department had the draft for six weeks. Its answer arrived the afternoon the report was tabled. Draw your own conclusion.', 'The figure is large. The more interesting number is how many of the files had no paper in them at all.'], gov: ['A good part of what he describes was spent before this ministry took office. We will fix it; I would like some credit for inheriting it.', 'The Auditor General is doing his job and the government should thank him and mean it. I have said so to the minister.', 'Every government gets this report. The test is whether the same finding appears twice, and under us it will not.'], opp: ['The minister has had this for weeks. The Public Accounts Committee will have the deputy in the chair, and I intend to be there.', 'That is not a rounding error. That is somebody\'s wharf, somebody\'s hospital wing, and nobody can say where it went.', 'The government will say it is cleaning up. I would like to see the mop.'] },
};
/** One post on an institution's board in desk mode: the week's fact, and the poster's side of it. */
function instDeskPost(state, world, slot, S) {
  const n = world.npcs?.[slot.npc_id] || {};
  const side = slot.role === 'reporter' ? 'reporter' : n.party === S.gov ? 'gov' : 'opp';
  const key = `${slot.slot_id}|${slot.npc_id}|${S.wk}`;
  const T = INST_TAKE[slot.inst.board] || INST_TAKE.bank;
  // the opening post states the week's fact, dated; the answers take it up in their own words
  if ((slot.order || 0) > 0) return `${cap1(slot.topic)}: ${pk(T[side], key, 3)}`.replace(/\s+/g, ' ').trim();
  return `${pk(INST_OPEN[side], key)} As of ${state.date ? new Date(`${state.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'this week'}: ${slot.inst.fact} ${pk(T[side], key, 3)}`.replace(/\s+/g, ' ').trim();
}
const FP_OPEN = { colleague: ['Speaking as one of the people who has to defend this at home:', 'I will say here what I said in the lobby.', 'Before Wednesday\'s caucus, a thought.', 'Not for the Gallery, but:', 'A word from the back row.', 'Off the top, and then I will listen:', 'For what a backbencher\'s view is worth:'], rival: ['Members opposite will not like this.', 'From across the floor:', 'Let me put our case plainly.', 'I have listened to a week of this.', 'One observation, and then I will leave it.', 'For the record, from this side:', 'A plain word to the Treasury benches:'], reporter: ['From the Gallery, for what it is worth:', 'A reporter\'s question, since nobody answered it in the scrum:', 'What I could not fit in tomorrow\'s paper:', 'Notes from the foyer:', 'Between deadlines:'] };
const FP_REPLY = ['I read what {player} wrote: "{quote}" {verdict}', '{player} says: "{quote}" {verdict}', 'On {player}\'s point ("{quote}"): {verdict}'];
const FP_VERDICT = { colleague: ['That is the first version of our position I could repeat on a doorstep. I would add one thing: say what it costs, before the other side says it for us.', 'I agree with the aim and worry about the timing. Has the whip seen this? Because the minister certainly has by now.', 'Good. More of us should be putting our names to something. I will back it in regional caucus if you bring it there.'], rival: ['Fine words. Will the member vote that way when the bells ring? That is the only test that counts over here.', 'I would welcome it if I believed the front bench had read it. They have not, and the member knows they have not.', 'Half of that we could support, and the member should ask why the government will not.'], reporter: ['Is that the party\'s position or the member\'s own? My editor will ask, so I am asking first.', 'It is a quotable line. What I could not find was the figure behind it. Is there one?', 'I would have led with the second paragraph. Is the member available for ten minutes tomorrow?'] };
/** One forum post in desk mode: the NPC's party line on the topic, the week's fact, and an answer to the player when asked. */
export function deskForumPost(state, world, slot, { S = situation(state, world), prevText = null } = {}) {
  const body = deskForumBody(state, world, slot, { S });
  if (!slot.prev) return body;
  // every post after a thread's first answers the one before, by name, before it says its own piece
  const lead = answerLead(state, world, slot, prevText, body);
  return `${lead} ${body.replace(OPENER_RE, ' ')}`.replace(/\s+/g, ' ').trim();
}
const REACT = {
  colleague: ['On {t}, the people who stop me in the grocery store are ahead of us: they want to know what changes for them, not who said what in the foyer.', 'I raised {t} at my riding executive on Saturday. Nobody asked about the politics; they asked about the date.', 'What worries me about {t} is that we are arguing about it in here while the other side is explaining it on the open-line shows.', 'I would rather we owned {t} than reacted to it. One plain announcement before the break would do more than a month of good speeches.', 'On {t}, the regional ministers should be told before the Gallery is. Last time we read about it in the Citizen.', 'If we are going to take a position on {t}, let us take it together and once. Four versions in four ridings is how a story gets legs.', 'My mail on {t} is running about two to one, and not the way the leader\'s office thinks.', 'I have no quarrel with the line on {t}. I have a quarrel with how long it takes to say.'],
  rival: ['On {t}, the {gov} have had a month to say what they mean and have used it to say what they feel.', 'The House stands at {seats}. On {t}, that means the government needs somebody on this side, and it has not asked.', 'Every member who has spoken for the government on {t} has used the word "responsible". Not one has used a number.', 'I will be fair: on {t} the government is not wrong about the problem. It is wrong about who should carry it.', 'Our critics asked about {t} in committee on Tuesday. The deputy minister was more candid than the minister has been all year.', 'If {t} were going as well as the government says, we would not be hearing about it at every stop between here and Kenora.', 'On {t}, the question is not who is right in this room but who pays outside it, and I notice nobody opposite has answered it.', 'There is an amendment on {t} ready to go. Whether it passes depends on members opposite reading it before they vote against it.'],
  reporter: ['For the record on {t}: three offices gave me three different dates this week, and one of them was the minister\'s own.', 'I have been calling around on {t}. The backbench is more worried than the front bench, which is usually the right way round.', 'On {t}, the person to watch is not in this thread. It is whoever drafts the cabinet document, and nobody will tell me who that is.', 'A note on {t}: my editor wants a number by Thursday. So far the best I have is a range wide enough to drive a truck through.', 'On {t}, the people at home have heard enough adjectives. My readers want a date and a dollar figure.', 'I asked the PMO about {t} at four o\'clock. The answer came at six and said nothing it did not say at noon.'],
  close: { colleague: ['Who will take it to caucus on Wednesday?', 'I will say so in regional caucus if someone seconds it.', 'Somebody correct me if the numbers say otherwise.', 'That is my two cents; the leader\'s office can have them for free.'], rival: ['I look forward to the answer in Question Period.', 'We will see how members vote when the bells ring.', 'The record will be in Hansard, where it belongs.', 'I would be glad to be proved wrong, and I do not expect to be.'], reporter: ['My door is open until six.', 'Anybody who wants to correct me can do it on the record.', 'I will print the answer if anyone gives me one.', 'Calls returned until deadline.'] },
};
const MIN_SAY = ['The government\'s position has not changed: "{line}"', 'Let me be clear about where we stand. "{line}"', 'Here is the answer, and you may quote me: "{line}"', 'I said it in the House and I will say it here: "{line}"'];
const MIN_ADD = ['The opposition may not like the timetable, but it is ours, and we will keep it.', 'I would ask the Gallery to judge us by what is done by Christmas, not by what is said by Friday.', 'If there is a better proposal, the member opposite is welcome to put it on the Order Paper.', 'My door is open to anybody with a costed alternative. None has come through it yet.'];
const TRIB_POST = {
  colleague: ['I will leave the politics for another week. {who} served this country, and this place is poorer for the loss.', 'My first week here, {who} stopped me in a Centre Block corridor, asked where I was from, and remembered the answer a year later. That is the part I will miss.', 'Whatever bench you sat on, {who} made you better at the job by being in the room. I have written to the family tonight.'],
  rival: ['We sat on opposite sides and I never once doubted the sincerity across the aisle. {who} will be missed on every bench, mine included.', 'There will be time for the arguments. Tonight I only want to say that {who} was a parliamentarian in the full sense of the word.', 'I disagreed with {who} on most things and admired the way the disagreements were conducted. That is rarer than it should be.'],
  reporter: ['The Gallery has been going through the clippings all afternoon. {who} was never an easy interview and never a dull one.', 'I covered {who} for years. The obituary is written; it does not say half of what the people in this building knew.', 'A note from the Gallery: the assessments can wait. This week the stories people tell in the corridors are kinder than anything printed.'],
};
function deskForumBody(state, world, slot, { S }) {
  const n = world.npcs?.[slot.npc_id] || {};
  if (isDeath(slot.topic)) {
    const whoName = String(slot.topic).replace(/^(across the floor:\s*)/i, '').split(/,|\s+(?:dies|died|is dead|dead)\b/i)[0].trim() || 'our late colleague';
    return pk(TRIB_POST[slot.role] || TRIB_POST.rival, `${slot.slot_id}|${slot.npc_id}`, 'trib').replace(/\{who\}/g, whoName);
  }
  if (slot.minister) {
    const key = `${slot.slot_id}|${slot.npc_id}|${S.wk}`;
    const l = slot.issueId ? lineOf(world, slot.issueId, n.party || S.gov, { gov: S.gov, k: hash(key) % 7 }) : null;
    return `${l ? pk(MIN_SAY, key, 'ms').replace('{line}', first(l).replace(/"/g, '\'')) : `On ${slot.topic}, the government will say more when it has something to say, and not before.`} ${pk(MIN_ADD, key, 'ma')}`;
  }
  const party = n.party || null;
  const key = `${slot.slot_id}|${slot.npc_id}`;
  if (slot.inst) return instDeskPost(state, world, slot, S);
  if (slot.record) return recordForumPost(state, world, slot, hash(key));
  if (slot.live) {
    const e = slot.live, P = state.player.name;
    const saw = { colleague: ['I was in my seat for it.', 'I watched it from the back row.', 'Our whole bench was talking about it afterwards.', 'I heard about it before I got back to the office.'], rival: ['We watched it from across the way.', 'I was on the other side of it.', 'Our researchers have the transcript.', 'Nobody on our benches missed it.'], reporter: ['I was in the Gallery for it.', 'I have it in my notebook, word for word.', 'It is in tomorrow\'s paper, on page three or better.'] }[slot.role] || ['I saw it.'];
    const read = e.won === true
      ? { colleague: ['It did us good, and it was not luck. More of us should prepare like that.', 'The leader\'s office noticed. So did the people who think they are next in line.', 'That is the first thing in weeks I could repeat at home with a straight face.'], rival: ['It landed, and I will say so here if not in the House. We will be ready the next time.', 'A fair hit. I would point out that one good afternoon does not make a policy.', 'It worked. The question is whether there is a second act.'], reporter: ['It was the best copy of the day, and my editor agreed. What is the follow-up?', 'It worked. I would like ten minutes on what comes next, on the record.'] }
      : e.won === false
        ? { colleague: ['It did not come off, and we have all had that day. Come and see me before the next one.', 'I would not lose sleep. I would, however, change the opening.', 'It cost us an afternoon. Let us not make it a habit.'], rival: ['It did not land, and we enjoyed it more than we should have.', 'I almost felt sympathy. Almost.', 'If that is the best they have, we will sleep well.'], reporter: ['It did not work, and I wrote that it did not. I would print the other side of it if someone gave it to me.', 'A rough outing. Is there a version of this where it was the plan all along?'] }
        : { colleague: ['Solid work. It will not make the news, and that is no criticism.', 'It was noticed by the people who keep count, which is what matters.'], rival: ['Competent. We will see whether it amounts to anything.', 'I noted it. I did not circle it.'], reporter: ['It is in my notes. It will be in the paper if something comes of it.', 'Worth a paragraph. What happens next decides whether it is worth more.'] };
    const quote = slot.reply_to ? ` "${slot.reply_to}" ${pk(['is how it went.', 'were the words.', 'is the line I wrote down.'], key, 21)}` : '';
    return `${pk(saw, key, 20)} ${P} ${e.what}.${quote} ${e.how || ''} ${pk(read[slot.role] || read.rival, key, 22)}`.replace(/\s+/g, ' ').replace(/\.\./g, '.').trim();
  }
  if (slot.reply_to) return pk(FP_REPLY, key).replace('{player}', state.player.name).replace('{quote}', slot.reply_to).replace('{verdict}', pk(FP_VERDICT[slot.role] || FP_VERDICT.rival, key, 2));
  const sn = (+String(slot.slot_id).split('-')[1] || 0) + S.wk * 3; // neighbours in a thread never share a template
  const at = (arr, off = 0) => arr[(sn + off) % arr.length];
  const open = at(FP_OPEN[slot.role] || FP_OPEN.rival, S.wk);
  const race = slot.raceId ? [...S.races, ...S.decided].find((r) => r.id === slot.raceId) : null;
  if (race) {
    const c = race.cands[hash(key) % race.cands.length];
    return race.winner ? `${open} ${race.winner} won it fairly, on the ${ORD[race.ballots.length - 1] || 'last'} ballot, and the rest of us owe the new leader a clear run. ${slot.role === 'rival' ? `We will find out in Question Period what ${sur(race.winner)} is made of.` : 'Those who backed someone else should say so once and then get to work.'}` : `${open} I have heard all of them now. ${c.name} is ${c.style}, and the pitch (${c.plank}) is the only one I have heard argued from the delegates' side of the table. ${race.cands[0].name === c.name ? 'Being in front means everyone else\'s second ballot is aimed at you.' : `${race.cands[0].name} leads, but leading in ${num(race.weeksLeft)} weeks out has lost more conventions than it has won.`} Who else here has declared?`;
  }
  const seats = `${S.seats[S.gov]} to ${S.total - S.seats[S.gov]}`;
  const prev = ''; // the answer to the post before is answerLead's (deskForumPost)
  if (slot.issueId) {
    const otherParty = party === S.gov ? S.opp[0] : S.gov;
    const own = slot.role === 'reporter' ? lineOf(world, slot.issueId, S.opp[0]) : party && lineOf(world, slot.issueId, party), other = lineOf(world, slot.issueId, slot.role === 'reporter' ? S.gov : otherParty);
    const iss = issuePhrase(world, slot.issueId), they = `the ${NICK[otherParty] || 'other side'}`;
    const o1 = own ? first(own) : null, t1 = other ? first(other) : null;
    const fact = pk([S.econ?.prime != null ? `The prime rate is ${S.econ.prime} per cent, and that is the number my constituents can recite.` : null, S.poll ? 'The next poll will be read as a verdict on this, fairly or not.' : null, `The House stands at ${seats}; nothing passes here on speeches alone.`, S.econ?.unemployment != null ? `Unemployment is ${S.econ.unemployment} per cent, which is the figure people at home actually feel.` : null].filter(Boolean), key, 3);
    const ask = pk(['Does anyone here have the actual cost? I have asked the department twice.', 'Who is carrying this file for us in committee, and have they been briefed?', 'What do we say to the family who agrees with the other side? I would like an answer I can use on Saturday.', 'Has anyone tested this at a public meeting, as opposed to a caucus room?', 'If somebody has a better sentence, post it; I will use it and give you the credit.'], key, 4);
    if (slot.role === 'reporter') {
      return prev + at([
        `${open} On ${iss}, I asked three members for a figure today and came away with three adjectives.${o1 || t1 ? ` One side tells me "${t1 || o1}"` : ''}${o1 && t1 ? ` The other tells me "${o1}" Neither sentence has a number in it.` : ' There is no number in it.'} The first member to give me a cost, on the record, has my lead paragraph.`,
        `${open} What strikes me about ${iss} is how carefully nobody says who pays.${t1 ? ` I have "${t1}" in my notebook,` : ''} and if the people saying it were confident we would have had a figure by now. ${fact} My deadline is six o'clock and my door is open.`,
        `${open} A note on ${iss}, because the scrum ran out of time. With the House at ${seats}, the vote that matters is not the government's own. Has anyone actually asked the smaller parties what their price is? I have, and the answer was more interesting than anything said on the record this week.`,
        `${open} Readers have now heard every party's line on ${iss} at least four times. What they have not heard is what changes for them, and when. If a member wants to explain that in plain words, I will print every one of them. ${fact}`,
      ]).replace(/\s+/g, ' ');
    }
    if (slot.role === 'colleague') {
      return prev + at([
        `${open} On ${iss}, I think we have the policy right and the explanation wrong.${o1 ? ` Our line is "${o1}" Fine.` : ''} But at the doors nobody asks me about the line; they ask what it means for them by Christmas, and I do not have that on one page. ${ask}`,
        `${open} I spent the weekend at home and ${iss} came up at every stop.${t1 ? ` People have heard ${they} say "${t1}" and they half believe it.` : ''}${o1 ? ` We answer with "${o1}" That is true, and it is not enough on a doorstep.` : ''} Could the leader's office give us three sentences and one number? ${fact}`,
        `${open} A word of caution on ${iss}.${o1 ? ` "${o1}" is a good sentence for the House.` : ''} It is a poor one in a riding where the plant is on short time. I would rather we said less and delivered one visible thing before the House rises. ${ask}`,
        `${open} I am going to disagree with some friends here. On ${iss}${t1 ? `, what ${they} say ("${t1}") is not stupid, and` : ','} treating the other side as stupid is how parties lose by-elections. ${fact} ${ask}`,
        `${open} Somebody should say that ${iss} is going better for us than this thread suggests.${o1 ? ` "${o1}" is a position people can understand,` : ' We have a position people can understand,'} and the mail in my office has turned since we started saying it plainly. The danger is that we get bored of repeating it just as the public starts to hear it.`,
      ]).replace(/\s+/g, ' ');
    }
    return prev + at([
      `${open} On ${iss}, ${they} say${t1 ? ` "${t1}"` : ' very little.'} I have read it four times and still cannot tell what it commits them to.${o1 ? ` Our position is simpler: "${o1}"` : ''} If a member opposite can tell me which part of that is wrong, I will listen.`,
      `${open} On ${iss} the House asked a plain question and was offered a study.${o1 ? ` "${o1}" That is what we will go on saying until somebody answers it.` : ''} ${fact}`,
      `${open} I will give the other side its due on ${iss}:${t1 ? ` "${t1}" is at least a position.` : ' they have at least stopped pretending it will go away.'} It is the wrong one.${o1 ? ` "${o1}"` : ''} And with the House at ${seats}, somebody will need votes from benches other than their own to prove otherwise.`,
      `${open} A question for members on all sides about ${iss}. Leave the lines aside for one post.${t1 ? ` We all know ${they} will say "${t1}"` : ''} What would each of you accept as evidence that the policy had worked, or failed, a year from now? Nobody in this place ever says in advance, and then everybody claims the result.`,
    ]).replace(/\s+/g, ' ');
  }
  if (S.campaign) return `${prev}${open} ${cap1(num(Math.max(0, S.campaign.weeksLeft ?? 0)))} weeks out and the national tour has not come within a hundred miles of my riding. ${S.poll ? `The ${S.poll.pollster || 'Gallup'} says what it says;` : ''} the canvass sheets say something different, and I trust the canvass. How are others finding the doors?`;
  // an answer further down a thread says its own piece on the topic, not the opener's arithmetic again
  if ((slot.order || 0) > 0) {
    const T = lowerKeep(slot.topic || 'this');
    const R = slot.role === 'reporter' ? REACT.reporter : slot.role === 'colleague' ? REACT.colleague : REACT.rival;
    return `${pk(R, key, 'r1')} ${pk(REACT.close[slot.role] || REACT.close.rival, key, 'r2')}`.replace(/\{t\}/g, T).replace(/\{gov\}/g, NICK[S.gov] || 'government').replace(/\{seats\}/g, `${S.seats[S.gov]} to ${S.total - S.seats[S.gov]}`);
  }
  const topic = slot.topic && !/^the week in the House$/i.test(slot.topic) ? pk([`The papers have settled on "${slot.topic}" as the story of the week.`, `"${slot.topic}" is on every front page, and I understand why.`, `I have been asked about "${slot.topic}" a dozen times since Monday.`], key, 7) + ' ' : '';
  return `${prev}${open} ${topic}${slot.role === 'reporter' ? pk(['What I want to know is who it helps in this building, because nobody will say so on the record.', 'My question for members is a simple one: does it change a single vote in the House?', 'Off the record I am told it matters more than the official line admits. On the record, nobody will be quoted.'], key, 8) : arithmetic(S, state, hash(key, 4))} ${pk(['What is the plan for the next confidence test, and who has been told?', 'I would like to hear from the newer members on this, not only the usual voices.', 'If anyone has a better reading of the numbers, post it.', 'Tell me where I am wrong.'], key, 5)}`.replace(/\s+/g, ' ');
}

// ------------------------------------------------------------------------------------------------ the GM's desk
/** What the desk would raise with the player, most pressing first (short lines; the live GM writes its own from these). */
export function adviceHints(state, world, { S = situation(state, world) } = {}) {
  const p = state.player, m = p.meters || {}, pos = p.position || 'mp';
  const out = [];
  const best = S.docs.filter((d) => d.result).sort((a, b) => (b.result.Q ?? 0) - (a.result.Q ?? 0))[0];
  const worst = S.docs.filter((d) => landed(d) === 'bad')[0];
  if (best && landed(best) === 'good') out.push(`did well: ${String(best.kind).replace(/_/g, ' ')} "${truncWords(best.title || first(best.text), 10)}"`);
  if (worst) out.push(`misfired: ${String(worst.kind).replace(/_/g, ' ')}; weakest point: ${truncWords(worst.result?.weakest || 'see the judgement', 18)}`);
  try { out.push(...partyHints(state, world)); } catch { /* no party record */ }
  try { out.push(...recordHints(state, world)); } catch { /* no record */ }
  for (const e of (S.live || []).slice(0, 2)) out.push(truncWords(`live scene (${e.won === true ? 'it worked' : e.won === false ? 'it did not come off' : 'no clear result'}): ${e.what}`, 30));
  if (!S.docs.length && !(S.live || []).length) out.push('wrote nothing public this turn');
  else if (!S.docs.length) out.push('wrote nothing this turn (but was seen in live scenes)');
  if ((m.stress || 0) >= 65) out.push('stress is high: needs rest or a lighter week');
  if (pos === 'mp' && (m.local || 0) < 40) out.push('the riding feels neglected');
  if (['mp', 'senator'].includes(pos) && (m.whip || 0) < 25 && !sitsOutside(state)) out.push('the whip barely knows the player; attendance and small favours would fix it');
  if ((m.press || 0) < 25 && pos !== 'media') out.push('almost no press profile yet');
  if (S.races.some((r) => r.party === p.party) && !S.races.find((r) => r.party === p.party)?.endorsed && !S.races.find((r) => r.party === p.party)?.cands.some((c) => c.player)) out.push('own party leadership race is open and the player has neither endorsed nor entered');
  if (S.campaign) out.push(`general election in ${S.campaign.weeksLeft ?? '?'} weeks`);
  if (S.byCalled.length) out.push(`by-election called in ${S.byCalled[0].name}`);
  const due = (p.promises || []).filter((x) => x.status === 'open' && x.due != null && x.due - S.wk <= 3).length;
  if (due) out.push(`${due} promise(s) fall due within three weeks`);
  return out.slice(0, 7);
}
/** The desk's private word to the player: one thing done well, one thing costing them, two or three concrete next steps. */
export function deskAdvice(state, world, { S = situation(state, world), record = false } = {}) {
  const p = state.player, m = p.meters || {}, pos = p.position || 'mp';
  const good = [], cost = [], next = [];
  const best = S.docs.filter((d) => d.result).sort((a, b) => (b.result.Q ?? 0) - (a.result.Q ?? 0))[0];
  const worst = S.docs.find((d) => landed(d) === 'bad');
  if (best && landed(best) === 'good') good.push(`Your ${String(best.kind).replace(/_/g, ' ')} landed. "${truncWords(quotesOf(state, world, best)[0] || first(String(best.text).replace(/^(Mr\.|Madam)\s+Speaker\s*[,:.!]?\s*/i, '')), 18).replace(/[.]$/, '')}" is the kind of line people repeat, and the people who repeat it are the ones who decide careers.`);
  else if (S.docs.length) good.push(`You put ${num(S.docs.length)} piece${S.docs.length === 1 ? '' : 's'} of writing on the record this turn. That is how a name gets known here; most of your colleagues wrote nothing.`);
  else good.push(pk(['You put nothing in writing this turn. That is sometimes right, but nobody is promoted for it, and nobody quotes a silence.', 'A quiet turn. The diary was full and the record is empty; in this town only the record counts.', 'You were busy this turn and invisible. The work in the office matters, but the people who decide careers only see what is said in public.', 'Nothing of yours reached the papers or the House this turn. One short piece next turn changes that.'], S.wk, 'g'));
  // the live scenes of the turn: what worked is named first, what failed is named as the cost
  const lw = (S.live || []).find((e) => e.won === true), ll = (S.live || []).find((e) => e.won === false), la = (S.live || [])[0];
  if (lw) good.unshift(`You ${youDid(lw)}${cameOff(lw)}. ${lw.how || ''} That is worth more than a week of releases: follow it within the turn, in writing, while people remember whose moment it was.`.replace(/\s+/g, ' '));
  else if (la && !ll && !(best && landed(best) === 'good')) good.unshift(`You ${youDid(la)}. ${la.how || ''} Being seen to do the work is half of it; the other half is telling people what it was for.`.replace(/\s+/g, ' '));
  if (ll) { cost.push(`You ${youDid(ll)}${cameOff(ll)}. ${ll.how || ''} One bad afternoon is forgotten; an unanswered one is not.`.replace(/\s+/g, ' ')); next.push(ll.kind === 'qp' ? 'Go back to the same subject at the next Question Period with one figure and one short question; a member who returns to a file after a bad day is taken more seriously than one who never has a bad day.' : ll.kind === 'press' ? 'Give one reporter who was there a short written statement on the same subject, with a figure in it, so the second-day story is yours.' : 'Say something short and public about what you learned from it, then change one thing in the plan: the people watching want to see which.'); }
  if (worst) { const wp = worst.result?.weakest; cost.push(`The ${String(worst.kind).replace(/_/g, ' ')} cost you${wp ? `: ${lower1(first(wp))}` : '.'} Fix that one thing before you write the next.`); next.push(`Rewrite the opening of your next ${String(worst.kind).replace(/_/g, ' ')} so the news is in the first sentence, with one figure and ${pos === 'media' ? 'one named source' : p.ridingDeferred ? 'one named person' : 'one local name'}.`); }
  if ((m.stress || 0) >= 65) { cost.push(['mp', 'senator'].includes(pos) ? 'You are running hot, and tired people write badly and answer the whip worse.' : 'You are running hot, and tired people write badly and decide worse.'); next.push('Leave a block of hours empty next turn. Rest is not idleness; it is what keeps the good weeks coming.'); }
  if (pos === 'mp' && (m.local || 0) < 40) { cost.push('The riding has started to wonder where you are.'); next.push('Clear the constituency requests on your desk and hold one public event at home; then send the weekly a release with a local name in the first line.'); }
  // the player's standing with parties: a hearing, a warning, a suspension, an application, an invitation
  try { const pa = partyAdvice(state, world); if (pa.cost) cost.unshift(pa.cost); next.unshift(...pa.next); } catch { /* no party record */ }
  // the player's own past: someone waiting on a call, a record to live up to, a change of colours to answer
  try { const ra = recordAdvice(state, world); if (ra.cost) cost.push(ra.cost); next.unshift(...ra.next.slice(0, 1)); } catch { /* no record */ }
  if (['mp', 'senator'].includes(pos) && (m.whip || 0) < 25 && !sitsOutside(state)) next.push(`${S.sittingNext ? 'Accept the next House duty the whip offers and tell the deputy whip in advance how you will vote.' : 'Call the deputy whip before the House comes back, and say how you mean to vote when it does.'} Whips reward the members who never surprise them.`);
  if ((m.press || 0) < 25 && pos !== 'media') next.push(`Give a Gallery reporter something usable: a short release on ${S.docs[0]?.brief?.issue && issueOf(world, S.docs[0].brief.issue) ? issuePhrase(world, S.docs[0].brief.issue) : 'the story the papers are already running'}, with a quotable sentence under twenty words.`);
  const myRace = S.races.find((r) => r.party === p.party);
  if (myRace && !myRace.endorsed && !myRace.cands.some((c) => c.player)) next.push(`Your party is choosing a leader. ${myRace.cands[0].name} leads at about ${myRace.cands[0].share} per cent. Endorse while an endorsement is still worth something, or say publicly what you would need to hear first.`);
  if (S.campaign) next.push(pos === 'media' ? `It is a campaign: ${S.campaign.weeksLeft ?? 'a few'} weeks left. Spend a day with one leader and a week in one riding; the story is wherever the two disagree.` : p.ridingDeferred ? `It is a campaign: ${S.campaign.weeksLeft ?? 'a few'} weeks left. You have no riding of your own to hold, so put your hours where the party is close: the polling brief says where.` : `It is a campaign: ${S.campaign.weeksLeft ?? 'a few'} weeks left. Put your hours into the riding and one national push; read the polling brief for your party's advice before you book anything else.`);
  if (S.byCalled.length && !['mp', 'senator', 'media'].includes(pos)) next.push(`${S.byCalled[0].name} is voting soon. A by-election is the fastest way into the House; consider contesting it or working it for your party.`);
  // what the position does: a reporter's sources, lock-ups and scoops; an organiser's memberships; a Senator's committee
  next.push(...(POSITION_STEPS[pos] || []).map((f) => f(S)));
  if (pos === 'media') next.push(...MEDIA_FILL);
  else if (['mp', 'senator'].includes(pos)) next.push(...(S.sittingNext ? HOUSE_FILL : RECESS_FILL));
  else next.push(...OUTSIDE_FILL);
  next.push(...(pos === 'media' ? [] : FORUM_FILL));
  // never the steps of the previous advice, nor one given in the last few weeks (while others remain)
  const log = state.adviceLog || [];
  const lastKeys = new Set(log.length ? log[log.length - 1].keys : []);
  const recentKeys = new Set(log.filter((x) => S.wk - x.wk < ADVICE_COOLDOWN).flatMap((x) => x.keys));
  const uniq = [...new Set(next.filter(Boolean))];
  const fresh = uniq.filter((x) => !recentKeys.has(stepKey(x)));
  const allowed = uniq.filter((x) => !lastKeys.has(stepKey(x)));
  const rot = (xs) => { const k = xs.findIndex((x) => FILLERS.has(x)); if (k < 0) return xs; const head = xs.slice(0, k), tail = xs.slice(k); const off = S.wk % Math.max(1, tail.length); return [...head, ...tail.slice(off), ...tail.slice(0, off)]; };
  const steps = (fresh.length >= 3 ? rot(fresh) : [...rot(fresh), ...rot(allowed.filter((x) => !fresh.includes(x)))]).slice(0, 3);
  if (record) { state.adviceLog = [...log, { wk: S.wk, keys: steps.map(stepKey) }].slice(-12); }
  // before the second week nobody is told their turn was quiet: there has not been one yet
  const opening = S.wk < 2 && !S.docs.length && !lw && !la ? pk(['Your first turn. Nothing is expected of you yet except to learn where things are; the steps below are where people usually start.', 'The first week is for finding the rooms and the people in them. Start with the steps below; the rest comes.'], S.wk, 'o') : good[0];
  const body = [opening, cost[0] || null, `For next turn: ${steps.map((x, i) => `(${i + 1}) ${x}`).join(' ')}`].filter(Boolean);
  return body.join('\n');
}
const ADVICE_COOLDOWN = 6;
const stepKey = (x) => String(x).toLowerCase().replace(/[^a-z ]+/g, '').split(' ').filter(Boolean).slice(0, 8).join(' ');
const POSITION_STEPS = {
  media: [
    () => 'Cultivate a source: a member or an official who will talk to you off the record. Take one to lunch this turn and ask about their file, not yours.',
    (S) => (S.sittingNext ? 'Get into the next lock-up: the budget, a department\'s report or a ministerial briefing. The reporter who reads the documents first writes the story everyone else follows.' : 'Ask a department for its briefing on the story you are chasing. A lock-up or a briefing is where the figures are, and the figures are the story.'),
    () => 'Go after a scoop: one story nobody else has, confirmed by two people who do not know each other. Hold it until it stands up.',
  ],
  organiser: [
    () => 'Sign up members: run a membership drive where the party is thin. Every card is a vote at the next nomination and the next convention.',
    () => 'Meet a riding executive that is short of members and promise them a night of your time for their drive.',
  ],
  staffer: [() => 'Write your principal a one-page note on the file the papers are running, with one figure and one line they could say in public.'],
  senator: [
    () => 'Take a seat on a Senate committee study and read its witness list. A Senator who knows the file in committee is quoted when the bill comes over from the Commons.',
    () => 'Ask the committee chair for a day of hearings on a subject from your own region. The Senate is listened to when it does the slow work the Commons will not.',
  ],
  candidate: [() => 'Knock on doors in the polls you lost last time, and write down what you hear. A candidate who can quote the doorstep is taken seriously by the riding executive.'],
  lobbyist: [() => 'Book one meeting for a client with the minister\'s office that holds their file, and bring a one-page brief with a figure in it.'],
  union: [() => 'Take your members\' case to the minister who holds the labour file, in writing, with the number of jobs at stake in the first line.'],
  business: [() => 'Put your members\' case to the minister who holds your file, in writing, with one figure for jobs and one for investment.'],
  mla: [() => 'Write to the federal minister whose decision lands on your province, and copy the Premier\'s office.'],
  mayor: [() => 'Write to the federal minister whose money your town needs, and copy your member of Parliament.'],
};
const MEDIA_FILL = [
  'File at least one story this turn and request one interview from each side of the House; the piece with a named source and a figure is the one editors move to the front.',
  'Read the other papers\' front pages before you file. The story they all missed is usually the one sitting in a committee transcript.',
  'Call a member you have never quoted. People who have never been asked are often the ones who say something new.',
];
const HOUSE_FILL = [
  'The House sits next turn: prepare one sharp question for Question Period on the story leading the papers, and aim it at the minister who actually owns the file.',
  'The House is sitting next turn. A statement of under a minute on something from your own riding costs you nothing and puts your name in Hansard.',
  'With the House back, pick one file and become the member who knows it. Ask the Library for a note, then ask the minister something the note says the department cannot answer.',
];
const RECESS_FILL = [
  'The House is away: use the time for a town hall or an op-ed, and private messages to two people whose regard you need.',
  'With the House away, the riding is where regard is earned. Hold one public meeting, and write it up for the weekly yourself with a local name in the first line.',
  'A recess is when the Gallery is short of copy. Send one reporter a short statement with a figure in it; a quiet week is the easiest time to be printed.',
];
const OUTSIDE_FILL = [
  'Send a reporter a short statement with a figure in it; the Gallery prints people who make its job easy.',
  'Write to the minister who holds the file you care about, briefly, with one figure and one request.',
  'Go to one public event where people you need will be, and talk to two of them by name.',
];
const FORUM_FILL = [
  'Answer someone in the forums by name. People here remember who engaged with them, and regard is built one reply at a time.',
  'Pick one person whose regard you need and send a private message about their file, not yours. People remember who asked.',
  'Read the Commentariat before you write. The columnist who is hardest on you has usually named the argument you will have to answer.',
];
const FILLERS = new Set([...MEDIA_FILL, ...HOUSE_FILL, ...RECESS_FILL, ...OUTSIDE_FILL, ...FORUM_FILL]);
/** Whether the desk speaks this turn: when something pressing happened, otherwise every third turn. */
export function adviceDue(state, world, { S = situation(state, world) } = {}) {
  const last = Object.entries(state.wraps || {}).filter(([, w]) => w?.advice).map(([k]) => +k).sort((a, b) => b - a)[0] || 0;
  const pressing = (S.live || []).some((e) => e.kind === 'party' && e.week === S.wk) || S.docs.some((d) => landed(d) !== 'mid') || (state.player.meters?.stress || 0) >= 70 || S.reports.length > 0 || S.decided.length > 0 || (S.races.length > 0 && S.wk - last >= 3);
  return S.wk <= 2 || (pressing && S.wk - last >= 2) || S.wk - last >= 5;
}

// ------------------------------------------------------------------------------------------------ the riding paper
/** The riding paper's lead, filled out: the local story, the member's own week, the doorstep, the cost of money at home. */
export function composeLocal(state, world, { S = situation(state, world), lede = [], doorstep = null, k = 0, issueId = null, mine = null } = {}) {
  const p = state.player, pos = p.position || 'mp';
  const town = String(ridingOf(state, world)).split(/[—–-]/)[0].trim();
  const body = lede.filter(Boolean).map(String);
  const did = S.docs.slice(0, 3).map((d) => ({ press_release: 'put out a statement', qp_question: 'put a question to a minister in the House', so43: 'rose on a Standing Order 43 motion', maiden_speech: 'gave a maiden speech', debate_speech: 'spoke in debate', op_ed: 'wrote for the papers', town_hall: 'held a public meeting', pitch_letter: 'wrote to a minister on the riding\'s behalf', caucus_speech: null, caucus_submission: null, news_story: 'filed a story', column: 'wrote a column' }[d.kind])).filter(Boolean);
  const uniq = [...new Set(did)];
  const office = pk(['The office on the main street says the phone has not stopped.', 'Copies are available at the constituency office.', 'The riding association was told first, which it appreciated.'], town, S.wk);
  if (mine) {
    // a story about the member's own piece (mine: its kind): what the matter is, somebody in town with a view of it, and
    // how it came out
    const about = issueId ? background(S, world, issueId, hash(S.wk, k)) : null;
    const near = issueId ? pk((VOX[issueTopic(issueId)] || []).filter(([who]) => !/\b(?:in|near) [A-Z]|Commons|Parliament/.test(who)), town, S.wk, k) : null;
    if (about) body.push(about);
    if (near) body.push(`"${near[1].replace(/[.]$/, ',')}" said ${near[0]} in ${town}.`);
    const he = { f: 'She', m: 'He' }[p.gender] || sur(p.name);
    if (mine === 'town_hall') body.push('The meeting was open to anybody who wanted a chair.');
    else if (pos === 'mp' && mine === 'press_release') body.push(`${he} put out the statement with the House ${S.sitting ? 'sitting' : 'away'}. ${office}`);
    else if (pos === 'mp' && ['qp_question', 'so43', 'debate_speech'].includes(mine)) body.push('The words are in Hansard for anybody who wants to check them.');
  }
  if (pos !== 'media' && !mine) body.push(uniq.length ? `${p.name}, ${playerTag(state, world)}, ${uniq.length > 1 ? `${uniq.slice(0, -1).join(', ')} and ${uniq[uniq.length - 1]}` : uniq[0]} this week${S.sitting ? ', with the House sitting' : ', with the House away'}. ${office}` : S.live?.length ? `${p.name}, ${playerTag(state, world)}, put nothing on paper this week, but was not silent.` : `${p.name}, ${playerTag(state, world)}, made no public statement this week. ${S.sitting ? 'The House was sitting, and the office says the work was in committee rooms and corridors.' : 'The office says the time went to casework.'}`);
  if (pos !== 'media' && S.live?.length) { const lp = livePara(S, state, world, hash(town, S.wk)); if (lp) body.push(lp); }
  if (doorstep && !body.includes(doorstep)) body.push(`${pk(['On the doorsteps', 'At the coffee counter', 'Outside the post office'], town, S.wk, 1)}, the talk was plainer. ${doorstep}`);
  const e = S.econ;
  if (e?.prime != null) body.push(pk([`At the banks in ${town} the posted rates follow a prime of ${e.prime} per cent, and the manager of one branch says renewals are "the hardest conversations I have all week".`, `With the prime at ${e.prime} per cent${e.unemployment != null ? ` and unemployment nationally at ${e.unemployment}` : ''}, the merchants on the main street of ${town} are watching their own tills more closely than the news from Ottawa.`], town, S.wk, 2));
  if (S.campaign) body.push(`The election is ${num(Math.max(0, S.campaign.weeksLeft ?? 0))} weeks away. Lawn signs are up on the concession roads and the all-candidates meeting is being arranged.`);
  else if (S.races[0]) body.push(`Local ${S.races[0].nick} are choosing delegates for the leadership convention; ${S.races[0].cands[0].name} is said to have the most support in the riding association, though nobody will say so on the record.`);
  return body;
}
