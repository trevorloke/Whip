// Careers batch 6 in the browser: a minister answers a question in Question Period, the cabinet page shows the
// department and its bills, and a Prime Minister who is the player builds the cabinet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function begin(arch = 'pc_peterborough_teacher') {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.goto(`${srv.url}?gm=desk&seed=11`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async (id) => {
    const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === id);
    globalThis.__ALLPOL__.creation = { ...a.choices };
  }, arch);
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  const until = (cond) => page.evaluate(async (src) => { const G = globalThis.__ALLPOL__.game; const f = new Function('G', `return (${src})(G)`); for (let i = 0; i < 60 && !f(G); i++) { await G.holdWeek(); G.nextWeek(); } return f(G); }, cond.toString());
  return { page, go, overflow, until, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}

test('a minister answers a question in Question Period, and the cabinet page shows the department', async () => {
  const t = await begin();
  try {
    const { page, go, overflow, until, problems } = t;
    await page.evaluate(() => { const p = globalThis.__ALLPOL__.game.state.player; p.minister = { title: 'Minister of Finance', portfolio: 'Minister of Finance', department: 'Finance', since: 1, tier: 3, party: p.party }; p.posts.push({ post: 'minister', detail: 'Minister of Finance', since: 1, tier: 3 }); });
    assert.ok(await until((G) => G.live('qp').sitting && G.state.player.minister), 'a sitting week, still a minister');
    await go('#qp', '.ui-qp');
    for (let i = 0; i < 14 && !(await page.$('#qp-turn')); i++) await page.click('[data-action="live-next"]');
    assert.ok(await page.$('#qp-turn'), 'the question for the minister comes');
    assert.match(await page.locator('#qp-turn').innerText(), /Minister of Finance/, 'it is put to the player as minister');
    assert.match(await page.locator('#qp-turn').innerText(), /How do you answer\?/);
    await page.click('#qp-turn [data-action="qp-act"]');
    await page.waitForSelector('.ui-live-result');
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.log.some((x) => x.type === 'qp_live')), true);
    await overflow('qp as minister');
    await go('#cabinet', '.ui-cabinet');
    assert.match(await page.locator('.ui-cabinet h1').innerText(), /Minister of Finance/);
    assert.ok(await page.$('a[href="#board/department"]') && await page.$('a[href="#compose/cabinet/cabinet_memo"]'));
    assert.match(await page.locator('.ui-cab-table').innerText(), /\(you\)/);
    await overflow('cabinet');
    await go('#board/department', '.ui-board, .ui-forum, main');
    assert.doesNotMatch(await page.locator('body').innerText(), /locked|need to be/i);
    await go('#career', '.ui-career');
    assert.ok(await page.$('.ui-cab-link a[href="#cabinet"]'));
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a Prime Minister who is the player builds the cabinet', async () => {
  const t = await begin();
  try {
    const { page, go, overflow, problems } = t;
    await page.evaluate(() => { const s = globalThis.__ALLPOL__.game.state; s.parties[s.player.party].leaderId = s.player.id; s.government.pm = s.player.id; });
    await go('#cabinet', '.ui-cab-builder');
    await overflow('builder');
    const id = await page.evaluate(() => document.querySelector('[data-cab-pick="0"] option:nth-child(3)').value);
    await page.selectOption('[data-cab-pick="0"]', id);
    await page.click('[data-action="cab-appoint"][data-i="0"]');
    await page.waitForFunction(() => /your choice/.test(document.querySelector('.ui-cab-builder')?.textContent || ''));
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test("an opposition leader's office: critics, the opposition day, caucus in the chair, the tour", async () => {
  const t = await begin('lib_toronto_organizer');
  try {
    const { page, go, overflow, problems } = t;
    await page.evaluate(() => { const s = globalThis.__ALLPOL__.game.state; s.parties[s.player.party].leaderId = s.player.id; });
    await go('#career', '.ui-leader-link');
    await go('#leader', '.ui-critics');
    await overflow('leader');
    assert.ok((await page.locator('.ui-critics li').count()) >= 12, 'a critic for every file');
    assert.doesNotMatch(await page.locator('.ui-critics').innerText(), /vacant/);
    const id = await page.evaluate(() => document.querySelector('[data-critic-pick="0"] option:nth-child(2)').value);
    await page.selectOption('[data-critic-pick="0"]', id);
    await page.click('[data-action="leader-critic"][data-i="0"]');
    await page.click('[data-action="leader-oppday"]');
    await page.waitForFunction(() => /Your pick/.test(document.querySelector('.ui-leader')?.textContent || ''));
    await page.click('[data-action="leader-chair"][data-tone="listen"]');
    await page.waitForFunction(() => /You chaired caucus this week/.test(document.querySelector('.ui-leader')?.textContent || ''));
    assert.ok(await page.$('.ui-nc'), 'the non-confidence door is shown');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
