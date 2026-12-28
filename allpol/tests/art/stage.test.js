// The stage seam (style bible 2, section 11.2; ui/kit/stage.js): the two vocabularies, the route-to-scene table
// against every key of ROUTES in ui/app.js, scene identity (one event per change of name, place, phase, region,
// result or progress), the detail schema, the hold a staged sequence takes, the unlock of sound inside a gesture (with a stubbed context),
// the stored sound preference, and the shot's height. The story clock has its own file (clock.test.js). Plain node.
// A scene or a moment is added in ui/kit/stage.js, here and in tests/audio/seam.test.js in one commit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setMaxListeners } from 'node:events';

const SCENES = ['title', 'builder', 'hill', 'board', 'thread', 'office', 'messages', 'people', 'newsstand', 'paper', 'broadcast', 'polls', 'house', 'question-period', 'division', 'campaign', 'travel', 'election-night', 'results', 'convention', 'institution', 'studio', 'oath', 'wait', 'review', 'ending', 'settings'];
const MOMENTS = ['press', 'open-sheet', 'close-sheet', 'page-turn', 'denied', 'post-sent', 'draft-saved', 'aide-read', 'message-sent', 'message-in', 'call-pickup', 'call-end', 'typing', 'hear', 'shame', 'plan-set', 'plan-cleared', 'stamp', 'filed', 'hired', 'turn-commit', 'turn-stage', 'turn-ready', 'turn-next', 'paper-lands', 'wire-urgent', 'on-air', 'bells', 'count-tick', 'division-result', 'order', 'seat-called', 'declared', 'sworn', 'leader', 'government-falls', 'milestone', 'death', 'lamp-on', 'lamp-off', 'cut-to-air', 'cut-from-air'];
const KEYS = ['route', 'place', 'phase', 'season', 'weather', 'region', 'progress', 'own', 'won'];

// A document that is only an event target: enough for the seam, which dispatches and listens and draws nothing.
const page = new EventTarget();
setMaxListeners(200, page); // every fresh copy of the seam listens on it
globalThis.document = page;
/** A fresh copy of the seam (its own last scene, its own context), listening on the stand-in document. */
let copy = 0;
const fresh = async () => import(`../../ui/kit/stage.js?copy=${++copy}`);
const heard = (type) => { const got = []; const fn = (e) => got.push(e.detail); page.addEventListener(type, fn); return { got, stop: () => page.removeEventListener(type, fn) }; };
const strictly = (fn) => { globalThis.__allpolStrict = true; try { return fn(); } finally { delete globalThis.__allpolStrict; } };

test('the vocabularies: 27 scenes and 42 moments, exactly as the style bible lists them, frozen', async () => {
  const stage = await fresh();
  assert.deepEqual([...stage.SCENES], SCENES);
  assert.deepEqual([...stage.MOMENTS], MOMENTS);
  assert.equal(stage.SCENES.length, 27);
  assert.equal(stage.MOMENTS.length, 42);
  assert.equal(new Set(SCENES).size, 27, 'no scene twice');
  assert.equal(new Set(MOMENTS).size, 42, 'no moment twice');
  assert.deepEqual([...stage.DETAIL_KEYS], KEYS);
  for (const list of [stage.SCENES, stage.MOMENTS, stage.ROUTE_SCENE, stage.DETAIL_KEYS]) assert.ok(Object.isFrozen(list));
});

