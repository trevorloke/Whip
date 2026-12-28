// The music and how the game chooses it (ui/audio/cues.js for the pools, ui/audio/music.js for the chooser), against
// design/realism/MUSIC-DIRECTION.md: what each scene may play, and the seven rules. No browser and no ears: the chooser
// is a pure machine that is told the time, so a test walks it through an evening of play and reads what it did.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENES } from '../../ui/kit/stage.js';
import { SCENE, SILENT, POOLS, createCues, road } from '../../ui/audio/cues.js';
import { RULES, createConductor, readHeard, writeHeard, HEARD_KEY } from '../../ui/audio/music.js';

const index = JSON.parse(readFileSync(new URL('../../assets/audio/index.json', import.meta.url), 'utf8')).music;
const SHARE_ALIKE = ['keep-on-burning', 'dapper-dan', 'claire-fontaine', 'allons-voir', 'hotcake-syrup'];
const MIN = 60e3, T0 = Date.UTC(2026, 11, 28);
const SUMMER = { phase: 'morning', season: 'summer', weather: 'clear', region: null, place: null, won: null, progress: null, own: null };
const seat = (prov, more) => () => ({ prov, fr: false, month: null, ...more });
/** The wish of one scene, for a player at home in a province. */
const wish = (name, detail = {}, home = seat('ON')) => { const c = createCues(home); c.scene({ ...SUMMER, name, ...detail }); return c.wish(); };
const pool = (...a) => wish(...a).pool;

/** A chooser with a clock, that remembers what it was told to do. */
function rig({ have = (id) => !!index[id], cues = null, heard = {}, save = null } = {}) {
  const log = [];
  const r = { t: T0, log, until: 0 };
  r.c = createConductor({
    heard, have, save, ask: cues ? cues.wish : null,
    act: {
      play: (id, db) => { log.push({ t: r.t, do: 'play', id, db }); r.until = r.t + index[id].seconds * 1000; },
      stop: (secs) => { log.push({ t: r.t, do: 'stop', secs }); r.until = 0; },
      level: (db, secs) => log.push({ t: r.t, do: 'level', db, secs }),
    },
  });
  r.wish = (w) => r.c.wish(w, r.t);
  r.go = (secs, step = 0.25) => { for (const end = r.t + secs * 1000; r.t < end;) { r.t = Math.min(end, r.t + step * 1000); if (r.until && r.t >= r.until) { r.until = 0; log.push({ t: r.t, do: 'ended' }); r.c.ended(r.t); } r.c.tick(r.t); } return r; };
  r.on = () => r.c.state().on;
  r.plays = () => log.filter((e) => e.do === 'play').map((e) => e.id);
  return r;
}
const w = (name, more) => ({ key: name, ...POOLS[name], db: -8, ...more });

test('every scene of the stage has a pool, an explicit silence, or lets what is playing go on', () => {
  const seen = {};
  for (const name of SCENES) {
    if (SCENE[name] === SILENT) { seen[name] = 'goes on'; continue; }
    for (const phase of ['morning', 'afternoon', 'dusk', 'night']) for (const season of ['spring', 'summer', 'autumn', 'winter']) for (const won of [true, false, null]) for (const prov of ['QC', 'ON', 'AB', 'NS', 'YT', null]) for (const [place, progress] of [[null, null], ['rally', 0], ['ballot', 0.5], ['speech', 1]]) {
      const p = wish(name, { phase, season, won, place, progress }, seat(prov));
      if (p === null) { assert.equal(SCENE[name].music, null, `${name} says that what is playing goes on`); seen[name] = 'goes on'; continue; }
      assert.ok(Array.isArray(p.pool) && typeof p.key === 'string', name);
      for (const id of [...p.pool, ...(p.spare || [])]) assert.ok(index[id], `${name}: ${id} is one of the pieces in the library`);
      assert.ok([0, -8].includes(p.db), `${name}: front, or eight decibels under`);
      seen[name] = seen[name] === 'music' || p.pool.length ? 'music' : 'silence';
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), [...SCENES].sort());
  const of = (v) => Object.keys(seen).filter((k) => seen[k] === v).sort();
  assert.deepEqual(of('silence'), ['broadcast', 'division', 'newsstand', 'paper', 'question-period', 'studio'], 'the room carries these');
  assert.deepEqual(of('goes on'), ['settings', 'wait']);
  const used = new Set(Object.values(POOLS).flatMap((p) => p.pool));
  assert.deepEqual([...used].sort(), Object.keys(index).sort(), 'every one of the thirteen has a place');
});

