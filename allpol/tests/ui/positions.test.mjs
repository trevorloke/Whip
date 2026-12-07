// Positions outside the House (owner feedback 7 Dec): a Gallery reporter with the press badge, a desk of her own and no
// MP-only rooms; a mayor who put off choosing a riding, does a mayor's work and then settles on a riding.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function begin(extra) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.goto(`${srv.url}?gm=desk&seed=11`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async (x) => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, ...x }; }, extra);
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  return { page, go, overflow, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}

test('a Gallery reporter: press badge, a desk, events to cover, interviews, no MP-only things', async () => {
  const outlet = 'O-globe';
  const t = await begin({ position: 'media', outlet, ridingId: null, ridingDeferred: true });
  try {
    const { page, go, overflow, problems } = t;
    await go('#office', '.ui-office');
    await overflow('media office');
    const html = await page.locator('.ui-office').innerHTML();
    assert.match(html, /ap-press/, 'press badge on the desk');
    // lobbyists do come to a reporter (owner feedback 7 Dec), but as sources with something to show, never as to a member
    assert.doesNotMatch(html, /The constituency office|Constituents at the door|a promise you must keep|S\.O\. 43|A word in caucus/);
    assert.match(html, /A news story/);
    await page.click('[data-action="cover"]:not([disabled])');
    await page.waitForSelector('[data-action="cover"][disabled]');
    await page.fill('[data-int-topic]', 'the budget');
    await page.click('[data-action="interview"]');
    await page.waitForFunction(() => location.hash.startsWith('#pm/'), null, { timeout: 10000 }).catch(() => {});
    if ((await page.evaluate(() => location.hash)).startsWith('#pm/')) {
      await page.waitForSelector('.ui-replies [data-action="pm-option"]');
      await page.click('.ui-replies [data-action="pm-option"]');
      assert.match(await page.inputValue('[data-pm-text]'), /on the record/i);
      await overflow('interview');
    }
    await go('#compose/columns/news_story', 'form.ui-composer');
    await overflow('story composer');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a mayor puts off the riding, does a mayor\'s work, then chooses a riding', async () => {
  const t = await begin({ position: 'mayor', ridingId: null, ridingDeferred: true });
  try {
    const { page, go, overflow, problems } = t;
    await go('#office', '.ui-office');
    await overflow('mayor office');
    const html = await page.locator('.ui-office').innerHTML();
    assert.match(html, /Choose your riding/);
    assert.match(html, /Chair council/);
    assert.doesNotMatch(html, /The constituency office/);
    await page.click('[data-action="work"]:not([disabled])');
    await page.waitForSelector('[data-action="work"][disabled]');
    await page.click('[data-action="appear"]:not([disabled])');
    await page.waitForSelector('[data-action="appear"][disabled]');
    await page.click('[data-action="riding-choose"]');
    await page.waitForFunction(() => !document.querySelector('[data-action="riding-choose"]'));
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.ridingDeferred), false);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
