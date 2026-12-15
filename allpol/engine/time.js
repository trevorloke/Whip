// Calendar and eras (ARCH §3, DESIGN §2.1). Week n starts on 1979-06-04 + 7(n-1), a Monday.
// Dates are ISO strings; arithmetic is on UTC day numbers only. No Date.now(): game time is in the state.

export const START_ISO = '1979-06-04';
export const ELECTION_1979 = '1979-05-22';
const DAY = 86400000;
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON3 = MONTHS.map((m) => m.slice(0, 3));

export const toDay = (iso) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
export const fromDay = (d) => new Date(d * DAY).toISOString().slice(0, 10);
export const addDays = (iso, n) => fromDay(toDay(iso) + n);
const START_DAY = toDay(START_ISO);

export const weekStart = (n) => fromDay(START_DAY + 7 * (n - 1));
export const weekEnd = (n) => fromDay(START_DAY + 7 * (n - 1) + 6);
/** Week number containing an ISO date (dates before the start give week ≤ 0). */
export const weekOf = (iso) => Math.floor((toDay(iso) - START_DAY) / 7) + 1;
export const dowOf = (iso) => DOW[new Date(toDay(iso) * DAY).getUTCDay()];

export function longDate(iso, withDow = true) {
  const d = new Date(toDay(iso) * DAY);
  // Canadian style (owner): "Monday 4 June 1979", never "June 4, 1979"
  const s = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return withDow ? `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()]} ${s}` : s;
}
/** The French long date a Montreal paper prints: "le lundi 4 juin 1979". */
export function longDateFr(iso, withDow = true) {
  const d = new Date(toDay(iso) * DAY);
  const M = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const day = d.getUTCDate() === 1 ? '1er' : String(d.getUTCDate());
  const s = `${day} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return withDow ? `${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getUTCDay()]} ${s}` : s;
}
export function shortDate(iso) {
  const d = new Date(toDay(iso) * DAY);
  return `${d.getUTCDate()} ${MON3[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
const WEEKDAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** A weekday as an offset from Monday: numbers pass through; 'Tuesday', 'Tue' and the like map; anything else is Wednesday. */
export function weekdayIndex(d) {
  if (typeof d === 'number' && Number.isFinite(d)) return Math.max(0, Math.min(6, Math.round(d)));
  const i = WEEKDAY.findIndex((w) => w.slice(0, 3) === String(d || '').slice(0, 3));
  return i >= 0 ? i : 2;
}
/** The date of a weekday in week n (0 = Monday). */
export const dayIso = (n, day = 0) => addDays(weekStart(n), weekdayIndex(day));
/** "Tuesday 9 October": a sitting day on the Order Paper, the House's own way of naming it. */
export function dayLabel(n, day = 0, { year = false } = {}) {
  const d = new Date(toDay(dayIso(n, day)) * DAY);
  return `${WEEKDAY[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ` ${d.getUTCFullYear()}` : ''}`;
}
/** "Mon 15 – Sun 21 October 1979" */
export function weekLabel(n) {
  const a = new Date(toDay(weekStart(n)) * DAY), b = new Date(toDay(weekEnd(n)) * DAY);
  const left = `Mon ${a.getUTCDate()}${a.getUTCMonth() !== b.getUTCMonth() ? ' ' + MONTHS[a.getUTCMonth()] : ''}${a.getUTCFullYear() !== b.getUTCFullYear() ? ' ' + a.getUTCFullYear() : ''}`;
  return `${left} – Sun ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}

/** A turn's dates: '4–17 June 1979' for a two-week turn (the week and the next), else the week's own label. */
export function turnLabel(n, weeks = 2) {
  if (weeks < 2) return weekLabel(n);
  const a = new Date(toDay(weekStart(n)) * DAY), b = new Date(toDay(weekEnd(n + 1)) * DAY);
  const sameM = a.getUTCMonth() === b.getUTCMonth(), sameY = a.getUTCFullYear() === b.getUTCFullYear();
  return `${a.getUTCDate()}${sameM && sameY ? '' : ` ${MONTHS[a.getUTCMonth()]}`}${sameY ? '' : ` ${a.getUTCFullYear()}`}–${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}

/** Calendar weeks since the member's election day (22 May 1979 for the 1979 class), sitting or not. */
export function weeksInHouseAt(n, electedIso = ELECTION_1979) {
  return Math.max(0, Math.floor((toDay(weekStart(n)) - toDay(electedIso)) / 7));
}
export const weeksInHouse = (state) => weeksInHouseAt(state.week, state.player?.electedOn || ELECTION_1979);

/** Era A until the end of November 1982 (DESIGN §2.1). */
export const era = (n) => (weekStart(n) < '1982-12-01' ? 'A' : 'B');

export function quarterOf(n) {
  const iso = weekStart(n);
  return `${iso.slice(0, 4)}Q${Math.floor((+iso.slice(5, 7) - 1) / 3) + 1}`;
}
/** Quarter index in the economy model: 0 = 1979Q1. */
export function quarterIndex(iso) {
  return (+iso.slice(0, 4) - 1979) * 4 + Math.floor((+iso.slice(5, 7) - 1) / 3);
}
export const isFirstWeekOfMonth = (n) => +weekStart(n).slice(8, 10) <= 7;
export const monthOf = (n) => weekStart(n).slice(0, 7);

// Default calendar used when data/calendar-1979.json is absent. 1979 dates are [firm] (DESIGN §2.1:
// Throne Speech 9 Oct 1979; dissolution 14 Dec 1979). 1980-81 sittings are [est] stand-ins used only by the
// code-only continuation of the M0 sims (32nd Parliament opened 14 Apr 1980 [firm]; the rest [est]).
export const DEFAULT_CALENDAR = {
  sittings: [
    { from: '1979-10-09', to: '1979-12-14', session: 1, parliament: 31, conf: 'firm' },
    { from: '1980-04-14', to: '1980-07-11', session: 1, parliament: 32, conf: 'est' },
    { from: '1980-10-06', to: '1980-12-19', session: 1, parliament: 32, conf: 'est' },
    { from: '1981-01-12', to: '1981-03-27', session: 1, parliament: 32, conf: 'est' },
    { from: '1981-04-06', to: '1981-06-26', session: 1, parliament: 32, conf: 'est' },
    { from: '1981-09-14', to: '1981-12-18', session: 1, parliament: 32, conf: 'est' },
  ],
  holidays: [
    { date: '1979-07-01', name: 'Dominion Day', conf: 'firm' },
    { date: '1979-08-06', name: 'Civic Holiday', conf: 'fairly_sure' },
    { date: '1979-09-03', name: 'Labour Day', conf: 'firm' },
    { date: '1979-10-08', name: 'Thanksgiving', conf: 'firm' },
    { date: '1979-11-11', name: 'Remembrance Day', conf: 'firm' },
    { date: '1979-12-25', name: 'Christmas Day', conf: 'firm' },
    { date: '1979-12-26', name: 'Boxing Day', conf: 'firm' },
    { date: '1980-01-01', name: "New Year's Day", conf: 'firm' },
  ],
  caucusDay: 'Wed',
  supplyPeriodEnds: ['12-10', '03-26', '06-30'],
  provincialElections: [{ prov: 'NL', date: '1979-06-18', conf: 'firm' }],
  conf: 'mixed',
};

// The game runs on past the data (owner feedback 7 Dec): after the last dated sitting the House keeps a procedural
// parliamentary year (winter, spring and fall sittings) and the fixed national holidays, to 2079.
const extCache = new WeakMap();
const nthMonday = (y, m, n) => { const d0 = toDay(`${y}-${String(m).padStart(2, '0')}-01`); const dow = new Date(d0 * DAY).getUTCDay(); return fromDay(d0 + ((8 - dow) % 7) + 7 * (n - 1)); };
export function extendCalendar(base) {
  if (!base) return base;
  if (extCache.has(base)) return extCache.get(base);
  const last = (base.sittings || []).reduce((m, x) => (x.to > m ? x.to : m), '1979-01-01');
  const sittings = [...(base.sittings || [])];
  const holidays = [...(base.holidays || [])];
  const lastHol = holidays.reduce((m, x) => (x.date > m ? x.date : m), '1979-01-01');
  for (let y = +last.slice(0, 4) + 1; y <= 2079; y++) {
    sittings.push({ from: nthMonday(y, 1, 3), to: `${y}-03-28`, session: null, parliament: null, conf: 'proc' }, { from: nthMonday(y, 4, 2), to: `${y}-06-27`, session: null, parliament: null, conf: 'proc' }, { from: nthMonday(y, 9, 3), to: `${y}-12-19`, session: null, parliament: null, conf: 'proc' });
  }
  for (let y = +lastHol.slice(0, 4); y <= 2079; y++) {
    for (const h of [{ date: `${y}-01-01`, name: "New Year's Day" }, { date: `${y}-07-01`, name: y >= 1982 ? 'Canada Day' : 'Dominion Day' }, { date: nthMonday(y, 9, 1), name: 'Labour Day' }, { date: nthMonday(y, 10, 2), name: 'Thanksgiving' }, { date: `${y}-11-11`, name: 'Remembrance Day' }, { date: `${y}-12-25`, name: 'Christmas Day' }, { date: `${y}-12-26`, name: 'Boxing Day' }]) if (h.date > lastHol) holidays.push({ ...h, conf: 'proc' });
  }
  const out = { ...base, sittings, holidays };
  extCache.set(base, out);
  return out;
}
const cal = (world) => extendCalendar(world?.calendar || DEFAULT_CALENDAR);

/** Sitting if any weekday of week n falls inside a sitting period. */
export function isSitting(world, n) {
  const mon = toDay(weekStart(n)), fri = mon + 4;
  return cal(world).sittings.some((s) => toDay(s.from) <= fri && toDay(s.to) >= mon);
}
/** Whether the House sits in week n in this game: the calendar's sittings, less any weeks Parliament stood dissolved. */
export function sitsIn(state, world, n) {
  if (!isSitting(world, n)) return false;
  const due = state?.electionDue;
  if (due && n >= (due.calledWeek ?? state.week) && n <= due.week + 3) return false;
  return !(state?.house?.dissolutions || []).some((d) => n >= d.from && n <= d.to);
}
/** The weekdays of week n on which Question Period can sit: sitting days, never the day a session opens mid-week
 * (the Speech from the Throne has the House to itself), Monday to Friday. Empty when the House does not sit. */
export function qpDaysIn(world, n) {
  const s = sittingInfo(world, n);
  if (!s) return [];
  const mon = toDay(weekStart(n)), from = toDay(s.from), to = toDay(s.to);
  const first = from > mon ? from + 1 : mon;
  return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].filter((d, i) => mon + i >= first && mon + i <= to);
}
export function sittingInfo(world, n) {
  const mon = toDay(weekStart(n)), fri = mon + 4;
  return cal(world).sittings.find((s) => toDay(s.from) <= fri && toDay(s.to) >= mon) || null;
}
export function holidaysIn(world, n) {
  const a = weekStart(n), b = weekEnd(n);
  return cal(world).holidays.filter((h) => h.date >= a && h.date <= b);
}

/**
 * The seven days of week n for the desk diary (ARCH §8.2 DiaryDay). `extra` lets callers add dated
 * entries (anchors, votes, deadlines): [{date, time?, label, kind, ref?}].
 */
export function diary(world, n, { sitting = isSitting(world, n), travel = 0, extra = [], member = true, caucus = member } = {}) {
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart(n), i), dow = dowOf(date);
    const entries = [];
    const hol = cal(world).holidays.find((h) => h.date === date);
    if (hol) entries.push({ label: hol.name, kind: 'holiday' });
    if (sitting && !hol && i < 5) {
      if (caucus && dow === (cal(world).caucusDay || 'Wed')) entries.push({ time: '09:30', label: 'National caucus', kind: 'fixed', ref: 'caucus' });
      if (caucus && dow === 'Tue') entries.push({ time: '08:00', label: 'Regional caucus breakfast', kind: 'fixed', ref: 'regional_caucus' });
      entries.push({ time: dow === 'Fri' ? '11:00' : '14:00', label: member ? 'Question Period' : 'Question Period (from the gallery)', kind: 'house', ref: 'qp' });
    }
    if (caucus && !sitting && dow === 'Wed') entries.push({ time: '10:00', label: 'Caucus conference call', kind: 'fixed', ref: 'caucus_phone' });
    if (member && sitting && travel > 0 && dow === 'Fri') entries.push({ time: '17:00', label: `Travel home (${travel} h)`, kind: 'fixed', ref: 'travel' });
    for (const e of extra) if (e.date === date) entries.push({ time: e.time, label: e.label, kind: e.kind || 'event', ref: e.ref });
    days.push({ date, dow, entries });
  }
  return days;
}
