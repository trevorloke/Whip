// The story clock (style bible 2, section 3, rules 5 and 6). storyClock(state) says what light and what season
// the story stands in. It reads the state and writes nothing; it books nothing.
//
// This is the first, small version: the season comes from the game date; the phase is always "morning" and the
// weather always "clear". The full clock (phase from the hours planned and the end of the turn, a seeded draw of
// weather each turn) replaces the body of storyClock() without changing what it returns.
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

/** storyClock(state) → { phase, season, weather }. With no game (the title) it is a summer morning: 4 June 1979. */
export function storyClock(state) {
  const week = Math.max(1, Math.floor(Number(state?.week) || 1));
  return { phase: 'morning', season: seasonOf(weekStart(week)), weather: 'clear' };
}
