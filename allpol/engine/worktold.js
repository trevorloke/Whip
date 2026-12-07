// A position's own work, told (owner feedback 7 Dec: not an instant dice result). Each piece of work a provincial
// member, a mayor, a lobbyist, a labour leader or a business leader does comes back as a short account built from
// the state of the game: who was in the room, what was said, what moved and why. Pools are worked through with the
// no-repeat memory (lines.js), and the facts travel with the account so the game master can rewrite it online.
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
const COUNCIL = ['Councillor Hrynyshyn', 'Councillor Beaulieu', 'Councillor MacAskill', 'Councillor Petrenko', 'Councillor O\'Dell', 'the deputy reeve', 'Councillor Lachance', 'Councillor Whitcombe'];
const CLIENTS = ['a Montreal engineering firm', 'the pulp and paper producers', 'a grain-handling co-operative', 'the brewers', 'an Alberta gas pipeline', 'the generic drug makers', 'a shipyard on the Saint John River', 'the cable television operators', 'a trucking association', 'the life insurers'];
const EMPLOYERS = ['the mill', 'the smelter', 'the assembly plant', 'the school board', 'the grain handlers', 'the hospital board', 'the transit commission', 'the shipyard'];
const OUT = {
  strong: ['It could not have gone better', 'The room was yours', 'It went the way you would have scripted it', 'You got more than you came for'],
  fine: ['It did what it had to', 'A workmanlike day', 'It went well enough', 'Nothing spectacular, nothing wasted'],
  rough: ['It went badly', 'The day got away from you', 'It did you no good', 'It cost more than it earned'],
};
const BECAUSE = {
  strong: ['because you had done the reading and it showed', 'because the people who mattered were in the room', 'because you asked for one thing and not five', 'because the timing was right'],
  fine: ['because you turned up prepared', 'because nobody had a reason to say no'],
  rough: ['because the other side had been there first', 'because the room had already made up its mind', 'because the week\'s news crowded it out', 'because you asked for too much at once'],
};
const WORDS = { local: 'your standing at home', profile: 'your profile', press: 'your name with the press', caucus: 'your standing with the federal caucus', partyBase: 'your standing in the party', association: 'the riding association', 'money.personal': 'your own account', 'money.riding': 'the riding account', donors: 'the donor list', 'groups.business': 'business', 'groups.labour': 'labour' };
const fxWord = (e) => { const w = WORDS[e.path] || (/^prov\./.test(e.path) ? 'your standing in the province' : lowerKeep(String(e.path).replace(/^groups\./, '').replace(/_/g, ' '))); return /^money/.test(e.path) ? `${w} ${e.amount >= 0 ? 'up' : 'down'} $${Math.abs(Math.round(e.amount)).toLocaleString('en-CA')}` : `${w} ${e.amount >= 0 ? '+' : ''}${e.amount}`; };

/**
 * The account of one piece of position work. @returns {{text, facts}}
 * @param {object} W the POSITION_WORK entry; band 'strong'|'fine'|'rough'; fx the effects applied
 */
