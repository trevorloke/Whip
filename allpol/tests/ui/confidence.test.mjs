// The confidence of the House on screen: in a minority Parliament the House hub says where each opposition party
// stands on a vote of confidence and why, what the government's count would be, and the next test on the Order
// Paper; the vote page of a confidence vote says what is at stake; and a member who can broker an agreement opens
// talks from the panel. 390 wide; no console errors, no sideways scroll.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('the confidence panel: stances, the count, the next test, and talks for an agreement', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
    await page.goto(`${srv.url}?gm=desk&seed=9`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
    const noSideways = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${where}: no sideways scroll`);
    // to a minority Parliament after December 1979 with a vote of confidence on this turn's paper
    const found = await page.evaluate(async () => {
      const G = globalThis.__ALLPOL__.game;
      for (let i = 0; i < 160; i++) {
        const s = G.state;
        const conf = s.house.pendingVotes.find((v) => v.confidence && v.week >= s.week && v.week <= s.week + 1 && /^V-conf-/.test(v.id));
        if (s.phase === 'open' && s.government.minority && conf && (!s.player.position || s.player.position === 'mp')) return { week: s.week, id: conf.id, kind: conf.kind };
        for (const f of G.view('desk').hours.fixed) G.acceptBlock(f.id);
        await G.holdWeek(); G.nextWeek();
      }
      return null;
    });
    assert.ok(found, 'a vote of confidence comes before a minority House');
    await go('#house', '.ui-confidence');
    const panel = await page.locator('.ui-confidence').innerText();
    assert.match(panel, /On a vote of confidence it needs more members behind it than against it/);
    assert.match(panel, /it would (survive|fall)/);
    assert.match(panel, /The next test: /);
    const rows = await page.locator('.ui-conflist > li[data-stance]').count();
    assert.ok(rows >= 2, 'each opposition party has a row');
    assert.match(panel, /Would vote the government down|Would sit it out|Keeps the government in office/);
    assert.match(panel, /last election|since the election|months|money|leader/, 'and the reasons for its stance');
    await noSideways('the confidence panel');
    // the vote page says what is at stake
    await page.locator('.ui-confidence a[href^="#vote/"]').first().click();
    await page.waitForSelector('.ui-votenight');
    assert.match(await page.locator('.ui-votenight').innerText(), /A confidence vote: if the government loses/);
    assert.ok(await page.locator('.ui-arith li').count() >= 2, 'the count party by party');
    await noSideways('a confidence vote');
    // a member the whip trusts (or a party leader in opposition) can open talks from the panel
    await page.evaluate(() => {
      const G = globalThis.__ALLPOL__.game, s = G.state, p = s.player;
      p.meters.whip = 80;
      if (p.party !== s.government.party) s.parties[p.party].leaderId = p.id;
      G.changed?.();
    });
    await go('#house', '.ui-confidence');
    const btn = page.locator('.ui-confidence [data-action="seek-accord"]').first();
    assert.ok(await btn.count(), 'talks are on offer');
    await btn.click();
    await page.waitForSelector('.ui-toast');
    assert.match(await page.locator('.ui-toast').last().innerText(), /\w/);
    await page.waitForTimeout(200);
    const after = await page.locator('.ui-confidence').innerText();
    assert.match(after, /supply-and-confidence agreement until|Talks broke off lately|keeps the government in office|You made the offer|Your party keeps/i);
    await noSideways('after the talks');
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
