// The post (owner feedback 7 Dec: "they cannot just leave people on read"): the letters that reach a public person's
// desk every week, written from the game as it stands. A voter with a view, a service club that wants a speaker, a
// Gallery reporter after an interview, a colleague after a favour, headquarters with a form, a trade association with
// a brief, a student, a man with a scheme. Each fits the player's position (a reporter hears from readers and
// publicists, a mayor from ratepayers, a lobbyist from clients) and each can be answered personally, given to the
// aide, or declined. What the reply says, and what it is worth, is decided in aides.js.
import { rngFor } from './rng.js';
import { lowerKeep, poss } from './util.js';
import { card, isActive } from './npc.js';
import { fresh } from './lines.js';
import { issueLive } from './issues.js';

const F = (o) => Object.freeze(o);
const posOf = (state) => state.player.position || 'mp';
export const LETTER_LAPSE = 3;
export const LETTER_MAX_WAITING = 5;

const FIRST_M = ['Douglas', 'Bernard', 'Gary', 'Ken', 'Réjean', 'Ian', 'Marcel', 'Wayne', 'Stanley', 'Albert', 'Gordon', 'Lorne', 'Emile', 'Walter', 'Clifford', 'Murray', 'Hubert', 'Russell', 'Fernand', 'Angus'];
const FIRST_F = ['Margaret', 'Louise', 'Carol', 'Janet', 'Monique', 'Shirley', 'Brenda', 'Diane', 'Heather', 'Lise', 'Doreen', 'Eileen', 'Thérèse', 'Marjorie', 'Beatrice', 'Joyce', 'Pauline', 'Gladys', 'Yvette', 'Norma'];
const LAST = ['MacLeod', 'Tremblay', 'Kowalski', 'Ferguson', 'Gagnon', 'Petersen', 'Doucet', 'Hughes', 'Lalonde', 'Sinclair', 'Bouchard', 'Chan', 'Morrison', 'Pelletier', 'Wiebe', 'Murphy', 'Fraser', 'Côté', 'Nakamura', 'Grant', 'Olynyk', 'Stewart', 'Bergeron', 'Friesen', 'D\'Amico', 'Campbell', 'Leblanc', 'Sawchuk', 'Whyte', 'Arsenault'];
/** A named correspondent who exists only on paper: {name, role, gender}. */
export function penName(rng, role, avoid = []) {
  for (let i = 0; i < 6; i++) {
    const f = rng.chance(0.5);
    const name = `${rng.pick(f ? FIRST_F : FIRST_M)} ${rng.pick(LAST)}`;
    if (i < 5 && avoid.includes(name)) continue;
    return { name, role, gender: f ? 'f' : 'm' };
  }
  return { name: 'A. Correspondent', role, gender: null };
}
const STREETS = ['Elm Street', 'the Second Concession', 'rue Principale', 'King Street', 'Water Street', 'the Fourth Line', 'Victoria Avenue', 'the Ridge Road'];
const TRADES = ['a retired schoolteacher', 'a millwright', 'a pharmacist', 'a bus driver', 'a widow on a fixed income', 'a dairy farmer', 'a nurse at the hospital', 'a hardware merchant', 'a pensioner and a veteran', 'a mother of four'];
const CLUBS = ['the Rotary Club', 'the Kiwanis Club', 'the Chamber of Commerce', 'the Royal Canadian Legion branch', 'the Women\'s Institute', 'the Lions Club', 'the Knights of Columbus council', 'the Board of Trade'];
const CITIES = ['Winnipeg', 'Halifax', 'Vancouver', 'Montreal', 'Calgary', 'Toronto', 'Regina', 'Quebec City', 'Fredericton', 'Edmonton'];
const UNIVS = ['Queen\'s University', 'the University of Manitoba', 'Dalhousie University', 'Carleton University', 'the University of Alberta', 'McGill University', 'the University of Saskatchewan', 'Memorial University'];

const HOME = ['mp', 'mla', 'candidate', 'senator', 'mayor', 'union', 'business', 'organiser'];
const ELECTED = ['mp', 'mla', 'senator'];

