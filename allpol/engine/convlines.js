// The words of a policy convention (owner, 7 Dec): the hall, the workshops, the microphones, the count, the
// leader's speech and the morning after, written from the state of the game. Nothing here decides anything: the
// model is convfloor.js. Lines are drawn through the no-repeat memory (lines.js) so that a long game does not hear
// the same speech twice, and every pool is filled with the facts of this party, this city and this year.
import { rngFrom } from './rng.js';
import { round, lowerKeep } from './util.js';
import { fresh } from './lines.js';
import { linesFor } from './issuemeta.js';
import { partyOf } from './parties.js';
import { isActive } from './npc.js';
import { partyName, theParty, nameOf, person, listOf, convDays, regionOf, leaderProv } from './conventions.js';
import { fileOf, floorRecord, paperOf, keyResolutions, electionRecord, unrest, vp } from './convfloor.js';
import { WORKSHOPS, REGIONS, CITY_BY_ID } from './rules/conventions.js';

const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
const lc = (t) => lowerKeep(String(t));
const pick = (state, conv, key, pool, ...salt) => fresh(state, rngFrom(state.seed, conv.id, key, ...salt), `cv.${key}`, pool);
const regionName = (r) => (r === 'BC' ? 'British Columbia' : r === 'Prairies' ? 'the Prairies' : r === 'Atlantic' ? 'the Atlantic provinces' : r);
const NICK = { PC: 'Tories', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes' };
const nick = (state, k) => NICK[k] || state.parties?.[k]?.nickname || state.parties?.[k]?.short || 'party';
const num = (n) => Number(n).toLocaleString('en-CA');
const first = (t) => String(t || '').split(/(?<=[.!?])\s+/)[0] || '';
export const dayName = (i) => ['Friday', 'Saturday', 'Sunday'][i] || 'Sunday';

/** The facts every passage draws on. */
export function convFacts(state, world, conv) {
  const k = conv.party, P = state.parties[k];
  const gov = state.government?.party || 'PC';
  const avg = state.polls?.latest?.avg || state.polls?.opinion || {};
  const order = Object.entries(avg).filter(([x]) => x !== 'OTH' && state.parties[x]).sort((a, b) => b[1] - a[1]);
  const poll = round(avg[k] || 0, 0);
  const lastVote = round(state.lastVote?.[k] ?? (world.vote1979?.[k] || 0) * 100, 0);
  const e = state.economy?.weekly || {};
  const leaderId = conv.leaderAtVote || P.leaderId;
  const leader = nameOf(state, world, leaderId) || 'the leader';
  const el = electionRecord(state, world, k);
  const rival = order.find(([x]) => x !== k)?.[0] || (k === 'PC' ? 'LIB' : 'PC');
  return {
    k, party: partyName(state, k), theParty: theParty(state, k), nick: nick(state, k), inGov: gov === k, gov, govNick: nick(state, gov), pm: nameOf(state, world, state.government?.pm) || 'the Prime Minister', minority: !!state.government?.minority,
    leaderId, leader, leaderSur: leader.split(' ').slice(-1)[0], leaderIsPlayer: leaderId === state.player.id, leaderShe: (leaderId === state.player.id ? state.player.gender : state.generated?.[leaderId]?.gender || world.npcs?.[leaderId]?.gender) === 'f',
    poll, lastVote, pollUp: poll - lastVote, place: order.findIndex(([x]) => x === k) + 1, topParty: order[0]?.[0], topNick: nick(state, order[0]?.[0]), topPoll: round(order[0]?.[1] || 0, 0), rival, rivalNick: nick(state, rival),
    prime: e.prime != null ? round(e.prime, 1) : null, unemployment: e.unemployment != null ? round(e.unemployment, 1) : null, cpi: e.cpi != null ? round(e.cpi, 1) : null, seats: P.seats || 0, el, lastElectionYear: (state.elections || []).filter((x) => x.kind === 'general').slice(-1)[0]?.date?.slice(0, 4) || '1979',
    city: conv.host?.name || 'the host city', hall: conv.host?.hall || 'the hall', hotel: conv.host?.hotel || 'the convention hotel', mayor: conv.host?.mayor || 'the mayor', paper: conv.host?.paper || 'the local paper', region: conv.host?.region || 'Ontario', delegates: conv.delegates, year: String(state.date).slice(0, 4),
    month: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+convDays(conv)[0].slice(5, 7) - 1],
    winter: ['11', '12', '01', '02', '03'].includes(convDays(conv)[0].slice(5, 7)), unrest: unrest(state, world, k),
  };
}

// ------------------------------------------------------------------------------------------------ Friday: the hall
const HALL_UP = [
  (F) => `${cap(F.hall)} is dressed in the party's colours to the rafters, and the registration desk ran out of delegate kits at four o'clock. People who have not seen each other since the last campaign are shouting across the lobby of ${F.hotel}.`,
  (F) => `The buses from the airport have been unloading since noon. In the lobby of ${F.hotel} the riding presidents are comparing membership figures the way farmers compare rain, and for once most of them are bragging.`,
  (F) => `${num(F.delegates)} delegates, a provincial placard over every block of tables, and a band that knows three tunes. The talk in the corridors of ${F.hall} is of the next election, which is how a party sounds when it expects to enjoy one.`,
];
const HALL_FLAT = [
  (F) => `${cap(F.hall)} is two-thirds full for the opening, which the organisers call a good Friday crowd. The lobby of ${F.hotel} is busy but watchful: people greet each other warmly and then ask, a little lower, how it is going at home.`,
  (F) => `The delegates have come to ${F.city} to argue, and say so. The registration line is long, the coffee is weak, and every second lapel carries a button for a resolution rather than for the leader.`,
  (F) => `It is a working convention and it looks like one: binders under every arm, the resolutions book already dog-eared, and a caucus that arrived on the same flight and has not yet sat down at the same table.`,
];
const HALL_DOWN = [
  (F) => `There are empty tables at the back of ${F.hall}, and the people at the full ones are not smiling. In the lobby of ${F.hotel} the conversations stop when a member of the leader's staff walks past, and start again a little louder once they are gone.`,
  (F) => `Nobody in ${F.city} this weekend is pretending. The party is at ${F.poll} per cent, the buttons on the lapels say "Renewal" and mean something sharper, and the leader's people are counting heads in the registration line.`,
  (F) => `The opening is polite. The applause for the head table is the kind an audience gives while it makes up its mind, and two television crews have set up at the doors of the hospitality suites rather than in the hall.`,
];
const WELCOME = [
  (F) => `Mayor ${F.mayor} welcomes the convention to ${F.city} and reminds it, to laughter, that the bars close at one and the by-laws are enforced.`,
  (F) => `Mayor ${F.mayor} brings greetings from the city, mentions what ${num(F.delegates)} visitors mean to its hotels, and is wise enough to stop there.`,
  (F) => `Mayor ${F.mayor} gives the delegates the keys to ${F.city} in a figure of speech and a map of the downtown in fact, and says the city has not seen this many politicians since the last time it asked Ottawa for something.`,
];
const PLAYER_WELCOME = {
  warm: (F, p) => `You welcome the convention to ${F.city} yourself, from the head table: three minutes, two jokes, the city's best face. The hall gives its host a real hand, and ${F.leaderSur}'s people note who got it.`,
  pointed: (F, p) => `You welcome the convention to ${F.city} and use the last minute to say what the city needs from whoever governs next. The delegates applaud; the head table applauds a beat later.`,
};
const WEATHER = { winter: ['It is snowing on the delegates who went out for cigarettes.', 'The cold outside has pushed every conversation indoors, where the reporters can hear it.', 'The wind off the street comes in with every late arrival.'], other: ['The doors of the hall are propped open to let the evening in.', 'Half the Atlantic delegation is still in the air, held up by weather somewhere else.', 'It is warm enough that the corridor talk has moved out to the steps.'] };
/** Friday afternoon: the opening, the mood, who is in the lobby. */
export function openingText(state, world, conv, mood, choice = null) {
  const F = convFacts(state, world, conv);
  const pool = mood >= 62 ? HALL_UP : mood >= 42 ? HALL_FLAT : HALL_DOWN;
  const sponsors = paperOf(conv).slice(0, 3);
  const lobby = sponsors.length ? `In the lobby: ${listOf(sponsors.map((x) => `${x.sponsor.name} of ${x.sponsor.role.replace(/^MP, /, '')}, here to move the resolution on ${x.noun}`))}.` : '';
  const hostMayor = choice?.how === 'welcome';
  return [
    pick(state, conv, 'hall', pool)(F),
    hostMayor ? PLAYER_WELCOME[choice.tone === 'pointed' ? 'pointed' : 'warm'](F, state.player) : pick(state, conv, 'welcome', WELCOME)(F),
    `${lobby} ${pick(state, conv, 'weather', F.winter ? WEATHER.winter : WEATHER.other)}`.trim(),
    choice?.how === 'lobby' ? 'You spend the opening hour in the lobby instead of the hall, and come away with one name written on the back of your delegate card: someone with a block of tables who owes you nothing yet and has agreed to listen tomorrow.' : choice?.how === 'tables' ? 'You find your region\'s tables before the speeches start, shake every hand at them, and take down who is undecided on what. Tomorrow you will know where to stand.' : choice?.how === 'press' ? 'You give the reporters at the door ten minutes they did not expect, and they remember who was willing to be quoted on a Friday.' : null,
  ].filter(Boolean);
}
export const moodWord = (m) => (m >= 75 ? 'buoyant' : m >= 60 ? 'confident' : m >= 45 ? 'watchful' : m >= 30 ? 'restless' : 'mutinous');

