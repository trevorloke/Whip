// The legislative calendar on screen: the House hub lists the bills before Parliament with their stages, the Order
// Paper names each day's business (first readings, committee reports, the Senate) beside the divisions, a bill's vote
// page shows the bill's stages and the House's arithmetic party by party, an allotted day shows the motion's words,
// and the forum's bills room follows the same bills. 390 wide; no console errors, no sideways scroll.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('bills by number and stage on the House screen, the vote page and the forum', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
    await page.goto(`${srv.url}?gm=desk&seed=7`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
    const noSideways = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${where}: no sideways scroll`);
    // to a week with a bill's division and an allotted day both on the paper of this turn
    const found = await page.evaluate(async () => {
      const G = globalThis.__ALLPOL__.game;
      for (let i = 0; i < 70; i++) {
        const s = G.state;
        const near = s.house.pendingVotes.filter((v) => v.week >= s.week && v.week <= s.week + 1);
        const bill = near.find((v) => v.kind === 'bill'), opp = near.find((v) => v.kind === 'opposition');
        if (s.phase === 'open' && bill && opp) return { week: s.week, bill: bill.id, billNo: bill.bill, opp: opp.id };
        for (const f of G.view('desk').hours.fixed) G.acceptBlock(f.id);
        await G.holdWeek(); G.nextWeek();
      }
      return null;
    });
    assert.ok(found, 'a bill and an allotted day come before the House');
    // the hub: the bills before Parliament, each with its seven stages
    await go('#house', '.ui-bills');
    const bills = await page.locator('.ui-bills .ui-billlist > li').count();
    assert.ok(bills >= 1, 'bills are listed');
    assert.equal(await page.locator('.ui-bills .ui-billlist > li').first().locator('.ui-stagepips li').count(), 7, 'seven stages, first reading to Royal Assent');
    assert.match(await page.locator('.ui-bills').innerText(), new RegExp(`Bill ${found.billNo}\\b`));
    assert.ok(await page.locator(`.ui-bills [data-bill="${found.billNo}"] .ui-stagepips li.is-done`).count() >= 1, 'the bill has been read a first time');
    // the Order Paper names the day's business beside the divisions
    const paper = await page.locator('.ui-orderpaper').innerText();
    assert.match(paper, /Opposition day: the (Liberal|New Democratic) motion on /);
    assert.match(paper, /(Second|Third) reading of Bill C-\d+/);
    await noSideways('the House');
    // the bill's vote page: its stages and the House's arithmetic
    await go(`#vote/${found.bill}`, '.ui-votenight');
    const vp = await page.locator('.ui-votenight').innerText();
    assert.ok(await page.locator('.ui-billbox .ui-stagepips li').count() === 7, 'the bill\'s stages on its vote page');
    assert.match(vp, new RegExp(`Bill ${found.billNo}, `));
    assert.match(vp, /First reading: /);
    assert.ok(await page.locator('.ui-arith li').count() >= 3, 'each party with its seats and its line');
    assert.match(vp, /On party lines the motion (carries|fails)|On party lines it is a tie/);
    assert.match(vp, /principle of the bill|last word on the bill/);
    await noSideways('a bill\'s vote');
    // an allotted day: the motion in its own words
    await go(`#vote/${found.opp}`, '.ui-votenight');
    assert.match(await page.locator('.ui-motion-text').innerText(), /^That/);
    assert.match(await page.locator('.ui-votenight .ui-kicker').innerText(), /an allotted day/i);
    // the forum's bills room is the same Order Paper
    await go('#board/bills', '.ap-trow, .ui-board, [data-thread]');
    const board = await page.locator('main').innerText();
    assert.match(board, new RegExp(`Bill ${found.billNo}:`));
    assert.doesNotMatch(board, /undefined|NaN|null\b/);
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