test('every key of ROUTES in ui/app.js maps to a scene, and the table names no route that does not exist', async () => {
  const stage = await fresh();
  const src = readFileSync(new URL('../../ui/app.js', import.meta.url), 'utf8');
  const block = /const ROUTES = \{([\s\S]*?)\n\};/.exec(src);
  assert.ok(block, 'ROUTES is found in ui/app.js');
  const routes = [...block[1].matchAll(/(?:^|[\s,{])([a-z]+): \[/g)].map((m) => m[1]);
  assert.ok(routes.length >= 42, `${routes.length} routes read`);
  for (const r of routes) assert.ok(stage.SCENES.includes(stage.ROUTE_SCENE[r]), `route "${r}" maps to a scene (add it to ROUTE_SCENE in ui/kit/stage.js)`);
  assert.deepEqual(Object.keys(stage.ROUTE_SCENE).filter((r) => !routes.includes(r)), [], 'no route in the table that ui/app.js does not have');
  // the table of section 11.2, row by row
  const rows = { title: 'title', zero: 'builder', new: 'builder', index: 'hill', unread: 'hill', search: 'hill', board: 'board', thread: 'thread', compose: 'thread', office: 'office', intray: 'office', pm: 'messages', talk: 'messages', person: 'people', rolodex: 'people', career: 'people', cabinet: 'people', leader: 'people', party: 'people', news: 'newsstand', papers: 'paper', polls: 'polls', pulse: 'polls', house: 'house', chamber: 'house', qp: 'question-period', vote: 'division', campaign: 'campaign', nomination: 'campaign', seat: 'campaign', by: 'campaign', race: 'campaign', night: 'election-night', results: 'results', convention: 'convention', civic: 'institution', senate: 'institution', live: 'broadcast', wrap: 'review', ff: 'wait', end: 'ending', settings: 'settings', december: 'office' };
  assert.deepEqual({ ...stage.ROUTE_SCENE }, rows);
  // render() sends the scene right after the route is set, and the click handler sends "press"
  assert.match(src, /root\.dataset\.route = S\.route\.name;\n[^\n]*\n\s*stage\.scene\(stage\.sceneOf\(S\), stage\.detailOf\(S\)\);/);
  assert.match(src, /stage\.moment\('press'\)/);
});

test('the scene of a session: the table, the builder only once a name is typed, the newsstand by what is open', async () => {
  const stage = await fresh();
  const at = (name, args = [], more = {}) => stage.sceneOf({ route: { name, args }, ...more });
  assert.equal(at('title'), 'title');
  assert.equal(at('index'), 'hill');
  assert.equal(at('new', ['full', '1']), 'title', 'the title carries into the builder');
  assert.equal(at('new', ['full', '1'], { creation: { name: '   ' } }), 'title');
  assert.equal(at('new', ['full', '2'], { creation: { name: 'Peg Hollis' } }), 'builder');
  assert.equal(at('zero', [], { creation: { name: 'Peg Hollis' } }), 'builder');
  assert.equal(at('news'), 'newsstand');
  assert.equal(at('news', ['12']), 'newsstand');
  assert.equal(at('news', ['paper', '12', 'O-globe']), 'paper');
  for (const pg of ['wire', 'gossip', 'hansard']) assert.equal(at('news', [pg, '12']), 'paper');
  assert.equal(at('news', ['tv', '12']), 'broadcast');
  assert.equal(at('news', ['radio', '12']), 'broadcast');
  assert.equal(at('news', ['polls', '12']), 'polls');
  // a screen that knows more says so once; the answer is a scene, or a scene with some of the detail
  assert.equal(stage.refine('campaign', (args, S) => (S.trip ? { scene: 'travel', region: 'abroad' } : null)), true);
  assert.equal(at('campaign'), 'campaign');
  assert.equal(at('campaign', [], { trip: true }), 'travel');
  assert.equal(stage.detailOf({ route: { name: 'campaign', args: [] }, trip: true }).region, 'abroad');
  stage.refine('live', () => 'studio');
  assert.equal(at('live'), 'studio');
  stage.refine('live', null);
  assert.equal(at('live'), 'broadcast');
  assert.equal(stage.refine('nowhere', () => 'title'), null, 'only a real route can be refined');
  assert.throws(() => strictly(() => stage.refine('nowhere', () => 'title')), /not a route/);
});

test('the detail schema: nine keys, the place from the address, the light from the story clock', async () => {
  const stage = await fresh();
  const { weatherOf } = await import('../../ui/kit/clock.js');
  const d = stage.detailOf({ route: { name: 'board', args: ['commons'] }, game: { state: { week: 30 } } });
  assert.deepEqual(Object.keys(d), KEYS);
  assert.deepEqual(d, { route: 'board', place: 'commons', phase: 'morning', season: 'winter', weather: weatherOf(0, 14, 'winter'), region: null, progress: null, own: null, won: null });
  assert.equal(stage.detailOf({ route: { name: 'civic', args: ['bank'] } }).place, 'bank');
  assert.equal(stage.detailOf({ route: { name: 'senate', args: [] } }).place, 'senate');
  assert.equal(stage.detailOf({ route: { name: 'index', args: [] } }).place, null);
  assert.equal(stage.detailOf(null).route, 'title');
  assert.deepEqual(stage.detailOf({ route: { name: 'night', args: [] } }, { progress: 0.4, own: true, won: false }).progress, 0.4);
  // a key outside the schema, or a phase or season that is not one, is an error for a test and is dropped in play
  assert.equal('colour' in stage.detailOf({ route: { name: 'index', args: [] } }, { colour: 'red' }), false);
  assert.throws(() => strictly(() => stage.detailOf({ route: { name: 'index', args: [] } }, { colour: 'red' })), /not in the detail schema/);
  assert.throws(() => strictly(() => stage.detailOf({ route: { name: 'index', args: [] } }, { phase: 'teatime' })), /not a phase/);
  assert.throws(() => strictly(() => stage.detailOf({ route: { name: 'index', args: [] } }, { season: 'monsoon' })), /not a season/);
});

test('scene identity: one event per change of name, place, phase, region, result or progress; ten redraws of one screen give one event', async () => {
  const stage = await fresh();
  const ear = heard('allpol:scene');
  const S = { route: { name: 'index', args: [] }, game: { state: { week: 3 } } };
  assert.equal(stage.current(), null, 'nothing before the first scene');
  const sent = [];
  for (let i = 0; i < 10; i++) sent.push(stage.scene(stage.sceneOf(S), stage.detailOf(S)));
  assert.equal(ear.got.length, 1, 'ten redraws, one event');
  assert.deepEqual(sent, [true, ...Array(9).fill(false)]);
  assert.deepEqual(ear.got[0], { name: 'hill', route: 'index', place: null, phase: 'morning', season: 'summer', weather: 'clear', region: null, progress: null, own: null, won: null });
  assert.deepEqual(Object.keys(ear.got[0]), ['name', ...KEYS]);
  assert.deepEqual(stage.current(), ear.got[0]);
  // a new place is a new scene; the same place again is not
  S.route = { name: 'board', args: ['commons'] };
  stage.scene(stage.sceneOf(S), stage.detailOf(S));
  stage.scene(stage.sceneOf(S), stage.detailOf(S));
  S.route = { name: 'board', args: ['bank'] };
  stage.scene(stage.sceneOf(S), stage.detailOf(S));
  assert.deepEqual(ear.got.map((d) => `${d.name}/${d.place}`), ['hill/null', 'board/commons', 'board/bank']);
  // a new phase is a new scene; a new season or weather alone is not
  stage.scene('board', { ...stage.detailOf(S), phase: 'dusk' });
  assert.equal(ear.got.length, 4);
  stage.scene('board', { ...stage.detailOf(S), phase: 'dusk', season: 'winter', weather: 'snow' });
  assert.equal(ear.got.length, 4, 'season and weather are not part of the identity');
  // a caller that names no clock keeps the light of the scene before it
  stage.scene('settings', { route: 'settings' });
  assert.equal(ear.got.at(-1).phase, 'dusk');
  assert.equal(ear.got.at(-1).name, 'settings');
  // an unknown name is passed over in play and is an error under window.__allpolStrict
  assert.equal(stage.scene('lobby', {}), null);
  assert.equal(ear.got.length, 5);
  assert.throws(() => strictly(() => stage.scene('lobby', {})), /"lobby" is not a scene/);
  assert.throws(() => strictly(() => stage.scene(undefined, {})), /not a scene/);
  // a region reached, a count that moves on and a result known are told again: the music follows them
  const on = (d) => stage.scene('election-night', { route: 'night', phase: 'night', ...d });
  assert.deepEqual([on({}), on({}), on({ region: 'on' }), on({ region: 'on' }), on({ region: 'on', progress: 0.4 }), on({ region: 'on', progress: 0.4 }), on({ region: 'on', progress: 1, won: true })], [true, false, true, false, true, false, true]);
  assert.equal(ear.got.length, 9);
  ear.stop();
});

test('the light stands while a page is read: only planning in My Office moves it in place; else the next scene, or a sequence that lets go', async () => {
  const stage = await fresh();
  const hours = { free: 100, plan: [], talkHours: 0, cardHours: 0 };
  const S = { route: { name: 'office', args: [] }, game: { state: { week: 3, phase: 'open', player: { hours } } } };
  const redraw = () => stage.scene(stage.sceneOf(S), stage.detailOf(S));
  redraw();
  assert.equal(stage.current().phase, 'morning');
  hours.plan.push({ hours: 70 });
  assert.equal(redraw(), true, 'planning two thirds of the hours in My Office brings the evening in as the player does it');
  assert.deepEqual([stage.current().name, stage.current().phase], ['office', 'dusk']);
  S.route = { name: 'intray', args: [] };
  assert.equal(redraw(), false, 'the in-tray is the same office');
  hours.plan.push({ hours: 10 });
  assert.equal(redraw(), false, 'a page being read keeps the light it was reached in');
  hours.plan.pop();
  S.route = { name: 'pm', args: [] };
  assert.equal(redraw(), true);
  assert.deepEqual([stage.current().name, stage.current().phase], ['messages', 'dusk'], 'the next place is reached in the light of the clock');
  // a sequence that is over takes its own light with it, wherever the player stands
  stage.hold('messages', stage.detailOf(S, { phase: 'night' }));
  assert.equal(stage.current().phase, 'night');
  hours.plan.length = 0;
  stage.release();
  assert.equal(redraw(), true);
  assert.equal(stage.current().phase, 'morning');
});

test('a staged sequence holds its scene through redraws, and the next redraw after release is sent', async () => {
  const stage = await fresh();
  const ear = heard('allpol:scene');
  const S = { route: { name: 'office', args: [] }, game: { state: { week: 3 } } };
  const redraw = () => stage.scene(stage.sceneOf(S), stage.detailOf(S));
  redraw();
  assert.equal(stage.hold('wait', stage.detailOf(S, { phase: 'night', progress: 0 })), true);
  for (let i = 0; i < 5; i++) redraw();
  assert.deepEqual(ear.got.map((d) => d.name), ['office', 'wait'], 'redraws under the wait send nothing');
  assert.equal(stage.current().name, 'wait');
  stage.release();
  redraw();
  assert.deepEqual(ear.got.map((d) => d.name), ['office', 'wait', 'office']);
  assert.throws(() => strictly(() => stage.hold('interval', {})), /not a scene/);
  ear.stop();
});

test('moments: one event each, with the place and light of the scene on screen; unknown names never sound', async () => {
  const stage = await fresh();
  const ear = heard('allpol:moment');
  assert.equal(stage.moment('press'), true);
  assert.deepEqual(ear.got[0], { name: 'press', route: null, place: null, phase: null, season: null, weather: null, region: null, progress: null, own: null, won: null });
  stage.scene('board', stage.detailOf({ route: { name: 'board', args: ['commons'] } }));
  stage.moment('seat-called', { own: true, won: true, progress: 0.7 });
  assert.deepEqual(ear.got[1], { name: 'seat-called', route: 'board', place: 'commons', phase: 'morning', season: 'summer', weather: 'clear', region: null, progress: 0.7, own: true, won: true });
  for (const m of MOMENTS) assert.equal(stage.moment(m), true, m);
  assert.equal(ear.got.length, 2 + MOMENTS.length);
  assert.equal(stage.moment('fanfare'), null);
  assert.equal(ear.got.length, 2 + MOMENTS.length, 'an unknown moment sends nothing');
  assert.throws(() => strictly(() => stage.moment('fanfare')), /"fanfare" is not a moment/);
  assert.throws(() => strictly(() => stage.moment('press', { loud: true })), /not in the detail schema/);
  ear.stop();
});

test('the audio interface: registerAudio() hands the engine over and announces it', async () => {
  const stage = await fresh();
  const ear = heard('allpol:audio-ready');
  assert.equal(stage.audio(), null);
  const engine = { state: () => ({ volume: 0.35, music: true, sound: true, running: true }), setVolume() {}, setMusic() {}, setSound() {} };
  assert.equal(stage.registerAudio(engine), true);
  assert.equal(stage.audio(), engine);
  assert.deepEqual(ear.got, [{ ready: true }]);
  ear.stop();
});

// ------------------------------------------------------------------------------------------------ sound
test('the stored sound preference: allpol.audio.v1, music and sound on at 0.35, a change announced', async () => {
  const pref = await import('../../ui/kit/soundpref.js?copy=pref');
  assert.equal(pref.SOUND_KEY, 'allpol.audio.v1');
  assert.deepEqual({ ...pref.SOUND_DEFAULTS }, { volume: 0.35, music: true, sound: true });
  assert.deepEqual(pref.readSoundPref(), { volume: 0.35, music: true, sound: true });
  const ear = heard('allpol:audio-pref');
  assert.deepEqual(pref.writeSoundPref({ music: false }), { volume: 0.35, music: false, sound: true });
  assert.deepEqual(pref.writeSoundPref({ volume: 7 }), { volume: 1, music: false, sound: true }, 'the volume is kept between 0 and 1');
  assert.deepEqual(pref.writeSoundPref({ volume: 'loud', sound: 'yes' }), { volume: 0.35, music: false, sound: true }, 'a value that is not one is the default');
  assert.equal(pref.soundWanted(), true);
  assert.equal(pref.soundWanted(pref.writeSoundPref({ sound: false })), false);
  assert.equal(ear.got.length, 4);
  assert.deepEqual(ear.got.at(-1), { volume: 0.35, music: false, sound: false });
  ear.stop();
  // with storage, the value is read back from the one key
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  try {
    pref.writeSoundPref({ volume: 0.5, music: true, sound: true });
    assert.deepEqual([...store.keys()], ['allpol.audio.v1']);
    assert.deepEqual(JSON.parse(store.get('allpol.audio.v1')), { volume: 0.5, music: true, sound: true });
    store.set('allpol.audio.v1', '{"volume":0.2,"music":false}');
    assert.deepEqual(pref.readSoundPref(), { volume: 0.2, music: false, sound: true });
    store.set('allpol.audio.v1', 'not json');
    assert.equal(typeof pref.readSoundPref().volume, 'number', 'a broken value never throws');
  } finally { delete globalThis.localStorage; }
});

/** A stand-in AudioContext: it counts itself, starts suspended, and runs only when the test lets a resume through. */
function stubAudio({ runOn = 2 } = {}) {
  const made = [];
  class Ctx extends EventTarget {
    constructor() { super(); this.state = 'suspended'; this.resumes = 0; made.push(this); }
    resume() { this.resumes++; if (this.resumes >= runOn) { this.state = 'running'; this.dispatchEvent(new Event('statechange')); } return Promise.resolve(); }
  }
  return { Ctx, made };
}
const settleAsync = () => new Promise((r) => setTimeout(r, 5));

test('the unlock: no context before a gesture; one made inside it; a context left suspended is resumed by the next', async () => {
  const pref = await import('../../ui/kit/soundpref.js');
  pref.writeSoundPref({ volume: 0.35, music: true, sound: true });
  const { Ctx, made } = stubAudio({ runOn: 2 });
  globalThis.GestureEvent = class {}; // Safari, on an iPhone or a Mac: the only browser that has it
  globalThis.AudioContext = Ctx;
  const doc = new EventTarget();
  const started = [];
  let loads = 0;
  const stage = await fresh();
  // the elements an iPhone wants started in the gesture
  const played = [];
  page.createElement = (tag) => { const el = { tag, log: [], play() { el.log.push('play'); return Promise.reject(new Error('nothing in it yet')); }, pause() { el.log.push('pause'); } }; played.push(el); return el; };
  try {
    assert.equal(stage.installUnlock(doc, async () => { loads++; return { start: (...a) => started.push(a) }; }), true);
    await settleAsync();
    assert.equal(made.length, 0, 'no gesture, no context');
    assert.equal(loads, 0, 'no gesture, no request for the engine');
    assert.equal(stage.context(), null);
    // the first gesture: the context is made in the handler itself, before it returns
    doc.dispatchEvent(new Event('pointerup'));
    assert.equal(made.length, 1, 'made synchronously, inside the gesture');
    assert.equal(made[0].resumes, 1);
    assert.equal(stage.context(), made[0]);
    assert.deepEqual(played.map((el) => [el.tag, el.preload, ...el.log]), [['audio', 'none', 'play', 'pause'], ['audio', 'none', 'play', 'pause']], 'two players started and paused inside the gesture');
    await settleAsync();
    assert.equal(loads, 1, 'the engine is fetched on the first gesture');
    assert.equal(started.length, 1);
    assert.equal(started[0][1], made[0], 'start(stage, ctx, media) is handed the context of the gesture');
    assert.deepEqual(started[0][2], played, 'and the two players');
    for (const k of ['scene', 'moment', 'current', 'registerAudio', 'audio', 'context', 'rearm']) assert.equal(typeof started[0][0][k], 'function', `stage.${k}`);
    assert.deepEqual([...started[0][0].SCENES], SCENES);
    assert.equal(made[0].state, 'suspended', 'the first gesture left it suspended (an iPhone does)');
    // the second gesture resumes the same context; nothing is made twice
    doc.dispatchEvent(new Event('keydown'));
    assert.equal(made.length, 1);
    assert.equal(made[0].resumes, 2);
    assert.equal(made[0].state, 'running');
    await settleAsync();
    // once it runs the listeners are gone
    for (const g of ['pointerup', 'click', 'touchend', 'keydown']) doc.dispatchEvent(new Event(g));
    assert.equal(made[0].resumes, 2, 'no resume after it runs');
    assert.equal(loads, 1);
    // the engine may ask for the listeners again (the system suspended the context)
    made[0].state = 'suspended';
    globalThis.document = doc;
    assert.equal(stage.rearm(), true);
    doc.dispatchEvent(new Event('touchend'));
    assert.equal(made[0].resumes, 3);
    assert.equal(made.length, 1);
  } finally { delete globalThis.GestureEvent; delete globalThis.AudioContext; delete page.createElement; globalThis.document = page; }
});

test('the unlock leaves a sound control to its own work, and a preference that asks for sound unlocks it there and then', async () => {
  const pref = await import('../../ui/kit/soundpref.js');
  pref.writeSoundPref({ volume: 0.35, music: true, sound: true });
  const { Ctx, made } = stubAudio({ runOn: 1 });
  globalThis.AudioContext = Ctx;
  const doc = new EventTarget();
  let loads = 0;
  const stage = await fresh();
  // a press whose target is a sound control ([data-sound])
  const press = (type) => { const e = new Event(type); Object.defineProperty(e, 'target', { value: { closest: (q) => (q === '[data-sound]' ? {} : null) } }); doc.dispatchEvent(e); };
  globalThis.document = doc;
  try {
    stage.installUnlock(doc, async () => { loads++; return { start() {} }; });
    for (const g of ['pointerup', 'click', 'keydown']) press(g);
    await settleAsync();
    assert.equal(made.length, 0, 'the first press on "Sound" does not start the music on the way to turning it off');
    pref.writeSoundPref({ music: false, sound: false });
    await settleAsync();
    assert.deepEqual([made.length, loads], [0, 0], 'turned off: nothing is made and nothing is asked for');
    pref.writeSoundPref({ music: true, sound: true });
    assert.equal(made.length, 1, 'turned on: made inside the same press');
    await settleAsync();
    assert.equal(loads, 1);
  } finally { delete globalThis.AudioContext; globalThis.document = page; }
});

test('the unlock: with music and sound both off a gesture makes no context, and one is made when sound is back on', async () => {
  const pref = await import('../../ui/kit/soundpref.js');
  pref.writeSoundPref({ music: false, sound: false });
  const { Ctx, made } = stubAudio({ runOn: 1 });
  globalThis.AudioContext = Ctx;
  const doc = new EventTarget();
  let loads = 0;
  const stage = await fresh();
  try {
    stage.installUnlock(doc, async () => { loads++; return { start() {} }; });
    for (const g of ['pointerup', 'click', 'touchend', 'keydown']) doc.dispatchEvent(new Event(g));
    await settleAsync();
    assert.equal(made.length, 0, 'both switches off: no context');
    assert.equal(loads, 0, 'and no request for the engine');
    assert.equal(stage.context(), null);
    pref.writeSoundPref({ sound: true });
    doc.dispatchEvent(new Event('click'));
    assert.equal(made.length, 1, 'the listeners were kept, so the next gesture makes it');
    await settleAsync();
    assert.equal(loads, 1);
  } finally { delete globalThis.AudioContext; pref.writeSoundPref({ volume: 0.35, music: true, sound: true }); }
});

test('the unlock never breaks the game: no Web Audio, a constructor that throws, an engine that will not load', async () => {
  const pref = await import('../../ui/kit/soundpref.js');
  pref.writeSoundPref({ volume: 0.35, music: true, sound: true });
  const a = await fresh();
  const d1 = new EventTarget();
  a.installUnlock(d1, async () => { throw new Error('no engine'); });
  assert.doesNotThrow(() => d1.dispatchEvent(new Event('click')), 'no AudioContext in this browser');
  globalThis.AudioContext = class { constructor() { throw new Error('blocked'); } };
  try {
    const b = await fresh();
    const d2 = new EventTarget();
    b.installUnlock(d2, async () => ({ start() {} }));
    assert.doesNotThrow(() => d2.dispatchEvent(new Event('click')));
    assert.equal(b.context(), null);
    const { Ctx } = stubAudio({ runOn: 1 });
    globalThis.AudioContext = Ctx;
    const c = await fresh();
    const d3 = new EventTarget();
    c.installUnlock(d3, async () => { throw new Error('the engine did not load'); });
    assert.doesNotThrow(() => d3.dispatchEvent(new Event('click')));
    await settleAsync();
    assert.equal(c.context().state, 'running');
  } finally { delete globalThis.AudioContext; }
});

// ------------------------------------------------------------------------------------------------ the shot and the freeze
test('the shot is a number of pixels: min(34svh, 320) at 1000 wide and over, min(26svh, 220) under it', async () => {
  const stage = await fresh();
  assert.equal(stage.shotPx(1280, 800), 272);
  assert.equal(stage.shotPx(1280, 1200), 320);
  assert.equal(stage.shotPx(1000, 800), 272);
  assert.equal(stage.shotPx(999, 800), 208);
  assert.equal(stage.shotPx(390, 844), 219);
  assert.equal(stage.shotPx(390, 15000), 220, 'a very tall window (the readable-text guard) cannot stretch it');
  assert.equal(stage.shotPx(1280, 15000), 320);
  // no style sheet sizes anything in raw vh from --shot's side: the two new sheets use no viewport unit at all
  for (const f of ['stage.css', 'material.css']) assert.doesNotMatch(readFileSync(new URL(`../../ui/styles/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), /\d(?:s|l|d)?v[hw]\b/, f);
});

test('the freeze: window.__allpolFreeze() holds the stage still and says so; freeze(false) lets it go', async () => {
  const stage = await fresh();
  const ear = heard('allpol:freeze');
  assert.equal(stage.isFrozen(), false);
  assert.equal(stage.freeze(), true);
  assert.equal(stage.isFrozen(), true);
  assert.equal(stage.setShot(), null, 'the shot is held while frozen');
  assert.equal(stage.freeze(false), false);
  assert.deepEqual(ear.got, [{ frozen: true }, { frozen: false }]);
  ear.stop();
  const src = readFileSync(new URL('../../ui/app.js', import.meta.url), 'utf8');
  assert.match(src, /stage\.setShot\(\); addEventListener\('resize', stage\.setShot\); globalThis\.__allpolFreeze = stage\.freeze;/);
});

// ------------------------------------------------------------------------------------------------ the page
test('index.html: the stage and the curtain stand before #ui-root, hold nothing focusable, and both filters are defined once', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const body = html.slice(html.indexOf('<body>'));
  const iStage = body.indexOf('<div id="stage" aria-hidden="true">'), iCurtain = body.indexOf('<div id="curtain" aria-hidden="true">'), iRoot = body.indexOf('<div id="ui-root">');
  assert.ok(iStage > 0 && iCurtain > iStage && iRoot > iCurtain, 'stage, then curtain, then the page');
  const stageHtml = body.slice(iStage, iCurtain);
  assert.equal((stageHtml.match(/class="st-plate"/g) || []).length, 2, 'two plate layers');
  for (const cls of ['st-weather', 'st-grade', 'st-grain']) assert.equal((stageHtml.match(new RegExp(`class="${cls}"`, 'g')) || []).length, 1, cls);
  assert.match(stageHtml, /<canvas class="st-weather"><\/canvas>/);
  assert.doesNotMatch(body.slice(iStage, iRoot), /<(a|button|input|select|textarea|summary|iframe)\b|tabindex|contenteditable/i, 'nothing that can take focus');
  for (const id of ['engrave', 'ntsc']) assert.equal((html.match(new RegExp(`<filter id="${id}"`, 'g')) || []).length, 1, `#${id} is defined once`);
  assert.match(html, /<svg class="st-defs" width="0" height="0" aria-hidden="true" focusable="false">/);
  // the two new sheets come after motion.css, stage first
  const order = ['ui/styles/motion.css', 'ui/styles/stage.css', 'ui/styles/material.css'].map((f) => html.indexOf(`href="${f}"`));
  assert.ok(order[0] > 0 && order[1] > order[0] && order[2] > order[1]);
  const css = readFileSync(new URL('../../ui/styles/stage.css', import.meta.url), 'utf8');
  assert.match(css, /#stage, #curtain \{[^}]*pointer-events: none/);
  // render() replaces only the inside of #ui-root
  const app = readFileSync(new URL('../../ui/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /getElementById\('(stage|curtain)'\)/, 'ui/app.js never touches the stage nodes');
});
