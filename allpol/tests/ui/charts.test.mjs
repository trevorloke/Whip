// Charts are drawn at their measured width (ui/kit/charts.js), so no label in an SVG on the Pulse or the polls page
// renders under 12px: at 390 every svg <text> there has a rendered height of at least 11px, and the page does not
// scroll sideways. Resizing redraws the chart at the new width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('every svg label on #pulse and #polls is at least 11px tall at 390', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(`${srv.url}?gm=desk&seed=11`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
    // a few weeks of polls so the line has a shape
    await page.evaluate(async () => { const G = globalThis.__ALLPOL__.game; for (let i = 0; i < 4; i++) { await G.holdWeek(); G.nextWeek(); } });
    for (const h of ['#pulse', '#polls']) {
      await page.evaluate((x) => { location.hash = x; }, h);
      await page.waitForSelector('.ch-trend svg text');
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => ({
        small: [...document.querySelectorAll('#ui-main svg text')].filter((t) => t.textContent.trim() && t.getBoundingClientRect().height > 0).map((t) => [t.textContent.trim(), Math.round(t.getBoundingClientRect().height * 10) / 10]).filter(([, hh]) => hh < 11),
        count: document.querySelectorAll('.ch-trend svg text').length,
        width: document.querySelector('.ch-trend svg').getAttribute('width'),
        scroll: document.documentElement.scrollWidth,
      }));
      assert.ok(r.count > 4, `${h}: the trend has labels`);
      assert.deepEqual(r.small, [], `${h}: svg text under 11px`);
      assert.ok(+r.width <= 390, `${h}: the trend is drawn at its slot's width (${r.width})`);
      assert.ok(r.scroll <= 390, `${h}: no sideways scroll (${r.scroll})`);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForFunction(() => +document.querySelector('.ch-trend svg').getAttribute('width') > 500);
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
