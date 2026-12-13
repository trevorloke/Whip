// Starting a game, saving it and handing it on (owner bug 7 Dec: "Creation errors" on start; the Home menu): the
// builder never offers a start the engine refuses, an MP never turns into a candidate unasked, saves are listed and
// kept, the Home menu holds save, export, restart and kill-off, and a successor follows the live world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function open({ width = 390, query = 'gm=desk&seed=31' } = {}) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('dialog', (d) => d.accept());
  await page.goto(`${srv.url}?${query}`);
  await page.waitForSelector('.ui-title');
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(120); };
  return { srv, page, ctx, go, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}
/** The quick path through the first question. */
async function who(page, { name = 'Morag Sinclair', position, party, prov, town = null }) {
  await page.fill('input[data-field="name"]', name); await page.press('input[data-field="name"]', 'Tab');
  await page.click(`[data-field="position"][data-value="${position}"]`);
  if (party) await page.click(`[data-field="party"][data-value="${party}"]`);
  await page.click(`[data-field="homeProv"][data-value="${prov}"]`);
  if (town) await page.click(`[data-field="hometown"][data-value="${town}"]`); else await page.locator('[data-field="hometown"]').first().click();
}
const started = (page) => page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });

test('a Social Credit candidate with "Surprise me" on the riding always starts (30 runs)', async () => {
  const t = await open();
  try {
    const { page, go, problems } = t;
    for (let i = 0; i < 30; i++) {
      await page.evaluate(() => { globalThis.__ALLPOL__.creation = null; globalThis.__ALLPOL__.game = null; location.hash = '#title'; });
      await go('#new', '.ui-life');
      await who(page, { position: 'candidate', party: 'SC', prov: ['QC', 'QC', 'AB', 'BC', 'ON'][i % 5] });
      await page.click('[data-action="surprise"][data-field="riding"]');
      await page.waitForTimeout(80);
      assert.equal(await page.locator('.ui-life-need').count(), 0, `run ${i}: nothing left to fix`);
      const rid = await page.evaluate(() => globalThis.__ALLPOL__.creation.ridingId);
      assert.ok(rid, `run ${i}: a riding was chosen`);
      await page.click('[data-action="take-oath"]');
      await started(page);
      assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.position), 'candidate');
    }
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('an MP who picks a locked seat sees it is a contest, starts as a candidate, and the toast says so in the card\'s words', async () => {
  const t = await open();
  try {
    const { page, go, problems } = t;
    await go('#new', '.ui-life');
    await who(page, { position: 'mp', party: 'PC', prov: 'AB', town: 'Edmonton' });
    await page.waitForSelector('.ui-rlist');
    const txt = await page.locator('.ui-rlist').innerText();
    assert.match(txt, /Contest the nomination: you start as a candidate/);
    const own = await page.locator('.ui-rlist li').allInnerTexts();
    const g = own.findIndex((x) => /Contest the nomination/.test(x));
    assert.ok(g > 0 && !/Yellowhead/.test(own.slice(0, g).join(' ')), 'the seats an MP can own come first; a minister\'s seat is in the contest group');
    await page.click('.ui-rlist li:has-text("Yellowhead") input');
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.creation.position), 'candidate');
    await page.click('[data-action="take-oath"]');
    await started(page);
    const toasts = await page.locator('#ui-toasts').innerText();
    assert.match(toasts, /Morag Sinclair begins: Candidate in Yellowhead/);
    // and a sitting mayor is styled by the office
    await page.evaluate(() => { globalThis.__ALLPOL__.creation = null; location.hash = '#title'; });
    await go('#new', '.ui-life');
    await who(page, { name: 'Ruth Halvorson', position: 'mayor', party: 'LIB', prov: 'SK', town: 'Regina' });
    await page.click('[data-action="riding-later"]');
    await go('#new/full/3', '[data-action="add-office"][data-current="1"]');
    await page.click('[data-action="add-office"][data-kind="mayor"][data-current="1"]');
    await page.waitForTimeout(150);
    await page.click('[data-action="take-oath"]');
    await started(page);
    assert.match(await page.locator('#ui-toasts').innerText(), /Ruth Halvorson begins: Mayor of Regina/);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
