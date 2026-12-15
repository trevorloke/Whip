// Live art in the browser, with the art route mocked by page.route: in desk mode no request is made; with a
// session token a 'ready' answer puts the picture into the slot (faded in while it is on screen, and drawn with it
// on the next render); 'drawn' and a network failure leave the drawn cut; nothing on the page ever mentions it.
// Phone and desktop widths; no page errors; no horizontal scroll.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const SHOTS = process.env.ALLPOL_SHOTS || fileURLToPath(new URL('./shots/liveart/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const KEY = '0f1e2d3c4b5a69788796a5b4c3d2e1f0';
// a 4x2 PNG in the ochre of the plate palette (valid, so the slot's error listener keeps it)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAEElEQVR4nGO4uUwbjhiQOQCymg1RLeqWwwAAAABJRU5ErkJggg==', 'base64');
const WORDS = /\b(generat\w*|loading|pending|provider|live art|AI|picture|image)\b/i;

async function begin(width) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage();
  page.setDefaultTimeout(30000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource: net::ERR_FAILED/.test(m.text())) problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  const asked = [];
  let mode = { riding_plate: 'ready', trip_postcard: 'drawn', venue_plate: 'fail' };
  await page.route('**/allpol/api/v1/art**', async (route) => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'cache-control': 'no-store' } });
    const body = JSON.parse(req.postData() || '{}');
    asked.push({ body, auth: req.headers().authorization || null });
    const m = mode[body.kind] || 'drawn';
    if (m === 'fail') return route.abort('failed');
    if (m === 'ready') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ready', url: `/allpol/api/v1/art/${KEY}` }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: m }) });
  });
  await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); });
  await page.goto(`${srv.url}?gm=desk&seed=11`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(200); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  return { page, go, overflow, problems, asked, setMode: (m) => { mode = { ...mode, ...m }; }, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}

for (const width of [390, 1280]) {
  test(`${width}px: live pictures arrive silently over their drawn cut, and never in desk mode`, async () => {
    const t = await begin(width);
    try {
      const { page, go, overflow, problems, asked } = t;
      // desk mode: the office shows the riding inset with its drawn cut, and nothing is asked
      await go('#office', '.ui-office-head');
      await page.waitForSelector('.pl-inset figure.pl[data-live]');
      const insetText = await page.locator('.pl-inset').innerText();
      assert.match(insetText, /Your riding/i);
      assert.match(insetText, /Peterborough/);
      assert.equal(await page.locator('.pl-inset svg.pl-cut').count(), 1, 'the drawn cut is there');
      const deskOffice = await page.locator('main, #ui-root').first().innerText();
      await go('#board/riding', '.pr-boardhead');
      await page.waitForTimeout(300);
      assert.equal(asked.length, 0, 'desk mode makes no request');
      await overflow('office (desk)');

      // a session token (as the AI game master holds one): the first render asks, a ready answer fades in
      await page.evaluate(() => { globalThis.__ALLPOL__.game.gm.sessionToken = () => 'v1.test-session-token'; });
      await go('#office', '.pl-inset');
      await page.waitForSelector(`.pl-inset img.pl-img[src="/allpol/api/v1/art/${KEY}"]`);
      assert.equal(asked.length, 1);
      assert.equal(asked[0].auth, 'Bearer v1.test-session-token');
      assert.equal(asked[0].body.kind, 'riding_plate');
      assert.deepEqual(Object.keys(asked[0].body.slots).sort(), ['region', 'season', 'setting', 'variant']);
      assert.equal(asked[0].body.slots.region, 'ontario');
      assert.ok(!JSON.stringify(asked[0].body).includes('Peterborough'), 'no riding name is sent');
      assert.equal(await page.locator('.pl-inset').innerText(), insetText, 'no text changes around the picture');
      const liveOffice = await page.locator('main, #ui-root').first().innerText();
      assert.equal(liveOffice, deskOffice, 'no status line or other text appears');
      assert.ok(!WORDS.test(insetText));
      await page.waitForTimeout(1800); // the sworn-in sunburst passes
      await page.screenshot({ path: `${SHOTS}office-${width}.png`, fullPage: false });
      // the next render draws the picture straight away, and the riding board's head uses it too, with no new request
      await go('#index', '.ui-index');
      await go('#board/riding', '.pr-boardhead');
      assert.equal(await page.locator(`.pr-boardhead img.pl-img[src="/allpol/api/v1/art/${KEY}"]`).count(), 1);
      await go('#office', '.pl-inset');
      assert.equal(await page.locator(`.pl-inset img.pl-img[src="/allpol/api/v1/art/${KEY}"]`).count(), 1);
      assert.equal(asked.length, 1, 'one request per slot per session');
      await overflow('office (live)');
      await page.screenshot({ path: `${SHOTS}riding-board-${width}.png`, fullPage: false });

      // 'drawn' leaves the trip's postcard as its drawn cut
      await go('#board/airport', '.ui-inst[data-inst="airport"]');
      await page.click('.ui-inst a.ui-btn');
      await page.waitForSelector('.ui-trip figure.pl-postcard');
      await page.waitForTimeout(400);
      const trip = asked.find((a) => a.body.kind === 'trip_postcard');
      assert.ok(trip, 'the postcard was asked for');
      assert.deepEqual(Object.keys(trip.body.slots).sort(), ['destination', 'season']);
      assert.equal(await page.locator('.ui-trip figure.pl-postcard img').count(), 0, 'drawn: the cut stays');
      assert.equal(await page.locator('.ui-trip figure.pl-postcard svg.pl-cut').count(), 1);
      await overflow('trip');
      await page.screenshot({ path: `${SHOTS}trip-${width}.png`, fullPage: false });

      // a network failure leaves the cut and says nothing (the venue plate on a page that has one, asked directly)
      const n = asked.length;
      const html = await page.evaluate(async () => {
        const A = await import(new URL('art/index.js', location.href).href);
        A.plate('event-convention-hall', { live: { kind: 'venue_plate', slots: { venue: 'arena', city_size: 'city', light: 'night', season: 'winter' } } });
        await new Promise((r) => setTimeout(r, 400));
        return A.plate('event-convention-hall', { live: { kind: 'venue_plate', slots: { venue: 'arena', city_size: 'city', light: 'night', season: 'winter' } } });
      });
      assert.equal(asked.length, n + 1);
      assert.ok(!html.includes('<img'), 'a failed request leaves the cut');
      assert.deepEqual(problems, []);
    } finally {
      await t.close();
    }
  });
}
