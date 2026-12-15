// The waiting screen at phone width (style bible, batch 7): the whip's count can be played to the end after the
// turn is ready with no answer covered by the sticky footer, the Wire's window never changes height, and in desk
// mode the screen stays at least two seconds so it reads as a transition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('the waiting screen at 390: four answers after the turn is ready, none covered; the wire window holds its height; two seconds in desk mode', { timeout: 180000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(30000);
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, body: '' }));
    await page.goto(`${srv.url}?gm=desk&seed=6`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'));

    // desk mode: a turn that is ready at once still shows the screen for two seconds
    const shown = await page.evaluate(async () => {
      const m = await import(new URL('ui/kit/waiting.js', location.href));
      const t0 = Date.now(); let went = 0;
      const w = m.openWaiting({ title: 'The week is being written' });
      w.ready(() => { went = Date.now() - t0; });
      await new Promise((r) => setTimeout(r, 1500));
      const still = !!document.querySelector('.ui-waiting');
      await new Promise((r) => setTimeout(r, 1000));
      return { still, gone: !document.querySelector('.ui-waiting'), went };
    });
    assert.ok(shown.still, 'still on screen at 1.5 s');
    assert.ok(shown.gone && shown.went >= 1900, `gone after two seconds (${shown.went} ms)`);

    // the count, played after the turn is ready
    await page.evaluate(async () => {
      const m = await import(new URL('ui/kit/waiting.js', location.href));
      globalThis.__w = m.openWaiting({ title: 'The fortnight is being written', sub: 'The House sits.' });
      globalThis.__w.progress({ step: 10 });
    });
    await page.waitForSelector('.ui-waiting [data-w="start"]');
    const wireH = [];
    const sample = async () => wireH.push(await page.evaluate(() => Math.round(document.querySelector('.ui-waiting [data-w="wire"]').getBoundingClientRect().height)));
    await sample();
    await page.click('.ui-waiting [data-w="start"]');
    await page.evaluate(() => globalThis.__w.ready(() => { globalThis.__went = true; }));
    await page.waitForSelector('.ui-waiting [data-w="go"]');
    const parties = await page.$$eval('.ui-waiting .pr-door', (bs) => bs.map((b) => b.dataset.wParty));
    assert.ok(parties.length >= 4, `four lobbies to choose from (${parties.length})`);
    const cardBox = [];
    for (let i = 0; i < 4; i++) {
      await page.waitForFunction(() => [...document.querySelectorAll('.ui-waiting .pr-door')].every((b) => !b.disabled));
      const p = parties[i];
      const free = await page.evaluate((party) => {
        const b = document.querySelector(`.ui-waiting .pr-door[data-w-party="${party}"]`);
        b.scrollIntoView({ block: 'nearest' });
        const r = b.getBoundingClientRect();
        const pts = [[r.left + 8, r.top + 6], [r.right - 8, r.top + 6], [r.left + 8, r.bottom - 6], [r.right - 8, r.bottom - 6]];
        return pts.every(([x, y]) => document.elementFromPoint(x, y)?.closest('.pr-door') === b);
      }, p);
      assert.ok(free, `the ${p} door is not covered`);
      cardBox.push(await page.evaluate(() => { const r = document.querySelector('.ui-waiting [data-w="card"]').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
      await page.click(`.ui-waiting .pr-door[data-w-party="${p}"]`);
      await page.waitForSelector('.ui-waiting .pr-tallystamp.is-right, .ui-waiting .pr-tallystamp.is-wrong');
      await sample();
      await page.waitForTimeout(400);
    }
    assert.ok(cardBox.every((b) => b[0] === cardBox[0][0] && b[1] === cardBox[0][1]), `the tally card never changes size (${JSON.stringify(cardBox)})`);
    // let the wire type on for a while: its window never grows
    for (let i = 0; i < 4; i++) { await page.waitForTimeout(1400); await sample(); }
    assert.ok(new Set(wireH).size === 1, `the wire window keeps one height (${wireH.join(', ')})`);
    const lines = await page.evaluate(() => document.querySelectorAll('.ui-waiting [data-w="wire"] li').length);
    assert.ok(lines >= 2, 'lines have come in on the wire');
    // the game is above the wire on a phone; nothing scrolls sideways
    const order = await page.evaluate(() => [document.querySelector('.ui-waiting-game').getBoundingClientRect().top, document.querySelector('.ui-waiting-wirebox').getBoundingClientRect().top, document.querySelector('.ui-waiting').scrollWidth]);
    assert.ok(order[0] < order[1], 'the game sits above the wire');
    assert.ok(order[2] <= 390, 'no sideways scroll');
    await page.click('.ui-waiting [data-w="go"]');
    assert.equal(await page.evaluate(() => !!globalThis.__went && !document.querySelector('.ui-waiting')), true, 'the go key leaves');
    assert.deepEqual(errs, []);
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
});
