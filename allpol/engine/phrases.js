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

// How a poster takes up the post before (the desk's answers; the live GM writes its own): by name, quoting a clause.
export const ANSWER = {
  agree: ['{prev} is right, and I would go further: "{q}" should be the first line of everything we say on this.', 'I agree with {prev}. "{q}" is the sentence; now we need the figure that goes with it.', '{prev} writes "{q}" Yes. And the people at home have been saying it longer than we have.', 'Picking up from {prev}: "{q}" is fair, as far as it goes. It does not yet say who does the work.', '{prev} has put it better than the leader\'s office managed all week: "{q}"'],
  rebut: ['{prev} writes "{q}" I have heard that sentence from that side of the House before, and it was not true then either.', 'With respect to {prev}: "{q}" is a slogan. Show me the vote that backs it.', '{prev} says "{q}" Then why did the member\'s own front bench vote the other way?', 'I read {prev}\'s post twice. "{q}" Fine words. Nobody at home can spend them.', '{prev} would have us believe "{q}" The record says otherwise, and the record is printed.'],
  ask: ['{prev} writes "{q}" Is that on the record, and can I use the name?', 'A question for {prev}, since the post invites one: "{q}" By when, and at what cost?', '{prev} says "{q}" My readers will want to know who disagrees. Somebody always does.', 'I have {prev}\'s line in my notebook: "{q}" What is the number behind it?'],
  minister: ['{prev} asks a fair question, and I will answer it plainly.', 'To {prev}\'s question: the government has a position, and I will give it to you on the record.', '{prev} knows I cannot comment on every rumour in the Gallery. On the substance, though:', 'I will take {prev}\'s question, since nobody else on this side will.'],
};
// the same with nothing to quote
export const ANSWER_PLAIN = ['{prev} has a point, though I would put it differently.', 'I take {prev}\'s point, and I want to add to it.', '{prev} is right about the problem and, I think, wrong about the cure.'];
const TAKES_UP = new RegExp(`^(?:${[...Object.values(ANSWER).flat(), ...ANSWER_PLAIN].flatMap((t) => sentences(t.replace('{q}', 'q.'))).filter((x) => !x.includes('"')).map((x) => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{prev}', "\\p{Lu}[\\p{L}.'’ -]*")).join('|')})(?:\\s+|$)`, 'u');
/** A sentence of an answer without the words that take up the post before it: they are about that post. '' when it holds nothing else. */
export const itsOwn = (sentence) => sentence.replace(TAKES_UP, '');
