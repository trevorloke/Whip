// The coverage and the talk of a policy convention (owner, 7 Dec): long newspaper pieces for each of the three days,
// a column, the host city's paper, the other parties' reaction, the contest for the host city and the order paper as
// news; the graphics the newscasts carry (the floor fight, the count against the 50 and 70 lines); and the threads of
// the convention's own forum (the resolutions book, the delegates' talk, the daily threads). Written from the state of
// the game; each outlet writes its own piece (the picks are keyed by outlet, convention and week), and nothing here
// touches the no-repeat memory, so it can be asked for as often as a page is drawn.
import { round, lowerKeep } from './util.js';
import { partyName, theParty, nameOf, listOf, convDates, convDays, person } from './conventions.js';
import { floorRecord, paperOf, keyResolutions, fileOf, estimate, committeeOf } from './convfloor.js';
import { convFacts, regionName, num, cap } from './convlines.js';
import { CITY_BY_ID, WORKSHOPS } from './rules/conventions.js';

const hash = (...parts) => { let h = 2166136261; for (const c of parts.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
const pk = (arr, ...key) => (arr && arr.length ? arr[hash(...key) % arr.length] : '');
const sur = (n) => String(n || '').split(' ').slice(-1)[0];
const firstS = (t, n = 2) => String(t || '').split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St))(?<=[.!?])\s+/).slice(0, n).join(' ');
const lc = (t) => lowerKeep(String(t));
/** What a speaker said, without the self-introduction at the microphone. */
const saidBy = (l) => { let t = String(l.text || ''); const intro = `${l.name}, ${l.role}`; const i = t.indexOf(intro); if (i >= 0 && i < 20) t = t.slice(i + intro.length).replace(/^[^.]*\.\s*/, ''); return firstS(t.replace(/^Mr\. Chairman,\s*/, '').replace(/^(.)/, (m) => m.toUpperCase()), 2); };
const NICK = { PC: 'Tories', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes' };
const ADJ = { PC: 'Tory', LIB: 'Liberal', NDP: 'NDP', SC: 'Social Credit' };
const adj = (state, k) => ADJ[k] || state.parties?.[k]?.short || 'party';
const nick = (state, k) => NICK[k] || state.parties?.[k]?.nickname || state.parties?.[k]?.short || 'party';
const told = (conv, beat) => conv.scene?.beats?.[beat]?.told || null;
const RULE = ['Under the party\'s constitution a leader who wins the approval of half the delegates or fewer is out on the spot; anything short of seventy per cent has, by custom, been read as notice to quit.', 'The rule is simple and the custom is not: at fifty per cent or less the leadership is vacant the moment the figure is read, and no leader in memory has stayed comfortable under seventy.', 'Two numbers govern the weekend. At fifty or below, the leader is gone by the party\'s own rule. Below seventy, the leader is expected to ask whether to stay.'];

/** Conventions that are news this turn: held this week or last, or a step taken this week or last. */
function inTheNews(state) {
  const wk = state.week;
  return (state.conventions?.list || []).filter((c) => c.status !== 'cancelled' && (c.status === 'held' ? c.heldWeek >= wk - 1 : (c.news || []).some((n) => n.week >= wk - 1)));
}

// ------------------------------------------------------------------------------------------------ the three days, as the papers had them
function fridayStory(state, world, c, F, o) {
  const paper = paperOf(c), keys = keyResolutions(c);
  const ws = told(c, 'workshops');
  const dead = paper.filter((x) => x.status === 'killed'), merged = paper.filter((x) => x.composite), amended = paper.filter((x) => x.amended && !x.composite);
  const mood = c.scene?.beats?.arrive?.mood ?? 55;
  const e = c.firstEstimate;
  return {
    headline: pk([`${F.nick} open in ${F.city} with ${paper.length} resolutions and one question`, `${F.city} fills as ${F.nick} gather; workshops thin the order paper`, `${F.leaderSur}'s weekend begins: ${F.nick} convene in ${F.city}`], o, c.id, 'fri'),
    deck: `${num(F.delegates)} delegates; the vote on the leader is Sunday`, topic: 'convention', kicker: 'CONVENTION',
    body: [
      `${num(F.delegates)} ${adj(state, c.party)} delegates opened their policy convention at ${F.hall} in ${F.city} on Friday in a mood that people who have attended many of them called ${mood >= 62 ? 'the best in years' : mood >= 42 ? 'businesslike and a little wary' : 'the worst they could remember'}. The official business is ${paper.length} resolutions. The unofficial business is Sunday's secret ballot on the leadership of ${F.leader}${e ? `, which organisers on both sides put at somewhere between ${e.lo} and ${e.hi} per cent before the first gavel fell` : ''}.`,
      pk(RULE, o, c.id),
      `${F.inGov ? `${F.leaderSur} arrives as Prime Minister, with ${F.seats} seats${F.minority ? ' and no majority' : ''}` : `${F.leaderSur} arrives with ${F.seats} seats in the House`} and the party at ${F.poll} per cent in the published polls, ${F.pollUp >= 2 ? `up from ${F.lastVote} at the last election, which is the best argument ${F.leaderShe ? 'her' : 'his'} people have` : F.pollUp <= -2 ? `down from ${F.lastVote} at the last election, which is the only argument ${F.leaderShe ? 'her' : 'his'} critics need` : `about where the last election left it`}.`,
      dead.length || merged.length || amended.length ? `Friday belonged to the policy workshops, where texts are amended, merged or quietly put to death before the full convention sees them. ${dead.length ? `${cap(listOf(dead.slice(0, 3).map((x) => `the resolution on ${x.noun} from ${x.sponsor.name}`)))} did not survive${dead.length > 3 ? `, nor did ${dead.length - 3} others` : ''}. ` : ''}${merged.length ? `Rival texts on ${listOf(merged.slice(0, 2).map((x) => x.noun))} were sent out of the room with their movers and came back as ${merged.length === 1 ? 'a composite' : 'composites'}. ` : ''}${amended.length ? `The hardest language on ${listOf(amended.slice(0, 2).map((x) => x.noun))} was struck on a show of hands.` : ''}`.trim() : 'Friday belonged to the policy workshops, which reported every text on the order paper to the floor without amendment: a sign either of harmony or of an appetite to have the fights in public.',
      keys.length ? `Saturday's plenary will debate ${listOf(keys.map((x) => `${lc(x.short)} (moved by ${x.sponsor.name}${x.leaderSide < 0 ? ', against the wishes of the leader\'s office' : x.leaderSide > 0 ? ', with the blessing of the leader\'s office' : ''})`))}. ${keys.some((x) => x.leaderSide < 0) ? `The leadership has let it be known which of those it wants defeated, and the delegates have let it be known that they noticed.` : 'The leader\'s office professes itself relaxed about all of them.'}` : null,
      pk([`The hospitality suites at ${F.hotel} were full by ten. So, reporters noted, was a room on the ninth floor to which the leader's staff were not invited.`, `By midnight the convention had moved upstairs to the suites of ${F.hotel}, where the counting that matters is done with a drink in the other hand.`, `Mayor ${F.mayor} welcomed the delegates to ${F.city}; the delegates, for their part, had found the hospitality suites of ${F.hotel} before the speeches ended.`], o, c.id, 'suite'),
    ].filter(Boolean),
  };
}
function saturdayStory(state, world, c, F, o) {
  const keys = keyResolutions(c).filter((x) => x.result);
  const fr = floorRecord(c);
  const odds = keys.filter((x) => x.result.atOdds);
  const big = keys.slice().sort((a, b) => Math.abs(50 - a.result.pct) - Math.abs(50 - b.result.pct))[0] || keys[0];
  const lost = fr.lost.find((x) => keys.includes(x));
  const headline = !keys.length ? `${F.nick} plenary: a quiet Saturday in ${F.city}` : lost ? pk([`${F.leaderSur} loses the floor on ${lost.noun}`, `${F.nick} delegates defy ${F.leaderSur} on ${lost.noun}`, `A defeat for ${F.leaderSur}: convention ${lost.result.carried ? 'passes' : 'rejects'} ${lost.noun} text`], o, c.id, 'sat') : odds.length ? `${F.nick} caucus and members split on ${odds[0].noun}` : pk([`${F.nick} settle ${big.noun} by ${big.result.yes} to ${big.result.no}`, `${F.leaderSur} carries the floor in ${F.city}`, `${F.nick} plenary: ${keys.filter((x) => x.result.carried).length} carried, ${keys.filter((x) => !x.result.carried).length} lost`], o, c.id, 'sat');
  const para = (x, i) => {
    const lines = told(c, `plenary${x.plenary}`)?.lines || [];
    const pro = lines.find((l) => l.side === 'for' && l.mic !== 'mover'), con = lines.find((l) => l.side === 'against');
    const R = x.result;
    return `${pk(['The convention then turned to', 'Next came', 'The longest line at the microphones was for', 'The hall filled again for'], o, x.id, i)} ${lc(x.short)}: a resolution from ${x.sponsor.name} of ${x.sponsor.role.replace(/^MP, /, '')} that the party ${x.clause.replace(/^stand by the party's position: to /, 'stand by its position, to ')}. ${con ? `${con.name}, ${con.role}, spoke against: "${saidBy(con)}" ` : ''}${pro ? `${pro.name} answered for the movers: "${saidBy(pro)}" ` : ''}It ${R.carried ? 'carried' : R.pct > 50 ? 'won a majority but fell short of the two-thirds a constitutional change needs' : 'was lost'}, ${num(R.yes)} to ${num(R.no)}${R.atOdds ? `, with the caucus on the other side of it: members ${Math.round(R.members)} per cent in favour, caucus ${Math.round(R.caucus)}` : ''}.${x.leaderSide && !R.compromise ? ` ${(x.leaderSide > 0) === R.carried ? 'The leader\'s office had wanted that result.' : 'The leader\'s office had worked for the opposite.'}` : R.compromise ? ' The text was a compromise brokered in a corridor during the debate.' : ''}${x.playerAct && x.playerAct !== 'listen' && state.player.party === c.party ? ` ${state.player.name} ${{ for: 'spoke for it', against: 'spoke against it', defend: 'defended the leadership\'s position at the microphone', embarrass: 'attacked the leadership\'s position at the microphone', amend: 'moved the amendment', broker: 'was the broker', organise: 'worked the tables', bloc_for: 'raised the affiliated unions\' card for it', bloc_against: 'raised the affiliated unions\' card against it' }[x.playerAct] || 'took part'}.` : ''}`;
  };
  return {
    headline, deck: `Leadership ${fr.wins} wins, ${fr.losses} defeats on the floor`, topic: 'convention', kicker: 'CONVENTION',
    body: [
      keys.length ? `The ${adj(state, c.party)} convention spent Saturday at the microphones of ${F.hall}, and by the time the chairman adjourned the plenary the leadership of ${F.leader} had ${fr.losses === 0 ? 'not lost a vote' : fr.wins === 0 ? 'not won one' : `won ${fr.wins} of the day's tests and lost ${fr.losses}`}.` : `The ${adj(state, c.party)} convention spent Saturday in plenary at ${F.hall} with little left to fight about.`,
      ...keys.map(para),
      odds.length ? `What the cameras wanted, they got ${odds.length === 1 ? 'once' : `${odds.length} times`}: the front rows, where the members of Parliament sit, voting one way while the hall behind them voted the other. A caucus that must defend on Monday what it opposed on Saturday is not a comfortable caucus.` : null,
      pk([`Saturday night is for the count rooms. ${F.leaderSur}'s organisers have a floor of ${F.hotel} and a bank of telephones; so do the people who would like a different leader, and both were lit past two.`, `After the banquet the organisers went to work. Every delegate who wavered on the floor today will have had a telephone call tonight from somebody, and the unluckier ones from both sides.`], o, c.id, 'night'),
    ].filter(Boolean),
  };
}
function sundayStory(state, world, c, F, o) {
  const v = c.vote, am = c.aftermath || {}, sp = c.speech || {};
  const lines = (told(c, 'speech')?.lines || []).map((l) => l.text);
  const after = told(c, 'after')?.paras || [];
  const she = F.leaderShe ? 'she' : 'he';
  const carried = paperOf(c).filter((x) => x.result?.carried);
  const headline = v.band === 'out' ? pk([`${F.nick} turn out ${F.leaderSur}: ${v.pct} per cent`, `${F.leaderSur} is out: delegates give ${v.pct} per cent`, `${v.pct} per cent: ${F.nick} remove their leader`], o, c.id, 'sun') : v.band === 'weak' ? pk([`${F.leaderSur} gets ${v.pct} per cent, and a question`, `${v.pct} per cent for ${F.leaderSur}: enough to stay, not enough to rest`, `${F.nick} wound their leader: ${v.pct} per cent`], o, c.id, 'sun') : pk([`${F.leaderSur} confirmed with ${v.pct} per cent`, `${F.nick} give ${F.leaderSur} ${v.pct} per cent`, `${F.leaderSur} leaves ${F.city} stronger: ${v.pct} per cent`], o, c.id, 'sun');
  return {
    headline, deck: `${num(v.approve)} approve, ${num(v.disapprove)} disapprove; members ${v.members.pct}, caucus ${v.caucus.pct}`, topic: 'convention', kicker: 'CONVENTION',
    body: [
      `${num(v.approve)} delegates of ${num(v.valid)} approved of ${F.leader}'s leadership of ${theParty(state, c.party)} in a secret ballot at ${F.hall} on Sunday: ${v.pct} per cent. ${v.band === 'out' ? `Under the party's constitution that is the end of it. At half or less the leadership is vacant, and it was vacant from the moment the returning officer read the figure.` : v.band === 'weak' ? `It is a majority, and it is short of the seventy per cent that every leader's organisers privately call the floor.` : `It is comfortably over the seventy per cent that leaders' organisers treat as the line between a mandate and a problem.`}`,
      sp.unheard ? `${F.leaderSur} did not address the convention before the vote. The chairman called ${F.leaderShe ? 'her' : 'him'}; the band played; the lectern stayed empty, and the delegates marked their ballots on a leader they had not heard.` : `Before the ballot ${F.leaderSur} spoke for forty minutes. ${{ embrace: `${cap(she)} took the floor's verdicts as the party's own`, finesse: `${cap(she)} thanked the floor for its advice and committed to none of it`, defy: `${cap(she)} told the floor where ${she} thought it was wrong` }[sp.stance] || `${cap(she)} spoke to the party and to the cameras`}, in ${{ triumph: 'the speech of a career', success: 'a speech that was interrupted by applause where it was meant to be', desk: 'a sound, careful speech that nobody will quote in a year', muddle: 'a speech that lost the hall in the middle and never quite recovered it', flop: 'a speech that fell flat in front of every camera in the country', backfire: 'a speech that fell flat in front of every camera in the country' }[sp.band] || 'a careful speech'}.`,
      ...(lines.length ? lines.slice(0, 1).concat(lines.slice(1, -1).filter((_, i) => i % 2 === 0).slice(0, 2), lines.slice(-1)).map((t, i) => (i === 0 ? `"${t}"` : `${pk(['And later:', 'On the party\'s policy:', 'To the caucus in the front rows:', 'Near the end:'], o, c.id, i)} "${t}"`)) : []),
      `The count came in by region: ${v.regions.map((g) => `${regionName(g.region).replace(/^the /, '')} ${g.approve} to ${g.disapprove}`).join('; ')}. ${Math.abs(v.caucus.pct - v.members.pct) >= 6 ? `The caucus ballots, counted apart, were ${v.caucus.pct < v.members.pct ? 'colder' : 'warmer'} than the hall's: ${v.caucus.pct} per cent of the members of Parliament and senators against ${v.members.pct} of the riding delegates.` : `Caucus and riding delegates voted much alike: ${v.caucus.pct} and ${v.members.pct} per cent.`}`,
      ...after,
      carried.length ? `The delegates also leave ${F.city} having changed what the party stands for. Carried over the three days: ${listOf(carried.slice(0, 4).map((x) => `${lc(x.short)} (${x.result.pct} per cent${x.result.bound ? ', binding on the platform' : ''})`))}.` : `The delegates carried none of the contested resolutions; the party's policy leaves ${F.city} as it arrived.`,
      state.player.party === c.party && state.player.position !== 'media' && c.scene?.attend && c.scene.attend !== 'tv' ? `${state.player.name} was ${state.parties[c.party].leaderId === state.player.id || am.leader === state.player.id ? 'the leader on the ballot' : 'on the floor throughout'}.` : null,
    ].filter(Boolean),
  };
}
function columnStory(state, world, c, F, o) {
  const v = c.vote, fr = floorRecord(c), am = c.aftermath || {};
  const thesis = v.band === 'out' ? [`Parties do not remove leaders; they let them leave. The ${F.nick} have just done the other thing, in public, by ${num(v.disapprove)} votes, and they will be explaining it for a year.`, `There is no kind way to count ${v.pct} per cent. ${F.leaderSur} asked the question and the party answered it.`] : v.band === 'weak' ? [`${v.pct} per cent is the cruellest number a convention can deliver. It is too high to end the argument and too low to win it.`, `A leader with ${v.pct} per cent has the job and not the party. ${F.leaderSur} must now decide which of those ${F.leaderShe ? 'she' : 'he'} came to ${F.city} for.`] : [`${F.leaderSur} needed seventy and has ${v.pct}. In this trade that is the difference between being asked questions and being asked to leave.`, `The plotters had three days, a floor of the hotel and a blackboard. They produced ${num(v.disapprove)} ballots. It was not enough, and they know whose telephone will stop ringing first.`];
  return {
    headline: pk([`What ${v.pct} per cent means`, `The arithmetic of ${F.city}`, `${F.leaderSur}'s number`], o, c.id, 'col'), deck: null, topic: 'convention', kicker: 'ANALYSIS',
    body: [
      pk(thesis, o, c.id),
      fr.losses ? `Look past the ballot to the floor. On ${listOf(fr.lost.slice(0, 2).map((x) => x.noun))} the delegates ${fr.losses === 1 ? 'voted' : 'twice voted'} against the wishes of their own leader's office. ${c.speech?.stance === 'embrace' ? `${F.leaderSur} swallowed it from the podium, which cost pride and saved votes.` : c.speech?.stance === 'defy' ? `${F.leaderSur} told them so to their faces, which is either leadership or the lack of a counting room.` : `${F.leaderSur} thanked them for their advice, and everyone in the hall knew what that meant.`}` : `The floor gave the leadership no trouble worth the name, which tells you the fight was never about policy. It was about ${F.poll} per cent in the polls.`,
      paperOf(c).some((x) => x.result?.atOdds) ? 'The more lasting news may be the picture of the caucus sitting down while the membership stood up. A party can survive a wounded leader. It has a harder time when the people who go to the House and the people who knock on the doors want different things.' : 'Caucus and membership voted together all weekend, and a party that does that can survive nearly anything else.',
      F.inGov ? `For the government the consequence is immediate. ${v.band === 'safe' ? 'The Prime Minister goes back to the House with the one thing a minority cannot buy: a party that has publicly said it wants him there.' : v.band === 'weak' ? 'Every minister will now be asked, in every scrum, whether the Prime Minister should stay, and the honest ones will take a second too long to answer.' : 'The country has a caretaker for a Prime Minister and a governing party choosing a new one, and the opposition has an afternoon of Question Period that writes itself.'}` : `For the ${F.govNick} across the floor the lesson is the usual one: ${v.band === 'safe' ? `they will face ${F.leaderSur} at the next election, and ${F.leaderShe ? 'she' : 'he'} will arrive with ${F.leaderShe ? 'her' : 'his'} party behind ${F.leaderShe ? 'her' : 'him'}` : v.band === 'weak' ? `they face a leader who will spend the next six months looking over ${F.leaderShe ? 'her' : 'his'} shoulder` : 'they do not yet know whom they will face, which is a comfort only until the new one is chosen'}.`,
      pk(['Conventions are where parties tell themselves the truth, once every two years, in a hired hall. This one was unusually candid.', 'The delegates go home on the morning flights. The number goes with them, and it will be on the table at every caucus meeting until the next one.', 'It was, in the end, a secret ballot. That is why it is believed.'], o, c.id, 'kick'),
    ],
  };
}
function hostStory(state, world, c, F, o) {
  const bid = c.bids.find((b) => b.status === 'won');
  const chair = bid?.chair?.name || 'the bid committee\'s chairman';
  return {
    headline: pk([`${F.city} counts the take as the ${F.nick} go home`, `Three days, ${num(F.delegates)} guests: what the convention left in ${F.city}`, `From ${F.paper}: the weekend ${F.city} hosted a party's quarrel`], o, c.id, 'host'), deck: `${cap(F.hotel)} was full; so were the taxis`, topic: 'convention', kicker: 'CONVENTION',
    body: [
      `For three days ${F.city} was the capital of one party's troubles and triumphs, and the city's hoteliers are not complaining. ${cap(F.hotel)} was sold out from Thursday; the restaurants within walking distance of ${F.hall} ran out of tables on Saturday night; and the taxi drivers, who hear everything, report that the delegates tipped ${c.vote?.band === 'safe' ? 'like winners' : 'like people with something on their minds'}.`,
      `${chair}, who ${bid?.player?.role === 'lead' && state.player.name === chair ? 'chaired' : 'led'} the committee that brought the convention here${c.award?.runnerUp ? ` over ${CITY_BY_ID[c.award.runnerUp]?.name}` : ''}, put the weekend's worth to the city at ${pk(['close to a million dollars', 'three-quarters of a million dollars', 'more than the bid cost by a factor of twenty'], o, c.id)}. "They came, they argued, they spent," ${bid?.chair?.gender === 'f' ? 'she' : 'he'} said. "We would have them back, and we have told the other parties so."`,
      `Mayor ${F.mayor} ${c.scene?.beats?.arrive?.welcome === 'pointed' ? 'used the welcome to remind the delegates what the city wants from Ottawa, and was applauded for it by everyone but the head table' : 'welcomed the delegates on Friday and stayed out of their arguments thereafter'}. What the city made of the politics is another matter: the party is ${F.gap >= 0 ? 'ahead' : 'behind'} in ${regionName(F.region)}, and ${F.leaderSur}'s ${c.vote?.pct} per cent was the talk of every lunch counter on Monday.`,
    ],
  };
}
function rivalStory(state, world, c, F, o) {
  const v = c.vote, fr = floorRecord(c);
  const others = Object.keys(state.parties).filter((k) => k !== c.party && k !== 'OTH' && !['defunct', 'merged'].includes(state.parties[k].status) && (state.parties[k].seats || 0) > 0).slice(0, 3);
  const quote = (k, i) => {
    const who = nameOf(state, world, state.parties[k].leaderId) || `a spokesman for the ${nick(state, k)}`;
    const gov = state.government?.party === k;
    const said = v.band === 'out' ? [`"They have told the country they cannot choose a leader. The country will draw its own conclusion about whether they can choose a government."`, `"I take no pleasure in it. I will say that a party which removes its leader on a Sunday is not ready to run anything on a Monday."`] : v.band === 'weak' ? [`"${v.pct} per cent. A third of ${F.leaderShe ? 'her' : 'his'} own party does not want ${F.leaderShe ? 'her' : 'him'}. Why should the country?"`, `"We will face whoever they send. On the evidence of this weekend they are not sure themselves who that is."`] : [`"They have settled their leadership. Now perhaps they will tell us what they would actually do."`, `"I congratulate ${F.leaderSur}. I notice the resolutions ${F.leaderShe ? 'she' : 'he'} will now have to explain."`];
    return `${who}${gov ? ', for the government' : ''}: ${said[(hash(o, c.id) + i) % said.length]}`;
  };
  if (state.player.party !== c.party && state.player.position !== 'media' && c.scene?.reacts && Object.keys(c.scene.reacts).length) others.length = Math.min(others.length, 2);
  return {
    headline: pk([`Other parties read the ${F.city} result their own way`, `Rivals on ${F.leaderSur}'s ${v.pct} per cent`, `From across the floor: reaction to the ${adj(state, c.party)} convention`], o, c.id, 'rival'), deck: null, topic: 'convention', kicker: 'CONVENTION',
    body: [
      `The other parties spent the weekend pretending not to watch the ${adj(state, c.party)} convention in ${F.city} and Monday morning explaining what it meant.`,
      ...others.map(quote),
      state.player.party !== c.party && state.player.position !== 'media' && c.scene?.reacts && Object.keys(c.scene.reacts).length ? `${state.player.name} was among those who had something to say while the convention was still sitting.` : null,
      fr.lost.length ? `Researchers in every other party's office were reported to be reading the text the delegates passed on ${fr.lost[0].noun}, over the objections of the leader's office, with particular care.` : `There was less for the researchers than they had hoped: the resolutions the delegates carried were, for the most part, ones the leadership can defend.`,
    ].filter(Boolean),
  };
}

// ------------------------------------------------------------------------------------------------ before the weekend, as news
function stepStory(state, world, c, F, o) {
  const last = (c.news || []).filter((n) => n.week >= state.week - 1).slice(-1)[0];
  if (!last) return null;
  const pn = adj(state, c.party);
  const cityName = (id) => CITY_BY_ID[id]?.name || 'a city';
  const live = c.bids.filter((b) => b.status !== 'cut');
  if (last.kind === 'call') return { headline: `${cap(F.nick)} set their convention for ${convDates(c).replace(/,? \d{4}$/, '')}; cities invited to bid`, deck: null, topic: 'convention', kicker: 'CONVENTION', body: [`${cap(theParty(state, c.party))} will hold its policy convention on the weekend of ${convDates(c)}, the party's national office announced, and has invited cities to bid for it. About ${num(c.delegates)} delegates are expected.`, `The convention will debate resolutions from the riding associations and the caucus, hear ${F.leader}, and then do what the party's constitution requires every two years: vote by secret ballot on whether it approves of its leader. ${pk(RULE, o, c.id)}`, `${F.inGov ? 'A governing party\'s convention is a hazard for a Prime Minister' : 'An opposition party\'s convention is a hazard for its leader'}: the party stands at ${F.poll} per cent in the polls against ${F.lastVote} at the last election.`] };
  if (last.kind === 'bids' || last.kind === 'bid-entered') return { headline: pk([`${live.length} cities court the ${F.nick}`, `${listOf(live.slice(0, 3).map((b) => cityName(b.city)))} bid for ${pn} convention`], o, c.id, 'bids'), deck: `The national executive shortlists in ${Math.max(1, c.ms.shortlist - state.week)} weeks`, topic: 'convention', kicker: 'CONVENTION', body: [`${cap(String(live.length === 3 ? 'three' : live.length === 4 ? 'four' : live.length === 5 ? 'five' : 'six'))} cities have filed bids to host the ${pn} policy convention of ${convDates(c)}, and the arguments for each are as much about votes as about ballrooms.`, ...live.map((b) => { const ct = CITY_BY_ID[b.city]; return `${ct.name} offers ${ct.hall} and ${num(ct.rooms)} hotel rooms, led by ${ct.hotel}, and a guarantee of $${num(b.guarantee)}. Its committee is chaired by ${b.chair.name}${b.chair.player ? `, ${state.player.name === b.chair.name ? 'who put the city forward' : ''}` : ''}, with Mayor ${b.people.mayor.name} behind it. ${b.reasons.length ? `The political case: ${b.reasons[0]}.` : 'The case is the hall and the money.'}`; }), `The choice belongs to the party's ${c.exec.length}-member national executive, which will cut the field to a shortlist, send two of its members to walk the halls, and vote.`] };
  if (last.kind === 'shortlist' || last.kind === 'visit') { const short = c.bids.filter((b) => b.status === 'short'); const cut = c.bids.filter((b) => b.status === 'cut'); return { headline: last.kind === 'visit' ? `${pn} executive tours ${listOf(short.map((b) => cityName(b.city)))}` : `${listOf(short.map((b) => cityName(b.city)))} make ${pn} shortlist`, deck: cut.length ? `${listOf(cut.map((b) => cityName(b.city)))} out` : null, topic: 'convention', kicker: 'CONVENTION', body: [last.text, ...short.map((b) => { const ct = CITY_BY_ID[b.city]; return b.visit ? `In ${ct.name}: ${b.visit.stops.map((s) => s.text).slice(0, 2).join(' ')}` : `${ct.name} remains in it on the strength of ${b.parts.politics >= 8 ? 'its politics' : b.parts.money >= 11 ? 'its guarantee' : 'its hall'}: ${b.reasons[0] || `${ct.hall} and ${num(ct.rooms)} rooms`}.`; }), `The executive votes in ${Math.max(1, c.ms.award - state.week)} week${c.ms.award - state.week === 1 ? '' : 's'}. Members are being telephoned by every committee, and by people who say they are not on any committee.`] }; }
  if (last.kind === 'award') { const A = c.award, w = CITY_BY_ID[A.winner], r = A.runnerUp ? CITY_BY_ID[A.runnerUp] : null; const lastR = A.rounds[A.rounds.length - 1]; const bid = c.bids.find((b) => b.city === A.winner); const names = c.exec.filter((m) => lastR.tally[0].who.includes(m.key)).slice(0, 2); return { headline: pk([`${w.name} wins ${pn} convention`, `${F.nick} choose ${w.name}${r ? ` over ${r.name}` : ''}`], o, c.id, 'award'), deck: `${lastR.tally[0].votes} to ${lastR.tally[1]?.votes ?? 0} on ballot ${A.rounds.length}`, topic: 'convention', kicker: 'CONVENTION', body: [`${w.name} will host the ${pn} policy convention on ${convDates(c)}. The party's national executive chose it ${lastR.tally[0].votes} to ${lastR.tally[1]?.votes ?? 0}${r ? ` over ${r.name}` : ''} on the ${['first', 'second', 'third', 'fourth'][A.rounds.length - 1] || 'last'} ballot; the delegates will meet in ${w.hall} and sleep, those who sleep, at ${w.hotel}.`, bid?.reasons?.length ? `The winning argument was political: ${bid.reasons[0]}. ${names.length ? `${listOf(names.map((m) => `${m.player ? state.player.name : m.name}, the ${lc(m.role)}`))}, ${names.length === 1 ? 'was' : 'were'} among those who voted for it.${A.reasons[names[0].key] && !/^the politics/.test(A.reasons[names[0].key]) ? ` ${sur(names[0].player ? state.player.name : names[0].name)}'s own reason, as the minutes have it: ${A.reasons[names[0].key]}.` : ''}` : ''}` : `The winning argument was practical: ${w.hall}, ${num(w.rooms)} rooms and a guarantee of $${num(bid?.guarantee || 0)}.`, A.tip && A.tip !== A.winner ? `It is a small embarrassment for ${F.leader}, whose office had let it be known that it preferred ${CITY_BY_ID[A.tip].name}.` : A.tip ? `${F.leader}'s office had let its preference for ${w.name} be known, and got it.` : null, bid?.chair ? `${bid.chair.name}, who chaired the ${w.name} bid, called it "a vote of confidence in the party here". ${r ? `In ${r.name} the committee said it would bid again in two years, and expected to be heard.` : ''}` : null].filter(Boolean) }; }
  if (['resolutions', 'deadline', 'order', 'book', 'soon'].includes(last.kind) && c.host) {
    const paper = paperOf(c), pool = c.resolutions;
    const e = c.firstEstimate;
    const top = (paper.length ? paper : pool.slice().sort((a, b) => b.salience - a.salience)).slice(0, 4);
    return { headline: paper.length ? pk([`${pn} order paper: ${lc(top[0].short)} leads`, `${paper.length} resolutions for ${F.city}; ${F.leaderSur}'s office opposes ${paper.filter((x) => x.leaderSide < 0).length}`], o, c.id, 'order') : `${pool.length} resolutions filed for ${pn} convention`, deck: e ? `Organisers put approval of ${F.leaderSur} at ${e.lo} to ${e.hi} per cent` : null, topic: 'convention', kicker: 'CONVENTION', body: [paper.length ? `The resolutions committee of ${theParty(state, c.party)} has settled the order paper for the convention in ${F.city} on ${convDates(c)}: ${paper.length} resolutions will reach the floor, and ${pool.filter((x) => x.status === 'out').length} others have been referred to the national council, which is where resolutions go to be forgotten.` : `Riding associations, the caucus and the party's wings have filed ${pool.length} resolutions for the ${pn} convention in ${F.city} on ${convDates(c)}. A committee decides which of them the delegates will be allowed to vote on.`, ...top.map((x) => `${x.no ? `${x.no}: ` : ''}${x.sponsor.wing === 'player' ? state.player.name : x.sponsor.name} (${x.sponsor.role.replace(/^MP, /, 'MP for ')}) would have the party ${x.clause.replace(/^stand by the party's position: to /, 'stand by its position, to ')}. ${x.leaderSide < 0 ? 'The leader\'s office is against it.' : x.leaderSide > 0 ? 'The leader\'s office is for it.' : 'The leader\'s office has not said.'}`), e ? `Then there is the vote on the leader. Organisers who claim to have counted put approval of ${F.leader} between ${e.lo} and ${e.hi} per cent. ${pk(RULE, o, c.id)}` : null].filter(Boolean) };
  }
  if (last.kind === 'postponed' || last.kind === 'decision' || last.kind === 'forced' || last.kind === 'ignored' || last.kind === 'pressure') return { headline: last.text.split(/[:.]/)[0].slice(0, 90), deck: null, topic: 'convention', kicker: 'CONVENTION', body: [last.text, last.kind === 'ignored' ? `It is the kind of quarrel conventions are meant to settle and rarely do: the members believe they gave an instruction, and the leader believes ${F.leaderShe ? 'she' : 'he'} was given advice.` : last.kind === 'postponed' ? 'The host city keeps the convention and the resolutions already filed stand.' : `The party stands at ${F.poll} per cent in the polls.`] };
  return null;
}
/** The stories the conventions add to this week's papers (each outlet writes its own; most newsworthy first). */
export function conventionStories(state, world, { odef = {} } = {}) {
  const out = [], o = odef.id || 'paper';
  for (const c of inTheNews(state)) {
    let F;
    try { F = convFacts(state, world, c); F.gap = c.bids.find((b) => b.status === 'won')?.gap ?? 0; } catch { continue; }
    try {
      // the week of a convention every paper carries it: the result, the floor, the column, the opening, the rivals, the host city
      if (c.status === 'held' && c.vote) out.push(...[sundayStory, saturdayStory, columnStory, fridayStory, rivalStory, hostStory].map((f) => ({ ...f(state, world, c, F, o), must: true })));
      else { const s = stepStory(state, world, c, F, o); if (s) out.push(s); }
    } catch { /* a story less */ }
  }
  return out;
}
/** Graphics for the newscasts: the count against the 50 and 70 lines, and the closest floor fight. */
export function conventionGraphics(state, world) {
  const out = [];
  for (const c of inTheNews(state).filter((x) => x.status === 'held' && x.vote).slice(0, 1)) {
    const v = c.vote, pn = partyName(state, c.party);
    out.push({ id: `G-conv-${c.party}`, kind: 'bars', title: `${pn} convention: approval of the leader`, max: 100, unit: '%', rows: [{ label: 'Approve', party: c.party, value: v.pct }, { label: 'Riding delegates', party: c.party, value: v.members.pct }, { label: 'Caucus', party: c.party, value: v.caucus.pct }], foot: `Out at 50 or less; under 70, a leader is expected to go. ${num(v.approve)} of ${num(v.valid)} ballots` });
    const x = keyResolutions(c).filter((y) => y.result).sort((a, b) => Math.abs(50 - a.result.pct) - Math.abs(50 - b.result.pct))[0];
    if (x) out.push({ id: `G-floor-${c.party}`, kind: 'tally', title: `${pn} floor vote: ${x.short}`, rows: [{ label: 'For', value: x.result.yes }, { label: 'Against', value: x.result.no }], foot: `${x.result.carried ? 'Carried' : 'Lost'}${x.result.atOdds ? '; caucus and members on opposite sides' : ''}` });
  }
  return out;
}
/** A topic for the week's forum talk, when a convention is news. */
export function conventionTopic(state, world) {
  const c = inTheNews(state)[0];
  if (!c) return null;
  return { topic: c.host ? `the ${partyName(state, c.party)} convention in ${c.host.name}` : `where the ${partyName(state, c.party)} convention should be held`, party: c.party };
}

// ------------------------------------------------------------------------------------------------ the convention's own forum
const DELEGATE = ['a delegate', 'a riding president', 'a poll captain', 'a delegate of twenty years', 'a first-time delegate'];
/**
 * The threads of a convention's forum, as plain data: [{id, title, week, sticky, tags, posts: [{name, role, npcId?,
 * week, day, time, paras, figure?}]}]. `inside`: the party's own room (delegates' talk, the book, the count);
 * otherwise the public floor (what anyone may read).
 */
export function forumThreads(state, world, conv, { inside = false } = {}) {
  const c = conv, k = c.party, pn = partyName(state, k);
  let F;
  try { F = convFacts(state, world, c); } catch { return []; }
  const out = [];
  const hq = { name: `${pn} national office`, role: 'Convention secretariat' };
  const P = (key, role, o = {}) => ({ ...person(state, world, `${c.id}-forum-${key}`, { region: o.region || F.region, lang: o.region === 'Quebec' ? 'fr' : 'en' }), role });
  const wk = (step) => c.done?.[step] || c.calledWeek || state.week;
  // the call, the cities and the choice
  if (c.bids.length || c.status === 'called') {
    const posts = [{ ...hq, week: c.calledWeek, day: 1, time: '10:00', paras: [`The convention is called for the weekend of ${convDates(c)}. About ${num(c.delegates)} delegates. Cities that wish to host should file with the national executive: a hall, the rooms, a guarantee, and the reason.`, 'At the convention the party will debate the resolutions sent up by its riding associations, its caucus and its wings; hear the leader; and vote by secret ballot on the leader, as the constitution requires every two years. At fifty per cent or less the leadership is vacant. '] }];
    for (const b of c.bids) { const ct = CITY_BY_ID[b.city]; posts.push({ name: b.chair.player ? state.player.name : b.chair.name, role: `Chairman, the ${ct.name} bid`, player: !!b.chair.player, week: wk('bids'), day: 2, time: '14:20', paras: [`${ct.name} is in. ${cap(ct.hall)} seats ${num(ct.cap)}; ${ct.hotel} and the hotels around it have ${num(ct.rooms)} rooms; our guarantee is $${num(b.guarantee)}. ${b.reasons.length ? `And the reason that matters: ${b.reasons[0]}.` : 'We will let the hall speak for itself.'}`] }); }
    if (inside) c.exec.filter((x) => !x.leaders && !x.player).slice(0, 3).forEach((m, mi) => posts.push({ name: m.name, role: m.role, week: wk('shortlist'), day: 3, time: `20:${15 + mi * 11}`, paras: [((a) => a[(hash(c.id) + mi) % a.length])([`I will say what I say every two years: the convention should go where it wins us seats, not where the president's brother-in-law has a hotel. Make your case on that and I will listen.`, `Speaking for ${regionName(m.region)}: we have not hosted since before some of our delegates could vote. I will be hard to move on that.`, `Every committee has my telephone number and most have used it. A reminder that the vote is the executive's and it is by name; I will give my reasons when I cast it.`])] }));
    if (c.award) { const A = c.award, w = CITY_BY_ID[A.winner]; const lastR = A.rounds[A.rounds.length - 1]; posts.push({ ...hq, week: A.week, day: 4, time: '17:30', paras: [`The national executive has chosen ${w.name}: ${lastR.tally.map((t) => `${CITY_BY_ID[t.city].name} ${t.votes}`).join(', ')} on ballot ${A.rounds.length}. ${cap(w.hall)} is booked; ${w.hotel} is the convention hotel. Delegate registration opens with the call for resolutions.`] }); const loser = c.bids.find((b) => b.city === A.runnerUp); if (loser) posts.push({ name: loser.chair.player ? state.player.name : loser.chair.name, role: `Chairman, the ${CITY_BY_ID[loser.city].name} bid`, player: !!loser.chair.player, week: A.week, day: 5, time: '09:15', paras: [`Congratulations to ${w.name}. ${CITY_BY_ID[loser.city].name} will be back in two years with the same hall and a longer memory.`] }); }
    out.push({ id: `${c.id}-site`, title: c.host ? `The host city: ${c.host.name}` : `The host city: ${c.bids.filter((b) => b.status !== 'cut').length || 'the'} bids`, week: c.award?.week || wk('bids'), tags: [c.host ? 'Decided' : 'Open'], posts });
  }
  // the resolutions book (a reference post with its figure) and the delegates' talk about it
  if (c.resolutions.length) {
    const paper = paperOf(c);
    const list = paper.length ? paper : c.resolutions.slice().sort((a, b) => b.salience - a.salience).slice(0, 12);
    const posts = [{ ...hq, week: wk(paper.length ? 'order' : 'call'), day: 1, time: '09:00', figure: 'book', paras: [paper.length ? `The resolutions book for ${c.host?.name || 'the convention'}: ${paper.length} resolutions in the order the committee has set them, with who moves each and where the leader's office stands. Workshops are on the Friday; the plenary takes the most contested on the Saturday; the rest are voted on Sunday morning before the leader speaks.` : `The resolutions filed so far for ${c.host?.name || 'the convention'}. The committee has not yet set the order paper.`] }];
    if (inside) {
      const com = committeeOf(state, world, c)[0];
      for (const x of list.filter((y) => y.sponsor.wing !== 'player').slice(0, 4)) { const f = fileOf(x.key); posts.push({ name: x.sponsor.name, role: x.sponsor.role, npcId: x.sponsor.npcId || null, week: wk('call'), day: 2 + (x.order || 1) % 4, time: `1${(x.order || 3) % 9}:40`, paras: [`${pk(['I am moving', 'Our association is moving', 'We have filed', 'My name is on'], c.id, x.id)} ${x.no ? `${x.no}, ` : ''}the resolution on ${x.noun}: that the party ${x.clause.replace(/^stand by the party's position: to /, 'stand by its position, to ')}. ${cap(f ? f[`why${(x.pole || 'a').toUpperCase()}`] : x.why || 'the members have waited long enough')}. ${x.leaderSide < 0 ? 'I am told the leader\'s office would rather it never reached the floor. It will.' : x.leaderSide > 0 ? 'The leader\'s office is with us on this one, which I mention before somebody else does.' : 'I would welcome seconders from other regions.'}`] }); }
      const mine = c.resolutions.find((x) => x.player);
      if (mine) posts.push({ name: com.name, role: com.role, week: wk('call'), day: 5, time: '16:10', paras: [`Received from ${state.player.name}: a resolution on ${mine.noun}. ${{ triumph: 'It is the best-drafted text we have had this year, and I have said so to the committee.', success: 'It is a strong text and will get a fair reading.', desk: 'It is in order and will be considered with the rest.', muddle: 'It needs work; the committee will read it as it stands.', flop: 'The committee will read it. I would not count on the floor.', backfire: 'The committee will read it. I would not count on the floor.' }[mine.band] || 'It will be considered.'}`] });
    }
    out.push({ id: `${c.id}-book`, title: paper.length ? `The resolutions book: ${paper.length} for the floor` : `Resolutions: ${c.resolutions.length} filed`, week: wk(paper.length ? 'order' : 'call'), sticky: true, tags: ['Reference'], posts });
  }
  // the count on the leader (the party's own room only)
  if (inside && c.firstEstimate && !c.vote) {
    const e = estimate(state, world, c);
    out.push({ id: `${c.id}-count`, title: `The vote on ${F.leaderSur}: what are you hearing?`, week: wk('book'), tags: ['Private'], posts: [
      { ...P('org1', 'Regional organiser'), week: wk('book'), day: 2, time: '21:30', paras: [`I have been through my list twice. ${e.lo} to ${e.hi} per cent, and I would not bet the farm on either end. ${e.reasons[0] ? `What I hear most: ${e.reasons[0].text}.` : ''}`] },
      { ...P('org2', pk(DELEGATE, c.id, 'o2'), { region: 'Ontario' }), week: wk('book'), day: 3, time: '08:10', paras: [pk([`Our delegation is going to ${F.city} uncommitted and I intend to keep it that way until we have heard the speech.`, `Nobody in our association wants a leadership fight. Nobody wants to lose the next election either. I do not know yet which of those wins on Sunday.`, `Seventy is the number. Under it we spend a year talking about ourselves.`], c.id, 'o2')] },
      { ...P('org3', pk(DELEGATE, c.id, 'o3'), { region: 'Prairies' }), week: wk('book'), day: 4, time: '19:45', paras: [e.band === 'safe' ? `I will say it plainly: ${F.leaderSur} has earned the vote and will get mine. The people on the telephone to my delegates should save their dimes.` : `I have had three calls this week from people who would not give their names asking how our delegates feel about the leader. That tells you how somebody thinks it is going.`] },
    ] });
  }
  // the three days
  if (c.status === 'held' || c.status === 'live') {
    const days = convDays(c);
    const beats = c.scene?.beats || {};
    const keys = keyResolutions(c).filter((x) => x.result);
    const rep = { name: pk(['Hugh Carmody', 'Louise Arcand', 'Marjorie Tate'], c.id, 'rep'), role: 'Press Gallery, at the convention' };
    if (beats.arrive) {
      const dead = paperOf(c).filter((x) => x.status === 'killed');
      const posts = [{ ...(inside ? hq : rep), week: c.week, day: 4, time: '17:40', paras: [`${cap(F.hall)}, Friday. ${told(c, 'arrive')?.paras?.[0] || `${num(F.delegates)} delegates are registered.`}`] }];
      if (beats.workshops) posts.push({ ...(inside ? P('ws', pk(DELEGATE, c.id, 'ws')) : rep), week: c.week, day: 4, time: '22:10', paras: [dead.length ? `Out of the workshops: ${listOf(dead.slice(0, 3).map((x) => `${x.no} (${lc(x.short)})`))} did not make it. ${inside ? 'I was in the room for one of them and I am still angry.' : 'The movers say they will be back in two years.'}` : 'Out of the workshops: everything was reported to the floor. Tomorrow will be long.'] });
      out.push({ id: `${c.id}-fri`, title: `Friday in ${F.city}: the opening and the workshops`, week: c.week, tags: ['Convention'], posts });
    }
    if (keys.length) out.push({ id: `${c.id}-sat`, title: `Saturday: the plenary, resolution by resolution`, week: c.week, tags: ['Convention'], posts: keys.map((x, i) => ({ ...(i % 2 || !inside ? rep : P(`sat${i}`, pk(DELEGATE, c.id, x.id), { region: x.sponsor.region })), week: c.week, day: 5, time: `1${i + 1}:25`, paras: [`${x.no}, ${lc(x.title)}: ${x.result.carried ? 'carried' : 'lost'}, ${num(x.result.yes)} to ${num(x.result.no)} (${x.result.pct} per cent).${x.result.atOdds ? ` Members ${Math.round(x.result.members)} per cent for, caucus ${Math.round(x.result.caucus)}: the front rows and the hall went opposite ways.` : ''}${x.leaderSide ? ` ${(x.leaderSide > 0) === x.result.carried ? 'A win for the leader\'s office.' : 'A defeat for the leader\'s office.'}` : ''}${inside && x.playerAct && x.playerAct !== 'listen' ? ` ${state.player.name} ${{ for: 'spoke for it', against: 'spoke against it', defend: 'stood up for the leadership', embarrass: 'went after the leadership', amend: 'moved the amendment', broker: 'brokered the text', organise: 'worked the tables', bloc_for: 'raised the affiliates\' card for it', bloc_against: 'raised the affiliates\' card against it' }[x.playerAct]}, and people here will remember it.` : ''}`] })) });
    if (c.vote) {
      const v = c.vote;
      const posts = [{ ...(inside ? hq : rep), week: c.week, day: 6, time: '15:50', figure: 'count', paras: [`The count: ${num(v.approve)} approve, ${num(v.disapprove)} disapprove. ${v.pct} per cent. Members ${v.members.pct}, caucus ${v.caucus.pct}.`] }];
      const after = told(c, 'after')?.paras?.[0];
      if (after) posts.push({ ...rep, week: c.week, day: 6, time: '18:20', paras: [after] });
      if (inside) posts.push({ ...P('sun', pk(DELEGATE, c.id, 'sun'), { region: 'Atlantic' }), week: c.week, day: 6, time: '21:05', paras: [v.band === 'safe' ? `Driving home. It was the right result and I am glad it was not close. Now can we please talk about the ${F.inGov ? 'opposition' : 'government'} for a change.` : v.band === 'weak' ? `Driving home. ${v.pct} per cent settles nothing and everybody in that hall knew it before the applause stopped.` : 'Driving home. I have been a member for a long time and I have never seen that. I do not know yet whether we were brave or foolish.'] });
      out.push({ id: `${c.id}-sun`, title: `Sunday: the speech and the vote on ${F.leaderSur}`, week: c.week, tags: ['Convention'], posts });
    }
    void days;
  }
  return out;
}
/** What the figures in a convention's forum need: the book as rows, the count as a bar. */
export function forumFigure(state, world, conv, kind) {
  if (kind === 'book') { const paper = paperOf(conv); const list = paper.length ? paper : conv.resolutions.slice().sort((a, b) => b.salience - a.salience).slice(0, 14); return { kind, rows: list.map((x) => ({ no: x.no || '', title: x.title, room: WORKSHOPS[x.room] || '', sponsor: x.sponsor.wing === 'player' ? state.player.name : x.sponsor.name, from: x.sponsor.role, leader: x.leaderSide, member: round(x.memberLean, 2), caucus: round(x.caucusLean, 2), status: x.status, pct: x.result?.pct ?? null, carried: x.result?.carried ?? null, plenary: x.plenary != null })) }; }
  if (kind === 'count' && conv.vote) return { kind, pct: conv.vote.pct, band: conv.vote.band, approve: conv.vote.approve, disapprove: conv.vote.disapprove, members: conv.vote.members.pct, caucus: conv.vote.caucus.pct, regions: conv.vote.regions.map((g) => ({ region: regionName(g.region).replace(/^the /, ''), approve: g.approve, disapprove: g.disapprove })) };
  return null;
}
