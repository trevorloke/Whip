// Joining a party (owner, 7 Dec: "apply to defect (pending approval from that party, whether independent or a member
// of another party)"). Nobody walks into a caucus any more: an independent, or a member of another party, APPLIES,
// and the party decides through its leader, its caucus and the riding association of the seat concerned, over one or
// more turns, from the applicant's record, words, standing and worth, the people who speak for them and what they
// ask for. Parties also approach the player with invitations; NPC members move between parties by the same process
// (applied, welcomed, refused, in the news), and a player who leads a party decides on NPC applicants personally.
import { rngFor } from './rng.js';
import { applyDelta, setBar } from './effects.js';
import { partyOf, partyIds } from './parties.js';
import { card, dyn, regard, addMemory, isActive } from './npc.js';
import { leaderNow } from './ministry.js';
import { logLive } from './liverecord.js';
import { quarterOf } from './time.js';
import { candName } from './candidates.js';
import { freeHours } from './conversations.js';
import { clamp, round, truncWords, distance } from './util.js';
import { mem, statusOf, hasParty, caucusPos, holdsSeat, cardParty, formerParty, IND, partyAdj, partyNick, nameOf, voicesIn, caucusOf, seatWorth, arithmetic, refreshArithmetic, arithmeticLine, confidenceMargin, readStatement, becomeIndependent, joinParty, tell, hold, release, num } from './membership.js';
import { noteOffence } from './discipline.js';

const posOf = (state) => state.player?.position || 'mp';
const pk = (rng, arr) => arr[rng.int(0, arr.length - 1)];
const HAS_HOME = ['mp', 'candidate', 'mla', 'mayor'];
const hasHome = (state) => !state.player.ridingDeferred && !!state.player.ridingId && HAS_HOME.includes(posOf(state));

export const APPROACH = Object.freeze({
  quiet: { label: 'Quietly, through a go-between', preview: 'A member of that party you trust carries the message. Slow and deniable. If you belong to another party and it leaks, your own whip will treat it as grounds.' },
  direct: { label: 'Directly, to the leader', preview: 'You ask for a meeting with the leader. Faster, and the leader hears it from you; more people know, so a leak is likelier.' },
  public: { label: 'In public', preview: 'You announce that you are asking to join. It is front-page news and puts the party on the spot. If you belong to another party, yours will act on it at once.' },
});
export const TERMS = Object.freeze({
  post: { critic: { label: 'A critic\'s chair (or a parliamentary secretary\'s post in government)', cost: 5 }, cabinet: { label: 'A cabinet post, or the promise of one', cost: 10 } },
  nomination: { current: { label: 'A guaranteed nomination in your present riding', cost: 5 }, other: { label: 'A guaranteed nomination in another riding of your choosing', cost: 8 } },
  debts: { label: 'Help with your campaign debts', cost: 2 },
});
const PRESS = {
  leader: { label: 'Dinner with the leader', hours: 4, preview: 'An evening to make the case in person. Moves the leader, if the leader can be moved.' },
  caucus: { label: 'Work their caucus', hours: 3, preview: 'Coffee, one member at a time. Moves the room that will have to sit beside you.' },
  riding: { label: 'Meet the riding executive', hours: 5, preview: 'Drive out and face the people who would have to nominate you. Moves the association.' },
  letter: { label: 'Rewrite your letter', hours: 1, preview: 'A better case on paper. Replaces the letter you sent.' },
};

// ------------------------------------------------------------------------------------------------ the record against a party
/** How often the player voted the way a party voted (0–1; 0.5 with no record), and their public words against it. */
export function recordAgainst(state, world, party) {
  const p = state.player, gov = state.government?.party || 'PC';
  let same = 0, n = 0;
  for (const d of (state.house?.divisions || []).slice(-30)) {
    if (!['yea', 'nay'].includes(d.playerVote)) continue;
    const govLine = d.sponsor === 'opposition' ? 'nay' : 'yea';
    const line = party === gov ? govLine : govLine === 'yea' ? 'nay' : 'yea';
    n++; if (d.playerVote === line) same++;
  }
  const names = [partyNick(state, party), partyAdj(state, party), nameOf(state, world, leaderNow(state, party))?.split(' ').slice(-1)[0]].filter(Boolean).map((x) => String(x).toLowerCase());
  const HARD = ['weak', 'wrong', 'failure', 'incompetent', 'disaster', 'hopeless', 'shameful', 'disgrace', 'arrogant', 'reckless', 'dishonest', 'broken promise', 'betray'];
  let attacks = 0;
  const quotes = [];
  for (const d of Object.values(p.docs || {})) {
    if (!d.text || state.week - d.week > 40 || !['applied', 'judged'].includes(d.status)) continue;
    const t = String(d.text).toLowerCase();
    if (names.some((nm) => t.includes(nm)) && HARD.some((w) => t.includes(w))) { attacks++; if (quotes.length < 2) quotes.push(truncWords(String(d.text).replace(/\s+/g, ' '), 14)); }
  }
  return { agreement: n ? round(same / n, 2) : 0.5, votes: n, attacks: Math.min(6, attacks), quotes };
}

// ------------------------------------------------------------------------------------------------ who decides, and how they lean
function ridingSide(state, world, to) {
  const p = state.player;
  if (!hasHome(state)) return null;
  const r = world.ridingById[p.ridingId];
  const holder = state.ridings[p.ridingId]?.mp;
  const theirs = holder && holder !== p.id && partyOf(state, world, holder) === to ? holder : null;
  let rival = null;
  try { rival = theirs ? nameOf(state, world, theirs) : candName(state, world, p.ridingId, to); } catch { rival = null; }
  if (rival && /candidate$/.test(rival)) rival = null;
  return { riding: r?.name || 'the riding', president: `the president of the ${partyAdj(state, to)} association in ${r?.name || 'the riding'}`, rival, sitting: !!theirs };
}
/** Score the three deciders for an application (numbers stay inside; the view shows words and names). */
export function assess(state, world, app) {
  const p = state.player, m = mem(state), to = app.party;
  const P = state.parties[to];
  const leader = leaderNow(state, to);
  const rec = recordAgainst(state, world, to);
  const dist = distance(p.ideology || {}, P.ideology || {});
  const worth = seatWorth(state, world, to);
  const terms = app.terms || {};
  const termsCost = (terms.post ? TERMS.post[terms.post]?.cost || 0 : 0) + (terms.nomination ? TERMS.nomination[terms.nomination]?.cost || 0 : 0) + (terms.debts ? TERMS.debts.cost : 0);
  const sponsors = (app.sponsors || []).length;
  const pressed = app.pressed || {};
  const q = app.letter?.q ?? 0.35;
  const expelled = m.expelledBy?.[to] != null, wasMember = m.history.some((h) => h.party === to);
  const goodwill = (m.goodwill?.[to] || 0) + (app.invited ? 10 : 0) + (m.returnReady && formerParty(state) === to ? 8 : 0);
  // the leader
  const lf = [];
  const add = (list, amount, forText, againstText) => { if (amount >= 1.5 && forText) list.push({ amount, text: forText, side: 'for' }); else if (amount <= -1.5 && againstText) list.push({ amount, text: againstText, side: 'against' }); return amount; };
  let L = 0;
  L += add(lf, leader ? regard(state, world, leader) / 3 : 0, 'the leader thinks well of you', 'the leader does not care for you');
  L += add(lf, worth - 6, holdsSeat(state) ? 'your seat changes the count in this Parliament' : 'your name is worth having', holdsSeat(state) ? null : 'you bring no seat with you');
  L += add(lf, (p.meters.profile || 0) / 10 - 2, 'you are a name the country knows', 'few outside your riding know your name');
  L += add(lf, (q - 0.4) * 22, 'your letter made the case well', app.letter?.words ? 'your letter made the case badly' : 'you sent no letter making the case');
  L += add(lf, sponsors * 3, `${num(sponsors)} of the leader's own members ${sponsors === 1 ? 'speaks' : 'speak'} for you`, null);
  L += add(lf, (pressed.leader || 0) * 5, 'you made the case to the leader in person', null);
  L += add(lf, -rec.attacks * 5, null, `you have attacked the ${partyNick(state, to)} in public ${rec.attacks === 1 ? 'once' : `${num(rec.attacks)} times`} this year${rec.quotes[0] ? ` ("${rec.quotes[0]}")` : ''}`);
  L += add(lf, rec.votes >= 3 ? (rec.agreement - 0.5) * 24 : 0, `you have voted with the ${partyNick(state, to)} on ${Math.round(rec.agreement * 100)} per cent of recorded divisions`, `you have voted against the ${partyNick(state, to)} on ${Math.round((1 - rec.agreement) * 100)} per cent of recorded divisions`);
  L += add(lf, -dist * 22 + 6, 'you are close to the party on the questions that divide the House', 'you are a long way from the party on the questions that divide the House');
  L += add(lf, -termsCost, null, 'you are asking for a good deal in return');
  L += add(lf, expelled ? -18 : wasMember ? -7 : 0, null, expelled ? 'the party put you out once already' : 'you walked out on the party once before');
  L += add(lf, goodwill, app.invited ? 'the party came to you first' : 'you have earned some goodwill with the party', null);
  L += add(lf, app.approach === 'public' ? 2 : 0, 'refusing you in public would cost the leader something', null);
  // how the party you would leave will take it: a blow to a rival is welcome; poaching from a party whose votes are needed is not
  const fromP = cardParty(state), govP = state.government?.party || 'PC';
  if (fromP && holdsSeat(state)) {
    const needs = to === govP && state.government?.minority && fromP !== govP && (state.parties[fromP]?.seats || 0) <= 12;
    L += add(lf, needs ? -5 : fromP === govP ? 4 : 2, fromP === govP ? 'taking a member from the government benches is a prize' : `losing you would hurt the ${partyNick(state, fromP)}`, `the government needs the ${partyNick(state, fromP)}'s votes and would sour them by taking one of their own`);
  }
  // the caucus
  const cf = [];
  const voices = caucusPos(state) || true ? voicesIn(state, world, to, 6) : [];
  const avg = voices.length ? voices.reduce((s, v) => s + v.regard, 0) / voices.length : 0;
  let C = 0;
  C += add(cf, avg / 3, 'members who know you like you', 'members who know you do not like you');
  C += add(cf, sponsors * 4, 'you have sponsors in the room', null);
  C += add(cf, (pressed.caucus || 0) * 5, 'you have worked the room yourself', null);
  C += add(cf, terms.post ? -(terms.post === 'cabinet' ? 9 : 5) : 0, null, `a newcomer asking for ${terms.post === 'cabinet' ? 'a cabinet seat' : 'a front-bench chair'} is asking for someone else's`);
  C += add(cf, -dist * 16 + 4, 'you sound like one of them', 'you do not sound like one of them');
  C += add(cf, worth / 3, 'the whip wants the vote', null);
  C += add(cf, -rec.attacks * 3, null, 'they remember what you said about them');
  C += add(cf, expelled ? -10 : 0, null, 'they voted to put you out');
  C += add(cf, goodwill / 2, null, null);
  // the riding association of the seat concerned
  const rs = ridingSide(state, world, to);
  const rf = [];
  let R = null;
  if (rs) {
    R = 0;
    R += add(rf, (p.meters.local - 50) / 4, `${rs.riding} knows you and likes you`, `${rs.riding} does not think much of its ${posOf(state) === 'mp' ? 'member' : 'candidate'}`);
    R += add(rf, -6, null, 'you have spent years telling these same members why they were wrong');
    R += add(rf, (pressed.riding || 0) * 6, 'you went and faced the executive yourself', null);
    R += add(rf, terms.nomination ? -6 : 3, 'you are willing to face a nomination vote like anyone else', 'you want the nomination handed to you over their heads');
    R += add(rf, rs.rival ? (rs.sitting ? -14 : -5) : 2, 'they have no candidate of their own to push aside', rs.sitting ? `${rs.rival} holds the seat for them already and will not be moved` : `${rs.rival}, their candidate last time, will fight it`);
    R += add(rf, terms.nomination === 'other' ? 8 : 0, 'you would take another riding and leave theirs alone', null);
    R += add(rf, goodwill / 3, null, null);
  }
  const stance = (v, hi, lo) => (v >= hi ? 'for' : v >= lo ? 'leaning' : 'against');
  return {
    leader: { id: leader, name: nameOf(state, world, leader) || 'the leader', score: round(L, 1), stance: stance(L, 16, 6), factors: lf.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)) },
    caucus: { score: round(C, 1), stance: stance(C, 8, 0), factors: cf.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)), voices: voices.map((v) => ({ id: v.id, name: v.name, lean: (app.sponsors || []).includes(v.id) ? 'your sponsor' : v.regard >= 20 ? 'for you' : v.regard >= -5 ? 'undecided' : 'against you' })) },
    riding: rs ? { ...rs, score: round(R, 1), stance: stance(R, 5, -3), factors: rf.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)) } : null,
    record: rec, worth,
  };
}
/** What would help, most useful first (plain advice from the factors that tell against). */
function wouldHelp(state, world, app, A) {
  const out = [];
  const pr = app.pressed || {};
  if (A.leader.stance !== 'for' && !(pr.leader >= 2)) out.push(pr.leader >= 1 ? 'One more dinner with the leader: the first one has not settled it.' : 'Make the case to the leader in person (dinner with the leader).');
  if (A.caucus.stance !== 'for' && !(pr.caucus >= 2)) out.push(pr.caucus >= 1 ? 'Another round of coffees with their caucus: the room has not come round yet.' : 'Work their caucus: the members who will sit beside you have a say.');
  if (A.riding && A.riding.stance !== 'for' && !(pr.riding >= 2)) out.push(pr.riding >= 1 ? `Go back to the ${A.riding.riding} executive: one meeting has not won them.` : `Go and face the ${A.riding.riding} executive yourself.`);
  if ((app.letter?.q ?? 0) < 0.55) out.push('Write a better letter: say why this party, what you bring, and what you will do for the riding.');
  if (app.terms?.post === 'cabinet') out.push('Ask for less: a cabinet seat for a newcomer is the hardest thing for a caucus to swallow.');
  if (app.terms?.nomination && A.riding?.stance === 'against') out.push('Drop the guaranteed nomination and offer to face the members\' vote.');
  if ((app.sponsors || []).length < 2) out.push('Line up more sponsors inside the party (members who like you).');
  if (A.record.attacks) out.push('Nothing unsays what you said about them in public; time and a good letter are the only answer.');
  return out.slice(0, 4);
}

