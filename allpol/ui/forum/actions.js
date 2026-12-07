// Player actions on the forum. Every judged post is a real engine document (newDocument → submitDocument): the
// engine scores it, charges its hours through the week's plan and applies its effects at the week's end. Plain
// posts are cosmetic and move nothing. NPC reactions to the player's posts are drawn once and kept in the save.
import { S, g, st, W, rng, who, at, touch } from '../core.js';
import { ACTIVITIES, DOC_KINDS, availableActivities } from '../bridge.js';
import { KINDS } from './boards.js';
import { addPosts, createThread, newId } from './store.js';
import { repliesFor, canned } from './chatter.js';
import { situation, deskAdvice } from '../../engine/copydesk.js';

const BAND_LABEL = { triumph: 'TRIUMPH', success: 'SUCCESS', muddle: 'MUDDLE', flop: 'FLOP', backfire: 'BACKFIRE', desk: "AIDE'S READ" };
export const bandLabel = (b) => BAND_LABEL[b] || String(b || '').toUpperCase();
export const BAND_TONE = { triumph: 'green', success: 'green', muddle: 'blue', flop: 'red', backfire: 'red', desk: 'black' };

/** Make sure the activity that writes this kind is in the week's plan (posting costs its hours). */
export function ensurePlanned(docKind) {
  const game = g(), s = st();
  const actId = Object.keys(ACTIVITIES).find((k) => ACTIVITIES[k].writes === docKind);
  if (!actId) return { ok: true, activityId: null };
  const plan = (s.player.hours.plan || []).map((a) => ({ ...a }));
  if (plan.some((a) => a.activityId === actId)) return { ok: true, activityId: actId };
  const avail = availableActivities(s, W()).find((a) => a.id === actId);
  if (avail && !avail.available) return { ok: true, activityId: actId, note: avail.why };
  const need = ACTIVITIES[actId].hours[0];
  const used = plan.reduce((n, a) => n + a.hours, 0);
  let short = need - (Math.max(0, (s.player.hours.free || 0) - used));
  for (const take of ['rest', 'family_time', 'file_study', 'events_circuit', 'casework', 'door_knock', 'fundraising_calls', 'social_circuit']) {
    if (short <= 0) break;
    const row = plan.find((a) => a.activityId === take);
    if (!row) continue;
    const min = ACTIVITIES[take].hours[0];
    const can = take === 'rest' || take === 'family_time' ? row.hours : row.hours - min;
    const cut = Math.min(can, short);
    row.hours -= cut; short -= cut;
  }
  const next = [...plan.filter((a) => a.hours > 0), { activityId: actId, hours: need }];
  const r = game.setPlan(next);
  return { ok: r.ok, errors: r.errors, activityId: actId, moved: !r.ok ? null : need };
}

/**
 * Post judged writing. place: {threadId} for a reply or {board, title} for a new thread.
 * Returns {threadId, result, error?}.
 */
