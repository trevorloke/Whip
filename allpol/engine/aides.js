// The aides (owner feedback 7 Dec: "when you fast-forward, the character still needs to interact with other
// characters, they cannot just leave people on read"). While the player is away (a fast-forward), or whenever the
// player asks, the people who work for the player answer what is waiting in the player's name: phone slips, letters,
// constituents at the door, lobbyists, invitations, cards on the desk, replies on the boards. Each item gets a real
// outcome and a real reply, written from the game as it stands: answered, accepted, declined with a reason, or held
// with a holding reply because it needs the player personally. The player's standing instructions decide which.
//
// Worth: a personal reply is worth the most; an aide's reply less; a holding reply less again, and far better than
// silence. Nobody an aide answered is ever charged as ignored, and a held item answered personally afterwards earns
// the full personal value. A weak aide now and then gets one wrong, and it shows; a strong one earns goodwill.
//
// Every position has its equivalent of the member's two staffers: a campaign manager, a senator's secretary, the
// Gallery bureau's desk assistant or answering service, a colleague in the office, a deputy organiser, the clerk, a
// constituency secretary, an associate, an executive assistant, a secretary.
import { applyDelta, labelFor } from './effects.js';
import { rngFor } from './rng.js';
import { clamp, round, lowerKeep, cap1, poss, truncWords } from './util.js';
import { card, queueRegard, isActive } from './npc.js';
import { weekStart, isSitting } from './time.js';
import { fresh } from './lines.js';
import { ensureOffice, hasOffice, staffSlots } from './office.js';
import { fixedBlocks } from './activities.js';
import { LETTERS, penName, letterOptions } from './post.js';
import { CONVERSATION } from './rules/balance.js';

const F = (o) => Object.freeze(o);
const posOf = (state) => state.player.position || 'mp';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dateWord = (week) => { const d = weekStart(week); return `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`; };

// ------------------------------------------------------------------------------------------------ what it is worth
/** Regard and standing by who answered: the player, an aide warmly, an aide briefly, a holding reply, nobody. */
export const AIDE_WORTH = F({
  personal: 1, warm: 0.6, brief: 0.4, holding: 0, decline: -0.3,
  slipPersonal: 0.6, slipWarm: 0.4, slipBrief: 0.25, slipDecline: -0.3, slipHeldLapse: CONVERSATION.heldLapseRegard, gatekeeperHeldLapse: CONVERSATION.heldGatekeeperLapse,
  requestAide: 0.5, requestAideBrief: 0.4, requestHeldLapse: 0.15, mishap: -0.8, goodwill: 0.3,
});

