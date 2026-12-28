// Live art is off (the direction "On the Record"): no request reaches the art route, in desk mode or with a session
// token, and no slot waits on one. A slot's own photograph sits on the slot's tint while it loads and fades in over
// it when it lands; a picture that fails to load is taken away, and the stage goes on to the next in its chain.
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
  test(`${width}px: no picture is ever asked of the art route, and a slot's photograph fades in over its tint`, async () => {
    const t = await begin(width);
    try {
      const { page, go, overflow, problems, asked } = t;
      // desk mode, then with a session token (as the AI game master holds one): riding, trip and venue screens
      for (const token of [false, true]) {
        if (token) await page.evaluate(() => { globalThis.__ALLPOL__.game.gm.sessionToken = () => 'v1.test-session-token'; });
        for (const [hash, sel] of [['#office', '.ui-office'], ['#index', '.ui-cat'], ['#board/riding', '.ui-main'], ['#board/commons', '.ui-main']]) { await go(hash, sel); await overflow(`${hash} ${width}`); }
      }
      assert.deepEqual(asked, [], 'no request to the art route');
      assert.equal(await page.evaluate(async () => (await import(new URL('ui/kit/plate.js', location.href))).LIVE_ART), false);
      assert.doesNotMatch(await page.evaluate(() => document.querySelector('#ui-root').innerText), WORDS);
      // the index stands under the season's photograph (the stage), and its categories carry small ones of their own:
      // each is loaded, sits on its tint, and no drawing stands under it
      await go('#index', '.ui-cat');
      const band = '.pr-cat-band';
      await page.locator(band).first().scrollIntoViewIfNeeded();
      await page.waitForFunction((q) => { const i = document.querySelector(`${q} .pl-img`); return i && i.complete && i.naturalWidth > 0; }, band);
      const hero = await page.evaluate((q) => { const f = document.querySelector(q); const i = f.querySelector('.pl-img'); return { tint: getComputedStyle(f).backgroundColor, svg: !!f.querySelector('svg'), cls: i.className, stage: document.getElementById('stage').classList.contains('st-none') }; }, band);
      assert.notEqual(hero.tint, 'rgba(0, 0, 0, 0)', 'the slot carries its tint');
      assert.equal(hero.svg, false);
      assert.match(hero.cls, /\bis-now\b|\bpl-img$/, 'a picture in hand is shown; one that waited has had its wait lifted');
      assert.equal(hero.stage, false, 'a stage picture is up');
      // a picture still on its way waits at nought on the tint, and is lifted when it lands
      const waited = await page.evaluate(async (q) => {
        const { markPictures } = await import(new URL('ui/kit/plate.js', location.href));
        const f = document.querySelector(q); const old = f.querySelector('.pl-img');
        const img = old.cloneNode(); img.className = 'pl-img'; img.removeAttribute('srcset'); img.loading = 'eager';
        const src = old.currentSrc || old.src;
        img.src = `${src}${src.includes('?') ? '&' : '?'}again=${Date.now()}`;
        f.querySelector('picture').replaceChildren(img);
        markPictures();
        const before = img.className;
        await new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); });
        await new Promise((r) => setTimeout(r, 50));
        return { before, after: img.className, ok: img.naturalWidth > 0 };
      }, band);
      assert.match(waited.before, /is-wait/, 'held on the tint until it arrives');
      assert.ok(waited.ok && !/is-wait/.test(waited.after), 'the wait is lifted on load');
      // a picture that fails to load is taken away whole
      const gone = await page.evaluate(async (q) => {
        const f = document.querySelector(q), img = f.querySelector('.pl-img');
        globalThis.__failed = f.dataset.shows;
        img.removeAttribute('srcset'); img.src = new URL('assets/gen/no-such-file.avif', location.href).href;
        await new Promise((r) => setTimeout(r, 600));
        return { fig: f.isConnected };
      }, band);
      assert.equal(gone.fig, false, 'the failed picture is gone');
      // the next redraw asks for nothing twice: the slot is remembered as failed
      await page.evaluate(async () => { const S = globalThis.__ALLPOL__; await S.render(); });
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ui-root .pl')].filter((f) => f.dataset.shows === globalThis.__failed).length), 0, 'the fallback picture, or none');
      await page.screenshot({ path: `${SHOTS}index-${width}.png` });
      // the one failed request is the file this test asked for on purpose
      assert.equal(problems.filter((x) => /404 \(Not Found\)/.test(x)).length, 1);
      assert.deepEqual(problems.filter((x) => !/404 \(Not Found\)/.test(x)), []);
    } finally { await t.close(); }
  });
}

test('a stage picture whose file does not come gives way to the next in its chain; with none left the page starts at the rail', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    for (const [left, want] of [[/hill-summer/, 'place-centre-block'], [/./, null]]) {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      const lost = [];
      await page.route(/\/assets\/gen\/[^/]+\.(avif|webp|png)$/, (r) => { const f = r.request().url().split('/').pop(); if (left.test(f) && !/^title-hill/.test(f)) { lost.push(f.replace(/-(t-)?\d+\..*$/, '')); return r.fulfill({ status: 404, body: '' }); } return r.continue(); });
      await page.goto(`${srv.url}?gm=desk&seed=11`);
      await page.waitForSelector('.ui-title');
      await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; location.hash = '#new/full/5'; });
      await page.click('[data-action="take-oath"]');
      await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
      await page.evaluate(() => { location.hash = '#index'; });
      await page.waitForFunction(({ w }) => { const s = document.getElementById('stage'); const i = s.querySelector('.st-plate.is-up img'); return document.getElementById('ui-root').dataset.route === 'index' && (w ? s.dataset.plate === w && i?.naturalWidth > 0 : s.classList.contains('st-none')); }, { w: want });
      const st = await page.evaluate(() => ({ shot: document.documentElement.dataset.shot, gap: document.querySelector('.st-gap').getBoundingClientRect().height, on: getComputedStyle(document.getElementById('stage')).visibility }));
      if (want) assert.deepEqual([st.shot, st.gap > 100, st.on], ['strip', true, 'visible']);
      else assert.deepEqual(st, { shot: 'none', gap: 0, on: 'hidden' }, 'no empty band');
      assert.ok(lost.includes('hill-summer'));
      await page.evaluate(async () => { const S = globalThis.__ALLPOL__; await S.render(); await S.render(); });
      await page.waitForTimeout(200);
      assert.equal(lost.filter((x) => x === 'hill-summer').length, 1, 'a lost file is not asked for again');
      assert.deepEqual(errs, []);
      await page.context().close();
    }
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
});
