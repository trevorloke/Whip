// Party identity in words (style bible 8 and 11): the real logo and the party's name, never a bare letter code such as
// PC, LIB or NDP in what the player reads. Walks ten routes of a running game and scans the visible text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

// proper names that happen to contain a code are not codes
const PROPER = [/\bPC Canada Fund\b/g];
export const CODE = /\b(PC|LIB|Lib|NDP|SC|Ind|OTH|Socred)\b\.?/;

test('no bare party code in the visible text of ten routes', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const found = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    page.setDefaultTimeout(20000);
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); });
    await page.goto(`${srv.url}?gm=desk&seed=6`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'));
    const routes = ['#index', '#board/commons', '#board/provinces', '#board/hq', '#rolodex', '#pulse', '#polls', '#house', '#office', '#career'];
    for (const h of routes) {
      await page.evaluate((x) => { location.hash = x; }, h);
      await page.waitForSelector('.ui-main');
      await page.waitForTimeout(500);
      const texts = await page.evaluate(() => {
        const out = [];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          const el = n.parentElement;
          if (!el || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden' || el.closest('script,style,title')) continue;
          const t = n.textContent.trim();
          if (t) out.push(t);
        }
        return out;
      });
      for (let t of texts) {
        for (const re of PROPER) t = t.replace(re, '');
        if (CODE.test(t)) found.push(`${h}: ${t.slice(0, 100)}`);
      }
    }
    assert.deepEqual(found, []);
  } finally { await browser.close(); await srv.close(); }
});