// ------------------------------------------------------------------------------------------------ Friday: the workshops
const WS = {
  reported: [(x) => `${x.no}, ${lc(x.title)}, was reported to the floor as written after forty minutes at the microphones.`, (x) => `${x.no} (${lc(x.title)}) came out of the room unchanged; ${x.sponsor.name} did not give an inch and did not need to.`, (x) => `${x.no}, ${lc(x.title)}: carried in the workshop on a show of hands, and on to the plenary.`],
  amended: [(x) => `${x.no}, ${lc(x.short)}, was softened: the sharpest clause came out on a show of hands, and ${x.sponsor.name} accepted the change rather than lose the whole text.`, (x) => `${x.no} (${lc(x.short)}) goes to the floor amended. The room kept the principle and struck the ultimatum.`],
  composite: [(x) => `${x.no}: the two texts on ${x.noun} were sent into the corridor with their movers and came back as one composite, which nobody loves and nearly everybody can vote for.`, (x) => `${x.no}: a drafting group of five rewrote the rival resolutions on ${x.noun} into a single composite over cold sandwiches.`],
  killed: [(x) => `${x.no}, ${lc(x.title)}, died in the room: tabled on a motion from the back, ${x.sponsor.name} still at the microphone.`, (x) => `${x.no} (${lc(x.title)}) was referred to the national council, which is where resolutions go to be forgotten.`, (x) => `${x.no}, ${lc(x.title)}: lost in the workshop. ${x.sponsor.name} says it will be back in two years.`],
  merged: [(x) => `${x.no} was folded into the composite on ${x.noun}.`],
};
/** The workshops, room by room: what was amended, merged or killed. */
export function workshopText(state, world, conv, beat) {
  const out = [];
  const byId = Object.fromEntries(conv.resolutions.map((x) => [x.id, x]));
  for (const [room, list] of Object.entries(beat.rooms || {})) {
    const lines = list.map((y) => { const x = byId[y.id]; return pick(state, conv, `ws.${y.what}`, WS[y.what] || WS.reported, x.id)(x); });
    out.push({ room, title: WORKSHOPS[room] || 'Workshop', lines });
  }
  return out;
}
/** What the player did in their workshop, as a sentence. */
export function workshopYou(state, conv, beat) {
  const c = beat.choice;
  if (!c || !c.res) return null;
  const x = conv.resolutions.find((y) => y.id === c.res);
  if (!x) return null;
  if (c.act === 'speak_for') return `You spoke for ${x.no} from the floor microphone. ${x.workshop === 'killed' ? 'It was not enough: the room tabled it anyway.' : `It went through, and ${x.sponsor.name} crossed the room to shake your hand.`}`;
  if (c.act === 'speak_against') return `You spoke against ${x.no}. ${x.workshop === 'killed' ? 'The room agreed, and it goes no further.' : `It was reported to the floor all the same, and ${x.sponsor.name} will remember who tried to stop it.`}`;
  if (c.act === 'amend') return beat.amended?.ok ? `Your amendment to ${x.no} carried: the hard clause is out, and the text the floor will see is one the caucus can live with.` : `Your amendment to ${x.no} was ruled a contrary motion by the workshop chairman and never came to a vote.`;
  if (c.act === 'merge') return beat.merged?.ok ? `You took the movers of the two texts on ${x.noun} out into the corridor and brought them back with one. The composite carries your handwriting.` : `You tried to bring the two texts on ${x.noun} together. Their movers would not sit in the same row, let alone sign the same page.`;
  if (c.act === 'table') return beat.tabled?.ok ? `Your motion to table ${x.no} carried by a dozen hands. ${x.sponsor.name} was still on the speakers' list.` : `Your motion to table ${x.no} was shouted down, and the room passed the resolution with more enthusiasm than it had before you rose.`;
  return null;
}

