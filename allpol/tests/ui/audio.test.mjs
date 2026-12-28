// The game's sound, tested in headless Chromium through the real game (style bible 2, section 11). Nobody here can
// hear: every check is a number the engine reports through stage.audio().probe() (the state of the context, the cue
// on, the gains of the buses, the level at the output, the bytes of decoded audio held), a request the page made, or
// the time a source was booked to start.
//   - silence before the first tap or key: no context, no audio code, no audio file
//   - one running context after a key, the title cue sounding, the cue swapped by a change of route
//   - switches and volume kept over a reload; both off holds no context
//   - a hidden tab is suspended; a context the browser leaves suspended is resumed by a later gesture
//   - broken or blocked audio never becomes a page error
//   - decoded audio never passes 60 MB
// Some checks need effects, rooms and stems that are not written yet, or cues a few seconds long: those run against
// a stand-in library (sine tones made here and served in place of assets/audio). Nothing of it is stored.
// Run alone: node --test tests/ui/audio.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

const CAP = 60e6;
// the library as shipped: a cue or a bed the table names is heard only once its file is in this index
const INDEX = JSON.parse(readFileSync(new URL('../../assets/audio/index.json', import.meta.url), 'utf8'));
const CODE = ['ui/audio/index.js', 'ui/audio/engine.js', 'ui/audio/cues.js'];
const fileOf = (kind, id) => (INDEX[kind][id] ? `assets/audio/${INDEX[kind][id].file}?v=${INDEX[kind][id].v}` : null);
const tunes = (held) => held.filter((f) => f.startsWith('music/'));
const DAY = INDEX.music['wellington-street']; // the day cue as shipped: its file and its loop period may change, its id does not
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const mb = (n) => (n / 1e6).toFixed(1);

let srv, browser;
before(async () => { srv = await serve(0); browser = await chromium.launch(); });
after(async () => { await browser?.close().catch(() => {}); await srv?.close().catch(() => {}); });

// ---------------------------------------------------------------------------------------------- the stand-in library
/** A sine tone as a 16-bit WAV file. */
function tone({ seconds, hz = 220, amp = 0.25, ch = 1, rate = 8000 }) {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * ch * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * ch * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(ch, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * ch * 2, 28); b.writeUInt16LE(ch * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * ch * 2, 40);
  for (let i = 0; i < n; i++) { const v = Math.round(32767 * amp * Math.sin(2 * Math.PI * hz * i / rate)); for (let c = 0; c < ch; c++) b.writeInt16LE(v, 44 + (i * ch + c) * 2); }
  return b;
}
/**
 * standIn({ music, sfx }) → { index, files }. An entry: [seconds, loop period or null, more]. more.stems: a number of
 * stems (kept mono at 32 kHz); more.ch: channels. The ids are the ones the cue table names.
 */
function standIn({ music = {}, sfx = {} }) {
  const index = { v: 1, music: {}, sfx: {} };
  const files = {};
  let hz = 180;
  for (const [kind, set] of [['music', music], ['sfx', sfx]]) {
    for (const [id, [seconds, loop = null, more = {}]] of Object.entries(set)) {
      const ch = more.ch || 1;
      const e = { file: `${kind}/${id}.wav`, v: 'feedf00d', seconds, loop_s: loop, ch };
      if (more.stems) { e.stems = Array.from({ length: more.stems }, (_, i) => `${kind}/${id}-${i + 1}.wav`); e.rate = 32000; }
      for (const f of e.stems || [e.file]) files[f] = tone({ seconds, ch, hz: (hz += 20), amp: more.amp ?? 0.25 });
      index[kind][id] = e;
    }
  }
  return { index, files };
}
const ROOMS = { 'room-hill-outdoor': [1, 1], 'room-office-day': [1, 1], 'room-office-night': [1, 1], 'bed-clock': [1, 1], 'bed-street': [1, 1], 'room-chamber': [1, 1], 'room-tube': [1, 1], 'room-hall': [1, 1], 'division-bell-loop': [1, 1] };

// ---------------------------------------------------------------------------------------------- the page
/* istanbul ignore next: runs in the browser before any script of the page */
function instrument() {
  globalThis.__contexts = 0;
  globalThis.__starts = [];
  for (const k of ['AudioContext', 'webkitAudioContext']) {
    const Real = globalThis[k];
    if (!Real) continue;
    globalThis[k] = class extends Real {
      constructor(...a) { super(...a); globalThis.__contexts++; if (globalThis.__refuse) this.suspend(); }
      // a test sets __refuse: the context then starts suspended and its first __refuse resumes are refused
      resume() { if ((globalThis.__refused || 0) < (globalThis.__refuse || 0)) { globalThis.__refused = (globalThis.__refused || 0) + 1; return Promise.reject(new DOMException('not allowed', 'NotAllowedError')); } return super.resume(); }
    };
  }
  const start = globalThis.AudioBufferSourceNode?.prototype.start;
  if (start) globalThis.AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
    const b = this.buffer;
    globalThis.__starts.push({ when, seconds: b?.duration, rate: b?.sampleRate, ch: b?.numberOfChannels, at: this.context.currentTime });
    return start.call(this, when, ...rest);
  };
}