// ------------------------------------------------------------------------------------------------ applying
/** The parties the player could apply to now, with the people who could carry or back the case. */
export function applyOptions(state, world) {
  if (!hasParty(state)) return [];
  const m = mem(state), mine = cardParty(state);
  return partyIds(state, { includeOther: false }).filter((k) => k !== mine && (state.parties[k].seats > 0 || state.parties[k].leaderId || state.parties[k].emergent)).map((k) => {
    const leader = leaderNow(state, k);
    // a new party still choosing its first leader reads its applications in committee (batch 9)
    const addressee = leader ? nameOf(state, world, leader) : `the founding executive of the ${partyAdj(state, k)} party`;
    const voices = voicesIn(state, world, k, 8);
    const cool = m.cooling?.[k] || 0;
    const rs = ridingSide(state, world, k);
    return {
      party: k, name: partyAdj(state, k), nick: partyNick(state, k), seats: state.parties[k].seats || 0, leader: leader ? { id: leader, name: nameOf(state, world, leader) } : null, addressee, leaderless: !leader,
      leaderNote: leader ? null : `The ${partyNick(state, k)} have no leader yet: a founding executive reads applications, and a newcomer with a following is welcome. Write to the executive; the new leader will inherit your file.`,
      goBetweens: voices.filter((v) => v.regard >= 0).slice(0, 3).map((v) => ({ id: v.id, name: v.name, trust: v.regard >= 30 ? 'a friend: discreet' : 'an acquaintance: may talk' })),
      sponsors: voices.filter((v) => v.regard >= 10).slice(0, 4).map((v) => ({ id: v.id, name: v.name })),
      riding: rs, former: m.history.some((h) => h.party === k), expelled: m.expelledBy?.[k] != null,
      blocked: cool > state.week ? `The ${partyNick(state, k)} refused you ${cool - state.week > 8 ? 'recently' : 'not long ago'}: they will not hear another application for ${num(cool - state.week)} more week${cool - state.week === 1 ? '' : 's'}.` : null,
      worth: seatWorth(state, world, k) >= 18 ? 'They need your seat badly.' : seatWorth(state, world, k) >= 10 ? 'Your seat matters to them.' : holdsSeat(state) ? 'One more seat changes little for them.' : 'You bring no seat.',
    };
  });
}
/**
 * Apply to join a party. o: {party, approach: quiet|direct|public, goBetween?: npcId, sponsors?: npcId[],
 * terms?: {post?: 'critic'|'cabinet', nomination?: 'current'|'other', debts?: bool}, letter?: string}
 */
