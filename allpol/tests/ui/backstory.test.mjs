// The character builder and the life on the Career page (owner, 7 Dec: a simpler, fun biography that writes itself and
// stays the player's; offices held asked with places, years and banners). Every position's five questions render and
// fit at 390 and 1280 wide; the quick path starts in a handful of taps; an office is a sentence with tappable blanks
// and gentle fixes; the biography is edited on the Career page; a chapter is added after the start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function open(width) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height: width > 800 ? 900 : 844 } })).newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.goto(`${srv.url}?gm=desk&seed=23`);
  await page.waitForSelector('.ui-title');
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(120); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  const text = () => page.locator('.ui-life').innerText();
  return { page, go, overflow, text, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}
const POSITIONS = ['mp', 'candidate', 'senator', 'staffer', 'organiser', 'media', 'mla', 'mayor', 'lobbyist', 'union', 'business'];

for (const width of [390, 1280]) {
  test(`every position: five questions that fit it, no points, nothing chosen for the player, at ${width}px`, async () => {
    const t = await open(width);
    try {
      const { page, go, overflow, text, problems } = t;
      await page.click('[data-action="new-game"]');
      await page.waitForSelector('.ui-life');
      assert.equal(await page.locator('.ui-card.is-on, .ui-pill.is-on, .ui-party.is-on').count(), 0, 'a blank builder');
      assert.equal(await page.inputValue('input[data-field="name"]'), '');
      for (const pos of POSITIONS) {
        await page.evaluate(() => { globalThis.__ALLPOL__.creation = null; location.hash = '#title'; });
        await go('#new', '.ui-life');
        await page.fill('input[data-field="name"]', 'Morag Sinclair'); await page.press('input[data-field="name"]', 'Tab');
        await page.click(`[data-field="position"][data-value="${pos}"]`);
        if (pos === 'media') { await page.waitForSelector('[data-field="outlet"]'); assert.equal(await page.locator('[data-field="party"]').count(), 0, 'a reporter is not asked for a party'); await page.locator('[data-field="outlet"]').first().click(); }
        else await page.click('[data-field="party"][data-value="LIB"]');
        await page.click('[data-field="homeProv"][data-value="NS"]');
        await page.locator('[data-field="hometown"]').first().click();
        if (pos === 'senator') { await page.waitForSelector('[data-field="division"]'); assert.equal(await page.locator('.ui-rlist').count(), 0, 'a senator is not asked for a riding'); await page.click('[data-field="division"][data-value="NS"]'); }
        else await page.waitForSelector('.ui-rlist');
        if (pos === 'senator') { /* a province, not a riding */ }
        else if (pos === 'mp') { assert.equal(await page.locator('[data-action="riding-later"]').count(), 0, 'a member needs a riding'); await page.locator('.ui-rlist li:has-text("LIB") input[name="riding"]:not([disabled])').first().click(); }
        else await page.click('[data-action="riding-later"]');
        await page.waitForTimeout(120);
        assert.equal(await page.locator('.ui-life-need').count(), 0, `${pos}: name, position, banner and place are enough`);
        await overflow(`${pos} who`);
        for (const n of [2, 3, 4, 5]) {
          await go(`#new/full/${n}`, '.ui-life .ui-q');
          await overflow(`${pos} step ${n}`);
          const tx = await text();
          assert.doesNotMatch(tx, /\bBP\b|Bio Point|undefined|\[object|NaN/, `${pos} step ${n}`);
          assert.doesNotMatch(tx, /\b[a-z]+_[a-z_]+\b/, `${pos} step ${n}: no engine ids on screen`);
          if (n === 3) {
            if (pos === 'media') assert.match(tx, /What is your beat\?/); else assert.doesNotMatch(tx, /beat\?/);
            if (pos === 'mayor') assert.match(tx, /The office you hold today/);
            if (pos === 'mla') assert.match(tx, /Your seat today/);
            if (pos === 'staffer') assert.match(tx, /Whose office do you work in\?/);
          }
          if (n === 5 && pos === 'media') { assert.equal(await page.locator('.ui-presspass').count() >= 1, true, 'a press pass, not a campaign poster'); assert.doesNotMatch(tx, /nomination|Prime Minister/); }
        }
        // each "Surprise me" fills its own question and nothing else
        await go('#new/full/4', '[data-field="temper"]');
        await page.click('[data-action="surprise"][data-field="temper"]'); await page.waitForTimeout(100);
        const l = await page.evaluate(() => globalThis.__ALLPOL__.creation.life);
        assert.equal(l.temper.length, 2); assert.equal(l.trade, null, 'the dice touched one question only'); assert.equal(l.want, null);
      }
      assert.deepEqual(problems, []);
    } finally { await t.close(); }
  });
}

test('a former premier: the sentence, the fixes, the story beside it; then the Career page, an edit and a late chapter (390px)', async () => {
  const t = await open(390);
  try {
    const { page, go, overflow, problems } = t;
    await page.click('[data-action="new-game"]');
    await page.waitForSelector('.ui-life');
    const t0 = Date.now();
    await page.fill('input[data-field="name"]', 'Ruth Halvorson'); await page.press('input[data-field="name"]', 'Tab');
    await page.click('[data-field="styled"][data-value="mrs"]');
    await page.click('[data-field="position"][data-value="senator"]');
    // the NDP sits no one in the Senate: its banner says why, and cannot be chosen
    assert.equal(await page.locator('[data-field="party"][data-value="NDP"][disabled]').count(), 1);
    assert.match(await page.locator('[data-field="party"][data-value="NDP"]').innerText(), /never sat in the Senate/);
    await page.click('[data-field="party"][data-value="LIB"]');
    await page.click('[data-field="homeProv"][data-value="MB"]');
    await page.click('[data-field="hometown"][data-value="Dauphin"]');
    assert.equal(await page.locator('.ui-rlist').count(), 0, 'no riding question for a senator');
    await page.click('[data-field="division"][data-value="MB"]');
    assert.ok(Date.now() - t0 < 60000, 'the quick path takes well under a minute');
    assert.equal(await page.locator('.ui-life-nav [data-action="take-oath"].is-wait').count(), 0, 'Start now is ready');
    // the record: a Premier, with years that need the gentle fixes
    await go('#new/full/3', '[data-action="add-office"]');
    await page.click('[data-action="add-office"][data-kind="premier"]');
    await page.waitForSelector('.ui-office');
    assert.match(await page.locator('.ui-office-line').innerText(), /Premier, Manitoba, from \d{4} to \d{4}, (PC|NDP|Liberal-Progressive); elected/);
    await page.click('.ui-blank[data-blank="from"]'); await page.fill('.ui-blank-ed input[data-action="blank-text"]', '1970'); await page.press('.ui-blank-ed input[data-action="blank-text"]', 'Tab'); await page.waitForTimeout(150);
    await page.click('.ui-blank[data-blank="to"]'); await page.fill('.ui-blank-ed input[data-action="blank-text"]', '1976'); await page.press('.ui-blank-ed input[data-action="blank-text"]', 'Tab'); await page.waitForTimeout(150);
    await page.click('.ui-blank[data-blank="banner"]'); await page.waitForSelector('.ui-blank-ed');
    assert.equal(await page.locator('.ui-blank-ed [data-value="PQ"], .ui-blank-ed [data-value="UN"]').count(), 0, 'only the parties of that province');
    await page.click('.ui-blank-ed [data-action="set-blank"][data-value="PC"]'); await page.waitForTimeout(150);
    assert.match(await page.locator('.ui-fixnote').first().innerText(), /NDP governed Manitoba from 1969 to 1977/);
    await page.locator('.ui-fixnote [data-action="fix"]', { hasText: 'Make it NDP' }).click(); await page.waitForTimeout(150);
    assert.equal(await page.locator('.ui-fixnote').count(), 0, 'one tap and the life is possible');
    await page.click('.ui-blank[data-blank="known0"]'); await page.fill('.ui-blank-ed input[data-action="blank-text"]', 'the Dauphin hospital'); await page.press('.ui-blank-ed input[data-action="blank-text"]', 'Tab'); await page.waitForTimeout(150);
    const story = await page.locator('.ui-life-text').innerText();
    assert.match(story, /Premier of Manitoba/); assert.match(story, /the Dauphin hospital/i); assert.match(story, /Walter Weir|Ed Schreyer|Sterling Lyon/);
    assert.match(await page.locator('.ui-life-weight').innerText(), /The former Premier of Manitoba/);
    assert.ok(await page.locator('.ui-timeline .ui-tl--office').count() === 1);
    await page.click('[data-action="story-tab"][data-tab="paper"]');
    assert.match(await page.locator('.ui-hpaper').innerText(), /The Dauphin Herald/);
    await overflow('premier sentence');
    // the biography: edit a paragraph, change the answer under it, and be offered the update beside it
    await go('#new/full/5', 'textarea[data-action="bio-text"]');
    const bio = await page.inputValue('textarea[data-action="bio-text"]');
    const parts = bio.split('\n\n');
    const i = parts.findIndex((p) => /Dauphin hospital/.test(p));
    parts[i] = 'She ran Manitoba for six years and Dauphin has the hospital to show for it.';
    await page.fill('textarea[data-action="bio-text"]', parts.join('\n\n')); await page.press('textarea[data-action="bio-text"]', 'Tab'); await page.waitForTimeout(150);
    await go('#new/full/3', '.ui-office');
    await page.click('.ui-blank[data-blank="known0"]'); await page.locator('.ui-blank-ed [data-action="set-blank"]').first().click(); await page.waitForTimeout(150);
    await go('#new/full/5', '.ui-bio-pending');
    assert.match(await page.inputValue('textarea[data-action="bio-text"]'), /Dauphin has the hospital to show for it/, 'the edit was not overwritten');
    assert.match(await page.locator('.ui-bio-pending').innerText(), /Your story changed/);
    await overflow('pending');
    await page.click('[data-action="bio-keep"]'); await page.waitForTimeout(150);
    assert.equal(await page.locator('.ui-bio-pending').count(), 0);
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
    const p = await page.evaluate(() => { const p = globalThis.__ALLPOL__.game.state.player; return { styledAs: p.styledAs, bio: p.bio, people: p.recordPeople.length, level: p.expect.level, prov: p.provincialStanding.MB }; });
    assert.equal(p.styledAs, 'the former Premier of Manitoba'); assert.equal(p.level, 3); assert.ok(p.people >= 3 && p.prov >= 50);
    assert.match(p.bio, /Dauphin has the hospital to show for it/);
    // the Career page: the life, why it matters, the editor and a chapter told later
    await go('#career', '.ui-story-panel');
    await overflow('career');
    const career = await page.locator('.ui-career').innerText();
    assert.match(career, /Why Manitoba knows your name/); assert.match(career, /What they call you/); assert.match(career, /Who came with you/); assert.match(career, /Still untold/);
    assert.doesNotMatch(career, /undefined|\[object|\b[a-z]+_[a-z_]+\b/);
    await page.click('[data-action="story-edit"]'); await page.waitForSelector('[data-story-bio]');
    await page.fill('[data-story-bio]', `${await page.inputValue('[data-story-bio]')}\n\nShe keeps a curling stone on her desk.`);
    await page.click('[data-action="story-save"]'); await page.waitForTimeout(200);
    assert.match(await page.locator('.ui-story-bio').innerText(), /curling stone on her desk/);
    await page.click('[data-action="story-add"]'); await page.click('[data-action="story-kind"][data-kind="trustee"]'); await page.waitForSelector('.ui-office');
    await overflow('late chapter');
    await page.click('[data-action="story-commit"]'); await page.waitForTimeout(300);
    const after = await page.evaluate(() => { const p = globalThis.__ALLPOL__.game.state.player; return { n: p.record.length, bio: p.bio }; });
    assert.equal(after.n, 2); assert.match(after.bio, /school trustee/); assert.match(after.bio, /curling stone on her desk/);
    assert.match(await page.locator('.ui-career').innerText(), /told later/i);
    await overflow('career after');
    // under a post: the signature carries the record
    await go('#thread/cl-oath', '.ui-thread');
    assert.match(await page.locator('.ui-thread').innerText(), /Former Premier of Manitoba \(19\d\d–\d\d\)/);
    assert.match(await page.locator('.ui-thread').innerText(), /The Dauphin Herald/, 'the paper back home ran its profile');
    // the province she once led keeps its thread, and its Premier has a word about her
    await go('#thread/prov-MB', '.ui-thread');
    assert.match(await page.locator('.ui-thread').innerText(), /Ruth Halvorson was Premier of Manitoba from 1970 to 1976/);
    await overflow('province thread');
    // the past rings: after a turn there is a call from those years in the in-tray
    await page.evaluate(async () => { const g = globalThis.__ALLPOL__.game; await g.endWeek({ hold: true }); g.nextWeek(); });
    const calls = await page.evaluate(() => globalThis.__ALLPOL__.game.state.inbox.slips.filter((x) => x.kind === 'record').map((x) => x.subject));
    assert.equal(calls.length, 1, 'someone from the record has rung');
    await go('#intray', '.ui-office, .ui-intray, #ui-main');
    await overflow('in-tray with a call from the past');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
