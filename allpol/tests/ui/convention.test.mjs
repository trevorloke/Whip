// Policy conventions on screen (owner, 7 Dec): the calendar, the bid, the resolutions book and the three days, at
// phone and desktop widths. Every button acts or says why; nothing overflows; no engine ids reach the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function begin(width, archetype = 'ndp_steelworker_soo') {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.goto(`${srv.url}?gm=desk&seed=11`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async (id) => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === id); globalThis.__ALLPOL__.creation = { ...a.choices }; }, archetype);
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(120); };
  const reload = async (id) => { await go('#index', '#ui-main'); await go(`#convention/${id}`, '.ui-cv'); };
  const check = async (where) => {
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`);
    const text = await page.evaluate(() => document.querySelector('#ui-main').innerText);
    const bad = text.match(/\bcv_[A-Z]+_\d+\b|\bundefined\b|\bNaN\b|\[object Object\]|\bstjohns\b|\btroisrivieres\b|\bthunderbay\b|\bev_[a-z]+\b|\b[ct]_[a-z]+\b|\bnpc_[a-z_]+\b/);
    if (bad) problems.push(`an engine id or a hole in the text at ${where}: "${bad[0]}"`);
  };
  const until = (cond) => page.evaluate(async (src) => { const G = globalThis.__ALLPOL__.game; const f = new Function('G', `return (${src})(G)`); for (let i = 0; i < 90 && !f(G); i++) { await G.holdWeek(); G.nextWeek(); } return f(G); }, cond.toString());
  const tap = async (sel) => { await page.click(sel); await page.waitForTimeout(160); };
  return { page, go, reload, check, until, tap, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}

for (const width of [390, 1280]) {
  test(`a convention from the bid to the count, ${width} wide`, async () => {
    const t = await begin(width);
    try {
      const { page, go, reload, check, until, tap, problems } = t;
      await go('#convention', '.ui-cv');
      assert.equal(await page.locator('.ui-cv-cal').count(), 4, 'every party\'s convention is on the calendar');
      assert.equal(await page.locator('.ui-cv-cal.is-mine').count(), 1);
      await check('calendar');
      // the bid
      assert.ok(await until((G) => G.convention().status === 'bidding'));
      const id = await page.evaluate(() => globalThis.__ALLPOL__.game.convention().id);
      await go('#live', '.ui-live');
      assert.ok(await page.locator('.ui-live-list a[href^="#convention/"]').count() >= 1, 'the contest is on the "on now" list');
      await go(`#convention/${id}`, '.ui-cv');
      assert.ok(await page.locator('.ui-cv-bid').count() >= 3);
      await check('bidding');
      await tap('[data-action="cv-act"][data-act="start"], [data-action="cv-act"][data-act="join"]');
      await tap('[data-action="cv-act"][data-act="task"][data-arg="hall"]');
      assert.ok(await page.locator('.ui-cv-bid.is-mine').count() === 1, 'the player has a city');
      // already lined up: the button says why it cannot be done again, and changes nothing
      await page.dispatchEvent('[data-action="cv-act"][data-act="task"][data-arg="hall"]', 'click');
      await page.waitForFunction(() => [...document.querySelectorAll('.ui-toast')].some((x) => /already lined up/.test(x.textContent)));
      await tap('[data-action="cv-draft"]');
      assert.ok((await page.inputValue('.ui-cv-text')).length > 200, 'the staff offer a draft of the pitch');
      await tap('[data-action="cv-write"]');
      await page.waitForFunction(() => /The pitch is in/.test(document.querySelector('.ui-cv')?.textContent || ''));
      await check('my bid');
      assert.ok(await until((G) => G.convention().status === 'shortlist' || G.convention().status === 'visited'));
      await reload(id);
      assert.ok(await page.locator('.ui-cv-member').count() >= 7, 'the tally board names the executive');
      await check('tally board');
      // the book
      assert.ok(await until((G) => G.convention().status === 'resolutions'));
      await reload(id);
      assert.ok(await page.locator('.ui-cv-res').count() >= 6);
      await tap('.ui-cv-yours [data-action="cv-draft"]');
      await tap('.ui-cv-yours [data-action="cv-write"]');
      await page.waitForSelector('.ui-cv-res.is-mine');
      await check('resolutions');
      // the three days
      assert.ok(await until((G) => G.week === G.convention().week && !!G.convention().live));
      await reload(id);
      assert.ok(await page.locator('[data-action="cv-attend"]').count() >= 4, 'the player is asked whether to go');
      await check('attend');
      await tap('[data-action="cv-attend"][data-id="all"]');
      await page.waitForSelector('.ui-cv-strip');
      await tap('.ui-cv-now [data-action="cv-beat"][data-id="tables"]');
      await check('workshops');
      await tap('.ui-cv-now .ui-cv-res [data-action="cv-beat"]');
      await tap('[data-action="cv-pick"][data-id="dissidents"]');
      await tap('[data-action="cv-pick"][data-id="youth"]');
      await tap('.ui-cv-now .ui-tray-acts [data-action="cv-beat"]');
      await page.waitForSelector('.ui-cv-now .ui-cv-mic');
      assert.ok(await page.locator('.ui-cv-now .ui-cv-mic').count() >= 4, 'the microphones');
      await check('plenary');
      // speak in one's own words on the first; then organise, then listen
      await tap('.ui-cv-now [data-action="cv-open"][data-val="for"]');
      await page.fill('.ui-cv-now .ui-cv-text', 'Mr. Chairman, the people of Sault Ste. Marie sent me here to say what a shift at the steel plant is worth and what a mortgage costs at these rates. This resolution says it plainly. I ask the delegates to pass it today and to mean it on Monday.');
      await tap('.ui-cv-now [data-action="cv-write"]');
      await page.waitForFunction(() => document.querySelectorAll('.ui-cv-beat .ui-cv-result').length >= 1);
      for (let i = 0; i < 14; i++) {
        if (await page.$('.ui-cv-now [data-action="cv-beat"][data-id="approve"]')) break;
        if (await page.$('.ui-cv-now [data-action="cv-beat"][data-id="pass"]')) await tap('.ui-cv-now [data-action="cv-beat"][data-id="pass"]');
        else if (await page.$('[data-action="cv-next"]')) await tap('[data-action="cv-next"]');
      }
      await page.waitForSelector('.ui-cv-now [data-action="cv-beat"][data-id="approve"]');
      assert.ok(await page.locator('.ui-cv-speech p').count() >= 5, 'the speech was heard, passage by passage');
      assert.ok(await page.locator('.ui-cv-now .ui-cv-estimate').count() === 1, 'the estimate and its reasons are at the ballot box');
      await check('ballot');
      await tap('.ui-cv-now [data-action="cv-beat"][data-id="approve"]');
      await page.waitForSelector('.ui-cv-countbox');
      assert.equal(await page.locator('.ui-cv-countbox .ui-cv-tick').count(), 2, 'the 50 and 70 lines are marked');
      for (let i = 0; i < 5; i++) await tap('[data-action="cv-count"]:not([data-to])');
      await page.waitForSelector('.ui-cv-vote');
      await check('count');
      if (await page.$('[data-action="cv-next"]')) await tap('[data-action="cv-next"]');
      await page.waitForFunction(() => /What followed/.test(document.querySelector('.ui-cv')?.textContent || ''));
      await check('after');
      const held = await page.evaluate((x) => globalThis.__ALLPOL__.game.convention(x).status, id);
      assert.equal(held, 'held');
      if (await page.$('[data-action="cv-follow"]')) { await tap('[data-action="cv-follow"]'); assert.ok(await page.locator('.ui-chip--pmb').count() >= 1); }
      assert.deepEqual(problems, []);
    } finally { await t.close(); }
  });
}

