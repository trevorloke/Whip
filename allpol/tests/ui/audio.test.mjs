// The game's sound, tested in headless Chromium through the real game (style bible 2, section 11). Nobody here can
// hear: every check is a number the engine reports through stage.audio().probe() (the state of the context, the piece
// on and where it stands, the gains of the buses, the level at the output, the bytes of decoded audio held) or a request
// the page made.
//   - silence before the first tap or key: no context, no audio code, no audio file
//   - after a key the title theme is streamed and there is a signal at the output; a piece carries on from one working
//     screen to the next; a stop in Quebec changes it; Question Period has none
//   - switches and volume kept over a reload; both off holds no context
//   - a hidden tab pauses the piece and it goes on from the same place; a context the browser leaves suspended is
//     resumed by a later gesture, and so is an audio element it refuses
//   - broken or blocked audio never becomes a page error
//   - decoded audio never passes 60 MB
// Some checks need effects and rooms that are not made yet, or pieces a few seconds long: those run against a stand-in
// library (sine tones made here and served in place of assets/audio). Nothing of it is stored.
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
// the library as shipped: an effect or a bed the table names is heard only once its file is in this index
const INDEX = JSON.parse(readFileSync(new URL('../../assets/audio/index.json', import.meta.url), 'utf8'));
const CODE = ['ui/audio/index.js', 'ui/audio/engine.js', 'ui/audio/cues.js', 'ui/audio/music.js'];
const fileOf = (kind, id) => (INDEX[kind][id] ? `assets/audio/${INDEX[kind][id].file}?v=${INDEX[kind][id].v}` : null);
const HILL = 'hill-1979', DAY = 'backbench-boogaloo'; // the first of the day pool: what a new player hears at the desk
const DAY_POOL = [DAY, 'dapper-dan', 'hotcake-syrup'], QUEBEC = ['allons-voir', 'claire-fontaine'];
const db = (d) => 10 ** (d / 20);
const FRONT = db(-2), UNDER = db(-10); // the gain of a piece the owner heard: 2 dB down for the file, 8 more under reading
/** The piece is on, on its element, and its element runs. */
const plays = (q, id) => q.music.on === id && q.player?.id === id && q.player.paused === false && q.player.at > 0.05;
const none = (q) => q.music.on === null && q.player?.id === null && q.player.fading.length === 0;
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
/** standIn({ music, sfx }) → { index, files }. An entry: [seconds, loop period or null, more]; more: ch, rate, amp, gain_db. The ids are the cue table's. */
function standIn({ music = {}, sfx = {} }) {
  const index = { v: 1, music: {}, sfx: {} };
  const files = {};
  let hz = 180;
  for (const [kind, set] of [['music', music], ['sfx', sfx]]) {
    for (const [id, [seconds, loop = null, more = {}]] of Object.entries(set)) {
      const ch = more.ch || 1;
      const e = { file: `${kind}/${id}.wav`, v: 'feedf00d', seconds, loop_s: loop, ch };
      for (const k of ['rate', 'gain_db']) if (more[k] != null) e[k] = more[k];
      files[e.file] = tone({ seconds, ch, hz: (hz += 20), amp: more.amp ?? 0.25 });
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
  for (const k of ['AudioContext', 'webkitAudioContext']) {
    const Real = globalThis[k];
    if (!Real) continue;
    globalThis[k] = class extends Real {
      constructor(...a) { super(...a); globalThis.__contexts++; if (globalThis.__refuse) this.suspend(); }
      // a test sets __refuse: the context then starts suspended and its first __refuse resumes are refused
      resume() { if ((globalThis.__refused || 0) < (globalThis.__refuse || 0)) { globalThis.__refused = (globalThis.__refused || 0) + 1; return Promise.reject(new DOMException('not allowed', 'NotAllowedError')); } return super.resume(); }
    };
  }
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
      if (Date.now() > end) assert.fail(`waited ${ms} ms for: ${what}. Last probe: ${JSON.stringify(p && { ...p, music: { ...p.music, plan: p.music.plan?.key } })}`);
      await wait(80);
    }
  };
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); if (sel) await page.waitForSelector(sel); await wait(150); };
  const contexts = () => page.evaluate(() => globalThis.__contexts);
  return { page, ctx, asked, errors, stage, audio, probe, until, go, contexts, close: () => ctx.close().catch(() => {}) };
}
const DAYLIGHT = { phase: 'morning', season: 'summer', weather: 'clear' };

