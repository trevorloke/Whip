// "Your photograph" in the builder: the contact sheet of the player's prints (assets/portraits/index.json, set `player`),
// filtered by how the player is styled and the age they are, stored as state.player.look = {v: 2, portrait: id}.
// Run: node --test tests/ui/photograph.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed: the tests are skipped */ }
const opts = { skip: chromium ? false : 'Playwright is not installed' };

async function open(viewport, { off = false } = {}) {
  const srv = await serve(0), browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  if (off) await page.route('**/assets/portraits/index.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"v":1,"enabled":false,"portraits":{}}' }));
  await page.goto(`${srv.url}?gm=desk&seed=11`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; location.hash = '#new/full/1'; });
  await page.waitForSelector('.ui-life');
  return { page, problems, close: async () => { await browser.close(); await srv.close(); } };
}

test('the contact sheet shows only the prints that match; the pick is on the card, starts the game and survives a reload', opts, async () => {
  const t = await open({ width: 390, height: 844 }), { page } = t;
  try {
    await page.click('[data-field="position"][data-value="mp"]');
    await page.waitForSelector('.pr-contact-print');
    const lib = await page.evaluate(async () => (await (await fetch(new URL('assets/portraits/index.json', location.href))).json()).portraits);
    const ids = () => page.locator('.pr-contact-print').evaluateAll((l) => l.map((x) => x.dataset.value));
    for (const id of await ids()) assert.deepEqual([lib[id].set, lib[id].presents, lib[id].age_band], ['player', 'woman', '40 to 49'], id);
    // another title has another sheet
    await page.click('[data-field="styled"][data-value="mr"]');
    await page.waitForFunction(() => /^player-m/.test(document.querySelector('.pr-contact-print')?.dataset.value || ''));
    await page.click('[data-field="styled"][data-value="ms"]');
    await page.waitForFunction(() => /^player-w/.test(document.querySelector('.pr-contact-print')?.dataset.value || ''));
    // every print says in words what tells it from the next, and never a word about skin
    for (const l of await page.locator('.pr-contact-print').evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')))) { assert.match(l, /^Print \d: A woman with /); assert.doesNotMatch(l, /skin|complexion|black|white|brown skin/i); }
    const id = (await ids())[1];
    await page.locator('.pr-contact-print').nth(1).focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector(`.pr-contact-print[aria-pressed="true"][data-value="${id}"]`);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.field), 'photo', 'focus stays on the print');
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector(`.ui-poster .pr-namecard-print img[data-print="${id}"]`);
    assert.equal(await page.evaluate(() => { const b = document.querySelector('.ui-bio-edit'); return b.scrollHeight - b.clientHeight <= 1; }), true, 'the biography is shown whole');
    assert.equal(await page.evaluate(() => { const b = document.querySelector('[data-field="slogan"]'); return b.scrollWidth <= b.clientWidth; }), true, 'and so is the slogan');
    await page.click('[data-action="take-oath"]');
    await page.waitForSelector('#ui-main .ot-paper');
    assert.deepEqual(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.look), { v: 2, portrait: id });
    await page.reload();
    await page.waitForFunction(() => globalThis.__ALLPOL__?.game?.state?.player?.look?.v === 2);
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.look.portrait), id);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('with the library off the question is not there, and the game still starts', opts, async () => {
  const t = await open({ width: 1280, height: 800 }, { off: true }), { page } = t;
  try {
    await page.click('[data-field="position"][data-value="mp"]');
    await page.waitForTimeout(600);
    assert.equal(await page.locator('.pr-contact, .pr-namecard-print').count(), 0);
    assert.doesNotMatch(await page.locator('#ui-main').innerText(), /your photograph/i);
    await page.click('[data-action="take-oath"]');
    await page.waitForSelector('#ui-main .ot-paper');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});