test('another party\'s convention is watched from outside, step by step, on a phone', async () => {
  const t = await begin(390, 'pc_peterborough_teacher');
  try {
    const { page, reload, check, until, tap, problems } = t;
    assert.ok(await until((G) => (G.state.conventions?.list || []).some((c) => c.party === 'NDP' && c.week === G.week && c.host)));
    const id = await page.evaluate(() => globalThis.__ALLPOL__.game.state.conventions.list.find((c) => c.party === 'NDP').id);
    await reload(id);
    assert.equal(await page.locator('[data-action="cv-attend"]').count(), 0, 'no trip is needed to follow another party');
    assert.equal(await page.locator('.ui-cv-now [data-action="cv-beat"]').count(), 0, 'and no part on its floor');
    for (let i = 0; i < 16 && await page.$('[data-action="cv-next"]'); i++) { if (await page.$('[data-action="cv-react"]')) await tap('[data-action="cv-react"]'); await tap('[data-action="cv-next"]'); if (await page.$('[data-action="cv-count"][data-to]')) await tap('[data-action="cv-count"][data-to]'); }
    await page.waitForSelector('.ui-cv-vote');
    await check('watching');
    assert.ok(!/ninth floor|blackboard/.test(await page.evaluate(() => document.querySelector('#ui-main').innerText)), 'the back rooms stay closed to outsiders');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
