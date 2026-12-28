// "Hear, hear!" with real effects (owner feedback 7 Dec): applause is a public act, so it moves things a little.
//  - Other people applaud the player's pieces. How many is fixed when the piece is judged (more when it landed, more
//    for a known name); at the end of the turn it lifts the piece's prominence (Profile), the room it was said in
//    (caucus, the Gallery or the party), the regard of those who put their names to it, and the standing of the side
//    and the issue the piece spoke for.
//  - The player's own "Hear, hear!" lends a little to the side and the issue the applauded post spoke for.
// Every effect is small and capped by the week, and the turn report lists each one.
import { issueLive, liveIssues } from './issues.js';
import { applyDelta } from './effects.js';
import { rngFrom } from './rng.js';
import { queueRegard, card, isActive } from './npc.js';
import { addDriver } from './world.js';
import { DOC_KINDS } from './rules/writing.js';
import { clamp, round, lowerKeep, partyTag, partyLong } from './util.js';

export const APPLAUSE = Object.freeze({
  bands: { triumph: [28, 60], success: [14, 30], muddle: [3, 9], flop: [0, 3], backfire: [0, 2], desk: [3, 10] },
  privateKinds: ['pitch_letter', 'cabinet_memo', 'caucus_submission'], privateScale: 0.3,
  profilePer10: 0.1, profileCap: 0.5,          // prominence: Profile per ten voices, per week
  roomPer10: 0.1, roomCap: 0.4,                // caucus (members, senators), press (the Gallery), party base (the rest)
  regard: 0.4, namedMax: 3, namedPerWeek: 4,   // those who applaud by name think a little better of the author
  issuePer10: 0.1, issueCapWeek: 0.6, issueMax: 4, issueDecay: 0.92,   // trust on the issue, in points of the issue poll
  sidePer20: 0.01, sideCapWeek: 0.04,          // the party's national standing, in points
  hearIssue: 0.15, hearSide: 0.01, hearPerWeek: 3,   // the player's own applause for someone else's post
});

const posOf = (state) => state.player.position || 'mp';
const nameOf = (state, world, id) => card(state, world, id)?.name || null;
const store = (state) => (state.applause ||= { weeks: {} });
const weekLog = (state, wk = state.week) => (store(state).weeks[wk] ||= { received: [], given: [], profile: 0, room: 0, named: 0, issue: 0, side: {}, hears: 0 });
/** Trust on an issue moved by applause: {party: points}. Read by the polling brief. */
export const issueTrust = (state, issueId) => state.polls?.issueTrust?.[issueId] || {};

/** The words an issue goes by: those of its title and of its two short names, without the ones that fit any issue. */
const wordsOf = (i) => [...new Set([...String(i.title || '').toLowerCase().split(/[^\p{L}]+/u), ...String(i.say || '').toLowerCase().split(/[^\p{L}]+/u), ...String(i.noun || '').toLowerCase().split(/[^\p{L}]+/u), ...(i.words || [])].filter((w) => w.length > 4 && !GENERIC_WORDS.has(w)))];
/** The live issue a text is about, by its title words (a thread title, a post). */
export function issueOfText(state, world, text) {
  const lower = String(text || '').toLowerCase();
  if (!lower) return null;
  const live = liveIssues(state, world);
  // the issue whose own words the text uses most (not merely the first one that shares a word)
  let best = null, bestN = 0;
  for (const i of live) {
    let n = lower.includes(String(i.id).replace(/_/g, ' ')) ? 2 : 0;
    for (const ph of [i.noun, i.say]) if (ph && String(ph).length > 5 && lower.includes(String(ph).toLowerCase())) n += 3;
    for (const w of wordsOf(i)) { let at = lower.indexOf(w); while (at >= 0) { n++; at = lower.indexOf(w, at + w.length); } }
    if (n > bestN) { best = i; bestN = n; }
  }
  return best;
}
const GENERIC_WORDS = new Set(['canada', 'canadian', 'federal', 'government', 'credit', 'rates', 'prices', 'policy', 'national', 'issue']);
// words that turn up in a text about anything ("in the interest of", "I promise") name no matter; of the others that do
// ("the west end", "the train from Quebec") one alone is not enough
const NO_SIGN = new Set(['promise', 'pledge', 'interest', 'property', 'industry', 'imports', 'reform', 'energy']);
const WEAK_SIGN = new Set(['pricing', 'price', 'alberta', 'quebec', 'atlantic', 'western', 'the west', 'freedom', 'information', 'restraint', 'testing', 'cruise', 'extra', 'billing']);
/**
 * The live issue a piece is about by its own words, or null. The subject that the aide suggested for the piece says
 * nothing by itself: people write about what they like.
 */