test('what plays where, as the direction lists it', () => {
  const night = { phase: 'night' };
  assert.deepEqual(pool('title'), ['hill-1979']); assert.equal(wish('title').db, 0);
  assert.deepEqual(pool('oath'), ['hill-1979']);
  assert.deepEqual(pool('builder', {}, seat(null)), ['backbench-boogaloo']);
  assert.deepEqual(pool('builder', {}, seat('AB')), ['westbound', 'prairie-highway', 'sundown'], 'once a home province is chosen, its road');
  for (const name of ['hill', 'office', 'messages', 'people', 'polls', 'board', 'thread', 'institution']) {
    assert.deepEqual(pool(name), ['backbench-boogaloo', 'dapper-dan', 'hotcake-syrup'], name);
    assert.deepEqual(pool(name, {}, seat('QC')), ['backbench-boogaloo', 'dapper-dan', 'hotcake-syrup', 'claire-fontaine'], `${name} with a Quebec seat`);
    assert.equal(wish(name).db, -8);
    for (const phase of ['dusk', 'night']) {
      assert.deepEqual(pool(name, { phase }, seat('ON', { month: 12 })), ['valse-soir-de-neige', 'late-sitting'], 'the waltz first from November to March');
      assert.deepEqual(pool(name, { phase }, seat('ON', { month: 7 })), ['late-sitting', 'valse-soir-de-neige', 'sundown'], 'Sundown from May to September');
      assert.deepEqual(pool(name, { phase }, seat('ON', { month: 10 })), ['late-sitting', 'valse-soir-de-neige']);
    }
  }
  assert.deepEqual(pool('house'), []); assert.deepEqual(pool('house', night), ['late-sitting']);
  for (const name of ['question-period', 'division', 'newsstand', 'paper', 'broadcast', 'studio']) for (const phase of ['morning', 'night']) assert.deepEqual(pool(name, { phase }), [], name);
  const QC = ['allons-voir', 'claire-fontaine'], WEST = ['westbound', 'prairie-highway', 'sundown'], EAST = ['hotcake-syrup', 'sundown', 'westbound'];
  for (const name of ['travel', 'campaign']) {
    for (const [region, want] of [['QC', QC], ['NB-fr', QC], ['ON-fr', QC], ['MB', WEST], ['SK', WEST], ['AB', WEST], ['BC', WEST], ['ON', EAST], ['NB', EAST], ['NS', EAST], ['PE', EAST], ['NL', EAST], ['YT', []], ['NT', []]]) {
      assert.deepEqual(pool(name, { region }), want, `${name} in ${region}`);
      assert.deepEqual(pool(name, {}, seat(region.slice(0, 2), { fr: region.endsWith('-fr') })), want, `${name}: a screen that sends no region falls back to the home province (${region})`);
    }
    assert.deepEqual(pool(name, { region: 'QC', ...night }), [...QC, 'valse-soir-de-neige']);
    assert.equal(wish(name, { region: 'QC' }).arrive, true, 'in front on arrival');
    for (const place of ['rally', 'tour']) { const p = wish(name, { region: 'QC', place }); assert.deepEqual([p.pool, p.db, p.now], [['arena-lights', 'keep-on-burning'], 0, true]); }
  }
  assert.deepEqual(pool('convention'), ['keep-on-burning']); assert.equal(wish('convention').db, 0);
  assert.deepEqual(pool('convention', { place: 'ballot' }), ['arena-lights']);
  for (const place of ['speech', 'count']) assert.deepEqual(pool('convention', { place }), []);
  assert.deepEqual(pool('election-night'), [], 'the television and the room until the first seat');
  assert.deepEqual(pool('election-night', { progress: 0.1 }), ['arena-lights']); assert.equal(wish('election-night', { progress: 0.1 }).db, -8);
  assert.deepEqual(pool('results', { won: true }), ['keep-on-burning']); assert.equal(wish('results', { won: true }).db, 0);
  const lost = wish('results', { won: false }); assert.deepEqual([lost.pool, lost.db, lost.room, lost.cut], [['valse-soir-de-neige'], -8, 2, true]);
  assert.deepEqual(pool('results'), []);
  assert.deepEqual(pool('review'), ['backbench-boogaloo', 'dapper-dan', 'hotcake-syrup']);
  const c = createCues(seat('ON')); c.scene({ ...SUMMER, name: 'results', won: false }); c.scene({ ...SUMMER, name: 'review' });
  assert.deepEqual(c.wish().pool, ['claire-fontaine'], 'the morning after a loss');
  c.scene({ ...SUMMER, name: 'office' }); c.scene({ ...SUMMER, name: 'review' });
  assert.deepEqual(c.wish().pool, ['backbench-boogaloo', 'dapper-dan', 'hotcake-syrup'], 'and only that morning');
  assert.deepEqual([wish('ending').pool, wish('ending').once, wish('ending').db], [['hill-1979'], true, -8]);
  assert.equal(road('north'), 'none'); assert.equal(road('region-quebec'), 'quebec'); assert.equal(road('NT-Yukon'), 'none');
});

