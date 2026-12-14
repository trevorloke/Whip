// A position's own work, told (owner feedback 7 Dec: not an instant dice result). Each piece of work a provincial
// member, a mayor, a lobbyist, a labour leader or a business leader does comes back as a short account built from
// the state of the game: who was in the room, what was said, what moved and why. Pools are worked through with the
// no-repeat memory (lines.js), and the facts travel with the account so the game master can rewrite it online.
import { homeBase } from './home.js';
import { card, isActive } from './npc.js';
import { partyOf, partyIds } from './parties.js';
import { fresh, sceneFacts } from './lines.js';
import { ministersNow, leaderNow, pmNow, govParty } from './ministry.js';
import { lowerKeep, poss, seatsWord } from './util.js';

const LEG = {
  ON: ['Queen\'s Park', 'Toronto'], QC: ['the National Assembly', 'Quebec City'], NS: ['Province House', 'Halifax'], NB: ['the Legislative Assembly', 'Fredericton'], PE: ['Province House', 'Charlottetown'],
  NL: ['the Confederation Building', 'St. John\'s'], MB: ['the Legislature on Broadway', 'Winnipeg'], SK: ['the Legislature', 'Regina'], AB: ['the Legislature', 'Edmonton'], BC: ['the Legislature', 'Victoria'],
  YT: ['the Territorial Council', 'Whitehorse'], NT: ['the Territorial Council', 'Yellowknife'],
};
const COUNCIL = ['Councillor Hrynyshyn', 'Councillor Beaulieu', 'Councillor MacAskill', 'Councillor Petrenko', 'Councillor O\'Dell', 'the deputy mayor', 'Councillor Lachance', 'Councillor Whitcombe'];
const CLIENTS = ['a Montreal engineering firm', 'the pulp and paper producers', 'a grain-handling co-operative', 'the brewers', 'an Alberta gas pipeline', 'the generic drug makers', 'a shipyard on the Saint John River', 'the cable television operators', 'a trucking association', 'the life insurers'];
const EMPLOYERS = ['the mill', 'the smelter', 'the assembly plant', 'the school board', 'the grain handlers', 'the hospital board', 'the transit commission', 'the shipyard'];
// what a mayor cuts a ribbon on: a thing the town built, never an issue of the day (the issue is what people talked about)
const RIBBONS = ['the new wing of the arena', 'the seniors\' residence on Water Street', 'the new fire hall', 'the bridge deck over the river', 'the library branch in the east end', 'the curling rink\'s new ice plant', 'the sewage lagoon on the town line', 'the community centre in the old school', 'the industrial park\'s first lot', 'the bandshell in the park', 'the waterfront walk', 'the new public works garage'];
// how the topic of the day is told when the work itself is about something else (a ribbon, a dinner, a field school)
const TALK = [
  (t) => `the talk was all ${t}`, (t) => `everyone there wanted to talk about ${t}`, (t) => `${t} came up before the coffee did`, (t) => `half the conversations in the room were about ${t}`,
  (t) => `somebody raised ${t}, and after that nobody talked of much else`, (t) => `what people wanted to know about was ${t}`, (t) => `the questions afterwards were all on ${t}`, (t) => `you were asked about ${t} four times before you got to the car`,
];
// work whose own object is fixed (the ribbon, the dinner, the endorsement): a typed topic is what the room talked about
const TALK_IDS = new Set(['mayor_ribbon', 'biz_dinner', 'union_endorse', 'lob_reception', 'mla_organise', 'org_field', 'org_recruit', 'org_list', 'org_members', 'org_nomination', 'org_bymachine', 'org_delegates', 'cand_team', 'cand_chest', 'cand_captains', 'cand_members', 'cand_casework', 'cand_byhelp', 'staff_leak', 'union_clc', 'biz_board', 'mayor_budget']);
// the federal file a topic belongs to (the portfolio word a minister must hold, as lobby.js fitsFile matches c.word)
const FILE_WORDS = [
  [/restraint|deficit|budget|prime rate|bank rate/i, ['Finance']],
  [/oil|gas\b|energy|petro|pipeline|wellhead|excise|18-cent|self-sufficien/i, ['Energy']],
  [/fish|groundfish|quota|cod\b/i, ['Fisheries']],
  [/farm|grain|wheat|crow|feed|freight/i, ['Agriculture', 'Wheat Board']],
  [/acid rain|environment|pollution|effluent/i, ['Environment']],
  [/strike|wage|labour|union|contract|back-to-work|bargain/i, ['Labour']],
  [/job|unemploy|immigra|refugee|boat people|training/i, ['Employment and Immigration']],
  [/medicare|health|hospital|extra billing|pension|welfare/i, ['Health and Welfare']],
  [/auto|tariff|import|industry|plant|factory|machinery|trade|export/i, ['Industry, Trade', 'International Trade']],
  [/rail|transport|airport|harbour|port\b|truck|highway/i, ['Transport']],
  [/housing|rental|sewer|sewage|waterworks|water main|arena|bridge|road|fire hall|library|community centre|municipal|grant/i, ['Housing', 'Public Works', 'Regional Economic Expansion', 'Urban Affairs']],
  [/cable|television|broadcast|communications|radio/i, ['Communications']],
  [/constitution|referendum|federal-provincial|quebec|alienation|equalization/i, ['Federal-Provincial', 'Justice']],
  [/defence|cruise|missile|base\b/i, ['National Defence']],
  [/embassy|jerusalem|foreign|external/i, ['External Affairs', 'Secretary of State for External']],
  [/interest|inflation|deficit|budget|tax|mortgage|bank|dollar|recession|restraint|prime rate/i, ['Finance']],
];
const fileWordsOf = (t) => (FILE_WORDS.find(([re]) => re.test(String(t || ''))) || [null, null])[1];
// the minister whose portfolio holds the topic's file, else one for the line of work, else anyone at the table
function fileMinister(state, rng, mins, topic, fallback = []) {
  const holds = (words) => (words ? mins.filter((m) => (m.portfolios || [m.title]).some((x) => words.some((w) => String(x).includes(w)))) : []);
  const by = holds(fileWordsOf(topic));
  const titled = (m, words) => ({ ...m, title: (m.portfolios || [m.title]).find((x) => words.some((w) => String(x).includes(w))) || m.title });
  if (by.length) return titled(by[0], fileWordsOf(topic));
  const fb = holds(fallback);
  if (fb.length) return titled(fb[0], fallback);
  return mins.length ? fresh(state, rng, 'work.min', mins) : null;
}
const MIN_FOR = { mayor_ottawa: ['Public Works', 'Housing', 'Regional Economic Expansion'], mla_file: ['Federal-Provincial', 'Finance'], union_rally: ['Labour'], union_bargain: ['Labour'], biz_minister: ['Industry, Trade'], biz_chamber: ['Finance'], lob_brief: ['Industry, Trade'], lob_client: ['Industry, Trade'], lob_reception: ['Industry, Trade'] };
const num = (k) => Number(k).toLocaleString('en-CA');
const OUT = {
  strong: ['It could not have gone better', 'The room was yours', 'It went the way you would have scripted it', 'You got more than you came for', 'People will be told about it by those who were there', 'You left with everything you had asked for and a thing you had not', 'It was one of the good days', 'Nobody who was there will need reminding who you are', 'It worked, and it was seen to work', 'You would not change a minute of it', 'The telephone started ringing before you were back at your desk', 'It did more than you had planned for', 'A good day, and you knew it at the time', 'You will be asked back'],
  fine: ['It did what it had to', 'A workmanlike day', 'It went well enough', 'Nothing spectacular, nothing wasted', 'It was a day\'s work and it will stand', 'No one will write about it and no one will complain of it', 'You got most of it', 'It moved the thing an inch, which is how things move', 'Solid, and soon forgotten'],
  rough: ['It went badly', 'The day got away from you', 'It did you no good', 'It cost more than it earned', 'You would like that one back', 'It was the wrong day for it', 'Nothing came of it but the bill', 'You were heard politely and that was all', 'It will have to be done again, and better'],
};
const BECAUSE = {
  strong: ['because you had done the reading and it showed', 'because the people who mattered were in the room', 'because you asked for one thing and not five', 'because the timing was right', 'because you had the number nobody else had brought', 'because you listened first', 'because you knew the names of the people who do the work', 'because you left them an easy way to say yes'],
  fine: ['because you turned up prepared', 'because nobody had a reason to say no', 'because it was your turn and you took it', 'because the groundwork had been laid weeks ago', 'because you kept it short', 'because the people there already half agreed'],
  rough: ['because the other side had been there first', 'because the room had already made up its mind', 'because the week\'s news crowded it out', 'because you asked for too much at once', 'because the one person who mattered sent a deputy', 'because you were tired and it showed', 'because the figures you brought were a month old', 'because somebody had a grievance and the floor'],
};
const WORDS = { local: 'your standing at home', profile: 'your profile', press: 'your name with the press', caucus: 'your standing with the federal caucus', partyBase: 'your standing in the party', association: 'the riding association', 'money.personal': 'your own account', 'money.riding': 'the riding account', donors: 'the donor list', 'groups.business': 'business', 'groups.labour': 'labour' };
const PATRON_WORDS = { council: 'council', legislature: 'the legislature', members: 'the members', board: 'the board', principal: 'your principal', director: 'the national director', clients: 'your clients', editor: 'your editor', readers: 'your readers' };
const fxWord = (e) => { if (e.label) return `${e.label} ${e.amount >= 0 ? '+' : ''}${e.amount}`; const w = WORDS[e.path] || (/^patron\./.test(e.path) ? `the confidence of ${PATRON_WORDS[e.path.slice(7)] || e.path.slice(7)}` : null) || (/^prov\./.test(e.path) ? 'your standing in the province' : lowerKeep(String(e.path).replace(/^groups\./, '').replace(/_/g, ' '))); return /^money/.test(e.path) ? `${w} ${e.amount >= 0 ? 'up' : 'down'} $${Math.abs(Math.round(e.amount)).toLocaleString('en-CA')}` : `${w} ${e.amount >= 0 ? '+' : ''}${e.amount}`; };