export function applyToParty(state, world, o = {}) {
  if (!hasParty(state)) return { ok: false, error: 'A Press Gallery reporter joins no party.' };
  const m = mem(state), p = state.player, to = o.party;
  const mine = cardParty(state);
  if (!state.parties[to] || to === IND || ['defunct', 'merged'].includes(state.parties[to].status)) return { ok: false, error: 'No such party to apply to.' };
  if (to === mine) return { ok: false, error: statusOf(state) === 'suspended' ? 'You are still a member of that party, under suspension. Ask the whip for the way back instead.' : 'You are already a member.' };
  if (m.application && ['pending', 'deferred', 'accepted', 'conditional'].includes(m.application.status)) return { ok: false, error: `Your application to the ${partyNick(state, m.application.party)} is still open. Withdraw it first.` };
  if (m.probation) return { ok: false, error: `You have an understanding with the ${partyNick(state, m.probation.party)}. Break it off first, or wait it out.` };
  if ((m.cooling?.[to] || 0) > state.week) return { ok: false, error: `The ${partyNick(state, to)} will not hear another application from you for ${num(m.cooling[to] - state.week)} more week${m.cooling[to] - state.week === 1 ? '' : 's'}.` };
  if (state.flags?.campaign) return { ok: false, error: 'Not during a general election: the parties are fighting each other for every seat. Apply when the new Parliament meets.' };
  if (mine && state.parties[mine]?.leaderId === p.id) return { ok: false, error: 'A party leader cannot apply to another party. Resign the leadership (leave the party) first.' };
  const approach = APPROACH[o.approach] ? o.approach : 'quiet';
  const rng = rngFor(state, 'apply', to, state.week);
  const voices = voicesIn(state, world, to, 8);
  let goBetween = null;
  if (approach === 'quiet') {
    goBetween = voices.find((v) => v.id === o.goBetween && v.regard >= 0)?.id || voices.filter((v) => v.regard >= 0)[0]?.id || null;
    if (!goBetween) return { ok: false, error: `You know nobody in the ${partyAdj(state, to)} caucus well enough to carry a message. Approach the leader directly, or make a friend there first.` };
  }
  // sponsors: asked now; a friend agrees, an acquaintance may
  const sponsors = [], declined = [];
  for (const id of [...new Set(o.sponsors || [])].slice(0, 4)) {
    const v = voices.find((x) => x.id === id);
    if (!v) continue;
    if (v.regard + rng.int(0, 20) >= 22) { sponsors.push(id); addMemory(state, world, id, { what: 'agreed to sponsor you into the caucus', effect: 4, salience: 3, tags: ['party'] }, { spread: false }); } else declined.push(id);
  }
  const terms = { post: TERMS.post[o.terms?.post] ? o.terms.post : null, nomination: TERMS.nomination[o.terms?.nomination] && hasHome(state) && (o.terms.nomination !== 'other' || posOf(state) === 'candidate') ? o.terms.nomination : null, debts: !!o.terms?.debts };
  const letter = readStatement(state, world, o.letter || '', { about: to, wants: 'letter' });
  const app = (m.application = {
    id: `app_${to}_${state.week}`, party: to, from: mine || IND, approach, goBetween, sponsors, declined, terms,
    letter: { text: truncWords(String(o.letter || '').replace(/\s+/g, ' ').trim(), 400), q: letter.q, words: letter.words, notes: letter.notes },
    openedWeek: state.week, decisionWeek: state.week + (approach === 'public' ? 2 : 3) + rng.int(0, 1), pressed: {}, pressLog: [], status: 'pending', leaked: null, deferred: 0,
  });
  const leader = leaderNow(state, to);
  const fx = [];
  if (approach === 'public') {
    applyDelta(state, { path: 'profile', amount: 4, reason: `Asked in public to join the ${partyNick(state, to)}`, kind: 'event', noCurve: true });
    fx.push({ path: 'profile', amount: 4 });
    if (mine) noteOffence(state, world, 'public_application', { text: `asked in public to join the ${partyNick(state, to)}` });
    tell(state, { id: 'party-applied', title: `${p.name} asks to join the ${partyNick(state, to)}`, outcome: `${p.name} has asked in public to join the ${partyAdj(state, to)} ${caucusPos(state) ? 'caucus' : 'party'}`, paras: [
      `${p.name}${mine ? `, who sits as a ${partyNick(state, mine).replace(/s$/, '')},` : ', who sits as an independent,'} said this week that ${p.gender === 'f' ? 'she has' : p.gender === 'm' ? 'he has' : 'they have'} asked to join the ${partyAdj(state, to)} ${caucusPos(state) ? 'caucus' : 'party'}. ${nameOf(state, world, leader) || 'The leader'}'s office said the request "will be considered by the leader, the caucus and the riding association in the usual way", which commits it to nothing.`,
      app.letter.words >= 12 ? `"${truncWords(app.letter.text, 45)}" ${p.name} wrote to ${nameOf(state, world, leader) || 'the leader'}.` : null,
      mine ? `The ${partyNick(state, mine)} were not told first. Their whip was said to be "reviewing the member's position", and nobody needed that translated.` : null,
      holdsSeat(state) ? `If the ${partyNick(state, to)} say yes: ${hypothetical(state, mine, to)}` : null,
    ] });
  }
  logLive(state, { kind: 'party', private: approach !== 'public', what: `${approach === 'public' ? 'asked in public' : approach === 'direct' ? 'asked the leader privately' : `asked, through ${nameOf(state, world, goBetween)},`} to join the ${partyAdj(state, to)} ${caucusPos(state) ? 'caucus' : 'party'}; the party will decide in about ${num(app.decisionWeek - state.week)} weeks`, quote: app.letter.words >= 8 ? app.letter.text : null });
  state.log.push({ week: state.week, type: 'applied', to, approach });
  const said = approach === 'quiet' ? `${nameOf(state, world, goBetween)} will carry it to ${nameOf(state, world, leader) || 'the leader'}, and tells you to talk to nobody.` : approach === 'direct' ? `${nameOf(state, world, leader) || 'The leader'} hears you out for forty minutes, promises nothing, and says the caucus and the riding will have their say.` : `It is on the wire within the hour. ${nameOf(state, world, leader) || 'The leader'}'s office says it will be considered "in the usual way".`;
  return { ok: true, text: `${said} ${sponsors.length ? `${sponsors.map((id) => nameOf(state, world, id)).join(' and ')} will speak for you.` : ''} ${declined.length ? `${declined.map((id) => nameOf(state, world, id)).join(' and ')} would rather not put a name to it.` : ''} ${letter.notes[0] || ''} A decision is expected in about ${num(app.decisionWeek - state.week)} weeks.`.replace(/\s+/g, ' ').trim(), effects: fx, application: applicationView(state, world) };
}
function hypothetical(state, from, to) {
  const A = arithmetic(state), gov = A.gov;
  const g = A.govSeats + (to === gov ? 1 : 0) - (from === gov ? 1 : 0);
  if (g === A.govSeats) return `the government stays at ${A.govSeats}, with ${A.majority} needed for a majority.`;
  return g >= A.majority && A.minority ? `the government would have ${g}, a majority, on the strength of one member's walk across the floor.` : g < A.majority && !A.minority ? `the government would fall to ${g} and lose its majority.` : `the government would have ${g} of the ${A.majority} it needs.`;
}

/** Press the case while it is pending. act: leader | caucus | riding | letter (text). Costs hours. */
export function pressCase(state, world, act, text = '') {
  const m = mem(state), app = m.application, p = state.player;
  if (!app || !['pending', 'deferred'].includes(app.status)) return { ok: false, error: 'You have no application pending.' };
  const A0 = PRESS[act];
  if (!A0) return { ok: false, error: 'Not possible.' };
  if (state.phase !== 'open') return { ok: false, error: 'The turn is done. Go on to the next turn first.' };
  if (act === 'riding' && !hasHome(state)) return { ok: false, error: 'No riding association is concerned in your case.' };
  if (app.pressLog.some((x) => x.week === state.week && x.act === act)) return { ok: false, error: 'Once a week is as hard as that door can be pushed.' };
  if (act !== 'letter' && (app.pressed[act] || 0) >= 2) return { ok: false, error: 'You have made that case twice. More of the same will not move it.' };
  if (A0.hours > freeHours(state) + 1e-9) return { ok: false, error: `Needs ${A0.hours} free hours this week.` };
  p.hours.cardHours = (p.hours.cardHours || 0) + A0.hours;
  const rng = rngFor(state, 'press-case', act, state.week);
  const to = app.party, leader = leaderNow(state, to), ln = nameOf(state, world, leader) || `the founding executive of the ${partyAdj(state, to)} party`;
  let out;
  if (act === 'letter') {
    const read = readStatement(state, world, text, { about: to, wants: 'letter' });
    if (!read.words) return { ok: false, error: 'Write the letter first.' };
    app.letter = { text: truncWords(String(text).replace(/\s+/g, ' ').trim(), 400), q: read.q, words: read.words, notes: read.notes };
    out = `The new letter goes to ${ln}'s office by hand. ${read.notes.slice(0, 2).join(' ')}`;
  } else {
    const good = (p.attrs?.backroom ?? 5) + rng.normal(0, 2) >= 4;
    app.pressed[act] = (app.pressed[act] || 0) + (good ? 1 : 0.4);
    if (act === 'leader') { if (leader) addMemory(state, world, leader, { what: good ? 'was persuaded over dinner that you meant it' : 'sat through a dinner with you', effect: good ? 6 : 1, salience: 3, tags: ['party'] }, { spread: false }); out = good ? `Dinner with ${ln}, away from the Hill. By the coffee the questions have turned from "why" to "when", which is progress.` : `Dinner with ${ln}. Cordial, careful, and you leave knowing no more than you came with.`; }
    if (act === 'caucus') { const v = voicesIn(state, world, to, 6).filter((x) => !(app.sponsors || []).includes(x.id)).slice(-2); for (const x of v) addMemory(state, world, x.id, { what: 'was asked, over coffee, to accept you in the caucus', effect: good ? 5 : 1, salience: 2, tags: ['party'] }, { spread: false }); out = good ? `Three coffees in the West Block cafeteria. ${v[0] ? `${v[0].name}, who was against you, now says only that ${v[0].name.split(' ')[0]} "will not stand in the way".` : 'The room is a little warmer.'}` : 'You work the room and the room lets you. Nobody says no to your face; that is not the same as yes.'; }
    if (act === 'riding') { const rs = ridingSide(state, world, to); out = good ? `An evening in a church basement with the ${partyAdj(state, to)} executive in ${rs.riding}. You take every question, including the rude ones, and two of them stay to stack chairs with you.` : `The ${rs.riding} executive hears you in silence. ${rs.rival ? `${rs.rival} sits in the front row and asks nothing, which is worse.` : 'They will let the leader know what they think.'}`; applyDelta(state, { path: 'stress', amount: 1.5, reason: 'Faced the other party\'s riding executive', kind: 'event' }); }
  }
  app.pressLog.push({ week: state.week, act, text: out });
  logLive(state, { kind: 'party', private: app.approach !== 'public' && !app.leaked, what: `pressed the case to join the ${partyNick(state, to)}: ${A0.label.toLowerCase()}` });
  return { ok: true, text: out, application: applicationView(state, world) };
}
/** Withdraw the application (or walk away from an offer or an understanding). */
export function withdrawApplication(state, world) {
  const m = mem(state), app = m.application;
  if (m.probation && !app) { const k = m.probation.party; m.probation = null; m.cooling[k] = state.week + 8; release(state, 'probation'); return { ok: true, text: `You tell the ${partyNick(state, k)} the understanding is off. They will not be quick to trust you again.` }; }
  if (!app || !['pending', 'deferred', 'accepted', 'conditional'].includes(app.status)) return { ok: false, error: 'You have no application to withdraw.' };
  const leader = leaderNow(state, app.party);
  if (leader) addMemory(state, world, leader, { what: 'had your application withdrawn', effect: app.status === 'accepted' ? -10 : -3, salience: 3, tags: ['party'] }, { spread: false });
  if (app.approach === 'public' || app.leaked) { applyDelta(state, { path: 'profile', amount: -1, reason: 'Withdrew an application to another party', kind: 'event' }); tell(state, { id: 'party-withdrew', title: `${state.player.name} withdraws the application to the ${partyNick(state, app.party)}`, outcome: `${state.player.name} has withdrawn the request to join the ${partyAdj(state, app.party)} party`, paras: [`${state.player.name} said this week that the request to join the ${partyAdj(state, app.party)} party "has been withdrawn, with thanks for the courtesy of a hearing". Neither side would say whose idea that was.`] }); }
  app.status = 'withdrawn'; app.closedWeek = state.week;
  m.cooling[app.party] = state.week + 6;
  (m.pastApplications ||= []).push({ party: app.party, week: state.week, status: 'withdrawn' });
  m.application = null;
  release(state, 'application');
  logLive(state, { kind: 'party', private: !(app.approach === 'public' || app.leaked), what: `withdrew the application to join the ${partyNick(state, app.party)}` });
  return { ok: true, text: `The application is withdrawn. ${nameOf(state, world, leader) || 'The leader'}'s office thanks you for your interest, in a tone that will be remembered.` };
}