// ---------------------------------------------------------------------------------------------- the real game, the real files
test('silent until the first key; then the title theme, streamed; a piece carries on from screen to screen; a stop in Quebec changes it; Question Period has none', { timeout: 300000 }, async () => {
  const t = await open();
  try {
    const { page, asked, errors, probe, until, go, contexts, audio, stage } = t;
    await page.waitForLoadState('networkidle');
    assert.equal(await contexts(), 0, 'no audio context before a gesture');
    assert.deepEqual(asked, [], 'no request under assets/audio or ui/audio before a gesture');
    assert.equal(await probe(), null, 'no engine before a gesture');

    await page.keyboard.press('Shift');
    let p = await until((q) => plays(q, HILL), 'the title theme');
    assert.equal(await contexts(), 1, 'one context, made in the gesture');
    assert.equal(p.context, 'running');
    assert.deepEqual(await audio('state'), { volume: 0.35, music: true, sound: true, running: true }, 'the interface the sound key reads');
    assert.deepEqual([...new Set(asked.slice(0, 5))].sort(), [...CODE, 'assets/audio/index.json'].sort(), 'the engine first, then the index');
    assert.match(fileOf('music', HILL), /\.mp3\?v=[0-9a-f]{8}$/, 'a piece is asked for by its version, so it can be cached for good');
    const files = () => [...new Set(asked.filter((u) => /assets\/audio\/(music|sfx)\//.test(u)))].sort();
    assert.deepEqual(files(), [fileOf('music', HILL), fileOf('sfx', 'room-hill-outdoor')].filter(Boolean).sort(), 'then the title theme and its room, and nothing else');
    p = await until((q) => q.level > 0.002, 'a signal at the output');
    console.log(`title: ${HILL} at ${p.player.at.toFixed(2)} s, output level ${p.level.toFixed(4)} RMS at volume 0.35, ${mb(p.bytes)} MB decoded (a piece is streamed)`);
    assert.ok(near(p.player.gain, 1, 1e-6), 'in front'); assert.equal(p.musicBus, 1); assert.ok(near(p.master, 0.35, 1e-6));
    assert.deepEqual(p.rooms, ['room-hill-outdoor'], 'the room the scene asks for (heard once its recording exists)');

    // the theme carries through the pull into the builder; the builder's own music begins when a name is typed
    await go('#new', '.ui-life');
    await wait(5000);
    p = await probe();
    assert.ok(plays(p, HILL), 'New game does not cut the title theme');
    await page.fill('input[data-field="name"]', 'Morag Sinclair'); await page.press('input[data-field="name"]', 'Tab');
    await wait(2500);
    assert.ok(plays(await probe(), HILL), 'a new scene must last four seconds before it changes the music');
    p = await until((q) => q.player.fading.includes(HILL), 'then the theme fades');
    p = await until((q) => plays(q, DAY), 'and the builder has its own');
    assert.ok(near(p.player.gain, UNDER, 1e-3), `under: ${p.player.gain.toFixed(3)}`); assert.deepEqual(p.player.fading, []);

    // start the game and walk the working screens: the same piece goes on, never started again
    await page.click('[data-field="position"][data-value="candidate"]'); await page.click('[data-field="party"][data-value="SC"]');
    await page.click('[data-field="homeProv"][data-value="QC"]'); await page.locator('[data-field="hometown"]').first().click();
    await page.click('[data-action="surprise"][data-field="riding"]'); await wait(80); await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 30000 });
    // the builder on a Quebec home may have gone on to the province's road; the desk's own pool answers either way
    p = await until((q) => q.music.plan.key === 'day' && DAY_POOL.concat('claire-fontaine').some((id) => plays(q, id)), 'a piece of the day pool at the desk', 40000);
    assert.ok(p.music.plan.pool.includes('claire-fontaine'), 'a player from Quebec has À la claire fontaine by day');
    const on = p.music.on, cues = p.cues, seen = [];
    let at = p.player.at;
    for (const hash of ['#index', '#office', '#pm', '#polls', '#settings', '#rolodex', '#index']) {
      await go(hash); await wait(4400);
      p = await probe();
      assert.ok(plays(p, on) && p.cues === cues, `${hash}: ${on} goes on (${p.music.on}, ${p.cues - cues} started since)`);
      assert.ok(p.player.at > at, `${hash}: from ${at.toFixed(1)} s to ${p.player.at.toFixed(1)} s, never back to the start`); at = p.player.at;
      seen.push(`${(await stage('current')).name} ${at.toFixed(0)} s`);
    }
    console.log(`the walk: ${on} through ${seen.join(', ')}`);

    // a stop in Quebec, by the scene's own detail; then the House at Question Period
    await stage('hold', 'travel', { ...DAYLIGHT, region: 'QC' });
    p = await until((q) => QUEBEC.some((id) => plays(q, id)), 'a piece of the Quebec pool');
    assert.ok(on === 'claire-fontaine' || p.music.on !== on); console.log(`a stop in Quebec: ${on} gives way to ${p.music.on}`);
    if (p.music.on !== on) assert.ok(near(p.player.gain, FRONT, 0.01), `in front on arrival (${p.player.gain.toFixed(3)})`);
    await stage('hold', 'question-period', DAYLIGHT);
    p = await until(none, 'Question Period: no music');
    await wait(1500);
    p = await probe();
    assert.ok(none(p) && p.level < 0.0005 || INDEX.sfx['room-chamber'], `silence but for the room (${p.level.toFixed(5)})`);
    assert.deepEqual(p.rooms, ['room-chamber']);
    assert.ok(p.peak <= CAP, `decoded audio held never passed 60 MB (peak ${mb(p.peak)} MB)`);
    assert.equal(p.errors, 0, 'nothing failed on the way');
    assert.equal(await contexts(), 1, 'still the one context');
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('allpol.audio.heard.v1'))['hill-1979'] > 0), 'what was heard is kept for the next visit');
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('volume and the two switches are kept over a reload; music off fetches no music; both off holds no context; on again, the next gesture brings sound back', { timeout: 120000 }, async () => {
  const t = await open();
  try {
    const { page, asked, errors, probe, until, contexts, audio } = t;
    await page.keyboard.press('Shift');
    await until((q) => plays(q, HILL), 'the title theme');
    await audio('setVolume', 0.5);
    let p = await until((q) => near(q.master, 0.5, 0.001), 'the volume at the master');
    await audio('setMusic', false);
    p = await until((q) => none(q) && q.musicSwitch === 0, 'music off: the piece stops and its file is let go');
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
    assert.ok(none(p)); assert.ok(near(p.master, 0.5, 1e-6)); assert.equal(p.musicSwitch, 0); assert.equal(p.soundSwitch, 1);
    await audio('setMusic', true);
    p = await until((q) => plays(q, HILL) && q.musicSwitch === 1, 'music on again: the scene\'s music arrives');

    // both off: nothing is held, not even the context
    const made = await contexts();
    await audio('setMusic', false); await audio('setSound', false);
    p = await until((q) => q.context === 'none', 'both off: no context');
    assert.equal(p.bytes, 0); assert.deepEqual(p.held, []); assert.equal(p.music.on, null); assert.equal(p.player, null);
    assert.deepEqual(await audio('state'), { volume: 0.5, music: false, sound: false, running: false });
    const quiet = asked.length;
    await page.keyboard.press('Shift'); await page.mouse.click(4, 4); await wait(400);
    assert.equal(await contexts(), made, 'both off: a key and a tap make no context');
    assert.equal(asked.length, quiet, 'and fetch nothing');
    // on again: the gesture after it makes a new context, and the engine takes it
    await audio('setSound', true); await audio('setMusic', true);
    await page.keyboard.press('Shift');
    p = await until((q) => q.context === 'running' && plays(q, HILL), 'sound is back on the next gesture');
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

test('a hidden tab pauses the piece; shown again it goes on from the same place', { timeout: 60000 }, async () => {
  const t = await open();
  try {
    const { page, errors, probe, until } = t;
    await page.mouse.click(4, 4);
    await until((q) => plays(q, HILL) && q.player.at > 1 && q.level > 0.001, 'the title theme sounding');
    const show = (v) => page.evaluate((state) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await show('hidden');
    const h1 = await until((q) => q.context === 'suspended' && q.player.paused, 'hidden: suspended, and the piece paused');
    await wait(1500);
    const h2 = await probe();
    assert.ok(near(h2.time, h1.time, 0.02), `the context's clock stands still while hidden (moved ${(h2.time - h1.time).toFixed(3)} s)`);
    assert.ok(near(h2.player.at, h1.player.at, 0.02), `and so does the piece (at ${h2.player.at.toFixed(2)} s)`);
    await show('visible');
    const v = await until((q) => q.context === 'running' && plays(q, HILL) && q.player.at > h2.player.at, 'shown again: running');
    assert.ok(v.player.at < h2.player.at + 1, `it goes on from ${h2.player.at.toFixed(2)} s (now ${v.player.at.toFixed(2)})`);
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
      assert.equal(p.context, 'suspended'); assert.equal(p.music.on, null);
      assert.equal((await audio('state')).running, false);
      assert.equal(asked.filter((u) => /assets\/audio\/(music|sfx)\//.test(u)).length, 0, 'nothing is fetched for a context that does not run');
      for (let g = 2; g <= refusals; g++) { // refused again: the request is not given up
        await page.keyboard.press('Shift');
        await wait(300);
        assert.equal((await probe()).context, 'suspended');
      }
      assert.equal(await page.evaluate(() => globalThis.__refused), refusals, 'each gesture asked for a resume');
      await page.keyboard.press('Shift');
      p = await until((q) => q.context === 'running' && plays(q, HILL) && q.level > 0.001, `gesture ${refusals + 1} resumes it and the title theme sounds`);
      assert.equal(await contexts(), 1, 'the same context: none was made in its place');
      assert.equal((await audio('state')).running, true);
      assert.deepEqual(errors, []);
    } finally { await t.close(); }
  }
});

test('an audio element the browser refuses outside a gesture is asked again on the next one, and the game shows nothing of it', { timeout: 60000 }, async () => {
  // as Safari does: play() is refused unless a gesture is being handled at that moment
  const t = await open({ init: () => {
    let inside = false;
    for (const g of ['pointerup', 'click', 'keydown']) globalThis.addEventListener(g, () => { inside = true; setTimeout(() => { inside = false; }, 0); }, true);
    const real = HTMLMediaElement.prototype.play; const free = new WeakSet();
    HTMLMediaElement.prototype.play = function () { if (inside) free.add(this); if (!free.has(this)) { globalThis.__no = (globalThis.__no || 0) + 1; return Promise.reject(new DOMException('no gesture', 'NotAllowedError')); } return real.call(this); };
  } });
  try {
    const { page, errors, until, stage } = t;
    await page.keyboard.press('Shift');
    let p = await until((q) => q.music.on === HILL && q.player.waiting, 'the piece is chosen and its element waits for a gesture');
    assert.ok(await page.evaluate(() => globalThis.__no) > 0);
    await page.keyboard.press('Shift');
    p = await until((q) => plays(q, HILL) && q.level > 0.001, 'the next gesture starts it');
    p = await until((q) => q.player.open.every(Boolean), 'and opens the other element');
    // from here on no gesture is needed
    await stage('hold', 'travel', { ...DAYLIGHT, region: 'QC' });
    p = await until((q) => plays(q, 'allons-voir'), 'the next piece needs no tap');
    assert.equal(p.errors, 0); assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('blocked or broken audio never becomes a page error', { timeout: 180000 }, async () => {
  const cases = {
    'every audio file answers 404': { route: (route) => route.fulfill({ status: 404, body: 'not found' }) },
    'the index is there and every file answers 404': { route: (route) => (/index\.json/.test(route.request().url()) ? route.continue() : route.fulfill({ status: 404, body: 'not found' })), counted: true },
    'the index is missing': { route: (route) => (/index\.json/.test(route.request().url()) ? route.fulfill({ status: 404, body: '' }) : route.continue()) },
    'the index is not JSON': { route: (route) => (/index\.json/.test(route.request().url()) ? route.fulfill({ status: 200, contentType: 'application/json', body: '<html>' }) : route.continue()) },
    'every piece is a broken file': { route: (route) => (/\.mp3/.test(route.request().url()) ? route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.alloc(4000, 7) }) : route.continue()), counted: true },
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
      assert.ok(!p?.player?.id || p.player.at === 0, `${name}: nothing plays`);
      if (counted) assert.ok(p.errors > 0, `${name}: the engine met the failures and kept them to itself`);
      assert.equal(await page.locator('.ui-life').count(), 1, `${name}: the game goes on`);
      console.log(`fails quiet: ${name} (context ${p ? p.context : 'none'}, ${p ? p.errors : 0} counted)`);
    } finally { await t.close(); }
  }
});

test('the desk with the real files: its beds are on, a key, the stamp and the lamp sound, the takes of a key go round, and the House is entered to footsteps', { timeout: 120000 }, async () => {
  const t = await open();
  try {
    const { page, asked, errors, probe, until, stage } = t;
    const got = (f) => asked.some((u) => u.includes(`assets/audio/${f}?v=`));
    await page.keyboard.press('Shift');
    await until((q) => plays(q, HILL), 'the title theme');
    await stage('hold', 'office', { phase: 'morning', season: 'winter', weather: 'rain' });
    const BEDS = ['room-office-day', 'bed-clock', 'bed-street', 'bed-radiator', 'rain-on-glass'];
    let p = await until((q) => q.roomsOn.length === 5, 'the five beds of a wet winter morning at the desk', 30000);
    assert.deepEqual([...p.roomsOn].sort(), [...BEDS].sort());
    const from = p.shots, press = [INDEX.sfx['key-press'], ...INDEX.sfx['key-press'].takes];
    for (let i = 0; i < press.length; i++) { await stage('moment', 'press'); await until((q) => q.shots === from + i + 1, `press ${i + 1}`); await wait(200); }
    for (const e of press) assert.ok(got(e.file), `${e.file}: each take is heard in its turn`);
    for (const m of ['stamp', 'lamp-on', 'open-sheet', 'plan-set']) await stage('moment', m);
    p = await until((q) => q.shots >= from + press.length + 4, 'the stamp, the lamp, a sheet and the pencil');
    await until((q) => q.musicBus === 1, 'the music is back after the stamp');
    await stage('hold', 'house', DAYLIGHT);
    p = await until((q) => q.roomsOn.length === 1 && q.roomsOn[0] === 'room-chamber', 'the chamber', 30000);
    await until(() => got(INDEX.sfx['footsteps-corridor'].file), 'footsteps on the way in');
    await wait(1200); const steps = (await probe()).shots;
    await stage('hold', 'office', DAYLIGHT); await wait(600); await stage('hold', 'house', DAYLIGHT); await wait(1200);
    assert.equal((await probe()).shots, steps, 'and not again within three minutes');
    // the other rooms with their real files: the Hill, the North, the newsroom, the television with its ident, a division and its bells
    for (const [name, more, beds] of [['title', {}, ['room-hill-outdoor']], ['travel', { region: 'YT' }, ['room-north']], ['paper', {}, ['room-newsroom']], ['broadcast', {}, ['room-tube']], ['division', {}, ['room-chamber']]]) {
      await stage('hold', name, { ...DAYLIGHT, ...more });
      await until((q) => beds.every((b) => q.roomsOn.includes(b)) && q.roomsOn.length === beds.length, `${name}: ${beds}`, 30000);
    }
    assert.ok(got(INDEX.sfx['top-of-the-hour'].file), 'the ident was fetched on the way');
    await stage('moment', 'bells'); await until((q) => q.roomsOn.includes('division-bell-loop'), 'the division bells', 30000);
    await stage('moment', 'count-tick'); await until((q) => !q.rooms.includes('division-bell-loop') && got(INDEX.sfx['count-tick'].file), 'the first tick stops them');
    // and every moment that has a file of its own is heard
    const EACH = { 'cut-from-air': ['tv-switch-off'], 'wire-urgent': ['teletype-bells'], 'seat-called': ['flap-board'], sworn: ['pen-scratch', 'camera-shutters', 'applause-hall'], death: ['bell-toll'] };
    for (const [m, ids] of Object.entries(EACH)) { const n = (await probe()).shots; await stage('moment', m); await until((q) => q.shots >= n + ids.length, m); for (const id of ids) assert.ok(got(INDEX.sfx[id].file), `${m}: ${id}`); }
    p = await probe();
    assert.ok(p.peak <= CAP, `decoded audio held never passed 60 MB (peak ${mb(p.peak)} MB)`); assert.equal(p.errors, 0);
    console.log(`the desk: ${BEDS.length} beds, ${steps} effects, peak ${mb(p.peak)} MB decoded`);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

// ---------------------------------------------------------------------------------------------- the stand-in library
test('effects and rules: the music dips 9 dB under a foreground effect and to nothing under words, and comes back; the switches are separate; a fall is two seconds of silence and then the theme', { timeout: 120000 }, async () => {
  const library = standIn({
    music: { [HILL]: [40], [DAY]: [40, null, { gain_db: -2 }] },
    sfx: { ...ROOMS, 'key-press': [0.05], 'rubber-stamp': [0.8], 'typewriter-key': [0.05], 'lamp-switch': [0.1], 'bell-toll': [1] },
  });
  const t = await open({ library });
  try {
    const { page, asked, errors, probe, until, stage, audio } = t;
    await page.keyboard.press('Shift');
    let p = await until((q) => plays(q, HILL) && q.roomsOn.length === 1, 'the stand-in title theme and its room');
    // the gain from file to output is the volume and nothing else (the limiter's make-up gain is taken off again)
    await audio('setSound', false);
    await until((q) => q.soundSwitch === 0 && q.rooms.length === 0, 'sound off: the room is let go');
    const heard = async (want, what) => {
      await wait(250);
      const levels = []; for (let i = 0; i < 5; i++) { levels.push((await probe()).level); await wait(60); }
      const level = levels.reduce((a, b) => a + b, 0) / levels.length, off = 20 * Math.log10(level / want);
      console.log(`${what}: ${level.toFixed(4)} RMS at the output, ${want.toFixed(4)} expected (${off >= 0 ? '+' : ''}${off.toFixed(2)} dB)`);
      assert.ok(Math.abs(off) < 0.5, `${what}: within 0.5 dB (${off.toFixed(2)} dB)`);
    };
    await heard(0.25 / Math.SQRT2 * 0.35, 'a 0.25 sine in front at volume 0.35');
    assert.equal((await probe()).shots, 0);
    await stage('moment', 'stamp'); await wait(300);
    assert.equal((await probe()).shots, 0, 'with sound off no effect plays');
    await stage('hold', 'office', DAYLIGHT);
    await until((q) => plays(q, DAY) && q.player.fading.length === 0, 'the desk');
    await heard(0.25 / Math.SQRT2 * 0.35 * UNDER, 'an approved piece under reading (2 dB for the file, 8 for the level)');
    await stage('hold', 'title', DAYLIGHT);
    await until((q) => plays(q, HILL), 'the title again');
    await audio('setSound', true);
    await until((q) => q.roomsOn.length === 1, 'sound on: the room is back');

    // a touch effect does not move the music; a foreground effect dips it 9 dB; it is back within 1.5 s of the effect's end
    await stage('moment', 'press');
    p = await until((q) => q.shots === 1, 'the key press sounds');
    assert.equal(p.musicBus, 1, 'a touch effect leaves the music alone');
    await stage('moment', 'stamp');
    const t0 = Date.now();
    p = await until((q) => q.shots === 2 && near(q.musicBus, 0.355, 0.02), 'the music 9 dB down under the stamp', 5000);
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

    // a verdict is read over nothing, and an effect inside it does not bring the music back early
    await stage('moment', 'division-result', { won: true });
    await until((q) => q.musicBus === 0, 'the music down to nothing under the numbers', 3000);
    await stage('moment', 'stamp'); await wait(1500);
    assert.equal((await probe()).musicBus, 0, 'and it stays down');
    await until((q) => q.musicBus === 1, 'the music back');

    // music off: the room and the effects still sound
    await audio('setMusic', false);
    p = await until((q) => none(q) && q.musicSwitch === 0, 'music off');
    await wait(200);
    assert.ok((await probe()).level > 0.01, 'the room still sounds with music off');
    const s0 = (await probe()).shots;
    await stage('moment', 'stamp');
    p = await until((q) => q.shots === s0 + 1, 'an effect with music off');
    await audio('setMusic', true);
    await until((q) => plays(q, HILL), 'music on again');

    // order: the room drops 12 dB in a fifth of a second and comes back over three
    await stage('moment', 'order');
    p = await until((q) => near(q.roomBus, 0.251, 0.02), 'the room 12 dB down', 3000);
    await wait(1200);
    p = await probe();
    assert.ok(p.roomBus > 0.3 && p.roomBus < 0.95, `the room is on its way back (${p.roomBus.toFixed(2)})`);
    await until((q) => q.roomBus === 1, 'the room back');

    // a government falls: two seconds with every bus muted, then the theme, in front, from its beginning
    const cues = (await probe()).cues;
    await stage('moment', 'government-falls', { won: false });
    const f0 = Date.now();
    await until((q) => q.master === 0, 'every bus muted', 2000);
    await wait(900);
    p = await probe();
    assert.equal(p.master, 0); assert.ok(p.level < 0.0005, `silence (${p.level.toFixed(5)})`); assert.equal(p.cues, cues, 'nothing starts in the two seconds');
    p = await until((q) => plays(q, HILL) && q.cues === cues + 1, 'the theme after the silence');
    const after = (Date.now() - f0) / 1000;
    assert.ok(after >= 1.9 && after < 4, `it waited for the silence (${after.toFixed(2)} s)`); assert.ok(near(p.player.gain, 1, 1e-6));
    await until((q) => near(q.master, 0.35, 0.001), 'the volume back');

    // a death: the bell, and no music
    await stage('moment', 'death');
    p = await until((q) => none(q), 'the bell alone');
    assert.equal((await probe()).errors, 0);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('a piece plays through once, then the room is alone for 100 to 200 seconds; day and night swap on the lamp; the ident and the division bell have their places', { timeout: 180000 }, async () => {
  const library = standIn({
    music: { [HILL]: [3], [DAY]: [60], 'late-sitting': [60], 'arena-lights': [60], 'keep-on-burning': [60] },
    sfx: { ...ROOMS, 'lamp-switch': [0.1], 'count-tick': [0.05], 'flap-board': [0.1], 'top-of-the-hour': [2] },
  });
  const t = await open({ library, clock: true });
  try {
    const { page, asked, errors, probe, until, stage } = t;
    await page.keyboard.press('Shift');
    let p = await until((q) => plays(q, HILL), 'the title theme');
    p = await until((q) => none(q), 'it has played through');
    assert.deepEqual(p.roomsOn, ['room-hill-outdoor'], 'the room carries the scene');
    const once = p.cues;
    await wait(1000);
    await page.clock.fastForward(97000); await wait(700);
    assert.equal((await probe()).cues, once, 'not before 100 seconds');
    await page.clock.fastForward(102000);
    p = await until((q) => plays(q, HILL) && q.cues === once + 1, 'within 200 seconds it returns: its pool holds nothing else');

    // the room has its hundred seconds alone after this one too, whatever the scene
    await stage('hold', 'hill', DAYLIGHT); await wait(5000);
    assert.ok(none(await probe()), 'a new scene does not cut the rest short');
    await page.clock.fastForward(200000);
    p = await until((q) => plays(q, DAY), 'the day');
    const cues = p.cues;
    await stage('hold', 'office', DAYLIGHT); await wait(5000);
    p = await probe();
    assert.ok(plays(p, DAY) && p.cues === cues, 'another working screen does not start it again');
    assert.deepEqual([...p.rooms].sort(), ['bed-clock', 'bed-street', 'room-office-day']);

    // the lamp: the day and the night swap, and the light of the scene does the same
    await stage('moment', 'lamp-on');
    p = await until((q) => plays(q, 'late-sitting'), 'lamp-on: the night');
    assert.deepEqual([...p.rooms].sort(), ['bed-clock', 'room-office-night']);
    await stage('moment', 'lamp-off');
    await until((q) => q.music.plan.key === 'day' && q.music.on === null, 'lamp-off: the night piece gives way to the day pool');
    await stage('hold', 'board', { ...DAYLIGHT, phase: 'dusk', season: 'winter', weather: 'rain' });
    p = await until((q) => q.music.plan.key === 'night', 'a scene at dusk: the night pool');
    assert.deepEqual([...p.rooms].sort(), ['bed-clock', 'bed-radiator', 'rain-on-glass', 'room-office-night'], 'the office bed by hour, season and weather');
    p = await until((q) => q.roomsOn.length === 2, 'the beds that are recorded');
    assert.deepEqual(p.roomsOn.sort(), ['bed-clock', 'room-office-night'], 'beds that are not recorded yet are absent, without an error');
    await stage('hold', 'settings', { ...DAYLIGHT, phase: 'dusk', season: 'winter', weather: 'rain' }); await wait(300);
    assert.deepEqual([...(await probe()).rooms].sort(), ['bed-clock', 'bed-radiator', 'rain-on-glass', 'room-office-night'], 'Settings keeps the room');

    // election night: the television and the hall until the first seat, then Arena Lights
    await stage('hold', 'election-night', { ...DAYLIGHT, progress: 0 }); await wait(5000);
    p = await probe(); assert.ok(none(p)); assert.deepEqual([...p.roomsOn].sort(), ['room-hall', 'room-tube']);
    await stage('moment', 'seat-called', { progress: 0.1 });
    p = await until((q) => plays(q, 'arena-lights'), 'the first seat brings the music in');
    await stage('hold', 'results', { ...DAYLIGHT, won: true });
    p = await until((q) => plays(q, 'keep-on-burning'), 'a win'); assert.ok(near(p.player.gain, 1, 1e-6), 'in front');

    // the television: the ident once on arrival, and no music
    const shots = p.shots;
    await stage('hold', 'broadcast', DAYLIGHT);
    p = await until((q) => q.shots === shots + 1 && none(q), 'the ident, then the set alone', 20000);
    assert.ok(asked.includes('assets/audio/sfx/top-of-the-hour.wav?v=feedf00d'));

    // a division: the bell joins the room until the first count-tick
    await stage('hold', 'division', DAYLIGHT);
    await stage('moment', 'bells');
    p = await until((q) => q.roomsOn.includes('division-bell-loop'), 'the division bell joins the room');
    // it stops dead: a fifth of a second after the first member is counted only the chamber is left (a bed that fades takes 0.8 s)
    await wait(1200);
    const fall = await page.evaluate(async () => {
      const s = await import(new URL('ui/kit/stage.js', document.baseURI).href), level = () => s.audio().probe().level, rest = (ms) => new Promise((r) => setTimeout(r, ms));
      const mean = async (n) => { let sum = 0; for (let i = 0; i < n; i++) { sum += level(); await rest(15); } return sum / n; };
      const before = await mean(8); s.moment('count-tick'); await rest(200); const soon = await mean(4); await rest(1500); return { before, soon, after: await mean(8) };
    });
    console.log(`the bells: ${fall.before.toFixed(4)} RMS while they ring, ${fall.soon.toFixed(4)} a fifth of a second after the first tick, ${fall.after.toFixed(4)} later`);
    assert.ok(fall.before > fall.after * 1.25, 'the bells were heard over the chamber');
    assert.ok(Math.abs(fall.soon / fall.after - 1) < 0.08, 'and they stopped dead');
    p = await until((q) => !q.rooms.includes('division-bell-loop'), 'the count begins: the bell stops');
    await stage('moment', 'count-tick'); await stage('moment', 'bells'); await wait(300);
    p = await probe();
    assert.ok(none(p) && !p.rooms.includes('division-bell-loop'), 'the count has no music and no bell');
    assert.equal(p.errors, 0);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});

test('decoded audio never passes 60 MB: the beds of the scene left are let go, and one that does not fit is not heard', { timeout: 120000 }, async () => {
  const bed = [40, 40, { ch: 2 }], big = [90, 90, { ch: 2 }]; // 14 MB and 32 MB each once decoded at 44.1 kHz
  const library = standIn({ sfx: { 'room-hill-outdoor': bed, 'room-office-day': bed, 'bed-clock': bed, 'bed-street': bed, 'room-office-night': big, 'room-chamber': big, 'key-press': [0.05] } });
  const t = await open({ library });
  try {
    const { page, errors, probe, until, stage } = t;
    await page.keyboard.press('Shift');
    let p = await until((q) => q.roomsOn.length === 1, 'the Hill');
    assert.ok(near(p.bytes, 40 * p.rate * 8, 0.02 * p.bytes), `one bed: ${mb(p.bytes)} MB`);
    for (let i = 0; i < 3; i++) {
      await stage('hold', 'office', DAYLIGHT);
      p = await until((q) => q.roomsOn.length === 3 || q.bytes > 0.6 * CAP, 'the office\'s beds');
      await stage('hold', 'office', { ...DAYLIGHT, phase: 'night' }); await stage('moment', 'press');
      await wait(700);
      await stage('hold', 'question-period', DAYLIGHT);
      await wait(1500);
      p = await probe(); assert.ok(p.peak <= CAP, `peak ${mb(p.peak)} MB`);
    }
    await wait(1500);
    p = await probe();
    console.log(`the stand-in walk: peak ${mb(p.peak)} MB of decoded audio held, cap ${mb(CAP)} MB; ${p.fetched} files`);
    assert.ok(p.peak <= CAP); assert.ok(p.peak > 0.6 * CAP, 'and the walk did press against the cap');
    assert.ok(p.held.every((f) => /room-chamber|key-press/.test(f)), `only the scene's own bed is held (${p.held})`);
    assert.equal(p.cap, CAP); assert.equal(p.errors, 0);
    assert.deepEqual(errors, []);
  } finally { await t.close(); }
});
