// "Shame!" in the browser (owner feedback 7 Dec): the heckle is a real act with a toast and a count, and the index
// and What's new show the week's most applauded posts. Phone width; no console errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('Shame! on a post: pressed, counted, a toast, and the author\'s regard queued down; the index lists the most applauded', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(`${srv.url}?gm=desk&seed=11`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    await page.evaluate(() => { location.hash = '#index'; });
    await page.waitForSelector('.ui-index');
    assert.ok(await page.locator('[data-panel="applauded"] li').count() >= 1, 'the most applauded this week');
    // the applauded clipping opens its thread; a caucus room is not the floor, so no Shame there
    const href = await page.locator('[data-panel="applauded"] a').first().getAttribute('href');
    await page.evaluate((h) => { location.hash = h; }, href);
    await page.waitForSelector('button[data-action="hear"]');
    const offFloor = await page.evaluate(() => globalThis.__ALLPOL__.curThread?.board);
    if (!['commons', 'qp', 'so43', 'business', 'committees', 'hansard'].includes(offFloor)) assert.equal(await page.locator('button[data-action="heckle"]').count(), 0, `no Shame in ${offFloor}`);
    // a heckle belongs to the floor of the House: play on until the House sits and a member has spoken
    const floorId = await page.evaluate(async () => {
      const G = globalThis.__ALLPOL__.game;
      const core = await import(new URL('ui/core.js', location.href));
      const B = await import(new URL('ui/forum/boards.js', location.href));
      const find = () => { core.touch(); for (const b of ['commons', 'qp', 'so43']) for (const t of B.threadsOf(b)) if (t.allPosts.some((p) => p.author && p.author.kind !== 'player' && !['system', 'speaker', 'gm', 'division'].includes(p.kind || 'post'))) return t.id; return null; };
      for (let i = 0; i < 40 && !find(); i++) { await G.holdWeek(); G.nextWeek(); }
      return find();
    });
    assert.ok(floorId, 'a floor thread with a member\'s speech');
    await page.evaluate((h) => { location.hash = h; }, `#thread/${floorId}`);
    const btn = page.locator('button[data-action="heckle"]').first();
    await btn.waitFor();
    await btn.click();
    await page.waitForTimeout(300);
    assert.match(await page.locator('body').innerText(), /Shame!/);
    assert.equal(await page.locator('button[data-action="heckle"][aria-pressed="true"]').count(), 1, 'pressed');
    const q = await page.evaluate(() => (globalThis.__ALLPOL__.game?.state || {}).pendingRegard?.filter((x) => (x.tags || []).includes('shame')).map((x) => x.amount));
    assert.ok(q && q.length === 1 && q[0] < 0, `regard queued down (${JSON.stringify(q)})`);
    assert.equal(await page.locator('button[data-action="report"], button[data-action="respond"]').count(), 0, 'no dead buttons');
    assert.deepEqual(problems, []);
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
});
