// The cue table (ui/audio/cues.js; style bible 2, section 11.3) checked without a browser and without ears:
// every scene and every moment of the stage seam is named in it, every id it names is one the plan lists
// (design/realism/assets.json) or one already in the library, and the plan it hands the engine follows the rules:
// day and night working cues swap on the lamp, a division's music stops at the first count-tick, stems follow
// progress, Settings keeps what was playing. The engine's size and its manners are held here too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { SCENES, MOMENTS } from '../../ui/kit/stage.js';
import { SCENE, MOMENT, CUES, SILENT, createCues } from '../../ui/audio/cues.js';

const root = new URL('../../', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
const index = json('assets/audio/index.json');
const assets = json('design/realism/assets.json');
const planned = new Set([...assets.music.cues.map((c) => c.id), ...assets.sound_effects.effects.map((e) => e.id)]);
// second files of a planned cue: the stings of victory and defeat, and the bed under the news ident
const SECOND_FILES = { 'victory-sting': 'victory', 'defeat-sting': 'defeat', 'top-of-the-hour-bed': 'top-of-the-hour' };
const known = (id) => planned.has(id) || planned.has(SECOND_FILES[id]) || !!index.music[id] || !!index.sfx[id];
const day = { name: 'office', phase: 'morning', season: 'summer', weather: 'clear' };
const WON = [true, false, null];

/** Every id a moment's row can name, whatever the detail says. */
function idsOfMoment(row) {
  const out = new Set();
  const rows = typeof row === 'function' ? [true, false, null].flatMap((won) => [true, false].flatMap((own) => ['call', null].map((place) => row({ won, own, place })))) : [row];
  for (const r of rows) { if (r === SILENT) continue; for (const id of [].concat(r.sfx || [], r.sting || [])) out.add(id); }
  return out;
}

test('every scene of the seam has a row: music or none, a room, or "silent" for a scene with nothing of its own', () => {
  assert.deepEqual(Object.keys(SCENE).sort(), [...SCENES].sort());
  for (const name of SCENES) {
    const row = SCENE[name];
    if (row === SILENT) continue;
    assert.ok(row.music === null || typeof row.music === 'string', `${name}: music is an id or null`);
    assert.ok(row.room === 'desk' || row.room === 'out' || Array.isArray(row.room), `${name}: a room`);
  }
  assert.equal(SCENE.settings, SILENT, 'Settings has no sound of its own');
  for (const quiet of ['question-period', 'newsstand', 'paper', 'oath']) assert.equal(SCENE[quiet].music, null, `${quiet} has no music (section 11.1, rule 9)`);
});

test('every moment of the seam has a row: an effect, a sting, a rule, or "silent"', () => {
  assert.deepEqual(Object.keys(MOMENT).sort(), [...MOMENTS].sort());
  for (const name of MOMENTS) {
    const row = MOMENT[name];
    for (const won of WON) {
      const r = typeof row === 'function' ? row({ name, won, own: true, place: null }) : row;
      assert.ok(r === SILENT || r.sfx || r.rule || 'sting' in r, `${name}: an effect, a sting, a rule or silent`);
      if (r !== SILENT && r.rule) assert.ok(['hush', 'fall'].includes(r.rule), `${name}: a rule the engine knows`);
    }
  }
  assert.equal(MOMENT.order.rule, 'hush', 'order is the room falling quiet, not a gavel');
  assert.equal(MOMENT.typing.gap, 0.5, 'a line break sounds at most twice a second');
});

test('every id the table names is in the plan (assets.json) or already in the library; nothing is invented', () => {
  const named = new Set(Object.keys(CUES));
  for (const row of Object.values(SCENE)) {
    if (row === SILENT) continue;
    if (row.lead) named.add(row.lead);
    if (Array.isArray(row.room)) row.room.forEach((id) => named.add(id));
  }
  for (const row of Object.values(MOMENT)) idsOfMoment(row).forEach((id) => named.add(id));
  // what the plans themselves can name, over every scene, hour, season, weather and result
  const live = new Set();
  for (const name of SCENES) for (const phase of ['morning', 'night']) for (const season of ['summer', 'winter']) for (const weather of ['clear', 'rain']) for (const won of WON) {
    const c = createCues();
    for (const p of [c.scene({ name, phase, season, weather, won }), c.moment({ name: 'bells' }).plan, c.moment({ name: 'death' }) && c.scene({ name: 'ending', phase, season, weather, won })]) {
      if (!p) continue;
      if (p.music) live.add(p.music);
      p.room.forEach((id) => live.add(id));
    }
  }
  const unknown = [...new Set([...named, ...live])].filter((id) => !known(id)).sort();
  assert.deepEqual(unknown, [], 'ids that neither the plan nor the library knows');
  const inLibrary = [...new Set([...named, ...live])].filter((id) => index.music[id] || index.sfx[id]).sort();
  console.log(`the table names ${new Set([...named, ...live]).size} cues, effects and beds; ${inLibrary.length} are in the library today (${inLibrary.join(', ')})`);
  for (const id of Object.keys(index.music)) assert.ok(named.has(id) || live.has(id), `${id} is in the library and the table plays it somewhere`);
});

test('the working cue: wellington-street by day, desk-at-night from dusk, and they swap on lamp-on and lamp-off', () => {
  const c = createCues();
  assert.equal(c.scene(day).music, 'wellington-street');
  assert.equal(c.scene({ ...day, name: 'board', phase: 'afternoon' }).music, 'wellington-street');
  assert.equal(c.scene({ ...day, phase: 'dusk' }).music, 'desk-at-night');
  assert.equal(c.scene({ ...day, phase: 'night' }).music, 'desk-at-night');
  assert.equal(c.scene(day).music, 'wellington-street', 'the morning after');
  // the lamp switched by hand (the look forced in Settings) wins until the story's light moves on
  const on = c.moment({ name: 'lamp-on' });
  assert.equal(on.sfx, 'lamp-switch'); assert.equal(on.plan.music, 'desk-at-night');
  assert.equal(c.scene({ ...day, name: 'thread' }).music, 'desk-at-night', 'the lamp stays on through the day\'s screens');
  assert.equal(c.moment({ name: 'lamp-off' }).plan.music, 'wellington-street');
  c.moment({ name: 'lamp-on' });
  assert.equal(c.scene({ ...day, phase: 'dusk' }).music, 'desk-at-night');
  assert.equal(c.scene(day).music, 'wellington-street', 'a new morning follows the clock again');
  // the moment may reach the engine before the scene it belongs to (the director sends it while the scene is handled)
  const d = createCues();
  d.scene(day);
  assert.equal(d.moment({ name: 'lamp-on' }).plan.music, 'desk-at-night');
  assert.equal(d.scene({ ...day, phase: 'dusk' }).music, 'desk-at-night');
});

test('statement, then room: how often each cue is stated, and when it returns', () => {
  const c = createCues();
  const title = c.scene({ name: 'title', phase: 'morning', season: 'summer', weather: 'clear' });
  assert.deepEqual(title, { music: 'hill-1979', passes: 1, again: 240, lead: null, level: null, room: ['room-hill-outdoor'] });
  const work = c.scene(day);
  assert.equal(work.passes, 2); assert.equal(work.again, 240);
  for (const loop of ['the-bells', 'the-count', 'night-shift']) assert.equal(CUES[loop].passes, 0, `${loop} goes on until its scene changes`);
  for (const once of ['victory', 'defeat', 'in-memoriam']) assert.ok(CUES[once].passes === 1 && !CUES[once].again, `${once} is heard once and does not return`);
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
});

test('a division: the bells until the first count-tick, then no music; the bell joins the room only until the count', () => {
  const c = createCues();
  assert.equal(c.scene({ ...day, name: 'division' }).music, 'the-bells');
  assert.deepEqual(c.moment({ name: 'bells' }).plan.room, ['room-chamber', 'division-bell-loop']);
  const tick = c.moment({ name: 'count-tick' });
  assert.equal(tick.sfx, 'count-tick'); assert.equal(tick.plan.music, null); assert.deepEqual(tick.plan.room, ['room-chamber']);
  assert.equal(c.moment({ name: 'count-tick' }).plan, null, 'later ticks change nothing');
  assert.deepEqual(c.moment({ name: 'bells' }).plan.room, ['room-chamber'], 'no bell once the count has begun');
  assert.equal(c.moment({ name: 'division-result', won: true }).sting, 'victory-sting');
  assert.equal(c.moment({ name: 'division-result', won: false }).sting, 'defeat-sting');
  assert.equal(c.moment({ name: 'division-result', won: null }).sting, null);
  assert.equal(c.scene({ ...day, name: 'house' }).music, 'order');
  assert.equal(c.scene({ ...day, name: 'division' }).music, 'the-bells', 'the next division starts with its bells');
});

test('stems follow progress: election night from the low stem up, the convention on the low stem, the wait', () => {
  const c = createCues();
  assert.equal(c.scene({ ...day, name: 'election-night', progress: 0 }).level, 0);
  assert.equal(c.moment({ name: 'seat-called', progress: 0.4 }).plan.level, 0.4);
  assert.equal(c.moment({ name: 'seat-called', progress: 0.4 }).plan, null, 'no change, no new plan');
  assert.equal(c.moment({ name: 'seat-called', progress: 0.9, own: true, won: true }).sting, 'victory-sting', 'a sting for the player\'s own riding');
  assert.equal(c.moment({ name: 'seat-called', progress: 1, own: false, won: true }).sting, null);
  assert.equal(c.scene({ ...day, name: 'convention' }).level, 0);
  assert.equal(c.scene({ ...day, name: 'convention' }).music, 'the-count');
  assert.equal(c.scene({ ...day, name: 'wait', phase: 'night' }).level, 0, 'a new scene starts from nothing');
  assert.equal(c.moment({ name: 'turn-stage', progress: 0.5 }).plan.level, 0.5);
  assert.equal(c.scene(day).level, null, 'an ordinary cue has no stems to set');
});

test('results and endings by who won; the television leads with its ident; Settings keeps what was playing', () => {
  const c = createCues();
  assert.equal(c.scene({ ...day, name: 'results', won: true }).music, 'victory');
  assert.equal(c.scene({ ...day, name: 'results', won: false }).music, 'defeat');
  assert.equal(c.scene({ ...day, name: 'results' }).music, null);
  assert.equal(c.scene({ ...day, name: 'ending', won: true }).music, 'victory');
  c.moment({ name: 'death' });
  assert.equal(c.scene({ ...day, name: 'ending' }).music, 'in-memoriam');
  const air = c.scene({ ...day, name: 'broadcast' });
  assert.equal(air.lead, 'top-of-the-hour'); assert.equal(air.music, 'top-of-the-hour-bed');
  assert.equal(c.scene({ ...day, name: 'review' }).lead, 'first-light');
  const before = c.scene(day);
  assert.deepEqual(c.scene({ ...day, name: 'settings' }), before);
  assert.equal(createCues().scene({ ...day, name: 'settings' }), null, 'Settings first: nothing yet');
  assert.deepEqual(createCues().moment({ name: 'nothing-known' }), {}, 'an unknown moment is passed over');
  assert.equal(createCues().scene({ name: 'nowhere' }), null);
});

test('moments: touch effects leave the music alone, foreground effects dip it 6 dB, a fall is two seconds of silence and then the sting', () => {
  const c = createCues();
  c.scene(day);
  for (const touch of ['press', 'open-sheet', 'close-sheet', 'plan-set', 'plan-cleared', 'typing']) assert.ok(!c.moment({ name: touch }).duck, `${touch} does not dip the music`);
  for (const loud of ['stamp', 'turn-commit', 'paper-lands', 'wire-urgent', 'on-air']) assert.equal(c.moment({ name: loud }).duck, 6, `${loud} dips the music 6 dB`);
  assert.deepEqual(c.moment({ name: 'government-falls', won: false }), { rule: 'fall', sting: 'defeat-sting', after: 2, plan: null });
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
  console.log(`ui/audio: engine.js ${size('engine.js')} bytes (cap 20,000), cues.js ${size('cues.js')}, index.js ${size('index.js')}; ${size('engine.js') + size('cues.js') + size('index.js')} fetched on the first gesture`);
  assert.ok(size('engine.js') <= 20000, `engine.js is ${size('engine.js')} bytes`);
  assert.doesNotMatch(engine.replace(/OfflineAudioContext/g, ''), /new\s+[\w.]*AudioContext|webkitAudioContext/, 'the context comes from stage.js, made in the gesture');
  assert.doesNotMatch(engine, /localStorage/, 'the stored preference is read through ui/kit/soundpref.js');
  assert.match(engine, /stage\.rearm/, 'a context that does not run is asked for again on later gestures');
  for (const f of ['engine.js', 'cues.js', 'index.js']) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    const imports = [...src.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)].map((m) => m[1]);
    for (const from of imports) assert.ok(/^\.\/(engine|cues)\.js$|^\.\.\/kit\/soundpref\.js$/.test(from), `${f} imports ${from}: only its own files and the stored preference`);
  }
  assert.doesNotMatch(readFileSync(new URL('cues.js', dir), 'utf8'), /document|window|globalThis/, 'the table touches no page');
});
