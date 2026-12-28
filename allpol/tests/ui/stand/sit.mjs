// The bare stand of the desk and the morning page in a browser, for their tests: no router, no game, no network but
// the checkout's own files.
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

export async function sit(query = 'chair=0', { width = 1280, height = width > 1000 ? 800 : 844, reduced = true } = {}) {
  const srv = await serve(0), browser = await chromium.launch();
  const phone = width < 600;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage(), problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/fonts\.g/.test(m.location().url || '')) problems.push(`console: ${m.text()}`); });
  page.on('response', (r) => { if (r.url().startsWith(srv.url) && r.status() >= 400) problems.push(`${r.url()} answered ${r.status()}`); });
  await page.addInitScript(() => { globalThis.__allpolStrict = true; globalThis.moments = []; addEventListener('allpol:moment', (e) => globalThis.moments.push(e.detail?.name), true); });
  const open = async (q) => {
    await page.goto(`${srv.url}tests/ui/stand/desk.html?${q}`);
    await page.waitForSelector('html[data-ready]');
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.race([Promise.all([...document.images].filter((i) => i.loading !== 'lazy').map((i) => i.decode().catch(() => {}))), new Promise((ok) => setTimeout(ok, 3000))]));
  };
  await open(query);
  return {
    page, problems, open,
    log: () => page.evaluate(() => globalThis.stand.game.log.splice(0)),
    key: async (k) => { await page.keyboard.press(k); await page.waitForTimeout(60); },
    /** The number of words a player sees. */
    words: () => page.evaluate(() => {
      let n = 0; const w = document.createTreeWalker(document.querySelector('.dk'), NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) if (/\S/.test(t.nodeValue) && !t.parentElement.closest('style, script, .sb-sr, [hidden]') && t.parentElement.checkVisibility()) n += t.nodeValue.trim().split(/\s+/).filter((x) => /[\p{L}\d]/u.test(x)).length;
      return n;
    }),
    /** What can be pressed and is smaller than 44 pixels either way, or lies past the side of the window. */
    small: () => page.evaluate(() => [...document.querySelectorAll('.dk button, .dk a[href]')].filter((e) => e.checkVisibility() && !e.closest('[inert]')).map((e) => ({ e, r: e.getBoundingClientRect() })).filter(({ e, r }) => (e.offsetHeight * (r.height / Math.max(1, r.height))) < 43.9 && r.height < 43.9 || r.width < 43.9 || r.right < 20 || r.left > innerWidth - 20).map(({ e, r }) => `${e.className} "${e.textContent.trim().slice(0, 20)}" ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)}`)),
    close: async () => { await browser.close(); await srv.close(); },
  };
}