export async function postWriting(place, { kind, text, title = '', supplementary = '', onDelta = null, docId: given = null }) {
  const game = g(), s = st();
  const K = KINDS[kind];
  const docKind = K.doc;
  const plan = ensurePlanned(docKind);
  let docId = given;
  try { if (!docId) docId = game.newDocument(docKind, { target: place.target || null }); } catch (e) { return { error: e.message }; }
  const res = await game.submitDocument(docId, { text, title, lang: /[éèàçêô]/.test(text) && /\b(le|la|les|nous|et)\b/.test(text) ? 'fr' : 'en', supplementary: supplementary || null }, { onDelta });
  if (res.error) return { error: res.error };
  // each press release is its own thread on the Press releases board, with only the GM's feedback, then closed
  const release = kind === 'press_release';
  const threadId = release ? startThread('releases', title || `${K.label}: ${firstWords(text)}`, kind, { locked: true }) : place.threadId || startThread(place.board, title || `${K.label}: ${firstWords(text)}`, kind);
  const d = s.player.docs[docId];
  const qpDay = kind === 'qp_question' ? s.house.qpRoster?.[s.week]?.day ?? null : null;
  const posts = [{ id: newId('p'), author: s.player.id, week: s.week, day: qpDay ?? dayFor(kind), time: timeFor(kind), kind: K.post, title: kind === 'press_release' ? title || null : null, body: paras(text), docId, lang: d.lang }];
  if (kind === 'qp_question') {
    if (d.qp?.minister_reply) posts.push({ id: newId('p'), author: d.qp.ministerId, week: s.week, day: qpDay ?? dayFor(kind), time: '14:24', kind: 'answer', body: [d.qp.minister_reply], interjections: heckleLines(res.heckle) });
    if (supplementary) posts.push({ id: newId('p'), author: s.player.id, week: s.week, day: qpDay ?? dayFor(kind), time: '14:26', kind: 'question', title: 'Supplementary', body: [supplementary] });
    if (d.qp?.speaker_intervention && d.qp.speaker_intervention !== 'none') posts.push({ id: newId('p'), author: W().houseOfficers?.speaker, week: s.week, day: qpDay ?? dayFor(kind), time: '14:27', kind: 'speaker', body: [d.qp.speaker_intervention === 'order' ? 'Order. Order, please. The hon. member will put the question.' : 'Order. The hon. member knows better than that. Order.'] });
  }
  posts.push({ id: newId('p'), author: null, week: s.week, day: dayFor(kind), time: '18:00', kind: 'gm', label: res.desk ? "The aide's read" : 'Game Master', title: narrationTitle(res, kind), body: narration(res, kind), result: { band: bandLabel(res.band), preview: (res.preview || []).map((p) => ({ meter: meterLabel(p.meter), delta: p.delta })), strongest: res.strongest, weakest: res.weakest, advice: res.advice || [], rewrite: res.rewrite }, docId, heckle: res.heckle });
  if (res.pickup?.headline) posts.push({ id: newId('p'), author: null, week: s.week, day: 4, time: '06:00', kind: 'system', body: `${res.pickup.outlet?.name || 'The papers'} picks it up: "${res.pickup.headline}"` });
  if (!release) for (const r of repliesFor(place.board || boardOf(threadId), text, { week: s.week, band: res.band, seed: docId })) posts.push({ id: newId('p'), author: typeof r.author === 'string' ? r.author : null, authorWho: typeof r.author === 'object' ? r.author : null, week: s.week, day: Math.min(6, dayFor(kind) + 1), time: '09:30', kind: 'post', body: [r.text], expression: r.mood === 'friendly' ? 'smile' : r.mood === 'hostile' ? 'frown' : r.mood === 'guarded' ? 'worried' : 'neutral' });
  addPosts(threadId, posts);
  await game.autosave?.();
  return { threadId, result: res, docId, plan };
}