// ------------------------------------------------------------------------------------------------ Friday night: the suites
export const SUITES = [
  { id: 'leader', label: 'The leader\'s suite', preview: 'Be seen by the leader\'s people, and hear how the leader means to meet whatever the floor does.' },
  { id: 'dissidents', label: 'The suite on the ninth floor', preview: 'Where the people who want a change are counting. You will learn how close they think it is.' },
  { id: 'youth', label: 'The youth wing\'s room', preview: 'Loud, crowded, and good for a block of votes on the floor tomorrow if they like you.' },
  { id: 'money', label: 'The money', preview: 'The fundraisers and the people who write the cheques. Quiet talk, good whisky, an honest count.' },
  { id: 'host', label: 'The host city\'s reception', preview: 'The mayor, the bid committee and the local associations who won this convention.' },
];
const SUITE_TEXT = {
  leader: [(F, c) => `The leader's suite is all handshakes and no chairs. ${c.aide} takes your elbow and says ${F.leaderSur} will "${c.stanceLine}" on Sunday. You are seen, which was the point.`, (F, c) => `${F.leader} works the room in shirtsleeves, remembers your riding, and moves on. By the window ${c.aide} is franker: the plan for Sunday is to ${c.stancePlan}.`],
  dissidents: [(F, c) => `The door on the ninth floor is opened by ${c.plotter}. Inside there are forty people and a blackboard. They put approval at ${c.lo} to ${c.hi}, and they are not people who flatter themselves.`, (F, c) => `${c.plotter} pours you a drink without asking what side you are on. "${c.lo}, maybe ${c.hi}," ${c.plotterShe ? 'she' : 'he'} says. "Under seventy and ${F.leaderSur} has a problem. Under sixty and so do the rest of us."`],
  youth: [(F, c) => `The youth wing has taken over a meeting room and a record player. ${c.youth} shouts over it that their tables will stand with you tomorrow on one vote of your choosing, because you are the first ${F.inGov ? 'member of the government side' : 'person over thirty'} to come up the stairs.`, (F, c) => `${c.youth} and the youth delegates are rewriting a floor speech on a hotel bedspread. You stay an hour, argue about ${c.file}, and leave with a promise: on one resolution tomorrow, their block is yours.`],
  money: [(F, c) => `${c.bagman}, who has raised money for this party since before it had an office, tells you over a very good whisky what the cheque-writers think: the vote on Sunday will be ${c.lo} to ${c.hi}, and nobody gives to a party that does not know who leads it.`, (F, c) => `In the quietest suite in ${F.hotel}, ${c.bagman} goes through the regions on a napkin. The count comes to ${c.lo} to ${c.hi} per cent. "The number that matters is seventy," ${c.bagmanShe ? 'she' : 'he'} says. "Everything else is manners."`],
  host: [(F, c) => `The ${F.city} committee has the best food in the building and knows it. Mayor ${F.mayor} introduces you to ${c.local}, who ran the bid, and three riding presidents who want it understood that ${F.city} delivered.`, (F, c) => `${c.local} and the people who won this convention for ${F.city} are celebrating with their own delegates. You are made welcome; the home tables, they say, will be easy to find tomorrow, because they will be the loud ones.`],
};
const SUITE_PUBLIC = ['The hospitality suites of the hotel stayed open until two. What was said in them stayed in them; the reporters counted who went into which.', 'After the workshops the convention moved upstairs to the suites. The leader\'s was full by ten; so, the press noted, was one on the ninth floor.'];
/** The suites the player visited, as scenes. `est` is the count the player would be told. */
export function suiteText(state, world, conv, visits, est) {
  const F = convFacts(state, world, conv);
  const P = (key, o = {}) => person(state, world, `${conv.id}-suite-${key}`, { region: F.region, ...o });
  const plot = P('plotter'), bag = P('bagman', { decade: '1920s' });
  const stance = conv.speech?.stance || (floorRecord(conv).losses >= 2 ? 'embrace' : 'finesse');
  const c = { aide: P('aide').name, plotter: plot.name, plotterShe: plot.gender === 'f', youth: P('youth', { decade: '1950s' }).name, bagman: bag.name, bagmanShe: bag.gender === 'f', local: conv.bids?.find((b) => b.status === 'won')?.chair?.name || P('local').name, lo: est?.lo ?? 60, hi: est?.hi ?? 75, file: paperOf(conv)[0]?.noun || 'the economy',
    stanceLine: { embrace: 'take whatever the floor passes and wear it', finesse: 'thank the delegates for their advice and promise to study it', defy: 'tell them what a leader is for' }[stance], stancePlan: { embrace: 'accept what the floor decides, loudly', finesse: 'praise the debate and commit to nothing', defy: 'face the floor down' }[stance] };
  return visits.map((v) => ({ id: v, label: SUITES.find((s) => s.id === v)?.label || v, text: pick(state, conv, `suite.${v}`, SUITE_TEXT[v] || SUITE_TEXT.host)(F, c) }));
}
export const suitesPublic = (state, conv) => pick(state, conv, 'suites.public', SUITE_PUBLIC);

