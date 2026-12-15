// Every by-election is a live scene (batch 5): a member opens #by/<riding>, sees the ballot by name and the estimate,
// and works for the party's candidate; the day's work goes into the campaign log. 390 wide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('a by-election scene: the ballot, the estimate and a day of work for the candidate', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
    await page.goto(`${srv.url}?gm=desk&seed=17`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    const rid = await page.evaluate(() => {
      const G = globalThis.__ALLPOL__.game, s = G.state;
      const r = Object.keys(s.ridings).find((k) => s.ridings[k].mp && s.ridings[k].mp !== s.player.id && k.startsWith('ON-0'));
      s.house.byElections[r] = { ridingId: r, vacantWeek: s.week, status: 'called', calledWeek: s.week, pollingWeek: s.week + 6, auto: true, cause: 'appointment', formerMp: s.ridings[r].mp };
      s.ridings[r].mp = null;
      return r;
    });
    await page.evaluate((r) => { location.hash = `#by/${r}`; }, rid);
    await page.waitForSelector('.ui-nom .ui-slate');
    const txt = await page.locator('.ui-live').innerText();
    assert.match(txt, /On the ballot/);
    assert.match(txt, /Polling day in 6 weeks/);
    assert.match(txt, /Work for your party's candidate/);
    assert.ok(await page.locator('.ui-slate li').count() >= 3, 'every party\'s candidate by name');
    await page.click('[data-action="by-act"][data-id="doors"]');
    await page.waitForSelector('.ui-live-trail li');
    assert.match(await page.locator('.ui-live-trail').innerText(), /Saturday on foot/);
    // the What is on list links to it
    await page.evaluate(() => { location.hash = '#live'; });
    await page.waitForSelector('.ui-live-list');
    assert.ok(await page.locator(`.ui-live-list a[href="#by/${rid}"]`).count() >= 1);
    assert.deepEqual(problems, []);
  } finally { await browser.close(); await srv.close(); }
});

test('a staffer seeks a nomination from the Career page: what is given up, then a confirmation', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(`${srv.url}?gm=desk&seed=12`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, position: 'staffer', ridingId: null, ridingDeferred: true }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    await page.evaluate(() => { location.hash = '#career'; });
    await page.waitForSelector('.ui-nomdoor');
    assert.match(await page.locator('.ui-nomdoor').innerText(), /What you give up/);
    assert.ok(await page.locator('[data-action="nom-seek"]').isDisabled(), 'a riding first');
    const rid = await page.evaluate(() => { const s = globalThis.__ALLPOL__.game.state; return Object.keys(s.ridings).find((k) => k.startsWith('ON') && s.ridings[k].mp && globalThis.__ALLPOL__.game.world.npcs[s.ridings[k].mp]?.party === 'LIB'); });
    await page.selectOption('[data-nom-riding]', rid);
    await page.waitForSelector('[data-action="nom-seek"]:not([disabled])');
    await page.click('[data-action="nom-seek"]');
    await page.waitForSelector('[data-action="nom-seek-confirm"]');
    await page.click('[data-action="nom-seek-confirm"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.player.position === 'candidate');
    const p = await page.evaluate(() => { const x = globalThis.__ALLPOL__.game.state.player; return { former: x.formerPosition, rid: x.ridingId, kind: x.contest?.kind }; });
    assert.deepEqual([p.former, p.rid], ['staffer', rid]);
    assert.ok(['general', 'nomination'].includes(p.kind));
    // the candidate's own work while waiting for the writ, on the office page, with the stakes and what is built
    await page.evaluate(() => { location.hash = '#office'; });
    await page.waitForSelector('[data-cand-prep]');
    const panel = page.locator('section.ui-panel', { has: page.locator('[data-cand-prep]') });
    assert.match(await panel.innerText(), /Before the writ[\s\S]*Build the campaign team[\s\S]*on local radio/);
    await panel.locator('[data-action="work"][data-id="cand_team"]').click();
    await page.waitForSelector('[data-action="work"][data-id="cand_team"][disabled]');
    assert.match(await page.locator('[data-cand-prep]').innerText(), /team \d/);
    assert.deepEqual(problems, []);
  } finally { await browser.close(); await srv.close(); }
});

test('a beaten by-election candidate chooses what comes next: back to lobbying', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(`${srv.url}?gm=desk&seed=13`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, position: 'lobbyist', ridingId: null, ridingDeferred: true }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    const rid = await page.evaluate(() => {
      const G = globalThis.__ALLPOL__.game, s = G.state;
      const r = Object.keys(s.ridings).find((k) => k.startsWith('QC') && s.ridings[k].mp && s.ridings[k].mp !== s.player.id);
      s.house.byElections[r] = { ridingId: r, vacantWeek: s.week, status: 'called', calledWeek: s.week, pollingWeek: s.week + 1, auto: true, cause: 'death', formerMp: s.ridings[r].mp };
      s.ridings[r].mp = null;
      return r;
    });
    await page.evaluate((r) => { location.hash = `#by/${r}`; }, rid);
    await page.waitForSelector('[data-action="by-act"][data-id="run"]');
    await page.click('[data-action="by-act"][data-id="run"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.player.position === 'candidate');
    await page.evaluate(async (r) => { const G = globalThis.__ALLPOL__.game; G.state.house.byElections[r].push = -40; for (let i = 0; i < 3 && G.state.house.byElections[r].status !== 'held'; i++) { await G.holdWeek(); G.nextWeek(); } }, rid);
    // the night of the by-election: one riding card counting poll by poll, then the declaration and the House
    await page.evaluate(() => { location.hash = '#index'; });
    await page.waitForSelector('.ui-main');
    await page.evaluate((r) => { location.hash = `#by/${r}`; }, rid);
    await page.waitForSelector('.ui-bynight');
    for (let i = 0; i < 6 && (await page.$('.ui-bynight [data-action="live-next"]')); i++) await page.click('.ui-bynight [data-action="live-next"]');
    await page.waitForSelector('.ui-bynight [data-by-line]');
    assert.match(await page.locator('[data-by-line]').innerText(), /of 282/);
    assert.match(await page.locator('.ui-bynight .sb-riding').innerText(), /All \d+ polls reporting/);
    assert.ok((await page.locator('.ui-bynight .sb-ballot tbody tr').count()) >= 2, 'every candidate on the card');
    await page.evaluate(() => { location.hash = '#nomination'; });
    await page.waitForSelector('[data-action="nom-act"][data-id="return"]');
    assert.match(await page.locator('.ui-live').innerText(), /What now\?/);
    assert.doesNotMatch(await page.locator('.ui-live').innerText(), /Acclaimed/);
    await page.click('[data-action="nom-act"][data-id="return"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.player.position === 'lobbyist');
    assert.deepEqual(problems, []);
  } finally { await browser.close(); await srv.close(); }
});
