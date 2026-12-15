// The turn in review (batch 5, item 7): one screen for the player first (the turn in numbers counting up, the one thing
// that needs them, the Game Master's word, the key to go on), then the ledger, the Commentariat as column heads and
// the front page folded at the fold. Run alone: node --test tests/ui/wrap.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function startGame(page, srv, weeks) {
  await page.goto(`${srv.url}?gm=desk&seed=31`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
  await page.evaluate(async (n) => { const G = globalThis.__ALLPOL__.game; for (let i = 0; i < 60 && G.state.week < n; i++) { await G.holdWeek(); G.nextWeek(); } }, weeks);
}

test('the turn in review: the player\'s numbers on the first screen at 390, the ledger, the columns, the folded paper', { timeout: 300000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await startGame(page, srv, 4);
    await page.evaluate(() => { location.hash = '#office/end'; });
    await page.waitForSelector('[data-action="commit-week"]');
    await page.click('[data-action="commit-week"]');
    await page.waitForFunction(() => location.hash.startsWith('#wrap/'), null, { timeout: 60000 });
    await page.waitForSelector('.ui-wrap[data-current]');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    const first = await page.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
      return { nums: r('.sb-wrapnums'), n: document.querySelectorAll('.sb-wrapnums .sb-big').length, keys: document.querySelectorAll('[data-action="next-week"]').length, h: innerHeight, deck: document.querySelector('.ui-wrap-deck')?.textContent || '' };
    });
    assert.ok(first.nums, 'the studio strip of the turn in numbers');
    assert.ok(first.n >= 1 && first.n <= 4, `one to four big numbers (${first.n})`);
    assert.ok(first.nums.bottom <= first.h, `the player's own results are on the first screen at 390 (${Math.round(first.nums.bottom)} of ${first.h})`);
    assert.equal(first.keys, 1, 'one red key: On to the next turn');
    assert.ok(first.deck.trim().length > 10, 'a deck line');
    // the ledger panel sizes to its own content; the paper is folded until opened
    const led = await page.evaluate(() => { const l = document.querySelector('.ui-wrap-ledger'); return l ? { w: l.getBoundingClientRect().width, main: document.querySelector('.ui-main').getBoundingClientRect().width } : null; });
    assert.ok(led && led.w <= led.main + 1, 'the ledger panel fits the page');
    if (await page.locator('[data-action="wrap-open-paper"]').count()) {
      assert.equal(await page.locator('.ui-fold.is-folded').count(), 1, 'the front page is folded at the fold');
      await page.click('[data-action="wrap-open-paper"]');
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.ui-fold.is-folded').count(), 0, 'Open the paper unfolds it');
      assert.equal(await page.getAttribute('[data-action="wrap-open-paper"]', 'aria-expanded'), 'true');
    }
    const cols = await page.locator('.np-comm .np-col').count();
    if (cols) assert.ok(await page.locator('.np-comm .np-col .ap-face').count() >= 1, 'columnists drawn at the head of their columns');
    assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll at 390');
    // an election, budget or convention turn names its event
    const ev = await page.evaluate(async () => { const M = await import(new URL('ui/screens/week.js', location.href)); return [M.turnEvent({ week: 10, election: { headline: 'Tories to form a minority', playerWon: true } }), M.turnEvent({ week: 10, turnWeeks: [9, 10] })]; });
    assert.equal(ev[0].kind, 'election');
    assert.match(ev[0].deck, /Tories to form a minority/);
    assert.equal(ev[0].plate, 'event-election-night');
    assert.equal(ev[1], null, 'a working fortnight names no event');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForTimeout(400);
    assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll at 1280');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});
