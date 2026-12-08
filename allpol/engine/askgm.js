// Ask the GM (owner feedback 7 Dec; gap A4): the player puts a question to the game master's desk about their own
// game. Online, the live game master answers it (kind `gm_answer`: gmreq.js builds the context from the state of the
// player's game, the server prompt is functions/allpol/api/_lib/prompts/kinds/gm_answer.js). This file is the desk's
// own answer: it answers THIS question from the rules and from the state of the player's own game. It is the
// fallback when the GM is away or the weekly allowance of live answers is used up, and it rides along in the live
// request as the rulebook's notes, so the live answer never contradicts how the game actually works.
import { institutionLines } from './institutions.js';
import { situation, deskAdvice } from './copydesk.js';
import { liveStatus } from './live.js';
import { liveRecord, liveSentence } from './liverecord.js';
import { partyLines } from './party.js';
import { sitsOutside } from './parties.js';
import { recordAnswers } from './recordplay.js';

const FAQ = [
  [/hour|time|budget|plan/i, 'Your week has about a hundred waking hours and nothing is booked for you. Caucus and House duty are invitations: say yes or send regrets in My Office, then plan the rest. Posting judged writing books the hours its activity takes; talking costs a little per call or meeting.'],
  [/judg|grade|score|band|rubric/i, 'The game master grades your writing on six dimensions (clarity, message, relevance, persuasion, fit to the audience, authenticity), with weights that depend on the form. Code turns the grade into a band (Triumph, Success, Muddle, Flop, Backfire) and the effects. Offline, your aide reads it at half strength.'],
  [/qp|question period|slot/i, 'The whip hands out Question Period slots. When you have one, the Question Period board shows it and you can post your question and a supplementary. The minister answers; the heckle meter shows how the House took it.'],
  [/vote|division|confidence|whip/i, 'Votes to come are under Recorded Divisions and in the Whip\'s office. The line is shown on each. Breaking it costs you with the whip and the leader; on a confidence vote, a lot.'],
  [/regard|relationship|friend|enemy/i, 'Regard is shown as a word (Enemy to Ally), never a number. It moves when you keep or break promises, help or hurt people, and through conversations.'],
  [/poll|gallup|average/i, 'The polls are simulated by the game from the true state of opinion, each pollster\'s lean and sampling noise. The average is the game\'s own chrome, not something people in 1979 talked about.'],
  [/real|history|true|fact/i, 'Real people of 1979 appear in their public roles. Words the game gives them are invented, and nobody real is ever given misconduct they did not commit.'],
  [/live|scene|watch|gallery|turn in the house|stand-in|without a seat|seatless/i, 'Live scenes are under "On now": Question Period exchange by exchange with your own turn in it, a leadership race week by week, the campaign trail and the leaders\' debate, a nomination meeting, election night. A member asks or answers on the floor; a visitor watches and acts afterwards; a party leader without a seat directs the day from the gallery through a stand-in, and can ask a colleague in a safe seat to step aside for a by-election. What you do there is on the record: the press, your colleagues and the game master all refer to it.'],
  [/independent|cross(ing)? the floor|defect|expel|expuls|kicked out|booted|suspen|hearing|leave (my|the) party|(in|out of) (my|the) (party|caucus)|back in(to)? (the )?caucus|join (the|a|another)|change part|switch part|appl(y|ication)|invitation/i, 'Party membership has three states: member, suspended from caucus, and independent. You can leave your party and sit as an independent at once, from the Party page (My Office, or Career); the page lists the real consequences before you confirm. A party puts a member out only after a private warning, a formal warning and a hearing you can speak at, and only for what the member did: votes against the whip, attacks on the leader, dealings with another party, a scandal. Joining a party is never instant: you apply, its leader, caucus and riding association decide over a few weeks, and you can press your case while they do.'],
  [/fast|skip|recess|throne/i, 'During the summer recess you can fast-forward up to four quiet weeks at a time from the week\'s wrap-up. It stops when something happens that needs you.'],
];
const NICKS = { PC: 'Progressive Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Social Credit' };
const METER_READ = [
  [/whip/i, 'whip', 'the whip', ['The whip barely knows you. Take the next House duty offered and say in advance how you will vote.', 'The whip thinks of you as reliable but not yet useful. A favour done without being asked would change that.', 'The whip trusts you. That is worth a good Question Period slot; ask for one.']],
  [/riding|constituen|local|home/i, 'local', 'your riding', ['The riding has started to wonder where you are. Clear the constituency requests and hold one public event at home.', 'The riding is content. One piece in the weekly with a local name in the first line keeps it that way.', 'The riding is solidly with you. You can afford a week on the national stage.']],
  [/press|gallery|report|media|paper/i, 'press', 'the Gallery', ['The Gallery does not know your name yet. A short release with one figure and one quotable sentence is how that starts.', 'Reporters will take your call. Give one of them something first, and alone.', 'You are good copy. Use it sparingly; the Gallery tires of people it sees too often.']],
  [/caucus|colleague/i, 'caucus', 'your caucus', ['Caucus has not made up its mind about you. Speak once on Wednesday, briefly, on a file you know.', 'Caucus listens when you speak. Pick the moment.', 'You carry weight in caucus. That is when leaders start watching you, kindly or otherwise.']],
  [/stress|tired|rest|burn/i, 'stress', 'your own state', ['You are rested. This is the week to take on something large.', 'You are carrying a normal load. Keep a few hours empty.', 'You are running hot. Tired people write badly; leave a block of hours empty next turn.']],
];
/** The desk's answer to a question on the GM board: it answers THIS question, from the rules and from the state of the player's own game. */
export function deskAnswer(state, world, q) {
  const s = state, w = world;
  const text = String(q || '').replace(/\s+/g, ' ').trim();
  const asked = (text.split(/(?<=[.!?])\s+/).filter((x) => /\?$/.test(x)).pop() || text).replace(/\?$/, '');
  const out = [`You asked: "${asked.split(' ').slice(0, 28).join(' ')}${asked.split(' ').length > 28 ? '…' : ''}?"`];
  let S2 = null; try { S2 = situation(s, w); } catch { S2 = null; }
  const m = s.player.meters || {};
  // 1. a person named in the question
  const named = Object.values(w?.npcs || {}).filter((n) => n?.name && n.name.split(' ').length >= 2 && new RegExp(`\\b${n.name.split(' ').slice(-1)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text) && new RegExp(n.name.split(' ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(text)).slice(0, 1)[0];
  if (named) out.push(`${named.name} is ${named.role ? named.role : 'a figure in this Parliament'}${named.party && NICKS[named.party] ? ` (${NICKS[named.party]})` : ''}${named.ridingName ? `, sitting for ${named.ridingName}` : ''}. You can open a private conversation from their profile; what they tell you depends on their regard for you and on what you have done for them lately.`);
  // 2. the state of this game, where the question touches it
  if (S2 && /seat|standing|majorit|minorit|confidence|fall|defeat|survive/i.test(text)) out.push(`As things stand: ${Object.entries(S2.seats || {}).filter(([, n]) => n > 0).map(([p, n]) => `${NICKS[p] || p} ${n}`).join(', ')}. A majority is ${S2.majority} of ${S2.total}. ${S2.minority ? `The government is ${S2.short} short, so every confidence vote is a count, and your own vote is worth courting.` : 'The government has its majority, so the contest moves to caucus, committee and the press.'}`);
  if (S2?.poll?.national && /poll|gallup|popular|ahead|behind/i.test(text)) out.push(`The latest poll: ${Object.entries(S2.poll.national).filter(([p, v]) => p !== 'OTH' && v >= 1).sort((a, b) => b[1] - a[1]).map(([p, v]) => `${NICKS[p] || p} ${Math.round(v)}`).join(', ')}.`);
  // the institutions around politics: where each stands, and that there are things to do there
  if (/bank|interest|rate|dollar|inflation|governor|court|judge|ruling|appoint|airport|trip|abroad|travel|summit|delegation|rideau|governor general|auditor|premier|first ministers|press club|labour congress|business council|treasury|privy/i.test(text)) {
    let L = []; try { L = institutionLines(s, w, { max: 12 }); } catch { L = []; }
    const want = /bank|interest|rate|dollar|inflation/i.test(text) ? /^Bank of Canada/ : /court|judge|ruling|appoint/i.test(text) ? /Supreme Court/ : /premier|first ministers/i.test(text) ? /First Ministers/ : /auditor/i.test(text) ? /Auditor/ : /rideau|governor general/i.test(text) ? /Rideau/ : /trip|abroad|travel|summit|delegation|airport/i.test(text) ? /abroad/ : null;
    const hit = want ? L.filter((x) => want.test(x)).slice(0, 2) : L.slice(0, 2);
    if (hit.length) out.push(`${hit.join('. ')}.`.replace(/\.\./g, '.'));
    out.push(/trip|abroad|travel|summit|delegation|airport/i.test(text) ? 'Trips abroad are on the departures board at Uplands, under The institutions on the forum. The game never books one: you choose a flight, its flying time and days on the ground come out of your 112 hours, and you play it in two choices. What comes of it is in the turn report.' : 'Each institution has its own board under The institutions on the forum, with a reference post, the week\'s threads and a panel of things your position can do there. Each costs hours and is told in the turn report with what it moved.');
  }
  if (S2 && /leader|convention|race|endorse/i.test(text) && (S2.races || []).length) { const r0 = S2.races[0]; out.push(`The ${r0.name} leadership is open: ${r0.cands.slice(0, 3).map((c) => `${c.name} (about ${c.share} per cent)`).join(', ')}; the convention is ${r0.weeksLeft} week${r0.weeksLeft === 1 ? '' : 's'} away. An endorsement is worth most early and nothing after the first ballot.`); }
  if (S2 && /election|campaign|writ|by-election|candidate|nominat/i.test(text)) out.push(S2.campaign ? `A general election is under way${S2.campaign.weeksLeft != null ? `, ${S2.campaign.weeksLeft} week${S2.campaign.weeksLeft === 1 ? '' : 's'} from polling day` : ''}. Hours in the riding count for more now than anything said in Ottawa.` : (S2.byCalled || []).length ? `A by-election has been called in ${S2.byCalled[0].name}. It is the quickest way into the House for anyone outside it, and a test of every party's organisation.` : 'No election is called at the moment. In a minority House that can change on a single division, so keep the riding association warm.');
  // the live scenes: where the player's own contests stand, and the last thing they did in one
  if (/question period|\bqp\b|nominat|debate|tour|scrum|press conference|leadership|convention|by-election|seat|gallery|campaign/i.test(text)) {
    try {
      for (const l of liveStatus(s, w).slice(0, 2)) out.push(l.replace(new RegExp(`\\b${s.player.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (is|has|leads)\\b`), (m0, v) => `you ${v === 'is' ? 'are' : v === 'has' ? 'have' : 'lead'}`).replace(/^([^:]+: )you /, (m0, a) => `${a}You `));
      const last = liveRecord(s, w, { weeks: 3 }).filter((e) => e.what).slice(-1)[0];
      if (last) out.push(`Most recently, ${liveSentence(s, last, { name: 'you' })}${last.private ? ' (Nobody outside your office knows that yet.)' : ''}`);
    } catch { /* nothing on the record */ }
  }
  // party membership: where the player stands now (the same lines the live game master reads; private ones are the player's own)
  if (/independent|cross(ing)? the floor|defect|expel|expuls|kicked out|booted|suspen|hearing|party|caucus|whip|warning|appl(y|ication)|invitation|join/i.test(text)) {
    try { for (const l of partyLines(s, w).slice(0, 3)) out.push(l.replace(/ \(private plan, not public\)/, ' (known only to you and the people named)').replace(new RegExp(`\\b${s.player.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (sits|is|has)\\b`), (m0, v) => `you ${v === 'sits' ? 'sit' : v === 'is' ? 'are' : 'have'}`)); } catch { /* no party record */ }
  }
  // the player's own past, and what it is worth
  try { out.push(...recordAnswers(s, w, text)); } catch { /* no record */ }
  // a reading only of what the position has: no riding means nobody at home, the Gallery has no whip and no caucus
  const posn = s.player.position || 'mp';
  const outside = sitsOutside(s);
  const hasKey = (key) => !(key === 'local' && (s.player.ridingDeferred || posn === 'media')) && !(key === 'whip' && !['mp', 'senator'].includes(posn)) && !(key === 'caucus' && posn === 'media') && !(['whip', 'caucus'].includes(key) && outside);
  for (const [re, key, label, reads] of METER_READ) if (re.test(text) && m[key] != null) {
    if (!hasKey(key) && outside && ['whip', 'caucus'].includes(key)) { out.push(key === 'whip' ? 'No whip keeps a book on a member who sits outside every caucus: your votes are your own, and the whips of both sides know it.' : 'You sit in no caucus. What you have with your former colleagues now is personal: some stayed friends, some did not, and each is on your Party page and in your Rolodex.'); break; }
    if (!hasKey(key)) { out.push(key === 'local' ? (posn === 'media' ? 'A Gallery reporter has no riding: your standing is with readers and sources, and it is built one fair story at a time.' : 'You have not chosen a riding, so there is nobody at home to please or to lose: no cases arrive and nothing local accrues. When you are ready, choose one from My Office; you start there as a newcomer.') : key === 'whip' ? 'Only members of the House and the Senate answer to a whip. Your standing with the party is with the leader\'s office and the people who do its work.' : 'The Gallery belongs to no caucus. What matters to you is who takes your calls, in every party.'); break; }
    const v = m[key]; out.push(`On ${label}: ${reads[v < 34 ? 0 : v < 67 ? 1 : 2]}`); break;
  }
  // 3. the rules
  for (const [, ans] of FAQ.filter(([re]) => re.test(text)).slice(0, 2)) out.push(ans);
  // 4. "what should I do": the desk's private advice, from the player's own turn
  if (/what (should|do|can|would)|advice|advise|suggest|next|stuck|help|how (do|can|should) i|improve|better/i.test(text) || out.length === 1) { try { const adv = deskAdvice(s, w); if (adv) out.push(...String(adv).split(/\n+/)); } catch { /* the desk has nothing to add */ } }
  if (out.length === 1) out.push('The desk has no rulebook answer for that one yet. The Library of Parliament board has the period reference, and the Clerk\'s office has the rules of the House.');
  return out;
}

