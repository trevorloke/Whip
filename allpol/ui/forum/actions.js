// Player actions on the forum. Every judged post is a real engine document (newDocument → submitDocument): the
// engine scores it, charges its hours through the week's plan and applies its effects at the week's end. Plain
// posts are read by the engine at the turn's end (engine/playerposts.js): members answer them in the week's talk and
// they move small, capped things. NPC reactions to the player's posts are drawn once and kept in the save.
import { S, g, st, W, rng, who, at, touch } from '../core.js';
import { ACTIVITIES, DOC_KINDS, availableActivities } from '../bridge.js';
import { KINDS, findThread } from './boards.js';
import { addPosts, createThread, newId, postsFor } from './store.js';
import { repliesFor, canned } from './chatter.js';
import { deskAnswer } from '../../engine/askgm.js';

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
  // a question written ahead for next week's slot is dated on its own day
  const qw = kind === 'qp_question' ? d.week ?? s.week : s.week;
  const qpDay = kind === 'qp_question' ? s.house.qpRoster?.[qw]?.day ?? null : null;
  const posts = [{ id: newId('p'), author: s.player.id, week: qw, day: qpDay ?? dayFor(kind), time: timeFor(kind), kind: K.post, title: kind === 'press_release' ? title || null : null, body: paras(text), docId, lang: d.lang }];
  if (kind === 'qp_question') {
    if (d.qp?.minister_reply) posts.push({ id: newId('p'), author: d.qp.ministerId, week: qw, day: qpDay ?? dayFor(kind), time: '14:24', kind: 'answer', body: [d.qp.minister_reply], interjections: heckleLines(res.heckle) });
    if (supplementary) posts.push({ id: newId('p'), author: s.player.id, week: qw, day: qpDay ?? dayFor(kind), time: '14:26', kind: 'question', title: 'Supplementary', body: [supplementary] });
    if (d.qp?.speaker_intervention && d.qp.speaker_intervention !== 'none') posts.push({ id: newId('p'), author: W().houseOfficers?.speaker, week: qw, day: qpDay ?? dayFor(kind), time: '14:27', kind: 'speaker', body: [d.qp.speaker_intervention === 'order' ? 'Order. Order, please. The hon. member will put the question.' : 'Order. The hon. member knows better than that. Order.'] });
  }
  posts.push({ id: newId('p'), author: null, week: s.week, day: dayFor(kind), time: '18:00', kind: 'gm', label: res.desk ? "The aide's read" : 'Game Master', title: narrationTitle(res, kind), body: narration(res, kind), result: { band: bandLabel(res.band), preview: (res.preview || []).map((p) => ({ meter: meterLabel(p.meter), delta: p.delta })), strongest: res.strongest, weakest: res.weakest, advice: res.advice || [], rewrite: res.rewrite }, docId, heckle: res.heckle });
  if (res.pickup?.headline) posts.push({ id: newId('p'), author: null, week: s.week, day: 4, time: '06:00', kind: 'system', body: `${res.pickup.outlet?.name || 'The papers'} picks it up: "${res.pickup.headline}"` });
  if (!release) for (const r of repliesFor(place.board || boardOf(threadId), text, { week: s.week, band: res.band, seed: docId, threadId, prior: priorOf(threadId), published: !!DOC_KINDS[docKind]?.public || ['news_story', 'column', 'op_ed', 'statement', 'press_release', 'letter_to_editor'].includes(docKind) })) posts.push({ id: newId('p'), author: typeof r.author === 'string' ? r.author : null, authorWho: typeof r.author === 'object' ? r.author : null, week: s.week, day: Math.min(6, dayFor(kind) + 1), time: '09:30', kind: 'post', body: [r.text], expression: r.mood === 'friendly' ? 'smile' : r.mood === 'hostile' ? 'frown' : r.mood === 'guarded' ? 'worried' : 'neutral' });
  addPosts(threadId, posts);
  await game.autosave?.();
  return { threadId, result: res, docId, plan };
}

/** Post an unjudged, in-character message (or an OOC question to the GM). */
export async function postPlain(place, { kind, text, title = '' }) {
  const s = st();
  const threadId = place.threadId || startThread(place.board, title || firstWords(text), kind);
  // the engine reads free posts at the turn's end: where it was posted, under what title, and to whom
  const board = place.board || boardOf(threadId);
  const t0 = place.threadId ? findThreadSafe(place.threadId) : null;
  const before = t0 ? [...(t0.allPosts || [])].reverse().find((x) => x.author && x.author.kind !== 'player' && x.author.id && x.kind !== 'gm' && x.kind !== 'system') : null;
  const addressed = [...(place.to ? [place.to] : []), ...(before?.author?.id ? [before.author.id] : [])];
  const posts = [{ id: newId('p'), author: s.player.id, week: s.week, day: 2, time: '20:00', kind: 'post', title: null, body: paras(text), board, threadTitle: t0?.title || title || firstWords(text), addressed }];
  if (kind === 'gm') {
    // the live game master answers from the state of the player's own game; the desk's answer is the fallback
    let a = null;
    try { a = await g().askGm(text); } catch { a = null; }
    const body = a?.paragraphs?.length ? [...a.paragraphs, ...(a.steps?.length ? [`What I would do next: ${a.steps.map((x, i) => `(${i + 1}) ${x}`).join(' ')}`] : [])] : gmAnswer(text);
    posts.push({ id: newId('p'), author: null, week: s.week, day: 2, time: '20:05', kind: 'gm', label: "The Game Master's desk · out of character", body });
  }
  else if (kind === 'suggestion') posts.push({ id: newId('p'), author: null, week: s.week, day: 2, time: '20:05', kind: 'system', body: 'Noted with thanks. Suggestions are kept with your save.' });
  else for (const r of repliesFor(place.board || boardOf(threadId), text, { week: s.week, seed: threadId, threadId, prior: priorOf(threadId), published: false })) posts.push({ id: newId('p'), author: typeof r.author === 'string' ? r.author : null, authorWho: typeof r.author === 'object' ? r.author : null, week: s.week, day: 3, time: '10:00', kind: 'post', body: [r.text] });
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
/** The words already in a thread (a reply never repeats one of its templates). */
const priorOf = (threadId) => { const t = findThreadSafe(threadId); return [...(t?.allPosts || []), ...postsFor(threadId)].map((x) => (Array.isArray(x.body) ? x.body.join(' ') : String(x.body || ''))); };
const findThreadSafe = (id) => { try { return findThread(id); } catch { return null; } };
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
  if (res.sourcing?.line) out.push(`${res.sourcing.line}${res.sourcing.pts > 0 ? ' The piece is stronger for it.' : res.sourcing.pts < 0 ? ' It cost the piece.' : ''} The people you quoted will read it when the paper is out.`);
  return out;
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// ------------------------------------------------------------------------------------------------ the GM's desk
/** The desk's own answer (the fallback when the live game master is away): engine/askgm.js. */
export function gmAnswer(q) { return deskAnswer(st(), W(), q); }

// ------------------------------------------------------------------------------------------------ conversations from forum places
export function talkTo(npcId, channel = 'phone', topic = '') {
  const r = g().openThread({ npcId, channel, topic });
  touch();
  return r;
}
export { canned, who, at, S };
