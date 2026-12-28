// Starting a game, saving it and handing it on (owner bug 7 Dec: "Creation errors" on start; the Home menu): the
// builder never offers a start the engine refuses, an MP never turns into a candidate unasked, saves are listed and
// kept, the Home menu holds save, export, restart and kill-off, and a successor follows the live world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function open({ width = 390, query = 'gm=desk&seed=31' } = {}) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
  await page.goto(`${srv.url}?${query}`);
  await page.waitForSelector('.ui-title');
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(120); };
  return { srv, page, ctx, go, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}
/** The quick path through the first question. */
async function who(page, { name = 'Morag Sinclair', position, party, prov, town = null }) {
  await page.fill('input[data-field="name"]', name); await page.press('input[data-field="name"]', 'Tab');
  await page.click(`[data-field="position"][data-value="${position}"]`);
  if (party) await page.click(`[data-field="party"][data-value="${party}"]`);
  await page.click(`[data-field="homeProv"][data-value="${prov}"]`);
  if (town) await page.click(`[data-field="hometown"][data-value="${town}"]`); else await page.locator('[data-field="hometown"]').first().click();
}
const started = (page) => page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });

test('a Social Credit candidate with "Surprise me" on the riding always starts (30 runs)', async () => {
  const t = await open();
  try {
    const { page, go, problems } = t;
    for (let i = 0; i < 30; i++) {
      await page.evaluate(() => { globalThis.__ALLPOL__.creation = null; globalThis.__ALLPOL__.game = null; location.hash = '#title'; });
      await go('#new', '.ui-life');
      await who(page, { position: 'candidate', party: 'SC', prov: ['QC', 'QC', 'AB', 'BC', 'ON'][i % 5] });
      await page.click('[data-action="surprise"][data-field="riding"]');
      await page.waitForTimeout(80);
      assert.equal(await page.locator('.ui-life-need').count(), 0, `run ${i}: nothing left to fix`);
      const rid = await page.evaluate(() => globalThis.__ALLPOL__.creation.ridingId);
      assert.ok(rid, `run ${i}: a riding was chosen`);
      await page.click('[data-action="take-oath"]');
      await started(page);
      assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.position), 'candidate');
    }
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('an MP who picks a locked seat sees it is a contest, starts as a candidate, and the toast says so in the card\'s words', async () => {
  const t = await open();
  try {
    const { page, go, problems } = t;
    await go('#new', '.ui-life');
    await who(page, { position: 'mp', party: 'PC', prov: 'AB', town: 'Edmonton' });
    await page.waitForSelector('.ui-rlist');
    const txt = await page.locator('.ui-rlist').innerText();
    assert.match(txt, /Contest the nomination: you start as a candidate/);
    const own = await page.locator('.ui-rlist li').allInnerTexts();
    const g = own.findIndex((x) => /Contest the nomination/.test(x));
    assert.ok(g > 0 && !/Yellowhead/.test(own.slice(0, g).join(' ')), 'the seats an MP can own come first; a minister\'s seat is in the contest group');
    await page.click('.ui-rlist li:has-text("Yellowhead") input');
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.creation.position), 'candidate');
    await page.click('[data-action="take-oath"]');
    await started(page);
    // the telegram strip follows the oath
    await page.waitForFunction(() => /Morag Sinclair begins: Candidate in Yellowhead/.test(document.getElementById('ui-toasts').innerText), null, { timeout: 8000 });
    // and a sitting mayor is styled by the office
    await page.evaluate(() => { globalThis.__ALLPOL__.creation = null; location.hash = '#title'; });
    await go('#new', '.ui-life');
    await who(page, { name: 'Ruth Halvorson', position: 'mayor', party: 'LIB', prov: 'SK', town: 'Regina' });
    await page.click('[data-action="riding-later"]');
    await go('#new/full/3', '[data-action="add-office"][data-current="1"]');
    await page.click('[data-action="add-office"][data-kind="mayor"][data-current="1"]');
    await page.waitForTimeout(150);
    await page.click('[data-action="take-oath"]');
    await started(page);
    await page.waitForFunction(() => /Ruth Halvorson begins: Mayor of Regina/.test(document.getElementById('ui-toasts').innerText), null, { timeout: 8000 });
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

/** A start from an archetype's choices (the quick way into a game for the tests that are about what comes after). */
async function quickStart(page, go, extra = {}) {
  await page.evaluate(async (x) => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, ...x }; }, extra);
  await go('#new/full/5', '[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await started(page);
}
const planRows = (page) => page.evaluate(() => globalThis.__ALLPOL__.game.state.player.hours.plan.length);

test('the Home menu: plan rows survive Home and Back and a reload; kill off, "Not yet", then New game is a fresh game', async () => {
  const t = await open();
  try {
    const { page, go, problems } = t;
    await quickStart(page, go, { name: 'Peg Hollis' });
    await go('#office', '.ui-office');
    await page.click('[data-action="plan-take"]');
    await page.waitForTimeout(150);
    const rows = await planRows(page);
    assert.ok(rows > 0, 'rows on the desk');
    // Home: one menu, with the way back
    await page.click('.ui-homebtn');
    await page.waitForSelector('.ui-homemenu');
    const menu = await page.locator('.ui-homemenu').innerText();
    for (const w of [/Back to the game: Peg Hollis/i, /Save/i, /Export/i, /Restart/i, /Retire or kill off and continue with a new character/i]) assert.match(menu, w);
    await page.click('.ui-homemenu a[href="#index"]');
    await page.waitForSelector('.ui-boards, .ui-forum, #ui-main');
    assert.equal(await planRows(page), rows, 'Back keeps the rows (no reload)');
    // the More menu has one Home entry
    await page.click('[data-action="more"]');
    assert.equal(await page.locator('#ui-more a[href="#title"]').count(), 1);
    // a reload continues with the rows (the desk was autosaved)
    await page.waitForTimeout(1200);
    await page.evaluate(() => { location.hash = '#title'; });
    await page.waitForSelector('.ui-homemenu');
    await page.reload(); await page.waitForSelector('[data-action="continue"]');
    await page.click('[data-action="continue"]');
    await page.waitForFunction(() => location.hash === '#index');
    assert.equal(await planRows(page), rows, 'Continue after a reload keeps them');
    // kill off, then think better of it
    await go('#title', '.ui-homemenu');
    await page.click('[data-action="home-leave"]');
    await page.click('[data-action="game-successor"][data-mode="death"]');
    await page.waitForSelector('.ui-obit');
    await page.click('[data-action="ending-cancel"]');
    await page.waitForFunction(() => location.hash.startsWith('#office'));
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.ending), null);
    // Home > New game: a fresh game, the old character alive in its own save, no legacy
    await go('#title', '.ui-homemenu');
    await page.click('[data-action="new-game"]');
    await page.waitForSelector('.ui-newgame-ask');
    assert.match(await page.locator('.ui-newgame-ask').innerText(), /Export it first/i);
    await page.click('[data-action="new-game-go"]');
    await page.waitForSelector('.ui-life');
    assert.doesNotMatch(await page.locator('.ui-create-head').innerText(), /takes up the story/);
    await who(page, { name: 'Ruth Halvorson', position: 'organiser', party: 'LIB', prov: 'NS' });
    await page.click('[data-action="riding-later"]');
    await page.click('[data-action="take-oath"]');
    await started(page);
    const now = await page.evaluate(() => { const s = globalThis.__ALLPOL__.game.state; return { name: s.player.name, legacy: (s.circle?.legacy || []).length, week: s.week }; });
    assert.deepEqual(now, { name: 'Ruth Halvorson', legacy: 0, week: 1 });
    await go('#title', '.ui-savelist');
    const list = await page.locator('.ui-savelist').innerText();
    assert.match(list, /Peg Hollis/); assert.match(list, /Ruth Halvorson/);
    await page.locator('.ui-savelist li', { hasText: 'Peg Hollis' }).locator('[data-action="title-load"]').click();
    await page.waitForFunction(() => location.hash === '#index');
    const old = await page.evaluate(() => { const s = globalThis.__ALLPOL__.game.state; return { name: s.player.name, ending: s.ending || null }; });
    assert.deepEqual(old, { name: 'Peg Hollis', ending: null }, 'the old character is alive');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('two characters: play one to week 5, start another from the title, both are listed and load', async () => {
  const t = await open({ query: 'gm=desk&seed=37' });
  try {
    const { page, go, problems } = t;
    await quickStart(page, go, { name: 'Peg Hollis' });
    await page.evaluate(async () => { const g = globalThis.__ALLPOL__.game; while (g.week < 5) { await g.endWeek(); g.nextWeek(); } await g.autosave(); });
    await go('#title', '.ui-homemenu');
    await page.click('[data-action="new-game"]');
    await page.click('[data-action="new-game-go"]');
    await page.waitForSelector('.ui-life');
    await who(page, { name: 'Ruth Halvorson', position: 'lobbyist', party: 'PC', prov: 'MB' });
    await page.click('[data-action="riding-later"]');
    await page.click('[data-action="take-oath"]');
    await started(page);
    await go('#title', '.ui-savelist');
    const items = await page.locator('.ui-savelist li').allInnerTexts();
    assert.equal(items.length, 2, items.join(' | '));
    assert.match(items[0], /Ruth Halvorson/, 'newest first'); assert.match(items[0], /Lobbyist/);
    assert.match(items[1], /Peg Hollis/); assert.match(items[1], /Member of Parliament/); assert.match(items[1], /1979/);
    for (const [name, week] of [['Peg Hollis', 5], ['Ruth Halvorson', 1]]) {
      await go('#title', '.ui-savelist');
      await page.locator('.ui-savelist li', { hasText: name }).locator('[data-action="title-load"]').click();
      await page.waitForFunction(() => location.hash === '#index').catch(async (e) => { throw new Error(`${e.message} at ${await page.evaluate(() => location.hash)}: ${await page.locator('#ui-toasts').innerText()}`); });
      const s = await page.evaluate(() => ({ name: globalThis.__ALLPOL__.game.state.player.name, week: globalThis.__ALLPOL__.game.state.week }));
      assert.equal(s.name, name); assert.ok(s.week >= week, `${name} at week ${s.week}`);
    }
    // a save can be deleted (not the open one)
    await go('#title', '.ui-savelist');
    await page.locator('.ui-savelist li', { hasText: 'Peg Hollis' }).locator('[data-action="title-delete"]').click();
    await page.waitForFunction(() => document.querySelectorAll('.ui-savelist li').length === 1);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('the chrome says nothing the owner banned: no DESK pill, no online status, no "alternate", no "You are one of them"', async () => {
  const t = await open();
  try {
    const { page, go, problems } = t;
    const banned = /\bDESK\b|offline|alternate|You are one of them/;
    assert.doesNotMatch(await page.locator('.ui-title').innerText(), banned, 'title');
    assert.match(await page.locator('.ui-title').innerText(), /join them in the House, the Gallery, the back rooms or back home/i);
    await go('#settings', '.ui-credits h2');
    await page.waitForFunction(() => !/Loading the credits/.test(document.querySelector('.ui-credits').textContent));
    assert.doesNotMatch(await page.locator('.ui-settings').innerText(), banned, 'settings before a game');
    await go('#title', '.ui-title');
    await quickStart(page, go);
    assert.doesNotMatch(await page.locator('.pr-plate').first().innerText(), banned, 'header');
    assert.equal(await page.locator('.ui-gm-pill').count(), 0);
    await go('#settings', '.ui-tone');
    const set = await page.locator('.ui-settings').innerText();
    assert.doesNotMatch(set, banned, 'settings in a game');
    assert.doesNotMatch(set, /Corruption|Deaths on screen|can die/i);
    await page.check('input[data-tone="satire"][value="savage"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.settings.content.satire === 'savage');
    await go('#title', '.ui-homemenu');
    assert.doesNotMatch(await page.locator('.ui-title').innerText(), banned, 'the Home menu');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a module that fails to load (the site was updated) shows the reload card, not a blank page', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await page.route('**/ui/screens/title.js', (r) => r.fulfill({ status: 404, contentType: 'text/plain', body: 'gone' }));
    await page.goto(`${srv.url}?gm=desk`);
    await page.waitForSelector('.ui-reload');
    assert.match(await page.locator('.ui-reload').innerText(), /AllPol was updated/);
    assert.equal(await page.locator('.ui-reload [data-reload]').count(), 1);
    // and with the file back, Reload opens the game
    await page.unroute('**/ui/screens/title.js');
    await page.click('.ui-reload [data-reload]');
    await page.waitForSelector('.ui-title');
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
});

test('a new character starts from a blank builder: after a restart nothing of the last one is left (filters, tabs, searches)', async () => {
  const t = await open();
  try {
    const { page, go, problems } = t;
    await go('#new', '.ui-life');
    await who(page, { name: 'Peg Hollis', position: 'media', prov: 'QC' }).catch(() => {});
    await page.fill('input[data-action="outlet-q"]', 'Devoir'); await page.waitForTimeout(400);
    await page.locator('[data-field="outlet"]').first().click();
    await page.click('[data-field="homeProv"][data-value="QC"]');
    await page.locator('[data-field="hometown"]').first().click();
    await page.click('[data-action="riding-later"]');
    await page.click('[data-action="story-tab"][data-tab="kit"]');
    await page.click('[data-action="take-oath"]');
    await started(page);
    await go('#title', '.ui-homemenu');
    await page.click('.ui-homemenu [data-action="new-game"]');
    await page.click('[data-action="new-game-go"]');
    await page.waitForSelector('.ui-life');
    assert.equal(await page.inputValue('input[data-field="name"]'), '');
    assert.equal(await page.locator('.ui-card.is-on, .ui-pill.is-on, .ui-party.is-on').count(), 0, 'nothing chosen');
    assert.equal(await page.locator('.pr-coversheet').count(), 1, 'a blank personnel file until there is a name'); assert.doesNotMatch(await page.locator('.pr-coversheet').innerText(), /Hollis|Devoir/);
    await page.click('[data-field="position"][data-value="media"]');
    assert.equal(await page.inputValue('input[data-action="outlet-q"]'), '', 'the outlet search is empty');
    await page.fill('input[data-field="name"]', 'Morag Sinclair'); await page.press('input[data-field="name"]', 'Tab');
    await page.waitForSelector('[data-action="story-tab"]');
    assert.equal(await page.locator('[data-action="story-tab"][data-tab="life"].is-on').count(), 1, 'the story opens on the life');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('Surprise me on the riding: a Windsor home gives a Windsor seat; a senator is asked for a province, not a riding', async () => {
  const t = await open();
  try {
    const { page, go, problems } = t;
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => { globalThis.__ALLPOL__.creation = null; location.hash = '#title'; });
      await go('#new', '.ui-life');
      await page.fill('input[data-field="name"]', 'Morag Sinclair'); await page.press('input[data-field="name"]', 'Tab');
      await page.click('[data-field="position"][data-value="candidate"]');
      await page.click('[data-field="party"][data-value="PC"]');
      await page.click('[data-field="homeProv"][data-value="ON"]');
      await page.fill('input[data-field="hometown"]', 'Windsor'); await page.press('input[data-field="hometown"]', 'Tab');
      await page.waitForSelector('.ui-rlist');
      await page.click('[data-action="surprise"][data-field="riding"]');
      await page.waitForTimeout(100);
      const name = await page.evaluate(() => globalThis.__ALLPOL__.world.ridingById[globalThis.__ALLPOL__.creation.ridingId]?.name);
      assert.match(name || '', /Windsor/, `run ${i}: ${name}`);
    }
    // a senator: a province, no riding question; the office never asks for one
    await page.evaluate(() => { globalThis.__ALLPOL__.creation = null; location.hash = '#title'; });
    await go('#new', '.ui-life');
    await who(page, { name: 'Ruth Halvorson', position: 'senator', party: 'LIB', prov: 'SK' });
    await page.waitForSelector('[data-field="division"]');
    assert.equal(await page.locator('.ui-rlist, [data-action="riding-later"]').count(), 0, 'no riding question');
    await page.click('[data-field="division"][data-value="SK"]');
    await page.click('[data-action="take-oath"]');
    await started(page);
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.division), 'SK');
    await go('#office', '.ui-office');
    assert.doesNotMatch(await page.locator('.ui-office').innerText(), /Choose your riding/i);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
