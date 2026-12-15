// The two-week turn in every label (owner feedback 7 Dec: turns every two weeks): the desk, the office with both
// weeks in the calendar, the end screen and the side panel speak of the turn and its fortnight, never "End the week".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('the turn is a fortnight on the desk, the office, the calendar, the end bar and the end screen', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    page.setDefaultTimeout(20000);
    const problems = [];
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(`${srv.url}?gm=desk&seed=11`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    const BAD = /end the week|each week of this two-week turn|\bWeek of|WEEK OF|hold the week|this week on the hill/i;
    const seen = {};
    // the forum index lists threads with their own dated titles: there, only the briefing, the date card and the head
    for (const [hash, sel, parts] of [['#index', '.ui-briefing', ['.ui-briefing', '.pr-plate', '.ui-index > h2', '.ui-sidecard--hours']], ['#office', '.ui-office', ['#ui-main', '.pr-plate', '.ui-sidecard--hours']], ['#office/end', '.ui-endweek', ['#ui-main', '.pr-plate']]]) {
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForSelector(sel);
      await page.waitForTimeout(200);
      let text = '';
      for (const p of parts) for (const t of await page.locator(p).allInnerTexts()) text += `${t}\n`;
      seen[hash] = text;
      assert.doesNotMatch(text, BAD, `${hash}: ${(text.match(BAD) || [])[0]}`);
    }
    assert.match(seen['#index'], /4–17 June 1979/, 'the desk names the fortnight');
    assert.match(seen['#office'], /4–17 June 1979/);
    assert.match(seen['#office'], /First week/); assert.match(seen['#office'], /Second week/);
    assert.match(seen['#office'], /End the turn/i);
    // one End the turn key on the office (the rail's red one): no second black key, no 'Hold the turn' duplicate
    assert.equal(await page.evaluate(() => { location.hash = '#office'; return new Promise((r) => setTimeout(() => r([...document.querySelectorAll('#ui-root a, #ui-root button')].filter((b) => /End the turn/i.test(b.textContent) && b.getBoundingClientRect().height > 0).length), 400)); }), 1);
    assert.match(seen['#office/end'], /End the turn/i);
    assert.deepEqual(problems, []);
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
});