// ------------------------------------------------------------------------------------------------ the decision
const reasonsOf = (factors, side, n = 3) => factors.filter((f) => f.side === side).slice(0, n).map((f) => f.text);
/** The party decides (the weekly tick calls this in the decision week). The result is held for the player. */
function decide(state, world) {
  const m = mem(state), app = m.application, p = state.player, to = app.party;
  const A = assess(state, world, app);
  const ln = A.leader.name;
  const from = cardParty(state);
  let status, conditions = [], reasons = [];
  if (A.leader.stance === 'against') { status = 'refused'; reasons = [...reasonsOf(A.leader.factors, 'against'), ...(A.caucus.stance === 'against' ? reasonsOf(A.caucus.factors, 'against', 1) : [])]; }
  else if (A.leader.stance === 'leaning' && !app.deferred) { status = 'deferred'; reasons = reasonsOf(A.leader.factors, 'against', 2); }
  else {
    if (A.caucus.stance === 'against' || (A.leader.stance === 'leaning' && A.caucus.stance !== 'for')) {
      const served = statusOf(state) === 'independent' ? state.week - (m.since || state.week) : 0;
      if (served < 6) conditions.push({ id: 'probation', weeks: 6 - served, text: from ? `leave the ${partyNick(state, from)} and sit as an independent for ${num(6)} weeks first` : `sit as an independent for ${num(6 - served)} more week${6 - served === 1 ? '' : 's'} first`, why: reasonsOf(A.caucus.factors, 'against', 2).join('; ') || 'the caucus wants time to get used to the idea' });
      if (app.terms.post) conditions.push({ id: 'no_post', text: 'come in as a private member: no post is promised', why: 'the caucus will not see a newcomer promoted over its own' });
    }
    if (A.riding && A.riding.stance === 'against') conditions.push({ id: 'nomination_vote', text: `face a nomination vote in ${A.riding.riding} like any other member of the association`, why: reasonsOf(A.riding.factors, 'against', 2).join('; ') });
    else if (A.riding && A.riding.stance === 'leaning' && app.terms.nomination === 'current') conditions.push({ id: 'nomination_vote', text: `face a nomination vote in ${A.riding.riding}: the association will not be told whom to nominate`, why: reasonsOf(A.riding.factors, 'against', 1).join('; ') || 'the association guards its right to choose' });
    status = conditions.length ? 'conditional' : 'accepted';
    reasons = reasonsOf(A.leader.factors, 'for');
  }
  app.status = status; app.decidedWeek = state.week; app.reasons = reasons; app.conditions = conditions;
  app.who = { leader: A.leader.stance, caucus: A.caucus.stance, riding: A.riding?.stance || null };
  const pub = app.approach === 'public' || !!app.leaked;
  if (status === 'refused') {
    const cool = 12 + (m.expelledBy?.[to] != null ? 14 : 0);
    m.cooling[to] = state.week + cool;
    app.coolingUntil = state.week + cool;
    (m.pastApplications ||= []).push({ party: to, week: state.week, status: 'refused', reasons });
    applyDelta(state, { path: 'stress', amount: 4, reason: `Refused by the ${partyNick(state, to)}`, kind: 'event' });
    if (pub) { applyDelta(state, { path: 'profile', amount: -2, reason: `Turned away by the ${partyNick(state, to)}`, kind: 'event', noCurve: true }); tell(state, { id: 'party-refused', title: `The ${partyNick(state, to)} turn ${p.name} away`, outcome: `The ${partyAdj(state, to)} party has refused ${p.name}'s request to join`, paras: [`${ln} has said no. ${p.name}'s request to join the ${partyAdj(state, to)} ${caucusPos(state) ? 'caucus' : 'party'} was refused this week after the leader had consulted the caucus${A.riding ? ` and the riding association in ${A.riding.riding}` : ''}.`, `The reasons, as ${partyAdj(state, to)} members gave them: ${reasons.join('; ') || 'none were offered'}.`, from ? `${p.name} remains a ${partyNick(state, from).replace(/s$/, '')}, for as long as the ${partyNick(state, from)} will have a member who asked to leave.` : `${p.name} remains an independent.`] }); }
    hold(state, { id: 'application', text: `The ${partyNick(state, to)} have refused your application.`, href: '#party/application' });
  } else if (status === 'deferred') {
    app.deferred = 1; app.status = 'deferred'; app.decisionWeek = state.week + 3;
    hold(state, { id: 'application', text: `The ${partyNick(state, to)} have put off their decision on your application.`, href: '#party/application' });
  } else {
    app.offer = { terms: { ...app.terms, post: conditions.some((c) => c.id === 'no_post') ? null : app.terms.post, nomination: conditions.some((c) => c.id === 'nomination_vote') ? null : app.terms.nomination }, conditions, expires: state.week + 4 };
    hold(state, { id: 'application', text: `The ${partyNick(state, to)} have ${status === 'accepted' ? 'accepted you' : 'accepted you, on conditions'}: the answer is yours to give.`, href: '#party/application' });
    if (pub) tell(state, { id: 'party-accepted', title: `The ${partyNick(state, to)} say yes to ${p.name}${status === 'conditional' ? ', with conditions' : ''}`, outcome: `The ${partyAdj(state, to)} party has ${status === 'conditional' ? 'offered to take' : 'agreed to take'} ${p.name}${status === 'conditional' ? ' on conditions' : ''}`, paras: [`${ln} said this week that the ${partyAdj(state, to)} ${caucusPos(state) ? 'caucus' : 'party'} would welcome ${p.name}${status === 'conditional' ? `, on conditions: ${conditions.map((c) => c.text).join('; ')}` : ''}. The member has not yet said yes.`, holdsSeat(state) ? `If the walk is made: ${hypothetical(state, from, to)}` : null] });
  }
  logLive(state, { kind: 'party', private: !pub, what: `had an answer from the ${partyNick(state, to)} on the application to join: ${status === 'conditional' ? `accepted on conditions (${conditions.map((c) => c.text).join('; ')})` : status}`, how: reasons.length ? `Their reasons: ${reasons.join('; ')}.` : null });
  state.log.push({ week: state.week, type: 'application_decided', to, status });
  return status;
}

/** Take up an offer (an accepted application, conditions and all). style: walk | letter | press | riding. */
export function takeOffer(state, world, { style = 'walk', reason = 'principle', text = '' } = {}) {
  const m = mem(state), app = m.application;
  if (!app || !['accepted', 'conditional'].includes(app.status) || !app.offer) return { ok: false, error: 'No party has an offer open to you.' };
  if (state.flags?.campaign) return { ok: false, error: 'Not during a general election. The offer stands until the new Parliament meets.' };
  const to = app.party, from = cardParty(state);
  release(state, 'application');
  const prob = app.offer.conditions.find((c) => c.id === 'probation');
  if (prob) {
    // the condition: an independent first. A member leaves now (the same road as any departure); the seat with the new party comes later
    let left = null;
    if (from) { left = becomeIndependent(state, world, { how: 'left', reason, text, read: readStatement(state, world, text, { about: from }) }); }
    m.probation = { party: to, until: state.week + prob.weeks, terms: app.offer.terms, conditions: app.offer.conditions.filter((c) => c.id !== 'probation'), sponsors: app.sponsors.length };
    (m.pastApplications ||= []).push({ party: to, week: state.week, status: 'conditional' });
    m.application = null;
    logLive(state, { kind: 'party', private: true, what: `accepted the ${partyNick(state, to)}'s condition: to sit as an independent for ${num(prob.weeks)} weeks before joining their caucus` });
    return { ok: true, probation: true, text: `${left ? left.text + ' ' : ''}The understanding with the ${partyNick(state, to)} is private: ${num(prob.weeks)} weeks as an independent, no attacks on them in that time, and then the door opens.`, left };
  }
  const r = joinParty(state, world, to, { terms: { ...app.offer.terms, sponsors: app.sponsors.length }, via: app.invited ? 'invitation' : 'application', style });
  if (!r.ok) return r;
  (m.pastApplications ||= []).push({ party: to, week: state.week, status: 'joined' });
  return r;
}
/** Say no to an offer. */
export function declineOffer(state, world) {
  const m = mem(state), app = m.application;
  if (!app || !['accepted', 'conditional', 'refused', 'deferred'].includes(app.status)) return { ok: false, error: 'Nothing to answer.' };
  release(state, 'application');
  if (app.status === 'refused') { m.application = null; return { ok: true, text: 'You put the letter in the drawer. You stay where you are.' }; }
  if (app.status === 'deferred') return { ok: true, text: 'You will wait for their answer.' };
  return withdrawApplication(state, world);
}
/** Mark a decision as read (a deferral or a refusal needs no answer beyond that). */
export function ackApplication(state) { release(state, 'application'); const m = mem(state); if (m.application?.status === 'refused') m.application = null; return { ok: true }; }