export function issueInWords(state, world, doc) {
  const title = String(doc?.title || '').toLowerCase(), text = String(doc?.text || '').toLowerCase();
  const times = (w) => { const re = new RegExp(`(?<!\\p{L})${w.replace(/[^\p{L}\p{N}]+/gu, '[^\\p{L}\\p{N}]+')}(?:e?s)?(?!\\p{L})`, 'gu'); return 3 * (title.match(re) || []).length + (text.match(re) || []).length; };
  let best = null, bestN = 0;
  for (const i of liveIssues(state, world)) {
    const signs = [...new Set([...wordsOf(i), ...[i.noun, i.say, String(i.id).replace(/_/g, ' ')].filter((x) => String(x || '').length > 5).map((x) => x.toLowerCase())])].filter((w) => !NO_SIGN.has(w)).map((w) => [w, times(w)]).filter(([, n]) => n);
    const n = signs.reduce((a, [, x]) => a + x, 0);
    if (n > bestN && (signs.length > 1 || signs.some(([w]) => !WEAK_SIGN.has(w)))) { best = i; bestN = n; }
  }
  return best;
}
/** What a document is about: its title counts most, then its text; the brief's issue only when the words name none. */
export function issueOfDoc(state, world, doc) {
  return issueOfText(state, world, `${doc.title || ''} ${doc.title || ''} ${doc.title || ''} ${doc.text || ''}`) || (doc.brief?.issue?.id ? (world.issues || []).find((i) => i.id === doc.brief.issue.id) || doc.brief.issue : null);
}

function roomOf(state) {
  const pos = posOf(state);
  if (pos === 'mp' || pos === 'senator') return { path: 'caucus', word: 'caucus' };
  if (pos === 'media') return { path: 'press', word: 'the Gallery' };
  return { path: 'partyBase', word: 'the party' };
}
function applauders(state, world) {
  const p = state.player;
  const media = posOf(state) === 'media';
  return Object.values(world.npcs || {}).filter((n) => (media ? ['reporter', 'media'].includes(n.kind) : n.party === p.party && n.ridingId) && n.id !== p.id && isActive(state, world, n.id)).map((n) => n.id).sort();
}

/**
 * The applause a judged piece by the player draws: {count, by: [npcId], week}. Fixed once (kept on the document), so
 * the forum shows the same figure the turn report settles.
 */
export function docApplause(state, world, doc) {
  if (!doc) return null;
  if (doc.applause) return doc.applause;
  if (!doc.result) return null;
  const band = doc.result.desk ? 'desk' : doc.result.band;
  const [lo, hi] = APPLAUSE.bands[band] || APPLAUSE.bands.desk;
  const rng = rngFrom(state.seed, 'applause', doc.id, band);
  const fame = 0.7 + clamp(state.player.meters.profile || 0, 0, 100) / 100 * 0.8;
  const scale = APPLAUSE.privateKinds.includes(doc.kind) ? APPLAUSE.privateScale : 1;
  const count = Math.round(rng.int(lo, hi) * fame * scale);
  const pool = applauders(state, world);
  const by = rng.shuffle(pool).slice(0, Math.min(APPLAUSE.namedMax, count, pool.length));
  doc.applause = { count, by, week: state.week };
  return doc.applause;
}

/** Settle the applause for one of the player's pieces at the end of the turn. Returns the report entry (or null). */
export function applyDocApplause(state, world, doc) {
  const a = docApplause(state, world, doc);
  if (!a || a.applied) return null;
  a.applied = true;
  const p = state.player, L = weekLog(state);
  const kind = DOC_KINDS[doc.kind]?.label || 'Your piece';
  const entry = { docId: doc.id, kind, title: doc.title || doc.brief?.title || kind, count: a.count, names: a.by.map((id) => nameOf(state, world, id)).filter(Boolean), fx: [] };
  if (a.count > 0) {
    const why = `Hear, hear! from ${a.count}: ${lowerKeep(kind)}`;
    const fx = (label, amount) => { if (Math.abs(amount) >= 0.005) entry.fx.push({ label, amount: round(amount, 2) }); };
    // prominence
    const prof = Math.min(APPLAUSE.profileCap - L.profile, (a.count / 10) * APPLAUSE.profilePer10);
    if (prof > 0) { L.profile += prof; fx('Profile', applyDelta(state, { path: 'profile', amount: prof, reason: why, kind: 'event' })); }
    // the room it was said in
    const room = roomOf(state);
    const rm = Math.min(APPLAUSE.roomCap - L.room, (a.count / 10) * APPLAUSE.roomPer10);
    if (rm > 0) { L.room += rm; fx(room.path === 'caucus' ? 'Caucus' : room.path === 'press' ? 'Press' : 'Party base', applyDelta(state, { path: room.path, amount: rm, reason: why, kind: 'event' })); }
    // those who put their names to it
    for (const id of a.by) {
      if (L.named >= APPLAUSE.namedPerWeek) break;
      L.named++;
      queueRegard(state, id, APPLAUSE.regard, `Said "Hear, hear!" to your ${lowerKeep(kind)}`, { source: 'ai', salience: 1, tags: ['hear'], isPublic: true });
    }
    if (entry.names.length) entry.regard = entry.names.slice(0, L.named);
    // what the piece spoke for: the issue, and the side
    const issue = issueOfDoc(state, world, doc);
    const party = posOf(state) === 'media' ? null : p.party;
    if (issue?.id && party) {
      const amt = Math.min(APPLAUSE.issueCapWeek - L.issue, (a.count / 10) * APPLAUSE.issuePer10);
      if (amt > 0) { L.issue += amt; const got = moveIssue(state, issue.id, party, amt); if (got) entry.issue = { id: issue.id, title: issue.title, party, amount: round(got, 2) }; }
    }
    if (party) L.side[party] = (L.side[party] || 0) + (a.count / 20) * APPLAUSE.sidePer20;
  }
  L.received.push(entry);
  return entry;
}

