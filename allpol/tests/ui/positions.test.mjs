// Positions outside the House (owner feedback 7 Dec): a Gallery reporter with the press badge, a desk of her own and no
// MP-only rooms; a mayor who put off choosing a riding, does a mayor's work and then settles on a riding.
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

test('a Gallery reporter: press badge, a desk, events to cover, interviews, no MP-only things', async () => {
  const outlet = 'O-globe';
  const t = await begin({ position: 'media', outlet, ridingId: null, ridingDeferred: true });
  try {
    const { page, go, overflow, problems } = t;
    await go('#office', '.ui-office');
    await overflow('media office');
    const html = await page.locator('.ui-office').innerHTML();
    assert.match(html, /ap-press/, 'press badge on the desk');
    // lobbyists do come to a reporter (owner feedback 7 Dec), but as sources with something to show, never as to a member
    assert.doesNotMatch(html, /The constituency office|Constituents at the door|a promise you must keep|S\.O\. 43|A word in caucus/);
    assert.match(html, /A news story/);
    await page.click('[data-action="cover"]:not([disabled])');
    await page.waitForSelector('[data-action="cover"][disabled]');
    await page.fill('[data-int-topic]', 'the budget');
    await page.click('[data-action="interview"]');
    await page.waitForFunction(() => location.hash.startsWith('#pm/'), null, { timeout: 10000 }).catch(() => {});
    if ((await page.evaluate(() => location.hash)).startsWith('#pm/')) {
      await page.waitForSelector('.ui-replies [data-action="pm-option"]');
      await page.click('.ui-replies [data-action="pm-option"]');
      assert.match(await page.inputValue('[data-pm-text]'), /on the record/i);
      await overflow('interview');
    }
    await go('#compose/columns/news_story', 'form.ui-composer');
    await overflow('story composer');
    // the reporter's own ladder (careers batch 6): no column until the editor gives you one; then a rival calls
    assert.doesNotMatch(html, /Your column/, 'no column for a new reporter');
    await go('#career', '.ui-ladder');
    assert.match(await page.locator('.ui-ladder').innerText(), /Gallery reporter \(you are here\)[\s\S]*Columnist/);
    assert.match(await page.locator('.ui-door').innerText(), /Columnist/);
    assert.match(await page.locator('.ui-bars').innerText(), /Editor[\s\S]*Readers/i);
    await page.evaluate(() => { const s = globalThis.__ALLPOL__.game.state; s.player.ladder = { position: 'media', rung: 'columnist', since: s.week, history: [], terms: 0 }; s.player.offers = [{ id: 'offer_x', outlet: 'O-star', outletName: 'The Toronto Star', rung: 'bureau_chief', rungLabel: 'Ottawa bureau chief', week: s.week, expires: s.week + 4, status: 'open' }]; });
    await go('#office', '.ui-office');
    assert.match(await page.locator('.ui-office').innerHTML(), /Your column/, 'a columnist has the column');
    await go('#career', '.ui-offers');
    await overflow('career with an offer');
    await page.click('[data-action="offer"][data-how="accept"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.player.outlet === 'O-star');
    await page.waitForSelector('.ui-ladder');
    assert.match(await page.locator('.ui-ladder').innerText(), /Ottawa bureau chief \(you are here\)/);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a mayor puts off the riding, does a mayor\'s work, then chooses a riding', async () => {
  const t = await begin({ position: 'mayor', ridingId: null, ridingDeferred: true });
  try {
    const { page, go, overflow, problems } = t;
    await go('#office', '.ui-office');
    await overflow('mayor office');
    const html = await page.locator('.ui-office').innerHTML();
    assert.match(html, /Choose your riding/);
    assert.match(html, /Chair council/);
    assert.doesNotMatch(html, /The constituency office/);
    await page.click('[data-action="work"]:not([disabled])');
    await page.waitForSelector('[data-action="work"][disabled]');
    await page.click('[data-action="appear"]:not([disabled])');
    await page.waitForSelector('[data-action="appear"][disabled]');
    // the builder's picker: search across provinces, a preview of the consequence, then the button
    assert.equal(await page.locator('[data-action="riding-choose"][disabled]').count(), 1, 'nothing chosen yet');
    await page.fill('input[data-rp-q]', 'Peterborough');
    await page.waitForSelector('input[data-action="rp-pick"][value]');
    await page.waitForFunction(() => document.querySelectorAll('input[data-action="rp-pick"]').length <= 3);
    await page.click('input[data-action="rp-pick"]');
    await page.waitForSelector('[data-rp-preview]');
    assert.match(await page.locator('[data-rp-preview]').innerText(), /Peterborough.*home riding/);
    await page.click('[data-action="riding-choose"]');
    await page.waitForFunction(() => !document.querySelector('[data-action="riding-choose"]'));
    const pl = await page.evaluate(() => { const p = globalThis.__ALLPOL__.game.state.player; return { d: p.ridingDeferred, name: globalThis.__ALLPOL__.game.world.ridingById[p.ridingId]?.name }; });
    assert.equal(pl.d, false); assert.match(pl.name, /Peterborough/);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a Social Credit candidate chooses a riding later: a seat the party protects cannot be clicked; another shows the contest', async () => {
  const t = await begin({ position: 'candidate', party: 'SC', ridingId: null, ridingDeferred: true });
  try {
    const { page, go, problems } = t;
    await go('#office', '.ui-office');
    const seats = await page.evaluate(() => { const g = globalThis.__ALLPOL__.game; const all = Object.values(g.ridingChoices()).flat(); return { shut: all.find((r) => r.closed)?.name, open: all.find((r) => !r.closed && r.holderParty === 'LIB')?.name }; });
    assert.ok(seats.shut && seats.open, JSON.stringify(seats));
    await page.fill('input[data-rp-q]', seats.shut);
    await page.waitForFunction((n) => [...document.querySelectorAll('.ui-rpick li')].some((li) => li.innerText.includes(n)) && document.querySelectorAll('input[data-action="rp-pick"]').length < 5, seats.shut);
    const li = page.locator('.ui-rpick li', { hasText: seats.shut }).first();
    assert.equal(await li.locator('input[disabled]').count(), 1, 'the protected seat is disabled');
    assert.match(await li.innerText(), /protect/);
    await page.fill('input[data-rp-q]', seats.open);
    await page.waitForFunction((n) => [...document.querySelectorAll('.ui-rpick li')].some((x) => x.innerText.includes(n) && x.querySelector('input:not([disabled])')), seats.open);
    await page.locator('.ui-rpick li', { hasText: seats.open }).first().locator('input').click();
    await page.waitForSelector('[data-rp-preview]');
    assert.match(await page.locator('[data-rp-preview]').innerText(), /You will run as the Social Credit candidate against .+ \(Liberal\)/);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a labour leader changes careers from the Career page: the cost is shown, the person is kept', async () => {
  const t = await begin({ position: 'union', ridingId: null, ridingDeferred: true });
  try {
    const { page, go, overflow, problems } = t;
    await go('#career', '.ui-change');
    await page.click('.ui-change summary');
    assert.match(await page.locator('.ui-change').innerText(), /leaving costs something[\s\S]*members elected you/i);
    await overflow('change careers');
    const name = await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.name);
    await page.selectOption('[data-change-to]', 'lobbyist');
    await page.click('[data-action="change-career"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.player.position === 'lobbyist');
    await page.waitForSelector('.ui-ladder');
    assert.match(await page.locator('.ui-ladder').innerText(), /Associate at the firm \(you are here\)/);
    assert.match(await page.locator('.ui-bars').innerText(), /Clients/i);
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.name), name);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