// ------------------------------------------------------------------------------------------------ invitations
function inviteInterest(state, world, k) {
  const p = state.player, m = mem(state);
  const dist = distance(p.ideology || {}, state.parties[k].ideology || {});
  const unhappy = statusOf(state) === 'member' && ((p.meters.whip ?? 0) <= -20 || m.heat >= 25) ? 6 : 0;
  return seatWorth(state, world, k) + (p.meters.profile || 0) / 8 - dist * 26 + (statusOf(state) === 'independent' ? 8 : 0) + unhappy - (m.expelledBy?.[k] != null ? 30 : 0) - recordAgainst(state, world, k).attacks * 4 + (m.goodwill?.[k] || 0);
}
/** A party approaches the player (the weekly tick). The invitation is pre-approved by the leader; it is held for the player. */
function tickInvitations(state, world) {
  const m = mem(state), p = state.player, out = [];
  for (const inv of m.invitations) if (inv.status === 'open' && inv.expires < state.week) { inv.status = 'lapsed'; release(state, `invite-${inv.id}`); }
  if (state.flags?.campaign || m.application || m.probation || m.case && !m.case.decided && !m.case.closed) return out;
  if (!(holdsSeat(state) || posOf(state) === 'senator' || (p.meters.profile || 0) >= 45)) return out;
  if (state.parties[cardParty(state)]?.leaderId === p.id) return out;
  if (m.invitations.some((x) => x.status === 'open')) return out;
  const mine = cardParty(state);
  for (const k of partyIds(state, { includeOther: false })) {
    if (k === mine || !leaderNow(state, k) || (state.parties[k].seats || 0) < 2) continue;
    if (m.invitations.some((x) => x.party === k && state.week - x.week < 16)) continue;
    const interest = inviteInterest(state, world, k);
    const rng = rngFor(state, 'invite', k, state.week);
    if (interest < 20 || !rng.chance(clamp(0.05 + (interest - 20) / 120, 0.05, 0.3))) continue;
    const gov = k === (state.government?.party || 'PC');
    const terms = { post: interest >= 30 && caucusPos(state) ? 'critic' : null, nomination: hasHome(state) ? 'current' : null, debts: false };
    const leader = leaderNow(state, k), ln = nameOf(state, world, leader);
    const inv = { id: `${k}_${state.week}`, party: k, week: state.week, expires: state.week + 4, terms, status: 'open', bargained: false, from: leader };
    m.invitations.push(inv);
    if (m.invitations.length > 8) m.invitations.shift();
    const text = `${pk(rng, ['I will be brief, because this call did not happen.', 'You and I have not spoken. Remember that.', 'I am told you are a sensible person in an uncomfortable seat.'])} There is a place for you in the ${partyAdj(state, k)} ${caucusPos(state) ? 'caucus' : 'party'} if you want it${terms.post ? `, and ${gov ? 'a parliamentary secretary\'s post' : 'a critic\'s chair'} with it` : ''}${terms.nomination ? '. I would sign your nomination papers myself, though the riding people may grumble' : ''}. The caucus has been sounded. Think about it for a week or two, and tell nobody.`;
    state.inbox.slips.push({ id: `s_party_invite_${inv.id}`, from: leader, week: state.week, subject: `an invitation from ${ln}`, text, options: ['R-call', 'R-noted'], lapseWeek: inv.expires, kind: 'party', answered: false });
    hold(state, { id: `invite-${inv.id}`, text: `${ln} has invited you to join the ${partyNick(state, k)}.`, href: '#party/invitations' });
    logLive(state, { kind: 'party', private: true, what: `was privately invited by ${ln} to join the ${partyAdj(state, k)} ${caucusPos(state) ? 'caucus' : 'party'}` });
    break; // one approach at a time
  }
  return out;
}
/** Answer an invitation. how: accept | decline | bargain. opts: {style, ask: 'post'|'cabinet'|'debts'|'nomination'} */
export function answerInvitation(state, world, id, how, opts = {}) {
  const m = mem(state), inv = m.invitations.find((x) => x.id === id && x.status === 'open');
  if (!inv) return { ok: false, error: 'That invitation is no longer open.' };
  const k = inv.party, leader = leaderNow(state, k), ln = nameOf(state, world, leader) || 'the leader';
  const mine = cardParty(state);
  if (how === 'decline') {
    inv.status = 'declined'; release(state, `invite-${inv.id}`);
    if (leader) addMemory(state, world, leader, { what: 'was thanked and told no', effect: -2, salience: 2, tags: ['party'] }, { spread: false });
    logLive(state, { kind: 'party', private: true, what: `declined ${ln}'s invitation to join the ${partyNick(state, k)}` });
    return { ok: true, text: `You thank ${ln} and say no. "The door does not close," ${ln.split(' ').slice(-1)[0]} says, and rings off.` };
  }
  if (how === 'bargain') {
    if (inv.bargained) return { ok: false, error: 'You have asked for more once. The offer is what it is: take it or leave it.' };
    inv.bargained = true;
    const rng = rngFor(state, 'bargain', inv.id);
    const interest = inviteInterest(state, world, k);
    // bargaining with another party while sitting in one: it may get back to your own whip
    if (mine && rng.chance(0.22)) noteOffence(state, world, 'talks_other', { text: `was found bargaining with the ${partyNick(state, k)} over a move` });
    const ask = opts.ask || 'post';
    if (interest + rng.int(0, 14) >= 30) {
      if (ask === 'cabinet' && caucusPos(state)) inv.terms.post = 'cabinet'; else if (ask === 'debts') inv.terms.debts = true; else if (ask === 'nomination' && hasHome(state)) inv.terms.nomination = 'current'; else if (caucusPos(state)) inv.terms.post = inv.terms.post || 'critic'; else inv.terms.debts = true;
      return { ok: true, improved: true, text: `${ln} is silent on the line for a moment, then: "Very well." The offer now stands at ${termsWords(state, k, inv.terms)}.` };
    }
    if (interest < 22 && rng.chance(0.4)) { inv.status = 'withdrawn'; release(state, `invite-${inv.id}`); return { ok: true, withdrawn: true, text: `${ln} says the party was offering a home, not holding an auction, and withdraws the invitation.` }; }
    return { ok: true, improved: false, text: `${ln} will not go further. "The offer stands as I made it."` };
  }
  if (how !== 'accept') return { ok: false, error: 'Accept, decline or bargain.' };
  if (state.flags?.campaign) return { ok: false, error: 'Not during a general election.' };
  if (mine && state.parties[mine]?.leaderId === state.player.id) return { ok: false, error: 'A party leader cannot cross to another party. Resign the leadership first.' };
  // pre-approved by the leader; the riding association may still object
  const app = { party: k, terms: inv.terms, sponsors: [], pressed: {}, letter: { q: 0.5, words: 0 }, approach: 'direct', invited: true };
  const A = assess(state, world, app);
  const terms = { ...inv.terms };
  let note = '';
  if (A.riding && A.riding.stance === 'against' && terms.nomination) { terms.nomination = null; note = ` The ${A.riding.riding} association objects: ${reasonsOf(A.riding.factors, 'against', 1)[0] || 'it will not be told whom to nominate'}. ${ln} keeps the invitation open but cannot promise the nomination: you will face the members' vote.`; }
  inv.status = 'accepted'; release(state, `invite-${inv.id}`);
  const r = joinParty(state, world, k, { terms, via: 'invitation', style: opts.style || 'walk' });
  if (!r.ok) return r;
  return { ...r, text: `${r.text}${note}` };
}
const termsWords = (state, k, t) => [t.post ? (k === (state.government?.party || 'PC') ? (t.post === 'cabinet' ? 'a parliamentary secretary\'s post now and cabinet at the next shuffle' : 'a parliamentary secretary\'s post') : 'a critic\'s chair') : null, t.nomination ? 'the leader\'s signature on your nomination' : null, t.debts ? 'help with your campaign debts' : null].filter(Boolean).join(', ') || 'a seat in the caucus and nothing more';

// ------------------------------------------------------------------------------------------------ the weekly step for the player's own case
export function tickDefection(state, world) {
  if (!hasParty(state)) return [];
  const m = mem(state), p = state.player, out = [];
  const app = m.application;
  if (app && ['pending', 'deferred'].includes(app.status)) {
    const mine = cardParty(state);
    // a quiet approach from inside another party can leak, and then it is the old party's business
    if (mine && app.approach !== 'public' && !app.leaked) {
      const gb = app.goBetween ? regard(state, world, app.goBetween) : 0;
      const chance = clamp((app.approach === 'quiet' ? 0.1 : 0.16) + app.pressLog.length * 0.03 + (app.sponsors.length) * 0.025 - (gb >= 30 ? 0.04 : 0), 0.04, 0.4);
      if (rngFor(state, 'app-leak', app.id, state.week).chance(chance)) {
        app.leaked = state.week;
        noteOffence(state, world, 'leaked_application', { text: `was found to have asked to join the ${partyNick(state, app.party)}` });
        tell(state, { id: 'party-leak', title: `${p.name} is said to be in talks with the ${partyNick(state, app.party)}`, outcome: `${p.name} is reported to have asked to join the ${partyAdj(state, app.party)} party`, paras: [`${p.name} has been in private talks about joining the ${partyAdj(state, app.party)} ${caucusPos(state) ? 'caucus' : 'party'}, according to ${pk(rngFor(state, 'leak-src', state.week), ['two members of that caucus', 'a senior party official', 'a member who was asked for an opinion and gave it to the Gallery instead'])}. Neither ${p.name} nor ${nameOf(state, world, leaderNow(state, app.party)) || 'the leader'}'s office would confirm it.`, `The ${partyNick(state, mine)} did not wait for confirmation. Their whip's office said the matter "has been noted", and a note in a whip's file is the first step of a road that ends outside the caucus room.`] });
        out.push(`Word is out that ${p.name} has asked to join the ${partyNick(state, app.party)}.`);
      }
    }
    if (state.week >= app.decisionWeek) {
      const s = decide(state, world);
      if (app.approach === 'public' || app.leaked) out.push(s === 'refused' ? `The ${partyNick(state, app.party)} have refused ${p.name}.` : s === 'deferred' ? `The ${partyNick(state, app.party)} have put off a decision on ${p.name}.` : `The ${partyNick(state, app.party)} will take ${p.name}${s === 'conditional' ? ', on conditions' : ''}.`);
    }
  } else if (app && ['accepted', 'conditional'].includes(app.status) && app.offer && app.offer.expires < state.week) {
    // an offer left unanswered lapses (the party does not wait for ever); the player is told
    app.status = 'lapsed'; m.cooling[app.party] = state.week + 6; (m.pastApplications ||= []).push({ party: app.party, week: state.week, status: 'lapsed' }); m.application = null; release(state, 'application');
  }
  // an understanding served: the door opens (held for the player)
  if (m.probation) {
    const pr = m.probation;
    const broke = recordAgainst(state, world, pr.party).attacks > (pr.attacksAtStart ?? (pr.attacksAtStart = recordAgainst(state, world, pr.party).attacks));
    if (statusOf(state) !== 'independent' || broke) { m.cooling[pr.party] = state.week + 12; m.probation = null; release(state, 'probation'); }
    else if (state.week >= pr.until && !pr.ready) {
      pr.ready = state.week;
      m.application = { id: `app_${pr.party}_${state.week}`, party: pr.party, from: IND, approach: 'direct', goBetween: null, sponsors: [], declined: [], terms: pr.terms, letter: { text: '', q: 0.5, words: 0, notes: [] }, openedWeek: state.week, decisionWeek: state.week, pressed: {}, pressLog: [], status: pr.conditions.length ? 'conditional' : 'accepted', decidedWeek: state.week, reasons: ['you kept the understanding'], conditions: pr.conditions, who: { leader: 'for', caucus: 'for', riding: null }, offer: { terms: pr.terms, conditions: pr.conditions, expires: state.week + 6 }, deferred: 1 };
      m.probation = null;
      hold(state, { id: 'application', text: `The ${partyNick(state, pr.party)} are ready for you: the understanding is served.`, href: '#party/application' });
    }
  }
  // the new party's members at home choose their candidate: a member who crossed without a guarantee faces them
  const nv = m.nominationVote;
  if (nv && !nv.result && state.week >= nv.week && statusOf(state) === 'member' && p.party === nv.party && hasHome(state)) {
    const r = world.ridingById[p.ridingId];
    let rival = null; try { rival = candName(state, world, p.ridingId, nv.party); } catch { rival = null; }
    if (!rival || /candidate$/.test(rival)) rival = 'a past president of the association';
    const rng = rngFor(state, 'new-nomination', nv.party, nv.week);
    const support = 0.3 + (p.meters.local - 50) / 160 + ((p.association?.health || 40) - 40) / 200 + (p.meters.partyBase || 0) / 300 + rng.normal(0, 0.06);
    const members = 260 + rng.int(0, 240);
    const mine = Math.round(members * clamp(support + 0.2, 0.2, 0.85)), theirs = members - mine;
    const won = mine > theirs;
    nv.result = { week: state.week, won, mine, theirs, rival };
    const ln = nameOf(state, world, leaderNow(state, nv.party)) || 'the leader';
    if (won) { applyDelta(state, { path: 'local', amount: 2, reason: 'Chosen by the new party\'s members at home', kind: 'event' }); if (p.association) setBar(state, 'association', clamp((p.association.health || 40) + 10, 0, 100), 'Chosen by the new party\'s members at home', 'event'); }
    else { if (p.association) setBar(state, 'association', clamp((p.association.health || 40) - 15, 0, 100), 'The leader overrode the riding to keep you', 'event'); applyDelta(state, { path: 'caucus', amount: -3, reason: 'The leader overrode the riding to keep you', kind: 'event' }); applyDelta(state, { path: 'leader.loyalty', amount: -4, reason: 'Needed the leader\'s signature', kind: 'event' }); }
    tell(state, { id: 'party-nomination', title: won ? `${p.name} wins the ${partyAdj(state, nv.party)} nomination in ${r.name}` : `${r.name} ${partyNick(state, nv.party)} vote against ${p.name}; the leader signs anyway`, outcome: won ? `${p.name} was chosen as the ${partyAdj(state, nv.party)} candidate in ${r.name}, ${mine} votes to ${theirs}` : `The ${partyAdj(state, nv.party)} association in ${r.name} voted ${theirs} to ${mine} for ${rival} over ${p.name}; ${ln} will sign the member's papers regardless`, paras: [
      won ? `The members of the ${partyAdj(state, nv.party)} association in ${r.name} met this week to decide whether the member who crossed the floor to them would carry their colours at the next election. ${p.name} won, ${mine} votes to ${theirs}, over ${rival}.` : `The ${partyAdj(state, nv.party)} association in ${r.name} was asked to nominate the member who crossed the floor to it, and declined: ${theirs} votes for ${rival}, ${mine} for ${p.name}.`,
      won ? 'The newcomer is now the party\'s candidate by the members\' choice and not only the leader\'s, which in a riding association is the only kind that counts.' : `${ln} let it be known that the leader's signature goes on the nomination papers, and that it will go on ${p.name}'s. The association's executive is said to be considering its position; the caucus noticed who needed rescuing.`,
    ] });
    logLive(state, { kind: 'party', won, what: `${won ? 'won' : 'lost'} the ${partyAdj(state, nv.party)} association's nomination vote in ${r.name}, ${won ? mine : theirs} to ${won ? theirs : mine}`, how: won ? null : `${ln} will sign the nomination papers over the association's head.` });
    out.push(won ? `${p.name} wins the ${partyAdj(state, nv.party)} nomination in ${r.name}.` : `The ${partyAdj(state, nv.party)} association in ${r.name} votes against ${p.name}.`);
  }
  out.push(...tickInvitations(state, world));
  courting(state, world);
  return out;
}