export function moveIssue(state, issueId, party, amount) {
  const T = ((state.polls.issueTrust ||= {})[issueId] ||= {});
  const before = T[party] || 0;
  T[party] = clamp(before + amount, -APPLAUSE.issueMax, APPLAUSE.issueMax);
  return T[party] - before;
}

/**
 * The end of the turn: the player's own "Hear, hear!"s lend their weight to the side and the issue they applauded,
 * the week's applause moves each party's standing by its (capped) total, and old issue standing fades.
 * Returns the report the turn wrap shows: {received, given, side, lines}.
 */
export function settleApplause(state, world) {
  const p = state.player, L = weekLog(state);
  for (const [postId, h] of Object.entries(p.hears || {})) {
    if (h.settled || h.week > state.week) continue;
    h.settled = true;
    if (!h.party || L.hears >= APPLAUSE.hearPerWeek) continue;
    L.hears++;
    const weight = 0.5 + clamp(p.meters.profile || 0, 0, 100) / 100;   // a known name's applause carries further
    L.side[h.party] = (L.side[h.party] || 0) + APPLAUSE.hearSide * weight;
    const g = { postId, name: nameOf(state, world, h.authorId), party: h.party };
    if (h.issueId) { const got = moveIssue(state, h.issueId, h.party, APPLAUSE.hearIssue * weight); const iss = (world.issues || []).find((i) => i.id === h.issueId); if (got) g.issue = { id: h.issueId, title: iss?.title || h.issueId, amount: round(got, 2) }; }
    L.given.push(g);
  }
  const side = [];
  for (const [party, raw] of Object.entries(L.side)) {
    const amt = round(Math.min(APPLAUSE.sideCapWeek, raw), 3);
    if (amt >= 0.001 && !L.sideDone) { addDriver(state, { party, amount: amt, label: 'applause', decayWeeks: 6, source: 'applause' }); side.push({ party, amount: amt }); }
  }
  L.sideDone = true;
  // standing on an issue fades unless it is renewed
  for (const T of Object.values(state.polls.issueTrust || {})) for (const k of Object.keys(T)) { T[k] = round(T[k] * APPLAUSE.issueDecay, 3); if (Math.abs(T[k]) < 0.02) delete T[k]; }
  for (const wk of Object.keys(store(state).weeks)) if (+wk < state.week - 8) delete store(state).weeks[wk];
  const lines = [];
  for (const r of L.received) {
    if (!r.count) { lines.push(`Nobody said "Hear, hear!" to your ${lowerKeep(r.kind)}.`); continue; }
    const who = r.names.length ? `, ${r.names.slice(0, 3).join(', ')} among them` : '';
    const fx = r.fx.map((e) => `${e.label} ${e.amount >= 0 ? '+' : ''}${e.amount}`);
    if (r.issue) fx.push(`${r.issue.party} trusted a little more on ${lowerKeep(r.issue.title)} (+${r.issue.amount})`);
    lines.push(`${r.count} said "Hear, hear!" to your ${lowerKeep(r.kind)}${who}.${fx.length ? ` ${fx.join('; ')}.` : ' The week\'s applause had already counted for all it could.'}`);
  }
  for (const g of L.given) lines.push(`Your "Hear, hear!" for ${g.name || 'a colleague'} (${partyTag(g.party)})${g.issue ? ` lent the ${partyLong(g.party)} side +${g.issue.amount} on ${lowerKeep(g.issue.title)}` : ' was noticed'}.`);
  for (const s of side) lines.push(`The week's applause moved the ${s.party} standing by +${s.amount} of a point.`);
  const report = { week: state.week, received: L.received, given: L.given, side, lines };
  L.report = report;
  return report;
}
/** The applause report of a week (for the turn report). */
export const applauseReport = (state, week = state.week) => state.applause?.weeks?.[week]?.report || null;
