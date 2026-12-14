// Batch 8: a staff for every position. A mayor's staff page shows the city clerk and the executive assistant (name,
// skill, morale, focus), sets a focus and replaces the clerk; a mayor's press release is read by both before it goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function begin(extra, width = 390) {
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
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  return { page, go, overflow, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}

test('a mayor\'s staff: the clerk and the assistant shown, a focus set, the clerk replaced, and a release read by both', async () => {
  const t = await begin({ position: 'mayor', ridingId: null, ridingDeferred: true, presentPlace: 'Peterborough' });
  try {
    const { page, go, overflow, problems } = t;
    await go('#office', '.ui-office');
    assert.match(await page.locator('[data-crew]').innerText(), /City clerk[\s\S]*Executive assistant/);
    await go('#office/staff', '[data-staff-page="mayor"]');
    await overflow('a mayor\'s staff page');
    const clerk = page.locator('[data-staff-role="aide"]');
    const before = await clerk.locator('[data-staff-name] b').innerText();
    assert.match(await clerk.innerText(), /City clerk[\s\S]*skill \d\/5[\s\S]*Morale \d+/);
    assert.ok(await page.$('[data-staff-role="second"] [data-staff-name]'), 'a second person: the executive assistant');
    // set a focus
    await clerk.locator('[data-action="staff-focus"]:not(.is-on)').first().click();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('[data-staff-role="aide"] [data-action="staff-focus"].is-on').count(), 1);
    // replace the clerk
    await page.click('[data-staff-role="aide"] [data-action="staff-open"]');
    await page.waitForSelector('[data-staff-role="aide"] [data-action="staff-hire"]');
    const next = (await page.locator('[data-staff-role="aide"] li b').first().innerText()).trim();
    await page.locator('[data-staff-role="aide"] [data-action="staff-hire"]').first().click();
    await page.waitForTimeout(250);
    const after = await page.locator('[data-staff-role="aide"] [data-staff-name] b').innerText();
    assert.equal(after, next, 'the new clerk is in the job');
    assert.notEqual(after, before);
    // a release goes past both before it is published
    await go('#compose/releases/press_release', 'form.ui-composer');
    await page.fill('[data-comp="title"]', 'Mayor calls for action');
    await page.fill('[data-comp="text"]', 'The mayor will always fight for everyone in this town and the province must help. '.repeat(4));
    await page.click('[data-action="comp-submit"]');
    await page.waitForSelector('.ui-staffread');
    const notes = await page.locator('.ui-staffread').innerText();
    assert.match(notes, /City clerk/); assert.match(notes, /Executive assistant/);
    assert.ok(notes.includes(after), 'the new clerk read it');
    assert.match(notes, /by-law|Peterborough|absolute/i, 'the notes are a mayor\'s');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a senator\'s Red Chamber: the committee sits, the letters are answered, the hours are counted; a mayor\'s election page', async () => {
  const t = await begin({ position: 'senator', ridingId: null, ridingDeferred: true });
  try {
    const { page, go, overflow, problems } = t;
    await go('#senate', '[data-senate]');
    await overflow('the Red Chamber');
    const txt = await page.locator('[data-senate]').innerText();
    assert.match(txt, /Standing Committee on/); assert.match(txt, /Leader of the Government in the Senate/); assert.match(txt, /Letters from/);
    await page.click('[data-action="senate-com"]');
    await page.waitForTimeout(250);
    assert.match(await page.locator('[data-senate-committee]').innerText(), /1 of 3 hearings|met this week/);
    await page.click('[data-action="senate-letters"]');
    await page.waitForTimeout(250);
    assert.match(await page.locator('[data-senate]').innerText(), /6 h of Senate work this week/);
    await go('#live', '.ui-live');
    assert.ok(await page.$('a[href="#senate"]'), 'the chamber is on the list');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
  const m = await begin({ position: 'mayor', ridingId: null, ridingDeferred: true });
  try {
    const { go, overflow, problems, page } = m;
    await go('#civic', '[data-civic]');
    await overflow('a mayor\'s election page');
    assert.match(await page.locator('[data-civic]').innerText(), /municipal election/);
    await go('#office', '.ui-office');
    assert.ok(await page.$('[data-files="mayor"] [data-council]'), 'the council on the office page');
    assert.deepEqual(problems, []);
  } finally { await m.close(); }
});