/** The facts a letter is written from: the place, a live issue, the party, the people. */
export function postCtx(state, world, rng) {
  const p = state.player, pos = posOf(state);
  const r = p.ridingDeferred ? null : world.ridingById?.[p.ridingId] || null;
  const live = (world.issues || []).filter((i) => issueLive(state, i));
  const iss = live.length ? live[rng.int(0, live.length - 1)] : null;
  const iss2 = live.length > 1 ? live.filter((i) => i !== iss)[rng.int(0, live.length - 2)] : null;
  const town = r ? String(r.name).split(/[—–-]/)[0].trim() : pos === 'media' || pos === 'staffer' || pos === 'lobbyist' ? 'Ottawa' : 'town';
  const outlet = pos === 'media' ? world.outletById?.[p.outlet]?.name || 'the paper' : null;
  const leaderId = p.party ? state.parties?.[p.party]?.leaderId : null;
  const year = Number(String(state.date || '1979').slice(0, 4)) || 1979;
  return {
    position: pos, town, hasHome: !!r, issue: iss ? lowerKeep(iss.title) : 'the cost of living', issue2: iss2 ? lowerKeep(iss2.title) : 'the price of heating oil', street: rng.pick(STREETS), trade: rng.pick(TRADES),
    club: rng.pick(CLUBS), city: rng.pick(CITIES.filter((c) => c !== town)), univ: rng.pick(UNIVS), outlet, party: p.party || null, leader: leaderId ? card(state, world, leaderId)?.name || null : null,
    since: year - rng.int(8, 31), n: rng.int(3, 9), sum: rng.int(4, 18) * 25, day: rng.pick(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']), year,
    name: p.name, client: state.player.office?.lobby?.book?.clients?.find((c) => c.status === 'active')?.name || 'the firm\'s oldest client',
    office: { mp: 'your constituency office', mla: 'your constituency office', mayor: 'city hall', senator: 'your office in the Senate', candidate: 'your campaign office', media: 'the bureau', staffer: 'the office', organiser: 'the regional office', lobbyist: 'the firm', union: 'the union office', business: 'your office' }[pos] || 'the office',
  };
}

// ------------------------------------------------------------------------------------------------ the letters
// Each: who it fits, its class for the standing instructions, who writes, what they say, and what a reply can say.
// `yes` is the substance of an answer the office can honestly give (what was done, never a promise the player did
// not make); `no` is the reason a polite refusal gives. Words in the replies: c.P = the principal ("Mr. Fraser"),
// c.pn / c.obj / c.pos = he, him, his; c.town, c.issue and the rest as above.
const T = [
  {
    id: 'voter_view', cls: 'constituents', fits: ['mp', 'mla', 'candidate', 'senator'], w: 3, pair: [1, 0, 0], value: { path: 'local', amount: 0.5, alt: 'profile' },
    from: (c, rng) => penName(rng, `${c.trade} in ${c.town}`),
    subject: (c) => `A voter writes about ${c.issue}`,
    gist: (c) => `${c.issue} and what it means on ${c.street}`,
    body: [
      (c) => `I have voted in every election since ${c.since} and I have never written to a politician before. I am writing now about ${c.issue}. Nobody I know on ${c.street} can tell me what it will cost us or when we will hear. I would like to know where you stand, in plain words, and not in a printed card.`,
      (c) => `My husband says a letter like this goes into a wastebasket in Ottawa. I told him I would find out. We have ${c.n} neighbours who feel as we do about ${c.issue}, and we would all like to know what you intend to do about it. We are not asking for a speech.`,
      (c) => `I heard you on the radio and you did not mention ${c.issue} once. In this house it is the only thing we have talked about since ${c.day}. Please write and tell me what is being done, and by whom, because the newspapers do not agree with one another.`,
    ],
    yes: [
      (c) => `I read ${c.obj} your letter over the telephone, every line, and ${c.pn} asked me to tell you that it is the kind ${c.pn} wishes ${c.pn} had more of. I have sent a copy to the office of the minister responsible, with a covering note asking for a written answer addressed to you by name and not to this office, and I have put your letter with the ${c.n} others from ${c.town} about ${c.issue}, which ${c.P} answers ${c.self}.`,
      (c) => `You asked for plain words, so here are the ones ${c.P} gave me for you: ${c.pn} has not made up ${c.pos} mind to be quiet about ${c.issue}, and letters from ${c.street} are the reason. I have enclosed the department's own summary, which says less than the newspapers do, and marked the two paragraphs worth your time. If you would like to say it to ${c.obj} in person, tell me, and I will ask ${c.obj} for an evening; ${c.pn} keeps ${c.pos} own diary.`,
    ],
    no: (c) => `a member's office cannot settle ${c.issue} from here, and ${c.P} will not pretend otherwise in a letter`,
  },
  {
    id: 'ratepayer', cls: 'constituents', fits: ['mayor'], w: 3, pair: [0, 1, 2], value: { path: 'local', amount: 0.5 },
    from: (c, rng) => penName(rng, `a ratepayer on ${c.street}`),
    subject: (c) => `A ratepayer on ${c.street}`,
    gist: (c, v) => [`the ploughing on ${c.street}`, `the corner of ${c.street} and the stop sign`, 'the Saturday ice at the arena'][v] || `${c.street}`,
    body: [
      (c) => `Your Worship, the plough has been down ${c.street} twice this winter and both times it filled my lane. I pay $${c.sum * 4} a year in taxes. I would like to know what the works department is for.`,
      (c) => `Your Worship, there have been ${c.n} near misses at the corner of ${c.street} since the school opened, and the stop sign council promised has not appeared. Must a child be hurt first?`,
      (c) => `Your Worship, the arena board has given the Saturday ice to the men's league again. There are ${c.n * 10} children in minor hockey in ${c.town} and their parents all vote.`,
    ],
    yes: [
      (c) => `The mayor had your letter read into the works committee's file the day it came, and the superintendent has been asked to explain, in writing and to you, why the plough has twice filled a lane on ${c.street}. I have marked the street on the list ${c.P} carries to the next council meeting, with your name beside it, so that ${c.pn} can tell you what was decided.`,
      (c) => `${c.P} asked me to say that ${c.pn} drove to the corner of ${c.street} ${c.self} after reading what you wrote, and that you have not exaggerated. The stop sign is on the agenda of the next committee night; I enclose the date, and the clerk will have a chair for you if you want to speak to it.`,
      (c) => `${c.P} has asked the arena board for its Saturday schedule and the reasons for it, and I have it in front of me now. The board meets on the first ${c.day} of the month; your letter will be read there, and ${c.P} has asked to be told what the board says about the minor hockey hours before the parents are.`,
    ],
    no: () => `it is a matter for the committee of council and not for the mayor's office to decide by letter`,
  },
  {
    id: 'reader', cls: 'constituents', fits: ['media'], w: 3, pair: [0, 1], value: { path: 'profile', amount: 0.3 },
    from: (c, rng) => penName(rng, `a reader in ${c.city}`),
    subject: (c) => `A reader on your coverage of ${c.issue}`,
    gist: (c) => `your reporting on ${c.issue}`,
    body: [
      (c) => `I have taken ${c.outlet} since ${c.since} and I read your piece on ${c.issue} twice. You gave the government's side ${c.n} paragraphs and the people who will pay for it one. I would like to know whether that was your choice or your editor's.`,
      (c) => `Yours was the only account of ${c.issue} that I could follow, and I have cut it out for my brother in ${c.city}, who thinks Ottawa is run by fools. One question: who told you the figure in your third paragraph? I do not expect a name. I would like to know that there is one.`,
    ],
    yes: [
      (c) => `${c.P} reads the mail about ${c.pos} own stories before anything else, and yours went to the top. ${c.Pn} asked me to tell you that the choice of what went in was ${c.pos} own, that the piece was cut for length by the desk, and that the people who will pay were in the first draft at greater length. I have passed your point about balance to the desk, where it will be read by the people who cut it.`,
      (c) => `Thank you for writing to ${c.outlet}. ${c.P} asked me to say that the figure you ask about came from a document and not from a rumour, and that ${c.pn} cannot say more than that without breaking a confidence. ${c.Pn} kept your letter, which ${c.pn} does not often do, and I have put your brother in ${c.city} down for a tear sheet of the follow-up.`,
    ],
    no: (c) => `${c.outlet} does not discuss how a story was sourced or edited, with readers or with anyone`,
  },
  {
    id: 'local_member', cls: 'constituents', fits: ['union'], w: 3, pair: [0, 1], value: { path: 'groups.labour', amount: 0.4 },
    from: (c, rng) => penName(rng, `recording secretary of a local in ${c.town}`),
    subject: (c) => `A local in ${c.town} writes`,
    gist: (c, v) => (v ? `where the union stands on ${c.issue}` : `the grievance backlog at the local in ${c.town}`),
    body: [
      (c) => `Brother, Sister: we have ${c.n} grievances at third stage and the company has not answered one since ${c.day} of last month. The members want to know whether head office has forgotten the address. We would like a staff representative in ${c.town} before the next general meeting.`,
      (c) => `The local voted ${c.n * 10} to ${c.n} to ask head office where it stands on ${c.issue}. The members read the newspapers and they do not see their union in them. An answer for the bulletin board would be appreciated.`,
    ],
    yes: [
      (c) => `Your letter was read to ${c.P} the afternoon it arrived. A staff representative has been assigned to the ${c.town} files and will telephone you this week to set a date; I have given him the ${c.n} grievance numbers so that he does not arrive empty-handed. ${c.P} asked me to add that the local's patience has been noticed, and will not be asked for again.`,
      (c) => `${c.P} has asked me to send you, for the bulletin board, the statement head office adopted on ${c.issue}; it is enclosed, and it is short enough to be read. ${c.Pn} would rather say the rest to the members in person, and I am to find a general meeting ${c.pn} can attend.`,
    ],
    no: (c) => `the staffing of the locals is decided by the executive board, and ${c.P} will not go around it`,
  },
  {
    id: 'dealer', cls: 'constituents', fits: ['business'], w: 3, pair: [0, 1], value: { path: 'groups.business', amount: 0.4 },
    from: (c, rng) => penName(rng, `a supplier in ${c.city}`),
    subject: (c) => `A letter from a supplier in ${c.city}`,
    gist: (c, v) => (v ? `the allocation for ${c.city}` : 'the payment terms on your account'),
    body: [
      (c) => `We have supplied your company since ${c.since}. Your purchasing department now pays in ninety days where it paid in thirty, and with money at these rates that is a loan we never agreed to make. Before I write to our lawyer I am writing to you.`,
      (c) => `I am told the allocation for ${c.city} is to be cut by a third. I have ${c.n} men on my payroll who depend on that allocation. I would like to hear it from the president's office and not from a salesman.`,
    ],
    yes: [
      (c) => `${c.P} has seen your letter and has asked the comptroller for the history of your account, which I now have in front of me. You are right about the ninety days. ${c.Pn} has directed that your invoices go back to the terms you signed, beginning with this month's, and I have told purchasing so in writing with a copy to you.`,
      (c) => `Your letter went straight to ${c.P}. ${c.Pn} asked me to say that nothing about ${c.city} is settled, that ${c.pn} would sooner hear it from you than read it in a report, and that the vice-president for sales will be on the telephone to you before the week is out.`,
    ],
    no: (c) => `terms are set by the comptroller for every supplier alike, and ${c.P} will not make an exception by letter`,
  },
  {
    id: 'client_note', cls: 'constituents', fits: ['lobbyist'], w: 3, pair: [1, 0], value: { path: 'groups.business', amount: 0.4 },
    from: (c, rng) => penName(rng, `vice-president, ${c.client}`),
    subject: (c) => `A client asks where things stand`,
    gist: (c) => `a progress report for ${c.client}`,
    body: [
      (c) => `Our board meets on ${c.day} week and I will be asked what the retainer has bought us so far. A page will do. Who has been seen, what was said, and what you want from us next.`,
      (c) => `I read in the newspaper that ${c.issue} is back in front of cabinet. Nobody at your firm told us. I would like to know whether it touches our file, and I would like to know today.`,
    ],
    yes: [
      (c) => `${c.P} asked me to send you the log as it stands, and it is enclosed: every call and meeting on your file since the retainer began, with dates. I have added a half page on ${c.issue}, which as far as this office can tell does not touch your file, and the two names ${c.pn} means to see next.`,
      (c) => `You will have a page for your board, and here it is. I have kept to what has happened and left out what ${c.P} hopes will happen; ${c.pn} will telephone you with the rest, because some of it should not be on paper.`,
    ],
    no: (c) => `the firm reports to its clients on the dates in the retainer letter, and ${c.P} is not in a position to add to that now`,
  },
  {
    id: 'poll_captain', cls: 'constituents', fits: ['organiser'], w: 3, pair: [0, 1], value: { path: 'partyBase', amount: 0.4 },
    from: (c, rng) => penName(rng, `a poll captain in ${c.town}`),
    subject: (c) => `A poll captain wants material`,
    gist: (c, v) => (v ? `the lawn signs for ${c.town}` : `the membership cards for ${c.town}`),
    body: [
      (c) => `I have ${c.n} new people who will take a membership if somebody will send me the cards. I asked in the spring. I have the dollar bills in a cigar box and I am tired of looking at them.`,
      (c) => `We are short ${c.n * 10} lawn signs from the last campaign and the ones we have say the wrong year. If the party wants ${c.town} worked properly it might send us something to work with.`,
    ],
    yes: [
      (c) => `The cards went out to you this morning by bus parcel, ${c.n * 5} of them, with receipts. ${c.P} asked me to tell you that the cigar box is the best news ${c.pn} has had from ${c.town} this year, and that ${c.pn} wants the names as soon as you have them so that each new member hears from the party within the week.`,
      (c) => `${c.P} has put ${c.town} on the list for the next printing of signs, with the right year on them, and I have written your figures into the order so that it cannot be mislaid again. ${c.Pn} asked me to thank you for saying it straight.`,
    ],
    no: (c) => `the printing budget is spent until the next quarter, and ${c.P} will not promise what the party cannot pay for`,
  },
  {
    id: 'scroll', cls: 'constituents', fits: ['mp', 'mla', 'senator', 'mayor'], w: 1, routine: true, value: { path: 'local', amount: 0.3, alt: 'profile' },
    from: (c, rng) => penName(rng, `of ${c.street}, ${c.town}`),
    subject: () => 'A request for an anniversary greeting',
    gist: () => 'the greetings for your parents\' golden wedding',
    body: [
      (c) => `My parents will have been married fifty years on the ${c.n + 10}th of next month. They came to ${c.town} in ${c.since - 20} with one trunk. Could your office arrange a certificate, and tell me how to ask for one from the Prime Minister and the Governor General? They do not know I am writing.`,
      (c) => `Fifty years ago next month my mother and father were married in the church on ${c.street}, and all ${c.n} of us will be home for it. I am told that a member's office can ask Ottawa for a message. If that is so, I would be grateful, and if it is not, a card from you would mean as much.`,
    ],
    yes: [
      (c) => `Nothing is easier or more gladly done. I have ordered the certificate over ${poss(c.P)} signature, and sent the forms for the Prime Minister's and the Governor General's messages to Ottawa myself so that you do not have to; all three will come to this office first, so that they can be given together. Your secret is safe here.`,
      (c) => `${c.P} asked me to say yes before you had finished asking. The requests have gone in, with the date, and I have asked that they be marked for ${c.town} so that they are not lost in the pile. If nothing has come two weeks before the day, telephone me and I will go and fetch them.`,
    ],
    no: () => `the office can only ask for greetings on the form Ottawa provides, which I enclose`,
  },
  {
    id: 'flag', cls: 'constituents', fits: ['mp', 'mla', 'senator', 'mayor'], w: 1, routine: true, value: { path: 'local', amount: 0.3, alt: 'profile' },
    from: (c, rng) => penName(rng, `principal of a school in ${c.town}`),
    subject: (c) => `A school in ${c.town} asks for a flag`,
    gist: () => 'the flag for the school\'s anniversary',
    body: [
      (c) => `Our school is seventy-five years old this year and the children are putting up a display. Would it be possible to have a flag that has flown on the Peace Tower, or a letter to hang beside the old photographs? There are ${c.n * 30} pupils, and every one of them has been told I am asking.`,
      (c) => `The Grade ${Math.min(8, c.n)} class has written a history of the school for its anniversary, and a place has been left on the wall for something from the member. A flag would be the thing. Failing a flag, a photograph and a few lines.`,
    ],
    yes: [
      (c) => `The request for a flag has gone to Ottawa with the date of your anniversary on it, and I have asked that it be marked for ${c.town}. They are slow, so I have also sent, today, a letter over ${poss(c.P)} signature for the wall and a photograph. Tell the children the flag is coming; I will bring it to the school myself.`,
      (c) => `${c.P} asked me to say that a school that has stood seventy-five years has earned more than a flag, but a flag it shall have. The order is in. I enclose a letter to be read at the assembly, and I would be glad of a copy of the children's history for ${poss(c.P)} shelf.`,
    ],
    no: () => `flags are given out by a list in Ottawa that the office does not control, and the wait is long`,
  },
  {
    id: 'invite_local', cls: 'invitations', fits: HOME, w: 3, needHome: true, invite: { local: true, hours: 2 }, value: { path: 'local', amount: 0.7, alt: 'profile' },
    from: (c, rng) => penName(rng, `program chairman, ${c.club} of ${c.town}`),
    subject: (c) => `${String(c.club).replace(/^the /, 'The ')} would like a speaker`,
    gist: (c) => `the invitation to speak to ${c.club}`,
    body: [
      (c) => `${String(c.club).replace(/^the /, 'The ')} of ${c.town} meets on ${c.day}s at noon and our members have asked for you by name. Twenty minutes on ${c.issue} and what it means here, questions after, and the roast beef is better than it sounds. We can offer you ${c.n * 10} listeners and a parking space.`,
      (c) => `Our annual dinner is in three weeks and the speaker we had has let us down. The committee would be honoured, and I will be frank, relieved, if you would take the head table. Your subject is your own; the members will ask about ${c.issue} whatever it is.`,
    ],
    yes: [
      (c) => `${c.P} cannot be there ${c.self}, and did not want an empty chair at your head table. With your permission I will come in ${c.pos} place, bring ${c.pos} greetings, and take your members' questions about ${c.issue} back to ${c.obj} in writing. I do not make speeches. I do listen, and I will stay for the coffee.`,
    ],
    regrets: [
      (c) => `${c.P} is sorry to miss ${c.club}; ${c.pn} ${c.away}. ${c.Pn} has asked whether you would have ${c.obj} on a later ${c.day}, and I am to telephone you with two dates as soon as ${c.pos} diary is open again.`,
      (c) => `Please give the committee ${c.P}'s regrets, and ${c.pos} thanks for being asked by name. ${c.Pn} ${c.away} and will not make a promise ${c.pn} might have to break. If the dinner chairman would like a letter to read out, I can have one to you by ${c.day}.`,
    ],
    no: (c) => `${c.pos} diary is not ${c.pos} own ${c.until}`,
  },
  {
    id: 'invite_away', cls: 'invitations', fits: ['mp', 'mla', 'candidate', 'senator', 'mayor', 'union', 'business', 'organiser', 'media', 'lobbyist'], w: 2, invite: { local: false, hours: 6 }, value: { path: 'profile', amount: 0.5 },
    from: (c, rng) => penName(rng, `conference secretary, ${c.univ}`),
    subject: (c) => `An invitation to a panel in ${c.city}`,
    gist: (c) => `the panel on ${c.issue} in ${c.city}`,
    body: [
      (c) => `${String(c.univ).replace(/^the /, 'The ')} is holding a two-day conference on ${c.issue}, in ${c.city}, and the organising committee would like you on the Saturday panel. Travel is paid. The other panelists are a deputy minister and an economist, and the room holds ${c.n * 40}.`,
      (c) => `We are bringing together ${c.n} people who have something to say about ${c.issue} and something at stake in it. You are one. The session is in ${c.city}, it will be broadcast on the campus station, and the proceedings will be printed.`,
    ],
    regrets: [
      (c) => `${c.P} was pleased to be asked and sorry to say no: ${c.city} is two days out of a month ${c.pn} has already promised elsewhere. ${c.Pn} asked me to say that if the committee prints the proceedings ${c.pn} would like a copy, and that a written contribution of a page or two could be had if that is of any use.`,
    ],
    no: (c) => `two days in ${c.city} cannot be found in ${c.pos} diary ${c.until}`,
  },
  {
    id: 'interview_req', cls: 'press', fits: ['mp', 'mla', 'candidate', 'senator', 'mayor', 'union', 'business', 'organiser', 'lobbyist', 'staffer'], w: 2, press: true, reporter: true, value: { path: 'press', amount: 0.6 },
    subject: (c) => `${c.fromName || 'A reporter'} asks for an interview`,
    gist: (c) => `the interview you asked for on ${c.issue}`,
    body: [
      (c) => `I am putting together a long piece on ${c.issue} for the weekend and I would like forty minutes of your time, on the record, at your convenience and at a place of your choosing. I have read what you have said in public. I am after what you have not.`,
      (c) => `My editor wants a profile, and your name is on a short list of people in ${c.posWord} who are worth one. I would need an hour with you and a few minutes with the people who work for you. Nothing runs that you have not had the chance to answer.`,
    ],
    yes: [
      (c) => `${c.P} is willing, and asked me to tell you so. The hour is ${c.pos} to name, since ${c.pn} keeps ${c.pos} own diary: I have put your request, with your deadline, where ${c.pn} will see it first, and you will have a telephone call from ${c.obj} and not from me. ${c.Pn} asked only that the questions on ${c.issue} be about ${c.issue}.`,
    ],
    no: (c) => `${c.pn} does not give interviews through ${c.pos} office, and is not available for one ${c.until}`,
  },
  {
    id: 'newsroom', cls: 'press', fits: ['media'], w: 2, value: { path: 'profile', amount: 0.4 },
    from: (c, rng) => penName(rng, `producer, a public affairs program in ${c.city}`),
    subject: (c) => `A producer wants you on a panel`,
    gist: (c) => `the panel on ${c.issue}`,
    body: [
      (c) => `We tape on ${c.day} in ${c.city}: three journalists and a moderator on ${c.issue}, half an hour, no politicians. Your name came up first. We pay scale and the taxi.`,
      (c) => `The program is doing the week in Ottawa and wants someone from ${c.outlet} who was in the room. Twelve minutes, live, by line from the Ottawa studio.`,
    ],
    yes: [
      (c) => `${c.P} would like to do it and has asked me to check the date against the desk's schedule. I have told the news editor, who raises no objection so long as ${c.outlet} is named on the screen. Send me the running order and the other names and I will have ${c.obj} confirm by telephone.`,
    ],
    no: (c) => `the desk does not release its people to other programs in a week like this one`,
  },
  {
    id: 'colleague_help', cls: 'colleagues', fits: ELECTED, w: 2, colleague: true, pair: [0, 1], value: { regard: 1 },
    subject: (c) => `${c.fromName || 'A colleague'} asks a favour`,
    gist: (c, v) => (v ? 'the constituency file you asked about' : `the figures on ${c.issue} you asked to borrow`),
    body: [
      (c) => `Your office put together some numbers on ${c.issue} that I am told are better than the department's. I have a meeting with my own people on ${c.day} and nothing to show them. Could your staff send over what you have? I will return the favour and the paper.`,
      (c) => `A constituent of mine has a file that looks exactly like one your office is said to have cracked. Who did you call, and what did you say? I am not too proud to copy.`,
    ],
    yes: [
      (c) => `${c.P} said to send you everything, so I have: the whole folder on ${c.issue} is in tonight's messenger bag, with the two pages that matter clipped on top and the name of the official who finally answered the telephone. ${c.Pn} asks only that the figures be checked against your own riding before you quote them.`,
      (c) => `Gladly. The paper is on its way to your office, and I have written out the order in which the calls were made, because the order was half of it. ${c.P} asked me to say that ${c.pn} would have brought it over ${c.self}.`,
    ],
    no: (c) => `the file belongs to a constituent, and ${c.P} does not let those out of the office`,
  },
  {
    id: 'colleague_vote', cls: 'colleagues', fits: ELECTED, w: 1, colleague: true, vote: true, value: { regard: 1.2 },
    subject: (c) => `${c.fromName || 'A colleague'} wants your support`,
    gist: (c) => `your support for the private member's motion on ${c.issue}`,
    body: [
      (c) => `My motion on ${c.issue} comes up in private members' hour when we are next sitting and I am ${c.n} names short of a respectable showing. I am not asking you to speak. I am asking you to be seen in your seat and to say so to one or two others.`,
      (c) => `I mean to put down a motion on ${c.issue} and I would like a seconder from your part of the country. You know the file. Tell me yes and I will send the wording; tell me no and we are still friends.`,
    ],
    yes: [
      (c) => `${c.P} asked me to say that ${c.pn} is well disposed to it and would like to see the wording, which you may send here. I am to be careful to add that this is not ${c.pos} word on how ${c.pn} votes; that ${c.pn} will give you ${c.self}.`,
    ],
    no: (c) => `${c.pn} does not give ${c.pos} vote or ${c.pos} name through ${c.pos} staff, to anyone`,
  },
  {
    id: 'source_note', cls: 'colleagues', fits: ['media'], w: 2, colleague: true, anyParty: true, pair: [0, 1], value: { regard: 1 },
    subject: (c) => `${c.fromName || 'A source'} sends a note`,
    gist: (c, v) => (v ? `what you have for ${c.name} on ${c.issue}` : `what you said to ${c.name} about ${c.issue}`),
    body: [
      (c) => `What I told you about ${c.issue} was for your understanding and not for print, and I am no longer sure I said so clearly. I would be obliged if you would telephone me before anything appears.`,
      (c) => `You were fair to me the last time. There is something moving on ${c.issue} that your readers have not been told, and I would rather it came out straight. I am at the usual number after six.`,
    ],
    yes: [
      (c) => `${c.P} has your note. Nothing you have said to ${c.obj} has been set in type, and I have ${c.pos} word that nothing will be before the two of you have spoken. I have not asked what the matter is and I have made no note of it.`,
      (c) => `${c.P} has your note and will be at the usual number after six on the first evening ${c.pn} can manage. I have not asked what it is about, I have written nothing down, and nobody else at ${c.outlet} knows you called.`,
    ],
    no: (c) => `${c.P} settles what is on and off the record with a source directly, and never through the desk`,
  },
  {
    id: 'staff_ask', cls: 'colleagues', fits: ['staffer'], w: 3, colleague: true, pair: [0, 1], value: { regard: 1 },
    subject: (c) => `${c.fromName || 'A member'}'s office wants a note`,
    gist: (c, v) => (v ? `the line on ${c.issue}` : `the background note on ${c.issue}`),
    body: [
      (c) => `My member speaks to a service club on ${c.day} and wants two pages on ${c.issue}: what we say, what they say, and the one figure that wins the argument. Your shop is said to have it.`,
      (c) => `Is there a line on ${c.issue} yet? I have had ${c.n} calls from the riding and I am making it up as I go, which is how people in my position end up in the newspaper.`,
    ],
    yes: [
      (c) => `The note on ${c.issue} is attached, the current version, with the figure checked on ${c.day}. ${c.P} wrote most of it and asked me to pass on one caution: the second page is for your member's eyes and not for the lectern.`,
      (c) => `There is a line, and I have copied it out for you below with the three questions it does not answer, so that you are not surprised by them. ${c.P} will telephone when ${c.pn} can to walk you through the rest.`,
    ],
    no: (c) => `the note is still with the leader's office and cannot go out until it comes back`,
  },
  {
    id: 'hq_form', cls: 'party', fits: ['mp', 'mla', 'candidate', 'senator', 'organiser', 'staffer'], w: 2, needParty: true, routine: true, pair: [0, 1], value: { path: 'partyBase', amount: 0.3 },
    from: (c, rng) => penName(rng, `${c.partyShort} national headquarters`),
    subject: () => 'Headquarters wants a form back',
    gist: (c, v) => (v ? 'the organisation questionnaire' : 'the delegate list for the policy conference'),
    body: [
      (c) => `National headquarters still lacks your delegate list for the policy conference. The deadline was ${c.day}. A list of ${c.n} names with addresses, on the yellow form, by return of post, please. Ridings that file late are seated at the back.`,
      (c) => `Enclosed is the organisation questionnaire that goes to every constituency: membership as of the first of the month, money in the bank, polls with a captain, polls without. Headquarters cannot plan a campaign around ridings it knows nothing about.`,
    ],
    yes: [
      (c) => `The yellow form is enclosed, complete: ${c.n} names with addresses, each one telephoned to confirm. It is the list the riding executive approved, and I have changed nothing in it. If headquarters wants alternates I can have two more names within the week.`,
      (c) => `The questionnaire is filled in and enclosed. I have given the real numbers, including the ones nobody enjoys reading, because ${c.P} said headquarters is no use to us if we flatter it.`,
    ],
    no: (c) => `the list cannot be given until the riding executive has met to approve it`,
  },
  {
    id: 'fund_letter', cls: 'party', fits: ['mp', 'candidate', 'senator', 'organiser'], w: 1, needParty: true, own: 'it goes out to your own people over your signature, and only you can lend that', value: { path: 'partyBase', amount: 0.4 },
    from: (c, rng) => penName(rng, `finance committee, ${c.partyShort}`),
    subject: () => 'The finance committee wants your signature',
    gist: () => 'the fall appeal over your signature',
    body: [
      (c) => `The fall appeal goes to ${c.n * 1000} households next month and tests better over a local signature than over the leader's. May we use yours in ${c.town}? The text is enclosed; you may change a sentence but not the amount we ask for.`,
    ],
    yes: [
      (c) => `${c.P} has read the text and agrees to it going out over ${c.pos} signature in ${c.town}, with one sentence changed: the second paragraph now names the riding and not the region. The signature block is enclosed. ${c.Pn} asks that the returns for ${c.town} be reported to this office monthly.`,
    ],
    no: (c) => `${c.pn} signs nothing that asks ${c.pos} own people for money without reading the final proof ${c.self}`,
  },
  {
    id: 'brief_offer', cls: 'lobbyists', fits: ['mp', 'mla', 'candidate', 'senator', 'mayor', 'organiser', 'staffer', 'union', 'business'], w: 2, value: { path: 'groups.business', amount: 0.3 },
    from: (c, rng) => penName(rng, `director of government relations, a national trade association`),
    subject: (c) => `A trade association sends a brief on ${c.issue}`,
    gist: (c) => `the association's brief on ${c.issue}`,
    body: [
      (c) => `I enclose our association's brief on ${c.issue}: ${c.n * 4} pages, with a one-page summary for busy people. Our members employ a good many of the people you answer to. We would welcome half an hour to walk you through it before positions harden.`,
      (c) => `Our board has asked me to make sure that you, in particular, see the enclosed figures on ${c.issue} before the department's version reaches you. We ask for nothing but a reading and, if you can spare it, a meeting.`,
    ],
    yes: [
      (c) => `Your brief has arrived and is on ${c.P}'s reading pile, summary uppermost. I have read it myself and made a page of notes on the figures that differ from the department's, which ${c.pn} will want. A reading I can promise you. A meeting is ${c.pos} to give, and ${c.pn} gives them ${c.self}.`,
    ],
    no: (c) => `${c.pn} does not take briefs or meetings on ${c.issue} while it is unsettled, from either side`,
  },
  {
    id: 'flack', cls: 'lobbyists', fits: ['media'], w: 2, value: { path: 'press', amount: 0.2 },
    from: (c, rng) => penName(rng, `a public relations counsel in ${c.city}`),
    subject: () => 'A publicist has a story for you',
    gist: (c) => `the story you were offered on ${c.issue2}`,
    body: [
      (c) => `My client has commissioned a study on ${c.issue2} that your readers will find surprising. I can offer ${c.outlet} the first look, the author for an interview and a tour of the plant, if the piece can run before the minister speaks.`,
      (c) => `You will have had our release. I am writing to you personally because yours is the byline our chairman reads. Lunch at the Château, at your convenience, and no expectation attached.`,
    ],
    yes: [
      (c) => `${c.P} has your material and will read the study, all of it, which is more than a release usually gets. ${c.Pn} asked me to say plainly that ${c.outlet} decides what runs and when, that nobody here is bought a lunch, and that if the numbers stand up you will hear from ${c.obj}.`,
    ],
    no: (c) => `${c.outlet} does not take a first look that comes with a publication date attached`,
  },
  {
    id: 'other_firm', cls: 'lobbyists', fits: ['lobbyist'], w: 2, value: { path: 'groups.business', amount: 0.3 },
    from: (c, rng) => penName(rng, `partner in another government relations firm`),
    subject: () => 'Another firm proposes to share a file',
    gist: (c) => `the joint approach on ${c.issue}`,
    body: [
      (c) => `Your client and mine want the same thing out of ${c.issue} and are paying two firms to ask for it separately. One delegation would be taken more seriously than two. Shall we talk before the committee sits?`,
    ],
    yes: [
      (c) => `${c.P} sees the sense in it and has asked me to compare calendars. I have told our client nothing yet, and will not until the two of you have agreed who speaks for the delegation, since that is the only question that ever sinks these things.`,
    ],
    no: (c) => `the firm does not share a file without its client's written say-so, which it does not have`,
  },
  {
    id: 'student', cls: 'strangers', fits: null, w: 1, value: { path: 'profile', amount: 0.15 },
    from: (c, rng) => penName(rng, `a graduate student at ${c.univ}`),
    subject: (c) => `A student at ${String(c.univ).replace(/^the /, '')} has questions`,
    gist: (c) => `your questions for the thesis on ${c.issue}`,
    body: [
      (c) => `I am writing a thesis on ${c.issue} and how people in public life decide what to say about it. I have ${c.n} questions. I know you are busy. My supervisor says nobody in ${c.posWord} will answer; I have a small bet with him that you will.`,
      (c) => `My thesis is on ${c.issue}, and every book on it was written by someone who was not there. You were. I enclose ${c.n} questions; a sentence on each would be more than my committee expects me to get.`,
    ],
    yes: [
      (c) => `You have won your bet with your supervisor, or you would have if you had one. ${c.P} went through your questions with me by telephone and the answers are enclosed, ${c.n} of them, in ${c.pos} words and not mine; where ${c.pn} would not answer, ${c.pn} has said so and said why, which you may find more useful than the answers.`,
      (c) => `${c.P} read your ${c.n} questions and asked me to say that ${c.pn} wishes the newspapers asked them. The answers are enclosed. One condition: when the thesis is done, a copy comes to this office.`,
    ],
    no: (c) => `the office cannot answer questionnaires, there being a good many of them and one of ${c.obj}`,
  },
  {
    id: 'pupil', cls: 'strangers', fits: null, w: 1, value: { path: 'profile', amount: 0.15 },
    from: (c, rng) => penName(rng, `a Grade 10 pupil in ${c.city}`),
    subject: (c) => `A schoolchild in ${c.city} drew your name`,
    gist: () => 'what you do all day, and whether you like it',
    body: [
      (c) => `Our Grade 10 class in ${c.city} drew names out of a hat and I drew yours. We are to write to a real person in public life and ask what they actually do all day, and whether they like it. Please answer, because my friend drew a hockey player and he has already written back.`,
    ],
    yes: [
      (c) => `${c.P} asked me to tell you that yours was the best letter of the month. I enclose a page ${c.pn} dictated about what ${c.pn} does all day, with the dull parts left in, and a photograph, signed. ${c.Pn} likes it most days. Tell your friend that a hockey player has a shorter season.`,
    ],
    no: (c) => `the office receives more school letters than it can answer, and ${c.P} will not send a printed card in place of a reply`,
  },
  {
    id: 'scheme', cls: 'strangers', fits: null, w: 1, value: null,
    from: (c, rng) => penName(rng, `of ${c.city}`),
    subject: () => 'A plan to end inflation, with enclosures',
    gist: () => 'your proposal and its enclosures',
    body: [
      (c) => `I have worked out, over ${c.n} years and at my own expense, a method by which inflation may be ended in eighteen months without unemployment. It rests on a second currency redeemable only in Canadian goods. The Bank of Canada has had my paper since ${c.since + 20} and has not replied. I enclose ${c.n * 6} pages.`,
      (c) => `The tides of the Bay of Fundy could heat every house east of ${c.city} and I can prove it on one sheet of paper. Three ministers have ignored me. I am told you are different.`,
    ],
    yes: [
      (c) => `Your paper has been received and read, all of it, by me, and its summary by ${c.P}. ${c.Pn} asked me to thank you for the work that is plainly in it and to say honestly that ${c.pn} is not the person to judge it. I have sent it to the research branch of the Library of Parliament, who are, and asked them to reply to you directly.`,
    ],
    no: (c) => `${c.P} is not in a position to take up proposals of this kind, however carefully made`,
  },
  {
    id: 'job_seeker', cls: 'strangers', fits: null, w: 1, value: { path: 'profile', amount: 0.1 },
    from: (c, rng) => penName(rng, `a recent graduate, ${c.city}`),
    subject: () => 'A young graduate looks for work',
    gist: () => 'your application for a place in the office',
    body: [
      (c) => `I finished a degree in political science in the spring and I have been pumping gasoline in ${c.city} since. I type sixty words a minute, I will work for nothing until Christmas, and I have read everything you have said about ${c.issue}. Is there a desk?`,
    ],
    yes: [
      (c) => `There is no desk at present, and I would be doing you no kindness to pretend there might be. ${c.P} asked me to keep your letter on file all the same, which ${c.pn} does not ask often, and to send you the names of two offices that are hiring; they are below. Use ${c.pos} name when you write to them.`,
    ],
    no: (c) => `there is no opening in the office and none expected`,
  },
];
export const LETTERS = F(Object.fromEntries(T.map((t) => [t.id, t])));

const POS_WORD = { mp: 'the House', mla: 'the legislature', candidate: 'politics', senator: 'the Senate', mayor: 'municipal life', media: 'the Gallery', staffer: 'the back rooms', organiser: 'the party', lobbyist: 'this business', union: 'the labour movement', business: 'business' };
const PARTY_SHORT = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };

