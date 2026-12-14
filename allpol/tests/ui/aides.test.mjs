// The aides in the browser (owner feedback 7 Dec: fast-forward must not leave people on read): the standing
// instructions offered once on the fast-forward button and kept in My Office, the "While you were away" report with
// expandable replies and a button on everything held, the reply shown in place in the message thread, and "Have my
// aide answer the routine ones" in a normal turn. Phone and desktop widths; no console errors; no horizontal scroll.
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
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(200); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  return { page, go, overflow, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}
const ENGINE_ID = /\b(req_\d|lob_\d|card_[a-z]|S-\d+-\d|L-\d+-\d|t_\d{4}|npc_[a-z]|aw\d+|stf_)/;

test('fast-forward: the instructions are offered once, nobody is left on read, and the report opens every reply and every held item', async () => {
  const t = await begin();
  try {
    const { page, go, overflow, problems } = t;
    // play to the wrap of a recess week
    await page.evaluate(async () => { const g = globalThis.__ALLPOL__.game; for (let i = 0; i < 8; i++) { await g.endWeek(); if (g.view('desk').canFastForward) break; g.nextWeek(); } });
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.view('desk').canFastForward), true);
    await go('#ff', '.ui-ff [data-action="run-ff"]');
    await overflow('fast-forward, before');
    let html = await page.locator('.ui-ff').innerHTML();
    assert.match(html, /Nobody is left on read/);
    assert.match(html, /Standing instructions for your aides/);
    assert.match(html, /Optional\. Your aides already have sensible instructions/);
    assert.equal(await page.locator('section[data-aides]').count(), 1, 'offered open the first time');
    assert.match(html, /your riding staffer/); assert.match(html, /your Hill staffer/);
    assert.equal(await page.locator('[data-action="aide-mode"][data-cls="press"][data-mode="hold"]').getAttribute('aria-pressed'), 'true', 'the press is held by default');
    // a choice is one click, and it sticks
    await page.click('[data-action="aide-mode"][data-cls="strangers"][data-mode="warm"]');
    await page.waitForFunction(() => document.querySelector('[data-action="aide-mode"][data-cls="strangers"][data-mode="warm"]')?.getAttribute('aria-pressed') === 'true');
    await page.click('[data-action="aide-switch"][data-id="stopMoney"]');
    await page.waitForFunction(() => document.querySelector('[data-action="aide-switch"][data-id="stopMoney"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.aideInstructions().classes.find((c) => c.id === 'strangers').mode), 'warm');
    // never forced: the run button was there all along
    await page.click('[data-action="run-ff"]');
    // the waiting screen goes on by itself when the weeks are done
    await page.waitForSelector('[data-away="ff"]', { timeout: 90000 });
    await page.waitForTimeout(300);
    await overflow('the report');
    html = await page.locator('[data-away="ff"]').innerHTML();
    const text = await page.locator('[data-away="ff"]').innerText();
    assert.match(text, /Nobody was left on read/);
    assert.match(text, /answered/i); assert.match(text, /still needs? you/i);
    assert.match(text, /What it earned and cost/);
    assert.ok(!ENGINE_ID.test(text), `no engine ids in the report: ${(text.match(ENGINE_ID) || [])[0]}`);
    assert.ok(await page.locator('[data-away-group="answered"] .ui-away-item').count() >= 3, 'what the aides answered');
    assert.ok(await page.locator('[data-away-group="held"] .ui-away-item').count() >= 1, 'what was held');
    assert.equal(await page.locator('[data-away-group]').first().getAttribute('data-away-group'), 'held', 'what needs the player comes first');
    // a reply opens on a click
    const first = page.locator('[data-away-group="answered"] .ui-away-reply').first();
    assert.equal(await first.locator('.ui-away-sent').isVisible(), false);
    await first.locator('summary').click();
    assert.equal(await first.locator('.ui-away-sent').isVisible(), true);
    assert.match(await first.locator('.ui-away-sent').innerText(), /Sent in your name by .+, your (riding|Hill) staffer/);
    assert.ok((await first.locator('.ui-away-sent p').first().innerText()).split(/\s+/).length >= 20, 'the actual reply text');
    await overflow('the report, a reply open');
    // every held item has a button that opens it
    const held = page.locator('[data-away-group="held"] .ui-away-item');
    const nHeld = await held.count();
    assert.equal(await page.locator('[data-away-group="held"] [data-away-open]').count(), nHeld, 'each held item can be opened');
    const hrefs = await page.locator('[data-away-group="held"] [data-away-open]').evaluateAll((els) => els.map((e) => e.dataset.href || e.getAttribute('href')));
    assert.match(await page.locator('[data-away-group="held"]').innerText(), /Opening one starts the next week/, 'and the report says what the button will do');
    // from the wrap, opening a held item opens the next week first, then the item
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.phase), 'wrap');
    await page.locator('[data-away-group="held"] [data-away-open]').first().click();
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.phase === 'open');
    for (const h of new Set(hrefs)) {
      const sel = h.startsWith('#pm/slip/') ? '.ui-pm-slip' : h === '#intray' ? '.ui-intray' : h.startsWith('#board/') ? '#ui-main' : '.ui-office';
      await go(h, sel);
      assert.doesNotMatch(await page.locator('#ui-main').innerText(), /has gone|not on file|Something went wrong|The week is done|The turn is done/, `${h} opens something real`);
    }
    const slipHref = hrefs.find((h) => h.startsWith('#pm/slip/'));
    if (slipHref) { await go(slipHref, '.ui-pm-slip'); assert.match(await page.locator('.ui-pm-slip').innerText(), /A holding reply, sent in your name by/); assert.ok(await page.locator('[data-action="slip"][data-opt="R-call"]').count(), 'and the player can still call back'); }
    // the record shows the reply in place: the thread, marked as sent by the named aide
    const thr = await page.evaluate(() => Object.values(globalThis.__ALLPOL__.game.state.threads).find((x) => x.byAide)?.id || null);
    assert.ok(thr, 'an answered call left a record');
    await go(`#pm/${thr}`, '.ui-convo');
    await overflow('the thread');
    assert.match(await page.locator('.ap-chat-via').first().innerText(), /Sent in your name by .+, your (riding|Hill) staffer/);
    assert.match(await page.locator('.ui-convo').innerText(), /Answered in your name by/);
    // back at the desk: the panel is in My Office (collapsed), with the way to the last report
    await go('#office', '.ui-office details[data-aides]');
    await overflow('My Office');
    assert.equal(await page.locator('details[data-aides]').getAttribute('open'), null, 'collapsed: never in the way');
    await page.click('a[href="#office/away"]');
    await page.waitForSelector('[data-away="ff"]');
    await go('#office/aides', 'section[data-aides]');
    await overflow('the aides page');
    await page.click('[data-action="aide-reset"]');
    await page.waitForFunction(() => document.querySelector('[data-action="aide-mode"][data-cls="strangers"][data-mode="brief"]')?.getAttribute('aria-pressed') === 'true');
    // the in-tray shows the held things with the holding reply beside them
    await go('#intray', '.ui-intray');
    await overflow('the in-tray');
    if (await page.locator('.ui-heldnote').count()) { await page.locator('.ui-heldnote summary').first().click(); assert.match(await page.locator('.ui-heldnote .ui-away-sent').first().innerText(), /It still waits for your own answer/); }
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a normal turn: "Have my aide answer the routine ones" on the in-tray and on Messages; a letter can be answered three ways', async () => {
  const t = await begin({}, 1280);
  try {
    const { page, go, overflow, problems } = t;
    await page.evaluate(async () => { const g = globalThis.__ALLPOL__.game; while (g.week < 4) { await g.endWeek(); g.nextWeek(); } });
    // put a routine call, two letters and a constituent on the desk
    await page.evaluate(async () => {
      const g = globalThis.__ALLPOL__.game, s = g.state, p = s.player;
      const { writeLetter } = await import(new URL('engine/post.js', location.href));
      const { rngFor } = await import(new URL('engine/rng.js', location.href));
      s.inbox.slips = [{ id: 'S-ui-1', from: p.people.president, openerKind: 'riding', subject: 'News from the riding executive', text: 'The executive met on Tuesday night, and there were questions about when you will next be home.', week: s.week, options: ['R-call', 'R-ignore'], lapseWeek: s.week + 2, kind: 'opener' }];
      s.inbox.letters = [writeLetter(s, g.world, rngFor(s, 'ui-a'), { only: ['voter_view'], seq: 1 }), writeLetter(s, g.world, rngFor(s, 'ui-b'), { only: ['student'], seq: 2 }), writeLetter(s, g.world, rngFor(s, 'ui-c'), { only: ['scheme'], seq: 3 })];
      for (const k of ['riding', 'hill']) Object.assign(p.office.staff[k], { skill: 5, morale: 90 });
      globalThis.__ALLPOL__.version++;
    });
    await go('#pm', '.ui-pm');
    assert.equal(await page.locator('.ui-pm [data-action="aide-routine"]').count(), 1, 'the button is on Messages');
    assert.match(await page.locator('.ui-pm').innerText(), /3 letters waiting in the in-tray/);
    await go('#intray', '.ui-intray');
    await overflow('the in-tray');
    assert.equal(await page.locator('[data-letter]').count(), 3);
    assert.equal(await page.locator('.ui-intray [data-action="aide-routine"]').count(), 1, 'and on the in-tray');
    // one letter by hand: half an hour of the player's own time
    const first = page.locator('[data-letter]').first();
    assert.deepEqual(await first.locator('[data-action="letter"]').evaluateAll((els) => els.map((e) => e.dataset.opt)), ['L-self', 'L-aide', 'L-decline']);
    const free0 = await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.hours.cardHours || 0);
    await first.locator('[data-action="letter"][data-opt="L-self"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-letter]').length === 2);
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.hours.cardHours || 0), free0 + 0.5);
    // one declined politely
    await page.locator('[data-letter]').last().locator('[data-action="letter"][data-opt="L-decline"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-letter]').length === 1);
    // the rest to the aide
    await page.click('.ui-intray [data-action="aide-routine"]');
    await page.waitForSelector('[data-away="routine"]');
    await overflow('the in-tray, after');
    const text = await page.locator('[data-away="routine"]').innerText();
    assert.match(text, /Your aide answered the routine ones/);
    assert.match(text, /dealt with \d+ things? in your name/);
    assert.equal(await page.locator('[data-letter]').count(), 0, 'the letters are answered');
    assert.match(await page.locator('.ui-intray').innerText(), /Answered for you lately/);
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.inbox.slips.find((x) => x.id === 'S-ui-1').answered), 'aide');
    assert.equal(await page.evaluate(() => (globalThis.__ALLPOL__.game.state.player.hours.plan || []).length), 0, 'nothing was booked for the player');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a reporter\'s news clerk: the same panel, in the Gallery\'s own words', async () => {
  const t = await begin({ position: 'media', outlet: 'O-globe', ridingId: null, ridingDeferred: true }, 390);
  try {
    const { page, go, overflow, problems } = t;
    await go('#office/aides', 'section[data-aides]');
    await overflow('a reporter\'s aides page');
    const text = await page.locator('section[data-aides]').innerText();
    assert.match(text, /your news clerk/);
    assert.match(text, /Readers and viewers/); assert.match(text, /Sources/); assert.match(text, /Publicists and lobbyists/);
    assert.doesNotMatch(text, /Constituents|The party|riding staffer|Hill staffer|the Whip|Never speak to the press/i);
    assert.match(text, /my editor/i);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
