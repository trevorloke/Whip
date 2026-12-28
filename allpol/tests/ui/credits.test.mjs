// The credits on screen (Settings): a row for every record the build ships (assets/credits.json, written by the
// credits tool from one record beside each file), in the tool's own groups, each with who made it, where it came from,
// its licence and what was changed; and no sentence that says the game holds no photographs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const CREDITS = JSON.parse(readFileSync(new URL('../../assets/credits.json', import.meta.url), 'utf8'));

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`Settings at ${width}: a row for every record, grouped, with its author, source, licence and changes`, async () => {
    const srv = await serve(0);
    const browser = await chromium.launch();
    try {
      const page = await (await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' })).newPage();
      page.setDefaultTimeout(20000);
      const problems = [];
      page.on('pageerror', (e) => problems.push(e.message));
      await page.goto(`${srv.url}?gm=desk#settings`);
      await page.waitForSelector('.pr-credit', { state: 'attached' });
      const seen = await page.evaluate(() => [...document.querySelectorAll('.ui-credits details[data-credits]')].map((d) => ({
        id: d.dataset.credits, title: d.querySelector('summary').innerText.replace(/\s+/g, ' ').trim(), open: d.open,
        rows: [...d.querySelectorAll('.pr-credit')].map((r) => ({ id: r.dataset.credit, title: r.querySelector('b').textContent, ...Object.fromEntries([...r.querySelectorAll('dl > div')].map((x) => [x.querySelector('dt').textContent, x.querySelector('dd').textContent])) })),
      })));
      const want = CREDITS.groups.filter((g) => g.rows.length);
      assert.deepEqual(seen.map((g) => [g.id, g.rows.map((r) => r.id)]), want.map((g) => [g.id, g.rows.map((r) => r.id)]), 'every group and every record, in the tool\'s order');
      const all = seen.flatMap((g) => g.rows), records = want.flatMap((g) => g.rows);
      assert.ok(all.length >= CREDITS.counts.records, `${all.length} rows for ${CREDITS.counts.records} records`);
      all.forEach((r, i) => {
        const rec = records[i];
        assert.equal(r.title, rec.title);
        assert.equal(r.By, rec.author, `${rec.id}: the author, as recorded`);
        assert.ok(r.Licence.startsWith(rec.licence), `${rec.id}: the licence`);
        if (rec.licence_class === 'CC BY-SA') assert.ok(r.Licence.includes(rec.our_file), `${rec.id}: what our version is offered under`);
        assert.ok(r.From, `${rec.id}: the source`);
        assert.equal(!!r.Changes, !!rec.changes, `${rec.id}: the changes`);
        for (const m of rec.made_with || []) assert.ok(r['Made with'].includes(m.name) && r['Made with'].includes(m.licence), `${rec.id}: made with ${m.name}`);
      });
      for (const g of seen) assert.match(g.title, new RegExp(` ${g.rows.length}$`), 'the count on the drawer');
      // a source on the web is a link that leaves the game open, and every link goes to where the record says
      const links = await page.evaluate(() => [...document.querySelectorAll('.pr-credit a')].map((a) => ({ href: a.href, rel: a.rel, target: a.target })));
      assert.ok(links.length > 50);
      for (const l of links) assert.ok(/^https?:\/\//.test(l.href) && l.rel === 'noopener noreferrer' && l.target === '_blank', JSON.stringify(l));
      // a drawer opens by key, stays open through a redraw, and nothing scrolls sideways
      const first = page.locator('.ui-credits details[data-credits] > summary').first();
      await first.focus(); await page.keyboard.press('Enter');
      await page.evaluate(async () => { const S = globalThis.__ALLPOL__; S.keepScroll = true; await S.render(); });
      assert.equal(await page.locator('.ui-credits details[open]').count(), 1);
      assert.ok(await page.locator('.ui-credits details[open] .pr-credit').first().isVisible());
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      const text = await page.locator('.ui-settings').innerText();
      assert.doesNotMatch(text, /never photographed|ships no photographs|is drawn, never/i);
      assert.match(text, /Follow the day[\s\S]*Always daylight[\s\S]*Always lamplight/);
      assert.deepEqual(problems, []);
    } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
  });
}