// ------------------------------------------------------------------------------------------------ Saturday: the microphones
const marginOf = (state, world, npcId) => { if ((state.elections || []).some((e) => e.kind === 'general')) return null; const rid = world.npcs?.[npcId]?.ridingId; const m = rid ? world.ridingById?.[rid]?.margin : null; return m && m < 6000 ? m : null; };
// A debate states its principle once on each side (the mover's reason; the first opponent's answer). The speakers
// after that argue from where they live: the polls, the doors, the region, the House, the other parties, the leader.
const PRO = [
  (c) => `${c.who}. We are at ${c.poll} per cent. We were at ${c.lastVote} on election day. ${c.pollUp >= 0 ? 'We did not get here by trimming, and we will not stay here by trimming' : 'Whatever we have been doing is not working, and more of it will not work either'}. The people at my door understand ${c.noun} better than the people at the head table give them credit for.`,
  (c) => `Mr. Chairman, in ${c.region} ${c.regionLine}. I did not come ${c.miles} miles to ${c.city} to be told to wait for a better year. There is no better year. Pass it.`,
  (c) => `${c.who}. Delegates, read the text before you vote against a rumour of it. It says to ${c.clauseShort}. It does not say alone and it does not say at any price. If this party cannot say that much out loud, somebody should explain to me what the membership card is for.`,
  (c) => `I knocked on four thousand doors in the last campaign, Mr. Chairman. ${c.doorLine} Give me a sentence on ${c.noun} I can say on a porch in the time it takes a man to decide whether to close the door. This resolution is that sentence.`,
  (c) => `${c.who}. ${c.econLine} The ${c.rivalNick} will not say where they stand on ${c.noun}, because they do not know. That is the best reason I have heard for us to say where we do.`,
  (c) => `Mr. Chairman, I am told the leader's office would rather we ${c.leaderSide < 0 ? 'left this alone' : 'passed this without a fuss'}. ${c.leaderSide < 0 ? `With respect to ${c.leader}, this convention is not a branch of the leader's office, and the day it becomes one I will hand in my card.` : 'For once the office is right, and I say so as someone who has told it often enough when it was wrong.'}`,
  (c) => `${c.who}, and ${c.years} years a member. I have watched this party pass strong words on a Sunday and print weak platforms on a Monday. Put ${c.noun} in the platform in these words, where a candidate can find it and an opponent cannot twist it.`,
  (c) => `Mr. Chairman, the last speaker asked what it costs. I will tell him what the alternative has cost us already: ${c.el.lost || c.el.lostGov ? 'the seats we lost the last time' : 'every riding where we finished a respectable second'}. People do not vote for a party that will not tell them what it thinks about ${c.noun}.`,
  (c) => `${c.who}. I have heard three speakers tell this floor to be careful. We were careful in ${c.lastElectionYear}. ${c.inGov ? 'We won, and we have been careful ever since, and look at the polls.' : 'We were so careful that the country could not find us.'} I am voting yes.`,
];
const PRO_CAUCUS = [
  (c) => `${c.who}. I will have to defend this in the House, Mr. Chairman, and I am asking you to make me. ${c.marginLine} I would sooner fight the next election on ${c.noun} said plainly than on a paragraph nobody can remember.`,
  (c) => `Mr. Chairman, ${c.who}. Members of the caucus are not all of one mind on this and I will not pretend we are. But I sit ${c.inGov ? 'behind the ministers' : 'across from the ministers'} every afternoon, and I can tell this floor that ${c.inGov ? 'they are waiting to be told what the party wants' : 'they have no answer on this'}. Give us the resolution.`,
];
const CON_PRINCIPLE = [
  (c) => `Mr. Chairman, ${c.who}. I agree with every word the mover said about the problem, and with none of the remedy: ${c.counter}. Refer this back.`,
  (c) => `${c.who}. The mover gave us one reason. Here is the other side of it, and it is not a small one: ${c.counter}. A resolution that ignores that is a wish, not a policy.`,
  (c) => `Mr. Chairman, somebody on this floor has to say it, so I will: ${c.counter}. I say that as a friend of the mover and of the people this is meant to help.`,
];
const CON = [
  (c) => `${c.who}. ${c.marginLine} Every one of those voters has an opinion on ${c.noun}, and not all of those opinions are ours. Resolutions do not win ridings. Let us win first, and legislate after.`,
  (c) => `Mr. Chairman, the ${c.rivalNick} have a researcher at the back of this hall with a notebook. ${c.rivalLine} Pass this as it stands and we have written their next pamphlet for them, with our own letterhead on it.`,
  (c) => `${c.who}. We are ${c.inGov ? 'the government. What we pass here is on the front page as cabinet policy by Monday, whether cabinet has seen it or not' : 'asking the country to trust us with a government. What we pass here is what we will be asked to do on the first day, by people who kept the clipping'}. This text is not ready for that.`,
  (c) => `I would like to ask the movers one question, Mr. Chairman: what does it cost, and who pays? ${c.econLine} Nobody on that side of the microphone has given this floor a figure, and the ${c.rivalNick} will supply one of their own.`,
  (c) => `${c.who}. In ${c.region} ${c.regionCon}. This text was written for another part of the country, by people who will not have to carry it into mine.`,
  (c) => `${c.who}. Nobody doubts the mover's heart. I doubt the wording. "${cap(c.clauseShort)}" binds us to something none of us can deliver from ${c.inGov ? (c.minority ? 'a minority' : 'the government benches without the provinces') : 'opposition'}, and a promise we cannot keep is worth less than no promise.`,
  (c) => `Mr. Chairman, I have been to enough of these to know how the story is written. It will not say what we passed. It will say who we defeated, and it will be ${c.leaderSide > 0 ? 'our own caucus' : 'our own leader'}. Is ${c.noun} worth that headline this year? I do not think so.`,
  (c) => `${c.who}. I move nothing and I threaten nothing. I only ask the delegates to picture the all-candidates meeting in my town, the hall full, and me reading this resolution aloud. Then vote.`,
];
const CON_CAUCUS = [
  (c) => `Mr. Chairman, ${c.who}. The caucus has to defend this in the House on Monday afternoon, and I am one of the people who will be standing there. Give us a text we can carry. This is not it.`,
  (c) => `${c.who}. ${c.marginLine} I say this with respect for every delegate who paid their own way here: you go home on Sunday night. We go back to the House.`,
];
const CHAIR = ['The chair: "There are eleven speakers at the microphones and nine minutes on the clock. Two more on each side."', 'The chair: "The delegate\'s time has expired. Microphone three."', 'The chair reminds the hall that demonstrations come out of the mover\'s time, to no visible effect.', 'A point of order from the Quebec tables about the translation; the chair rules that the French text governs where the two differ.', 'Shouts of "Question!" from the back. The chair: "The question will be put when the chair is satisfied the floor has been heard."', 'A motion to refer is moved from microphone four and ruled out of order while a speaker has the floor.', 'The chair: "The chair recognizes the delegate at microphone two, and asks the delegate behind him to stop waving."', 'Someone moves that the vote be by secret ballot; the chair rules that standing votes are good enough for resolutions and saves the ballot boxes for Sunday.'];
const ROW = [(c) => `The ${c.forRegion} tables are on their feet; the ${c.againstRegion} tables sit on their hands.`, () => 'Applause from the back of the hall, where the riding delegates sit; the caucus section in the front rows is very still.', (c) => `There is a cheer from the ${c.forRegion} tables and a groan from the ${c.againstRegion} ones, and the chair lets both run.`, () => 'Half the hall applauds; the other half looks at the head table to see whether it is applauding.', (c) => `A placard goes up among the ${c.forRegion} delegates and comes down again when the chair looks at it.`, (c) => `The ${c.againstRegion} delegation has started a slow handclap, and the youth tables are answering it.`];
const tablesOf = (r) => ({ BC: 'British Columbia', Prairies: 'Prairie', Atlantic: 'Atlantic', Quebec: 'Quebec', Ontario: 'Ontario' }[r] || r);
function speakerPool(state, world, conv, x, side) {
  const k = conv.party, r = rngFrom(state.seed, conv.id, 'speakers', x.id, side);
  const out = [];
  const mps = Object.entries(state.ridings || {}).filter(([, y]) => y.mp && y.mp !== state.player.id && y.mp !== state.parties[k].leaderId && y.mp !== x.sponsor.npcId && partyOf(state, world, y.mp) === k && isActive(state, world, y.mp));
  // the caucus speaks on the side it leans to; the membership on the side it leans to
  const caucusSide = x.caucusLean >= 0 ? 'for' : 'against';
  if (mps.length && (caucusSide === side || r.chance(0.2))) { const [rid, y] = r.pick(mps); out.push({ name: nameOf(state, world, y.mp), npcId: y.mp, role: `MP for ${world.ridingById?.[rid]?.name || 'the riding'}`, region: regionOf(world.ridingById?.[rid]?.prov), caucus: true }); }
  for (let i = 0; i < 2; i++) { const reg = r.pick(REGIONS); const pp = person(state, world, `${conv.id}-mic-${x.id}-${side}-${i}`, { region: reg, lang: reg === 'Quebec' ? 'fr' : 'en' }); const ridings = (world.ridings || []).filter((z) => z.region === reg); out.push({ name: pp.name, gender: pp.gender, role: `${r.pick(ridings)?.name || reg} ${pp.gender === 'f' && r.chance(0.3) ? 'women\'s association' : r.chance(0.2) ? 'youth association' : 'riding association'}`, region: reg }); }
  return r.shuffle(out);
}
/** The debate on one key resolution: the mover, then microphones for and against, the chair and the rows. gm: lines the game master wrote. */
export function debateLines(state, world, conv, x, { gm = null } = {}) {
  const F = convFacts(state, world, conv);
  const f = fileOf(x.key);
  const r = rngFrom(state.seed, conv.id, 'debate', x.id);
  const otherPole = x.pole === 'a' ? 'b' : 'a';
  const because = f ? cap(x.pole ? f[`why${x.pole.toUpperCase()}`] : f.whyA) : cap(x.why || 'the members have waited long enough');
  const counter = f ? `${f[`why${otherPole.toUpperCase()}`]}${x.stance === 0 ? r.pick(['', ', and saying the party line louder is not an answer to it', ', which is why half this floor wanted a different text']) : ''}` : lc(x.against || 'this is not the year for it');
  const rivalLines = x.issueId ? linesFor(x.issueId, F.rival, F.gov) : [];
  const hotReg = f ? Object.entries(f.regionWeights || {}).sort((a, b) => b[1] - a[1])[0] : null;
  const coldReg = f ? Object.entries(f.regionWeights || {}).sort((a, b) => a[1] - b[1])[0] : null;
  const ctx = (sp) => {
    const m = sp.npcId ? marginOf(state, world, sp.npcId) : null;
    return {
      who: `${sp.name}, ${sp.role}`, because, counter, clause: x.clause, clauseShort: x.clause.replace(/^stand by the party's position: to /, '').split(/[,:]/)[0], noun: x.noun, poll: F.poll, lastVote: F.lastVote, pollUp: F.pollUp, region: regionName(sp.region), city: F.city, leader: F.leader, leaderSide: x.leaderSide, inGov: F.inGov, minority: F.minority, rivalNick: F.rivalNick, el: F.el, lastElectionYear: F.lastElectionYear,
      regionLine: hotReg && hotReg[1] >= 1.2 && hotReg[0] === sp.region ? `${x.noun} is the first thing anyone raises and the last thing they let go of` : `people ask about ${x.noun} and are tired of hearing that the party is studying it`,
      regionCon: coldReg && coldReg[0] === sp.region ? `${x.noun} is not what loses us seats, and this will` : 'we hold what we hold by a few hundred votes a riding',
      miles: r.int(3, 28) * 100, years: r.int(11, 34),
      doorLine: F.unemployment >= 8 ? `With unemployment at ${F.unemployment} per cent, nobody asked me about our procedures.` : F.prime >= 13 ? `With the prime rate at ${F.prime} per cent, nobody asked me to be careful.` : 'Nobody at those doors asked me to be careful.',
      econLine: f?.axis === 'econ' && F.prime ? `The prime rate is ${F.prime} per cent and unemployment is ${F.unemployment} per cent.` : F.inGov ? `We have ${F.seats} seats and ${F.minority ? 'no majority' : 'a mandate that will not last for ever'}.` : `We have ${F.seats} seats in a House of 282.`,
      marginLine: m ? `I hold my seat by ${num(m)} votes.` : sp.caucus ? 'I hold a seat that has changed hands three times since the war.' : 'Our candidate lost by less than the number of people in this row.',
      rivalLine: rivalLines.length ? `Their line is already written: "${first(r.pick(rivalLines))}"` : 'They are waiting for us to hand them a quotation.',
    };
  };
  const pros = speakerPool(state, world, conv, x, 'for'), cons = speakerPool(state, world, conv, x, 'against');
  const lines = [];
  lines.push({ mic: 'mover', side: 'for', name: x.sponsor.name, role: x.sponsor.role, npcId: x.sponsor.npcId || null, text: gm?.mover || `${x.sponsor.wing === 'caucus' ? 'Mr. Chairman, on behalf of the caucus committee' : 'Mr. Chairman'}, I move resolution ${x.no}: that this convention resolve to ${x.clause}. ${because}.` });
  const order = r.chance(0.5) ? ['against', 'for', 'against', 'for'] : ['against', 'for', 'for', 'against'];
  let pi = 0, ci = 0;
  order.forEach((side, i) => {
    const sp = side === 'for' ? pros[pi++ % pros.length] : cons[ci++ % cons.length];
    const n = side === 'for' ? pi : ci;
    // the first opponent answers the mover's reason; everyone after argues from where they stand
    const pool = side === 'for' ? (sp.caucus ? PRO_CAUCUS : PRO) : n === 1 ? CON_PRINCIPLE : sp.caucus ? CON_CAUCUS : CON;
    const key = side === 'for' ? (sp.caucus ? 'proC' : 'pro') : n === 1 ? 'conP' : sp.caucus ? 'conC' : 'con';
    const text = (gm && gm[`${side}${n}`]) || pick(state, conv, key, pool, x.id, i)(ctx(sp));
    lines.push({ mic: (i % 4) + 1, side, name: sp.name, role: sp.role, npcId: sp.npcId || null, caucus: !!sp.caucus, text });
    if (i === 1) lines.push({ stage: true, text: pick(state, conv, 'row', ROW, x.id)({ forRegion: tablesOf(x.sponsor.region), againstRegion: tablesOf(REGIONS.find((g) => g !== x.sponsor.region && g !== (hotReg?.[0])) || 'Ontario') }) });
  });
  lines.push({ stage: true, text: pick(state, conv, 'chair', CHAIR, x.id) });
  return lines;
}
const PLAYER_LINE = {
  for: [(x, why) => `Mr. Chairman, I rise to support ${x.no}. ${cap(why)}. That is reason enough.`, (x, why) => `Delegates, I will be brief. ${cap(why)}. Vote yes and let us get on with it.`],
  against: [(x, why) => `Mr. Chairman, I rise against ${x.no}, with respect for its movers. ${cap(why)}. Refer it back.`, (x, why) => `Delegates, I want what the movers want. But ${why}. This text will not get us there.`],
};
/** The lines a player may choose at the microphone, for and against (their own words are better: those are judged). */
export function playerLines(conv, x) {
  const f = fileOf(x.key);
  const other = x.pole === 'a' ? 'b' : 'a';
  const whyFor = f ? f[`why${(x.pole || 'a').toUpperCase()}`] : x.why || 'the members have waited long enough';
  const whyAgainst = f ? f[`why${other.toUpperCase()}`] : lc(x.against || 'this is not the year for it');
  return { for: PLAYER_LINE.for[x.order % 2](x, whyFor), against: PLAYER_LINE.against[x.order % 2](x, whyAgainst) };
}
const VOTE_CALL = {
  carried: ['The chair: "Those in favour will stand." The tellers go down the aisles with their clipboards. "Carried."', 'A standing vote. The tellers count each block of tables twice. The chair: "The resolution is carried."', '"All those in favour." Most of the hall rises, and stays up while the tellers count. Carried.'],
  defeated: ['The chair: "Those in favour will stand." Not enough of them do. "The resolution is lost."', 'A standing vote; the tellers confer at the front for a long minute. The chair: "The resolution is defeated."', '"Those opposed." The noise of chairs settles it before the tellers do. Lost.'],
  short: ['A standing vote. A majority of the hall is on its feet, but a change to the party\'s constitution needs two delegates in three, and the tellers do not find them. Lost.'],
};
const ODDS = [(x) => `The front rows, where the caucus sits, ${x.result.caucus > 50 ? 'stood' : 'stayed in their chairs'} while most of the hall ${x.result.members > 50 ? 'stood' : 'stayed down'}, and the television cameras turned to catch it.`, (x) => `Members ${Math.round(x.result.members)} per cent in favour, caucus ${Math.round(x.result.caucus)}: the people who must defend the vote in the House were on the other side of it.`, (x) => `The caucus ${x.result.caucus > 50 ? 'voted for it almost to a member' : 'sat through the standing vote with folded arms'}; the delegates behind them did the opposite, and every reporter in the press gallery wrote down the same sentence.`];
/** The counted vote on a resolution, as it is called from the chair. */
export function voteText(state, world, conv, x) {
  const R = x.result;
  const kind = R.carried ? 'carried' : x.kind === 'constitutional' && R.pct > 50 ? 'short' : 'defeated';
  const out = [`${pick(state, conv, `call.${kind}`, VOTE_CALL[kind], x.id)} ${num(R.yes)} for, ${num(R.no)} against: ${R.pct} per cent.`];
  if (R.atOdds) out.push(pick(state, conv, 'odds', ODDS, x.id)(x));
  if (R.compromise) out.push('It is the compromise text that carries: nobody\'s first choice and nearly everybody\'s second.');
  if (R.bound) out.push('At sixty per cent or better, the party\'s constitution treats the resolution as binding on the next platform.');
  if (x.leaderSide && !R.compromise) out.push((x.leaderSide > 0) === R.carried ? 'It is the result the leader\'s office wanted.' : `It is a defeat for the leader's office, which had ${x.leaderSide > 0 ? 'wanted it passed' : 'worked against it'}.`);
  return out;
}
/** What the player's part in a plenary debate came to, as a sentence. */
export function plenaryYou(state, conv, beat, x) {
  const c = beat.choice;
  if (!c) return null;
  const sw = beat.result?.swing || 0;
  const moved = Math.abs(sw) >= 3 ? 'The tellers\' count moved by several points where you had been.' : Math.abs(sw) >= 1 ? 'A table or two changed its mind.' : 'It changed few minds.';
  if (['for', 'against', 'defend', 'embarrass'].includes(c.act)) return `${{ triumph: 'You had the hall. People stood before you had finished.', success: 'You were heard: applause in the right places, and a few of the other side nodding.', desk: 'It was a competent three minutes.', muddle: 'You lost your thread at the second page and the chair\'s light came on.', flop: 'It went badly: a restless hall, a heckle from your own region\'s tables.', backfire: 'It went badly, and it will be quoted.' }[beat.band] || 'You spoke.'}${beat.ally ? ' The tables you had lined up beforehand rose with you.' : ''} ${moved}${beat.leadership === 'embarrass' ? ` ${conv.leaderName || 'The leader'}'s people wrote your name down.` : beat.leadership === 'defend' ? ' The leader\'s office will remember who stood up.' : ''}`;
  if (c.act === 'organise') return `You left the microphones to others and worked the ${regionName(beat.organised.region)} tables, card by card: about ${beat.organised.pts} points ${beat.organised.side === 'against' ? 'against' : 'for'} by the time the chair called the vote.`;
  if (c.act === 'amend') return beat.amendment?.carried ? `Your amendment carried, ${beat.amendment.pct} per cent: the text the hall voted on was yours.` : `Your amendment was lost, ${beat.amendment?.pct ?? 45} per cent, and the hall voted on the original.`;
  if (c.act === 'broker') return beat.broker?.ok ? 'You missed the debate. You were in a service corridor with both movers and a borrowed typewriter, and you came back with a text they would both sign.' : 'You missed the debate trying to bring the two sides together in the corridor. They would not move, and the hall voted without you.';
  if (c.act === 'bloc_for' || c.act === 'bloc_against') return `You raised the affiliates' card ${c.act === 'bloc_for' ? 'for' : 'against'}. A quarter of the hall moved with it, and everyone saw whose hand was up.`;
  return 'You kept your seat and listened.';
}