test('with any one of the five share-alike recordings taken away, every pool still plays something', () => {
  for (const gone of SHARE_ALIKE) {
    assert.ok(index[gone], gone);
    for (const [name, p] of Object.entries(POOLS)) {
      if (!p.pool.length) continue;
      const r = rig({ have: (id) => id !== gone && !!index[id] });
      r.wish(w(name)); r.go(6);
      assert.ok(r.on() && r.on() !== gone, `${name} without ${gone}`);
    }
  }
  for (const [name, p] of Object.entries(POOLS)) { const r = rig(); r.wish(w(name)); r.go(6); assert.equal(r.on(), p.pool[0] || null, `${name}: its first choice when nothing has been heard, and a spare never while the pool has a file`); }
});

test('a scene must last four seconds, a piece that fits carries on, and a change is two and a half seconds of fade and one and a half of room', () => {
  const r = rig();
  r.wish(w('day')); r.go(3.75); assert.equal(r.on(), null, 'not yet'); r.go(0.5); assert.equal(r.on(), 'backbench-boogaloo');
  r.go(20); r.wish(w('none')); r.go(3); r.wish(w('day')); r.go(10);
  assert.deepEqual(r.log.map((e) => e.do).filter((d) => d !== 'level'), ['play'], 'three seconds in the paper do not touch it');
  r.wish(w('builder')); r.go(10); assert.equal(r.log.filter((e) => e.do === 'stop').length, 0, 'the same piece is in the new pool');
  r.wish(w('night')); const at = r.t; r.go(12);
  const [stop, play] = r.log.slice(-2);
  assert.deepEqual([stop.do, stop.t - at, stop.secs], ['stop', 4000, 2.5]);
  assert.deepEqual([play.do, play.id, play.t - stop.t], ['play', 'late-sitting', 4000]);
  r.wish(w('title', { db: 0, now: true })); assert.equal(r.log.at(-1).do, 'stop', 'the title acts at once'); r.go(4.25);
  assert.deepEqual([r.on(), r.log.at(-1).db], ['hill-1979', 0]);
});

