// The second gap batch in the browser (owner feedback 7 Dec): a lobbyist's book and the influence ledger, the editor's
// notes and the notebook in a reporter's composer, no riding at all for a player who put it off, and the obituary page
// with the way back and the way on. Phone width; no console errors; no horizontal scroll.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function begin(extra) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.setDefaultTimeout(20000);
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

test('a lobbyist: clients on the books, an approach to a named person, and the ledger shows it; no riding means no riding', async () => {
  const t = await begin({ position: 'lobbyist', ridingId: null, ridingDeferred: true });
  try {
    const { page, go, overflow, problems } = t;
    await go('#office', '.ui-lobbybook');
    await overflow('lobbyist office');
    let html = await page.locator('.ui-office').innerHTML();
    assert.match(html, /Your clients/); assert.match(html, /Take it to/);
    assert.match(html, /Ministers&#39; staff|Ministers' staff/, 'the targets include ministers\' staff');
    assert.match(html, /No riding chosen: nothing accrues at home/, 'the riding bar says there is no riding');
    assert.doesNotMatch(html, /Ottawa is home base/);
    await page.click('[data-action="lobby-go"][data-pitch="brief"]');
    await page.waitForFunction(() => /Influence ledger/.test(document.querySelector('.ui-office')?.innerHTML || ''));
    html = await page.locator('.ui-office').innerHTML();
    assert.match(html, /you went to/, 'the approach is in the ledger');
    assert.match(html, /they (agreed|heard you out|refused)/);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a reporter: the notebook in the composer, and the editor reads the story before it runs', async () => {
  const t = await begin({ position: 'media', outlet: 'O-globe', ridingId: null, ridingDeferred: true });
  try {
    const { page, go, overflow, problems } = t;
    await go('#compose/columns/news_story', 'form.ui-composer');
    await overflow('story composer');
    assert.match(await page.locator('form.ui-composer').innerHTML(), /Your notebook is empty/);
    await page.fill('[data-comp="title"]', 'The government and the price of oil');
    await page.fill('[data-comp="text"]', 'I think it is obvious the government has no plan. '.repeat(12));
    await page.click('[data-action="comp-submit"]');
    await page.waitForSelector('.ui-staffread');
    const notes = await page.locator('.ui-staffread').innerHTML();
    assert.match(notes, /Your editor/); assert.match(notes, /The desk/);
    assert.match(notes, /opinion|Nobody is quoted/, 'the editor\'s notes are about this story');
    assert.match(notes, /file it as it stands/);
    await go('#office', '.ui-office');
    assert.match(await page.locator('.ui-office').innerHTML(), /reads every story and column before it runs/);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('the end of a character: the obituary page, a way back, and on to a new character', async () => {
  const t = await begin({});
  try {
    const { page, go, overflow, problems } = t;
    await go('#title', '[data-action="home-leave"]');
    await page.click('[data-action="home-leave"]');
    await page.click('[data-action="game-successor"][data-mode="death"]');
    await page.waitForSelector('.ui-obit');
    await overflow('obituary');
    const html = await page.locator('.ui-obit').innerHTML();
    assert.match(html, /dead at \d+/); assert.match(html, /Obituary/); assert.match(html, /The record/); assert.match(html, /Who picks up the story\?/);
    assert.ok((html.match(/<p/g) || []).length >= 8, 'a full obituary');
    // the obituary's picture is the name object (the player holds no print while the library is off): nobody is
    // drawn, no frame stands empty, and the name is not set a second time under it
    const face = await page.evaluate(() => { const f = document.querySelector('.ui-obit-face'); const name = f?.querySelector('.ap-seat-name')?.textContent || ''; return f ? { card: !!f.querySelector('.ap-face.ap-named .ap-seat'), drawn: !!f.querySelector('svg, .ap-face-img'), img: !!f.querySelector('img'), twice: name ? f.innerText.split(name).length - 1 : 0 } : null; });
    assert.deepEqual(face, { card: true, drawn: false, img: false, twice: 1 });
    await page.click('[data-action="ending-cancel"]');
    await page.waitForFunction(() => location.hash.startsWith('#office'));
    await go('#title', '[data-action="home-leave"]');
    await page.click('[data-action="home-leave"]');
    await page.click('[data-action="game-successor"][data-mode="retire"]');
    await page.waitForSelector('.ui-obit.is-retired');
    assert.match(await page.locator('.ui-obit').innerHTML(), /leaves public life/);
    await page.click('[data-action="death-successor"]');
    await page.waitForFunction(() => location.hash.startsWith('#new'));
    // the builder really opens (the obituary is gone), at this width and at desktop width, and Home leads out too
    await page.waitForSelector('.ui-create-head');
    assert.equal(await page.locator('.ui-obit').count(), 0, 'the obituary is no longer drawn over the builder');
    await page.setViewportSize({ width: 1280, height: 900 });
    await go('#end', '.ui-obit');
    await go('#title', '.ui-title');
    assert.equal(await page.locator('.ui-obit').count(), 0, 'Home is the title page, not the obituary');
    await go('#zero', '.ui-create-head');
    await page.setViewportSize({ width: 390, height: 844 });
    await go('#end', '.ui-obit');
    await page.click('[data-action="death-successor"]');
    await page.waitForSelector('.ui-create-head');
    // a new character is chosen and takes up the same world
    const before = await page.evaluate(() => ({ week: globalThis.__ALLPOL__.game.state.week, name: globalThis.__ALLPOL__.game.state.player.name }));
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, name: 'Marguerite Lachance', position: 'organiser', ridingId: null, ridingDeferred: true }; });
    await go('#new/full/5', '[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-arrive-'), null, { timeout: 15000 });
    // the successor lands on a dated arrival of their own; the first character's oath is still on file, under their name
    await page.waitForSelector('.ui-post');
    const arrive = await page.evaluate(async () => {
      const { at } = await import(new URL('ui/core.js', location.href));
      const s = globalThis.__ALLPOL__.game.state;
      return { html: [...document.querySelectorAll('.ui-post')].map((x) => x.outerHTML).join(' '), expect: at(s.week, 0, '10:30'), id: s.player.id };
    });
    assert.ok(arrive.html.includes(arrive.expect), `the arrival is dated this week (${arrive.expect})`);
    assert.match(arrive.html, /Marguerite Lachance/);
    assert.match(arrive.html, /What does not carry over/);
    assert.match(arrive.html, /Plan the turn/);
    await go('#thread/cl-oath', '.ui-post');
    const oath = (await page.locator('.ui-post').allTextContents()).join(' ');
    assert.ok(oath.includes(before.name), 'the old oath still names the first character');
    assert.doesNotMatch(oath, /Marguerite Lachance/);
    await go('#office', '.ui-office');
    const after = await page.evaluate(() => ({ week: globalThis.__ALLPOL__.game.state.week, name: globalThis.__ALLPOL__.game.state.player.name, ending: globalThis.__ALLPOL__.game.state.ending || null, legacy: (globalThis.__ALLPOL__.game.state.circle?.legacy || []).map((x) => x.name) }));
    assert.equal(after.name, 'Marguerite Lachance'); assert.equal(after.ending, null); assert.ok(after.week >= before.week && after.week <= before.week + 2, 'the same world goes on');
    assert.ok(after.legacy.includes(before.name), 'the old character is part of the world\'s past');
    await page.waitForSelector('.ui-office');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
