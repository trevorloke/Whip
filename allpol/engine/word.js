// The one book of words given: every promise of the player's stands in state.player.promises, whoever took it
// (GAME-DIRECTION.md B4, B5 and Appendix 3). A word given in a talk is the old kind, and conversations.js still judges it.
// A word given at the desk or in a count carries `src`, and this file judges it: where it came from, which claim or vote
// it is about, what it costs to keep, and the day.
//
// The statuses: open, kept, tried (lost after real work), broken, and lapsed (a promised vote that nobody called for,
// or a word to somebody who has died).
// Only the player's own answer, or the day itself, closes a word. No hours are ever taken for one that was not answered.
import { WORD } from './rules/asks.js';
import { newWeek } from './rules/claims.js';
import { rngFrom } from './rng.js';
import { dayLabel, holidaysIn, dayIso, sitsIn, sittingInfo } from './time.js';
import { act } from './acts.js';
import { card, relOf } from './npc.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export function ensure(state) { if (state.player && !Array.isArray(state.player.promises)) state.player.promises = []; }

/** The words that this file keeps: those with a source of their own. */
const mine = (state) => (state.player.promises || []).filter((x) => x.src);
export const words = (state, status = 'open') => mine(state).filter((x) => !status || x.status === status);
export const wordOf = (state, id) => mine(state).find((x) => x.id === id) || null;

/**
 * Give somebody a word. Nothing is taken from the diary today.
 * @param w {to, text (what was promised: "a day at the dry dock"), src ('ask', 'count', 'contest', 'talk'), kind, claim,
 *   vote (a vote it is about), cost ({h, s}), hours, house (it needs the House to sit), days, weeks, due, day}
 * @returns the word as it stands in the book
 */
export function give(state, world, w) {
  ensure(state);
  const book = state.player.promises;
  const n = book.filter((x) => x.made === state.week).length + 1;
  const id = `wd_${state.week}_${n}_${book.length + 1}`;
  const on = w.due != null ? { week: w.due, day: w.day ?? null } : dayFor(state, world, { key: id, to: w.to, house: !!w.house, days: w.days, weeks: w.weeks });
  const rec = { id, to: w.to, text: w.text || '', made: state.week, due: on.week, day: on.day, status: 'open', src: w.src || 'ask', kind: w.kind || null, claim: w.claim || null, vote: w.vote || null, cost: w.cost || (w.hours ? { h: w.hours, s: 0 } : null), house: !!w.house, calledFor: false, answer: null };
  book.push(rec);
  const rel = relOf(state, w.to);
  rel.owedByPlayer = (rel.owedByPlayer || 0) + 1;
  rel.trust = clamp(rel.trust + WORD.given, 0, 100);
  act(state, w.to, { k: 'word', n: w.matter || w.text || null, ref: id });
  return rec;
}

/** Can anything be done on that day? A weekday or a weekend day that is no holiday; for the House, a day it sits. */
export function dayExists(state, world, week, day, house = false) {
  const iso = dayIso(week, day);
  if (holidaysIn(world, week).some((h) => h.date === iso)) return false;
  if (!house) return true;
  const s = sittingInfo(world, week);
  return day <= 4 && !!s && sitsIn(state, world, week) && iso >= s.from && iso <= s.to;
}
/** The days of a fortnight that already hold something: another word, a marked day, a vote in the House. */
export function taken(state, week) {
  const inIt = (w) => w === week || w === week + 1;
  const out = [];
  for (const x of words(state)) if (inIt(x.due) && x.day != null) out.push({ week: x.due, day: x.day });
  for (const x of state.desk?.marked || []) if (inIt(x.week) && x.day != null) out.push({ week: x.week, day: x.day });
  for (const x of state.house?.pendingVotes || []) if (inIt(x.week) && x.day != null) out.push({ week: x.week, day: x.day });
  return out;
}
/**
 * The day that the other one chooses: two fortnights on, a day that exists, and about half the time one that is already
 * taken. A word that needs the House falls due only when the House sits. Drawn from the seed and `key` alone.
 * @returns {{week: number, day: number}} day: 0 Monday to 6 Sunday
 */
export function dayFor(state, world, { key = '', to = '', house = false, days = [0, 1, 2, 3, 4], weeks = WORD.weeks } = {}) {
  const rng = rngFrom(state.seed, 'word-day', key, to, state.week);
  const from = state.week + weeks;
  // the fortnight he means, then the next one that has such a day at all (a recess, a dissolution)
  for (let w = from; w < from + 60; w += 2) {
    const free = [];
    for (const k of [w, w + 1]) for (const d of days) if (dayExists(state, world, k, d, house)) free.push({ week: k, day: d });
    if (!free.length) continue;
    const full = taken(state, w), both = free.filter((x) => full.some((y) => y.week === x.week && y.day === x.day));
    const clash = rng.chance(WORD.taken), clear = free.filter((x) => !both.includes(x));
    return { ...rng.pick(clash && both.length ? both : clear.length ? clear : free) };
  }
  return { week: from, day: days[0] ?? 0 };
}