test('a piece plays through once, then the room is alone for 100 to 200 seconds, then the one heard longest ago; nothing returns within ten minutes unless its pool holds nothing else, and the desk is never silent for much over four minutes', () => {
  const r = rig(); r.wish(w('day')); r.go(90 * 60);
  const plays = r.log.filter((e) => e.do === 'play'), ends = r.log.filter((e) => e.do === 'ended');
  assert.deepEqual(plays.slice(0, 6).map((e) => e.id), ['backbench-boogaloo', 'dapper-dan', 'hotcake-syrup', 'backbench-boogaloo', 'dapper-dan', 'hotcake-syrup']);
  for (let i = 1; i < plays.length; i++) {
    const gap = plays[i].t - ends[i - 1].t;
    assert.ok(gap >= RULES.rest[0], `the room alone for ${gap / 1000} s`);
    const before = plays.slice(0, i).findLast((e) => e.id === plays[i].id);
    if (before) assert.ok(plays[i].t - before.t >= RULES.again);
    assert.ok(gap <= 250e3, `three pieces for the desk: the room alone for ${gap / 1000} s`); // ten minutes, less two short pieces and two short rests
  }
  const two = rig(); two.wish(w('night')); two.go(60 * 60);
  const heardAt = two.log.filter((e) => e.do === 'play').map((e) => e.t), over = two.log.filter((e) => e.do === 'ended').map((e) => e.t);
  for (let i = 1; i < heardAt.length; i++) assert.ok(heardAt[i] - over[i - 1] <= 6 * 60e3, `a pool of two: ${((heardAt[i] - over[i - 1]) / 60e3).toFixed(1)} minutes alone`);
  const one = rig(); one.wish(w('sitting')); one.go(20 * 60);
  assert.ok(one.plays().length >= 4 && one.plays().every((id) => id === 'late-sitting'), 'the evening sitting has one piece, and it returns after its rest');
  assert.equal(r.log.filter((e) => e.do === 'stop').length, 0, 'nothing is cut');
});

test('front on arrival, then under; a rally in front; a loss waits two seconds; a fall mutes and then the theme plays to its end; the ending is heard once', () => {
  const r = rig();
  r.wish(w('west', { key: 'road AB', arrive: true })); r.go(5); assert.equal(r.log.at(-1).db, 0, 'in front');
  r.go(30); assert.deepEqual([r.log.at(-1).do, r.log.at(-1).db], ['level', -8]);
  r.wish(w('rally', { db: 0, now: true })); r.go(5); assert.deepEqual([r.on(), r.log.at(-1).db], ['arena-lights', 0]);
  const c = createCues(seat('ON')); c.scene({ ...SUMMER, name: 'election-night' });
  const lost = c.moment({ name: 'declared', won: false }).music; let at = r.t; r.wish(lost); r.go(3);
  assert.deepEqual([r.log.at(-1).id, r.log.at(-1).db], ['valse-soir-de-neige', -8]); assert.ok(r.log.at(-1).t - at >= 2000, 'two seconds of nothing first');
  r.wish(w('day')); r.go(60); assert.equal(r.on(), 'valse-soir-de-neige', 'ordinary scenes do not cut a verdict short');
  at = r.t; r.wish(c.moment({ name: 'government-falls' }).music); r.go(3);
  assert.deepEqual([r.on(), r.log.at(-1).db], ['hill-1979', 0]); assert.ok(r.log.at(-1).t - at >= 2000 && r.log.at(-1).t - at <= 2500);
  r.wish(w('day')); r.go(60); assert.equal(r.on(), 'hill-1979'); r.go(400); assert.equal(r.plays().at(-1), 'backbench-boogaloo', 'then the scene has its own again');
  r.wish(wish('ending')); r.go(4); assert.equal(r.on(), null, 'the bell, and silence'); r.go(4); assert.equal(r.on(), 'hill-1979');
  const n = r.plays().length; r.go(60 * 60); assert.equal(r.plays().length, n, 'once');
});

test('a file that cannot be had is not marked as heard and another is tried; switching the music off and on again brings a piece at once', () => {
  let ok = false; const r = rig({ have: (id) => ok || id !== 'backbench-boogaloo' });
  ok = true; r.wish(w('day')); r.go(5); assert.equal(r.on(), 'backbench-boogaloo');
  ok = false; r.until = 0; r.c.failed(r.t); r.go(3); assert.equal(r.on(), 'dapper-dan');
  r.c.halt(r.t); r.go(5); r.c.wake(r.t); r.go(0.5); assert.ok(r.on(), 'music again without waiting out a rest');
});

