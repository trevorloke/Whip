// The story clock (style bible 2, section 3, rules 5 and 6; ui/kit/clock.js): the phase from the hours the player has
// planned, the season from the game's date, and one draw of the weather a turn from the save's own seed. It reads the
// state and writes nothing. Plain node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { storyClock, seasonOf, plannedShare, phaseAt, weatherOf, SKY, PHASES, SEASONS, WEATHERS } from '../../ui/kit/clock.js';

/** Freeze a state to its last leaf, so any write in the clock throws. */
const deep = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(deep); Object.freeze(x); } return x; };
const open = (hours, more = {}) => deep({ week: 1, phase: 'open', seed: 31, settings: { turnWeeks: 2 }, player: { hours: { free: 112, plan: [], talkHours: 0, cardHours: 0, ...hours } }, ...more });

test('the phase: morning under a third of the free hours planned, afternoon under two thirds, dusk from there', () => {
  assert.deepEqual([...PHASES], ['morning', 'afternoon', 'dusk', 'night']);
  const table = [[0, 'morning'], [37, 'morning'], [37.3, 'morning'], [112 / 3, 'afternoon'], [38, 'afternoon'], [74, 'afternoon'], [224 / 3, 'dusk'], [75, 'dusk'], [112, 'dusk'], [140, 'dusk']];
  for (const [h, phase] of table) {
    assert.equal(storyClock(open({ plan: [{ activityId: 'casework', hours: h }] })).phase, phase, `${h} of 112 hours`);
  }
  // a plan of several rows, talk and cards all count, and rounding does not hold back a third
  assert.equal(storyClock(open({ plan: [{ hours: 20 }, { hours: 20 }], talkHours: 20, cardHours: 15 })).phase, 'dusk');
  assert.equal(phaseAt(0.1 + 0.2 + 1 / 3 - 0.3), 'afternoon');
  assert.equal(plannedShare(open({ free: 0, plan: [{ hours: 4 }] })), 0, 'no free hours at all: nothing is planned');
  for (const bad of [null, {}, { player: null }, { player: { hours: { free: 'x', plan: 'y' } } }, { player: { hours: { free: 10, plan: [null, { hours: 'z' }] } } }]) assert.equal(plannedShare(bad), 0);
});

test('the phase: a turn that is done, and a title with no game, stand in the morning; night is handed over by End the turn', () => {
  for (const phase of ['done', 'review', undefined]) assert.equal(storyClock(open({ plan: [{ hours: 112 }] }, { phase })).phase, 'morning', String(phase));
  assert.deepEqual(storyClock(null), { phase: 'morning', season: 'summer', weather: 'clear' }, 'no game: 4 June 1979');
  assert.deepEqual(storyClock(Object.freeze({ week: 1 })), { phase: 'morning', season: 'summer', weather: 'clear' });
});

test('the season: from the game\'s date, with snow on the ground from December to March', () => {
  assert.deepEqual([...SEASONS], ['spring', 'summer', 'autumn', 'winter']);
  const byMonth = ['winter', 'winter', 'winter', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
  byMonth.forEach((s, i) => { for (const day of ['01', '15', '28']) assert.equal(seasonOf(`1981-${String(i + 1).padStart(2, '0')}-${day}`), s, `month ${i + 1}`); });
  for (const bad of [null, '', 'June', '1979', '1979-13-01']) assert.equal(seasonOf(bad), 'summer');
  // the date of the state, or the date its week starts on
  assert.equal(storyClock({ week: 1, date: '1980-01-14' }).season, 'winter');
  for (const [week, s] of [[14, 'autumn'], [27, 'winter'], [44, 'winter'], [45, 'spring'], [53, 'summer']]) assert.equal(storyClock({ week }).season, s, `week ${week}`);
});

test('the weather: one draw a turn from the save\'s seed; clear on the first turn; snow in winter alone', () => {
  assert.deepEqual([...WEATHERS], ['clear', 'overcast', 'rain', 'snow']);
  for (const [season, sky] of Object.entries(SKY)) {
    assert.ok(SEASONS.includes(season));
    assert.ok(Math.abs(Object.values(sky).reduce((a, b) => a + b, 0) - 1) < 1e-9, `${season} adds up`);
    assert.equal('snow' in sky, season === 'winter');
  }
  for (let seed = 0; seed < 50; seed++) assert.equal(weatherOf(seed, 0, 'winter'), 'clear', 'the first turn of any game');
  // the shares hold over many saves and turns
  for (const season of SEASONS) {
    const n = {}; let all = 0;
    for (let seed = 1; seed <= 200; seed++) for (let turn = 1; turn <= 20; turn++) { const w = weatherOf(seed, turn, season); n[w] = (n[w] || 0) + 1; all++; }
    for (const [w, share] of Object.entries(SKY[season])) assert.ok(Math.abs(n[w] / all - share) < 0.03, `${season} ${w}: ${(n[w] / all).toFixed(3)} for ${share}`);
    assert.deepEqual(Object.keys(n).sort(), Object.keys(SKY[season]).sort());
  }
  // both weeks of a fortnight have one sky, and the turn after it may have another
  const sky = (week) => storyClock({ week, seed: 31, settings: { turnWeeks: 2 } }), at = (week) => sky(week).weather;
  for (let w = 1; w < 120; w += 2) if (sky(w).season === sky(w + 1).season) assert.equal(at(w), at(w + 1), `weeks ${w} and ${w + 1}`);
  assert.ok(new Set(Array.from({ length: 60 }, (_, i) => at(1 + i * 2))).size >= 3, 'the sky changes over a game');
});

test('purity: the same state gives the same clock, it writes nothing, and it asks neither the wall clock nor chance', () => {
  const real = { now: Date.now, random: Math.random };
  Date.now = () => { throw new Error('the wall clock'); };
  Math.random = () => { throw new Error('chance'); };
  try {
    for (let week = 1; week < 200; week += 7) {
      const s = open({ plan: [{ activityId: 'a', hours: week % 112 }] }, { week });
      const a = storyClock(s), b = storyClock(s);
      assert.deepEqual(a, b);
      assert.ok(PHASES.includes(a.phase) && SEASONS.includes(a.season) && WEATHERS.includes(a.weather));
    }
  } finally { Object.assign(Date, { now: real.now }); Object.assign(Math, { random: real.random }); }
});