/** Post an unjudged, in-character message (or an OOC question to the GM). */
export async function postPlain(place, { kind, text, title = '' }) {
  const s = st();
  const threadId = place.threadId || startThread(place.board, title || firstWords(text), kind);
  const posts = [{ id: newId('p'), author: s.player.id, week: s.week, day: 2, time: '20:00', kind: 'post', title: null, body: paras(text) }];
  if (kind === 'gm') posts.push({ id: newId('p'), author: null, week: s.week, day: 2, time: '20:05', kind: 'gm', label: 'Game Master', body: gmAnswer(text) });
  else if (kind === 'suggestion') posts.push({ id: newId('p'), author: null, week: s.week, day: 2, time: '20:05', kind: 'system', body: 'Noted with thanks. Suggestions are kept with your save.' });
  else for (const r of repliesFor(place.board || boardOf(threadId), text, { week: s.week, seed: threadId })) posts.push({ id: newId('p'), author: typeof r.author === 'string' ? r.author : null, authorWho: typeof r.author === 'object' ? r.author : null, week: s.week, day: 3, time: '10:00', kind: 'post', body: [r.text] });
  addPosts(threadId, posts);
  await g().autosave?.();
  return { threadId };
}
function startThread(board, title, kind, meta = null) {
  const s = st();
  const id = `pt-${board}-${s.week}-${Date.now().toString(36)}`;
  createThread({ id, board, title: String(title).slice(0, 90), starter: s.player.id, week: s.week, tags: kind === 'press_release' ? ['Press release'] : [], kind, meta });
  return id;
}
const boardOf = (threadId) => (st().ui?.threads?.[threadId]?.board) || String(threadId).split('-')[0];
const firstWords = (t) => String(t).trim().split(/\s+/).slice(0, 8).join(' ') + (String(t).trim().split(/\s+/).length > 8 ? '…' : '');
const paras = (t) => String(t).split(/\n{2,}|\n/).map((x) => x.trim()).filter(Boolean);
const dayFor = (k) => ({ qp_question: 1, so43: 1, caucus_speech: 2, caucus_submission: 1, press_release: 0, maiden_speech: 3, debate_speech: 3 }[k] ?? 2);
const timeFor = (k) => ({ qp_question: '14:20', so43: '14:05', caucus_speech: '10:40', press_release: '10:00', maiden_speech: '16:15', debate_speech: '16:15' }[k] || '11:00');
export function meterLabel(m) { return { local: 'Riding', press: 'Press', profile: 'Profile', caucus: 'Caucus', whip: 'Whip', 'leader.competence': 'Leader: competence', 'leader.loyalty': 'Leader: loyalty', file: 'File mastery', arcQuality: 'The project' }[m] || String(m).replace(/^file\./, 'File: ').replace(/_/g, ' '); }
function heckleLines(h) { if (h == null) return []; return h >= 80 ? ['Some hon. Members: Oh, oh!', 'Some hon. Members: Order!'] : h >= 50 ? ['Some hon. Members: Oh, oh!'] : h >= 25 ? ['Some hon. Members: Hear, hear!'] : []; }
function narrationTitle(res, kind) { return `${DOC_KINDS[KINDS[kind].doc]?.label || 'Your piece'}: ${bandLabel(res.band).toLowerCase().replace(/^./, (c) => c.toUpperCase())}`; }
function narration(res, kind) {
  const r = rng('narr', res.docId, res.band);
  const b = res.band;
  const where = { qp_question: 'the House', so43: 'the House', caucus_speech: 'the caucus room', caucus_submission: 'the caucus committee', press_release: 'the wire and the riding weeklies', maiden_speech: 'the House', debate_speech: 'the House', statement: 'the press', pitch_letter: "the minister's office", town_hall: 'the hall' }[KINDS[kind].doc] || 'the room';
  const lines = {
    triumph: [`It lands. ${cap(where)} goes quiet for a second, then loud.`, 'People who did not know your name on Monday know it by Friday.'],
    success: [`${cap(where)} takes it well.`, r.pick(['A couple of heads nod. A reporter writes something down.', 'Not a headline-maker, but solid. The whip notices that sort of thing.'])],
    muddle: [`${cap(where)} hears it out politely.`, r.pick(['It was fine. Nobody will remember it.', 'Some of it worked. The rest sounded like a draft.'])],
    flop: [`It falls flat in ${where}.`, r.pick(['Somebody coughs. Somebody else checks a watch.', 'The Gallery has already moved on.'])],
    backfire: [`It goes wrong in ${where}.`, 'By evening it is the line everyone is repeating, and not kindly.'],
    desk: ['Your aide read it over and filed it.', 'Desk mode: the aide\'s read counts at half strength and never calls it a flop. With the AI game master online, the Gallery judges it properly.'],
  };
  const out = [...(lines[b] || lines.desk)];
  if (res.edge) out.push(`The exchange: ${String(res.edge).replace(/_/g, ' ')}.`);
  if (res.heckle != null) out.push(`The heckle meter reached ${Math.round(res.heckle)}.`);
  if ((res.flags || []).includes('off_party_line')) out.push('The whip\'s office will have noticed that it strayed from the party line.');
  return out;
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// ------------------------------------------------------------------------------------------------ the GM's desk (offline answers)
const FAQ = [
  [/hour|time|budget|plan/i, 'Your week has about a hundred waking hours and nothing is booked for you. Caucus and House duty are invitations: say yes or send regrets in My Office, then plan the rest. Posting judged writing books the hours its activity takes; talking costs a little per call or meeting.'],
  [/judg|grade|score|band|rubric/i, 'The game master grades your writing on six dimensions (clarity, message, relevance, persuasion, fit to the audience, authenticity), with weights that depend on the form. Code turns the grade into a band (Triumph, Success, Muddle, Flop, Backfire) and the effects. Offline, your aide reads it at half strength.'],
  [/qp|question period|slot/i, 'The whip hands out Question Period slots. When you have one, the Question Period board shows it and you can post your question and a supplementary. The minister answers; the heckle meter shows how the House took it.'],
  [/vote|division|confidence|whip/i, 'Votes to come are under Recorded Divisions and in the Whip\'s office. The line is shown on each. Breaking it costs you with the whip and the leader; on a confidence vote, a lot.'],
  [/regard|relationship|friend|enemy/i, 'Regard is shown as a word (Enemy to Ally), never a number. It moves when you keep or break promises, help or hurt people, and through conversations.'],
  [/poll|gallup|average/i, 'The polls are simulated by the game from the true state of opinion, each pollster\'s lean and sampling noise. The average is the game\'s own chrome, not something people in 1979 talked about.'],
  [/real|history|true|fact/i, 'Real people of 1979 appear in their public roles. Words the game gives them are invented, and nobody real is ever given misconduct they did not commit.'],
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
export function gmAnswer(q) {
  const s = st(), w = W();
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
  if (S2 && /leader|convention|race|endorse/i.test(text) && (S2.races || []).length) { const r0 = S2.races[0]; out.push(`The ${r0.name} leadership is open: ${r0.cands.slice(0, 3).map((c) => `${c.name} (about ${c.share} per cent)`).join(', ')}; the convention is ${r0.weeksLeft} week${r0.weeksLeft === 1 ? '' : 's'} away. An endorsement is worth most early and nothing after the first ballot.`); }
  if (S2 && /election|campaign|writ|by-election|candidate|nominat/i.test(text)) out.push(S2.campaign ? `A general election is under way${S2.campaign.weeksLeft != null ? `, ${S2.campaign.weeksLeft} week${S2.campaign.weeksLeft === 1 ? '' : 's'} from polling day` : ''}. Hours in the riding count for more now than anything said in Ottawa.` : (S2.byCalled || []).length ? `A by-election has been called in ${S2.byCalled[0].name}. It is the quickest way into the House for anyone outside it, and a test of every party's organisation.` : 'No election is called at the moment. In a minority House that can change on a single division, so keep the riding association warm.');
  for (const [re, key, label, reads] of METER_READ) if (re.test(text) && m[key] != null) { const v = m[key]; out.push(`On ${label}: ${reads[v < 34 ? 0 : v < 67 ? 1 : 2]}`); break; }
  // 3. the rules
  for (const [, ans] of FAQ.filter(([re]) => re.test(text)).slice(0, 2)) out.push(ans);
  // 4. "what should I do": the desk's private advice, from the player's own turn
  if (/what (should|do|can|would)|advice|advise|suggest|next|stuck|help|how (do|can|should) i|improve|better/i.test(text) || out.length === 1) { try { const adv = deskAdvice(s, w); if (adv) out.push(...String(adv).split(/\n+/)); } catch { /* the desk has nothing to add */ } }
  if (out.length === 1) out.push('The desk has no rulebook answer for that one yet. The Library of Parliament board has the period reference, and the Clerk\'s office has the rules of the House.');
  return out;
}

// ------------------------------------------------------------------------------------------------ conversations from forum places
export function talkTo(npcId, channel = 'phone', topic = '') {
  const r = g().openThread({ npcId, channel, topic });
  touch();
  return r;
}
export { canned, who, at, S };