// ------------------------------------------------------------------------------------------------ courted when the count is tight
/** Both sides come for a free vote when a confidence vote is near and close (set up when asked for; idempotent). */
export function courting(state, world) {
  if (!hasParty(state)) return null;
  const m = mem(state), p = state.player;
  const v = (state.house?.pendingVotes || []).find((x) => x.confidence);
  if (!v || !['independent', 'suspended'].includes(statusOf(state)) || posOf(state) !== 'mp' || !holdsSeat(state)) { if (m.courting && (!v || m.courting.voteId !== v?.id)) m.courting = null; return m.courting; }
  if (m.courting?.voteId === v.id) return m.courting;
  const C = confidenceMargin(state, world);
  if (Math.abs(C.margin) > 6) { m.courting = null; return null; }
  const gov = C.gov, opp = partyIds(state, { includeOther: false }).filter((k) => k !== gov).sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0))[0];
  const r = p.ridingDeferred ? null : world.ridingById[p.ridingId];
  const rng = rngFor(state, 'courting', v.id);
  const proj = pk(rng, ['the federal wharf', 'the post office that was to close', 'the armoury roof', 'the grain elevator spur line', 'the airport runway', 'the manpower centre']);
  const govVote = v.sponsor === 'opposition' ? 'nay' : 'yea', oppVote = govVote === 'yea' ? 'nay' : 'yea';
  m.courting = { voteId: v.id, week: state.week, motion: v.motion, margin: C.margin, taken: null, offers: [
    { side: 'government', party: gov, from: leaderNow(state, gov), vote: govVote, reward: 'project', text: `${nameOf(state, world, leaderNow(state, gov)) || 'The Prime Minister'}'s office telephones twice in one afternoon. If you vote with the government, ${r ? `${proj} in ${r.name}` : 'a file you care about'} finds its money in the supplementary estimates, and a place is kept warm for you. Nothing will be written down.` },
    { side: 'opposition', party: opp, from: leaderNow(state, opp), vote: oppVote, reward: 'goodwill', text: `${nameOf(state, world, leaderNow(state, opp)) || 'The Leader of the Opposition'} stops you in the lobby. Vote to bring them down, and when the writ drops the ${partyNick(state, opp)} run nobody serious against you${r ? ` in ${r.name}` : ''}; and if you ever want a caucus again, theirs will remember.` },
  ] };
  hold(state, { id: 'courting', text: 'Both sides want your vote on the confidence motion.', href: '#party/vote' });
  logLive(state, { kind: 'party', private: true, what: `is being courted by both the government and the opposition for a free vote on ${truncWords(v.motion, 14)}`, how: `By the whips' count the vote stands within ${num(Math.abs(C.margin))}.` });
  return m.courting;
}
/** Take one side's offer (binding your vote), or refuse both. side: government | opposition | none */
export function answerCourting(state, world, side) {
  const m = mem(state), c = m.courting;
  if (!c) return { ok: false, error: 'Nobody is asking for your vote this week.' };
  const v = state.house.pendingVotes.find((x) => x.id === c.voteId);
  if (!v) return { ok: false, error: 'That vote has been held.' };
  release(state, 'courting');
  if (side === 'none') { c.taken = 'none'; return { ok: true, text: 'You tell both of them the same thing: your vote is not for sale and they will learn it when the bells stop. Both believe you are bargaining with the other.' }; }
  const o = c.offers.find((x) => x.side === side);
  if (!o) return { ok: false, error: 'Government, opposition or neither.' };
  c.taken = side; v.playerVote = o.vote;
  if (o.from) addMemory(state, world, o.from, { what: 'was promised your vote on confidence', effect: 8, salience: 4, tags: ['party', 'deal'] }, { spread: false });
  logLive(state, { kind: 'party', private: true, what: `promised the ${side} a free vote on the confidence motion in exchange for ${o.reward === 'project' ? 'a project for the riding' : 'a clear run at the next election'}` });
  return { ok: true, vote: o.vote, text: `Done, on a handshake. You will vote ${o.vote === 'yea' ? 'Yea' : 'Nay'}. ${o.reward === 'project' ? 'The project will be in the estimates if you keep your word.' : 'They will remember, if you keep your word.'} You can still change your vote before the bells; they will remember that too.` };
}
/** After a confidence vote: was the free vote decisive, and was a promise kept? (house.js reports the result.) */
export function afterConfidence(state, world, { voteId, mine, yeas, nays, survived }) {
  if (!hasParty(state)) return null;
  const m = mem(state), p = state.player, c = m.courting?.voteId === voteId ? m.courting : null;
  const free = ['independent', 'suspended'].includes(statusOf(state));
  let out = null;
  if (c && c.taken && c.taken !== 'none') {
    const o = c.offers.find((x) => x.side === c.taken);
    if (mine === o.vote) {
      if (o.reward === 'project') { applyDelta(state, { path: 'local', amount: 5, reason: 'Your vote brought a federal project home', kind: 'event' }); (m.goodwill ||= {})[o.party] = (m.goodwill[o.party] || 0) + 6; }
      else { (m.goodwill ||= {})[o.party] = (m.goodwill[o.party] || 0) + 10; m.campaign = { pts: (m.campaign?.pts || 0) + 3 }; }
      c.kept = true; m.courtedKept = state.week;
    } else { if (o.from) addMemory(state, world, o.from, { what: 'was promised your vote and did not get it', effect: -30, salience: 5, tags: ['party', 'deal'], public: true }); applyDelta(state, { path: 'press', amount: -3, reason: 'Broke a promise on a confidence vote', kind: 'event' }); c.kept = false; (p.tags ||= []); }
  }
  if (free && ['yea', 'nay'].includes(mine)) {
    const margin = Math.abs(yeas - nays);
    const withGov = (mine === 'nay') === true; // confidence motions are moved by the opposition: nay keeps the government
    // had this one member voted the other way, would the result have been different? (a tie keeps the government)
    const decisive = survived ? withGov && margin <= 1 : !withGov && margin <= 2;
    if (decisive) {
      m.decided = state.week;
      applyDelta(state, { path: 'profile', amount: 10, reason: survived ? 'The vote that saved the government' : 'The vote that brought the government down', kind: 'event', noCurve: true });
      tell(state, { id: 'party-decisive', title: survived ? `One independent vote saves the government: ${p.name}'s` : `One independent vote brings the government down: ${p.name}'s`, outcome: `${p.name}, the independent, cast the vote that ${survived ? 'saved' : 'defeated'} the government, ${yeas} to ${nays}`, paras: [`The government ${survived ? 'survived' : 'fell'} by ${margin === 0 ? 'the Speaker\'s casting vote' : margin === 1 ? 'a single vote' : 'two votes'} this week, ${yeas} to ${nays}, and the vote that decided it belonged to no party. ${p.name}, who sits as an independent, rose with the ${survived ? 'Nays' : 'Yeas'} when the row was called, to a noise from both sides that Hansard records as "Some hon. Members: Oh, oh!"`, c?.kept ? `What was promised for it, nobody will say. Both sides had been seen at the member's desk all week.` : `Both whips had been at the member's desk all week. ${p.name} said afterwards that nothing had been asked for and nothing given.`, survived ? 'The government lives, and owes its life to a member it cannot whip.' : 'The country goes to the polls because one member, answerable to nobody, stood up.'] });
      m.cartoon = { week: state.week, scene: 'seesaw', cast: [p.id, state.government?.pm].filter(Boolean), label: 'one vote', caption: survived ? `Parliament discovers that one independent weighs exactly as much as a government.` : `It turns out the whole thing was resting on ${p.name}.` };
      logLive(state, { kind: 'party', won: true, what: `cast the deciding free vote: the government ${survived ? 'survived' : 'was defeated'} ${yeas} to ${nays}` });
      out = { decisive: true, survived };
    }
  }
  if (c) m.courting = null;
  release(state, 'courting');
  return out;
}

