// Both weeks' House business up front, on screen: in a two-week sitting turn the House hub's Order Paper lists this
// week's and next week's business by sitting day, the member settles next week's division from its own vote page, plays
// both weeks' Question Periods (each a tab of the QP screen), and the turn's divisions are taken as decided. 390 wide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const DAY = /^(Monday|Tuesday|Wednesday|Thursday|Friday) \d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December)$/;

test('a two-week turn shows both weeks on the Order Paper; the member sets both weeks\' votes and plays both Question Periods', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
    await page.goto(`${srv.url}?gm=desk&seed=12`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
    // to a two-week turn with the House sitting both weeks and a division on next week's paper
    const wk = await page.evaluate(async () => {
      const G = globalThis.__ALLPOL__.game;
      for (let i = 0; i < 60; i++) {
        const s = G.state;
        if (s.phase === 'open' && G.pairsNext() && G.live('qp').weeks.length === 2 && s.house.pendingVotes.some((v) => v.week === s.week + 1 && !v.confidence)) return s.week;
        for (const f of G.view('desk').hours.fixed) G.acceptBlock(f.id);
        await G.holdWeek(); G.nextWeek();
      }
      return null;
    });
    assert.ok(wk, 'a two-week sitting turn comes up');
    await page.evaluate(() => { const G = globalThis.__ALLPOL__.game; for (const f of G.view('desk').hours.fixed) G.acceptBlock(f.id); });
    // the Order Paper: this week and next, each item on its sitting day
    await go('#house', '.ui-orderpaper');
    const heads = await page.locator('.ui-orderpaper h3').allInnerTexts();
    assert.equal(heads.length, 2, 'two weeks on the paper');
    assert.match(heads[0], /^This week · Week of /);
    assert.match(heads[1], /^Next week · Week of /);
    assert.match(await page.locator('.ui-orderpaper').innerText(), /This turn covers two weeks/);
    const days = await page.locator('.ui-orderpaper li small').allInnerTexts();
    assert.ok(days.length >= 3, 'divisions and Question Periods are listed');
    for (const d of days) assert.match(d, DAY, `each item names its sitting day: ${d}`);
    assert.ok(await page.locator(`.ui-orderpaper li.is-qp[data-week="${wk + 1}"]`).count(), 'next week\'s Question Period is on the paper');
    const next = await page.evaluate((w) => globalThis.__ALLPOL__.game.state.house.pendingVotes.find((v) => v.week === w + 1 && !v.confidence).id, wk);
    assert.ok(await page.locator(`.ui-orderpaper li.is-vote[data-week="${wk + 1}"] a[href="#vote/${next}"]`).count(), 'next week\'s division is on the paper');
    // the end-of-turn checklist names it, with its day, before it is decided
    await go('#office/end', '.ui-checklist');
    assert.match(await page.locator(`.ui-checklist li[data-week="${wk + 1}"]`).first().innerText(), /\((Monday|Tuesday|Wednesday|Thursday|Friday) \d+ \w+\)/);
    assert.ok(await page.locator(`.ui-checklist li[data-qp="${wk + 1}"]`).count(), 'and next week\'s Question Period still to take');
    // every division of the turn, decided on the line from its own page
    const ids = await page.evaluate((w) => globalThis.__ALLPOL__.game.state.house.pendingVotes.filter((v) => (v.week === w || v.week === w + 1) && !v.confidence).map((v) => v.id), wk);
    const cast = {};
    for (const id of ids) {
      await go(`#vote/${id}`, '.ui-votenight');
      const line = await page.getAttribute('.ui-votenight', 'data-line');
      assert.ok(['yea', 'nay'].includes(line), `a whipped line on ${id}`);
      await page.click(`.ui-vbtn--${line}`);
      await page.waitForSelector('.ui-yourvote .ui-ok');
      if (id === next) assert.match(await page.locator('.ui-yourvote .ui-ok').innerText(), /taken next week, on (Monday|Tuesday|Wednesday|Thursday|Friday) \d+/);
      cast[id] = line;
    }
    await go('#house', '.ui-orderpaper');
    assert.match(await page.locator(`.ui-orderpaper li.is-vote a[href="#vote/${next}"]`).innerText(), new RegExp(`You: ${cast[next]}`));
    // both Question Periods, each from its own tab
    for (const [hash, w] of [[`#qp/${wk + 1}`, wk + 1], ['#qp', wk]]) {
      await go(hash, '.ui-qp');
      assert.equal(+(await page.getAttribute('.ui-qp', 'data-week')), w);
      assert.equal(await page.locator('.ui-qp-weeks a').count(), 2, 'the turn\'s two Question Periods are tabs');
      if (w > wk) assert.match(await page.locator('.ui-qp h1').innerText(), /next week/);
      if (!(await page.$('#qp-turn'))) await page.click('[data-action="live-skip"]');
      await page.waitForSelector('#qp-turn [data-action="qp-act"]');
      await page.click('#qp-turn [data-action="qp-act"]');
      await page.waitForFunction((x) => !!globalThis.__ALLPOL__.game.live('qp', x).done, w);
      await page.waitForTimeout(150);
    }
    assert.equal(await page.locator('.ui-qp-weeks a', { hasText: 'done' }).count(), 2, 'both tabs show the turn taken');
    await go('#office/end', '.ui-checklist');
    assert.equal(await page.locator('.ui-checklist li[data-qp]').count(), 0, 'nothing left in Question Period');
    assert.equal(await page.locator(`.ui-checklist li[data-week="${wk + 1}"]`).count(), 0, 'nothing left to decide next week');
    // the turn runs both weeks and takes each division as decided
    await page.click('[data-action="commit-week"]');
    await page.waitForFunction((w) => { const s = globalThis.__ALLPOL__.game.state; return s.phase === 'wrap' && s.week === w + 1; }, wk, { timeout: 60000 });
    const taken = await page.evaluate((list) => globalThis.__ALLPOL__.game.state.house.divisions.filter((d) => list.includes(d.id)).map((d) => [d.id, d.playerVote]), ids);
    assert.deepEqual(Object.fromEntries(taken), cast, 'every division of both weeks went as the member decided');
    assert.deepEqual(problems, []);
  } finally {
    await browser.close().catch(() => {});
    await srv.close().catch(() => {});
  }
});