function fitsLetter(state, world, t) {
  const p = state.player, pos = posOf(state);
  if (t.fits && !t.fits.includes(pos)) return false;
  if (t.needHome && (p.ridingDeferred || !p.ridingId)) return false;
  if (t.needParty && (!p.party || p.party === 'OTH' || !PARTY_SHORT[p.party])) return false;
  if (t.id === 'voter_view' && (p.ridingDeferred || !p.ridingId) && pos !== 'senator') return false;
  return true;
}
/** A real person to sign the letter: a Gallery reporter, or a colleague (same party unless the letter takes anyone). */
function realSender(state, world, t, rng) {
  const p = state.player;
  if (t.reporter) {
    const rs = Object.values(world.npcs).filter((n) => n.kind === 'reporter' && isActive(state, world, n.id)).map((n) => n.id).sort();
    return rs.length ? rs[rng.int(0, rs.length - 1)] : null;
  }
  if (t.colleague) {
    const sitting = Object.values(state.ridings || {}).map((x) => x.mp).filter((id) => id && id !== p.id && world.npcs?.[id] && isActive(state, world, id));
    const pool = sitting.filter((id) => t.anyParty || !p.party || (state.npcs?.[id]?.party || world.npcs[id].party) === p.party).sort();
    return pool.length ? pool[rng.int(0, pool.length - 1)] : null;
  }
  return null;
}

