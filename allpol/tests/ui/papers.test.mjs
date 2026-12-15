// The newspapers in a real browser (batch 5): nameplates fitted to their column with no word split at thumb, phone
// and desktop widths, in both looks. Run alone: node --test tests/ui/papers.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

const REAL = { globe: 'The Globe and Mail', star: 'The Toronto Star', tsun: 'Toronto Sun', lapresse: 'La Presse', ledevoir: 'Le Devoir', ocitizen: 'The Ottawa Citizen', ptbo: 'The Peterborough Examiner', calherald: 'Calgary Herald', chronicle: 'The Chronicle-Herald', gazette: 'The Gazette', wfp: 'Winnipeg Free Press', vsun: 'The Vancouver Sun', macleans: "Maclean's" };

/** In the page: set every plate in a paper of each width and report any word that breaks or any plate that overflows. */
async function checkPlates(page) {
  return page.evaluate(async ({ REAL }) => {
    const M = await import(new URL('news/masthead.js', location.href));
    await document.fonts.ready;
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:0;top:0;width:800px';
    document.body.appendChild(host);
    const bad = [];
    const outlets = [...Object.entries(REAL).map(([k, name]) => ({ id: `O-${k}`, name, mastheadStyle: k === 'macleans' ? 'monthly_magazine' : 'broadsheet_classic' })),
      ...['broadsheet_classic', 'broadsheet_modern', 'tabloid', 'french_daily', 'weekly_local', 'monthly_magazine'].flatMap((s) => ['The Kingston Whig-Standard', 'The Evening Telegram', 'Le Nouvelliste'].map((name) => ({ name, mastheadStyle: s })))];
    for (const o of outlets) {
      for (const [w, size] of [[190, 'thumb'], [390, 'card'], [760, 'full']]) {
        host.innerHTML = `<div class="ap-paper ap-paper--${size} ap-paper--${o.mastheadStyle}" style="width:${w}px;box-sizing:border-box">${M.masthead(o, { date: '1979-12-12' })}</div>`;
        const h = host.querySelector('.ap-mh-name');
        const fs = parseFloat(getComputedStyle(h).fontSize);
        if (h.scrollWidth > h.clientWidth + 1) bad.push(`${o.name} (${o.mastheadStyle}) @${w}: overflows (${h.scrollWidth} > ${h.clientWidth})`);
        if (fs < 12) bad.push(`${o.name} @${w}: ${fs}px`);
        const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (n.parentElement.closest('small, .ap-np-ribbon') && size === 'thumb') continue;
          for (const m of n.data.matchAll(/\S+/g)) {
            const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
            const rects = [...r.getClientRects()].filter((x) => x.width > 0);
            const tops = new Set(rects.map((x) => Math.round(x.top)));
            if (tops.size > 1) bad.push(`${o.name} (${o.mastheadStyle}) @${w}: "${m[0]}" is split across lines`);
          }
        }
      }
    }
    host.remove();
    return bad;
  }, { REAL });
}

test('nameplates fit their column at 190, 390 and 760 with no word split, day and night', { timeout: 120000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await page.goto(`${srv.url}art/gallery.html`);
    await page.waitForSelector('html[data-ready]');
    for (const look of ['poster', 'night']) {
      await page.evaluate((lk) => { document.documentElement.dataset.look = lk; }, look);
      const bad = await checkPlates(page);
      assert.deepEqual(bad, [], `${look}:\n${bad.join('\n')}`);
    }
  } finally { await browser.close(); await srv.close(); }
  assert.deepEqual(errs, []);
});