/** Open the game at its title. library: a stand-in from standIn(); storage: localStorage before the page; init: a script before the page. */
async function open({ library = null, storage = null, init = null, clock = false, query = 'gm=desk&seed=31' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (init) await ctx.addInitScript(init);
  await ctx.addInitScript(instrument);
  if (storage) await ctx.addInitScript((kv) => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); } }, storage);
  // every question the game asks is answered yes
  await ctx.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  if (clock) await page.clock.install();
  const asked = []; // every request for audio code or audio files, as a path under the game
  const errors = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('request', (r) => { const u = r.url(); if (u.startsWith(srv.url) && /\/(assets\/audio|ui\/audio)\//.test(u)) asked.push(u.slice(srv.url.length)); });
  if (library) await page.route(/\/assets\/audio\//, (route) => {
    const path = new URL(route.request().url()).pathname.split('/assets/audio/')[1];
    if (path === 'index.json') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(library.index) });
    return library.files[path] ? route.fulfill({ status: 200, contentType: 'audio/wav', body: library.files[path] }) : route.fulfill({ status: 404, body: 'not found' });
  });
  await page.goto(`${srv.url}?${query}`);
  await page.waitForSelector('.ui-title');
  const stage = (fn, ...args) => page.evaluate(async ([f, a]) => { const s = await import(new URL('ui/kit/stage.js', document.baseURI).href); return s[f](...a); }, [fn, args]);
  const audio = (fn, ...args) => page.evaluate(async ([f, a]) => { const s = await import(new URL('ui/kit/stage.js', document.baseURI).href); return s.audio()?.[f](...a) ?? null; }, [fn, args]);
  const probe = () => audio('probe');
  /** Poll the probe until `ok(probe)`; fails with the last probe in the message. */
  const until = async (ok, what, ms = 20000) => {
    const end = Date.now() + ms;
    let p = null;
    for (;;) {
      p = await probe();
      if (p && ok(p)) return p;
      if (Date.now() > end) assert.fail(`waited ${ms} ms for: ${what}. Last probe: ${JSON.stringify(p && { ...p, plan: p.plan?.music })}`);
      await wait(80);
    }
  };
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); if (sel) await page.waitForSelector(sel); await wait(150); };
  const contexts = () => page.evaluate(() => globalThis.__contexts);
  const starts = () => page.evaluate(() => globalThis.__starts);
  return { page, ctx, asked, errors, stage, audio, probe, until, go, contexts, starts, close: () => ctx.close().catch(() => {}) };
}
const DAYLIGHT = { phase: 'morning', season: 'summer', weather: 'clear' };