/** One letter, written now. Returns null when nothing fits. */
export function writeLetter(state, world, rng, { only = null, seq = 0 } = {}) {
  const pool = T.filter((t) => (!only || only.includes(t.id)) && fitsLetter(state, world, t));
  if (!pool.length) return null;
  const recent = new Set((state.inbox.letters || []).filter((l) => l.week >= state.week - 5).map((l) => l.tpl));
  const open = pool.filter((t) => !recent.has(t.id));
  const t = rng.weighted(open.length ? open : pool, (x) => x.w || 1);
  const c = postCtx(state, world, rng);
  c.posWord = POS_WORD[c.position] || 'public life';
  c.partyShort = PARTY_SHORT[c.party] || 'party';
  let from = null;
  if (t.reporter || t.colleague) {
    const id = realSender(state, world, t, rng);
    if (!id) return null;
    from = id; c.fromName = card(state, world, id)?.name || null;
  } else {
    // nobody who writes in shares a name with the people who open the mail
    const staff = [state.player.name, ...Object.values(state.player.office?.staff || {}).map((x) => x?.name), ...Object.values(state.player.office?.aides || {}).map((x) => x?.name)].filter(Boolean);
    for (let i = 0; i < 5; i++) { from = t.from(c, rng); if (!staff.includes(from.name)) break; }
  }
  const bodyFn = fresh(state, rng, `post.${t.id}`, t.body);
  const vi = t.body.indexOf(bodyFn);
  const body = bodyFn(c);
  const v = t.value ? { ...t.value } : null;
  if (v?.path && v.alt && (state.player.ridingDeferred || !state.player.ridingId) && /^(local|association)$/.test(v.path)) { v.path = v.alt; }
  if (v) delete v.alt;
  return {
    id: `L-${state.week}-${seq}`, tpl: t.id, cls: t.cls, from, week: state.week, lapseWeek: state.week + LETTER_LAPSE, subject: t.subject(c), text: body, gist: t.gist(c, vi), v: vi, value: v,
    invite: t.invite || null, press: !!t.press, vote: !!t.vote, routine: !!t.routine, own: t.own || null, answered: null,
    // the facts the reply is written from, kept with the letter so that the answer matches what was asked
    facts: { issue: c.issue, issue2: c.issue2, town: c.town, street: c.street, club: c.club, city: c.city, univ: c.univ, n: c.n, sum: c.sum, day: c.day, since: c.since, outlet: c.outlet, client: c.client, office: c.office, posWord: c.posWord, partyShort: c.partyShort, fromName: c.fromName || null },
  };
}

/** The week's post: none, one or two letters; nothing new while the pile is already deep. */
export function deliverPost(state, world) {
  const L = (state.inbox.letters ||= []);
  const waiting = L.filter((l) => !l.answered).length;
  const out = [];
  if (state.week < 2 || waiting >= LETTER_MAX_WAITING) return out;
  const rng = rngFor(state, 'post');
  const n = rng.weighted([{ n: 0, w: 30 }, { n: 1, w: 48 }, { n: 2, w: 22 }]).n;
  for (let i = 0; i < n; i++) { const l = writeLetter(state, world, rng, { seq: i }); if (l && !L.some((x) => x.id === l.id)) { L.push(l); out.push(l); } }
  return out;
}
/** What the player can do with a letter, in words. */
export function letterOptions(state, l) {
  if (!l || l.answered) return [];
  const inv = l.invite;
  return [
    inv ? { id: 'L-go', label: `Accept and go yourself (${inv.hours} h)` } : { id: 'L-self', label: 'Answer it yourself (½ h)' },
    { id: 'L-aide', label: inv ? (inv.local ? 'Send your aide in your place' : 'Have your aide send regrets') : 'Have your aide answer' },
    { id: 'L-decline', label: 'Decline politely' },
  ];
}