export function workNarration(state, world, W, band, rng, { fx = [], topic = '', client: clientGiven = null } = {}) {
  const p = state.player;
  const F = sceneFacts(state, world);
  const nm = (id) => (id === p.id ? p.name : card(state, world, id)?.name || null);
  const R = p.ridingDeferred ? null : world.ridingById?.[p.ridingId] || null;
  const prov = R?.prov || 'ON';
  const [leg, capital] = LEG[prov] || LEG.ON;
  const town = R ? String(R.name).split(/[—–-]/)[0].trim() : 'the town';
  const gov = govParty(state);
  const mins = ministersNow(state, world).filter((m) => m.title !== 'Prime Minister' && m.npcId !== p.id);
  const min = mins.length ? fresh(state, rng, 'work.min', mins) : null;
  const minName = min ? `${min.name}, the ${min.title}` : 'the minister';
  const minShort = min ? min.name.split(' ').slice(-1)[0] : 'the minister';
  const leader = nm(leaderNow(state, p.party)) || 'the leader';
  const pm = nm(pmNow(state)) || 'the Prime Minister';
  const sitting = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== p.id && isActive(state, world, id));
  const mps = rng.shuffle(sitting).slice(0, 3).map(nm).filter(Boolean);
  const own = rng.shuffle(sitting.filter((id) => partyOf(state, world, id) === p.party)).slice(0, 2).map(nm).filter(Boolean);
  const figure = fresh(state, rng, 'work.figure', [`inflation at ${F.pi} per cent`, `the bank rate at ${F.bank} per cent`, `unemployment at ${F.u} per cent`, F.minority ? `a government ${F.short} votes short of a majority` : `a government with ${seatsWord(F.govSeats)}`, F.poll ? `the ${F.poll.pollster} that has the government at ${F.poll.gov}` : `a House of ${F.total} with no party sure of it`]);
  const on = topic ? lowerKeep(topic) : null;
  const n = (band === 'rough' ? rng.int(3, 9) : rng.int(12, 40)) * 10;
  const president = nm(p.association?.presidentNpcId) || 'the association president';
  const editor = nm(p.people?.local_editor) || 'the editor of the weekly';
  const client = clientGiven || fresh(state, rng, 'work.client', CLIENTS);
  const employer = fresh(state, rng, 'work.employer', EMPLOYERS);
  const govAdj = { PC: 'Conservative', LIB: 'Liberal', NDP: 'New Democrat', SC: 'Créditiste' }[gov] || gov;
  const others = partyIds(state, { includeOther: false }).filter((k) => k !== p.party);
  let who = '', said = '';
  const pick = (key, pool) => fresh(state, rng, `work.${W.id}.${key}`, pool);
  switch (W.id) {
    case 'mla_question':
      who = pick('who', [`At ${leg} you rose in question period and put it to the provincial Treasurer${on ? ` on ${on}` : ''}; the press gallery in ${capital} had four reporters in it.`, `You had the second question of the day at ${leg}${on ? `, on ${on}` : ''}, and the Premier chose to answer it in person.`, `Your question at ${leg}${on ? ` on ${on}` : ''} came late in the hour, with the galleries thinning and the Clerk watching the clock.`]);
      said = pick('said', [`You tied it to ${figure} and asked what the province means to do while Ottawa makes up its mind.`, `The answer blamed Ottawa. Your supplementary asked which minister in Ottawa the Premier had actually telephoned.`, `You read a constituent's mortgage renewal into the record, and asked the government to say the figure aloud.`]);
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
      who = pick('who', [`Council sat until past eleven on ${on || 'the contested by-law'}; ${pick('c1', COUNCIL)} led the opposition and ${pick('c2', COUNCIL)} would not say which way the vote would go.`, `You chaired a full council on ${on || 'the zoning by-law'}, with ${n / 10} ratepayers in the public seats and ${editor} taking notes at the press table.`]);
      said = pick('said', [`You let everyone speak once and nobody twice, then called the question.`, `The amendment would have gutted it. You ruled it out of order, and the Clerk found the section that let you.`, `It turned on what the town can afford with ${figure}; you had the treasurer's figures and used them.`]);
      break;
    case 'mayor_ottawa':
      who = pick('who', [`You took a delegation from ${town} to Ottawa for ${on || 'the arena and the sewer'}: the reeve, the clerk and two councillors, in the office of ${minName}.`, `${minName} gave the ${town} delegation half an hour${on ? ` on ${on}` : ''}; the deputy minister sat in and said nothing.`]);
      said = pick('said', [`You asked for one thing, with a figure and a date. ${minShort} asked what the province had put in.`, `${minShort} talked about restraint and ${figure}. You talked about a town that has waited six years, and left the engineering report on the desk.`, `The meeting ran over. On the way out the executive assistant asked for your direct line, which is how these things begin.`]);
      break;
    case 'mayor_ribbon':
      who = pick('who', [`You opened ${on || 'the new wing of the arena'} with a pair of borrowed scissors; ${n} people came, and ${editor} sent the photographer.`, `A ribbon, a platform party and a high-school band for ${on || 'the new bridge deck'}: ${n} on the sidewalk and the weekly's camera at the front.`]);
      said = pick('said', [`You kept it to four minutes and thanked the people who did the work by name.`, `Somebody in the crowd asked about taxes. You answered that one too.`, `The band played longer than you spoke, which is the right proportion.`]);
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
      who = pick('who', [`You led the bargaining with ${employer}${on ? ` on ${on}` : ''}: eleven hours across a table with a conciliator in the next room.`, `The committee met ${poss(employer)} lawyers at the Holiday Inn${on ? ` over ${on}` : ''}; you spoke for ${n * 6} members and they knew the strike vote was in your pocket.`]);
      said = pick('said', [`With ${figure}, the wage offer was a cut in everything but name. You said so, with the arithmetic.`, `They moved on wages when you moved on the length of the contract. Nobody shook hands until the language was typed.`, `The sticking point was the cost-of-living clause. You would not sign without it.`]);
      break;
    case 'union_rally':
      who = pick('who', [`The rally${on ? ` on ${on}` : ''} drew ${n * 3} to the steps of the legislature: placards, a flatbed truck, a borrowed public-address system and two television crews.`, `${n * 2} members marched${on ? ` over ${on}` : ''}; you spoke last, from the back of a truck, into a wind.`]);
      said = pick('said', [`You gave them ${figure} and asked who was paying for it. The answer came back from the crowd.`, `You named the minister, ${minShort}, and the crowd did the rest.`, `You kept it short: one demand, one date, and a promise to be back.`]);
      break;
    case 'union_endorse':
      who = pick('who', [`The local's executive voted${on ? ` on ${on}` : ''} to put its volunteers and a cheque behind the party's candidate; ${president} came to say thank you in person.`, `You took the endorsement to the membership meeting: ${n} in the hall, a show of hands and one long speech against.`]);
      said = pick('said', [`You told them an endorsement is work, not a press release: sign crews, drivers and scrutineers on the day.`, `The objection was that the party forgets labour between elections. You said that is what the cheque is a reminder of.`]);
      break;
    case 'biz_dinner':
      who = pick('who', [`A hundred dollars a plate at the Royal York${on ? ` for ${on}` : ''}: ${n} sold, ${own[0] || 'a front-bencher'} at the head table and ${leader} sending a telegram.`, `Your fundraising dinner filled ${Math.round(n / 8)} tables${on ? ` on ${on}` : ''}; ${own[0] || 'the guest speaker'} spoke and the party's bagmen counted the room.`]);
      said = pick('said', [`The speech was about ${figure}. The conversations at the tables were about who gets the nomination.`, `You introduced the speaker in ninety seconds and spent the rest of the night going table to table.`, `The cheques came in at the coffee. The party's fundraising chairman asked whether you would do it again in the spring.`]);
      break;
    case 'biz_chamber':
      who = pick('who', [`You spoke to the Chamber of Commerce at lunch${on ? ` on ${on}` : ''}: ${n} members, the bank managers at one table and a reporter from the business page at the back.`, `The Board of Trade gave you the after-lunch slot${on ? ` for ${on}` : ''}: ${n} in the room and the chairman keeping an eye on the clock.`]);
      said = pick('said', [`You said what ${figure} does to a firm that has to borrow to meet a payroll, and what Ottawa should do about it.`, `You were asked whether you would run. You said a businessman who complains about government ought to be willing to try it.`, `You named ${poss(pm)} government and the opposition both, and the room liked that you spared neither.`]);
      break;
    case 'biz_minister':
      who = pick('who', [`Lunch at the Rideau Club with ${minName}${on ? `, about ${on}` : ''}. You asked for nothing.`, `${minName} took your call and then your lunch invitation${on ? ` on ${on}` : ''}; the executive assistant came too and ate nothing.`]);
      said = pick('said', [`${minShort} wanted to know what business really thinks of ${figure}. You said it plainly, which ministers hear less often than they should.`, `You talked about the file for ten minutes and about the caucus for an hour. Both of you learned something.`, `Over coffee ${minShort} asked whether you had ever thought of the Senate. You changed the subject, slowly.`]);
      break;
    default:
      who = `${W.label}${on ? ` (${on})` : ''}.`;
      said = `The week's talk was of ${figure}.`;
  }
  void others;
  const moved = fx.length ? `What moved: ${fx.map(fxWord).join(', ')}, ${fresh(state, rng, `work.because.${band}`, BECAUSE[band])}.` : `Nothing moved, ${fresh(state, rng, `work.because.${band}`, BECAUSE[band])}.`;
  const text = `${who} ${said} ${fresh(state, rng, `work.out.${band}`, OUT[band])}. ${moved}`.replace(/\s+/g, ' ').trim();
  return { text, facts: { work: W.label, topic: topic || null, band, minister: min?.name || null, place: W.id.startsWith('mla') ? capital : W.id.startsWith('mayor') ? town : 'Ottawa' } };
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
