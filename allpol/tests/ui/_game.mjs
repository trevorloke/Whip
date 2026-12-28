// A game in progress for a browser test: the built-in riding teacher sworn in on the desk mode, no network.
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

export async function game({ width = 390, height = width > 1000 ? 800 : 844, touch = false, reduced = true, begin = true } = {}) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) problems.push(`console error: ${m.text()}`); });
  page.on('response', (r) => { if (r.url().startsWith(srv.url) && !r.url().includes('/api/') && r.status() >= 400) problems.push(`${r.url()} answered ${r.status()}`); });
  await page.goto(`${srv.url}?gm=desk&seed=31`);
  await page.waitForSelector('.ui-title');
  if (begin) {
    await page.evaluate(async () => {
      const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher');
      globalThis.__ALLPOL__.creation = { ...a.choices };
      location.hash = '#new/full/5';
    });
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
  }
  const go = async (hash, sel) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.waitForFunction((h) => document.getElementById('ui-root').dataset.route === h.slice(1).split('/')[0], hash);
    await page.waitForSelector(sel);
    await page.waitForTimeout(200); // the new page has put the focus on its heading
    await page.evaluate(() => document.querySelectorAll('.ui-burst, #ui-toasts > *').forEach((x) => x.remove()));
  };
  return { srv, browser, context, page, problems, go, close: async () => { await browser.close(); await srv.close(); } };
}
