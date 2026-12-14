// The first turn's welcome, for every position: what a turn is, where the hours go, three first actions that work,
// a word from someone in the player's own world; never "offline", "Desk mode" or "alternate".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

const POS = { mp: {}, candidate: { position: 'candidate' }, senator: { position: 'senator', ridingId: null, ridingDeferred: true, division: 'NS' }, staffer: { position: 'staffer', ridingId: null, ridingDeferred: true },
  organiser: { position: 'organiser', ridingId: null, ridingDeferred: true }, media: { position: 'media', outlet: 'O-globe', ridingId: null, ridingDeferred: true }, mla: { position: 'mla', ridingId: null, ridingDeferred: true },
  mayor: { position: 'mayor', ridingId: null, ridingDeferred: true }, lobbyist: { position: 'lobbyist', ridingId: null, ridingDeferred: true }, union: { position: 'union', ridingId: null, ridingDeferred: true }, business: { position: 'business', ridingId: null, ridingDeferred: true } };

test('every position lands on a welcome with three working first actions, and nothing says offline', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    for (const [pos, extra] of Object.entries(POS)) {
      const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
      page.setDefaultTimeout(20000);
      const problems = [];
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
      await page.goto(`${srv.url}?gm=desk&seed=11`);
      await page.waitForSelector('.ui-title');
      await page.evaluate(async (x) => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, ...x }; }, extra);
      await page.evaluate(() => { location.hash = '#new/full/5'; });
      await page.waitForSelector('[data-action="take-oath"]');
      await page.click('[data-action="take-oath"]');
      await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
      await page.waitForSelector('.ui-thread');
      const text = await page.locator('.ui-thread').innerText();
      assert.doesNotMatch(text, /offline|Desk mode|alternate/i, `${pos}: the welcome`);
      assert.match(text, /two weeks|fortnight/, `${pos}: the two-week turn`);
      assert.match(text, /hours a week/, `${pos}: where the hours go`);
      assert.ok((await page.locator('.ui-thread .ui-post').count()) >= 2, `${pos}: a welcome from someone in the player's own world`);
      const links = await page.locator('[data-first-act]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      assert.equal(links.length, 3, `${pos}: three first actions`);
      for (const href of links) {
        await page.evaluate((h) => { location.hash = h; }, href);
        await page.waitForTimeout(400);
        const body = await page.locator('main, #app, body').first().innerText();
        assert.doesNotMatch(body, /No such board|not open to you in your present position/, `${pos}: ${href} works`);
        assert.ok(body.trim().length > 50, `${pos}: ${href} shows something`);
      }
      assert.deepEqual(problems, [], pos);
      await page.context().close();
    }
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
});
