// The seat bar is drawn in party colours (batch 5): the news segments' card style once overrode the seat bar's
// segments (.ui-seg); they are .ui-segment now. On the Commons page, the Pulse and election-night results, a
// segment's background is the party's colour, never the card's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('seat-bar segments carry party colours on the Commons, the Pulse and #results', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    page.setDefaultTimeout(20000);
    page.on('dialog', (d) => d.accept());
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(`${srv.url}?gm=desk&seed=4`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    const colours = async (where) => {
      await page.waitForSelector(`${where} .ui-seatbar .ui-seg--PC`);
      return page.evaluate((w) => {
        const seg = document.querySelector(`${w} .ui-seatbar .ui-seg--PC`);
        const lib = document.querySelector(`${w} .ui-seatbar .ui-seg--LIB`);
        const card = getComputedStyle(seg.closest('.ui-panel') || document.body).backgroundColor;
        const s = getComputedStyle(seg);
        return { pc: s.backgroundColor, lib: lib ? getComputedStyle(lib).backgroundColor : null, card, padding: s.paddingTop, radius: s.borderTopLeftRadius };
      }, where);
    };
    const check = (c, where) => {
      assert.notEqual(c.pc, c.card, `${where}: the PC segment is not the card colour`);
      assert.notEqual(c.pc, 'rgba(0, 0, 0, 0)', `${where}: the PC segment is painted`);
      assert.ok(c.lib && c.lib !== c.pc && c.lib !== c.card, `${where}: Liberal red, not the card`);
      assert.equal(c.padding, '0px', `${where}: no news-card padding on a segment`);
    };
    await page.evaluate(() => { location.hash = '#house'; });
    check(await colours('.ui-commons'), 'Commons');
    await page.evaluate(() => { location.hash = '#pulse'; });
    check(await colours('.ui-pulse'), 'Pulse');
    // a general election, then the results page
    await page.evaluate(async () => {
      const S = globalThis.__ALLPOL__, G = S.game;
      const m = await import(new URL('engine/continuity.js', location.href));
      m.callElection(G.state, S.world, { weeks: 1 });
      for (let i = 0; i < 4 && !(G.state.elections || []).some((e) => e.kind === 'general'); i++) { await G.endWeek(); G.nextWeek(); }
    });
    await page.evaluate(() => { location.hash = '#results'; });
    check(await colours('.ui-main'), '#results');
    assert.deepEqual(problems, []);
  } finally { await browser.close(); await srv.close(); }
});
