// The story clock (style bible 2, section 3, rules 5 and 6). storyClock(state) says what light, what season and what
// weather the story stands in. It reads the state and writes nothing; it books nothing.
//
//   phase    how far the player has planned the fortnight: morning under a third of the free hours, afternoon under
//            two thirds, dusk from there; night from End the turn until the report lands. The state does not say that
//            the turn is being written (the engine changes it only at the end), so End the turn hands the night over
//            itself, as the detail of the scene it holds (ui/screens/office.js, ui/screens/week.js). The report, and
//            the turn after it with nothing planned yet, are the morning.
//   season   from the game's date.
//   weather  one draw a turn from the save's own seed, so a redraw, a reload and a second look agree. The first turn
//            of a game is always clear. Snow falls only from December to March.
import { weekStart } from '../../engine/time.js';

export const PHASES = Object.freeze(['morning', 'afternoon', 'dusk', 'night']);
export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
export const WEATHERS = Object.freeze(['clear', 'overcast', 'rain', 'snow']);

/** The season of an ISO date in Ottawa: snow on the ground from December to March. month is read from the date. */
export function seasonOf(iso) {
  const m = Number(String(iso || '').slice(5, 7)); // 1 to 12
  if (!(m >= 1 && m <= 12)) return 'summer';
  if (m === 12 || m <= 3) return 'winter';
  if (m <= 5) return 'spring';
  if (m <= 8) return 'summer';
  return 'autumn';
}

/** What the sky may do in each season, in the order the draw reads it: shares of 1. */
export const SKY = Object.freeze({
  winter: Object.freeze({ clear: 0.42, overcast: 0.28, snow: 0.3 }),
  spring: Object.freeze({ clear: 0.48, overcast: 0.27, rain: 0.25 }),
  summer: Object.freeze({ clear: 0.64, overcast: 0.2, rain: 0.16 }),
  autumn: Object.freeze({ clear: 0.44, overcast: 0.28, rain: 0.28 }),
});

const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
/** The share of the free hours already spoken for: the plan, conversations and cards. 0 with no free hours at all. */
export function plannedShare(state) {
  const h = state?.player?.hours;
  const free = num(h?.free);
  if (!free) return 0;
  const plan = (Array.isArray(h.plan) ? h.plan : []).reduce((n, a) => n + num(a?.hours), 0);
  return Math.min(1, (plan + num(h.talkHours) + num(h.cardHours)) / free);
}

/** The phase for a share of the hours planned. A hair of slack, so that 33.3 of 100 hours is not "a third". */
export const phaseAt = (share) => (share < 1 / 3 - 1e-9 ? 'morning' : share < 2 / 3 - 1e-9 ? 'afternoon' : 'dusk');

/** A number in [0, 1) from a string: the same string, the same number (FNV-1a, then one round of mixing). */
function draw(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The weather of a turn: seed (the save's), turn (0 for the first of a game) and season. */
export function weatherOf(seed, turn, season) {
  if (!(turn > 0)) return 'clear';
  let x = draw(`${seed}:${turn}:weather`);
  for (const [name, share] of Object.entries(SKY[season] || SKY.summer)) { x -= share; if (x < 0) return name; }
  return 'overcast';
}

/** storyClock(state) → { phase, season, weather }. With no game (the title) it is a summer morning: 4 June 1979. */
export function storyClock(state) {
  const week = Math.max(1, Math.floor(Number(state?.week) || 1));
  const span = Math.max(1, Math.min(4, Math.floor(Number(state?.settings?.turnWeeks ?? 2)) || 2));
  const season = seasonOf(state?.date || weekStart(week));
  return {
    phase: state?.phase === 'open' ? phaseAt(plannedShare(state)) : 'morning',
    season,
    weather: weatherOf(state?.seed ?? 0, Math.floor((week - 1) / span), season),
  };
}