test('the history is kept between visits, and a store that refuses is no error', () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const a = rig({ heard: readHeard(store), save: (h) => writeHeard(h, store) }); a.wish(w('day')); a.go(10); assert.equal(a.on(), 'backbench-boogaloo');
  assert.deepEqual(Object.keys(JSON.parse(box.get(HEARD_KEY))), ['backbench-boogaloo']);
  const b = rig({ heard: readHeard(store) }); b.t = a.t + 5000; b.wish(w('day')); b.go(10); assert.equal(b.on(), 'dapper-dan', 'a reload does not start the same piece again');
  const no = { getItem() { throw new Error('refused'); }, setItem() { throw new Error('refused'); } };
  assert.deepEqual(readHeard(no), {}); assert.doesNotThrow(() => writeHeard({ a: 1 }, no));
  assert.deepEqual(readHeard({ getItem: () => '{"a":"x","b":5}' }), { b: 5 });
});

/** An evening of play: 200 scene changes, from a fixed list of numbers. Returns everything the chooser did. */
function walk(seed) {
  let n = seed; const rnd = () => ((n = (Math.imul(n, 1103515245) + 12345) >>> 0) / 2 ** 32), one = (a) => a[Math.floor(rnd() * a.length)];
  let now = seat('ON', { month: 6 });
  const cues = createCues(() => now()), r = rig({ cues }), PHASES = ['morning', 'afternoon', 'dusk', 'night'];
  let changes = 0, carried = 0;
  for (let i = 0; i < 200; i++) {
    if (i % 50 === 25) now = seat(one(['QC', 'AB', 'NS', 'ON']), { month: 1 + Math.floor(rnd() * 12) });
    const phase = PHASES[Math.floor(i / 8) % 4], name = rnd() < 0.7 ? one(['office', 'board', 'thread', 'messages', 'people', 'hill', 'polls']) : one(SCENES);
    const plan = cues.scene({ ...SUMMER, name, phase, region: rnd() < 0.5 ? one(['QC', 'AB', 'NS', 'YT']) : null, won: one([true, false, null]), progress: rnd() < 0.5 ? 0.3 : null });
    const on = r.on(), from = r.log.length, p = plan?.music;
    r.wish(p); r.go(5 + rnd() * 85);
    changes++;
    // a piece that fits the new scene is never cut: either it plays on, or it has ended by itself
    if (on && p && !p.cut && (p.pool.includes(on) || p.keep?.includes(on))) {
      const next = r.log.slice(from).find((e) => e.do !== 'level');
      assert.ok(!next || next.do === 'ended', `change ${i} (${name}): ${on} fits and was ${next?.do}`); carried++;
    }
    for (const e of r.log.slice(from).filter((x) => x.do === 'play')) {
      const before = r.log.filter((x) => x.do === 'play' && x.id === e.id && x.t < e.t).at(-1);
      const choices = r.c.state().plan.pool;
      if (before && e.t - before.t < RULES.again) assert.equal(choices.length, 1, `change ${i} (${name}): ${e.id} again after ${((e.t - before.t) / MIN).toFixed(1)} minutes`);
    }
  }
  return { log: r.log, changes, carried, minutes: (r.t - T0) / MIN };
}

test('a walk of 200 scene changes: no piece that fits is cut, none comes back within ten minutes unless it is alone in its pool, and the same walk gives the same picks', () => {
  for (const seed of [1979, 7, 4242]) {
    const a = walk(seed), b = walk(seed), plays = a.log.filter((e) => e.do === 'play');
    assert.equal(a.changes, 200); assert.deepEqual(a.log, b.log);
    assert.ok(a.carried >= 30 && plays.length >= 20, `it did play (${plays.length}) and did carry on (${a.carried})`);
    console.log(`walk ${seed}: ${a.minutes.toFixed(0)} minutes, ${plays.length} pieces (${new Set(plays.map((e) => e.id)).size} different), carried across ${a.carried} changes of scene, faded for a new scene ${a.log.filter((e) => e.do === 'stop').length} times`);
  }
});