// ------------------------------------------------------------------------------------------------ Saturday night: the count rooms
const NIGHT = ['Saturday night belongs to the people with lists. On the third floor the leader\'s organisers have a room with six telephones; on the ninth there is another room, with a blackboard, where the lists are the same and the hopes are opposite.', 'After the plenary the delegates go to dinner and the organisers go to work. Two rooms in the hotel are lit until three: one where the leader\'s people count the delegates they can save, and one where other people count the ones they can lose.', 'The banquet is over by ten. The real business of the night is done on house telephones: every delegate who wavered on the floor today gets a call from somebody, and some get two.'];
export function nightText(state, world, conv, beat, { inside = true } = {}) {
  const out = [pick(state, conv, 'night', NIGHT)];
  if (!inside) return [out[0].replace(/on the ninth there is another room, with a blackboard, where the lists are the same and the hopes are opposite/, 'and reporters walk the corridors reading the names on the doors')];
  if (beat.room === 'save') out.push(`You spent the night in the leader's count room${beat.quiet ? ', by the back stairs' : ''}, with a list of forty undecided delegates and a telephone. You are worth about ${beat.pts} of a point by morning.${beat.exposed ? ' A reporter saw you come out.' : ''}`);
  else if (beat.room === 'sink') out.push(`You spent the night on the ninth floor${beat.quiet ? ', and took the service elevator' : ', and did not hide it'}. Forty delegates got your call. About ${beat.pts} of a point, by the blackboard's arithmetic.${beat.exposed ? ' You were seen. By breakfast the leader\'s people have your name.' : beat.quiet ? ' Nobody saw you who should not have.' : ' Everyone in the hotel knows where you were.'}`);
  else out.push('You went to bed. In this hotel, tonight, that is also a decision, and both rooms noticed the telephone that did not ring.');
  return out;
}