// ---------------------------------------------------------------------------------------------- the real game, the real files
test('silent until the first key; then one running context and the title cue; a change of route swaps the cue; the walk stays under 60 MB', { timeout: 240000 }, async () => {
  const t = await open();
  try {
    const { page, asked, errors, probe, until, go, contexts, audio } = t;
    await page.waitForLoadState('networkidle');
    assert.equal(await contexts(), 0, 'no audio context before a gesture');
    assert.deepEqual(asked, [], 'no request under assets/audio or ui/audio before a gesture');
    assert.equal(await probe(), null, 'no engine before a gesture');

    await page.keyboard.press('Shift');
    let p = await until((q) => q.cue === 'hill-1979' && q.trackGain === 1, 'the title cue at full gain');
    assert.equal(await contexts(), 1, 'one context, made in the gesture');
    assert.equal(p.context, 'running');
    assert.deepEqual(await audio('state'), { volume: 0.35, music: true, sound: true, running: true }, 'the interface the sound key reads');
    assert.deepEqual(asked.slice(0, 4), [...CODE, 'assets/audio/index.json'], 'the engine first, then the index');
    assert.match(fileOf('music', 'hill-1979'), /\.mp3\?v=[0-9a-f]{8}$/, 'a cue is asked for by its version, so it can be cached for good');
    const title = [fileOf('music', 'hill-1979'), fileOf('sfx', 'room-hill-outdoor')].filter(Boolean);
    assert.deepEqual(asked.slice(4).sort(), title.sort(), 'then the title cue and its room, and nothing else');
    p = await until((q) => q.level > 0.002, 'a signal at the output');
    console.log(`title: hill-1979 sounding, output level ${p.level.toFixed(4)} RMS at volume 0.35, ${mb(p.bytes)} MB decoded at ${p.rate} Hz`);
    assert.equal(p.left, 0, 'the title theme is stated once');
    assert.equal(p.musicBus, 1); assert.ok(near(p.master, 0.35, 1e-6));
    assert.deepEqual(p.rooms, ['room-hill-outdoor'], 'the room the scene asks for (heard once its recording exists)');

    // the statement carries through the pull into the builder; the builder's own cue begins when a name is typed
    await go('#new', '.ui-life');
    await wait(600);
    p = await probe();
    assert.equal(p.cue, 'hill-1979', 'New game does not cut the title cue');
    const cues = p.cues;
    await page.fill('input[data-field="name"]', 'Morag Sinclair'); await page.press('input[data-field="name"]', 'Tab');
    const mid = await until((q) => q.cue === 'wellington-street' && q.trackGain > 0.05 && q.trackGain < 0.98, 'the new cue part-way up its fade', 20000);
    assert.equal(tunes(mid.held).length, 2, 'two cues are held for the length of the cross-fade');
    assert.ok(mid.bytes <= CAP, `${mb(mid.bytes)} MB held in the cross-fade`);
    p = await until((q) => q.cue === 'wellington-street' && q.trackGain === 1 && tunes(q.held).length === 1, 'the cue of the scene left is let go');
    assert.deepEqual(tunes(p.held), [DAY.file]);
    assert.equal(p.period, DAY.loop_s, 'the loop period comes from the index');
    assert.ok(near(p.next - p.time, DAY.loop_s, 4) && p.left === 1, `two passes: the second is due one period after the first (in ${(p.next - p.time).toFixed(2)} s)`);
    assert.equal(p.cues, cues + 1);
    assert.deepEqual([...p.rooms].sort(), ['bed-clock', 'bed-street', 'room-office-day']);

    // start the game and walk it
    await page.click('[data-field="position"][data-value="candidate"]'); await page.click('[data-field="party"][data-value="SC"]');
    await page.click('[data-field="homeProv"][data-value="QC"]'); await page.locator('[data-field="hometown"]').first().click();
    await page.click('[data-action="surprise"][data-field="riding"]'); await wait(80); await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 30000 });
    await wait(400);
    p = await probe();
    assert.equal(p.cue, 'wellington-street'); assert.equal(p.cues, cues + 1, 'a redraw or a new screen under the same music does not start it again');
    const seen = [];
    for (const hash of ['#index', '#office', '#news', '#news/paper', '#index', '#house', '#qp', '#polls', '#settings', '#rolodex', '#news/tv', '#pm', '#campaign', '#wrap', '#index']) {
      await go(hash);
      const scene = await t.stage('current');
      // the scene's cue when it is written, else no music
      p = await until((q) => !q.asked && q.cue === (INDEX.music[q.plan.music] ? q.plan.music : null), `${hash} (${scene.name}): its cue, or none`);
      seen.push(`${scene.name} ${p.cue || 'none'}`);
      assert.ok(p.peak <= CAP, `${hash}: ${mb(p.peak)} MB`);
    }
    await wait(1500);
    p = await probe();
    assert.deepEqual(tunes(p.held), [DAY.file], 'after the walk one cue is held');
    assert.ok(p.peak <= CAP, `decoded audio held never passed 60 MB on the walk (peak ${mb(p.peak)} MB)`);
    assert.equal(p.errors, 0, 'nothing failed on the way');
    assert.equal(await contexts(), 1, 'still the one context');
    console.log(`the walk: ${seen.join('; ')}`);
    console.log(`decoded audio held: peak ${mb(p.peak)} MB of ${mb(CAP)} (two cues in a cross-fade at ${p.rate} Hz)`);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('at 48 kHz, the rate of most phones, the cross-fade from the title cue to the builder\'s still fits under 60 MB', { timeout: 90000 }, async () => {
  const t = await open({ init: () => { const R = globalThis.AudioContext; globalThis.AudioContext = class extends R { constructor() { super({ sampleRate: 48000 }); } }; } });
  try {
    const { page, errors, until, go } = t;
    await page.keyboard.press('Shift');
    let p = await until((q) => q.cue === 'hill-1979' && q.trackGain === 1, 'the title cue');
    assert.equal(p.rate, 48000);
    const one = p.bytes;
    await go('#new', '.ui-life');
    await page.fill('input[data-field="name"]', 'Morag Sinclair'); await page.press('input[data-field="name"]', 'Tab');
    const mid = await until((q) => q.cue === 'wellington-street' && tunes(q.held).length === 2, 'both cues held in the cross-fade');
    p = await until((q) => q.cue === 'wellington-street' && q.trackGain === 1 && tunes(q.held).length === 1, 'then one');
    console.log(`at 48 kHz: the title cue ${mb(one)} MB, both cues in the cross-fade ${mb(mid.bytes)} MB, peak ${mb(p.peak)} MB of ${mb(CAP)}`);
    assert.ok(p.peak <= CAP, `peak ${mb(p.peak)} MB`);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('volume and the two switches are kept over a reload; music off fetches no music; both off holds no context; on again, the next gesture brings sound back', { timeout: 120000 }, async () => {
  const t = await open();
  try {
    const { page, asked, errors, probe, until, contexts, audio } = t;
    await page.keyboard.press('Shift');
    await until((q) => q.cue === 'hill-1979', 'the title cue');
    await audio('setVolume', 0.5);
    let p = await until((q) => near(q.master, 0.5, 0.001), 'the volume at the master');
    await audio('setMusic', false);
    p = await until((q) => q.cue === null && q.musicSwitch === 0 && tunes(q.held).length === 0, 'music off: the cue stops and its buffer is let go');
    assert.equal(p.context, 'running', 'sound is still on: the context stays');
    assert.equal(await page.evaluate(() => localStorage.getItem('allpol.audio.v1')), JSON.stringify({ volume: 0.5, music: false, sound: true }));

    await page.reload(); await page.waitForSelector('.ui-title'); await page.waitForLoadState('networkidle');
    assert.equal(await contexts(), 0, 'after the reload: no context before a gesture');
    const before = asked.length;
    await page.keyboard.press('Shift');
    await until((q) => q.context === 'running', 'a running context');
    await wait(700);
    assert.deepEqual(await audio('state'), { volume: 0.5, music: false, sound: true, running: true }, 'the stored choice is the one in force');
    assert.deepEqual(asked.slice(before).filter((u) => /music\//.test(u)), [], 'with music off no music is fetched');
    p = await probe();
    assert.equal(p.cue, null); assert.ok(near(p.master, 0.5, 1e-6)); assert.equal(p.musicSwitch, 0); assert.equal(p.soundSwitch, 1);
    await audio('setMusic', true);
    p = await until((q) => q.cue === 'hill-1979' && q.musicSwitch === 1, 'music on again: the scene\'s cue arrives');

    // both off: nothing is held, not even the context
    const made = await contexts();
    await audio('setMusic', false); await audio('setSound', false);
    p = await until((q) => q.context === 'none', 'both off: no context');
    assert.equal(p.bytes, 0); assert.deepEqual(p.held, []); assert.equal(p.cue, null);
    assert.deepEqual(await audio('state'), { volume: 0.5, music: false, sound: false, running: false });
    const quiet = asked.length;
    await page.keyboard.press('Shift'); await page.mouse.click(4, 4); await wait(400);
    assert.equal(await contexts(), made, 'both off: a key and a tap make no context');
    assert.equal(asked.length, quiet, 'and fetch nothing');
    // on again: the gesture after it makes a new context, and the engine takes it
    await audio('setSound', true); await audio('setMusic', true);
    await page.keyboard.press('Shift');
    p = await until((q) => q.context === 'running' && q.cue === 'hill-1979', 'sound is back on the next gesture');
    assert.equal(await contexts(), made + 1);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('both switches off from the start: taps and keys make no context and fetch nothing of sound', { timeout: 60000 }, async () => {
  const t = await open({ storage: { 'allpol.audio.v1': JSON.stringify({ volume: 0.35, music: false, sound: false }) } });
  try {
    const { page, asked, errors, probe, contexts, go } = t;
    await page.keyboard.press('Shift'); await page.mouse.click(4, 4); await go('#new', '.ui-life'); await page.keyboard.press('Tab');
    await wait(500);
    assert.equal(await contexts(), 0); assert.deepEqual(asked, []); assert.equal(await probe(), null);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('a hidden tab is suspended and its clock stops; shown again it runs', { timeout: 60000 }, async () => {
  const t = await open();
  try {
    const { page, errors, probe, until } = t;
    await page.mouse.click(4, 4);
    await until((q) => q.cue === 'hill-1979' && q.level > 0.001, 'the title cue sounding');
    const show = (v) => page.evaluate((state) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await show('hidden');
    const h1 = await until((q) => q.context === 'suspended', 'hidden: suspended');
    await wait(500);
    const h2 = await probe();
    assert.ok(near(h2.time, h1.time, 0.02), `the context's clock stands still while hidden (moved ${(h2.time - h1.time).toFixed(3)} s)`);
    await show('visible');
    const v = await until((q) => q.context === 'running' && q.time > h2.time + 0.2, 'shown again: running');
    assert.equal(v.cue, 'hill-1979', 'the cue goes on where it was');
    assert.equal(v.cues, h1.cues, 'and is not started again');
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('a context left suspended by the first gesture is resumed by the second, and sound starts then; a second refusal is not the end of asking', { timeout: 90000 }, async () => {
  // as an iPhone may do: the context made in the first gesture stays suspended, and its first resumes are refused
  for (const refusals of [1, 2]) {
    const t = await open({ init: `globalThis.__refuse = ${refusals};` });
    try {
      const { page, asked, errors, probe, until, contexts, audio } = t;
      await page.keyboard.press('Shift');
      let p = await until((q) => q.context === 'suspended', 'the engine holds the suspended context');
      await wait(400);
      p = await probe();
      assert.equal(p.context, 'suspended'); assert.equal(p.cue, null);
      assert.equal((await audio('state')).running, false);
      assert.equal(asked.filter((u) => /assets\/audio\/(music|sfx)\//.test(u)).length, 0, 'nothing is fetched for a context that does not run');
      for (let g = 2; g <= refusals; g++) { // refused again: the request is not given up
        await page.keyboard.press('Shift');
        await wait(300);
        assert.equal((await probe()).context, 'suspended');
      }
      assert.equal(await page.evaluate(() => globalThis.__refused), refusals, 'each gesture asked for a resume');
      await page.keyboard.press('Shift');
      p = await until((q) => q.context === 'running' && q.cue === 'hill-1979' && q.level > 0.001, `gesture ${refusals + 1} resumes it and the title cue sounds`);
      assert.equal(await contexts(), 1, 'the same context: none was made in its place');
      assert.equal((await audio('state')).running, true);
      assert.deepEqual(errors, []);
    } finally { await t.close(); }
  }
});

test('blocked or broken audio never becomes a page error', { timeout: 180000 }, async () => {
  const cases = {
    'every audio file answers 404': { route: (route) => route.fulfill({ status: 404, body: 'not found' }) },
    'the index is there and every cue answers 404': { route: (route) => (/index\.json/.test(route.request().url()) ? route.continue() : route.fulfill({ status: 404, body: 'not found' })), counted: true },
    'the index is missing': { route: (route) => (/index\.json/.test(route.request().url()) ? route.fulfill({ status: 404, body: '' }) : route.continue()) },
    'the index is not JSON': { route: (route) => (/index\.json/.test(route.request().url()) ? route.fulfill({ status: 200, contentType: 'application/json', body: '<html>' }) : route.continue()) },
    'every cue is a broken file': { route: (route) => (/\.mp3/.test(route.request().url()) ? route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.alloc(4000, 7) }) : route.continue()), counted: true },
    'the network drops every audio request': { route: (route) => route.abort() },
    'no Web Audio at all': { init: () => { globalThis.AudioContext = undefined; globalThis.webkitAudioContext = undefined; } },
    'the context cannot be made': { init: () => { globalThis.AudioContext = class { constructor() { throw new Error('blocked'); } }; } },
    'the context never runs': { init: () => { const R = globalThis.AudioContext; globalThis.AudioContext = class extends R { constructor(...a) { super(...a); this.suspend(); } resume() { return Promise.reject(new Error('no')); } }; } },
  };
  for (const [name, { route, init, counted }] of Object.entries(cases)) {
    const t = await open({ init });
    try {
      const { page, errors, go, stage, audio, probe } = t;
      const lost = [];
      await page.evaluate(() => addEventListener('unhandledrejection', (e) => { (globalThis.__lost ||= []).push(String(e.reason)); }));
      if (route) await page.route(/\/assets\/audio\//, route);
      await page.keyboard.press('Shift'); await page.mouse.click(4, 4);
      await wait(500);
      await go('#new', '.ui-life');
      await page.fill('input[data-field="name"]', 'Morag Sinclair'); await page.press('input[data-field="name"]', 'Tab');
      for (const m of ['press', 'stamp', 'order', 'bells', 'count-tick', 'lamp-on', 'lamp-off', 'paper-lands']) await stage('moment', m);
      await stage('moment', 'division-result', { won: true }); await stage('moment', 'government-falls', { won: false });
      for (const s of ['broadcast', 'election-night', 'division', 'hill']) await stage('hold', s, { phase: 'night', season: 'winter', weather: 'rain' });
      await stage('release');
      await audio('setVolume', 0.4); await audio('setMusic', false); await audio('setMusic', true);
      await wait(900);
      lost.push(...(await page.evaluate(() => globalThis.__lost || [])));
      const p = await probe();
      assert.deepEqual(errors, [], `${name}: no page error`);
      assert.deepEqual(lost, [], `${name}: no promise left unhandled`);
      assert.equal(p?.cue ?? null, null, `${name}: no cue plays`);
      if (counted) assert.ok(p.errors > 0, `${name}: the engine met the failures and kept them to itself`);
      assert.equal(await page.locator('.ui-life').count(), 1, `${name}: the game goes on`);
      console.log(`fails quiet: ${name} (context ${p ? p.context : 'none'}, ${p ? p.errors : 0} counted)`);
    } finally { await t.close(); }
  }
});

// ---------------------------------------------------------------------------------------------- the stand-in library
test('effects, stings and rules: the music dips 6 dB under a foreground effect and 9 dB under a sting and comes back; the switches are separate', { timeout: 120000 }, async () => {
  const library = standIn({
    music: { 'hill-1979': [40], 'victory-sting': [1.2], 'defeat-sting': [1.2] },
    sfx: { ...ROOMS, 'key-press': [0.05], 'rubber-stamp': [0.8], 'typewriter-key': [0.05], 'lamp-switch': [0.1] },
  });
  const t = await open({ library });
  try {
    const { page, asked, errors, probe, until, stage, audio } = t;
    await page.keyboard.press('Shift');
    let p = await until((q) => q.cue === 'hill-1979' && q.trackGain === 1 && q.roomsOn.length === 1, 'the stand-in title cue and its room');
    // the gain from file to output is the volume and nothing else (the limiter's make-up gain is taken off again)
    await audio('setSound', false);
    await until((q) => q.soundSwitch === 0 && q.rooms.length === 0, 'sound off: the room is let go');
    await wait(250);
    const levels = []; for (let i = 0; i < 5; i++) { levels.push((await probe()).level); await wait(60); }
    const level = levels.reduce((a, b) => a + b, 0) / levels.length;
    const expected = 0.25 / Math.SQRT2 * 0.35;
    const off = 20 * Math.log10(level / expected);
    console.log(`a 0.25 sine at volume 0.35 reaches the output at ${level.toFixed(4)} RMS; ${expected.toFixed(4)} expected (${off >= 0 ? '+' : ''}${off.toFixed(2)} dB)`);
    assert.ok(Math.abs(off) < 0.5, `the output is within 0.5 dB of file level times volume (${off.toFixed(2)} dB)`);
    assert.equal((await probe()).shots, 0);
    await stage('moment', 'stamp'); await wait(300);
    assert.equal((await probe()).shots, 0, 'with sound off no effect plays');
    await audio('setSound', true);
    await until((q) => q.roomsOn.length === 1, 'sound on: the room is back');

    // a touch effect does not move the music; a foreground effect dips it 6 dB; it is back within 1.5 s of the effect's end
    await stage('moment', 'press');
    p = await until((q) => q.shots === 1, 'the key press sounds');
    assert.equal(p.musicBus, 1, 'a touch effect leaves the music alone');
    await stage('moment', 'stamp');
    const t0 = Date.now();
    p = await until((q) => q.shots === 2 && near(q.musicBus, 0.501, 0.02), 'the music 6 dB down under the stamp', 5000);
    p = await until((q) => q.musicBus === 1, 'the music back');
    const back = (Date.now() - t0) / 1000;
    console.log(`ducking: the music was back ${back.toFixed(2)} s after a 0.8 s stamp began`);
    assert.ok(back < 0.8 + 1.5, `the music returns within 1.5 s of the effect's end (${back.toFixed(2)} s after it began)`);
    // a line break sounds at most twice a second
    for (let i = 0; i < 4; i++) await stage('moment', 'typing');
    await wait(300);
    assert.equal((await probe()).shots, 3, 'four line breaks at once: one key sounds');
    // an effect that has no file yet: nothing is fetched and nothing fails
    const n = asked.length;
    await stage('moment', 'page-turn'); await stage('moment', 'hear'); await wait(200);
    assert.equal(asked.length, n); assert.equal((await probe()).shots, 3);

    // a sting: 9 dB
    await stage('moment', 'division-result', { won: true });
    p = await until((q) => q.shots === 4 && near(q.musicBus, 0.355, 0.02), 'the music 9 dB down under the sting', 5000);
    assert.ok(asked.includes('assets/audio/music/victory-sting.wav?v=feedf00d'));
    p = await until((q) => q.musicBus === 1 && !q.held.includes('music/victory-sting.wav'), 'the music back and the sting let go');

    // music off: the room and the effects still sound; the stings do not
    await audio('setMusic', false);
    p = await until((q) => q.cue === null && q.musicSwitch === 0, 'music off');
    await wait(200);
    assert.ok((await probe()).level > 0.01, 'the room still sounds with music off');
    await stage('moment', 'division-result', { won: false }); await stage('moment', 'stamp');
    p = await until((q) => q.shots === 5, 'an effect with music off');
    await wait(300);
    assert.equal((await probe()).shots, 5, 'no sting with music off');
    assert.ok(!asked.some((u) => /defeat-sting/.test(u)));
    await audio('setMusic', true);
    await until((q) => q.cue === 'hill-1979' && q.trackGain === 1, 'music on again');

    // order: the room drops 12 dB in a fifth of a second and comes back over three
    await stage('moment', 'order');
    p = await until((q) => near(q.roomBus, 0.251, 0.02), 'the room 12 dB down', 3000);
    await wait(1200);
    p = await probe();
    assert.ok(p.roomBus > 0.3 && p.roomBus < 0.95, `the room is on its way back (${p.roomBus.toFixed(2)})`);
    await until((q) => q.roomBus === 1, 'the room back');

    // a government falls: two seconds with every bus muted, then the sting
    const shots = (await probe()).shots;
    await stage('moment', 'government-falls', { won: false });
    const f0 = Date.now();
    await until((q) => q.master === 0, 'every bus muted', 2000);
    await wait(900);
    p = await probe();
    assert.equal(p.master, 0); assert.ok(p.level < 0.0005, `silence (${p.level.toFixed(5)})`); assert.equal(p.shots, shots, 'nothing sounds in the two seconds');
    p = await until((q) => q.shots === shots + 1, 'the sting after the silence');
    const after = (Date.now() - f0) / 1000;
    assert.ok(after >= 1.9, `the sting waited for the silence (${after.toFixed(2)} s)`);
    await until((q) => near(q.master, 0.35, 0.001), 'the volume back');
    assert.equal((await probe()).errors, 0);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('statement, then the room, and back after four minutes; passes one period apart; day and night swap on the lamp; stems start on one sample and follow progress', { timeout: 180000 }, async () => {
  const library = standIn({
    music: {
      'hill-1979': [3], 'wellington-street': [2.5, 2], 'desk-at-night': [2.5, 2], 'the-count': [4, 3, { stems: 3 }], 'the-bells': [2.5, 2],
      'top-of-the-hour': [2], 'top-of-the-hour-bed': [3], 'victory-sting': [1], order: [30],
    },
    sfx: { ...ROOMS, 'lamp-switch': [0.1], 'count-tick': [0.05], 'flap-board': [0.1] },
  });
  const t = await open({ library, clock: true });
  try {
    const { page, asked, errors, probe, until, stage, starts } = t;
    await page.keyboard.press('Shift');
    let p = await until((q) => q.cue === 'hill-1979', 'the title cue');
    // it states itself once and gives way to the room
    p = await until((q) => q.cue === null && q.resting === 'hill-1979', 'the statement is over');
    assert.deepEqual(p.held.filter((f) => f.startsWith('music/')), [], 'its buffer is let go');
    assert.deepEqual(p.roomsOn, ['room-hill-outdoor'], 'the room carries the scene');
    const once = asked.filter((u) => /hill-1979/.test(u)).length;
    await wait(1500);
    assert.equal((await probe()).cue, null, 'it does not come straight back');
    await page.clock.fastForward(239000 - 1500);
    await wait(700);
    assert.equal((await probe()).cue, null, 'not before four minutes');
    await page.clock.fastForward(2000);
    p = await until((q) => q.cue === 'hill-1979', 'after four minutes in the same scene the cue returns');
    assert.equal(asked.filter((u) => /hill-1979/.test(u)).length, once + 1);

    // the working cue: two passes, the second exactly one period after the first, while the first one's tail rings on
    await stage('hold', 'hill', DAYLIGHT);
    p = await until((q) => q.cue === 'wellington-street', 'the day cue');
    assert.equal(p.left, 1);
    p = await until((q) => q.cue === 'wellington-street' && q.left === 0, 'the second pass booked');
    const passes = (await starts()).filter((s) => near(s.seconds, 2.5, 0.01)).slice(-2);
    assert.ok(Math.abs(passes[1].when - passes[0].when - 2) < 1e-9, `the second pass starts one period (2.000 s) after the first: ${(passes[1].when - passes[0].when).toFixed(9)}`);
    assert.ok(passes[1].when > passes[1].at, 'and is booked ahead of time, not started late');
    p = await until((q) => q.cue === null && q.resting === 'wellington-street', 'stated twice, then the room');
    // another screen under the same music is not an arrival
    const cues = p.cues;
    await stage('hold', 'office', DAYLIGHT);
    await wait(900);
    p = await probe();
    assert.equal(p.cue, null); assert.equal(p.resting, 'wellington-street'); assert.equal(p.cues, cues, 'the cue is not started again: it is resting');
    assert.deepEqual([...p.rooms].sort(), ['bed-clock', 'bed-street', 'room-office-day']);

    // the lamp: day and night working cues swap
    await stage('moment', 'lamp-on');
    p = await until((q) => q.cue === 'desk-at-night', 'lamp-on: the night cue');
    assert.deepEqual([...p.rooms].sort(), ['bed-clock', 'room-office-night']);
    await stage('moment', 'lamp-off');
    p = await until((q) => q.cue === 'wellington-street', 'lamp-off: the day cue');
    await stage('hold', 'board', { ...DAYLIGHT, phase: 'dusk', season: 'winter', weather: 'rain' });
    p = await until((q) => q.cue === 'desk-at-night', 'a scene at dusk: the night cue');
    assert.deepEqual([...p.rooms].sort(), ['bed-clock', 'bed-radiator', 'rain-on-glass', 'room-office-night'], 'the office bed by hour, season and weather');
    assert.deepEqual(p.roomsOn.sort(), ['bed-clock', 'room-office-night'], 'beds that are not recorded yet are absent, without an error');
    await stage('hold', 'settings', { ...DAYLIGHT, phase: 'dusk', season: 'winter', weather: 'rain' });
    await wait(300);
    p = await probe();
    assert.equal(p.cue, 'desk-at-night', 'Settings keeps what was playing');
    assert.deepEqual([...p.rooms].sort(), ['bed-clock', 'bed-radiator', 'rain-on-glass', 'room-office-night'], 'and its room');

    // stems: one sample, mono at 32 kHz, joining with progress
    await stage('hold', 'election-night', { ...DAYLIGHT, progress: 0 });
    p = await until((q) => q.cue === 'the-count' && q.stems.length === 3, 'the count');
    assert.deepEqual(p.stems, [1, 0, 0], 'at the start only the low stem sounds');
    const stems = (await starts()).filter((s) => near(s.seconds, 4, 0.01)).slice(0, 3);
    assert.equal(stems.length, 3);
    assert.ok(stems.every((s) => s.when === stems[0].when), 'the three stems start on the same sample');
    assert.ok(stems.every((s) => s.rate === 32000 && s.ch === 1), `stems are held mono at 32 kHz (${stems.map((s) => `${s.ch} ch ${s.rate} Hz`).join(', ')})`);
    const stemBytes = 3 * 4 * 32000 * 4;
    assert.ok(p.held.filter((f) => /the-count/.test(f)).length === 3 && p.bytes >= stemBytes && p.bytes < stemBytes + 3e6, `three stems of 4 s cost ${stemBytes} bytes (held ${p.bytes} with the rooms and the cue fading out)`);
    await stage('moment', 'seat-called', { progress: 0.5 });
    p = await until((q) => q.stems[1] === 1 && q.stems[2] === 0, 'half the seats called: the second stem has joined');
    await stage('moment', 'seat-called', { progress: 1 });
    p = await until((q) => q.stems.every((v) => v === 1), 'every seat called: all three');
    assert.equal(p.cue, 'the-count');
    await stage('hold', 'convention', DAYLIGHT);
    p = await until((q) => q.cue === 'the-count' && q.stems[1] === 0 && q.stems[2] === 0, 'the convention: the low stem alone');

    // the television: the ident states itself, then the bed comes in under it
    const n0 = (await starts()).length;
    await stage('hold', 'broadcast', DAYLIGHT);
    p = await until((q) => q.cue === 'top-of-the-hour-bed', 'the bed');
    const air = (await starts()).slice(n0).filter((s) => near(s.seconds, 2, 0.01) || near(s.seconds, 3, 0.01));
    const ident = air.find((s) => near(s.seconds, 2, 0.01)); const bedStart = air.find((s) => near(s.seconds, 3, 0.01));
    assert.ok(ident && bedStart, 'the ident and the bed were both started');
    assert.ok(near(bedStart.when - ident.at, 1, 0.3), `the bed begins one second before the two-second ident ends (${(bedStart.when - ident.at).toFixed(2)} s after it began)`);

    // a division: the bells until the first count-tick, then no music; the sting on the result
    await stage('hold', 'division', DAYLIGHT);
    p = await until((q) => q.cue === 'the-bells', 'the bells');
    await stage('moment', 'bells');
    p = await until((q) => q.roomsOn.includes('division-bell-loop'), 'the division bell joins the room');
    await stage('moment', 'count-tick');
    p = await until((q) => q.cue === null && !q.rooms.includes('division-bell-loop'), 'the count begins: the bells stop');
    await stage('moment', 'count-tick'); await stage('moment', 'bells');
    await wait(300);
    p = await probe();
    assert.equal(p.cue, null); assert.ok(!p.rooms.includes('division-bell-loop'), 'the count has no music');
    const shots = p.shots;
    await stage('moment', 'division-result', { won: true });
    await until((q) => q.shots === shots + 1, 'the sting of the result');
    // a cue that is not written yet: the House has its room and no music
    await stage('hold', 'question-period', DAYLIGHT);
    p = await until((q) => q.cue === null && q.roomsOn.includes('room-chamber'), 'Question Period: the room, no music');
    assert.equal(p.plan.music, null);
    assert.equal(p.errors, 0);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('decoded audio never passes 60 MB: when two cues and the rooms do not fit together, the old cue goes first', { timeout: 180000 }, async () => {
  // three cues of 150 s (26.5 MB each once decoded at 44.1 kHz mono) and stereo beds of 12 s (4.2 MB each)
  const bed = [12, 12, { ch: 2 }];
  const library = standIn({
    music: { 'hill-1979': [150, 148], 'wellington-street': [150, 148], 'desk-at-night': [150, 148] },
    sfx: { 'room-hill-outdoor': bed, 'room-office-day': bed, 'bed-clock': bed, 'bed-street': bed, 'room-office-night': bed, 'key-press': [0.05] },
  });
  const t = await open({ library });
  try {
    const { page, errors, probe, until, stage } = t;
    let peak = 0;
    const watch = setInterval(async () => { try { const q = await probe(); if (q) peak = Math.max(peak, q.bytes, q.peak); } catch { /* the page is closing */ } }, 50);
    try {
      await page.keyboard.press('Shift');
      let p = await until((q) => q.cue === 'hill-1979' && q.roomsOn.length === 1, 'the title cue and its room');
      const cue = 150 * p.rate * 4; const room = 12 * p.rate * 2 * 4;
      assert.ok(near(p.bytes, cue + room, 0.02 * (cue + room)), `one cue and one bed: ${mb(p.bytes)} MB (${mb(cue + room)} expected)`);
      // the office's three beds and the day cue do not fit beside the title cue: it goes first
      await stage('hold', 'office', DAYLIGHT);
      p = await until((q) => q.cue === 'wellington-street' && q.roomsOn.length === 3 && q.held.length === 4, 'the day cue and three beds');
      assert.ok(near(p.bytes, cue + 3 * room, 0.02 * (cue + 3 * room)), `${mb(p.bytes)} MB`);
      assert.ok(p.peak <= CAP, `peak ${mb(p.peak)} MB`);
      for (let i = 0; i < 3; i++) {
        await stage('moment', 'lamp-on');
        p = await until((q) => q.cue === 'desk-at-night' && tunes(q.held).length === 1, 'the night cue alone');
        assert.ok(p.peak <= CAP, `peak ${mb(p.peak)} MB`);
        await stage('moment', 'lamp-off'); await stage('moment', 'press');
        if (i === 1) { await stage('moment', 'lamp-on'); await stage('moment', 'lamp-off'); } // changes faster than a file can load
        p = await until((q) => q.cue === 'wellington-street' && tunes(q.held).length === 1, 'the day cue alone');
        assert.ok(p.peak <= CAP, `peak ${mb(p.peak)} MB`);
      }
      await stage('hold', 'title', DAYLIGHT);
      p = await until((q) => q.cue === 'hill-1979' && tunes(q.held).length === 1, 'the title cue again');
      await wait(300);
      p = await probe();
      peak = Math.max(peak, p.peak);
      console.log(`the stand-in walk: peak ${mb(peak)} MB of decoded audio held, cap ${mb(CAP)} MB; ${p.fetched} files decoded`);
      assert.ok(peak <= CAP, `decoded audio held never passed 60 MB (peak ${mb(peak)} MB)`);
      assert.ok(peak > 0.6 * CAP, 'and the walk did press against the cap');
      assert.equal(p.cap, CAP);
      assert.equal(p.errors, 0);
      assert.deepEqual(errors, []);
    } finally { clearInterval(watch); }
  } finally { await t.close(); }
});