// ------------------------------------------------------------------------------------------------ NPCs move by the same process
const npcSetParty = (state, id, to) => { if (state.generated?.[id]) state.generated[id].party = to; else dyn(state, id).party = to; };
/** How a party's leader, caucus and riding would take an NPC applicant (0–100). */
function npcAppScore(state, world, x) {
  const n = card(state, world, x.npc), P = state.parties[x.to];
  const dist = distance(n?.ideology || {}, P.ideology || {});
  const A = arithmetic(state);
  const worth = x.to === A.gov ? (A.minority ? 22 : 8) : A.minority ? 14 : 8;
  return clamp(40 + worth + (n?.stats?.profile || 30) / 4 - dist * 45, 0, 100);
}
/**
 * Each quarter a restless member may go: at once to the independents' corner, or by applying to another party,
 * which answers some weeks later. Replaces the old instant crossing. A party the player leads never answers by
 * itself: the application waits for the player.
 */
export function npcMoves(state, world) {
  const m = mem(state), out = [];
  // decisions due
  for (const x of m.npcApps.filter((y) => y.status === 'pending' && y.decideWeek <= state.week)) {
    if (!isActive(state, world, x.npc) || !Object.values(state.ridings).some((r) => r.mp === x.npc) || !state.parties[x.to] || ['defunct', 'merged'].includes(state.parties[x.to].status)) { x.status = 'void'; continue; }
    const name = nameOf(state, world, x.npc);
    if (state.parties[x.to].leaderId === state.player.id && statusOf(state) === 'member') {
      if (!x.held) { x.held = state.week; hold(state, { id: `npc-app-${x.id}`, text: `${name} has applied to join your caucus: the decision is yours.`, href: '#party/applicants' }); }
      continue; // never decided in the leader's absence
    }
    const rng = rngFor(state, 'npc-app', x.id);
    const score = npcAppScore(state, world, x) + rng.normal(0, 8);
    if (score >= 52) out.push(admitNpc(state, world, x, { conditions: false }));
    else {
      x.status = 'refused'; x.decidedWeek = state.week;
      const P0 = state.parties[x.from];
      if (P0 && x.from !== IND) P0.cohesion = clamp((P0.cohesion ?? 64) - 1, 0, 100);
      const text = `The ${partyNick(state, x.to)} have refused ${name}, who had asked to join them${x.from !== IND && partyOf(state, world, x.npc) === x.from ? ` and remains, uncomfortably, a ${partyNick(state, x.from).replace(/s$/, '')}` : ' and remains an independent'}.`;
      state.log.push({ week: state.week, type: 'npc_refused', id: x.npc, to: x.to });
      out.push({ text, id: x.npc, from: x.from, to: x.to, kind: 'refused' });
    }
  }
  if (m.npcApps.length > 24) m.npcApps = m.npcApps.filter((x) => x.status === 'pending').concat(m.npcApps.filter((x) => x.status !== 'pending').slice(-10));
  if (quarterOf(state.week) === quarterOf(state.week - 1) || state.flags.campaign) return out;
  const rng = rngFor(state, 'defections', state.week);
  for (const k of partyIds(state, { includeOther: false })) {
    const party = state.parties[k];
    const chance = 0.04 + Math.max(0, (party.discontent || 0) - 40) / 200 + Math.max(0, 60 - (party.cohesion ?? 70)) / 200;
    if (!rng.chance(chance)) continue;
    const mps = Object.entries(state.ridings).filter(([, r]) => r.mp && r.mp !== state.player.id && partyOf(state, world, r.mp) === k && r.mp !== party.leaderId && isActive(state, world, r.mp) && !m.npcApps.some((x) => x.npc === r.mp && x.status === 'pending'));
    if (!mps.length) continue;
    const [, r] = rng.pick(mps);
    const name = nameOf(state, world, r.mp);
    const targets = partyIds(state, { includeOther: false }).filter((x) => x !== k && state.parties[x].status === 'active' && leaderNow(state, x));
    if (targets.length && rng.chance(0.7)) {
      const to = rng.pick(targets);
      const pub = rng.chance(0.55);
      const x = { id: `${r.mp}_${state.week}`, npc: r.mp, from: k, to, week: state.week, decideWeek: state.week + rng.int(2, 4), status: 'pending', public: pub };
      m.npcApps.push(x);
      state.log.push({ week: state.week, type: 'npc_applied', id: r.mp, from: k, to });
      if (pub) {
        // an open application is a breach the old party acts on: the member is put out, and waits as an independent
        npcSetParty(state, r.mp, IND);
        const ar = refreshArithmetic(state, world);
        out.push({ text: `${name} has asked in public to join the ${partyNick(state, to)}; the ${partyAdj(state, k)} caucus expelled the member the same day, and ${name.split(' ')[0]} sits as an independent until the ${partyNick(state, to)} answer. ${arithmeticLine(state, world, ar.before)}`, id: r.mp, from: k, to, kind: 'applied' });
      } else out.push({ text: `${name}, a ${partyNick(state, k).replace(/s$/, '')}, is said to have asked the ${partyNick(state, to)} for a seat in their caucus. Nobody will confirm it; nobody denies it.`, id: r.mp, from: k, to, kind: 'applied' });
    } else {
      npcSetParty(state, r.mp, IND);
      const ar = refreshArithmetic(state, world);
      const text = `${name} leaves the ${partyAdj(state, k)} caucus to sit as an independent. ${arithmeticLine(state, world, ar.before)}`;
      state.log.push({ week: state.week, type: 'npc_crossed', id: r.mp, from: k, to: IND });
      out.push({ text, id: r.mp, from: k, to: IND, kind: 'left' });
    }
  }
  return out;
}
function admitNpc(state, world, x, { conditions = false, by = null } = {}) {
  const name = nameOf(state, world, x.npc);
  x.status = conditions ? 'conditional' : 'accepted'; x.decidedWeek = state.week;
  if (conditions) { x.joinWeek = state.week + 6; if (partyOf(state, world, x.npc) !== IND) npcSetParty(state, x.npc, IND); }
  else npcSetParty(state, x.npc, x.to);
  const ar = refreshArithmetic(state, world);
  const line = arithmeticLine(state, world, ar.before);
  const P0 = state.parties[x.from];
  if (P0 && x.from !== IND) { P0.cohesion = clamp((P0.cohesion ?? 64) - 2, 0, 100); P0.leaderSecurity = clamp((P0.leaderSecurity ?? 70) - 2, 0, 100); }
  state.log.push({ week: state.week, type: 'npc_crossed', id: x.npc, from: x.from, to: conditions ? IND : x.to, by });
  const text = conditions ? `The ${partyNick(state, x.to)} will take ${name}, but not yet: the member is to sit as an independent for six weeks first. ${line}` : `${name} is welcomed into the ${partyAdj(state, x.to)} caucus${x.from !== IND ? `, crossing from the ${partyNick(state, x.from)}` : ''}. ${line}`;
  return { text, id: x.npc, from: x.from, to: x.to, kind: conditions ? 'conditional' : 'welcomed' };
}
/** Members on probation take their seats when the time is served (weekly). */
export function npcProbations(state, world) {
  const m = mem(state), out = [];
  for (const x of m.npcApps.filter((y) => y.status === 'conditional' && y.joinWeek <= state.week)) {
    if (!isActive(state, world, x.npc) || partyOf(state, world, x.npc) !== IND) { x.status = 'void'; continue; }
    npcSetParty(state, x.npc, x.to); x.status = 'accepted';
    const ar = refreshArithmetic(state, world);
    out.push({ text: `${nameOf(state, world, x.npc)} takes a seat in the ${partyAdj(state, x.to)} caucus, the six weeks served. ${arithmeticLine(state, world, ar.before)}`, id: x.npc, to: x.to, kind: 'welcomed' });
  }
  return out;
}
/** The applicants waiting on a leader who is the player. */
export function applicantsView(state, world) {
  const p = state.player;
  if (!hasParty(state) || statusOf(state) !== 'member' || state.parties[p.party]?.leaderId !== p.id) return null;
  const m = mem(state), A = arithmetic(state);
  return {
    party: p.party, partyName: partyAdj(state, p.party),
    waiting: m.npcApps.filter((x) => x.to === p.party && x.status === 'pending' && x.held).map((x) => {
      const n = card(state, world, x.npc), rid = Object.keys(state.ridings).find((k) => state.ridings[k].mp === x.npc);
      const sc = npcAppScore(state, world, x);
      const dist = distance(n?.ideology || {}, state.parties[p.party].ideology || {});
      let rival = null; try { rival = candName(state, world, rid, p.party); } catch { rival = null; }
      return { id: x.id, npc: x.npc, name: nameOf(state, world, x.npc), from: x.from, fromName: x.from === IND ? 'an independent' : `a ${partyNick(state, x.from).replace(/s$/, '')}`, riding: world.ridingById[rid]?.name || null, since: x.week,
        weighs: [
          p.party === A.gov ? (A.minority ? `One more seat: you would have ${A.govSeats + 1} of the ${A.majority} you need.` : `One more seat on a majority of ${A.govSeats}.`) : `One more seat: ${A.seats[p.party] + 1} for you${x.from === A.gov ? `, and one fewer for the government (${A.govSeats - (partyOf(state, world, x.npc) === A.gov ? 1 : 0)})` : ''}.`,
          dist > 0.45 ? 'Your caucus will say the member does not think like one of you.' : 'The member is close to your line on most things.',
          rival && !/candidate$/.test(rival) ? `In ${world.ridingById[rid]?.name || 'the riding'} your association already has ${rival}, who expected the nomination and will fight for it.` : 'Your riding association there has nobody it would rather have.',
          sc >= 60 ? 'Your whip says take the member.' : sc >= 45 ? 'Your whip can see it either way.' : 'Your whip advises against.',
        ], advice: sc };
    }),
    options: [{ id: 'accept', label: 'Welcome the member', preview: 'The seat is yours at once. The caucus and the riding association will have their say afterwards.' }, { id: 'conditions', label: 'Accept on conditions', preview: 'Six weeks as an independent first. Easier on your caucus; the seat comes later, if the member waits.' }, { id: 'refuse', label: 'Refuse', preview: 'The member stays outside. Your caucus keeps its places; the other side keeps the story.' }],
  };
}
/** The player, as leader, decides on an NPC applicant. decision: accept | conditions | refuse */
export function decideNpcApp(state, world, id, decision) {
  const m = mem(state), p = state.player, x = m.npcApps.find((y) => y.id === id && y.status === 'pending');
  if (!x || x.to !== p.party || state.parties[p.party]?.leaderId !== p.id) return { ok: false, error: 'Not yours to decide.' };
  if (!['accept', 'conditions', 'refuse'].includes(decision)) return { ok: false, error: 'Accept, set conditions or refuse.' };
  release(state, `npc-app-${x.id}`);
  const name = nameOf(state, world, x.npc), P = state.parties[p.party];
  const sc = npcAppScore(state, world, x);
  const rid = Object.keys(state.ridings).find((k) => state.ridings[k].mp === x.npc);
  const fx = [];
  const d = (path, amount, why) => { const a = applyDelta(state, { path, amount, reason: why, kind: 'event' }); if (a) fx.push({ path, amount: round(a, 1) }); };
  let text;
  if (decision === 'refuse') {
    x.status = 'refused'; x.decidedWeek = state.week;
    addMemory(state, world, x.npc, { what: 'was refused a place in your caucus', effect: -18, salience: 4, tags: ['party'] }, { spread: false });
    P.cohesion = clamp((P.cohesion ?? 64) + (sc < 50 ? 2 : -1), 0, 100);
    text = `You say no. ${name} stays ${x.from === IND || partyOf(state, world, x.npc) === IND ? 'an independent' : `a ${partyNick(state, x.from).replace(/s$/, '')}`}. ${sc >= 55 ? 'Your whip wonders aloud, once, what a seat is worth these days.' : 'Your caucus is content: nobody had wanted to move over.'}`;
    tell(state, { id: `npc-refused-${x.npc}`, title: `${p.name} turns ${name} away`, outcome: `${p.name} has refused ${name}'s request to join the ${partyAdj(state, p.party)} caucus`, paras: [`${name}'s request to join the ${partyAdj(state, p.party)} caucus was refused this week by the leader, ${p.name}, in person.`, sc >= 55 ? 'Some in the caucus think a seat was turned away on a point of pride.' : 'The caucus had not been eager, and the riding association less so.'] });
  } else {
    const r = admitNpc(state, world, x, { conditions: decision === 'conditions', by: 'player' });
    addMemory(state, world, x.npc, { what: decision === 'conditions' ? 'was taken into your caucus, after a wait' : 'was welcomed into your caucus', effect: decision === 'conditions' ? 10 : 20, salience: 4, tags: ['party'] }, { spread: false });
    const grumble = sc < 50 ? (decision === 'conditions' ? -1 : -3) : 1;
    P.cohesion = clamp((P.cohesion ?? 64) + grumble, 0, 100);
    d('caucus', grumble >= 0 ? 1 : grumble, grumble >= 0 ? 'A seat gained for the caucus' : 'Took in a member the caucus did not want');
    d('profile', 1.5, 'Landed a defector');
    const L0 = x.from !== IND ? leaderNow(state, x.from) : null;
    if (L0) addMemory(state, world, L0, { what: `lost ${name} to your caucus`, effect: -12, salience: 4, tags: ['party'] }, { spread: false });
    text = `${r.text} ${grumble < 0 ? `Your caucus is not pleased, and the ${world.ridingById[rid]?.name || 'riding'} association wants to know who nominates whom.` : 'Your caucus thumps its desks.'}`;
    tell(state, { id: `npc-admitted-${x.npc}`, title: decision === 'conditions' ? `${p.name} will take ${name}, after a wait` : `${name} joins the ${partyNick(state, p.party)}`, outcome: r.text, paras: [r.text, `${p.name} made the decision personally. ${grumble < 0 ? 'Not every member of the caucus applauded it.' : 'The caucus is said to be delighted.'}`] });
  }
  logLive(state, { kind: 'party', what: `${decision === 'refuse' ? 'refused' : decision === 'conditions' ? 'accepted on conditions' : 'welcomed'} ${name}, who had applied to join the caucus, as leader` });
  return { ok: true, text, effects: fx };
}

