// A phrase ledger against repetition (owner feedback 7 Dec: "not repetitive"). Every sentence of seven words or more
// that the desk writes is remembered by its hash with the week it was last used (state.press.used); a sentence is not
// used again for eight weeks, and never twice in one thread. The desk tries other wordings of a post before it gives
// up a sentence, and drops a sentence rather than repeat it.
import { sentences, words } from './util.js';

export const PHRASES = Object.freeze({ cooldown: 8, minWords: 7, keepWeeks: 20 });
const fnv = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
/** A sentence's key: its words, lower-cased, without punctuation or quotation marks. */
export const phraseKey = (s) => fnv(String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
const book = (state) => ((state.press ||= {}).used ||= {});
const counts = (s) => words(s).length >= PHRASES.minWords;
/** May this sentence be used now (not in the last eight weeks, not already in this thread)? */
export function freshSentence(state, s, seen = null) {
  if (!counts(s)) return true;
  const k = phraseKey(s);
  if (seen?.has(k)) return false;
  const last = book(state)[k];
  return last == null || (state.week || 0) - last >= PHRASES.cooldown;
}
/** How much of a text is fresh: [fresh sentences, all sentences] that count. */
export function freshness(state, text, seen = null) {
  const ss = sentences(text).filter(counts);
  return [ss.filter((s) => freshSentence(state, s, seen)).length, ss.length];
}
/** The text without its stale sentences. */
export function scrub(state, text, seen = null) {
  return sentences(text).filter((s) => freshSentence(state, s, seen)).join(' ');
}
/** Record a text's sentences as used this week (and in this thread). */
export function markUsed(state, text, seen = null) {
  const B = book(state);
  for (const s of sentences(text)) if (counts(s)) { const k = phraseKey(s); B[k] = state.week || 0; seen?.add(k); }
}
/** Pick the first wording (of `tries` produced by make(n)) whose sentences are all fresh; else the freshest, scrubbed. */
export function freshText(state, make, { tries = 6, seen = null, minWords = 12 } = {}) {
  let best = null, bestScore = -1;
  for (let n = 0; n < tries; n++) {
    const t = make(n);
    if (!t) continue;
    const [f, all] = freshness(state, t, seen);
    if (f === all) return t;
    const score = all ? f / all : 1;
    if (score > bestScore) { best = t; bestScore = score; }
  }
  const out = best ? scrub(state, best, seen) : '';
  return words(out).length >= minWords ? out : null;
}
/** Forget what is older than the cooldown needs (at each wrap). */
export function pruneUsed(state) {
  const B = book(state), wk = state.week || 0;
  for (const [k, w] of Object.entries(B)) if (wk - w > PHRASES.keepWeeks) delete B[k];
}
