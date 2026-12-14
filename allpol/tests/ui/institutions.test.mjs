// The institutions' boards in the browser (owner feedback 7 Dec): on the index, each with a reference post full of
// graphics, a panel of things to do whose buttons all work, a trip abroad played through by clicking, a visitor met,
// the result on the page and in the turn report, found by search under plain words. Phone and desktop widths; no
// console errors; no horizontal scroll.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function begin(extra = {}, width = 390) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
  page.setDefaultTimeout(30000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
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
const PUBLIC = ['bank', 'court', 'airport', 'rideau', 'elections', 'auditor', 'pressclub', 'fmc'];
const REF = { bank: 'boc-ref', court: 'scc-ref', airport: 'yow-ref', rideau: 'gg-ref', elections: 'ec-ref', auditor: 'ag-ref', pressclub: 'npc-ref', fmc: 'fmc-ref' };

for (const width of [390, 1280]) {
  test(`${width}px: the institutions are on the index, every board has its graphics and its things to do, and a trip is played by clicking`, async () => {
    const t = await begin({}, width);
    try {
      const { page, go, overflow, problems } = t;
      await go('#index', '.ui-index');
      const index = await page.locator('.ui-index').innerText();
      for (const name of ['Bank of Canada', 'Supreme Court', 'Uplands', 'Rideau Hall', 'Elections Canada', 'Auditor General']) assert.ok(index.includes(name), `${name} is on the index`);
      assert.ok(!/Privy Council Office and Treasury Board/.test(index), 'the ministers\' room is not shown to a backbencher');
      await overflow('index');
      for (const id of PUBLIC) {
        await go(`#board/${id}`, `.ui-inst[data-inst="${id}"]`);
        assert.ok(await page.locator('.ui-inst .ui-inst-act').count() >= 1, `${id}: things to do`);
        assert.equal(await page.locator('.ui-inst button:not([disabled]), .ui-inst a.ui-btn').count() >= 1, true, `${id}: a button that can be pressed`);
        await overflow(`board ${id}`);
        await go(`#thread/${REF[id]}`, '.ui-inst-fig, .ui-ref');
        assert.ok(await page.locator('.ui-inst-tile, .ui-bench-seat, .ui-flap tr, .ui-ref-table tr, .ui-inst-seats span, .ui-inst-cal li').count() >= 2, `${id}: a reference post with graphics`);
        await overflow(`reference ${id}`);
      }
      // a thing to do at the Bank: one click, the hours go, the account is on the page
      await go('#board/bank', '.ui-inst[data-inst="bank"]');
      const before = await page.evaluate(() => globalThis.__ALLPOL__.game.view('desk').hours.free);
      await page.click('.ui-inst [data-action="inst-act"][data-id="bank_home"]');
      await page.waitForSelector('.ui-inst-told');
      assert.match(await page.locator('.ui-inst-told').innerText(), /Bank Rate of 11\.25 per cent/);
      assert.equal(await page.locator('.ui-inst [data-action="inst-act"][data-id="bank_home"]').isDisabled(), true, 'done for the week');
      const spent = await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.hours.cardHours);
      assert.equal(spent, 2);
      void before;
      // Uplands: board the Washington flight and make both choices
      await go('#board/airport', '.ui-inst[data-inst="airport"]');
      await page.click('.ui-inst a.ui-btn');
      await page.waitForSelector('[data-action="trip-go"]');
      await overflow('trip thread');
      await page.click('[data-action="trip-go"]');
      await page.waitForSelector('.ui-trip.is-on [data-action="trip-pick"]');
      assert.equal(await page.locator('[data-action="trip-pick"]').count(), 3);
      await page.locator('[data-action="trip-pick"]').nth(1).click();
      await page.waitForFunction(() => /choice 2 of 2/.test(document.querySelector('.ui-trip')?.textContent || ''));
      await page.locator('[data-action="trip-pick"]').nth(0).click();
      await page.waitForSelector('.ui-trip.is-done');
      assert.match(await page.locator('.ui-trip.is-done').innerText(), /Uplands/);
      await overflow('trip done');
      assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.hours.cardHours), 20, 'eighteen hours for Washington, two for the Bank');
      // a visitor
      await go(`#thread/yow-arr-w1`, '[data-action="inst-meet"]');
      await page.locator('[data-action="inst-meet"]').first().click();
      await page.waitForFunction(() => document.querySelector('[data-action="inst-meet"]')?.disabled === true);
      // search finds the room by a plain word and by its Canadian name
      await go('#search/interest%20rates', '.ui-search');
      assert.match(await page.locator('#app, body').first().innerText(), /The Bank of Canada/);
      await go('#search/airport', '.ui-search');
      assert.match(await page.locator('.ui-subforums').innerText(), /Uplands/);
      // What's new carries the institutions' threads
      await go('#unread', '.ui-tlist');
      assert.match(await page.locator('.ui-tlist').innerText(), /Bank Rate holds|Bank Rate goes|Bank Rate comes/);
      // the turn report tells all three
      await page.evaluate(async () => { await globalThis.__ALLPOL__.game.endWeek(); });
      await go('#wrap', '.ui-work-told');
      const told = await page.locator('.ui-work-told').innerText();
      assert.match(told, /Explain the rate at home/); assert.match(told, /Capitol Hill/); assert.match(told, /Met /);
      await overflow('wrap');
      assert.deepEqual(problems, []);
    } finally { await t.close(); }
  });
}

test('a Prime Minister sees the ministers\' room; a labour leader sees the Congress; a reporter gets the reporter\'s things to do', async () => {
  const t = await begin({ position: 'union', ridingId: null, ridingDeferred: true }, 390);
  try {
    const { page, go, overflow, problems } = t;
    await go('#board/clc', '.ui-inst[data-inst="clc"]');
    assert.match(await page.locator('.ui-inst').innerText(), /Carry a resolution at the executive council/);
    await overflow('clc');
    await go('#board/bank', '.ui-inst[data-inst="bank"]');
    assert.match(await page.locator('.ui-inst').innerText(), /Picket 234 Wellington/);
    await go('#board/treasury', '.ui-tlist, .ui-panel');
    assert.equal(await page.locator('.ui-inst').count(), 0, 'no way into the Privy Council Office');
    await page.evaluate(() => { const g = globalThis.__ALLPOL__.game; g.state.player.position = 'mp'; g.state.government.pm = g.state.player.id; g.changed(); });
    await go('#index', '.ui-index');
    await go('#board/treasury', '.ui-inst[data-inst="treasury"]');
    assert.match(await page.locator('.ui-inst').innerText(), /Take a submission to Treasury Board/);
    await go('#board/court', '.ui-inst[data-inst="court"]');
    assert.match(await page.locator('.ui-inst').innerText(), /Appoint a judge/);
    await overflow('court as PM');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
