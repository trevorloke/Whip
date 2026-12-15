// The gallery is the review surface (style bible, batch 7): art/gallery.html at 390 and 1280, in the Day edition and
// the Night desk, with no page error, every section filled, and every visible text at AA contrast against what is
// painted behind it (the contrast walker of tests/ui/_contrast.mjs). Runs in npm test; skips when Playwright is absent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../ui/serve.mjs';
import { audit } from '../ui/_contrast.mjs';
import { writeFileSync } from 'node:fs';

let chromium = null;
for (const t of [process.env.PLAYWRIGHT_PATH, 'playwright', '/opt/node-tools/node_modules/playwright'].filter(Boolean)) {
  try { ({ chromium } = createRequire(import.meta.url)(t)); break; } catch { /* next */ }
}

test('the gallery: no page errors, every section filled, AA contrast at 390 and 1280 in both looks', { skip: !chromium && 'Playwright not available', timeout: 600000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const failures = [];
  try {
    for (const [w, h] of [[390, 844], [1280, 900]]) {
      for (const look of ['poster', 'night']) {
        const page = await (await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' })).newPage();
        page.setDefaultTimeout(60000);
        const errs = [];
        page.on('pageerror', (e) => errs.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
        await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, body: '' }));
        await page.goto(`${srv.url}art/gallery.html?look=${look}`);
        await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
        await page.waitForTimeout(500);
        const info = await page.evaluate(() => ({
          look: document.documentElement.getAttribute('data-look'),
          ids: [...document.querySelectorAll('section.g')].map((s) => s.id),
          empty: [...document.querySelectorAll('section.g')].filter((s) => s.children.length < 2 || s.textContent.trim().length < 20).map((s) => s.id),
        }));
        assert.equal(info.look, look);
        for (const id of ['tokens', 'components', 'faces', 'cuts', 'plates', 'plates-files', 'board', 'charts', 'news', 'broadcast', 'motion']) assert.ok(info.ids.includes(id), `section ${id} at ${w} ${look}`);
        assert.deepEqual(info.empty, [], `empty sections at ${w} ${look}`);
        const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        if (sw[0] > sw[1]) failures.push(`${w} ${look}: sideways scroll ${sw[0]} > ${sw[1]}`);
        // one section at a time (a browser paints at most about 16,000 px in one screenshot), the header and nav first
        for (const id of ['', ...info.ids]) {
          await page.evaluate((keep) => { for (const s of document.querySelectorAll('section.g')) s.style.display = !keep || s.id === keep ? '' : 'none'; document.querySelector('.g-top').style.display = keep ? 'none' : ''; document.querySelector('.g-nav').style.display = keep ? 'none' : ''; if (!keep) for (const s of document.querySelectorAll('section.g')) s.style.display = 'none'; window.scrollTo(0, 0); }, id);
          const r = await audit(page, { maxHeight: 16000 });
          for (const f of r.failures) failures.push(`${w} ${look} ${id || 'top'}: ${f.path} | "${String(f.text).slice(0, 40)}" ${f.fg} on ${f.bg} = ${f.ratio} (needs ${f.need}, ${f.size}px, ${f.how})`);
        }
        assert.deepEqual(errs, [], `page errors at ${w} ${look}`);
        await page.close();
      }
    }
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
  if (process.env.GALLERY_DUMP) writeFileSync(process.env.GALLERY_DUMP, failures.join('\n'));
  assert.equal(failures.length, 0, `${failures.length} findings:\n${failures.slice(0, 60).join('\n')}`);
});