// ------------------------------------------------------------------------------------------------ what the player sees
export function applicationView(state, world) {
  if (!hasParty(state)) return null;
  const m = mem(state), app = m.application;
  if (!app) return m.probation ? { status: 'probation', party: m.probation.party, partyName: partyAdj(state, m.probation.party), weeksLeft: Math.max(0, m.probation.until - state.week), terms: termsWords(state, m.probation.party, m.probation.terms) } : null;
  const to = app.party;
  const open = ['pending', 'deferred'].includes(app.status);
  const A = assess(state, world, app);
  const word = { for: 'for you', leaning: 'undecided, leaning your way', against: 'against you' };
  return {
    status: app.status, party: to, partyName: partyAdj(state, to), nick: partyNick(state, to), approach: app.approach, approachLabel: APPROACH[app.approach].label, goBetween: app.goBetween ? nameOf(state, world, app.goBetween) : null,
    sponsors: app.sponsors.map((id) => nameOf(state, world, id)), terms: termsWords(state, to, app.terms), termsRaw: app.terms, letter: app.letter, leaked: app.leaked, openedWeek: app.openedWeek,
    decisionWeek: app.decisionWeek, weeksLeft: Math.max(0, app.decisionWeek - state.week), deferred: !!app.deferred,
    deciders: open ? [
      { who: A.leader.name, role: 'the leader', stance: word[A.leader.stance], for: reasonsOf(A.leader.factors, 'for', 3), against: reasonsOf(A.leader.factors, 'against', 3) },
      { who: `the ${partyAdj(state, to)} caucus`, role: 'the caucus', stance: word[A.caucus.stance], for: reasonsOf(A.caucus.factors, 'for', 2), against: reasonsOf(A.caucus.factors, 'against', 2), voices: A.caucus.voices },
      ...(A.riding ? [{ who: A.riding.president, role: 'the riding association', stance: word[A.riding.stance], for: reasonsOf(A.riding.factors, 'for', 2), against: reasonsOf(A.riding.factors, 'against', 2), rival: A.riding.rival }] : []),
    ] : [],
    help: open ? wouldHelp(state, world, app, A) : [],
    actions: open ? Object.entries(PRESS).filter(([id]) => id !== 'riding' || A.riding).map(([id, a]) => ({ id, ...a, done: app.pressLog.some((x) => x.week === state.week && x.act === id), spent: id !== 'letter' && (app.pressed[id] || 0) >= 2 })) : [],
    log: app.pressLog.slice(-5).reverse(),
    reasons: app.reasons || [], conditions: (app.conditions || []).map((c) => ({ text: c.text, why: c.why })), who: app.who || null,
    offer: app.offer ? { terms: termsWords(state, to, app.offer.terms), conditions: app.offer.conditions.map((c) => c.text), weeksLeft: Math.max(0, app.offer.expires - state.week), probation: app.offer.conditions.some((c) => c.id === 'probation') } : null,
    coolingWeeks: app.coolingUntil ? Math.max(0, app.coolingUntil - state.week) : null,
    arithmetic: holdsSeat(state) ? hypothetical(state, cardParty(state), to) : null,
    styles: [{ id: 'walk', label: 'Walk across the floor before Question Period', preview: 'The whole House watches. The picture of the session.' }, { id: 'press', label: 'A press conference with the leader first', preview: 'Your reasons in your own words, on every newscast.' }, { id: 'riding', label: 'Tell the riding first', preview: 'A meeting at home before Ottawa hears. Softens the blow where it matters most.' }, { id: 'letter', label: 'A letter to the Speaker, no ceremony', preview: 'Quiet. Less of a story, and less of a moment.' }],
  };
}
export function invitationsView(state, world) {
  if (!hasParty(state)) return [];
  return mem(state).invitations.filter((x) => x.status === 'open').map((x) => ({ id: x.id, party: x.party, partyName: partyAdj(state, x.party), from: nameOf(state, world, x.from) || 'the leader', fromId: x.from, terms: termsWords(state, x.party, x.terms), weeksLeft: Math.max(0, x.expires - state.week), bargained: x.bargained, arithmetic: holdsSeat(state) ? hypothetical(state, cardParty(state), x.party) : null,
    asks: [caucusPos(state) ? { id: 'post', label: 'A front-bench post' } : null, caucusPos(state) ? { id: 'cabinet', label: 'A cabinet promise' } : null, { id: 'debts', label: 'Help with debts' }, hasHome(state) ? { id: 'nomination', label: 'The nomination' } : null].filter(Boolean) }));
}
export { APPROACH as APPROACHES, PRESS as PRESS_ACTS };
void caucusOf;
