// Batch 7: a Desk card's choices show their hours; with the plan full a choice waits, and one click frees the hours
// from the plan and does it. The staff's proposal shows its reasons and offers other weeks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('a card when the plan is full: hours shown, the choice waits, one click frees the hours and plays it', async () => {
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
    // the staff's week: reasons on the desk, and another week one click away
    await page.evaluate(() => { location.hash = '#office'; });
    await page.waitForSelector('.ui-suggest [data-action="plan-alt"]');
    const why = await page.locator('.ui-suggest .ui-prop-why').first().innerText();
    assert.match(why, /\(\d+ h\): /, 'each block says its hours and why');
    const altId = await page.locator('.ui-suggest [data-action="plan-alt"]').first().getAttribute('data-alt');
    await page.locator('.ui-suggest [data-action="plan-alt"]').first().click();
    await page.waitForFunction((id) => globalThis.__ALLPOL__.game.office().proposal.chosen === id && (document.querySelector('[data-prop-label]')?.textContent || '') === globalThis.__ALLPOL__.game.office().proposal.label, altId);
    assert.ok(await page.locator('.ui-suggest [data-action="plan-alt"][data-alt="staff"]').count(), 'the staff\'s own week stays on offer');
    // a card that costs hours, and a plan that leaves none
    const r = await page.evaluate(() => {
      const g = globalThis.__ALLPOL__.game, s = g.state;
      s.hand = [{ cardId: 'card_immigration_case', drawnWeek: s.week, urgent: false }];
      const free = g.view('desk').hours.free;
      const rows = [['casework', 10], ['events_circuit', 8], ['door_knock', 8], ['file_study', 8], ['briefing_books', 8], ['family_time', 20], ['rest', 30], ['fundraising_calls', 6], ['social_circuit', 6], ['phone_bank', 6]];
      const plan = []; let used = 0;
      for (const [id, h] of rows) { const x = Math.min(h, free - used); if (x <= 0) break; plan.push({ activityId: id, hours: x }); used += x; }
      return { set: g.setPlan(plan), left: free - used };
    });
    assert.equal(r.set.ok, true, JSON.stringify(r.set.errors));
    await page.evaluate(() => { location.hash = '#intray'; });
    await page.waitForSelector('.ui-card [data-action="card-free"]');
    const card = page.locator('.ui-card', { hasText: 'A deportation order' });
    assert.match(await card.innerText(), /\b3 h\b/i, 'the hour cost is on the choice');
    assert.equal(await card.locator('[data-action="card"][data-choice="permit"]').isDisabled(), true, 'a choice the plan has no room for waits');
    assert.equal(await card.locator('[data-action="card"][data-choice="pass"]').isDisabled(), false, 'a choice that costs no hours is open');
    assert.match(await card.locator('[data-action="card-free"][data-choice="permit"]').innerText(), /Free \d+(\.5)? h from your plan and do it/i);
    assert.ok(r.left < 3, `the plan leaves ${r.left} h`);
    const before = await page.evaluate(() => globalThis.__ALLPOL__.game.view('desk').hours.plan.reduce((n, a) => n + a.hours, 0));
    await card.locator('[data-action="card-free"][data-choice="permit"]').click();
    await page.waitForFunction(() => !globalThis.__ALLPOL__.game.state.hand.some((h) => h.cardId === 'card_immigration_case'));
    const after = await page.evaluate(() => ({ plan: globalThis.__ALLPOL__.game.view('desk').hours.plan.reduce((n, a) => n + a.hours, 0), card: globalThis.__ALLPOL__.game.state.player.hours.cardHours }));
    assert.ok(before - after.plan >= 3 - r.left - 1e-9 && before - after.plan <= 3, `the plan gave up the hours (${before} -> ${after.plan})`);
    assert.equal(after.card, 3);
    assert.deepEqual(problems, []);
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
});
