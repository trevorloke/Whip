// The seams of a turn (GAME-DIRECTION.md Appendix 3). The new rules are called from here and from nowhere else: at seven
// places in each week, and once at the end of the fortnight. turn.js and continuity.js call place(); a batch that builds
// a rule fills in its own module, and edits neither them nor the order below.
//
//   1      before the first week of a fortnight: the answers given at the desk are taken into the week
//   2      right after the fixed blocks: the claims are resolved from the hours
//   3      before posts and committees are filled: what is lost, and what the five decide
//   4      right after them: nothing of the old rounds
//   5      before the bells: words given for the vote, evenings nobody played, the player's own vote
//   6      before an election is counted: what the campaign was worth at home
//   7      after it is counted, before a government is formed: seat, posts and rivals follow the result
//   end    after the second week: what people did, the calendar, the next deal, the morning page
//
// The numbers are names. In a week they come in the order 1, 2, 5, 3, 4, 6, 7: the bells ring before the posts are filled.
// None of it happens in a game with the old rules: newWeek(state) answers that one question, everywhere.
import { newWeek } from './rules/claims.js';
import * as level from './rules/level.js';
import * as acts from './acts.js';
import * as word from './word.js';
import * as count from './count.js';
import * as backbench from './backbench.js';
import * as claims from './claims.js';
import * as twelve from './twelve.js';
import * as asks from './asks.js';
import * as contests from './contests.js';
import * as question from './question.js';
import * as rivals from './rivals.js';
import * as calendar from './calendar.js';
import * as next from './next.js';
import * as morning from './morning.js';
import * as opening from './opening.js';
import * as argue from './argue.js';
import * as cause from './cause.js';
import * as hardone from './hardone.js';
import * as habits from './habits.js';
import * as closing from './closing.js';
import { playerNeeded } from './turn.js';
import { partyName } from './parties.js';

export { newWeek };

/** Every part of the state that the new rules keep, each made by its own module when it is missing. */
const membershipOf = (state) => state.membership || null;
const PARTS = { level, acts, word, claims, count, backbench, twelve, asks, contests, question, rivals, calendar, next, morning, opening, argue, cause, hardone, habits, closing };
/** Called each time a game is opened, new or old (api.js Game). It adds what is missing and changes nothing else. */
export function ensureAll(state, world) { if (!state?.player) return state; for (const m of Object.values(PARTS)) m.ensure(state, world); return state; }
/** Turn the new rules on in a game that has none yet: before its first day, or in a test. */
export function begin(state, world) { claims.begin(state, world); return ensureAll(state, world); }

/**
 * A new character takes up the story in the same world (api.js succeed): what the new rules kept was about the one before,
 * and goes with that life. A game with the old rules stays with them.
 */
export function startOver(state, world) { for (const k of ['count', 'desk', 'contests', 'acts']) delete state[k]; begin(state, world); }
/** The desk of the first fortnight: the twelve, what is counted first, and who comes (api.js newGame). */
export function firstDay(state, world) { if (!newWeek(state)) return; const week = state.week; twelve.make(state, world); calendar.due(state, world, { week }); asks.deal(state, world, { week }); }

/** Who keeps this count: a vote in the House, a small count, or a Question. All three answer alike (`count` in Appendix 3). */
export const keeperOf = (state, id) => (contests.holds(state, id) ? contests : question.holds(state, id) ? question : count);

/**
 * One of the seven places. o is what the caller knows: {hold, half} for the week; {result} at place 7.
 * Place 3 returns {assign}: the committees are filled this week; place 4 the rounds that ran (none); place 6 the points
 * for the count, or null.
 */
export function place(n, state, world, o = {}) {
  if (!newWeek(state)) return null;
  switch (n) {
    case 1: asks.openTurn(state, world); claims.openTurn(state, world); return null;
    case 2: claims.resolve(state, world, o); return null;
    case 3: { const r = claims.settle(state, world, o); contests.decide(state, world, o); question.decide(state, world, o); return { assign: !!r?.assign }; }
    case 4: return [];
    case 5: count.ready(state, world, o); return null;
    case 6: return claims.beforeElection(state, world) || null;
    case 7: claims.afterElection(state, world, o.result); return null;
    default: throw new Error(`There is no place ${n} in a week.`);
  }
}

/** The fortnight is over, both weeks of it (api.js and forward.js call this once, before the turn is told). */
export function endOfFortnight(state, world) {
  if (!newWeek(state) || state.ending) return null;
  asks.closeTurn(state, world);
  twelve.settle(state, world);
  rivals.act(state, world);
  cause.step(state, world);
  // the desk of the fortnight that opens: its first week is still to come (api.js nextWeek)
  calendar.due(state, world, { week: state.week + 1 });
  asks.deal(state, world, { week: state.week + 1 });
  return null;
}

/**
 * Does the week that is open now hold something the player must be there for, before it is written? A count, in either
 * week. In the second week, which opens without a new desk, also a day that has a scene of its own: an election night, a
 * convention, a hearing. In the first week the desk itself was open, and such a day was played from there.
 * @returns {{pause: string, kind: 'count'|'day', line: string|null, week: number}|null}
 */
export function pauseFor(state, world, { half = 1 } = {}) {
  const week = state.week;
  const id = count.waits(state, world, week) || contests.waits(state, world, week);
  if (id) return { pause: id, kind: 'count', line: null, week };
  if (half === 1 || state.desk?.half?.seen === week) return null;       // the day has been shown, and the player goes on from it
  const line = dayOf(state, world, week);
  return line ? { pause: `day:${week}`, kind: 'day', line, week } : null;
}
/** The day in this week that the player has a part in, in words, or null. Votes in the House are the count's (count.js). */
function dayOf(state, world, week) {
  const need = playerNeeded(state, world, week, { votes: !count.HOLDS_VOTES });
  if (need) return need;
  const conv = (state.conventions?.list || []).find((c) => !['held', 'cancelled'].includes(c.status) && c.week === week && c.host);
  if (conv) return `The ${partyName(state, conv.party)} convention opens in ${conv.host.name}.`;
  return membershipOf(state)?.case?.hearingWeek === week && !membershipOf(state).case.decided ? 'Your caucus hearing.' : null;
}
