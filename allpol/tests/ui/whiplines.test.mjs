// The whip's line on screen (house.partyLine): a Liberal member sees NAY on a government bill on the vote card, in the
// whip's notice and on the end-of-turn checklist, and the button marked as the line is the Nay button. 390 wide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('a Liberal member is whipped NAY on a government bill, everywhere the line is shown', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
    await page.goto(`${srv.url}?gm=desk&seed=31`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'lib_montreal_notaire'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
    // to the first week with a government bill before the House (members attend caucus so the whip has no quarrel)
    const id = await page.evaluate(async () => {
      const G = globalThis.__ALLPOL__.game;
      for (let i = 0; i < 60; i++) {
        // a government measure the Liberals oppose (not one of the bills every party supports in principle)
        const v = G.state.house.pendingVotes.find((x) => x.week === G.state.week && !x.confidence && (x.sponsor || 'government') === 'government' && !x.lines?.LIB);
        if (v && G.state.phase === 'open') return v.id;
        for (const f of G.view('desk').hours.fixed) G.acceptBlock(f.id);
        await G.holdWeek(); G.nextWeek();
      }
      return null;
    });
    assert.ok(id, 'a government bill comes before the House');
    const party = await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.party);
    assert.equal(party, 'LIB');
    // the vote card
    await go(`#vote/${id}`, '.ui-votenight');
    assert.equal(await page.getAttribute('.ui-votenight', 'data-line'), 'nay');
    assert.equal(await page.locator('.ui-vbtn--nay.is-line').count(), 1, 'the Nay button is marked as the line');
    assert.equal(await page.locator('.ui-vbtn--yea.is-line').count(), 0);
    assert.match(await page.locator('.ui-votenight').innerText(), /Members will vote NAY/);
    // signed by the member's own party's whip, not the government's
    assert.match(await page.locator('.ap-whip-from').innerText(), /Chief Opposition Whip/);
    assert.doesNotMatch(await page.locator('.ap-whip-from').innerText(), /Government/);
    // the whip's notice on the forum
    await go(`#thread/vote-${id}`, '.ui-posts');
    assert.match(await page.locator('.ui-posts').innerText(), /The line is NAY/);
    assert.doesNotMatch(await page.locator('.ui-posts').innerText(), /The line is YEA/);
    // the end of the turn
    await go('#office/end', '.ui-checklist');
    assert.match(await page.locator('.ui-checklist').innerText(), /The whip's line is Nay/);
    // casting it: on the line, no warning
    await go(`#vote/${id}`, '.ui-votenight');
    await page.click('.ui-vbtn--nay');
    await page.waitForSelector('.ui-yourvote .ui-ok');
    assert.doesNotMatch(await page.locator('.ui-yourvote').innerText(), /Off the line/);
    assert.deepEqual(problems, []);
  } finally {
    await browser.close().catch(() => {});
    await srv.close().catch(() => {});
  }
});