// ------------------------------------------------------------------------------------------------ Sunday: the speech
const REACT = {
  good: ['(Applause.)', '(Long applause; the Prairie tables are standing.)', '(A shout of "Hear, hear!" and laughter.)', '(The hall is on its feet.)', '(Applause rolling back from the front rows.)', '(Cheers; a delegation starts its chant and the chair lets it go.)'],
  mid: ['(Applause.)', '(Polite applause.)', '(Some applause; the back of the hall is quiet.)', '(A pause, then applause from the head table outward.)', '(Applause in the front rows.)'],
  bad: ['(Silence.)', '(Scattered applause.)', '(A single shout of "When?" from the floor.)', '(The hall does not move.)', '(Applause from the head table. Not much behind it.)', '(Someone at the back laughs, and is not hushed.)'],
};
const SP_OPEN = [
  (F) => `Mr. Chairman, delegates, friends. It is good to be in ${F.city}, and it is good to be among people who tell their leader the truth.`,
  (F) => `Delegates, I have sat at that table for two days and listened. I have been praised, I have been corrected, and once or twice I have been denounced. That is this party, and I would not lead any other.`,
  (F) => `Friends, they told me ${F.city} in ${F.month} would be a hard room. I have been in harder. I was in the House of Commons on Friday.`,
  (F) => `My friends, a party that argues in public is a party that is alive. I have counted three days of proof.`,
];
const SP_FLOOR = {
  embrace: [(F, c) => `You told me yesterday, on ${c.lost}, that I had it wrong. I heard you. The party's position is the convention's position, and I will carry it into the ${F.inGov ? 'cabinet room' : 'House'} myself.`, (F, c) => `On ${c.lost} this floor did not take the advice of its leader. Good. This party does not belong to its leader. What you passed, I will fight for.`],
  finesse: [(F, c) => `${c.lost ? `On ${c.lost} we had the debate this country ought to be having, and we had it without fear.` : 'We have had the debates this country ought to be having.'} The policy committee will take every word of it away, and so will I.`, (F, c) => `I listened to every speaker at every microphone${c.lost ? `, on ${c.lost} as on everything else` : ''}. A convention advises; a caucus decides in the House; and a leader's work is to bring the two home together.`],
  defy: [(F, c) => `On ${c.lost || 'more than one matter'} I will be as plain with you as you were with me. I do not agree, and I will not pretend to. I was not elected to read out resolutions. I was elected to win the country.`, (F, c) => `You passed a resolution yesterday on ${c.lost || 'a matter I care about'}. I have read it twice. I cannot take it to the country and I will not tell you otherwise from this platform to buy an easy afternoon.`],
  clean: [(F, c) => `On ${c.won || 'the great questions before us'} this convention and its leader are of one mind, and the country should take note of it.`, (F, c) => `We came here to settle where we stand${c.won ? ` on ${c.won}` : ''}, and we have settled it, together.`],
};
const SP_FILE = [
  (F, c) => `On ${c.noun}: this party will ${c.clause}. ${cap(c.why)}. ${F.inGov ? 'That is what we were elected to do.' : `The ${F.govNick} have had their chance to say as much and have not.`}`,
  (F, c) => `Ask me where we stand on ${c.noun} and I will tell you in one sentence: we will ${c.clause}. ${cap(c.why)}.`,
  (F, c) => `There are families tonight who do not care about our procedures. They care about ${c.noun}. To them we say: ${c.why}, and we will ${c.clause}.`,
  (F, c) => `${cap(c.noun)} is not a slogan in ${c.region}. It is the mortgage, the boat, the quarter-section. We will ${c.clause}, and we will say so in every province in the same words.`,
];
const SP_STATE = [
  (F) => (F.inGov ? `We are the government of Canada, with ${F.seats} seats and ${F.minority ? 'no majority to hide behind' : 'a mandate we must earn again every week'}. The polls say ${F.poll} per cent. I say polls do not govern; we do.` : `We hold ${F.seats} seats. The polls put us at ${F.poll} per cent${F.pollUp >= 2 ? `, up from ${F.lastVote} on election day` : F.pollUp <= -2 ? `, and I will not insult you by calling that good news` : ''}. ${F.pm} governs on borrowed time, and we are the people it is borrowed from.`),
  (F) => (F.prime ? `The prime rate is ${F.prime} per cent. Unemployment is ${F.unemployment} per cent. ${F.inGov ? 'We inherited those numbers, and we will be judged on what we do with them.' : `That is the record of the ${F.govNick}, and no speech of theirs will lower either number by a point.`}` : `The country is waiting for a government that knows its own mind. ${F.inGov ? 'It has one.' : 'We intend to give it one.'}`),
  (F) => (F.el.lostGov || F.el.lost ? 'We lost seats we should have held, and I have not come here to blame the weather. I have been to those ridings. I know the names of the people we let down, and I mean to win them back by name.' : F.el.wonGov ? 'The last time the country was asked, it chose us. It will be asked again sooner than anyone at the head table would like, and it will ask what we did with the time.' : 'We gained ground the last time the country voted. Ground gained is not ground held. It is held one riding association at a time, by the people in this room.'),
];
const SP_CLOSE = [
  (F) => `In a few minutes you will be handed a ballot with my name on it and two boxes. I ask for your confidence. If I have it, we leave ${F.city} as one party. If I do not, you will not need to tell me twice.`,
  (F) => `I have never asked this party for anything I was not prepared to earn. Mark your ballots. Then let us go home and win.`,
  (F) => `There is a vote to come, and it is yours and it is secret, as it should be. Whatever the number, we walk out of ${F.hall} through the same doors. Thank you.`,
  (F) => `You know my faults; you have listed them for three days. You also know what I have done with the job. Judge me on both. Thank you, and God bless Canada.`,
];
const reactionFor = (state, conv, band, mood, i, last) => { const g = ['triumph', 'success'].includes(band) ? (last || i % 2 === 0 ? 'good' : 'mid') : band === 'desk' ? (mood >= 55 ? 'mid' : i % 3 === 0 ? 'bad' : 'mid') : (i % 2 === 0 || last ? 'bad' : 'mid'); return pick(state, conv, `react.${g}`, REACT[g], i); };
/** An NPC leader's speech, passage by passage with the hall's reaction. gm: passages the game master wrote. */
export function speechLines(state, world, conv, mood, { gm = null } = {}) {
  const F = convFacts(state, world, conv), sp = conv.speech || { stance: 'finesse', band: 'desk' };
  const fr = floorRecord(conv);
  const c = { lost: listOf(fr.lost.slice(0, 2).map((x) => x.noun)), won: listOf(fr.won.slice(0, 2).map((x) => x.noun)) };
  const files = paperOf(conv).filter((x) => x.result?.carried && x.kind === 'policy' && (sp.stance !== 'defy' || x.leaderSide >= 0)).filter((x, i, a) => a.findIndex((y) => y.key === x.key) === i).slice(0, 3);
  const pass = [];
  pass.push(pick(state, conv, 'sp.open', SP_OPEN)(F));
  pass.push(pick(state, conv, `sp.${fr.losses ? sp.stance : 'clean'}`, SP_FLOOR[fr.losses ? sp.stance : 'clean'])(F, c));
  files.forEach((x, i) => { const f = fileOf(x.key); pass.push(pick(state, conv, 'sp.file', SP_FILE, i)(F, { noun: x.noun, clause: x.clause.replace(/^stand by the party's position: to /, ''), why: f ? f[`why${(x.pole || 'a').toUpperCase()}`] : 'the members have said so', region: regionName(Object.entries(f?.regionWeights || { Ontario: 1 }).sort((a, b) => b[1] - a[1])[0][0]) })); });
  pass.push(pick(state, conv, 'sp.state', SP_STATE)(F));
  pass.push(pick(state, conv, 'sp.close', SP_CLOSE)(F));
  return pass.map((text, i) => ({ text: gm?.[i] || text, react: reactionFor(state, conv, sp.band, mood, i, i === pass.length - 1) }));
}
/** The player leader's own speech: their paragraphs, with the hall's reaction to each. */
export function playerSpeechLines(state, world, conv, text, mood) {
  const sp = conv.speech || { band: 'desk' };
  const paras = String(text || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const parts = paras.length >= 3 ? paras : String(text || '').split(/(?<=[.!?])\s+/).reduce((a, s, i) => { if (i % 2 === 0) a.push(s); else a[a.length - 1] += ` ${s}`; return a; }, []);
  return parts.slice(0, 12).map((t, i, a) => ({ text: t, react: reactionFor(state, conv, sp.band, mood, i, i === a.length - 1) }));
}
export const STANCES = [
  { id: 'embrace', label: 'Embrace what the convention did', preview: 'Accept the floor\'s verdicts as the party\'s policy. A point in your favour, and the defeats you took count half. You are bound by what you accept.' },
  { id: 'finesse', label: 'Finesse it', preview: 'Praise the debate, commit to nothing. The safe course: whatever the speech earns or costs is cut by a quarter.' },
  { id: 'defy', label: 'Defy the floor', preview: 'Tell them where they are wrong. A strong speech counts half again as much; a weak one makes every defeat on the floor half again as costly.' },
];
export const speechVerdict = (band) => ({ triumph: 'The hall was on its feet for the last minute and stayed there.', success: 'A strong speech: it was interrupted by applause where it was meant to be.', desk: 'A sound speech. Nobody will quote it and nobody will hold it against the leader.', muddle: 'The speech lost the hall in the middle and never quite got it back.', flop: 'The speech fell flat, in front of every camera in the country.', backfire: 'The speech fell flat, in front of every camera in the country.' }[band] || 'The speech was heard.');

// ------------------------------------------------------------------------------------------------ Sunday: the count
/** The count as it is read out: region by region, with the running figure. */
export function countLines(state, world, conv) {
  const v = conv.vote;
  if (!v) return [];
  let a = 0, n = 0;
  const out = v.regions.map((g) => { a += g.approve; n += g.approve + g.disapprove; const run = Math.floor((a * 1000) / n) / 10; return { region: regionName(g.region).replace(/^the /, 'The '), approve: g.approve, disapprove: g.disapprove, running: run, side: run <= 50 ? 'out' : run < 70 ? 'weak' : 'safe' }; });
  return out;
}
const RESULT_LINE = {
  safe: [(F, v) => `${num(v.approve)} approve, ${num(v.disapprove)} disapprove: ${v.pct} per cent. The hall is up before the chairman has finished the figure, and ${F.leader} is pulled to the microphone by the people nearest.`, (F, v) => `The chief returning officer reads it twice because of the noise: ${v.pct} per cent. ${F.leaderSur}'s organisers, who promised seventy and prayed for it, are embracing at the back of the hall.`],
  weak: [(F, v) => `${num(v.approve)} approve, ${num(v.disapprove)} disapprove: ${v.pct} per cent. There is applause, and under it the sound of ${num(F.delegates)} people doing the same subtraction. It is more than half. It is less than seventy. Everyone in the hall knows what that has meant before.`, (F, v) => `${v.pct} per cent. The head table applauds first. ${F.leader} smiles for the cameras and does not go to the microphone; the organisers at the back are not looking at each other.`],
  out: [(F, v) => `${num(v.approve)} approve, ${num(v.disapprove)} disapprove: ${v.pct} per cent. Nobody applauds. Under the party's rule a leader at half or less is leader no longer, from the moment the figure is read, and the chairman, after a silence, says so.`, (F, v) => `${v.pct} per cent. A sound goes through ${F.hall} that is not a cheer and not a groan. The chairman reads the article of the constitution aloud: at fifty per cent or less the office of leader is vacant. ${F.leader} is already walking off the platform.`],
};
const SPLIT = [(v) => `Members ${v.members.pct} per cent, caucus ${v.caucus.pct}: the people who work beside the leader every day were ${v.caucus.pct < v.members.pct ? 'harder on' : 'kinder to'} ${'the leader'} than the people who see the leader twice a year.`, (v) => `The caucus ballots, counted apart, came to ${v.caucus.pct} per cent against ${v.members.pct} among the riding delegates.`];
export function resultText(state, world, conv) {
  const F = convFacts(state, world, conv), v = conv.vote;
  const out = [pick(state, conv, `result.${v.band}`, RESULT_LINE[v.band])(F, v)];
  if (Math.abs(v.caucus.pct - v.members.pct) >= 8) out.push(pick(state, conv, 'split', SPLIT)(v));
  return out;
}
/** The morning after, by what was decided. */
export function aftermathText(state, world, conv) {
  const F = convFacts(state, world, conv), am = conv.aftermath, v = conv.vote;
  if (!am) return [];
  const ch = listOf((am.challengers || []).map((c) => c.name));
  const she = F.leaderShe ? 'she' : 'he', her = F.leaderShe ? 'her' : 'his';
  const out = [];
  if (am.decision === 'out') {
    out.push(`${F.leader} is out. The national executive met in a room behind the platform within the hour and named ${am.interimName || 'an interim leader'} to lead the party until a convention chooses a successor. ${am.interimName ? `${am.interimName.split(' ').slice(-1)[0]} will not be a candidate` : 'The interim leader will not be a candidate'}; the leadership race is open.`);
    if (am.caretaker) out.push(`${F.leader} remains Prime Minister for now: the Governor General's first minister is not changed by a party's ballot. ${cap(she)} told the cameras ${she} will advise no election and take no new policy to cabinet, and will hand over the seals the day the party has a leader.`);
    if (am.player) out.push('You are still the member you were on Friday, with the same seat and the same telephone. The party is choosing a leader, and nothing in its rules says the last one may not stand.');
  } else if (am.decision === 'resigns') {
    out.push(am.otherCause ? `${F.leader} surprised the hall: confirmed with ${v.pct} per cent, ${she} announced ${she} will step down all the same once a successor is chosen. "The party has been generous. I intend to leave while it still is."` : `${F.leader} came back to the platform ${am.forced ? 'three months later' : am.settledWeek === am.week ? 'within the hour' : 'after a week of telephone calls'} and said what the hall expected: ${v.pct} per cent is not enough to lead a party into an election, and ${she} will step down when a successor is chosen.${am.rerun ? ` Then the surprise: ${she} will be a candidate in the race ${she} has just opened, "to let the whole membership answer the question".` : ''}`);
  } else if (am.decision === 'stays') {
    out.push(`${F.leader} will stay. "${v.pct} per cent is a majority in any language," ${she} told the press, and ${her} staff repeated it down the corridor. ${ch ? `${ch} did not applaud; by Monday each of them had an office and a telephone list.` : 'The caucus did not applaud.'} The party leaves ${F.city} with a leader it has measured and found short.`);
  } else if (am.decision === 'consulting') {
    out.push(`${F.leader} thanked the delegates, said ${she} would "reflect, with ${her} family and ${her} caucus", and left by the kitchen. ${ch ? `${ch} stayed in the lobby, available to every microphone.` : ''} The party will know within a fortnight.`);
  } else if (am.decision === 'player_pending') {
    out.push(`${v.pct} per cent. It is yours to decide, and nobody will decide it for you: the constitution removes a leader at half, and says nothing about the ground between half and seventy except what every leader before you has understood it to mean. ${ch ? `${ch} are in the lobby, being available.` : ''}`);
  } else {
    out.push(`${F.leader} is confirmed, and the party knows it. ${v.pct >= 85 ? 'There was no second story for the press to write.' : `The ${num(v.disapprove)} who voted the other way have until Monday to decide whether they meant it.`}${(am.plotters || []).length ? ` ${listOf(am.plotters.map((c) => c.name))}, who let it be known all weekend that the leader could not survive, found on Monday that the critic's portfolio each of them held had been given to someone else.` : ''}`);
    if (am.playerPaid) out.push(`You organised against a leader the convention kept. The leader's office does not shout; your calls are returned by junior staff now, the whip has stopped asking your opinion${am.playerLostPost ? ', and your post has gone to a loyalist' : ''}.`);
  }
  return out;
}
/** Honest advice to a player leader in the weak band, from named staff. */
export function leaderAdvice(state, world, conv) {
  const F = convFacts(state, world, conv), v = conv.vote, am = conv.aftermath;
  const chief = person(state, world, `${conv.id}-chief`, { region: F.region }), pollster = person(state, world, `${conv.id}-pollster`, { region: 'Ontario' });
  const ch = listOf((am?.challengers || []).map((c) => c.name)) || 'your critics';
  return [
    { who: chief.name, role: 'your chief of staff', text: v.pct >= 62 ? `"You have nearly two in three. Stay, and say so tonight before anyone else gets to a microphone. It will cost you: the caucus will be weaker behind you and ${ch} will not stop. But a leader who resigns at ${v.pct} teaches every leader after you to resign at seventy."` : `"I will not lie to you. At ${v.pct} every week from now is a week of this. You can stay, and they will come for you at the first lost by-election. Or you can resign tonight and run again, and make them beat you in the open."` },
    { who: pollster.name, role: 'the party\'s pollster', text: `"The members who voted against you are not going to vote for you in six months because you waited. If you stay: security down, the caucus split, and ${ch} organising. If you go and stand again, you start as the best-known name in the race and you carry the number ${v.pct} around your neck. If you go and do not stand, you are a former leader at ${state.player.age || 'your'}${state.player.age ? '' : ' age'}, with a seat, a name and a party that will owe you something."` },
  ];
}
/** The status of the party's convention in one or two lines, for the game master's context. */
export function statusLines(state, world, conv, { own = true } = {}) {
  const F = convFacts(state, world, conv);
  const out = [];
  const t = conv.week - state.week;
  if (conv.status === 'held') {
    const fr = floorRecord(conv), v = conv.vote, am = conv.aftermath || {};
    const carried = paperOf(conv).filter((x) => x.result?.carried).slice(0, 3).map((x) => `${x.noun} (${x.result.pct}%)`);
    out.push(`Policy convention: the ${F.party} met in ${F.city} (${F.hall}) ${state.week - conv.week <= 1 ? 'this weekend' : `${state.week - conv.week} weeks ago`}; passed: ${carried.join(', ') || 'little'}; the leadership won ${fr.wins} and lost ${fr.losses} floor votes${fr.lost.length ? ` (lost on ${fr.lost.slice(0, 2).map((x) => x.noun).join(', ')})` : ''}; ${F.leader}'s speech ${conv.speech?.unheard ? 'was not given' : `was ${{ triumph: 'a triumph', success: 'strong', desk: 'sound', muddle: 'weak', flop: 'a failure' }[conv.speech?.band] || 'sound'} (${conv.speech?.stance === 'defy' ? 'defied the floor' : conv.speech?.stance === 'embrace' ? 'embraced the floor\'s verdicts' : 'finessed the floor\'s verdicts'})`}; approval vote ${v.approve} of ${v.valid}, ${v.pct} per cent (members ${v.members.pct}, caucus ${v.caucus.pct}); outcome: ${{ out: `leader removed automatically (50 or less); interim leader ${am.interimName || 'named'}; leadership race open${am.caretaker ? '; stays Prime Minister as caretaker until a successor is chosen' : ''}`, resigns: `leader resigning${am.rerun ? ' and standing again' : ''}`, stays: 'leader staying on, weakened; challengers organising', consulting: 'leader consulting; decision within two weeks', player_pending: 'the leader (the player) has not yet said whether to resign or stay', confirmed: 'leader confirmed and strengthened' }[am.decision] || 'decided'}.`);
  } else if (conv.host) {
    const top = paperOf(conv).slice(0, 3).map((x) => `${x.no} ${x.noun}`);
    out.push(`Policy convention: the ${F.party} meet in ${F.city} (${F.hall}) ${t <= 0 ? 'this weekend' : `in ${t} week${t === 1 ? '' : 's'}`}${top.length ? `; on the order paper: ${top.join('; ')}` : conv.resolutions.length ? `; ${conv.resolutions.length} resolutions filed` : ''}${conv.firstEstimate ? `; organisers put approval of ${F.leader} at ${conv.firstEstimate.lo} to ${conv.firstEstimate.hi} per cent (out at 50 or less; expected to resign under 70)` : ''}.`);
  } else if (conv.bids.length) out.push(`Policy convention: the ${F.party} meet on the weekend of ${convDays(conv)[0]}; ${listOf(conv.bids.filter((b) => b.status !== 'cut').map((b) => CITY_BY_ID[b.city]?.name || 'a city'))} are bidding to host; the national executive ${conv.status === 'bidding' ? 'shortlists' : 'votes'} in ${Math.max(1, (conv.status === 'bidding' ? conv.ms.shortlist : conv.ms.award) - state.week)} weeks.`);
  return out;
}
export { cap, regionName, num, pick, vp };
