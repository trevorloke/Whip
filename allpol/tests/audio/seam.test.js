// The sound seam as the audio chain may rely on it (style bible 2, section 11.2; ui/kit/stage.js, owned by the
// visual chain). The same vocabularies as tests/art/stage.test.js, imported by path: a scene or a moment is added
// in ui/kit/stage.js and in both tests in one commit, and the audio chain maps it in its next batch.
// What the engine is promised: two document events with a fixed detail, the scene already on screen through
// current(), the stored preference under one key, and start(stage, ctx) called with the context of the gesture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setMaxListeners } from 'node:events';

const SCENES = ['title', 'builder', 'hill', 'board', 'thread', 'office', 'messages', 'people', 'newsstand', 'paper', 'broadcast', 'polls', 'house', 'question-period', 'division', 'campaign', 'travel', 'election-night', 'results', 'convention', 'institution', 'studio', 'oath', 'wait', 'review', 'ending', 'settings'];
const MOMENTS = ['press', 'open-sheet', 'close-sheet', 'page-turn', 'denied', 'post-sent', 'draft-saved', 'aide-read', 'message-sent', 'message-in', 'call-pickup', 'call-end', 'typing', 'hear', 'shame', 'plan-set', 'plan-cleared', 'stamp', 'filed', 'hired', 'turn-commit', 'turn-stage', 'turn-ready', 'turn-next', 'paper-lands', 'wire-urgent', 'on-air', 'bells', 'count-tick', 'division-result', 'order', 'seat-called', 'declared', 'sworn', 'leader', 'government-falls', 'milestone', 'death', 'lamp-on', 'lamp-off', 'cut-to-air', 'cut-from-air'];
const DETAIL = ['name', 'route', 'place', 'phase', 'season', 'weather', 'region', 'progress', 'own', 'won'];

const page = new EventTarget();
setMaxListeners(100, page);
globalThis.document = page;
let copy = 0;
const fresh = async () => import(`../../ui/kit/stage.js?seam=${++copy}`);
const heard = (type) => { const got = []; page.addEventListener(type, (e) => got.push(e.detail)); return got; };

test('the vocabularies the cue table must cover: 27 scenes and 42 moments', async () => {
  const stage = await fresh();
  assert.deepEqual([...stage.SCENES], SCENES);
  assert.deepEqual([...stage.MOMENTS], MOMENTS);
  for (const scene of Object.values(stage.ROUTE_SCENE)) assert.ok(SCENES.includes(scene), `${scene} is a scene`);
});

test('what a listener hears: allpol:scene and allpol:moment on the document, each with name and the nine detail keys', async () => {
  const stage = await fresh();
  const scenes = heard('allpol:scene'), moments = heard('allpol:moment');
  const S = { route: { name: 'board', args: ['commons'] }, game: { state: { week: 30 } } };
  stage.scene(stage.sceneOf(S), stage.detailOf(S));
  stage.scene(stage.sceneOf(S), stage.detailOf(S));
  stage.moment('stamp');
  assert.equal(scenes.length, 1, 'a redraw of the same scene is not sent twice');
  assert.deepEqual(Object.keys(scenes[0]), DETAIL);
  assert.deepEqual(Object.keys(moments[0]), DETAIL);
  assert.equal(scenes[0].name, 'board');
  assert.equal(scenes[0].place, 'commons', 'detail.place is the board or institution id');
  assert.ok(['morning', 'afternoon', 'dusk', 'night'].includes(scenes[0].phase), 'detail.phase is one of the four');
  assert.ok(['spring', 'summer', 'autumn', 'winter'].includes(scenes[0].season));
  assert.equal(moments[0].name, 'stamp');
  assert.equal(moments[0].place, 'commons', 'a moment carries the place of the scene on screen');
  // an engine that arrives after the scene was sent (it is fetched on the first gesture) asks for it
  assert.deepEqual(stage.current(), scenes[0]);
});

test('the engine hands itself over with registerAudio(), and the page hears allpol:audio-ready', async () => {
  const stage = await fresh();
  const ready = heard('allpol:audio-ready');
  const engine = { state: () => ({ volume: 0.35, music: true, sound: true, running: false }), setVolume() {}, setMusic() {}, setSound() {} };
  stage.registerAudio(engine);
  assert.equal(stage.audio(), engine);
  assert.equal(ready.length, 1);
});

test('the stored preference: key allpol.audio.v1 = { volume, music, sound }, quiet by default, announced as allpol:audio-pref', async () => {
  const pref = await import('../../ui/kit/soundpref.js?seam=pref');
  assert.equal(pref.SOUND_KEY, 'allpol.audio.v1');
  assert.deepEqual({ ...pref.SOUND_DEFAULTS }, { volume: 0.35, music: true, sound: true });
  const said = heard('allpol:audio-pref');
  const next = pref.writeSoundPref({ volume: 0.6 });
  assert.deepEqual(next, { volume: 0.6, music: true, sound: true });
  assert.deepEqual(said, [next]);
  assert.deepEqual(pref.readSoundPref(), next);
});

test('start(stage, ctx): called once, inside the first gesture, with the context made there; never before', async () => {
  const pref = await import('../../ui/kit/soundpref.js');
  pref.writeSoundPref({ volume: 0.35, music: true, sound: true });
  const made = [];
  globalThis.AudioContext = class extends EventTarget { constructor() { super(); this.state = 'suspended'; made.push(this); } resume() { this.state = 'running'; this.dispatchEvent(new Event('statechange')); return Promise.resolve(); } };
  try {
    const stage = await fresh();
    const doc = new EventTarget();
    const calls = [];
    stage.installUnlock(doc, async () => ({ start: (st, ctx) => calls.push({ st, ctx }) }));
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(calls.length, 0, 'no gesture: the engine is not started');
    assert.equal(made.length, 0, 'no gesture: no context');
    doc.dispatchEvent(new Event('keydown'));
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].ctx, made[0]);
    assert.equal(calls[0].ctx.state, 'running');
    for (const k of ['scene', 'moment', 'hold', 'release', 'current', 'registerAudio', 'audio', 'context', 'rearm']) assert.equal(typeof calls[0].st[k], 'function', `stage.${k}`);
    assert.deepEqual([...calls[0].st.MOMENTS], MOMENTS);
    doc.dispatchEvent(new Event('keydown'));
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(calls.length, 1, 'started once');
  } finally { delete globalThis.AudioContext; }
});

test('ui/audio/index.js exports start, and the seam is the only door: stage.js loads it on demand, no screen imports audio', () => {
  const engine = readFileSync(new URL('../../ui/audio/index.js', import.meta.url), 'utf8');
  assert.match(engine, /export\s+(async\s+)?function\s+start\b|export\s+const\s+start\b|export\s*\{[^}]*\bstart\b/, 'ui/audio/index.js exports start');
  const stage = readFileSync(new URL('../../ui/kit/stage.js', import.meta.url), 'utf8');
  assert.match(stage, /import\('\.\.\/audio\/index\.js'\)/, 'fetched with a dynamic import, on the gesture');
  assert.doesNotMatch(stage, /^import[^\n]*audio\//m, 'never a static import of the engine');
  assert.doesNotMatch(stage, /from '\.\.\/(screens|forum|news)\//, 'the seam imports no screen');
});
