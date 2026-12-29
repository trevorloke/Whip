// The first-load budget (style bible 2, section 13; realism plan, section 10): the title on a cold cache, with no
// tap and no key pressed. Requests and uncompressed bytes from the game's own host are pinned to what the game
// loaded before the realism build began, plus a counted allowance; first-load pictures stay under 150 kB at any
// width; and nothing of sound exists before the first gesture: no audio file, no audio code, no audio context.
// Run alone: node --test tests/ui/budget.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { firstLoad } from './_budget.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

// Measured on 28 December 2026, before the first batch of the realism build (V0), at 1280 and at 390 alike.
const TODAY = { requests: 245, bytes: 8_039_224 };
// V0 to V5 may add the files counted in design/realism/progress/V0.md and no more: stage.js, soundpref.js, clock.js,
// sheets.js, stage.css, material.css, three index files, the title plate and three tiles (at most 14 requests),
// and 400,000 bytes. From V6, when the drawing code is deleted, both caps come down to under TODAY.
// The small end-of-turn request adds three modules (engine/deeds.js, engine/turnwords.js, ui/kit/people.js) and 90,000
// bytes, counted on 28 December. G1a adds the 28 modules of the new rules, 75,000 bytes, as files that the engine names:
// steps, acts, word, forward, claims, claimsmodel, count, backbench, twelve, asks, contests, question, rivals, calendar,
// next, morning, opening, argue, cause, hardone, habits, closing, positions/index and mp, and rules/claims, asks, contests
// and level; one more is left for rules/count, which G4 reads. The repairs of the small end-of-turn request after its
// first two checks add 10,000 bytes to modules that were there already, counted on 28 December. Batch G2 opens the title
// without the engine; then both caps come down for good.
const ALLOWANCE = { requests: 17 + 29, bytes: 490_000 + 75_000 + 10_000 };
const RASTER_CAP = 150_000;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const num = (n) => n.toLocaleString('en-CA');

test('the first load stays inside its budget at 1920, 1280 and 390, with no failed request, no error and no sound', { timeout: 120000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    for (const viewport of [{ width: 1920, height: 1080 }, { width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      const r = await firstLoad(browser, `${srv.url}?gm=desk`, { viewport });
      const at = `at ${viewport.width}`;
      // a very wide window asks for the large copy of its plate once the page is up (the plan's exception): it is
      // listed apart, and there is never more than one of them
      const late = r.files.filter((f) => /^assets\/gen\/.*-1920\.[\w.]*(avif|webp|jpe?g)$/.test(f.path));
      if (viewport.width > 1600) {
        assert.ok(late.length <= 1, `${at}: one large plate at the most (${late.map((f) => f.path).join(', ')})`);
        for (const f of late) { r.requests -= 1; r.bytes -= f.bytes; r.raster -= f.bytes; console.log(`  apart ${at}: ${f.path}, ${num(f.bytes)} bytes`); assert.ok(f.bytes <= 260_000, `${f.path}: ${f.bytes} bytes`); }
      } else assert.deepEqual(late.map((f) => f.path), [], `${at}: no plate larger than the window`);
      console.log(`first load ${at}: ${r.requests} requests (cap ${TODAY.requests + ALLOWANCE.requests}), ${num(r.bytes)} bytes (cap ${num(TODAY.bytes + ALLOWANCE.bytes)}), pictures ${num(r.raster)} bytes (cap ${num(RASTER_CAP)}), audio ${r.audio} bytes`);
      assert.ok(r.requests <= TODAY.requests + ALLOWANCE.requests, `${at}: ${r.requests} requests, the cap is ${TODAY.requests + ALLOWANCE.requests}`);
      assert.ok(r.bytes <= TODAY.bytes + ALLOWANCE.bytes, `${at}: ${r.bytes} bytes, the cap is ${TODAY.bytes + ALLOWANCE.bytes}`);
      assert.ok(r.raster <= RASTER_CAP, `${at}: ${r.raster} bytes of pictures (${r.rasterFiles.join(', ')}), the cap is ${RASTER_CAP}`);
      assert.deepEqual(r.failed, [], `${at}: no request of the game's own files fails`);
      assert.deepEqual(r.errors, [], `${at}: no page error and no console error`);
      assert.deepEqual(r.foreign.filter((h) => !FONT_HOSTS.includes(h)), [], `${at}: only the fonts come from another host`);
      // nothing of sound before the first gesture
      assert.equal(r.audio, 0, `${at}: no audio file before a gesture (${r.audioFiles.join(', ')})`);
      assert.deepEqual(r.audioCode, [], `${at}: no audio code before a gesture`);
      assert.equal(await r.audioContexts(), 0, `${at}: no audio context before a gesture`);
      await r.context.close();
    }
  } finally {
    await browser.close().catch(() => {});
    await srv.close().catch(() => {});
  }
});

test('the first key makes one audio context and fetches the engine; with music and sound off it makes none', { timeout: 120000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    // the defaults: music and sound on
    const on = await firstLoad(browser, `${srv.url}?gm=desk`);
    const engine = on.page.waitForResponse((r) => r.url().includes('/ui/audio/index.js'), { timeout: 15000 });
    await on.page.keyboard.press('Shift');
    assert.equal((await engine).status(), 200, 'the engine is fetched on the first gesture');
    assert.equal(await on.audioContexts(), 1, 'one context, made in the gesture');
    await on.page.keyboard.press('Shift');
    await on.page.mouse.click(4, 4);
    await on.page.waitForTimeout(200);
    assert.equal(await on.audioContexts(), 1, 'later gestures make no second context');
    assert.deepEqual(on.errors, [], 'no error from the unlock');
    assert.deepEqual(on.failed, []);
    await on.context.close();
    // both switches off, as the sound key and Settings store them
    const off = await firstLoad(browser, `${srv.url}?gm=desk`, { storage: { 'allpol.audio.v1': JSON.stringify({ volume: 0.35, music: false, sound: false }) } });
    let asked = 0;
    off.page.on('request', (r) => { if (r.url().includes('/ui/audio/')) asked++; });
    await off.page.keyboard.press('Shift');
    await off.page.mouse.click(4, 4);
    await off.page.waitForTimeout(400);
    assert.equal(await off.audioContexts(), 0, 'both switches off: a tap and a key make no context');
    assert.equal(asked, 0, 'and fetch no audio code');
    assert.deepEqual(off.errors, []);
    await off.context.close();
  } finally {
    await browser.close().catch(() => {});
    await srv.close().catch(() => {});
  }
});
