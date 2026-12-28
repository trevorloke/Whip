// What the player did to each person: a dated list, the last twelve for each (GAME-DIRECTION.md B4 and Appendix 3).
//
// deeds.js is the other side: what people did about the player. It takes its reasons from here, so that whatever a
// person does "because" can be traced to a thing the player did, to that person, on a day that is in this list.
// Only a game with the new rules keeps the list. In every other game it stays empty, and nothing reads it.
import { newWeek } from './rules/claims.js';
import { weekStart, longDate } from './time.js';

export const KEEP = 12;
/** What can be done to a person, as it is said of the player afterwards. `him`, and the matter in a few words ("the dry dock"). */
const SAID = {
  yes: (him, n) => `you said yes to ${him}${about(n)}`,
  word: (him, n) => `you gave ${him} your word${about(n)}`,
  no: (him, n) => `you told ${him} no${about(n)}`,
  left: (him, n) => `you left ${him} without an answer${about(n)}`,
  kept: (him, n) => `you kept your word to ${him}${about(n)}`,
  tried: (him, n) => `you tried to keep your word to ${him}${about(n)}, and lost`,
  broken: (him, n) => `you broke your word to ${him}${about(n)}`,
  moved: (him, n) => `you asked ${him} for another day${about(n)}`,
  helped: (him, n) => `you did something for ${him}${about(n)}`,
  talk: (him, n) => `you talked with ${him}${about(n)}`,
  wrote: (him, n) => `you wrote to ${him}${about(n)}`,
  asked: (him, n) => `you asked ${him} for something${about(n)}`,
  argued: (him, n) => `you argued it out with ${him}${about(n)}`,
  pressed: (him, n) => `you leaned on ${him}${about(n)}`,
  public: (him, n) => `you spoke up for ${him} in public${about(n)}`,
  against: (him, n) => `you spoke against ${him} in public${about(n)}`,
  vote: (him, n) => `you voted ${n || `against ${him}`}`,
};
const about = (n) => (n ? ` about ${n}` : '');
export const KINDS = Object.freeze(Object.keys(SAID));

export function ensure(state) { if (!state.acts || typeof state.acts !== 'object') state.acts = {}; }

/**
 * Write down what the player did to somebody. `k` is one of KINDS; `n` the matter in a few words that can stand after
 * "about" ("the dry dock"); `ref` the id of the ask, the word, the vote or the talk behind it. Returns the line kept.
 */
export function act(state, who, { k, n = null, ref = null } = {}) {
  if (!newWeek(state) || typeof who !== 'string' || !who || who === state.player.id || !SAID[k]) return null;
  ensure(state);
  const list = (state.acts[who] ||= []);
  const x = { week: state.week, k, n: n ? String(n).trim().replace(/[.\s]+$/, '').slice(0, 90) || null : null, ref };
  // the same thing done twice in one week, about the same matter, is one act
  if (list.some((y) => y.week === x.week && y.k === x.k && y.n === x.n && y.ref === x.ref)) return null;
  list.push(x);
  if (list.length > KEEP) list.splice(0, list.length - KEEP);
  return x;
}
/** Everything in the list about one person, the oldest first. */
export const actsOn = (state, who) => state.acts?.[who] || [];

/**
 * The latest thing the player did to this person, for a sentence that says "because".
 * @param what what it must be about: a kind, a list of kinds, or {k, ref, since (week), until (week)}; nothing: anything
 * @returns {{line: string, week: number, k: string, n: string|null, ref: string|null}|null} null when there is none:
 *   then nobody says because
 */
export function because(state, who, what = null, { him = null } = {}) {
  const w = typeof what === 'string' || Array.isArray(what) ? { k: what } : what || {};
  const ks = w.k == null ? null : [].concat(w.k);
  const x = [...actsOn(state, who)].reverse().find((y) => (!ks || ks.includes(y.k)) && (w.ref == null || y.ref === w.ref) && (w.since == null || y.week >= w.since) && (w.until == null || y.week <= w.until));
  if (!x) return null;
  const g = state.generated?.[who];
  const them = him || (g?.gender === 'f' ? 'her' : g?.gender === 'm' ? 'him' : g?.name ? g.name.split(/\s+/).slice(-1)[0] : 'them');
  return { line: `${SAID[x.k](them, x.n)}${dated(state, x.week)}`, week: x.week, k: x.k, n: x.n, ref: x.ref };
}
/** The date, for anything older than this fortnight; the year, when it is another one. */
function dated(state, week) {
  if (week >= state.week - 1) return '';
  const full = longDate(weekStart(week), false), now = longDate(weekStart(state.week), false).slice(-4);
  return `, in the week of ${full.slice(-4) === now ? full.slice(0, -5) : full}`;
}