// More ways each piece of work is told (c: the names and figures of the account).
const MORE = {
  mla_file: {
    who: [(c) => `A day in a hotel conference room in ${c.capital} with officials from both governments${c.on ? ` on ${c.on}` : ''}: flip charts, a federal assistant deputy minister, and you at the end of the table.`, (c) => `You went down to Ottawa yourself for ${c.on || 'the shared file'}, and waited an hour outside the office of ${c.minName} with a briefcase on your knee.`],
    said: [() => 'Ottawa\'s people spoke of national standards and the province\'s of jurisdiction. You asked each of them what a town of four thousand would actually get.', (c) => `The federal side had ${c.figure} on its mind and little else. You gave them a way to say yes that cost nothing this fiscal year.`],
  },
  mla_organise: {
    who: [(c) => `Saturday morning in a committee room above the hardware store: ${c.president}, your provincial sign crew and ${c.n / 10} federal members who had not met each other.`, (c) => `You lent the federal association your provincial lists for an evening of telephone calls; ${c.president} brought the coffee and the scripts.`],
    said: [() => 'Half the names on the federal list had moved or died. By ten o\'clock there was a clean one, and three new poll captains.', () => 'Your people know every lane in the riding and the federal people know every donor. You spent the evening making them trade.'],
  },
  lob_client: {
    who: [(c) => `${cap1(c.client)} sent three people to your office${c.on ? ` about ${c.on}` : ''}: the president, who talked, a comptroller, who did not, and a nephew.`, (c) => `You met ${c.client} in a hotel suite off Sparks Street${c.on ? ` on ${c.on}` : ''}; they had already seen two other firms and said so.`],
    said: [() => 'You drew them a map of the department on a napkin: who drafts, who signs, and who merely attends.', () => 'They wanted to hire a friend of the minister. You explained that what they needed was someone the officials would telephone back.'],
  },
  lob_brief: {
    who: [(c) => `You took the brief${c.on ? ` on ${c.on}` : ''} to the department itself: an assistant deputy minister, two directors, and a room with no windows on the eleventh floor.`, (c) => `Breakfast at the Château with the executive assistant to ${c.minName}${c.on ? `, about ${c.on}` : ''}; he read the summary before the eggs came and the appendix after.`],
    said: [() => 'You asked for nothing. You showed them what the regulation would do to one plant, with the payroll attached.', () => 'They asked for it in French as well by Friday. That is a department deciding to take a brief seriously.'],
  },
  lob_reception: {
    who: [(c) => `A buffet in the Railway Committee Room${c.on ? ` for ${c.on}` : ''}: ${c.n / 10 + 15} acceptances, ${c.mps[0] || 'a member'} at the door early and the Gallery at the bar.`, (c) => `You hosted at the Rideau Club${c.on ? ` on ${c.on}` : ''}. ${c.mps[0] || 'One member'} brought ${c.mps[1] || 'another'}, which doubled the value of the evening.`],
    said: [() => 'The client\'s president made a short speech, and you had made him cut it by half beforehand.', (c) => `Two assistants from ${c.minShort === 'the minister' ? 'the minister\'s' : `${c.minShort}'s`} office stayed until the end. You remembered their names and their departments.`],
  },
  biz_minister: {
    who: [(c) => `Twenty-five minutes with ${c.minName}${c.on ? ` on ${c.on}` : ''}, in the minister's Centre Block office, with a division bell expected and a secretary watching the clock.`, (c) => `${c.minName} came to your boardroom rather than the reverse${c.on ? `, to talk about ${c.on}` : ''}, which told the staff what the meeting was worth.`],
    said: [(c) => `You did not complain about ${c.figure}. You said what you would build if it came down, and where.`, (c) => `${cap1(c.minShort)} asked how many jobs. You gave the number you could defend, not the larger one.`],
  },
};
const cap1 = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
// ------------------------------------------------------------------------------------------------ the air of the week
// What was in the air that day: one sentence from the game as it stands (last week's headline, the poll, the count
// of the House, a race, a name), a different kind each time. Shared by position work and Gallery coverage.
const ASIDE = [
  (c) => (c.F.heads.length ? `Everyone in the room had read "${c.F.heads[c.rng.int(0, c.F.heads.length - 1)].headline}" over breakfast, and it showed.` : null),
  (c) => { if (c.F.heads.length < 2) return null; const o = c.F.heads[c.rng.int(0, c.F.heads.length - 1)].outlet; return `${/^(The|Le|La|L')\b/.test(o) ? o : `The ${o}`} was folded on more than one chair, open at the front page.`; },
  (c) => (c.F.poll ? `The ${c.F.poll.pollster} was two days old: the government at ${c.F.poll.gov}${c.F.poll.lead !== c.F.gov ? `, and behind by ${c.F.poll.gap}` : `, and ahead by ${c.F.poll.gap}`}. People pretended not to have seen it.` : null),
  (c) => (c.F.minority ? `With the government ${c.F.short} short of a majority, everybody in Ottawa counts, and you could watch them doing it.` : `With ${c.F.govSeats} government seats in a House of ${c.F.total}, nobody in the room expected an election, and it made them patient.`),
  (c) => (c.F.div ? `The division of a few days before, ${c.F.div.yeas} to ${c.F.div.nays}, was still being argued over in the corridor.` : null),
  (c) => (c.F.race ? `The leadership race was in every second sentence, whatever the subject on the paper.` : null),
  (c) => `It was ${c.month}, and ${MONTH_AIR[c.month] || 'the weather was the first thing anyone mentioned'}.`,
  (c) => `The talk before it started was of ${c.figure}.`,
  (c) => (c.mps[0] ? `${c.mps[0]} was seen in the doorway for a moment and did not come in.` : null),
  (c) => (c.mps[1] ? `Someone said ${c.mps[1]} had been asking about the same thing that morning.` : null),
  (c) => (c.F.dollar != null ? `The dollar had closed at ${c.F.dollar} cents American the night before, which somebody mentioned and nobody could do anything about.` : null),
  (c) => (c.F.prime != null ? `The banks had prime at ${c.F.prime} per cent that week. It sat in the room like an extra guest.` : null),
  (c) => (c.F.weeksIn > 3 ? `The government was in its ${ordinalWord(c.F.weeksIn)} week, old enough to be blamed and young enough to be surprised by it.` : null),
  (c) => (c.F.oilWorld != null ? `Oil was at $${c.F.oilWorld} a barrel on the world market, and that number found its way into the conversation as it does into every conversation.` : null),
];
const MONTH_AIR = { January: 'the cold kept everyone\'s coat on for the first ten minutes', February: 'the snow outside was up to the window sills', March: 'the streets were all slush and sand', April: 'the ice had just gone out of the river', May: 'the tulips were out and nobody had time to look at them', June: 'the windows were open for the first time since the fall', July: 'the heat had emptied half the offices in town', August: 'the town was half asleep in the heat', September: 'everyone was back from the lake and behind in their work', October: 'the leaves were down and the light went early', November: 'the first snow had come and not stayed', December: 'the Christmas parties had started and nobody admitted it' };
const DETAIL = {
  hill: ['It started twenty minutes late, as everything on the Hill does.', 'The coffee came in a silver urn and was cold by the second cup.', 'A division bell rang halfway through and two of the people you needed left to vote.', 'Somebody\'s assistant took notes in shorthand throughout.', 'The room was on the fourth floor of the West Block, where the radiators knock.', 'There were carbon copies for everyone and not enough chairs.', 'A messenger came in twice with telexes for people more important than you.', 'You could hear a typewriter through the wall the whole time.', 'The commissionaire at the door knew your name, which was a small encouragement.', 'It was over in time for the six o\'clock flight, which is how meetings in this city are measured.', 'The windows looked onto the river and nobody looked out of them.', 'An assistant waited in the corridor the whole time with a file nobody asked for.', 'Lunch was a sandwich at the desk, as it usually is.', 'The elevator in the Confederation Building was out again, and everyone arrived a little short of breath.'],
  capital: ['The session bells were going in the corridor.', 'It was held in a committee room with portraits of dead premiers on three walls.', 'The legislative press gallery sent one man, who left early.', 'The clerk kept the time on a pocket watch.', 'Coffee was a dime in the basement cafeteria and you bought the round.', 'The radiators were on full and the windows painted shut.', 'A page brought water and stayed to listen.', 'It was over before the dinner adjournment.'],
  town: ['The hall smelled of floor wax and coffee.', 'Somebody had put out the good chairs.', 'The Legion had lent its flag for the occasion.', 'The weekly sent its one reporter, who is also its photographer.', 'It was held in the church basement because the hall was booked for bingo.', 'Half the room had come straight from work and it showed in their boots.', 'The sound system gave out twice and nobody minded.', 'There were sandwiches afterwards, made by the same four women who always make them.', 'The clock in the hall is ten minutes fast and the meeting ran by it.', 'Outside, the cars were parked on both sides of the road as far as the feed store.'],
  gallery: ['You were in the second row of the Gallery, behind the wire services.', 'The Gallery clock was wrong again and everyone filed by their own watches.', 'Three of your competitors were there; two of them left before the end.', 'You wrote it up in the Hot Room with a telephone under your chin.', 'The CP man had the best seat and the worst handwriting.', 'A television crew blocked the door for the first ten minutes.', 'Your editor telephoned twice to ask how long it would run.', 'Someone from a minister\'s office hovered near the press table, counting who had come.', 'You had the transcript by five and did not need it.', 'The bar at the Press Club was already full when you got there with your notes.'],
};
const ordinalWord = (n) => { const k = Number(n) || 0, t = k % 100; return `${k}${t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][Math.min(k % 10, 4) % 4] || 'th'}`; };
/** One sentence of the week's air and one of the room, each a different kind from last time (either may be empty). */
export function weekColour(state, rng, F, { place = 'hill', figure = '', mps = [] } = {}) {
  const c = { F, rng, figure, mps, month: F.month };
  let aside = '';
  for (let i = 0; i < 5 && !aside; i++) aside = fresh(state, rng, 'told.aside', ASIDE)(c) || '';
  const detail = place === 'none' ? '' : fresh(state, rng, `told.detail.${place}`, DETAIL[place] || DETAIL.hill);
  // not every account carries both: a long one is trimmed to the air or the room
  const both = rng.chance(0.45);
  return { aside: both || rng.chance(0.55) ? aside : '', detail: both || !aside ? detail : rng.chance(0.5) ? detail : '' };
}
/**
 * The account of one piece of position work. @returns {{text, facts}}
 * @param {object} W the POSITION_WORK entry; band 'strong'|'fine'|'rough'; fx the effects applied
 */
export function workNarration(state, world, W, band, rng, { fx = [], topic = '', client: clientGiven = null, cand = null, option = null } = {}) {
  const p = state.player;
  const F = sceneFacts(state, world);
  const nm = (id) => (id === p.id ? p.name : card(state, world, id)?.name || null);
  // the riding, or (with none chosen) home: an MLA's legislature and a mayor's town are home's, never Ottawa's
  const HB = homeBase(state, world), R = HB.riding;
  const civic = ['mla', 'mayor'].includes(p.position) && p.present?.prov ? p.present : null;
  const prov = civic?.prov || HB.prov || 'ON';
  const [leg, capital] = LEG[prov] || LEG.ON;
  const town = p.position === 'mayor' && civic?.place ? civic.place : R ? String(R.name).split(/[—–-]/)[0].trim() : HB.town || 'the town';
  const gov = govParty(state);
  const mins = ministersNow(state, world).filter((m) => m.title !== 'Prime Minister' && m.npcId !== p.id);
  // a lobbyist's client on the books (the one just signed, else the first active one); a firm's trade file
  const lobClient = /^lob_/.test(W.id) ? (p.office?.book?.clients || []).find((x) => x.status === 'active' && (!clientGiven || x.name === clientGiven)) : null;
  const minTopic = W.topicAuto || (W.id === 'biz_minister' ? p.files?.trade?.title || '' : '') || topic || '';
  // the minister is the one whose portfolio holds the topic's file (as lobby.js fitsFile), else the work's own file
  const min = fileMinister(state, rng, mins, minTopic, [...(lobClient?.word ? [lobClient.word] : []), ...(MIN_FOR[W.id] || [])]);
  const minName = min ? `${min.name}, the ${min.title}` : 'the minister';
  const surOf = (nm0) => { const t = String(nm0).trim().split(/\s+/); return t.length > 2 && /^(de|du|des|la|le|van|von|st\.?|ste\.?)$/i.test(t[t.length - 2]) ? t.slice(-2).join(' ') : t[t.length - 1]; };
  const minShort = min ? surOf(min.name) : 'the minister';
  const leader = nm(leaderNow(state, p.party)) || 'the leader';
  const pm = nm(pmNow(state)) || 'the Prime Minister';
  const sitting = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== p.id && isActive(state, world, id));
  const mps = rng.shuffle(sitting).slice(0, 3).map(nm).filter(Boolean);
  const own = rng.shuffle(sitting.filter((id) => partyOf(state, world, id) === p.party)).slice(0, 2).map(nm).filter(Boolean);
  const figure = fresh(state, rng, 'work.figure', [`inflation at ${F.pi} per cent`, `the bank rate at ${F.bank} per cent`, `unemployment at ${F.u} per cent`, F.minority ? `a government ${F.short} votes short of a majority` : `a government with ${seatsWord(F.govSeats)}`, F.poll ? `the ${F.poll.pollster} that has the government at ${F.poll.gov}` : `a House of ${F.total} with no party sure of it`]);
  // the work's own object (the by-law, the bill, the grant, the trade file) is what it is on; a typed topic beside it,
  // or on work whose object is fixed (a ribbon is cut on a building, a dinner sells tables), is what the room talked of
  const objectOn = W.topicAuto ? lowerKeep(W.topicAuto) : null;
  const topicOn = topic && topic !== W.topicAuto ? lowerKeep(topic) : null;
  const talkOnly = TALK_IDS.has(W.id) || !!(objectOn && topicOn);
  const on = objectOn || (talkOnly ? null : topicOn);
  const n = (band === 'rough' ? rng.int(3, 9) : rng.int(12, 40)) * 10;
  const president = nm(p.association?.presidentNpcId) || 'the association president';
  const editor = nm(p.people?.local_editor) || 'the editor of the weekly';
  const client = clientGiven || lobClient?.name || fresh(state, rng, 'work.client', CLIENTS);
  // the builder's answers (posfiles.workProfile): the union's employer, the company, the staffer's principal
  const work = p.work || {};
  const employer = (W.local && (p.files?.locals || []).find((l) => l.id === W.local)?.employer) || (work.employer && p.position === 'union' ? work.employer : null) || fresh(state, rng, 'work.employer', EMPLOYERS);
  const company = work.company && p.position === 'business' ? work.company : 'the company';
  const prin = nm(work.principalNpcId) || 'your principal';
  const govAdj = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' }[gov] || gov;
  const others = partyIds(state, { includeOther: false }).filter((k) => k !== p.party);
  const PROV_MIN = { Finance: 'the provincial Treasurer', Energy: 'the provincial Minister of Energy', Agriculture: 'the Minister of Agriculture', Environment: 'the Minister of the Environment', Labour: 'the Minister of Labour', 'Employment and Immigration': 'the Minister of Labour', 'Health and Welfare': 'the Minister of Health', 'Industry, Trade': 'the Minister of Industry', Transport: 'the Minister of Transportation', Housing: 'the Minister of Housing', Fisheries: 'the Minister of Fisheries', Communications: 'the provincial Minister of Communications', 'Federal-Provincial': 'the Minister of Intergovernmental Affairs', 'National Defence': 'the Premier', 'External Affairs': 'the Premier' };
  const provMin = PROV_MIN[(fileWordsOf(topic) || [])[0]] || 'the provincial Treasurer';
  // the mayor's own council by name (posfiles.js), two different members
  const councilNames = (p.files?.council?.members || []).map((m) => `Councillor ${String(m.name).split(/\s+/).slice(-1)[0]}`);
  const CPOOL = councilNames.length >= 2 ? councilNames : COUNCIL;
  const c1 = fresh(state, rng, 'work.c1', CPOOL);
  const c2 = fresh(state, rng, 'work.c2', CPOOL.filter((x) => x !== c1));
  const venue = option === 'gate' ? `the gate at ${employer}` : `the steps of ${leg}`;
  const fr = p.files?.fundraising || null;
  const pName = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' }[fr?.party || p.party] || 'party';
  const grant = p.files?.grant;
  const obj = grant && grant.stage === 4 && rng.chance(0.4) ? grant.project : fresh(state, rng, 'work.ribbon', RIBBONS);
  let who = '', said = '', optSaid = false;
  // the scene and the exchange are gathered as pools and drawn after, together with the MORE pools
  const pools = {};
  const pick = (key, pool) => { if (key === 'who' || key === 'said') { pools[key] = pool; return pool[0]; } return fresh(state, rng, `work.${W.id}.${key}`, pool); };
  switch (W.id) {
    case 'mla_question':
      who = pick('who', [
        `At ${leg} you rose in question period and put it to ${provMin}${on ? ` on ${on}` : ''}; the press gallery in ${capital} had four reporters in it.`,
        `You had the second question of the day at ${leg}${on ? `, on ${on}` : ''}, and the Premier chose to answer it in person.`,
        `Your question at ${leg}${on ? ` on ${on}` : ''} came late in the hour, with the galleries thinning and the Clerk watching the clock.`,
        `The Speaker at ${leg} recognized you third${on ? `, on ${on}` : ''}. ${cap1(provMin)} was away, and the question went to a junior minister who had not expected one.`,
        `You gave notice of your question at ${leg} the day before${on ? ` (${on})` : ''}, so the government had its answer typed, and you had your supplementary ready for exactly that answer.`,
        `Question period in ${capital} opened with yours${on ? `, on ${on}` : ''}; your House leader had traded two places to get it to the top of the list.`,
        `Halfway through the oral questions at ${leg} you caught the Speaker's eye${on ? ` and put ${on} to ${provMin}` : ` and put your question to ${provMin}`}.`,
        `The government benches at ${leg} were full for once when you stood${on ? ` on ${on}` : ''}; somebody had told them it was coming.`,
        `Your caucus gave you the lead question at ${leg}${on ? `, on ${on},` : ''} because the leader had a cold and the House leader had a grudge against ${provMin}.`,
        `Late on a Thursday at ${leg} you got the last question of the week${on ? `, on ${on}` : ''}, and the press gallery in ${capital} stayed in its seats for it.`,
        `In the members' lobby at ${leg}, ten minutes before the bells, you were still cutting your question${on ? ` on ${on}` : ''} down to forty words.`,
        `${cap1(provMin)} saw you rise at ${leg}${on ? ` on ${on}` : ''} and reached for the binder before you had said a word.`,
      ]);
      said = pick('said', option === 'local' ? [
        `You read a constituent's letter into the record, with her name and her permission, and asked the government to answer her rather than you.`,
        `You named the street, the family and the date the cheque stopped. ${cap1(provMin)} promised to look into it before you sat down.`,
        `It was one family's case and you made it everybody's: what happens to the next one who writes in.`,
      ] : option === 'ottawa' ? [
        `The answer blamed Ottawa. Your supplementary asked which minister in Ottawa the Premier had actually telephoned.`,
        `You tied it to ${figure} and asked what the province means to do while Ottawa makes up its mind.`,
        `You asked what Ottawa owes the province on it, and the government had to choose between agreeing with you and defending the federal side.`,
      ] : [
        `You asked how many families in the province renew a mortgage this year, and whether anyone at the cabinet table knew the number. Nobody did.`,
        `The minister read from a note. You asked the same question again without the adjectives, and the galleries noticed that the second answer was shorter.`,
        `You tied it to ${figure} and asked what ${provMin} meant to do about it before the House rose.`,
      ]);
      optSaid = true;
      break;
    case 'mla_file':
      who = pick('who', [`You carried ${on || 'the cost-sharing file'} between ${capital} and Ottawa: two days of meetings, the second in the office of ${minName}.`, `The federal-provincial officials met in ${capital} on ${on || 'the shared-cost programs'}; you were the only elected person who stayed for all of it.`, `${minName} was in ${capital}, and you had forty minutes with the federal side on ${on || 'the file Ottawa and the province share'}.`]);
      said = pick('said', [`${poss(minShort)} people wanted to know what the province would accept; you told them, and told them what it would not.`, `The argument was over who pays, as it always is. You had the province's numbers in your head and the federal ones in your briefcase.`, `You left a two-page note with the federal office. A member of the federal caucus, ${own[0] || 'a friend of yours'}, asked for a copy.`]);
      break;
    case 'mla_organise':
      who = pick('who', [`You put your provincial poll captains to work for the federal riding: ${president} chaired, and ${n / 10} of your people came out on a weeknight.`, `Your machine met the federal association's in the same church hall; ${president} had the membership lists and you had the people who knock on doors.`]);
      said = pick('said', [`The talk was of ${figure} and what it does on the doorstep. By the end there was a canvass schedule with names beside the polls.`, `${president} wanted volunteers; you wanted to know who the federal candidate will be. Each of you got half an answer.`]);
      break;
    case 'mayor_council':
      who = pick('who', [
        `Council sat until past eleven on ${on || 'the contested by-law'}; ${c1} led the opposition and ${c2} would not say which way the vote would go.`,
        `You chaired a full council on ${on || 'the zoning by-law'}, with ${n / 10} ratepayers in the public seats and ${editor} taking notes at the press table.`,
        `${cap1(on ? (/by-law$/i.test(on) ? on : `the by-law on ${on}`) : 'the downtown parking levy by-law')} came back to council; ${c1} moved to defer it and ${c2} seconded before you could look up.`,
        `A special meeting of council on ${on || 'the budget shortfall'}, called for seven and started at half past, with the treasurer's report on every desk.`,
      ]);
      said = pick('said', option === 'count' ? [
        `You had seen the undecided councillors one at a time over the week, ${c2} last of all, and you knew the count before you called it.`,
        `Two telephone calls on Sunday and a coffee with ${c2} on Monday: by the meeting you were counting votes, not hoping for them.`,
      ] : option === 'amend' ? [
        `You took the amendment from the floor rather than fight it. The by-law is weaker, and it has the votes.`,
        `${c1} moved to water it down and you accepted, which surprised the mover more than anyone.`,
      ] : [
        `You let everyone speak once and nobody twice, then called the question.`,
        `You left the chair to speak, which a mayor does once a year, and took four minutes. Then you called the question.`,
        `It turned on what the town can afford with ${figure}; you had the treasurer's figures, used them, and called the vote.`,
      ]);
      optSaid = true;
      break;
    case 'mayor_ottawa':
      who = pick('who', option === 'mp' ? [
        `You went through the local member, who carried ${on || 'the application'} into the office of ${minName} and telephoned you from the corridor afterwards.`,
        `The member for the riding took ${on || 'the town\'s file'} to ${minName} in person; you sent the engineering report ahead in a courier envelope.`,
      ] : option === 'public' ? [
        `You took ${on || 'the grant'} to the papers before you took it to Ottawa: a press conference on the City Hall steps, then a call to the office of ${minName}.`,
        `The open letter to ${minName} on ${on || 'the grant'} ran on the front page of the weekly; the telephone call from Ottawa came the same afternoon.`,
      ] : [
        `You took a delegation from ${town} to Ottawa for ${on || 'the arena and the sewer'}: the deputy mayor, the clerk and two councillors, in the office of ${minName}.`,
        `${minName} gave the delegation from ${town} half an hour${on ? ` on ${on}` : ''}; the deputy minister sat in and said nothing.`,
        `You flew to Ottawa on the early flight for ${on || 'the waterworks grant'} and saw ${minName} at four, after the House rose.`,
        `The meeting with ${minName}${on ? ` on ${on}` : ''} was moved twice and held in the end in a corridor of the Confederation Building, standing up.`,
      ]);
      said = pick('said', [
        `You asked for one thing, with a figure and a date. ${minShort} asked what the province had put in.`,
        `${minShort} talked about restraint and ${figure}. You talked about a town that has waited six years, and left the engineering report on the desk.`,
        `The meeting ran over. On the way out the executive assistant asked for your direct line, which is how these things begin.`,
        `You had brought photographs. ${minShort} looked at every one of them, which ministers do not always do.`,
        `The department's man said the program was oversubscribed. You asked who had subscribed, and whether any of them had waited as long as ${town}.`,
      ]);
      break;
    case 'mayor_ribbon':
      who = pick('who', [
        `You opened ${obj} with a pair of borrowed scissors; ${n} people came, and ${editor} sent the photographer.`,
        `A ribbon, a platform party and a high-school band for ${obj}: ${n} on the sidewalk and the weekly's camera at the front.`,
        `The ceremony for ${obj} was at noon in a hard wind; ${n} people stood through it, and the Legion colour party did not move.`,
        `You cut the ribbon on ${obj} with the oldest resident holding the other end, and ${editor} got the picture the paper will run.`,
        `The contractor's foreman handed you the scissors at ${obj} and asked you to be quick, because his men were on the clock.`,
        `Saturday morning, ${obj}: coffee in paper cups, ${n} townspeople and a minister of the gospel to bless it.`,
        `The school choir sang before you opened ${obj}, and sang again after, which was longer than the speeches.`,
        `It rained on the opening of ${obj}, so the platform party stood under the eaves and ${n} people stood in the wet to watch.`,
        `You opened ${obj} three weeks late and four per cent over budget, and said so first, before anyone else could.`,
        `${cap1(c1)} and ${c2} both turned up for the opening of ${obj}, which they had voted against, and stood in the front row.`,
        `The plaque on ${obj} had your name on it and the date wrong; the clerk had a new one ordered before the band finished.`,
        `The children from the nearest school were let out to see ${obj} opened, and ${n} parents came with them.`,
      ]);
      said = pick('said', option === 'announce' ? [
        `You used the platform to announce the next project, with the date council will see it, and the weekly led with that instead of the ribbon.`,
        `The news was in the last paragraph of your remarks: the next phase is funded. The applause came a beat late, which is how you know it registered.`,
      ] : [
        `You kept it to four minutes and thanked the people who did the work by name.`,
        `Somebody in the crowd asked about taxes. You answered that one too.`,
        `The band played longer than you spoke, which is the right proportion.`,
        `You named the foreman, the fund-raising committee and the woman who made the sandwiches.`,
        `A man asked when the road would be done. You gave him the month, and wrote it on your hand where he could see.`,
      ]);
      optSaid = true;
      break;
    case 'lob_client':
      who = pick('who', [`You pitched ${client} over lunch at the Château Laurier${on ? ` on ${on}` : ''}: their vice-president for government affairs and a lawyer who wrote everything down.`, `${client.charAt(0).toUpperCase()}${client.slice(1)} came to your office on Sparks Street wanting to know who in Ottawa decides${on ? ` ${on}` : ' their file'}, and what it costs to be heard.`]);
      said = pick('said', [`They wanted a meeting with ${minName}. You told them what a meeting is worth without a brief, and what a brief is worth without a number in it.`, `You walked them through the ${govAdj} caucus: who cares about their file, who can be reached, and who will never return the call.`, `They asked what you could promise. You said access and an honest read, never an outcome.`]);
      break;
    case 'lob_brief':
      who = pick('who', [`Twenty minutes in the office of ${minName} with the executive assistant, who took the brief${on ? ` on ${on}` : ''} and read the first page while you watched.`, `You briefed the staff of ${minName}${on ? ` on ${on}` : ''} in a boardroom in the Confederation Building: the executive assistant, a policy adviser and a departmental official.`]);
      said = pick('said', [`The assistant asked who else supports it. You had three names and one of them was a ${govAdj} member.`, `They wanted to know what it costs the Treasury. You had the figure, and against ${figure} it looked small.`, `The official raised the objection the department always raises. You had brought the answer in writing.`]);
      break;
    case 'lob_reception':
      who = pick('who', [`Your reception in the Parliamentary Restaurant's private room drew ${n / 10 + 20} people${on ? ` for ${on}` : ''}: ${mps.slice(0, 2).join(' and ') || 'members of every party'} among them.`, `The bar was open from six. ${mps[0] || 'A member'} came early, ${mps[1] || 'another'} stayed late, and three ministers' assistants worked the room${on ? ` on ${on}` : ''}.`]);
      said = pick('said', [`You did not make a speech. You made nine introductions, and the client met the two people who matter.`, `The talk at the bar was all ${figure}. Yours, quietly, was about who sits on the committee that will see the bill.`, `${mps[2] || 'One member'} asked what you wanted. You said nothing tonight, and meant it.`]);
      break;
    case 'union_bargain':
      who = pick('who', [
        `You led the bargaining with ${employer}${on ? ` on ${on}` : ''}: eleven hours across a table with a conciliator in the next room.`,
        `The committee met ${poss(employer)} lawyers at the Holiday Inn${on ? ` over ${on}` : ''}; you spoke for ${num(n * 6)} members and they knew it.`,
        `Talks with ${employer} resumed at the hotel at nine${on ? ` on ${on}` : ''} and broke off at two in the morning, with the conciliator carrying notes between floors.`,
        `You met the bargaining committee in the union hall at seven, then ${poss(employer)} people at ten${on ? `, on ${on}` : ''}.`,
      ]);
      said = pick('said', option === 'strike' ? [
        `You told ${employer} the pickets would be at the gate at midnight, and they were.`,
        `The strike call went out to the stewards by telephone before the evening shift. The members walked out together, which is the only way that works.`,
      ] : option === 'settle' ? [
        `You took what was on the table back to the members and told them straight what it was and what it was not.`,
        `It was less than they asked for. You said so at the meeting, and said why it was still worth signing.`,
      ] : option === 'vote' ? [
        `You told ${employer} the members would vote on a strike, and gave them the date. Their side of the table went quiet.`,
        `The strike vote is called. You told the committee what the strike fund could carry and for how long; nobody disputed the arithmetic.`,
      ] : option === 'campaign' ? [
        `You went shift to shift with the stewards before the vote: a strong yes is the best thing you can carry back to the table.`,
        `At the plant gate at six in the morning you asked each of them for a yes, and told them what a weak one would cost.`,
      ] : [
        `With ${figure}, the wage offer was a cut in everything but name. You said so, with the arithmetic.`,
        `Management's figure took no account of ${figure}. You asked them to say aloud what that does to a pay packet by spring.`,
        `They moved on wages when you moved on the length of the contract. Nobody shook hands until the language was typed.`,
        `The sticking point was the cost-of-living clause. You would not give it up.`,
      ]);
      optSaid = true;
      break;
    case 'union_rally':
      who = pick('who', [
        `The rally${on ? ` on ${on}` : ''} drew ${num(n * 3)} to ${venue}: placards, a flatbed truck, a borrowed public-address system and two television crews.`,
        `${num(n * 2)} members marched to ${venue}${on ? ` over ${on}` : ''}; you spoke last, from the back of a truck, into a wind.`,
        `${num(n * 2)} people at ${venue}${on ? ` for ${on}` : ''}, with banners from six locals and a sound system borrowed from the Steelworkers.`,
        `The rally${on ? ` on ${on}` : ''} filled ${venue} and the street beyond it; the police counted ${num(n)} and your marshals counted twice that.`,
        `Buses from four locals pulled up at ${venue} at eleven${on ? `, for the rally on ${on}` : ''}; by noon there was no room on the sidewalk.`,
        `You stood on a crate at ${venue} with a bullhorn${on ? ` and spoke on ${on}` : ''}; ${num(n)} members stood in the cold to hear it.`,
        `The pipe band from the steelworkers' local led the march to ${venue}${on ? ` over ${on}` : ''}, and ${num(n * 2)} followed it.`,
        `It started as a lunch-hour meeting at ${venue}${on ? ` on ${on}` : ''} and by one o'clock it was a rally, ${num(n)} strong and still coming.`,
        `The marshals in red armbands kept ${num(n * 2)} people moving at ${venue}${on ? `; the signs were all about ${on}` : ''}.`,
        `Your executive had argued for a week about holding it at ${venue}. On the day${on ? `, with ${on} on every placard` : ''}, nobody argued.`,
        `The television trucks were parked at ${venue} before the first bus arrived${on ? `; they had come for ${on}` : ''}, and they stayed for the crowd.`,
        `A wet morning, ${venue} and ${num(n)} union jackets${on ? `: the rally on ${on}` : ''}, with the retired members in the front row because they insisted.`,
      ]);
      said = pick('said', [
        `You gave them ${figure} and asked who was paying for it. The answer came back from the crowd.`,
        `You named the minister, ${minShort}, and the crowd did the rest.`,
        `You kept it short: one demand, one date, and a promise to be back.`,
        `You spoke without notes for eleven minutes, mostly about ${figure}, and stopped while they still wanted more.`,
        `The cameras came for the crowd and stayed for the speech. One line of it will be on the late news.`,
        option === 'gate' ? `The plant manager watched from an upstairs window at ${employer}. You made sure he could hear.` : `The windows of ${leg} were full of faces. You made sure they could hear.`,
      ]);
      break;
    case 'union_endorse':
      who = pick('who', option === 'candidates' ? [
        `The executive board went down the list riding by riding, and endorsed the candidates who had stood with the locals, whatever their party.`,
        `You took the slate of candidates to the delegates: each name read out, each record on labour read after it, and a vote on each.`,
        `The political action committee had interviewed every candidate in the region; you brought its list to the board, and the board took it as written.`,
        `Endorsing candidates one at a time took the whole evening, and three of the names were argued over twice.`,
        `You went through the candidates' answers to the union's questionnaire at the board table, one riding at a time.`,
      ] : [
        `The executive board met in camera to decide whom the union backs; three parties had written asking, and one had sent a candidate in person.`,
        `You took the endorsement question to the delegates: a standing vote, and a division when the chair could not call it.`,
        `The local's executive voted to put its volunteers and a cheque behind the ${pName}; ${president} came to say thank you in person.`,
        `You took the endorsement to the membership meeting: ${num(n)} in the hall, a show of hands and one long speech against.`,
        `The ${pName} sent its provincial secretary to the board meeting to ask for the endorsement, and waited in the corridor for the answer.`,
        `The resolution to endorse the ${pName} was moved by the biggest local and seconded by the smallest, which you had arranged.`,
        `You wrote the endorsement yourself, two paragraphs, and read it to the board before you read it to the press.`,
      ]);
      said = pick('said', [
        `You asked each party one question, the same one, in writing. The answers were read to the board in full.`,
        `Some locals wanted no endorsement at all. You let them make the case, and then counted.`,
        `You told them an endorsement is work, not a press release: sign crews, drivers and scrutineers on the day.`,
        `The objection was that the parties forget labour between elections. You said that is what an endorsement is a reminder of.`,
      ]);
      break;
    case 'biz_dinner':
      who = pick('who', option === 'board' ? [
        `You put it to the board of ${company}: a table each for the ${pName} dinner, at a hundred dollars a plate. ${fr ? `${fr.sold ? `${fr.sold} of ${fr.target} tables are sold now` : `None of the ${fr.target} tables is sold yet`}.` : ''}`,
        `Each director of ${company} got a letter from you and a telephone call the day after, asking for a table at the dinner.`,
        `The comptroller of ${company} wrote the cheques for the directors' tables at the dinner, and the directors were told afterwards.`,
      ] : option === 'leader' ? [
        `You booked ${leader} as the speaker for the ${pName} dinner, and the tables began to sell on the name alone.`,
        `${poss(leader)} office confirmed the date for the dinner on Tuesday; by Friday you had sold more tables than in the month before.`,
        `With ${leader} on the card, the dinner sold itself to everyone but the people who sold tables last year.`,
      ] : [
        `Three evenings on the telephone selling tables for the ${pName} dinner${fr ? `: ${fr.sold ? `${fr.sold} of ${fr.target} sold so far` : `none of ${fr.target} sold yet`}` : ''}, at a hundred dollars a plate.`,
        `You went down the list of last year's buyers yourself, one call at a time, for the ${pName} dinner${on ? ` (the talk on every call was ${on})` : ''}.`,
        `You sold tables for the dinner over lunches at the club: the bank manager, the car dealer and a lawyer who bought two.`,
        `A morning on the telephone in your office at ${company}, working through the dinner list with your secretary keeping the tally.`,
      ]);
      said = pick('said', [
        `Everyone who bought a table asked who would be at the head table. You told them, and named the ones who had bought two.`,
        `The talk on the telephone was ${figure}. The cheques were written anyway.`,
        `The party's fundraising chairman called to ask how it was going, and you read him the list.`,
        `Two old buyers said no this year and said why. You wrote down the reasons for the party.`,
      ]);
      break;
    case 'biz_chamber':
      who = pick('who', [
        `You spoke to the Chamber of Commerce at lunch${on ? ` on ${on}` : ''}: ${n} members, the bank managers at one table and a reporter from the business page at the back.`,
        `The Board of Trade gave you the after-lunch slot${on ? ` for ${on}` : ''}: ${n} in the room and the chairman keeping an eye on the clock.`,
        `You addressed the Chamber of Commerce luncheon${on ? ` on ${on}` : ''}: ${n} members, chicken, and a question period you had asked for.`,
        `The Canadian Club had you for its noon speaker${on ? ` (${on})` : ''}; the text went to the papers at eleven, embargoed until one.`,
        `The Rotary had booked you for twenty minutes${on ? ` on ${on}` : ''}; you took fifteen and left five for questions, which nobody ever does.`,
        `A breakfast meeting of the Chamber's executive${on ? ` on ${on}` : ''}: ${n / 10} men and two women around a table at the hotel, and you at the head of it.`,
        `The Chamber's annual meeting put you after the treasurer's report${on ? ` to speak on ${on}` : ''}, which meant the room was awake and impatient.`,
        `Your speech to the Board of Trade${on ? ` on ${on}` : ''} was printed and handed out at the door; ${n} took a copy and most of them read it during the soup.`,
        `The Chamber of Commerce in ${town} filled the hotel ballroom${on ? ` to hear you on ${on}` : ''}: ${n} members and the mayor at the head table.`,
        `The Junior Chamber had you to its dinner${on ? ` on ${on}` : ''}: ${n} young men in a hurry, and every one of them with a question.`,
        `You were the guest of the Retail Merchants' Association${on ? ` on ${on}` : ''}, in a hall above the bank: ${n} shopkeepers and their accountants.`,
      ]);
      said = pick('said', option === 'ottawa' ? [
        `You named ${poss(pm)} government and the opposition both, and the room liked that you spared neither.`,
        `You said Ottawa had made ${figure} worse and could make it better, and gave three ways. A minister's office asked for the text.`,
        `You were asked whether you would run. You said a businessman who complains about government ought to be willing to try it.`,
      ] : [
        `You said what ${figure} does to a firm that has to borrow to meet a payroll, and showed them the figures from ${company}.`,
        `You gave them three numbers, and one of them was ${figure}.`,
        `The first question was hostile and the second was from a competitor. You answered both with the figures.`,
      ]);
      optSaid = true;
      break;
    case 'biz_minister':
      who = pick('who', [`Lunch at the Rideau Club with ${minName}${on ? `, about ${on}` : ''}. You asked for nothing.`, `${minName} took your call and then your lunch invitation${on ? ` on ${on}` : ''}; the executive assistant came too and ate nothing.`]);
      said = pick('said', [`${minShort} wanted to know what business really thinks of ${figure}. You said it plainly, which ministers hear less often than they should.`, `You talked about the file for ten minutes and about the caucus for an hour. Both of you learned something.`, `Over coffee ${minShort} asked whether you had ever thought of the Senate. You changed the subject, slowly.`]);
      break;
    // a party organiser (office.js POSITION_WORK.organiser)
    case 'org_field':
      who = pick('who', [`A field school in a church basement: ${n / 10} volunteers, a flip chart and a pot of coffee that ran out at nine.`, `You taught ${n / 10} volunteers how to read a poll map and how to knock on a door without being sent away.`, `The field school ran all Saturday; by four o'clock ${n / 20} of them could run a phone bank on their own.`]);
      said = pick('said', [`They asked about ${figure}. You said the doors would tell them more than the papers do.`, `${own[0] || 'A member of the caucus'} dropped in for an hour and stayed for three.`, `One of the volunteers asked when the party would hold a convention. You wrote the name down.`]);
      break;
    case 'org_recruit':
      who = pick('who', [`A long lunch with a high-school principal who might carry a riding nobody else wants.`, `You drove two hours to see a farm-equipment dealer the riding executive swears by. He said he would talk to his wife.`, `A woman who runs the biggest credit union in the county heard you out, then asked who the leader was going to be in five years.`]);
      said = pick('said', [`They wanted to know what it costs, in money and in evenings. You told them the truth about both.`, `The talk turned to ${figure}, as it does.`, `${leader}'s office will want a name by the spring.`]);
      break;
    case 'org_list':
      who = pick('who', [`You went through the membership lists for three ridings: ${n} names, a third of them out of date.`, `An afternoon with the lists: the dead, the moved and the members who never knew they had joined.`, `The lists for the region are clean for the first time since the last campaign.`]);
      said = pick('said', [`The national director will see it in the numbers.`, `It is not work anyone notices until a nomination meeting goes wrong.`, `${own[0] || 'A member of the caucus'} asked for a copy. You said you would think about it.`]);
      break;
    // a candidate waiting for the writ (office.js POSITION_WORK.candidate)
    case 'cand_team':
      who = pick('who', [`You spent the evening at ${president}'s kitchen table building the team: a campaign manager who has done it twice, an official agent who is an accountant, and a sign chairman with a truck.`, `${n / 10} people came to the first meeting of the campaign team in the back room of the Legion; you left with a manager, an agent and a phone-bank captain, and one name nobody would take.`, `You asked three people to run the campaign before one said yes. ${president} says the second refusal will be back by spring.`]);
      said = pick('said', [`The manager wanted a budget and a date. You had the budget.`, `The talk was of ${figure} and what it does on the doorstep.`, `Somebody asked who the other side will run. ${cand?.rival ? `${cand.rival}, you said, and the room went quiet for a moment.` : 'Nobody knows yet, you said, which is an advantage for a month.'}`]);
      break;
    case 'cand_chest':
      who = pick('who', [`Four hours on the telephone to the people who gave last time: ${n / 10} calls, and a list of the ones who said call back.`, `Coffee with the riding's three biggest donors, one after another in the same booth at the same restaurant.`, `A cheque-collecting tour of the main street: the hardware store, the car dealer, the lawyer above the bank.`]);
      said = pick('said', [`Each of them asked what you think about ${figure}. Each of them heard the same answer.`, `One of them gave to the other side last time, and said so. He gave to you this time, and said that too.`, `The agent counted it that night: enough for the signs, not yet enough for the radio.`]);
      break;
    case 'cand_captains':
      who = pick('who', [`The poll map went up on the office wall: ${Math.round(n / 3)} polls, and you spent the evening finding a name for each one.`, `You drove the back roads with ${president}, stopping at farm kitchens to ask the same question: will you take the poll?`, `You recruited poll captains in the church basement after the bingo; ${n / 10} said yes, two said maybe, and one asked who was paying for the gas.`]);
      said = pick('said', [`A poll without a captain is a poll you lose. By the end of the night there were fewer of them.`, `The old captains knew every house; the new ones knew every name on the voters' list. You need both.`, `The talk was of ${figure}, and of who did the job for the party last time.`]);
      break;
    case 'cand_members':
      who = pick('who', [`Kitchen tables and church basements: you sold memberships at two dollars apiece and wrote the receipts yourself.`, `You worked the membership list door to door in the new subdivision, where nobody knows the party and everybody knows the mortgage rate.`, `A coffee party in a supporter's living room: ${n / 10} neighbours, a plate of squares and a membership form beside each cup.`]);
      said = pick('said', [`They asked about ${figure}. You asked them to join.`, `A member is a vote at the nomination and a volunteer on the day; you told them both.`, `One woman said she had never been asked before. She signed her husband up too.`]);
      break;
    case 'cand_radio':
      who = pick('who', [`The morning open-line show gave you twenty minutes${cand?.rival ? ` across the table from ${cand.rival}` : ''}${on ? ` on ${on}` : ''}, and the switchboard lit up before the first commercial.`, `${cand?.rival || 'Your opponent'} came to the studio with notes; you came with a constituent's letter${on ? ` about ${on}` : ''}. The host let the callers decide.`, `The local station's debate ran forty minutes${on ? ` on ${on}` : ''}. ${cand?.rival || 'The other candidate'} had the record; you had the questions.`]);
      said = pick('said', [`You tied it to ${figure} and asked what the member has done about it in Ottawa.`, `A caller asked whether you would vote against your own party. You answered, and it was the clip the station played at noon.`, `${cand?.rival ? `${cand.rival} said you had never held office.` : 'You were told you had never held office.'} You said that was rather the point.`]);
      break;
    case 'cand_casework':
      who = pick('who', [`You sat with people the member's office had not called back: a pension cheque three months late, a passport for a funeral, a farm loan in a drawer.`, `${n / 10} files in a morning at the coffee shop: ${cand?.incumbent ? `${cand.incumbent}'s office` : 'the member\'s office'} had a letter on each, and nothing done on most.`, `You drove a widow to the Canada Pension office in town and waited while she was seen.`]);
      said = pick('said', [`You cannot fix them yet. You can write them down, and you can say so on the day.`, `Two of them you could fix with a telephone call, and did.`, `Every one of them ended with the same question: when is the election?`]);
      break;
    case 'cand_byhelp':
      who = pick('who', [`A weekend on the doors in the ${cand?.by || 'by-election'} riding for the party's candidate: you knocked on ${n} doors in a subdivision you had never seen.`, `You drove to ${cand?.by || 'the by-election'} with a carload of your own volunteers and worked the phones in the committee room until ten.`, `The ${cand?.by || 'by-election'} campaign put you on the main street on Saturday morning, handing out cards beside the candidate.`]);
      said = pick('said', [`The people there are worried about ${figure}, as they are at home.`, `The campaign manager took your name and your telephone number; the party keeps a list of who comes.`, `${own[0] || 'A member of the caucus'} was on the same street, and noticed you.`]);
      break;
    // a party staffer (batch 8): the work is done for a named principal
    case 'staff_qpbook':
      who = pick('who', [`You had ${prin}'s Question Period book on the desk by eleven: forty tabs, a page each${on ? `, the first on ${on}` : ''}.`, `The QP book took the morning: the Gallery's likely questions, the government's likely answers and a supplementary for each${on ? `, built around ${on}` : ''}.`, `You and two researchers rebuilt the QP book after the morning papers came in${on ? `; ${on} went to the front` : ''}.`]);
      said = pick('said', [`${prin} read it in the car and asked one question about ${figure}.`, `You wrote every answer to fit in twenty seconds, because that is what the cameras keep.`, `The hardest page was the one about ${figure}; you rewrote it three times.`]);
      break;
    case 'staff_scrum':
      who = pick('who', [`Ten minutes with ${prin} in the corridor behind the chamber before the scrum${on ? ` on ${on}` : ''}: three questions, three answers, one line.`, `You walked ${prin} from the office to the foyer${on ? ` rehearsing the answer on ${on}` : ''}, and stopped at the door.`, `You played the Gallery yourself in ${poss(prin)} office${on ? `, on ${on}` : ''}, and asked the rudest question first.`]);
      said = pick('said', [`The line you settled on was short enough to survive the edit.`, `${prin} wanted to talk about ${figure}; you wanted them to talk about anything else.`, `You warned that the CBC would ask the question twice. It did.`]);
      break;
    case 'staff_throne':
      who = pick('who', [`Two nights on the reply to the Speech from the Throne for ${prin}: forty minutes of text, and the paragraph the papers would quote.`, `You wrote ${poss(prin)} reply to the Throne Speech in the research bureau with the lights off in every other office.`]);
      said = pick('said', [`The speech promised everything except an answer on ${figure}. The reply said so.`, `You found the three promises in the Speech from the Throne that the government made last year as well.`]);
      break;
    case 'staff_warroom':
      who = pick('who', [`The war room opened at six: the clippings, the wires and the morning line to every member's office by eight${on ? `, on ${on}` : ''}.`, `You ran the issues desk all week${on ? ` on ${on}` : ''}: a rebuttal for every story and a line for every member who called.`, `Four telephones, a telex and the morning papers spread over the table${on ? `; ${on} on every front page` : ''}.`]);
      said = pick('said', [`The other side's story was about ${figure}; yours was about them.`, `By noon the caucus had the line; by three, half of them had used it.`]);
      break;
    case 'staff_research':
      who = pick('who', [`You briefed the research bureau for ${prin}${on ? ` on ${on}` : ''}: what is needed, by when, and in how many pages.`, `The researchers came up from the basement with their notebooks${on ? `, and you gave them ${on}` : ''} and a Thursday deadline.`]);
      said = pick('said', [`They asked whether ${prin} would read it. You said that depended on page one.`, `You asked for the figure on ${figure} that the department does not publish.`]);
      break;
    case 'staff_leak':
      who = pick('who', [`A plain envelope, a reporter you trust and a corner table at the Press Club.`, `A call to the night desk at seven, before the first edition closed.`, `Lunch at the Château Grill with a columnist who owes you one.`]);
      said = pick('said', [`Nobody said where it came from, and nobody asked.`, `You offered a better story than the one they had, and they took it.`]);
      break;
    case 'org_members': case 'org_nomination': case 'org_bymachine': case 'org_delegates':
      who = pick('who', [`${W.label}${on ? `, with ${on} on everyone's mind` : ''}: a church hall, a card table and a box of membership forms.`, `A long day on the road for the national director: ${lowerKeep(W.label)}, two coffee shops and a motel in the evening.`, `You worked the telephones in the regional office from eight until the switchboard closed: ${lowerKeep(W.label)}.`]);
      said = pick('said', [`Everyone asked about ${figure}; you asked them to sign.`, `${own[0] || 'A member of the caucus'} dropped in, saw the lists and stayed to help.`, `The director will see it in the numbers on Monday.`]);
      break;
    case 'mla_bill':
      who = pick('who', [`Your bill was called at ${leg} after the orders of the day; ${on ? `${on} was` : 'the government\'s business was'} on everyone else's mind.`, `You moved your bill at ${leg} with the press gallery in ${capital} half empty and the Clerk reading the motion.`]);
      said = pick('said', [`You spoke for twelve minutes and took questions for twenty.`, `The government House leader asked what it would cost. You had the figure, and the figure was small.`]);
      break;
    case 'mayor_budget':
      who = pick('who', [`The budget meeting in the council chamber in ${town} ran past midnight, with the treasurer's binders on every desk and the ratepayers in the gallery.`, `You brought down the municipal budget in ${town}: four hours of line items and one of speeches.`]);
      said = pick('said', [`Everyone in the room knew what ${figure} had done to the borrowing.`, `The treasurer's numbers did not add up the first time, and the second time they added up to a tax increase.`]);
      break;
    case 'union_clc':
      who = pick('who', [`Three thousand delegates in a hall in ${capital === 'Ottawa' ? 'Winnipeg' : 'Ottawa'} for the Canadian Labour Congress, and your union's delegation in the front rows.`, `The CLC convention opened with the anthem and the roll call; your delegates sat together and voted together.`]);
      said = pick('said', [`The leader of the NDP spoke on the second morning, about ${figure}.`, `You worked the caucuses at night, local by local.`]);
      break;
    case 'biz_board':
      who = pick('who', [`The board of ${company} met in the boardroom at nine: three directors, the comptroller and the quarter's figures.`, `A board meeting at ${company} with the bank's man in attendance, which is never a good sign and not always a bad one.`]);
      said = pick('said', [`The directors wanted to know what ${figure} does to the order book.`, `You put the payroll on the table first, because everything else follows from it.`]);
      break;
    default:
      who = `${W.label}${on ? ` (${on})` : ''}.`;
      said = `The week's talk was of ${figure}.`;
  }
  void others;
  // the same work is never told the same way twice running: more scenes and exchanges than the first few, and a
  // sentence of the week's air and of the room
  const M = MORE[W.id];
  const cc = { leg, capital, town, minName, minShort, leader, pm, mps, own, figure, on, n, president, editor, client, employer, govAdj, c1, c2 };
  const whoAll = [...(pools.who || []), ...(M?.who || []).map((f) => f(cc))];
  const saidAll = [...(pools.said || []), ...(optSaid ? [] : (M?.said || []).map((f) => f(cc)))];
  if (whoAll.length) who = fresh(state, rng, `work.${W.id}.${option || ''}.opener`, whoAll);
  if (saidAll.length) said = fresh(state, rng, `work.${W.id}.${option || ''}.exchange`, saidAll);
  // the topic of the day, told as talk where the work is about something else
  if (talkOnly && topicOn) { const t = fresh(state, rng, 'work.talk', TALK)(topicOn); who = /\.$/.test(who.trim()) ? `${who.trim().replace(/\.$/, '')}; ${t}.` : `${who.trim()} ${cap1(t)}.`; }
  // the room the work was done in: the Hill, the provincial capital, a hall at home, or out of doors (no room at all)
  const place = /^(mla_question|mla_file)$/.test(W.id) ? 'capital' : /^(mayor_council|mla_organise|union_endorse|biz_chamber|cand_)/.test(W.id) ? 'town' : /^(mayor_ribbon|union_rally|union_bargain|biz_dinner)$/.test(W.id) ? 'none' : 'hill';
  const col = weekColour(state, rng, F, { place, figure, mps });
  const moved = fx.length ? `What moved: ${fx.map(fxWord).join(', ')}, ${fresh(state, rng, `work.because.${band}`, BECAUSE[band])}.` : `Nothing moved, ${fresh(state, rng, `work.because.${band}`, BECAUSE[band])}.`;
  const text0 = `${who} ${col.aside} ${said} ${col.detail} ${fresh(state, rng, `work.out.${band}`, OUT[band])}. ${moved}${cand?.stakes ? ` ${cand.stakes}` : ''}`.replace(/\s+/g, ' ').trim();
  // a minister named with the title, mid-sentence, closes the apposition with a comma
  const text1 = min ? text0.split(`${minName} `).join(`${minName}, `).replace(new RegExp(`(${minName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}), ([;:.])`, 'g'), '$1$2') : text0;
  const text = text1.replace(/\b(the|The) the\b/g, '$1');
  return { text, facts: { work: W.label, topic: topic || null, band, minister: min?.name || null, ministerTitle: min?.title || null, place: W.id.startsWith('mla') ? capital : W.id.startsWith('mayor') || W.id.startsWith('cand_') ? (W.id === 'cand_byhelp' && cand?.by ? cand.by : town) : 'Ottawa' } };
}

/**
 * The slots the game master may rewrite at the turn's end: this turn's work and coverage, each with the engine's
 * own account and its result. At most `max`, so the world turn's output stays inside its budget.
 */
export function workSlots(state, { max = 3 } = {}) {
  const span = Math.max(1, Math.min(4, state.settings?.turnWeeks ?? 2));
  const done = (state.player.office?.work || []).filter((w) => w.narration && !w.gm && w.week > state.week - span && (w.kind === 'work' || w.kind === 'cover'));
  return done.slice(-max).map((w) => ({ slot_id: `work:${w.week}:${w.id}`, kind: 'report', speaker: state.player.name, topic: w.label, note: `${w.band === 'strong' ? 'It went very well.' : w.band === 'fine' ? 'It went well enough.' : 'It went badly.'} The desk's account: ${w.narration}`.slice(0, 900) }));
}
/** Keep the game master's accounts of the player's work (slot ids from workSlots). */
export function keepWorkLines(state, lines = []) {
  const work = state.player.office?.work || [];
  let n = 0;
  for (const l of lines) {
    const m = /^work:(\d+):(.+)$/.exec(String(l.slot_id || ''));
    if (!m || !String(l.text || '').trim()) continue;
    const w = work.find((x) => x.week === +m[1] && x.id === m[2]);
    if (w) { w.desk = w.desk || w.narration; w.narration = String(l.text).trim(); w.gm = true; n++; }
  }
  return n;
}