/** The words whose day comes in this fortnight (or has gone by), the oldest first. */
export const due = (state, world, { week = state.week, weeks = 2 } = {}) => words(state).filter((x) => x.due != null && x.due <= week + weeks - 1).sort((a, b) => a.due - b.due || (a.day ?? 0) - (b.day ?? 0) || (a.id < b.id ? -1 : 1));

/** The player's answer to a word that falls due: 'keep', 'later' (once) or 'break'; null rubs it out. Nothing moves yet. */
export function answer(state, world, id, how) {
  const x = wordOf(state, id);
  if (!x || x.status !== 'open') return { ok: false, error: 'You hold no such word.' };
  if (how != null && !['keep', 'later', 'break'].includes(how)) return { ok: false, error: 'Keep it, ask for another day, or break it.' };
  if (how === 'later' && x.moved) return { ok: false, error: 'You have asked for another day already.' };
  x.answer = how || null;
  return { ok: true, id, how: x.answer };
}

/**
 * Close a word: 'kept', 'tried', 'broken' or 'lapsed'; or 'later', which moves it to another day, once.
 * Trust, the worth of the player's word, and the list of what the player did to him all follow from here.
 */
export function settle(state, world, id, how) {
  const x = wordOf(state, id);
  if (!x || x.status !== 'open') return null;
  const rel = relOf(state, x.to), C = (state.count ||= {});
  const trust = (n) => { rel.trust = clamp(rel.trust + n, 0, 100); };
  if (how === 'later') {
    if (x.moved) return null;
    const on = dayFor(state, world, { key: `${id}:later`, to: x.to, house: x.house });
    x.moved = state.week; x.due = on.week; x.day = on.day; x.answer = null;
    trust(WORD.moved.trust);
    act(state, x.to, { k: 'moved', n: x.text, ref: id });
    return x;
  }
  if (!['kept', 'tried', 'broken', 'lapsed'].includes(how)) return null;
  x.status = how; x.closedWeek = state.week;
  rel.owedByPlayer = Math.max(0, (rel.owedByPlayer || 0) - 1);
  const E = WORD[how];
  if (E) {
    trust(E.trust);
    if (E.word) C.word = clamp((C.word ?? 50) + E.word, 0, 100);
    if (how === 'broken') {
      (C.shut ||= {})[x.to] = state.week + E.shut;
      if (x.claim) for (const o of state.desk?.twelve || []) if (o.claim === x.claim && o.id !== x.to && !o.gone) { const r = relOf(state, o.id); r.trust = clamp(r.trust + E.claim, 0, 100); }
    }
    act(state, x.to, { k: how, n: x.text, ref: id });
  }
  if (how === 'kept' && state.stats) state.stats.promisesKept++;
  return x;
}

/** Nobody is owed a word that he did not live to hear kept: it lapses, and costs nothing. */
function bury(state, world) { for (const x of words(state)) if (state.npcs?.[x.to]?.status === 'dead' || state.generated?.[x.to]?.status === 'dead') settle(state, world, x.id, 'lapsed'); }

/** The fortnight begins (steps.js, place 1): whoever was asked for another day, or told no to his face, hears it now. */
export function openTurn(state, world) {
  if (!newWeek(state)) return [];
  bury(state, world);
  const out = [];
  for (const x of due(state, world)) if (x.answer === 'later' || x.answer === 'break') { const how = x.answer === 'break' ? 'broken' : 'later'; if (settle(state, world, x.id, how)) out.push({ id: x.id, to: x.to, how }); }
  return out;
}
/** The fortnight is over: a word that was to be kept is kept, and one that nobody answered is broken. Votes are the count's. */
export function closeTurn(state, world) {
  if (!newWeek(state)) return [];
  bury(state, world);
  const out = [];
  for (const x of due(state, world, { weeks: 1 })) { if (x.vote) continue; const how = x.answer === 'keep' ? 'kept' : 'broken'; if (settle(state, world, x.id, how)) out.push({ id: x.id, to: x.to, how }); }
  return out;
}

/** The book as the desk prints it: one line for each word that is out. */
export function book(state, world) {
  return words(state).sort((a, b) => (a.due ?? 1e9) - (b.due ?? 1e9)).map((x) => {
    const name = card(state, world, x.to)?.name || 'somebody';
    const what = String(x.text || '').trim().replace(/\.$/, '');
    const when = x.due == null ? '' : x.day == null ? `, in the week of ${dayLabel(x.due, 0).replace(/^\w+ /, '')}` : `, on ${dayLabel(x.due, x.day)}`;
    return `${name}: ${what || 'your word'}${when}.`;
  });
}
