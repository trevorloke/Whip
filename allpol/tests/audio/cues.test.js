// The cue table (ui/audio/cues.js; style bible 2, section 11.3) checked without a browser and without ears:
// every scene and every moment of the stage seam is named in it, every id it names has its file in the library, and
// the plan it hands the engine follows the rules:
// the day and night music swap on the lamp, a division has its bells and no music, the count brings the music in with
// the first seat, Settings keeps what was playing. The pools themselves, scene by scene, and how a piece is chosen are
// in music.test.js. The engine's size and its manners are held here too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { SCENES, MOMENTS } from '../../ui/kit/stage.js';
import { SCENE, MOMENT, POOLS, SILENT, createCues } from '../../ui/audio/cues.js';

const root = new URL('../../', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
const index = json('assets/audio/index.json');
const assets = json('design/realism/assets.json');
const day = { name: 'office', phase: 'morning', season: 'summer', weather: 'clear' };
const WON = [true, false, null];

/** Every id a moment's row can name, whatever the detail says. */
function idsOfMoment(row) {
  const out = new Set();
  const rows = typeof row === 'function' ? [true, false, null].flatMap((won) => [true, false].flatMap((own) => ['call', null].map((place) => row({ won, own, place })))) : [row];
  for (const r of rows) { if (r === SILENT) continue; for (const id of [].concat(r.sfx || [])) out.add(id); }
  return out;
}

test('every scene of the seam has a row: a rule for its music, a room, or "silent" for a scene with nothing of its own', () => {
  assert.deepEqual(Object.keys(SCENE).sort(), [...SCENES].sort());
  for (const name of SCENES) {
    const row = SCENE[name];
    if (row === SILENT) continue;
    assert.ok(row.music === null || typeof row.music === 'string', `${name}: how it chooses, or null for what is playing goes on`);
    assert.ok(['desk', 'out', 'road'].includes(row.room) || Array.isArray(row.room), `${name}: a room`);
  }
  assert.equal(SCENE.settings, SILENT, 'Settings has no sound of its own');
  for (const quiet of ['question-period', 'division', 'newsstand', 'paper', 'broadcast', 'studio']) assert.equal(SCENE[quiet].music, 'none', `${quiet} has no music`);
  assert.equal(SCENE.wait.music, null, 'while the turn resolves, what is playing goes on');
});

test('every moment of the seam has a row: an effect, a rule, a quiet, or "silent"', () => {
  assert.deepEqual(Object.keys(MOMENT).sort(), [...MOMENTS].sort());
  for (const name of MOMENTS) {
    const row = MOMENT[name];
    for (const won of WON) {
      const r = typeof row === 'function' ? row({ name, won, own: true, place: null }) : row;
      assert.ok(r === SILENT || r.sfx || r.rule || r.mute || r.room, `${name}: an effect, a rule, a quiet, a bed or silent`);
      if (r !== SILENT && r.rule) assert.ok(['hush', 'fall'].includes(r.rule), `${name}: a rule the engine knows`);
    }
  }
  assert.equal(MOMENT.order.rule, 'hush', 'order is the room falling quiet, not a gavel');
  assert.equal(MOMENT.typing.gap, 0.5, 'a line break sounds at most twice a second');
});

test('every id the table names is in the library with its file on the disk; nothing in the library is left unheard', () => {
  const named = new Set(Object.values(POOLS).flatMap((p) => [...p.pool, ...(p.spare || [])]));
  for (const row of Object.values(SCENE)) {
    if (row === SILENT) continue;
    if (row.lead) named.add(row.lead);
    if (Array.isArray(row.room)) row.room.forEach((id) => named.add(id));
  }
  for (const row of Object.values(SCENE)) if (row !== SILENT && row.step) named.add(row.step);
  for (const row of Object.values(MOMENT)) { idsOfMoment(row).forEach((id) => named.add(id)); if (row.room) named.add(row.room); }
  // what the plans themselves can name, over every scene, hour, season, weather and result
  const live = new Set();
  for (const name of SCENES) for (const phase of ['morning', 'night']) for (const season of ['summer', 'winter']) for (const weather of ['clear', 'rain']) for (const won of WON) for (const region of ['ON', 'YT']) {
    const c = createCues();
    for (const p of [c.scene({ name, phase, season, weather, won, region }), c.moment({ name: 'bells' }).plan, c.moment({ name: 'death' }) && c.scene({ name: 'ending', phase, season, weather, won })]) {
      if (!p) continue;
      p.music?.pool.forEach((id) => live.add(id));
      p.room.forEach((id) => live.add(id));
    }
  }
  const all = new Set([...named, ...live]);
  assert.deepEqual([...all].filter((id) => !index.music[id] && !index.sfx[id]).sort(), [], 'ids with no file');
  for (const id of all) for (const f of [index.music[id] || index.sfx[id]].flatMap((e) => [e, ...(e.takes || [])])) assert.ok(statSync(new URL('assets/audio/' + f.file, root)).size === f.bytes, `${f.file} is on the disk, whole`);
  assert.deepEqual([...Object.keys(index.music), ...Object.keys(index.sfx)].filter((id) => !all.has(id)), [], 'files that no scene and no moment plays');
  console.log(`the table names ${all.size} pieces, effects and beds, and every one has its file`);
});

test('what the plan asked for and the game has not: only the two rules, the cues the owner dropped and the bed under the headlines', () => {
  const missing = assets.sound_effects.effects.map((e) => e.id).filter((id) => !index.sfx[id]);
  assert.deepEqual(missing.sort(), ['house-hush', 'silence-2s'], 'both are rules of the engine, not files');
  assert.ok(!index.sfx.gavel, 'no gavel: no source was found that the Commons used one in 1979');
});

const first = (plan) => plan.music.pool[0];
test('the working screens: the day pool until dusk, the night pool after it, and they swap on lamp-on and lamp-off', () => {
  const DAY = 'backbench-boogaloo', NIGHT = 'late-sitting';
  const c = createCues();
  assert.equal(first(c.scene(day)), DAY);
  assert.equal(first(c.scene({ ...day, name: 'board', phase: 'afternoon' })), DAY);
  assert.equal(first(c.scene({ ...day, phase: 'dusk' })), NIGHT);
  assert.equal(first(c.scene({ ...day, phase: 'night' })), NIGHT);
  assert.equal(first(c.scene(day)), DAY, 'the morning after');
  // the lamp switched by hand (the look forced in Settings) wins until the story's light moves on
  const on = c.moment({ name: 'lamp-on' });
  assert.equal(on.sfx, 'lamp-switch'); assert.equal(first(on.plan), NIGHT);
  assert.equal(first(c.scene({ ...day, name: 'thread' })), NIGHT, 'the lamp stays on through the day\'s screens');
  assert.equal(first(c.moment({ name: 'lamp-off' }).plan), DAY);
  c.moment({ name: 'lamp-on' });
  assert.equal(first(c.scene({ ...day, phase: 'dusk' })), NIGHT);
  assert.equal(first(c.scene(day)), DAY, 'a new morning follows the clock again');
  // the moment may reach the engine before the scene it belongs to (the director sends it while the scene is handled)
  const d = createCues();
  d.scene(day);
  assert.equal(first(d.moment({ name: 'lamp-on' }).plan), NIGHT);
  assert.equal(first(d.scene({ ...day, phase: 'dusk' })), NIGHT);
});

test('rooms: the Hill outdoors, the office bed by hour, season and weather, and the rooms of the House, the press and the tube', () => {
  const c = createCues();
  assert.deepEqual(c.scene({ ...day, name: 'hill' }).room, ['room-hill-outdoor']);
  assert.deepEqual(c.scene(day).room, ['room-office-day', 'bed-clock', 'bed-street']);
  assert.deepEqual(c.scene({ ...day, season: 'winter', weather: 'rain' }).room, ['room-office-day', 'bed-clock', 'bed-street', 'bed-radiator', 'rain-on-glass']);
  assert.deepEqual(c.scene({ ...day, phase: 'night', season: 'winter' }).room, ['room-office-night', 'bed-clock', 'bed-radiator']);
  assert.deepEqual(c.scene({ ...day, name: 'hill', phase: 'night' }).room, ['room-office-night', 'bed-clock'], 'the Hill by lamp is seen from the desk');
  assert.deepEqual(c.scene({ ...day, name: 'question-period' }).room, ['room-chamber']);
  assert.deepEqual(c.scene({ ...day, name: 'paper' }).room, ['room-newsroom']);
  assert.deepEqual(c.scene({ ...day, name: 'broadcast' }).room, ['room-tube']);
  assert.deepEqual(c.scene({ ...day, name: 'wait', phase: 'night' }).room, ['room-office-night', 'teletype-loop']);
  assert.deepEqual(c.scene({ ...day, name: 'travel', region: 'QC' }).room, ['room-hall']);
  assert.deepEqual(c.scene({ ...day, name: 'travel', region: 'YT' }).room, ['room-north'], 'the North has its wind and no music');
});

test('a division: no music; the bell joins the room only until the count', () => {
  const c = createCues();
  assert.deepEqual(c.scene({ ...day, name: 'division' }).music.pool, []);
  assert.deepEqual(c.moment({ name: 'bells' }).plan.room, ['room-chamber', 'division-bell-loop']);
  const tick = c.moment({ name: 'count-tick' });
  assert.equal(tick.sfx, 'count-tick'); assert.deepEqual(tick.plan.music.pool, []); assert.deepEqual(tick.plan.room, ['room-chamber']);
  assert.equal(tick.plan.dead, 'division-bell-loop', 'the bells stop dead: they are not faded out');
  assert.equal(c.moment({ name: 'count-tick' }).plan, null, 'later ticks change nothing');
  assert.deepEqual(c.moment({ name: 'bells' }).plan.room, ['room-chamber'], 'no bell once the count has begun');
  const quiet = createCues(); quiet.scene({ ...day, name: 'division' });
  assert.equal(quiet.moment({ name: 'count-tick' }).plan.dead, undefined, 'a count with no bells before it stops nothing');
  assert.equal(c.scene({ ...day, name: 'division', phase: 'dusk' }).dead, undefined, 'and only that once');
  assert.deepEqual(c.moment({ name: 'division-result', won: true }), { mute: 4, plan: null }, 'the numbers are read over nothing');
});

test('election night waits for the first seat; a convention is quiet through the count and the new leader ends it', () => {
  const c = createCues();
  assert.deepEqual(c.scene({ ...day, name: 'election-night', progress: 0 }).music.pool, []);
  assert.deepEqual(c.moment({ name: 'seat-called', progress: 0.1 }).plan.music.pool, ['arena-lights']);
  assert.equal(c.moment({ name: 'seat-called', progress: 0.4 }).plan, null, 'no change, no new plan');
  assert.deepEqual(c.scene({ ...day, name: 'convention' }).music.pool, ['keep-on-burning']);
  assert.deepEqual(c.moment({ name: 'count-tick' }).plan.music.pool, []);
  const l = c.moment({ name: 'leader', won: true });
  assert.deepEqual(l.plan.music.pool, ['keep-on-burning']); assert.deepEqual([l.music.key, l.music.hold], ['won', true]);
  assert.equal(c.moment({ name: 'leader' }).music, null, 'a leader who is neither the player\'s nor their rival brings no verdict');
});

test('the television leads with its ident; a death brings the bell and silence; Settings keeps what was playing', () => {
  const c = createCues();
  const air = c.scene({ ...day, name: 'broadcast' });
  assert.equal(air.lead, 'top-of-the-hour'); assert.deepEqual(air.music.pool, []);
  assert.equal(c.scene({ ...day, name: 'review' }).lead, null);
  const toll = c.moment({ name: 'death' }); assert.equal(toll.sfx, 'bell-toll'); assert.deepEqual([toll.music.pool, toll.music.now], [[], true]);
  const before = c.scene(day);
  assert.deepEqual(c.scene({ ...day, name: 'settings' }), { ...before, music: null }, 'its room stays, and it wishes for no other music');
  assert.equal(createCues().scene({ ...day, name: 'settings' }), null, 'Settings first: nothing yet');
  assert.deepEqual(createCues().moment({ name: 'nothing-known' }), {}, 'an unknown moment is passed over');
  assert.equal(createCues().scene({ name: 'nowhere' }), null);
});

test('moments: touch effects leave the music alone, foreground effects dip it 9 dB, words are heard over nothing, a fall is two seconds of silence and then the theme', () => {
  const c = createCues();
  c.scene(day);
  for (const touch of ['press', 'open-sheet', 'close-sheet', 'plan-set', 'plan-cleared', 'typing']) assert.ok(!c.moment({ name: touch }).duck, `${touch} does not dip the music`);
  for (const loud of ['stamp', 'turn-commit', 'paper-lands', 'wire-urgent', 'on-air']) assert.equal(c.moment({ name: loud }).duck, 9, `${loud} dips the music 9 dB`);
  assert.equal(c.moment({ name: 'sworn' }).mute, 4, 'an oath is spoken over nothing');
  const fall = c.moment({ name: 'government-falls', won: false });
  assert.deepEqual([fall.rule, fall.music.pool, fall.music.room, fall.music.db, fall.music.hold], ['fall', ['hill-1979'], 2, 0, true]);
  assert.deepEqual(c.moment({ name: 'message-in' }), { plan: null }, 'a letter does not ring');
  assert.equal(c.moment({ name: 'message-in', place: 'call' }).sfx, 'telephone-ring');
  assert.equal(c.moment({ name: 'declared', won: true }).sfx, 'crowd-cheer');
  assert.equal(c.moment({ name: 'declared', won: false }).sfx, 'crowd-groan');
  assert.deepEqual(c.moment({ name: 'declared' }), { plan: null });
});

test('the engine: under 20,000 bytes, makes no context of its own, reads the preference through soundpref, imports no screen', () => {
  const dir = new URL('ui/audio/', root);
  const size = (f) => statSync(new URL(f, dir)).size;
  const engine = readFileSync(new URL('engine.js', dir), 'utf8');
  console.log(`ui/audio: engine.js ${size('engine.js')} bytes (cap 20,000), cues.js ${size('cues.js')}, index.js ${size('index.js')}; music.js ${size('music.js')}; ${['engine.js', 'cues.js', 'index.js', 'music.js'].reduce((n, f) => n + size(f), 0)} fetched on the first gesture`);
  assert.ok(size('engine.js') <= 20000, `engine.js is ${size('engine.js')} bytes`);
  assert.doesNotMatch(engine.replace(/OfflineAudioContext/g, ''), /new\s+[\w.]*AudioContext|webkitAudioContext/, 'the context comes from stage.js, made in the gesture');
  assert.doesNotMatch(engine, /localStorage/, 'the stored preference is read through ui/kit/soundpref.js');
  assert.match(engine, /stage\.rearm/, 'a context that does not run is asked for again on later gestures');
  // none of them looks at the game: where the player lives and which month it is comes through the seam (stage.home, told by
  // ui/app.js). index.js imported ui/core.js for it, and on a page without a game the first tap fetched the whole of it.
  for (const f of ['engine.js', 'cues.js', 'index.js', 'music.js']) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    const imports = [...src.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)].map((m) => m[1]);
    for (const from of imports) assert.ok(/^\.\/(engine|cues|music)\.js$|^\.\.\/kit\/soundpref\.js$/.test(from) , `${f} imports ${from}: only its own files and the stored preference`);
  }
  assert.doesNotMatch(readFileSync(new URL('cues.js', dir), 'utf8'), /document|window|globalThis/, 'the table touches no page');
});

test('the House is entered to footsteps, once on arrival; a change of light or a moment does not play them again', () => {
  const c = createCues();
  assert.equal(c.scene(day).step, null);
  assert.equal(c.scene({ ...day, name: 'house' }).step, 'footsteps-corridor');
  assert.equal(c.scene({ ...day, name: 'house', phase: 'dusk' }).step, null, 'still in the House');
  assert.equal(c.moment({ name: 'lamp-on' }).plan.step, null);
  c.scene(day); assert.equal(c.scene({ ...day, name: 'house' }).step, 'footsteps-corridor', 'and again on coming back; the engine keeps them three minutes apart');
});