// ------------------------------------------------------------------------------------------------ standing instructions
export const AIDE_CLASSES = F(['constituents', 'colleagues', 'press', 'lobbyists', 'invitations', 'party', 'strangers']);
export const AIDE_MODES = F({
  warm: { label: 'Answer warmly', note: 'A full, friendly reply in your name.' },
  brief: { label: 'Answer briefly', note: 'Two or three courteous lines.' },
  decline: { label: 'Decline politely', note: 'A civil no, with a reason.' },
  hold: { label: 'Hold for me', note: 'A holding reply; it waits for you.' },
});
// The classes as each position knows them (null: that position has no such people).
const CLASS_WORDS = F({
  mp: { constituents: 'Constituents', colleagues: 'Other members and senators', press: 'The press', lobbyists: 'Lobbyists', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
  candidate: { constituents: 'Voters in the riding', colleagues: 'Members and other candidates', press: 'The press', lobbyists: 'Lobbyists', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
  senator: { constituents: 'People from your province', colleagues: 'Other senators and members', press: 'The press', lobbyists: 'Lobbyists', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
  staffer: { constituents: null, colleagues: 'Members and other staff', press: 'The press', lobbyists: 'Lobbyists', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
  organiser: { constituents: 'Party members and volunteers', colleagues: 'Members and candidates', press: 'The press', lobbyists: 'Lobbyists', invitations: 'Invitations', party: 'Headquarters', strangers: 'Strangers' },
  media: { constituents: 'Readers and viewers', colleagues: 'Sources', press: 'Other newsrooms', lobbyists: 'Publicists and lobbyists', invitations: 'Invitations', party: null, strangers: 'Strangers' },
  mla: { constituents: 'Constituents', colleagues: 'Other members of the legislature', press: 'The press', lobbyists: 'Lobbyists', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
  mayor: { constituents: 'Ratepayers', colleagues: 'Councillors and other mayors', press: 'The press', lobbyists: 'Developers and lobbyists', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
  lobbyist: { constituents: 'Clients', colleagues: 'The people you lobby', press: 'The press', lobbyists: 'Other firms', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
  union: { constituents: 'Members and locals', colleagues: 'Other labour leaders', press: 'The press', lobbyists: 'Employers and lobbyists', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
  business: { constituents: 'Customers and suppliers', colleagues: 'Other executives', press: 'The press', lobbyists: 'Lobbyists and trade associations', invitations: 'Invitations', party: 'The party', strangers: 'Strangers' },
});
const BASE = F({ constituents: 'warm', colleagues: 'brief', press: 'hold', lobbyists: 'hold', invitations: 'brief', party: 'brief', strangers: 'brief' });
const DEFAULTS = F({
  mp: {}, mla: {}, senator: { constituents: 'brief' }, candidate: { party: 'warm', invitations: 'warm' }, mayor: { lobbyists: 'brief' },
  staffer: { colleagues: 'warm', strangers: 'decline' }, organiser: { constituents: 'warm', party: 'warm' },
  media: { constituents: 'brief', colleagues: 'hold', press: 'brief', lobbyists: 'brief' }, lobbyist: { constituents: 'warm', colleagues: 'hold', lobbyists: 'brief' },
  union: { lobbyists: 'brief' }, business: { constituents: 'brief', lobbyists: 'brief' },
});
const PARTY_POS = ['mp', 'candidate', 'senator', 'staffer', 'organiser', 'mla'];
/** The plain switches a position has, with its own words for them. */
function switchWords(state) {
  const pos = posOf(state), p = state.player;
  const hasParty = !!p.party && p.party !== 'OTH' && pos !== 'media';
  return {
    localInvitations: pos === 'staffer' ? null : pos === 'media' ? 'Accept routine invitations (the desk sends someone in my place)' : 'Accept local invitations (my aide goes in my place)',
    noVoteCommit: ['mp', 'senator', 'mla', 'mayor'].includes(pos) ? (pos === 'mayor' ? 'Never commit me to a vote in council' : 'Never commit me to a vote') : null,
    noPress: pos === 'media' ? null : 'Never speak to the press for me',
    stopLeader: pos === 'media' ? 'my editor' : hasParty && PARTY_POS.includes(pos) ? 'the leader' : null,
    stopWhip: ['mp', 'senator', 'mla'].includes(pos) && hasParty ? 'the Whip' : null,
    stopCrisis: pos === 'media' ? 'a complaint about my work' : 'a press crisis',
    stopMoney: 'money',
  };
}
/** Sensible defaults for the position: a player who never opens the panel is still well served. */
export function defaultInstructions(state) {
  const pos = posOf(state);
  const words = CLASS_WORDS[pos] || CLASS_WORDS.mp;
  const classes = {};
  for (const k of AIDE_CLASSES) if (words[k] && !(k === 'party' && (!state.player.party || state.player.party === 'OTH'))) classes[k] = (DEFAULTS[pos] || {})[k] || BASE[k];
  return { classes, switches: { localInvitations: true, noVoteCommit: true, noPress: pos !== 'media', stopLeader: true, stopWhip: true, stopCrisis: true, stopMoney: false } };
}
/** The instructions in force: the player's own where set, the position's defaults for the rest. */
export function instructionsOf(state) {
  const d = defaultInstructions(state);
  const own = state.player.office?.standing || {};
  const classes = {};
  for (const k of Object.keys(d.classes)) classes[k] = AIDE_MODES[own.classes?.[k]] ? own.classes[k] : d.classes[k];
  const sw = switchWords(state);
  const switches = {};
  for (const k of Object.keys(d.switches)) switches[k] = sw[k] == null ? d.switches[k] : typeof own.switches?.[k] === 'boolean' ? own.switches[k] : d.switches[k];
  return { classes, switches };
}
/** Change them: {classes: {press: 'brief'}, switches: {noPress: false}}. Unknown keys are ignored. */
export function setInstructions(state, patch = {}) {
  const o = ensureOffice(state);
  const cur = (o.standing ||= { classes: {}, switches: {} });
  cur.classes ||= {}; cur.switches ||= {};
  const d = defaultInstructions(state);
  for (const [k, v] of Object.entries(patch.classes || {})) if (k in d.classes && AIDE_MODES[v]) cur.classes[k] = v;
  for (const [k, v] of Object.entries(patch.switches || {})) if (k in d.switches) cur.switches[k] = !!v;
  if (patch.reset) { cur.classes = {}; cur.switches = {}; }
  o.standingSeen = true;
  return instructionsOf(state);
}
/** The panel as the UI shows it: only the classes and switches this position has, in its own words. */
export function instructionsView(state, world) {
  const I = instructionsOf(state), o = ensureOffice(state);
  const pos = posOf(state), words = CLASS_WORDS[pos] || CLASS_WORDS.mp, sw = switchWords(state);
  const team = aideTeam(state, world);
  const d = defaultInstructions(state);
  return {
    seen: !!o.standingSeen,
    classes: Object.keys(I.classes).map((k) => ({ id: k, label: words[k], mode: I.classes[k], isDefault: I.classes[k] === d.classes[k] })),
    modes: Object.entries(AIDE_MODES).map(([id, m]) => ({ id, ...m })),
    switches: ['localInvitations', 'noVoteCommit', 'noPress'].filter((k) => sw[k]).map((k) => ({ id: k, label: sw[k], on: !!I.switches[k] })),
    stops: ['stopLeader', 'stopWhip', 'stopCrisis', 'stopMoney'].filter((k) => sw[k]).map((k) => ({ id: k, label: sw[k], on: !!I.switches[k] })),
    aides: team.list.map((a) => ({ name: a.name, title: a.title, where: a.where, skill: Math.round(a.skill), handles: a.handles, note: skillNote(a) })),
  };
}
const skillNote = (a) => { const e = eff(a); return e >= 3.4 ? 'Very good at this: people remember the replies.' : e >= 2.2 ? 'Reliable.' : 'Willing, but green: expect the odd slip.'; };

// ------------------------------------------------------------------------------------------------ who the aides are
const eff = (s) => (s ? s.skill * (0.6 + (s.morale ?? 60) / 250) : 0.6);
const FOCUS_CLASS = F({ casework: ['constituents'], organiser: ['invitations', 'party'], local_press: ['press'], policy: ['colleagues', 'strangers'], media: ['press'], backroom: ['party', 'lobbyists'] });
const effFor = (a, cls) => eff(a) + ((FOCUS_CLASS[a?.focus] || []).includes(cls) ? 0.8 : 0);
// The equivalent of the two staffers, by position (owner feedback 7 Dec).
const EQUIV = F({
  candidate: { title: 'campaign manager', alt: 'campaign volunteer', where: 'the campaign office' },
  senator: { title: 'secretary', where: 'the Senate office' },
  media: { title: 'news clerk', alt: 'operator at the bureau\'s answering service', where: 'the bureau' },
  staffer: { title: 'colleague in the office', where: 'the office' },
  organiser: { title: 'party office assistant', where: 'the party office' },
  mayor: { title: 'clerk', where: 'the mayor\'s office' },
  mla: { title: 'legislature assistant', where: 'the constituency office' },
  lobbyist: { title: 'associate', where: 'the firm' },
  union: { title: 'secretary-treasurer', where: 'the union\'s head office' },
  business: { title: 'executive assistant', where: 'the executive office' },
});
function princOf(state) {
  const p = state.player, pos = posOf(state);
  const last = String(p.name || '').trim().split(/\s+/).slice(-1)[0] || p.name;
  const g = p.gender === 'm' || p.gender === 'f' ? p.gender : null;
  const P = pos === 'senator' ? `Senator ${last}` : pos === 'mayor' ? `Mayor ${last}` : g === 'm' ? `Mr. ${last}` : g === 'f' ? `Ms. ${last}` : p.name;
  return g === 'm' ? { P, pn: 'he', obj: 'him', pos: 'his', self: 'himself' } : g === 'f' ? { P, pn: 'she', obj: 'her', pos: 'her', self: 'herself' } : { P, pn: P, obj: P, pos: poss(P), self: 'in person' };
}
/** The people who answer for the player: {home, desk, list}. `home` takes what comes from home; `desk` the rest. */
export function aideTeam(state, world) {
  const p = state.player, pos = posOf(state), o = ensureOffice(state);
  const { P } = princOf(state);
  const r = p.ridingDeferred ? null : world?.ridingById?.[p.ridingId] || null;
  const town = r ? String(r.name).split(/[—–-]/)[0].trim() : null;
  if (hasOffice(state)) {
    const mk = (s, role) => (s ? { ...s, role, title: role === 'riding' ? 'riding staffer' : 'Hill staffer', where: role === 'riding' ? `${poss(P)} constituency office${town ? ` in ${town}` : ''}` : `${poss(P)} office on Parliament Hill`, handles: role === 'riding' ? 'the riding: constituents, casework, local invitations' : 'Ottawa: colleagues, the party, the press, lobbyists' } : null);
    const home = mk(o.staff?.riding, 'riding'), desk = mk(o.staff?.hill, 'hill');
    const spare = { id: 'aide_switchboard', role: 'switchboard', name: 'the House of Commons message centre', title: 'message centre', where: 'the House of Commons message centre', skill: 1, morale: 50, generic: true, handles: 'messages only, until you hire someone' };
    return { home: home || desk || spare, desk: desk || home || spare, list: [home, desk].filter(Boolean).length ? [home, desk].filter(Boolean) : [spare] };
  }
  const E = EQUIV[pos] || EQUIV.business;
  const A = (o.aides ||= {});
  if (!A[pos]) {
    const rng = rngFor({ seed: state.seed, week: 0 }, 'aide', pos, p.id);
    // the assistant who came with the job keeps the telephone (creation.js); otherwise a new name
    const la = p.staff?.la ? card(state, world, p.staff.la) : null;
    A[pos] = { id: `aide_${pos}`, role: 'aide', name: la?.name || penName(rng, '').name, gender: la?.gender || null, skill: rng.int(2, 4), morale: 62, focus: null };
  }
  const broadcast = pos === 'media' && ['tv', 'radio'].includes(world?.outletById?.[p.outlet]?.kind);
  const volunteer = pos === 'candidate' && !r;
  const title = (broadcast || volunteer) && E.alt ? E.alt : pos === 'mayor' ? `${r?.setting === 'urban' ? 'city' : 'town'} clerk` : E.title;
  const where = pos === 'media' ? `the ${world?.outletById?.[p.outlet]?.name?.replace(/^The /, '') || 'Gallery'} bureau` : pos === 'senator' ? `${poss(P)} office in the Senate` : pos === 'mla' ? `${poss(P)} constituency office${town ? ` in ${town}` : ''}` : pos === 'candidate' ? `${poss(P)} campaign office${town ? ` in ${town}` : ''}` : E.where;
  // the staff page's people (office.js staffSlots): the aide answers the mail; a second reads the writing beside them
  const S = staffSlots(state);
  const cr = S?.staff.aide;
  const a = { ...A[pos], ...(cr ? { name: cr.name, gender: cr.gender ?? A[pos].gender ?? null, skill: cr.skill, morale: cr.morale, focus: cr.focus } : {}), title, where, handles: 'everything that reaches you' };
  const second = S?.staff.second ? { ...S.staff.second, role: 'second', title: S.roles.second.label.toLowerCase(), where: S.roles.second.where, handles: 'the writing, beside the first' } : null;
  return { home: a, desk: a, list: second ? [a, second] : [a] };
}
const aideFor = (team, cls, local = false) => (cls === 'constituents' || local ? team.home : team.desk);

// ------------------------------------------------------------------------------------------------ the words
const AWAY = F({
  mp: (c) => (c.town ? `is in ${c.town} for the recess` : 'is away from Ottawa for the recess'),
  senator: () => 'is away from Ottawa while the Senate stands adjourned',
  mla: (c) => (c.town ? `is in ${c.town} while the legislature is up` : 'is away from the legislature'),
  candidate: (c) => (c.town ? `is on the road in ${c.town} and the townships around it` : 'is on the road'),
  media: () => 'is out of the bureau on assignment', staffer: () => 'is away from the office', organiser: () => 'is on the road in the region', mayor: () => 'is away from the mayor\'s office',
  lobbyist: () => 'is travelling for a client', union: () => 'is out among the locals', business: () => 'is travelling for the company',
});
const honor = (x) => { const n = String(x?.name || '').trim(); const last = n.split(/\s+/).slice(-1)[0]; return !n ? 'Sir or Madam' : x.gender === 'm' ? `Mr. ${last}` : x.gender === 'f' ? `Ms. ${last}` : n; };
/** The facts and words a reply is built from. */
function replyCtx(X, { to, about, aide, facts = {} }) {
  const { state } = X;
  const pr = X.princ;
  const ff = X.mode === 'ff';
  const c = {
    ...facts, ...pr, Pn: cap1(pr.pn), to: honor(to), toName: to?.name || 'them', about: about || 'your message', aide: aide.name, title: aide.title, where: aide.where, town: facts.town || X.town, player: state.player.name,
    titleOf: aide.generic ? `the message centre that takes ${pr.pos} calls` : `${poss(pr.P)} ${aide.title}`,
    day: X.rng.pick(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
  };
  c.away = ff ? (AWAY[posOf(state)] || AWAY.staffer)(c) : `has asked me to answer for ${pr.obj}`;
  c.until = ff ? (X.back?.sitting ? `until the House returns in the week of ${dateWord(X.back.week)}` : X.back ? `until the week of ${dateWord(X.back.week)}` : 'for some weeks yet') : 'this week';
  c.soon = ff ? `as soon as ${pr.pn} is back` : 'before the week is out';
  return c;
}
const pick = (X, key, pool, c) => fresh(X.state, X.rng, `aide.${key}`, pool)(c);
const OPEN = [
  (c) => `${c.to}: ${c.aide} here, ${c.titleOf}.`,
  (c) => `Dear ${c.to}, I am ${c.titleOf}, and I am writing about ${c.about}.`,
  (c) => `${c.to}, this is ${c.aide} at ${c.where}. Your message about ${c.about} is in front of me.`,
  (c) => `Dear ${c.to}, your message about ${c.about} reached ${c.where} on ${c.day}, and I did not want it to sit.`,
  (c) => `Dear ${c.to}, I answer ${poss(c.P)} correspondence when ${c.pn} cannot, and I have ${c.pos} leave to write to you about ${c.about}.`,
];
const SIGN = [
  (c) => `Yours truly, ${c.aide}, ${c.where}.`,
  (c) => `${c.aide}, for ${c.P}.`,
  (c) => `With ${c.pos} regards and my own, ${c.aide}.`,
  (c) => `Sincerely, ${c.aide}, ${c.title}.`,
];
const HOLD = [
  (c) => `${c.P} will want to answer this ${c.self}, so I am not going to guess at ${c.pos} reply. It is at the top of the folder ${c.pn} opens first, and you will hear from ${c.obj} directly ${c.soon}.`,
  (c) => `This is one for ${c.P} personally. ${c.Pn} ${c.away}; I have told ${c.obj} by telephone that it is waiting, and it will not be answered by anyone else in this office.`,
  (c) => `I would rather you had ${c.pos} own answer than mine on ${c.about}. I have set it aside for ${c.obj}, with a note of the day it came, and I will put it in ${c.pos} hand ${c.soon}.`,
  (c) => `${c.P} ${c.away}. Your message about ${c.about} is one ${c.pn} would not thank me for answering, so I am writing only to say that it arrived, that it has been read to ${c.obj}, and that the reply will be ${c.pos} own.`,
];
const DECLINE_REASON = F({
  constituents: (c) => `it lies outside what ${c.pos} office can do`,
  colleagues: (c) => `${c.pos} time ${c.until} is promised elsewhere`,
  press: (c) => `${c.pn} does not comment through ${c.pos} staff`,
  lobbyists: (c) => `${c.pn} takes no meetings on a file while it is unsettled`,
  invitations: (c) => `${c.pos} diary is not ${c.pos} own ${c.until}`,
  party: (c) => `${c.pn} is committed elsewhere ${c.until}`,
  strangers: (c) => `the office cannot take up matters of this kind`,
});
const DECLINE = [
  (c) => `${c.P} is obliged to you for asking, and must say no: ${c.reason}. ${c.Pn} asked me to tell you so plainly, and at once, so that you are not left waiting on an answer.`,
  (c) => `I am sorry to send a disappointing reply. ${c.P} cannot take this up, because ${c.reason}. ${c.Pn} would sooner you heard that now from me than later from nobody.`,
  (c) => `Thank you for thinking of ${c.P}. The answer has to be no, since ${c.reason}; I say it with ${c.pos} regrets, and with the hope that you will ask again another time.`,
];
// What an answer says, by the kind of call it answers. `warm` is fuller; `brief` is two or three lines.
const SLIP = F({
  whip: {
    warm: [
      (c) => `${c.P} ${c.away} and can be reached through this office any morning before nine. ${c.Pn} asked me to give the Whip's office ${c.pos} whole itinerary so that nobody has to go looking, and it went over by messenger today. If the duty roster changes, send it to me and it goes on top of ${c.pos} desk the same day.`,
      (c) => `${c.Pn} wanted the Whip's office to hear it from here first: ${c.P} ${c.away}. I have the caucus notices and I read them to ${c.obj} by telephone on Fridays, so nothing you send will go stale. If there is something the Whip needs to say to ${c.obj} alone, tell me the hour and I will ask ${c.obj} to be at a telephone.`,
    ],
    brief: [
      (c) => `${c.P} ${c.away}. I have the notices and will pass on anything from the Whip the same day.`,
      (c) => `Message received and read to ${c.P}, who ${c.away}. Anything further for ${c.obj} can come through me.`,
    ],
  },
  executive: {
    warm: [
      (c) => `${c.P} asked me to thank you and the executive for the report. I have read ${c.obj} the membership figures and the business of the meeting, and ${c.pn} would like the full minutes: could the secretary send a copy here? I have put the date of the next meeting in front of ${c.obj}, with a note that people are asking when ${c.pn} will be there.`,
      (c) => `The executive's news went to ${c.P} the evening it came. ${c.Pn} asked two things of me: to say thank you for telling ${c.obj} straight, and to ask for the minutes in writing so that ${c.pn} does not have to rely on my summary of them. Both are done with this letter.`,
    ],
    brief: [
      (c) => `The executive's news is noted and passed to ${c.P}, figures and all. Please send the minutes here; ${c.pn} reads them.`,
      (c) => `Thank you. ${c.P} has the gist by telephone and wants the minutes when the secretary has typed them.`,
    ],
  },
  reporter: {
    warm: [
      (c) => `${c.P} is not avoiding you: ${c.pn} ${c.away}. For your piece on ${c.about} you may attribute this much to ${c.pos} office: ${c.pn} has been hearing about it from the people ${c.pn} answers to, and ${c.pn} will say what ${c.pn} thinks of it in ${c.pos} own words. If your deadline falls first, tell me the day and I will try to get ${c.obj} to a telephone.`,
      (c) => `I can give you where ${c.P} is and what ${c.pn} is doing, and you may print both: ${c.pn} ${c.away}. On ${c.about} itself I am not going to put words in ${c.pos} mouth, but I have read ${c.obj} your questions, and ${c.pn} asked me to say that they are fair ones and will be answered.`,
    ],
    brief: [
      (c) => `For your story on ${c.about}: ${c.P} ${c.away}. You may say ${c.pos} office confirms ${c.pn} is following it and will speak to it ${c.self}. I have noted your deadline.`,
      (c) => `${c.P} has your request for comment on ${c.about}. Nothing from this office beyond that; ${c.pn} speaks for ${c.self}.`,
    ],
    decline: (c) => `${c.P} will not be commenting on ${c.about} through this office. That is ${c.pos} standing instruction to me and no reflection on your story.`,
  },
  source: {
    warm: [
      (c) => `${c.P} ${c.away}, and I know ${c.pn} would not want what you have on ${c.about} to go to another desk. I have not asked what it is and I will not write it down. If it will keep, ${c.pn} will call you ${c.soon}; if it will not, tell me a safe hour and I will ask ${c.obj} to ring you from wherever ${c.pn} is.`,
    ],
    brief: [
      (c) => `${c.P} ${c.away}. I have told ${c.obj} you called about ${c.about}; nothing you said has gone further than this desk.`,
    ],
  },
  coffee: {
    warm: [
      (c) => `${c.P} would like that coffee, and said so when I read ${c.obj} your note. I have pencilled in nothing and promised nothing, but your number is on the list of calls ${c.pn} makes ${c.self}, near the top.`,
      (c) => `Your note found ${c.P} in good humour. ${c.Pn} ${c.away}, and asked me to say that the invitation is accepted in principle and that ${c.pn} will telephone to settle the day. I am only the messenger; the conversation is yours and ${c.pos}.`,
    ],
    brief: [
      (c) => `Your invitation has reached ${c.P}, who ${c.away}. You are on ${c.pos} call list.`,
    ],
    decline: (c) => `${c.P} has asked me to send ${c.pos} regrets: ${c.pos} weeks are spoken for ${c.until}. ${c.Pn} hopes you will ask again.`,
  },
  editor: {
    warm: [
      (c) => `For the paper: you may print this as coming from ${c.pos} office. ${c.P} ${c.away}, ${c.pn} has heard a good deal about ${c.about} from people at home, and ${c.pn} means to say something on it ${c.self}. If you want ${c.obj} in person, say so, and I will put the request in front of ${c.obj}; the diary is ${c.pos} own.`,
    ],
    brief: [
      (c) => `${c.P} ${c.away}. For this week's paper, ${c.pos} office can say only that ${c.pn} has your question on ${c.about} and will answer it ${c.self}.`,
    ],
    decline: (c) => `${c.P} is giving no quotations through ${c.pos} office on ${c.about}; ${c.pn} would rather say nothing this week than something half-considered.`,
  },
  generic: {
    warm: [
      (c) => `${c.P} has your message about ${c.about}. I read it to ${c.obj} over the telephone on ${c.day}, and ${c.pn} asked me to thank you and to say that it will have ${c.pos} attention. I have opened a file under your name, so that nothing has to be explained twice when you and ${c.pn} speak.`,
      (c) => `Your message about ${c.about} did not go into a pile. ${c.P} ${c.away}; I gave ${c.obj} the whole of it the same evening and wrote down what ${c.pn} said, which was that you were right to call and that ${c.pn} wants to hear the rest from you.`,
    ],
    brief: [
      (c) => `Your message about ${c.about} has been passed to ${c.P}, who ${c.away}. Thank you for it; it is on file here under your name.`,
      (c) => `Received, and read to ${c.P} on ${c.day}. ${c.Pn} thanks you for it.`,
    ],
  },
});
// What the riding staffer did with a constituent's file, by kind: done, still open, and how it can go wrong.
const CASE = F({
  pension: { about: 'the Old Age Security cheques that stopped coming', dept: 'the Income Security office', did: 'traced the missing cheques to the old address and had replacements issued; they should reach you within ten days', wrong: 'sent the change-of-address form to the wrong regional office, and the cheques are no nearer' },
  immigration: { about: 'your family\'s sponsorship file', dept: 'the Department of Employment and Immigration', did: 'obtained the visa office\'s file number and the name of the officer who must answer for it; both are enclosed, and the department has been asked for a decision date in writing', wrong: 'quoted the wrong file number to the department, which has now written to a different family' },
  ui: { about: 'the unemployment insurance claim that was refused', dept: 'the Unemployment Insurance Commission', did: 'taken the foreman\'s signed statement to the Commission\'s office and had the refusal sent back for review; benefits are payable from the first week if it is reversed', wrong: 'missed the appeal date by two days, and the claim must begin again' },
  passport: { about: 'the passports you need for the funeral', dept: 'the passport office', did: 'walked the application through the passport office and had the passports sent by courier; they will be in your hands before you fly', wrong: 'was promised the passports by the counter clerk and did not go back to check; they were not ready' },
  veterans: { about: 'the review of your disability pension', dept: 'the Canadian Pension Commission', did: 'written to the Commission enclosing the Legion service officer\'s letter, and obtained a hearing date for the review; it is enclosed', wrong: 'sent the service record without the medical board\'s report, and the Commission has returned the lot' },
  farm: { about: 'your loan from the Farm Credit Corporation', dept: 'the Farm Credit Corporation', did: 'arranged a meeting with the Corporation\'s district manager and sat in on it; the Corporation has agreed to defer the next payment while the loan is rewritten', wrong: 'booked the meeting for a day the district manager was away, and the couple drove ninety miles for nothing' },
  post: { about: 'the post office and the council\'s resolution', dept: 'Canada Post', did: 'sent the township\'s resolution to the district director with a request that no decision be taken before the member has been heard', wrong: 'told the township clerk the post office was safe, which nobody had said' },
  grant: { about: 'the letter of support for the arena\'s Canada Works application', dept: 'the Canada Works project office', did: 'drafted the letter of support in the usual form and sent it to the project officer; a copy is enclosed for the board', wrong: 'sent the letter of support for the wrong project, and the arena board has had to explain' },
  tax: { about: 'your reassessment by Revenue Canada', dept: 'the district taxation office', did: 'reached the district office\'s problem desk and got you a named officer and a direct telephone number; he is expecting your call', wrong: 'gave the district office the wrong social insurance number, and the reassessment is now in a muddle' },
  layoff: { about: 'the layoff notices at the plant', dept: 'the Canada Employment Centre', did: 'asked the Employment Centre to send its industrial adjustment officer to the plant this week, and he has agreed to meet the local', wrong: 'asked for the adjustment officer and was told to write' },
  wharf: { about: 'the government wharf', dept: 'Small Craft Harbours', did: 'had the wharf moved up the repair list and an engineer sent to look at it before the next storm season', wrong: 'was told the wharf is on the list, and nothing about where' },
  licence: { about: 'the fishing licence that was lost', dept: 'the Department of Fisheries and Oceans', did: 'had the licence held back from reissue while the hospital records are reviewed; the area manager has the file', wrong: 'reached the area office after the licence had already been reissued' },
  branchline: { about: 'the branch line and the elevator', dept: 'the Canadian Transport Commission', did: 'filed the town\'s brief with the Commission and asked for a hearing in the town itself, which has been granted', wrong: 'missed the Commission\'s filing date by a day' },
  graincars: { about: 'the grain cars for the elevator', dept: 'the Canadian Wheat Board', did: 'reached the Board\'s car allocation office, and the elevator is on next week\'s list', wrong: 'was told the allocation is set for the month' },
  french: { about: 'service in French at the federal office', dept: 'the Commissioner of Official Languages', did: 'written to the office manager and to the Commissioner; the office has named a bilingual clerk for the counter', wrong: 'sent the complaint to the wrong department' },
  student: { about: 'your Canada Student Loan', dept: 'the provincial student aid office', did: 'found the loan papers waiting on a missing signature from the college; they are signed, and the cheque is on its way', wrong: 'was told the file is with the bank, and the bank says it is with the province' },
  customs: { about: 'the truck held at the border', dept: 'Canada Customs', did: 'reached the port superintendent, found the missing form in his own office, and had the truck released', wrong: 'reached the port after the shift had changed' },
  housing: { about: 'the housing co-op and CMHC', dept: 'Central Mortgage and Housing', did: 'obtained the reasons for the refusal in writing and a meeting with the regional director to answer them', wrong: 'was told the reasons are confidential' },
  noise: { about: 'the petition on aircraft noise', dept: 'Transport Canada', did: 'sent the petition to the Minister of Transport with a request that the early departure be reviewed', wrong: 'had the petition returned for want of a covering letter' },
  citizenship: { about: 'your citizenship ceremony', dept: 'the Citizenship Court', did: 'had you placed in the ceremony at the end of the month; the judge\'s office will write', wrong: 'was told the court\'s list is full until the new year' },
  smallbiz: { about: 'the loan for the hardware store', dept: 'the Federal Business Development Bank', did: 'arranged for the branch manager to look again at the application with the new figures', wrong: 'was told the decision stands' },
  band: { about: 'the housing allocation for the band', dept: 'the Department of Indian Affairs', did: 'reached the regional director, and the allocation promised in March is confirmed in writing', wrong: 'was referred from the regional office to Ottawa and back again' },
  flood: { about: 'the flood assistance claims', dept: 'the Emergency Planning office', did: 'found the claims at the provincial office waiting for a federal stamp, and had them sent on', wrong: 'was told the claims are being processed in the order received' },
  complaint: { about: 'your letter about the vote', dept: null, did: 'read every page of it; my answer to each of your points is enclosed, without argument, and the member has the original on the desk', wrong: 'answered the angry letter with the form reply meant for congratulations' },
});
const MISHAP = F({
  slip: [
    (c) => `${c.aide} addressed the reply to the wrong office. ${c.toName} noticed.`,
    (c) => `${c.aide} left word that you would call "first thing Monday". Nobody had asked you, and ${c.toName} waited by the telephone.`,
    (c) => `The reply to ${c.toName} went out a week late, under a compliments slip meant for someone else.`,
  ],
  letter: [
    (c) => `The form reply meant for autograph hunters went to ${c.toName} by mistake.`,
    (c) => `${c.aide} misspelled ${poss(c.toName)} name twice in a three-line letter.`,
    (c) => `${c.aide} enclosed another correspondent's letter with the reply to ${c.toName}.`,
  ],
  lobby: [
    (c) => `${c.aide} let slip that you were "sympathetic". ${c.toName} is now telling the client so.`,
    (c) => `${c.aide} kept ${c.toName} waiting forty minutes in the outer office and then could not find the brief.`,
  ],
  invite: [
    (c) => `${c.aide} went to the wrong hall and missed the head table; the chairman made a joke of the empty chair.`,
    (c) => `${c.aide} read your greetings to the wrong club's name. They were polite about it.`,
  ],
});
const GOODWILL = [
  (c) => `${c.toName} telephoned back to say it was the first straight answer from a public office all year.`,
  (c) => `${c.toName} has been showing the reply around. ${c.aide} writes a good letter.`,
  (c) => `${c.toName} sent a note of thanks, addressed to you, about how the office treated them.`,
];

// ------------------------------------------------------------------------------------------------ reading the desk
const idOf = (f) => (typeof f === 'string' ? f : f?.id || null);
/** Which class of person is this, for the standing instructions? */
function classOfNpc(state, world, id) {
  const p = state.player, n = id ? card(state, world, id) : null;
  if (!n) return 'strangers';
  if (n.kind === 'reporter' || n.kind === 'media' || id === p.people?.local_editor || id === p.people?.phone_in_host) return posOf(state) === 'media' ? 'press' : 'press';
  if (n.kind === 'lobbyist' || n.role === 'lobbyist') return 'lobbyists';
  if (id === p.people?.deputy_whip || id === p.people?.president || id === p.people?.treasurer || id === state.parties?.[p.party]?.leaderId) return 'party';
  if (Object.values(p.people || {}).includes(id)) return 'constituents';
  if (Object.values(state.ridings || {}).some((r) => r.mp === id) || n.kind === 'mp' || n.kind === 'senator' || n.kind === 'minister') return 'colleagues';
  return 'strangers';
}
/** What a phone slip is: its class, the kind of answer it takes, and whether it needs the player personally. */
function slipInfo(state, world, s) {
  const p = state.player;
  const from = idOf(s.from);
  const k = s.openerKind || null;
  const sub = String(s.subject || '');
  let cls = classOfNpc(state, world, from), fam = 'generic', needs = null;
  if (s.kind === 'bar_warning') {
    const key = { whip: 'whip', leader: 'leader', donors: 'money' }[s.patron] || 'self';
    return { cls: s.patron === 'constituents' ? 'constituents' : 'party', fam, needs: { key, why: `${sub || 'A warning'}: a patron's confidence in you is slipping, and only you can mend it` } };
  }
  // party membership (membership.js): a warning from the whip, a summons to a hearing, another leader's invitation.
  // Nobody on staff answers for the member's place in a party.
  if (s.kind === 'party') return { cls: 'party', fam, needs: { key: 'self', why: `${sub || 'It'}: this is about your place in the party, and nobody answers that for you` } };
  if (s.kind === 'quoted') return { cls: 'colleagues', fam: 'source', needs: (s.options || []).length ? { key: s.urgent ? 'crisis' : 'self', why: 'a source is unhappy with how they were quoted, and wants you' } : null, note: true };
  if (s.kind === 'note' || !(s.options || []).length) return { cls, fam, needs: null, note: true };
  if (k === 'leader' || (from && from === state.parties?.[p.party]?.leaderId)) { cls = 'party'; needs = { key: 'leader', why: 'the leader is calling, and a leader is not answered by staff' }; }
  else if (k === 'whip') { cls = 'party'; fam = 'whip'; if (/attendance/i.test(sub) || /attendance/i.test(String(s.purpose || '')) || (p.meters?.whip ?? 0) < 15) needs = { key: 'whip', why: 'the Whip\'s office wants to talk about your attendance, and will not take it from staff' }; }
  else if (k === 'socred' || /budget vote|confidence/i.test(sub)) { cls = 'colleagues'; needs = { key: 'whip', why: 'it touches a vote of confidence, and nobody but you can speak to that' }; }
  else if (k === 'donor' || /donor/i.test(sub)) { cls = 'party'; needs = { key: 'money', why: 'it is about the money, and the treasurer needs you' }; }
  else if (k === 'reporter') { cls = 'press'; fam = 'reporter'; if ((p.menaces?.rumour ?? 0) >= 6) needs = { key: 'crisis', why: 'a reporter is calling while a rumour about you is running, and a wrong word would be printed' }; }
  else if (k === 'source') { cls = 'colleagues'; fam = 'source'; }
  else if (k === 'position') { cls = 'party'; needs = { key: 'self', why: 'it is about your own work, from the person you answer to there, and it wants your own voice' }; }
  else if (k === 'rival' || k === 'court') {
    cls = 'colleagues'; fam = 'coffee';
    // somebody from another party sounding the player out is an approach, and nobody answers that for them
    const theirs = from ? state.npcs?.[from]?.party || world.npcs?.[from]?.party || null : null;
    if (k === 'court' && theirs && p.party && theirs !== p.party && posOf(state) !== 'media') needs = { key: 'self', why: 'someone from another party is sounding you out, and that conversation is yours alone' };
  }
  else if (k === 'riding') { if (from === p.people?.local_editor || /quote/i.test(sub)) { cls = 'press'; fam = 'editor'; } else { cls = 'party'; fam = 'executive'; } }
  else if (cls === 'press') fam = 'reporter';
  return { cls, fam, needs };
}
/** What a card on the desk is, for the aides: its class, and what (if anything) staff can properly do with it. */
function cardInfo(state, world, h) {
  const c = world.cardById?.[h.cardId] || (world.cards || []).find((x) => x.id === h.cardId);
  if (!c) return null;
  const zero = (c.choices || []).filter((x) => !x.hours);
  const harmless = (x) => !x.opens && Object.values(x.effects || {}).every((v) => (typeof v === 'number' ? v >= 0 : typeof v === 'object' ? Object.values(v).every((y) => (typeof y === 'number' ? y >= 0 : (y?.amount ?? 0) >= 0)) : true));
  const cls = c.kind === 'constituency' || /mayor|union/.test(c.id) ? 'constituents' : /^invitation/.test(c.kind) ? 'invitations' : c.kind === 'tip' ? (/memo/.test(c.id) ? 'strangers' : 'press') : c.kind === 'committee' ? 'party' : /lobbyist/.test(c.id) ? 'lobbyists' : /whip|president/.test(c.id) ? 'party' : 'colleagues';
  let needs = null;
  if (c.kind === 'invitation_abroad') needs = { key: 'self', why: 'a trip abroad is yours to accept or refuse' };
  else if (/whip/.test(c.id)) needs = { key: 'whip', why: 'the Whip wants you in the chamber, and only you can answer for that' };
  else if (c.kind === 'committee') needs = { key: 'post', why: 'a place on a committee is yours to take or leave' };
  else if (c.kind === 'tip' || c.kind === 'npc_ask') needs = { key: 'self', why: 'it asks for something only you can give' };
  return { c, cls, needs, pass: zero.find((x) => harmless(x) && /^(pass|form|note|regret|regrets|later|skip|busy|decline|staff)$/.test(x.id)) || null, work: (c.choices || []).filter((x) => (x.hours || 0) <= 2 && !x.opens && Object.values(x.effects || {}).some((v) => typeof v === 'number' && v > 0)).sort((a, b) => (a.hours || 0) - (b.hours || 0))[0] || null };
}

// ------------------------------------------------------------------------------------------------ the sweep
function newX(state, world, mode) {
  const o = ensureOffice(state);
  const p = state.player;
  const r = p.ridingDeferred ? null : world.ridingById?.[p.ridingId] || null;
  return { state, world, mode, o, I: instructionsOf(state), team: aideTeam(state, world), princ: princOf(state), town: r ? String(r.name).split(/[—–-]/)[0].trim() : null, rng: rngFor(state, 'aides', mode, (o.away?.records || []).length), back: o.away?.open ? o.away.back : null, out: [], left: 0 };
}
/** Effects, measured as they land, for the report. */
function fxOf(X) {
  const fx = [];
  return {
    fx,
    d(path, amount, reason) { if (!amount) return; const a = applyDelta(X.state, { path, amount, reason, kind: 'office' }); if (Math.abs(a) >= 0.05) fx.push({ label: labelFor(path), amount: round(a, 1) }); },
    r(id, amount, what, name) { if (!id || !amount || !X.world.npcs?.[id] && !X.state.generated?.[id]) return; queueRegard(X.state, id, amount, what, { source: 'code', salience: amount < 0 ? 2 : 1, tags: ['aide'] }); fx.push({ label: `${name || card(X.state, X.world, id)?.name || 'Their'}: regard`, amount: round(amount, 1) }); },
  };
}
function record(X, r) {
  const o = X.o;
  o.aideSeq = (o.aideSeq || 0) + 1;
  const rec = { id: `aw${o.aideSeq}`, week: X.state.week, ...r };
  X.out.push(rec);
  return rec;
}
const mishapChance = (e) => clamp(0.2 - 0.045 * e, 0, 0.16);
const goodwillChance = (e) => clamp((e - 2.5) * 0.12, 0, 0.3);
const scale = (e) => clamp(0.7 + 0.12 * e, 0.75, 1.25);
/** Roll how an answer goes: {mishap, goodwill} texts, or neither. */
function quality(X, aide, cls, key, c, kind) {
  const e = effFor(aide, cls);
  const rng = rngFor(X.state, 'aide-q', key);
  if (rng.chance(mishapChance(e))) return { mishap: pick(X, `mishap.${kind}`, MISHAP[kind] || MISHAP.letter, c), e };
  if (rng.chance(goodwillChance(e))) return { goodwill: pick(X, 'goodwill', GOODWILL, c), e };
  return { e };
}
/** The first n sentences of a text (a title's full stop, "Mr.", "Ms.", does not end one). */
const firstSentences = (t, n = 1) => String(t).replace(/\b(Mr|Mrs|Ms|Dr|St|Hon)\.\s/g, '$1.\u0001').split(/(?<=[.!?])\s+/).slice(0, n).join(' ').replace(/\u0001/g, ' ');
const letterOf = (X, c, meat) => `${pick(X, 'open', OPEN, c)} ${meat} ${pick(X, 'sign', SIGN, c)}`;
const holdText = (X, c) => letterOf(X, c, pick(X, 'hold', HOLD, c));
const declineText = (X, c, cls, own = null) => letterOf(X, c, own ? own(c) : pick(X, 'decline', DECLINE, { ...c, reason: (DECLINE_REASON[cls] || DECLINE_REASON.strangers)(c) }));
const by = (a) => ({ name: a.name, title: a.title });
/** Should this item be left alone on this pass? (Asked for the routine ones: nothing personal, nothing on hold.) */
const leave = (X, mode, needs) => X.mode === 'routine' && (needs || mode === 'hold');
function modeFor(X, cls, { needs = null, press = false, vote = false } = {}) {
  let m = X.I.classes[cls] || X.I.classes.strangers || 'brief';
  if (needs) return 'hold';
  if (press && X.I.switches.noPress && posOf(X.state) !== 'media' && m !== 'decline') return 'hold';
  if (vote && X.I.switches.noVoteCommit && m !== 'decline') return 'hold';
  return m;
}
/** A closed (or open) conversation that keeps the record straight: what they said, and what was sent in reply. */
function fileThread(X, { npcId, topic, theirs, reply, aide, rec, open = false, channel = 'phone' }) {
  const s = X.state, p = s.player;
  if (!npcId || !(X.world.npcs?.[npcId] || s.generated?.[npcId])) return null;
  const id = `t_${String(s.nextThreadId++).padStart(4, '0')}`;
  s.threads[id] = {
    id, channel, npcId, participants: [p.id, npcId], privacy: 'private', openedBy: npcId, openedWeek: s.week, lastWeek: s.week, status: open ? 'open' : 'closed', ...(open ? {} : { closedWeek: s.week }),
    topic: truncWords(topic || '', 12), exchanges: [{ who: npcId, text: theirs, week: s.week }, { who: p.id, text: reply, week: s.week, aide: { ...by(aide), rec } }],
    summary: open ? null : `Answered in your name by ${aide.name}, ${aide.title}.`, pinned: false, warmerUsed: false, menusOffered: [], dealsAccepted: [], promises: [], leakRisk: 0, againstLeader: false, byAide: true,
  };
  return id;
}

function doSlip(X, s) {
  const { state, world } = X;
  if (s.answered || s.kind === 'hire') return;
  if (s.lapseWeek != null && s.lapseWeek < state.week) return;
  if (s.aide?.held) { if (X.mode === 'ff') s.lapseWeek = Math.max(s.lapseWeek || 0, state.week + 2); return; }
  const info = slipInfo(state, world, s);
  const from = idOf(s.from);
  const n = from ? card(state, world, from) : (typeof s.from === 'object' ? s.from : null);
  // the people at home (the association, the weekly's editor) are the riding staffer's to answer
  const local = !!from && from !== state.player.people?.deputy_whip && Object.values(state.player.people || {}).includes(from);
  const aide = aideFor(X.team, info.cls, local);
  const about = lowerKeep(String(s.about || s.subject || 'your call')).replace(/^(a|the) (request for comment|quote for the weekly)$/i, 'the story you are writing');
  if (info.note && !info.needs) {
    if (X.mode !== 'ff') return;
    s.answered = 'R-noted'; s.answeredWeek = state.week; s.aide = { ...by(aide), filed: true, week: state.week };
    record(X, { group: 'answered', kind: 'slip', cls: info.cls, from: { id: from, name: n?.name || 'A note' }, subject: s.subject, asked: s.text || '', how: 'filed', note: `${aide.name} read it, filed it and left a line in your diary.`, reply: null, by: by(aide), effects: [] });
    return;
  }
  const mode = modeFor(X, info.cls, { needs: info.needs, press: info.cls === 'press' });
  if (leave(X, mode, info.needs)) { X.left++; return; }
  const c = replyCtx(X, { to: n, about, aide });
  const E = fxOf(X);
  const base = { kind: 'slip', cls: info.cls, from: { id: from, name: n?.name || 'Someone' }, subject: s.subject, asked: s.text || '', by: by(aide), ref: s.id };
  if (mode === 'hold') {
    const reply = holdText(X, c);
    const rec = record(X, { ...base, group: 'held', how: 'hold', reply, note: info.needs ? cap1(info.needs.why) + '.' : `Held on your instructions: ${aide.name} sent a holding reply.`, effects: E.fx, open: { kind: 'slip', ref: s.id } });
    s.aide = { ...by(aide), held: true, text: reply, week: state.week, rec: rec.id };
    s.lapseWeek = Math.max(s.lapseWeek || 0, state.week + 2);
    return;
  }
  const F2 = SLIP[info.fam] || SLIP.generic;
  if (mode === 'decline') {
    const reply = declineText(X, c, info.cls, F2.decline);
    E.r(from, AIDE_WORTH.slipDecline, `was politely turned down by your ${aide.title}`, n?.name);
    const rec = record(X, { ...base, group: 'declined', how: 'decline', reply, note: `${aide.name} said no, civilly, and said why.`, effects: E.fx });
    s.answered = 'aide'; s.answeredWeek = state.week; s.aide = { ...by(aide), declined: true, text: reply, week: state.week, rec: rec.id };
    s.aide.threadId = fileThread(X, { npcId: from, topic: s.subject, theirs: s.text || s.subject, reply, aide, rec: rec.id });
    return;
  }
  const q = quality(X, aide, info.cls, s.id, c, 'slip');
  const reply = letterOf(X, c, pick(X, `slip.${info.fam}.${mode}`, F2[mode] || SLIP.generic[mode], c));
  const worth = (mode === 'warm' ? AIDE_WORTH.slipWarm : AIDE_WORTH.slipBrief) * (s.gatekeeper ? 1.5 : 1) * scale(q.e);
  if (q.mishap) E.r(from, AIDE_WORTH.mishap, `got a botched reply from your office`, n?.name);
  else E.r(from, round(worth + (q.goodwill ? AIDE_WORTH.goodwill : 0), 2), `was answered by your ${aide.title} when you could not call`, n?.name);
  const rec = record(X, { ...base, group: 'answered', how: mode, reply, note: `${aide.name} answered ${mode === 'warm' ? 'in full' : 'in a few lines'}.`, effects: E.fx, mishap: q.mishap || null, goodwill: q.goodwill || null });
  s.answered = 'aide'; s.answeredWeek = state.week; s.aide = { ...by(aide), text: reply, week: state.week, rec: rec.id };
  s.aide.threadId = fileThread(X, { npcId: from, topic: s.subject, theirs: s.text || s.subject, reply, aide, rec: rec.id });
}

/** Apply what a letter is worth, scaled: the meter it moves, or the regard of the person who wrote. */
function letterWorth(X, E, l, mult, why) {
  const v = l.value;
  if (!v || !mult) return;
  const from = idOf(l.from);
  if (v.regard) E.r(from, round((typeof v.regard === 'number' ? v.regard : v.amount || 1) * mult, 2), why, card(X.state, X.world, from)?.name);
  else if (v.path) E.d(v.path, round(v.amount * mult, 2), `Correspondence: ${l.subject}`);
  if (from && !v.regard && (X.world.npcs?.[from] || X.state.generated?.[from])) E.r(from, round(0.5 * mult, 2), why, card(X.state, X.world, from)?.name);
}
function doLetter(X, l, force = null) {
  const { state, world } = X;
  if (l.answered) return null;
  if (l.aide?.held && !force) { if (X.mode === 'ff') l.lapseWeek = Math.max(l.lapseWeek || 0, state.week + 2); return null; }
  const T = LETTERS[l.tpl] || {};
  const from = idOf(l.from);
  const n = from ? card(state, world, from) : l.from;
  const inv = l.invite;
  const aide = aideFor(X.team, l.cls, !!inv?.local);
  // some letters ask for what only the player can give (a signature over an appeal for money)
  const needs = l.own && !force ? { key: 'self', why: l.own } : null;
  let mode = force || modeFor(X, l.cls, { needs, press: l.press, vote: l.vote });
  if (l.routine && !force && mode === 'hold' && !(l.cls in X.I.classes && (state.player.office?.standing?.classes || {})[l.cls] === 'hold')) mode = 'brief';
  if (!force && leave(X, mode, needs)) { X.left++; return null; }
  const c = replyCtx(X, { to: n, about: l.gist || lowerKeep(l.subject), aide, facts: l.facts || {} });
  const E = fxOf(X);
  const base = { kind: 'letter', cls: l.cls, from: { id: from, name: n?.name || 'A correspondent', role: typeof l.from === 'object' ? l.from.role : null }, subject: l.subject, asked: l.text, by: by(aide), ref: l.id };
  const done = (rec, how) => { l.answered = how; l.answeredWeek = state.week; l.aide = { ...by(aide), text: rec.reply, week: state.week, rec: rec.id, how }; if (from) l.aide.threadId = fileThread(X, { npcId: from, topic: l.subject, theirs: l.text, reply: rec.reply, aide, rec: rec.id, channel: 'letter' }); return rec; };
  if (mode === 'hold') {
    const reply = holdText(X, c);
    const rec = record(X, { ...base, group: 'held', how: 'hold', reply, note: needs ? `${cap1(needs.why)}. ${aide.name} sent a holding reply.` : l.vote ? `${aide.name} would not give your vote or your name: that is yours to give.` : l.press ? `${aide.name} does not speak to the press for you: a holding reply went out.` : `Held on your instructions: ${aide.name} sent a holding reply.`, effects: E.fx, open: { kind: 'letter', ref: l.id } });
    l.aide = { ...by(aide), held: true, text: reply, week: state.week, rec: rec.id };
    l.lapseWeek = Math.max(l.lapseWeek || 0, state.week + 2);
    return rec;
  }
  if (inv) {
    // an invitation: accepted (the aide goes in the player's place, where it is local and allowed) or declined with regrets
    const go = mode !== 'decline' && inv.local && X.I.switches.localInvitations;
    if (go) {
      const q = quality(X, aide, 'invitations', l.id, c, 'invite');
      const reply = letterOf(X, c, pick(X, `letter.${l.tpl}.yes`, T.yes || [() => `${c.P} cannot come, and has asked me to come in ${c.pos} place.`], c));
      if (q.mishap) letterWorth(X, E, l, -0.4, 'was let down by your office'); else letterWorth(X, E, l, AIDE_WORTH.warm * scale(q.e) + (q.goodwill ? 0.2 : 0), 'had your aide at their table');
      return done(record(X, { ...base, group: 'accepted', how: 'accept', reply, note: `Accepted: ${aide.name} went in your place and brought your greetings. No hours of yours were booked.`, effects: E.fx, mishap: q.mishap || null, goodwill: q.goodwill || null }), 'aide');
    }
    const reply = mode === 'decline' ? declineText(X, c, 'invitations', T.no ? (cc) => pick(X, 'decline', DECLINE, { ...cc, reason: T.no(cc) }) : null) : letterOf(X, c, pick(X, `letter.${l.tpl}.regrets`, T.regrets || [(cc) => `${cc.P} is sorry to miss it; ${cc.pn} ${cc.away}.`], c));
    if (mode !== 'decline') letterWorth(X, E, l, 0.15, 'had a gracious note of regret from your office');
    return done(record(X, { ...base, group: 'declined', how: 'regrets', reply, note: inv.local ? `Declined with regrets and the offer of another date${X.I.switches.localInvitations ? '' : ' (you have told your aides not to accept invitations for you)'}.` : `Declined with regrets: ${l.facts?.city || 'it'} is too far for anyone to go in your place.`, effects: E.fx }), 'aide-declined');
  }
  if (mode === 'decline') {
    const reply = declineText(X, c, l.cls, T.no ? (cc) => pick(X, 'decline', DECLINE, { ...cc, reason: T.no(cc) }) : null);
    letterWorth(X, E, l, -0.25, 'was politely refused by your office');
    return done(record(X, { ...base, group: 'declined', how: 'decline', reply, note: `${aide.name} said no, civilly, and said why.`, effects: E.fx }), 'aide-declined');
  }
  const q = quality(X, aide, l.cls, l.id, c, 'letter');
  // where a template's letters ask for different things, the answer is the one that fits what was asked
  const yes = T.yes && T.pair ? [T.yes[T.pair[l.v ?? 0] ?? 0] || T.yes[0]] : T.yes;
  const meat = pick(X, `letter.${l.tpl}.yes.${T.pair ? l.v ?? 0 : ''}`, yes || SLIP.generic[mode], c);
  // a brief answer is the first sentence or two of the full one
  const short = (t) => firstSentences(t, 2);
  const reply = letterOf(X, c, mode === 'brief' ? short(meat) : meat);
  if (q.mishap) letterWorth(X, E, l, -0.4, 'got a botched reply from your office');
  else letterWorth(X, E, l, (mode === 'warm' ? AIDE_WORTH.warm : AIDE_WORTH.brief) * scale(q.e) + (q.goodwill ? 0.2 : 0), `was answered by your ${aide.title}`);
  return done(record(X, { ...base, group: 'answered', how: mode, reply, note: `${aide.name} answered ${mode === 'warm' ? 'in full' : 'in a few lines'}.`, effects: E.fx, mishap: q.mishap || null, goodwill: q.goodwill || null }), 'aide');
}

function doRequest(X, q) {
  const { state } = X, o = X.o;
  if (q.status !== 'open') return;
  if (q.aide?.held) { if (X.mode === 'ff') q.due = Math.max(q.due || 0, state.week + 2); return; }
  const aide = X.team.home;
  const needs = q.stakes >= 4 ? { key: 'self', why: 'the stakes are high and the people concerned want you, not your staff' } : null;
  const mode = modeFor(X, 'constituents', { needs });
  if (leave(X, mode, needs)) { X.left++; return; }
  const rng = rngFor(state, 'aide-req', q.id);
  q.person ||= q.who || penName(rng, '');
  const K = CASE[q.kind] || { about: 'the matter you brought to this office', dept: 'the department', did: 'opened a file and made the first calls', wrong: 'lost the thread of it' };
  const c = replyCtx(X, { to: q.person, about: K.about, aide });
  const lead = K.dept ? `${c.P} asked this office to take up your case with ${K.dept}` : `${c.P} asked me to answer ${K.about}`;
  const E = fxOf(X);
  const base = { kind: 'request', cls: 'constituents', from: { name: q.person.name, role: 'a constituent' }, subject: q.subject, asked: q.text, by: by(aide), ref: q.id };
  if (mode === 'decline') {
    const reply = declineText(X, c, 'constituents');
    E.d('local', -0.5, `Constituent turned away: ${q.subject}`);
    q.status = 'declined'; q.how = 'aide';
    const rec = record(X, { ...base, group: 'declined', how: 'decline', reply, note: `${aide.name} explained that the office could not help, and told them who could.`, effects: E.fx });
    q.aide = { ...by(aide), text: reply, week: state.week, rec: rec.id };
    o.requestLog.push({ week: state.week, subject: q.subject, how: 'aide', status: 'declined', by: aide.name, title: aide.title, reply });
    return;
  }
  const e = effFor(aide, 'constituents');
  const solved = mode !== 'hold' && !aide.generic && rng.chance(clamp(0.3 + e * 0.12 + (mode === 'warm' ? 0.08 : 0), 0.2, 0.92));
  const botched = mode !== 'hold' && !solved && rng.chance(mishapChance(e) * 1.6);
  if (solved) {
    const reply = letterOf(X, c, pick(X, 'case.done', [
      (cc) => `${lead}, and I have done so. I have ${K.did}. If you hear nothing within the fortnight, telephone me here and ask for me by name.`,
      (cc) => `${lead}. It is done, or as near done as an office can make it: I have ${K.did}. ${cc.Pn} has been told, and asked me to say ${cc.pn} is glad you came to us with it.`,
      (cc) => `Good news, I think. ${lead}; since ${cc.day} I have ${K.did}. Keep this letter, and if anyone tells you differently, show it to them and then telephone me.`,
    ], c));
    E.d('local', round(q.stakes * (mode === 'warm' ? AIDE_WORTH.requestAide : AIDE_WORTH.requestAideBrief), 2), `${aide.name} sorted it: ${q.subject}`);
    if (q.stakes >= 3 && mode === 'warm') E.d('association', 0.5, 'Word gets round the riding');
    q.status = 'solved'; q.how = 'aide';
    const rec = record(X, { ...base, group: 'answered', how: mode, reply, note: `Solved: ${aide.name} has ${K.did.split(';')[0]}.`, effects: E.fx });
    q.aide = { ...by(aide), text: reply, week: state.week, rec: rec.id };
    o.requestLog.push({ week: state.week, subject: q.subject, how: 'aide', status: 'solved', by: aide.name, title: aide.title, reply });
    return;
  }
  if (botched) {
    const reply = letterOf(X, c, pick(X, 'case.wrong', [
      (cc) => `${lead}. I am afraid I have to tell you that it has not gone as it should, and that the fault is ours. ${cc.Pn} will be told, and you will hear from ${cc.obj}.`,
      (cc) => `${lead}, and I have to write you a letter I would rather not write: a mistake was made in this office, and it has set your case back. I will not dress it up. ${cc.P} will hear of it from me before ${cc.pn} hears of it from you.`,
    ], c));
    E.d('local', round(-0.3 * q.stakes, 2), `The office fumbled it: ${q.subject}`);
    q.status = 'failed'; q.how = 'aide';
    const rec = record(X, { ...base, group: 'answered', how: mode, reply, note: `It went wrong: ${aide.name} ${K.wrong}.`, effects: E.fx, mishap: `${aide.name} ${K.wrong}.` });
    q.aide = { ...by(aide), text: reply, week: state.week, rec: rec.id };
    o.requestLog.push({ week: state.week, subject: q.subject, how: 'aide', status: 'failed', by: aide.name, title: aide.title, reply });
    return;
  }
  const reply = needs || mode === 'hold' ? holdText(X, c) : letterOf(X, c, pick(X, 'case.open', [
    (cc) => `${lead}. I have the file open and the first calls made, and ${K.dept ? 'the department has not yet moved' : 'I have not been able to settle it'}. I am not going to tell you it is settled when it is not: ${cc.P} will take it up ${cc.self}, and until then you may telephone me any morning.`,
    (cc) => `${lead}. I have done what a member's staff can do: the file is open, your papers are copied, and ${K.dept ? `${K.dept} knows this office is watching` : 'the first answers are in'}. It needs more weight than mine. ${cc.P} will put ${cc.pos} own name to it, and I have set it on top of ${cc.pos} desk.`,
    (cc) => `${lead}. I wish I could tell you it was settled. ${K.dept ? `I have spoken to ${K.dept} twice and been promised a call that has not come` : 'It is not'}. This is now one for ${cc.P}, who can ask in a way that I cannot, and who has been told that you are waiting.`,
  ], c));
  const rec = record(X, { ...base, group: 'held', how: 'hold', reply, note: needs ? cap1(needs.why) + '.' : mode === 'hold' ? `Held on your instructions: ${aide.name} sent a holding letter.` : `${aide.name} could not move ${K.dept || 'it'}; a call from you might.`, effects: E.fx, open: { kind: 'request', ref: q.id } });
  q.aide = { ...by(aide), held: true, text: reply, week: state.week, rec: rec.id };
  q.due = Math.max(q.due || 0, state.week + 2);
}

function doAsk(X, a) {
  const { state, world } = X;
  if (a.status !== 'open') return;
  if (a.aide?.held) { if (X.mode === 'ff') a.holdUntil = state.week + 2; return; }
  const inbound = a.kind === 'inbound';
  const cls = inbound ? 'colleagues' : 'lobbyists';
  const aide = X.team.desk;
  const needs = inbound ? { key: 'self', why: 'they want something for it, and the bargain is yours to make' } : null;
  const mode = modeFor(X, cls, { needs });
  if (leave(X, mode, needs)) { X.left++; return; }
  const n = a.npcId ? card(state, world, a.npcId) : null;
  const c = replyCtx(X, { to: n || { name: a.name }, about: `${a.client}${a.file ? ` and ${a.file}` : ''}`, aide, facts: { client: a.client, file: a.file || 'the file', ask: lowerKeep(String(a.ask || '')).replace(/\.$/, '') } });
  const E = fxOf(X);
  const base = { kind: 'lobby', cls, from: { id: a.npcId || null, name: a.name, role: a.firm }, subject: `${a.name}, for ${a.client}`, asked: inbound ? `${String(a.ask || '').trim()} In it for you: ${a.offer || 'goodwill'}.` : `Wants you to: ${lowerKeep(String(a.ask || '')).replace(/\.$/, '')}. Offers: ${a.offer || 'goodwill'}.`, by: by(aide), ref: a.id };
  const ledger = (how) => X.o.lobby.ledger.push({ week: state.week, dir: 'in', name: a.name, firm: a.firm, role: `lobbyist for ${a.client}`, client: a.client, ask: a.ask, how, effects: [], note: `seen for you by ${aide.name}, your ${aide.title}` });
  if (mode === 'hold') {
    const reply = holdText(X, c);
    const rec = record(X, { ...base, group: 'held', how: 'hold', reply, note: needs ? cap1(needs.why) + '.' : `Held on your instructions: ${aide.name} took the card and promised nothing.`, effects: E.fx, open: { kind: 'lobby', ref: a.id } });
    a.aide = { ...by(aide), held: true, text: reply, week: state.week, rec: rec.id };
    a.holdUntil = state.week + 2;
    return;
  }
  if (mode === 'decline') {
    const reply = declineText(X, c, 'lobbyists');
    if (a.group) E.d(`groups.${a.group}`, -0.2, `Turned away ${a.client}, politely`);
    E.r(a.npcId, -0.4, `was politely shown out by your ${aide.title}`, a.name);
    a.status = 'refuse';
    const rec = record(X, { ...base, group: 'declined', how: 'decline', reply, note: `${aide.name} declined the meeting and returned the brief.`, effects: E.fx });
    a.aide = { ...by(aide), text: reply, week: state.week, rec: rec.id };
    ledger('refuse');
    return;
  }
  const q = quality(X, aide, 'lobbyists', a.id, c, 'lobby');
  const meat = mode === 'warm'
    ? pick(X, 'lobby.warm', [
      (cc) => `${cc.P} asked me to hear you out in ${cc.pos} place, and I did: the better part of an hour on the case for ${cc.client}, and I took notes. I can promise you that ${cc.pn} will read them. I cannot promise you anything else, and ${cc.pn} would not thank me if I did. On what you want, which is to ${cc.ask}, the answer will be ${cc.pos} own.`,
      (cc) => `Thank you for coming in. I have written up the position of ${cc.client} on ${cc.file} as you gave it to me, fairly I hope, and it goes to ${cc.P} with the brief. You asked ${cc.obj} to ${cc.ask}. I have recorded the request and attached no opinion to it; ${cc.pn} forms ${cc.pos} own.`,
    ], c)
    : pick(X, 'lobby.brief', [
      (cc) => `I have taken the brief from ${cc.client} on ${cc.file} for ${cc.P} and logged your request (to ${cc.ask}). No undertaking goes with that. ${cc.Pn} will see it.`,
      (cc) => `Received: the material from ${cc.client}, and your request that ${cc.P} ${cc.ask}. It is on ${cc.pos} reading pile. I am not able to say more than that.`,
    ], c);
  const reply = letterOf(X, c, meat);
  if (q.mishap) { E.d('rumour', 0.3, 'An aide said too much to a lobbyist'); E.r(a.npcId, 0.3, 'thinks you are on side', a.name); }
  else { if (a.group) E.d(`groups.${a.group}`, mode === 'warm' ? 0.2 : 0.15, `Your office heard out ${a.client}`); E.r(a.npcId, mode === 'warm' ? 0.3 : 0.2, `was heard out by your ${aide.title}`, a.name); }
  a.status = 'listen';
  const rec = record(X, { ...base, group: 'answered', how: mode, reply, note: `${aide.name} heard them out and promised nothing.`, effects: E.fx, mishap: q.mishap || null, goodwill: q.goodwill || null });
  a.aide = { ...by(aide), text: reply, week: state.week, rec: rec.id };
  ledger('listen');
}

function doCard(X, h) {
  const { state } = X;
  const info = cardInfo(state, X.world, h);
  if (!info) return;
  const { c: C, cls } = info;
  if (h.aide?.held) { if (X.mode === 'ff') h.drawnWeek = state.week; return; }
  const inv = C.kind === 'invitation';
  const aide = aideFor(X.team, cls, inv);
  const mode = modeFor(X, cls, { needs: info.needs, press: C.kind === 'tip' });
  if (leave(X, mode, info.needs)) { X.left++; return; }
  // in a normal turn the aide touches only what is plainly routine: local invitations and constituents' files
  if (X.mode === 'routine' && !inv && C.kind !== 'constituency') { X.left++; return; }
  const c = replyCtx(X, { to: { name: inv ? 'the committee' : 'the family' }, about: inv ? 'your invitation' : 'the matter you brought to this office', aide });
  c.to = inv ? 'Mr. Chairman' : 'Sir or Madam';
  const E = fxOf(X);
  const base = { kind: 'card', cls, from: { name: C.title || 'On the desk' }, subject: C.title || 'A matter on the desk', asked: C.text || '', by: by(aide), ref: h.cardId };
  const off = () => { const i = state.hand.indexOf(h); if (i >= 0) state.hand.splice(i, 1); state.deck.discards.push({ cardId: h.cardId, week: state.week, played: 'aide' }); state.log.push({ week: state.week, type: 'card', ref: h.cardId, choice: 'aide' }); };
  const hold = (why) => {
    const reply = inv || C.kind === 'constituency' ? holdText(X, c) : null;
    const rec = record(X, { ...base, group: 'held', how: 'hold', reply, note: why, effects: E.fx, open: { kind: 'card', ref: h.cardId } });
    h.aide = { ...by(aide), held: true, text: reply, week: state.week, rec: rec.id }; h.drawnWeek = state.week;
  };
  if (mode === 'hold') return hold(info.needs ? `${cap1(info.needs.why)}. ${aide.name} kept it on your desk.` : `Held on your instructions: ${aide.name} kept it on your desk.`);
  if (inv) {
    const go = mode !== 'decline' && X.I.switches.localInvitations;
    if (go) {
      const q = quality(X, aide, 'invitations', `${h.cardId}:${state.week}`, { ...c, toName: 'The committee' }, 'invite');
      const reply = letterOf(X, c, `${c.P} cannot be with you, and did not want an empty chair. With your permission I will come in ${c.pos} place, bring ${c.pos} greetings and stay to the end. I will not pretend to be ${c.obj}; I will write down what your members say, and ${c.pn} will read it.`);
      if (q.mishap) E.d('local', -0.3, `An aide's blunder: ${C.title}`); else E.d('local', round(0.4 * scale(q.e) + (q.goodwill ? 0.2 : 0), 2), `${aide.name} went in your place: ${C.title}`);
      record(X, { ...base, group: 'accepted', how: 'accept', reply, note: `Accepted: ${aide.name} went in your place. No hours of yours were booked.`, effects: E.fx, mishap: q.mishap || null, goodwill: q.goodwill || null });
      return off();
    }
    const reply = letterOf(X, c, pick(X, 'card.regrets', [
      (cc) => `${cc.P} is sorry to miss it; ${cc.pn} ${cc.away}. ${cc.Pn} has asked whether you would have ${cc.obj} another time, and I am to telephone with two dates when ${cc.pos} diary is open again.`,
      (cc) => `Please give the committee ${poss(cc.P)} regrets, and ${cc.pos} thanks for being asked. ${cc.Pn} ${cc.away} and will not make a promise ${cc.pn} might have to break. If a letter to be read out would help, I can have one to you by ${cc.day}.`,
    ], c));
    record(X, { ...base, group: 'declined', how: 'regrets', reply, note: 'Declined with regrets and the offer of another date.', effects: E.fx });
    return off();
  }
  if (C.kind === 'constituency') {
    const e = effFor(aide, 'constituents');
    const rng = rngFor(state, 'aide-card', h.cardId);
    if (mode !== 'decline' && info.work && !aide.generic && rng.chance(clamp(0.3 + e * 0.12, 0.2, 0.9))) {
      for (const [k, v] of Object.entries(info.work.effects || {})) { if (k === 'caseQueue') { if (v < 0) state.player.caseQueue.splice(0, -v); continue; } if (typeof v === 'number' && v > 0) E.d(k, round(v * AIDE_WORTH.requestAide, 2), `${aide.name} handled it: ${C.title}`); }
      const reply = letterOf(X, c, pick(X, 'card.done', [
        (cc) => `${cc.P} asked this office to act, and it has. The calls were made by me, in ${cc.pos} name, on ${cc.day}; the file is open here, and I will telephone you myself when there is an answer. If a fortnight goes by without one, ring me and ask why.`,
        (cc) => `I did not wait for ${cc.P} to be back at ${cc.pos} desk: I took it up on ${cc.day} in ${cc.pos} name, with ${cc.pos} leave, and I have a promise of an answer in writing. You will have a copy the day it reaches me.`,
      ], c));
      record(X, { ...base, group: 'answered', how: mode, reply, note: `Dealt with: ${aide.name} did what you would have done, in your name (${lowerKeep(String(info.work.label || '').replace(/\s*\([^)]*\)\s*$/, ''))}).`, effects: E.fx });
      return off();
    }
    if (info.pass) {
      for (const [k, v] of Object.entries(info.pass.effects || {})) if (k === 'caseQueue' && v > 0) for (let j = 0; j < v; j++) state.player.caseQueue.push({ id: `case_aide_${state.week}_${h.cardId}_${j}`, week: state.week, kind: 'referral' });
      const reply = letterOf(X, c, pick(X, 'card.filed', [
        (cc) => `${cc.P} asked this office to take up your case. I have opened a file, made the first call, and put it in the queue with a date on it; you will hear from me, by name, when there is something to tell.`,
        (cc) => `Your case is on the books of this office as of ${cc.day}, with everything you brought copied and the first enquiry sent. These things move slowly and I will not pretend otherwise; I will write again when one of them moves.`,
      ], c));
      record(X, { ...base, group: 'answered', how: mode === 'decline' ? 'brief' : mode, reply, note: `${aide.name} opened a file and put it in the casework queue.`, effects: E.fx });
      return off();
    }
    return hold(`${aide.name} could not settle it: it wants a call from you.`);
  }
  if (mode === 'decline' && info.pass) {
    record(X, { ...base, group: 'declined', how: 'decline', reply: null, note: `${aide.name} declined for you: ${lowerKeep(String(info.pass.label || 'not now'))}.`, effects: E.fx });
    return off();
  }
  return hold(`${aide.name} kept it on your desk: it needs your own decision.`);
}

function doForum(X) {
  const { state, world } = X;
  if (X.mode !== 'ff') return;
  const forum = state.press?.forum || {};
  const p = state.player;
  for (const wk of Object.keys(forum).map(Number).filter((w) => w >= state.week - 2)) {
    const posts = forum[wk] || [];
    for (const x of posts.filter((y) => y.replyTo && !y.aideSeen && y.npcId !== p.id).slice(0, 2)) {
      x.aideSeen = true;
      const n = card(state, world, x.npcId);
      const cls = classOfNpc(state, world, x.npcId);
      const mode = modeFor(X, cls, {});
      const aide = X.team.desk;
      const c = replyCtx(X, { to: n, about: lowerKeep(x.topic || 'the thread'), aide });
      const E = fxOf(X);
      const base = { kind: 'forum', cls, from: { id: x.npcId, name: n?.name || 'A poster' }, subject: `On the boards: ${cap1(String(x.topic || 'a reply to you'))}`, asked: truncWords(x.text || '', 60), by: by(aide), ref: `${wk}:${x.slotId}` };
      if (mode === 'hold' || mode === 'decline') { record(X, { ...base, group: 'held', how: 'hold', reply: null, note: `${n?.name || 'Someone'} answered you on the boards about ${c.about}. ${aide.name} posted nothing: the reply is yours to write.`, effects: E.fx, open: { kind: 'forum', ref: x.board } }); continue; }
      const text = pick(X, `forum.${mode}`, mode === 'warm' ? [
        (cc) => `Posted for ${cc.player} by ${cc.aide}, ${cc.title}. ${cc.P} has read what ${cc.toName} wrote here and will answer in ${cc.pos} own words; ${cc.pn} ${cc.away}. ${cc.Pn} did ask me to say that the point is fairly put and deserves better than a quick reply.`,
        (cc) => `A note from ${cc.where}: ${cc.P} ${cc.away} and has seen this. ${cc.Pn} asked me to thank ${cc.toName} for taking the argument seriously, and to say that ${cc.pn} means to come back to it. Posted in ${cc.pos} name by ${cc.aide}.`,
      ] : [
        (cc) => `${cc.P} ${cc.away} and has seen this. ${cc.Pn} will reply ${cc.self}. (${cc.aide}, ${cc.title}.)`,
        (cc) => `Noted for ${cc.P}, who ${cc.away}. An answer will follow from ${cc.obj}. (Posted by ${cc.aide}.)`,
      ], c);
      posts.push({ slotId: `aide-${x.slotId}`, npcId: p.id, role: 'player', board: x.board, topic: x.topic, replyTo: null, text, aide: by(aide), aideSeen: true });
      E.r(x.npcId, mode === 'warm' ? 0.2 : 0.1, 'had an acknowledgement on the boards from your office', n?.name);
      record(X, { ...base, group: 'answered', how: mode, reply: text, note: `${aide.name} posted a short acknowledgement in your name.`, effects: E.fx });
    }
  }
}

/** The routine of an office with nobody in the chair: the caucus telephone call, the casework queue (one line each per absence). */
function doRoutine(X) {
  const { state, world } = X;
  if (X.mode !== 'ff') return;
  const p = state.player;
  const prior = (agg) => (X.o.away?.records || []).find((r) => r.agg === agg) || null;
  if (fixedBlocks(state, world).some((b) => b.id === 'caucus_phone' && !b.accepted)) {
    const aide = X.team.desk;
    if (!aide.generic) {
      const old = prior('caucus');
      const times = (old?.times || 0) + 1;
      const note = `${aide.name} sent the chair your regrets ${times > 1 ? `each of the ${times} weeks` : 'this week'}, listened in, and left notes of ${times > 1 ? 'every call' : 'the call'} on your desk. Nothing was said or promised in your name.`;
      if (old) { old.times = times; old.note = note; old.week = state.week; }
      else record(X, { agg: 'caucus', times, group: 'declined', kind: 'call', cls: 'party', from: { name: 'The caucus chair' }, subject: 'The caucus telephone hook-up', asked: 'The weekly caucus call during the recess.', how: 'regrets', by: by(aide), reply: null, note, effects: [] });
    }
  }
  if (hasOffice(state) && p.caseQueue?.length && !X.team.home.generic) {
    const aide = X.team.home;
    const n = Math.min(p.caseQueue.length, Math.max(1, Math.floor(effFor(aide, 'constituents'))));
    p.caseQueue.splice(0, n);
    state.stats.casesCleared = (state.stats.casesCleared || 0) + n;
    const E = fxOf(X);
    E.d('local', round(0.1 * n, 2), `${aide.name} cleared casework`);
    const old = prior('cases');
    const total = (old?.times || 0) + n;
    const note = `${aide.name} closed ${total} routine file${total > 1 ? 's' : ''} (pensions, unemployment insurance, passports) with calls and letters over your signature block. ${p.caseQueue.length} remain${p.caseQueue.length === 1 ? 's' : ''} open.`;
    if (old) { old.times = total; old.note = note; old.subject = `${total} routine files from the casework queue`; old.week = state.week; for (const e of E.fx) { const m = old.effects.find((x) => x.label === e.label); if (m) m.amount = round(m.amount + e.amount, 1); else old.effects.push(e); } }
    else record(X, { agg: 'cases', times: total, group: 'answered', kind: 'case', cls: 'constituents', from: { name: 'The casework queue' }, subject: `${total} routine file${total > 1 ? 's' : ''} from the casework queue`, asked: 'The files that were open at the constituency office.', how: 'brief', by: by(aide), reply: null, note, effects: E.fx });
  }
}

/**
 * Go through everything that is waiting and deal with it. mode 'ff' (the player is away: everything gets an outcome)
 * or 'routine' (the player asked: only what is plainly routine; anything personal or on hold is left on the desk).
 * Returns the new records.
 */
export function sweep(state, world, { mode = 'ff' } = {}) {
  const X = newX(state, world, mode);
  for (const s of [...(state.inbox.slips || [])]) doSlip(X, s);
  for (const l of [...(state.inbox.letters || [])]) doLetter(X, l);
  if (hasOffice(state)) for (const q of [...(X.o.requests || [])]) doRequest(X, q);
  for (const a of [...(X.o.lobby?.asks || [])]) doAsk(X, a);
  for (const h of [...(state.hand || [])]) doCard(X, h);
  doForum(X);
  doRoutine(X);
  if (mode === 'ff') for (const st of (state.inbox.storylets || []).filter((x) => !x.answered && !x.aideNoted)) { st.aideNoted = true; record(X, { group: 'held', kind: 'storylet', cls: 'strangers', from: { name: 'A private matter' }, subject: st.title || 'A matter only you can deal with', asked: st.text || '', how: 'hold', by: by(X.team.desk), reply: null, note: `${X.team.desk.name} did not open it. It is in the in-tray.`, effects: [], open: { kind: 'storylet', ref: st.id } }); }
  const o = X.o;
  if (mode === 'ff' && o.away?.open) o.away.records.push(...X.out);
  else if (mode === 'routine') o.away = { mode: 'routine', open: false, startWeek: state.week, endWeek: state.week, weeks: [state.week], records: X.out, stop: null, left: X.left };
  return X.out;
}

// ------------------------------------------------------------------------------------------------ the fast-forward
/** Open the record of an absence. `maxWeeks` and the calendar say when the replies may promise the player back. */
export function beginAway(state, world, { maxWeeks = 12 } = {}) {
  const o = ensureOffice(state);
  let back = { week: state.week + maxWeeks + 1, sitting: false };
  for (let w = state.week + 1; w <= state.week + maxWeeks + 1; w++) if (isSitting(world, w)) { back = { week: w, sitting: true }; break; }
  if (!['mp', 'senator', 'staffer', 'media', 'lobbyist'].includes(posOf(state))) back.sitting = false;
  o.away = { mode: 'ff', open: true, startWeek: state.week + 1, endWeek: state.week, weeks: [], back, records: [], stop: null, left: 0 };
  o.standingSeen = true;
  return o.away;
}
export function endAway(state, world, { weeks = [], stop = null } = {}) {
  const o = ensureOffice(state);
  if (!o.away) return null;
  o.away.open = false; o.away.weeks = weeks.slice(); o.away.endWeek = weeks.length ? weeks[weeks.length - 1] : state.week; o.away.stop = stop ? { text: stop.text || '', kind: stop.kind || '' } : null;
  // whatever is still held gets a fair chance when the player is back: two full weeks from the return
  for (const s of state.inbox.slips || []) if (s.aide?.held && !s.answered) s.lapseWeek = Math.max(s.lapseWeek || 0, state.week + 3);
  for (const l of state.inbox.letters || []) if (l.aide?.held && !l.answered) l.lapseWeek = Math.max(l.lapseWeek || 0, state.week + 3);
  for (const q of o.requests || []) if (q.aide?.held && q.status === 'open') q.due = Math.max(q.due || 0, state.week + 3);
  for (const a of o.lobby?.asks || []) if (a.aide?.held && a.status === 'open') a.holdUntil = state.week + 3;
  return o.away;
}
const STOP_SWITCH = F({ leader: 'stopLeader', whip: 'stopWhip', crisis: 'stopCrisis', money: 'stopMoney' });
/**
 * Does something waiting (or about to arrive) need the player so badly that the fast-forward should stop? Only the
 * kinds the player has asked to be stopped for; everything else personal is held with a holding reply. Returns a
 * stop reason or null.
 */
export function aideStop(state, world) {
  const I = instructionsOf(state);
  const on = (key) => !!(STOP_SWITCH[key] && I.switches[STOP_SWITCH[key]]);
  const name = (id) => card(state, world, id)?.name || 'Someone';
  const say = (key, who, sub) => ({ kind: 'aide', key, text: key === 'leader' ? `${who} is calling, and wants you personally.` : key === 'whip' ? `The Whip's office wants you personally: ${who}, about ${lowerKeep(sub || 'the House')}.` : key === 'money' ? `${who} needs you about the money: ${lowerKeep(sub || 'the accounts')}.` : `${who} needs an answer only you can give: ${lowerKeep(sub || 'a story about you')}.` });
  for (const s of state.inbox.slips || []) {
    if (s.answered || s.aide?.held || s.kind === 'hire' || (s.lapseWeek != null && s.lapseWeek < state.week)) continue;
    const info = slipInfo(state, world, s);
    if (info.needs && on(info.needs.key)) return say(info.needs.key, name(idOf(s.from)), s.subject);
  }
  for (const o of state.openersNext || []) {
    const info = slipInfo(state, world, { from: o.from, openerKind: o.kind, purpose: o.purpose, subject: /attendance/.test(o.purpose || '') ? 'Your attendance' : o.purpose, options: ['R-call'], kind: 'opener' });
    if (info.needs && on(info.needs.key)) return say(info.needs.key, name(o.from), /attendance/.test(o.purpose || '') ? 'your attendance' : o.purpose);
  }
  for (const h of state.hand || []) { if (h.aide?.held) continue; const info = cardInfo(state, world, h); if (info?.needs && on(info.needs.key)) return say(info.needs.key, 'The Whip\'s office', info.c.title); }
  if (on('crisis') && (state.inbox.storylets || []).some((x) => !x.answered && !x.aideNoted)) return { kind: 'aide', key: 'crisis', text: 'A private matter has reached your desk, and nobody on your staff should open it.' };
  return null;
}

// ------------------------------------------------------------------------------------------------ the report
const GROUPS = F([
  ['answered', 'Answered for you'], ['accepted', 'Accepted for you'], ['declined', 'Declined, with a reason'], ['held', 'Held for you: these need a personal reply'],
]);
/** Is the thing a held record points at still waiting? */
function stillOpen(state, r) {
  const o = state.player.office || {};
  if (!r.open) return false;
  if (r.kind === 'slip') return (state.inbox.slips || []).some((s) => s.id === r.ref && !s.answered);
  if (r.kind === 'letter') return (state.inbox.letters || []).some((l) => l.id === r.ref && !l.answered);
  if (r.kind === 'request') return (o.requests || []).some((q) => q.id === r.ref && q.status === 'open');
  if (r.kind === 'lobby') return (o.lobby?.asks || []).some((a) => a.id === r.ref && a.status === 'open');
  if (r.kind === 'card') return (state.hand || []).some((h) => h.cardId === r.ref);
  if (r.kind === 'storylet') return (state.inbox.storylets || []).some((x) => x.id === r.ref && !x.answered);
  return r.kind === 'forum';
}
/** "While you were away": grouped, with what it cost or earned and anything that went wrong. No engine ids. */
export function awayView(state, world) {
  const o = state.player.office;
  const R = o?.away;
  if (!R) return null;
  const words = CLASS_WORDS[posOf(state)] || CLASS_WORDS.mp;
  const item = (r) => ({ key: r.id, kind: r.kind, cls: words[r.cls] || 'Others', from: r.from?.name || '', role: r.from?.role || null, subject: r.subject || '', asked: r.asked || '', how: r.how, note: r.note || '', reply: r.reply || null, gm: !!r.gm, by: r.by, week: r.week, effects: (r.effects || []).filter((e) => Math.abs(e.amount) >= 0.05), mishap: r.mishap || null, goodwill: r.goodwill || null, open: stillOpen(state, r) ? r.open : null });
  const groups = GROUPS.map(([id, title]) => { const items = R.records.filter((r) => r.group === id).map(item); return { id, title, n: items.length, items }; }).filter((g) => g.n);
  const tot = new Map();
  for (const r of R.records) for (const e of r.effects || []) { const k = /: regard$/.test(e.label) ? 'Regard, person by person' : e.label; tot.set(k, (tot.get(k) || 0) + e.amount); }
  const totals = [...tot].map(([label, amount]) => ({ label, amount: round(amount, 1) })).filter((t) => Math.abs(t.amount) >= 0.05).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const team = aideTeam(state, world);
  return {
    mode: R.mode, weeks: R.weeks.slice(), from: R.weeks.length ? R.weeks[0] : R.startWeek, to: R.weeks.length ? R.weeks[R.weeks.length - 1] : R.endWeek, stop: R.stop, left: R.left || 0,
    n: R.records.length, groups, totals, wrong: R.records.filter((r) => r.mishap).map((r) => ({ key: r.id, text: r.mishap, subject: r.subject })), praise: R.records.filter((r) => r.goodwill).map((r) => ({ key: r.id, text: r.goodwill })),
    needYou: R.records.filter((r) => r.group === 'held' && stillOpen(state, r)).length, aides: team.list.map((a) => ({ name: a.name, title: a.title })),
  };
}

// ------------------------------------------------------------------------------------------------ the player's own hand
/** The player returns a held (or any) call personally: the full personal value, a little more if it was promised. */
export function personalCallback(state, world, slip) {
  const from = idOf(slip?.from);
  if (!from || !['opener', 'bar_warning', 'quoted'].includes(slip.kind)) return 0;
  const amt = AIDE_WORTH.slipPersonal * (slip.gatekeeper ? 1.5 : 1);
  queueRegard(state, from, amt, slip.aide?.held ? 'you called back yourself, as your office said you would' : 'you returned the call yourself', { source: 'code', salience: 1, tags: ['callback'] });
  return amt;
}
/** When the player picks up a held call, the new conversation opens with what was said and the holding reply. */
export function seedThread(state, slip, threadId) {
  const t = state.threads?.[threadId];
  const from = idOf(slip?.from);
  if (!t || !from || t.exchanges.length || !slip.aide?.text) return;
  t.exchanges.push({ who: from, text: slip.text || slip.subject || '', week: slip.week ?? state.week }, { who: state.player.id, text: slip.aide.text, week: slip.aide.week ?? state.week, aide: { name: slip.aide.name, title: slip.aide.title, rec: slip.aide.rec } });
}
/**
 * The player deals with a letter: 'L-self' (answer it personally, half an hour), 'L-go' (accept an invitation and
 * go), 'L-aide' (the aide answers, or goes, or sends regrets), 'L-decline' (the aide declines politely).
 */
export function answerLetter(state, world, id, how) {
  const l = (state.inbox.letters || []).find((x) => x.id === id);
  if (!l || l.answered) return { ok: false, error: 'That letter has been dealt with.' };
  if (!letterOptions(state, l).some((o) => o.id === how)) return { ok: false, error: 'Not a way to answer it.' };
  const X = newX(state, world, 'routine');
  const from = idOf(l.from);
  const n = from ? card(state, world, from) : l.from;
  if (how === 'L-self' || how === 'L-go') {
    const hours = how === 'L-go' ? l.invite?.hours || 2 : 0.5;
    const h = state.player.hours;
    const free = (h.free || 0) - (h.plan || []).reduce((s, a) => s + a.hours, 0) - (h.cardHours || 0) - (h.talkHours || 0);
    if (hours > free + 1e-9) return { ok: false, error: `Needs ${hours} free hour${hours === 1 ? '' : 's'} this week.` };
    h.cardHours = (h.cardHours || 0) + hours;
    const E = fxOf(X);
    letterWorth(X, E, l, AIDE_WORTH.personal + (l.aide?.held ? 0.1 : 0), how === 'L-go' ? 'had you at their table in person' : 'had a letter from you in your own hand');
    if (how === 'L-go' && l.invite?.local) E.d('association', 0.3, `Seen at home: ${l.subject}`);
    l.answered = how === 'L-go' ? 'went' : 'self'; l.answeredWeek = state.week;
    const text = how === 'L-go' ? `You went yourself. ${n?.name || 'The chairman'} introduced you twice, and people stayed to talk afterwards.` : `You answered ${n?.name || 'them'} in your own hand${l.aide?.held ? ', as your office had promised' : ''}. A letter from the person they wrote to is kept; a letter from an office is filed.`;
    return { ok: true, text, effects: E.fx, personal: true };
  }
  const mode = how === 'L-decline' ? 'decline' : l.invite ? (X.I.classes.invitations === 'warm' ? 'warm' : 'brief') : X.I.classes[l.cls] === 'warm' ? 'warm' : 'brief';
  const rec = doLetter(X, l, mode);
  if (!rec) return { ok: false, error: 'Your aide could not deal with it.' };
  const o = X.o;
  (o.aideLog ||= []).push(rec);
  if (o.aideLog.length > 40) o.aideLog.splice(0, o.aideLog.length - 40);
  return { ok: true, text: `${rec.note}${rec.mishap ? ` ${rec.mishap}` : ''}`, effects: rec.effects, reply: rec.reply, by: rec.by };
}
/** Letters left unanswered past their time. Nothing an aide answered or held is charged as silence. */
export function lapsePost(state, world) {
  const L = (state.inbox.letters ||= []);
  const out = [];
  for (const l of L) {
    if (l.answered || state.week <= l.lapseWeek) continue;
    l.answered = l.aide?.held ? 'held-lapsed' : 'lapsed'; l.answeredWeek = state.week;
    if (l.aide?.held || !l.value) continue;
    const from = idOf(l.from);
    if (l.value.regard) { if (from) queueRegard(state, from, -0.8, 'your office never answered their letter', { source: 'code', salience: 2, tags: ['unanswered'] }); }
    else if (l.value.path) applyDelta(state, { path: l.value.path, amount: -0.5 * l.value.amount, reason: `A letter went unanswered: ${l.subject}`, kind: 'office' });
    out.push(l.id);
  }
  state.inbox.letters = L.filter((l) => !l.answered || state.week - (l.answeredWeek ?? state.week) < 6);
  return out;
}

// ------------------------------------------------------------------------------------------------ the game master's pen
/** Replies the game master may rewrite (the outcome is decided; one call per batch, in the world turn's scene slots). */
export function aideSlots(state, { max = 5 } = {}) {
  const R = state.player.office?.away;
  if (!R || R.mode !== 'ff') return [];
  return R.records.filter((r) => r.reply && !r.gm && ['slip', 'letter', 'lobby', 'request'].includes(r.kind)).sort((a, b) => (b.group === 'held') - (a.group === 'held') || b.week - a.week).slice(0, max)
    .map((r) => ({ slot_id: `aide:${r.id}`, kind: 'aide', speaker: r.by?.name || 'An aide', topic: truncWords(r.subject || '', 12), note: `A reply sent in ${state.player.name}'s name by ${r.by?.name}, ${r.by?.title}, to ${r.from?.name}${r.from?.role ? ` (${r.from.role})` : ''}. Outcome, already decided: ${r.group === 'held' ? 'a holding reply; the matter waits for the principal' : r.group === 'declined' ? 'declined politely, with a reason' : r.group === 'accepted' ? 'accepted; the aide goes in the principal\'s place' : r.how === 'warm' ? 'answered in full' : 'answered briefly'}. They had written: "${truncWords(r.asked || r.subject || '', 60)}" The desk's reply: ${r.reply}`.slice(0, 1100) }));
}
/** Keep the game master's versions: the report, the message thread and the item itself all show the same words. */
export function keepAideLines(state, lines = []) {
  const o = state.player.office;
  const R = o?.away;
  if (!R) return 0;
  let n = 0;
  for (const l of lines) {
    const m = /^aide:(.+)$/.exec(String(l.slot_id || ''));
    const text = String(l.text || '').trim();
    if (!m || text.split(/\s+/).length < 12) continue;
    const r = R.records.find((x) => x.id === m[1]);
    if (!r || !r.reply) continue;
    r.desk = r.desk || r.reply; r.reply = text; r.gm = true; n++;
    const fix = (h) => { if (h?.aide?.rec === r.id) h.aide.text = text; };
    for (const s of state.inbox.slips || []) fix(s);
    for (const x of state.inbox.letters || []) fix(x);
    for (const q of o.requests || []) fix(q);
    for (const a of o.lobby?.asks || []) fix(a);
    for (const t of Object.values(state.threads || {})) for (const e of t.exchanges || []) if (e.aide?.rec === r.id) e.text = text;
  }
  return n;
}
void isActive;
