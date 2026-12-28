// The release build (tools/build/release.mjs): the same game in a dozen files. It is made into a folder of its own and
// laid over the checkout, as a release lays it over the site. The title asks for few files and for no sound; every page
// looks exactly as it does from the sources, element by element; a game is started and played; and the parts that are
// fetched late (the riding map, the sound engine, the snow) come from the build and work.
// Run alone: node --test tests/ui/release.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';
import { firstLoad } from './_budget.mjs';
import { release } from '../../tools/build/release.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

const PAGES = [['#office', '.ui-main'], ['#index', '.ui-main'], ['#news', '.ui-main'], ['#house', '.ui-main'], ['#career', '.ui-main'], ['#results', '.ui-main'], ['#person/member', '[data-file-map] svg'], ['#settings', '#ui-main']];

/** Every element under the root with what it looks like: the box and the properties a lost or moved rule would change. */
const looks = (page) => page.evaluate(() => {
  const P = ['display', 'position', 'color', 'backgroundColor', 'backgroundImage', 'borderTop', 'borderLeft', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform', 'padding', 'margin', 'boxShadow', 'opacity', 'transform', 'gridTemplateColumns', 'zIndex'];
  return [document.body, ...document.querySelectorAll('#ui-root *, #stage, #stage *')].map((el) => {
    const s = getComputedStyle(el), b = el.getBoundingClientRect();
    return `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).trim().replace(/\s+/g, '.')} ${[b.left, b.top, b.width, b.height].map(Math.round).join(',')} ${P.map((k) => s[k]).join('|')}`;
  });
});

async function play(browser, srv, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.addInitScript(() => { globalThis.__allpolStrict = true; });
  const page = await context.newPage(), problems = [], asked = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()} ${m.location()?.url || ''}`); });
  page.on('response', (r) => { const u = r.url(); if (!u.startsWith(srv.url)) return; asked.push(u.slice(srv.url.length).split('?')[0]); if (r.status() >= 400 && !u.includes('/api/')) problems.push(`${u} answered ${r.status()}`); });
  await page.goto(`${srv.url}?gm=desk&seed=31`);
  await page.waitForSelector('.ui-title');
  await page.waitForFunction(() => !!globalThis.__ALLPOL__?.world);
  await page.waitForLoadState('networkidle');
  const seen = { '#title': await looks(page) };
  await page.evaluate(async () => {
    const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher');
    globalThis.__ALLPOL__.creation = { ...a.choices };
    location.hash = '#new/full/5';
  });
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 30000 });
  const show = async (hash, sel) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.waitForFunction((h) => document.getElementById('ui-root').dataset.route === h.slice(1).split('/')[0], hash);
    await page.waitForSelector(sel);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => { document.querySelectorAll('#ui-toasts > *').forEach((x) => x.remove()); return document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))); });
    await page.waitForTimeout(250);
  };
  // a member's file, with the map of the riding
  const member = await page.evaluate(() => { const m = Object.values(globalThis.__ALLPOL__.world.mpByRiding)[40]; return typeof m === 'string' ? m : m?.id; });
  assert.ok(member, 'a sitting member with a riding');
  for (const [hash, sel] of PAGES) { await show(hash.replace('/member', `/${member}`), sel); seen[hash] = await looks(page); }
  return { context, page, problems, asked, seen, show };
}

test('the release build: few files, the same pages, and a game that plays', { timeout: 420000 }, async (t) => {
  const out = await mkdtemp(join(tmpdir(), 'allpol-release-'));
  const browser = await chromium.launch();
  const made = await release(out);
  const plain = await serve(0), built = await serve(0, '127.0.0.1', { over: out });
  try {
    await t.test('the page asks for the build and for nothing it replaces', async () => {
      const html = await readFile(join(out, 'index.html'), 'utf8');
      assert.match(html, /import\('\.\/dist\/app-[A-Z0-9]{8}\.js'\)/);
      assert.equal((html.match(/<link rel="stylesheet" href="dist\/style-[A-F0-9]{8}\.css">/g) || []).length, 1);
      assert.doesNotMatch(html, /ui\/styles\/|art\/art\.css|ui\/app\.js/);
      for (const f of made.files) assert.match(f.name, /-[A-Z0-9]{8}\.(js|css)$/, `${f.name} is named by its content`);
      const css = await readFile(join(out, 'dist', made.files.find((f) => f.name.endsWith('.css')).name), 'utf8');
      assert.match(css, /\.\.\/assets\/tex\/leather-green/);
      assert.doesNotMatch(css.replace(/url\("data:[^"]*"\)/g, ''), /url\(["']?\.\.\/\.\.\//, 'every picture address starts from dist/');
    });
    await t.test('the title on a phone: few requests, no error, no sound', async () => {
      const r = await firstLoad(browser, `${built.url}?gm=desk`, { viewport: { width: 390, height: 844 } });
      const code = r.files.filter((f) => /\.(js|css)$/.test(f.path));
      console.log(`first load of the release: ${r.requests} requests, ${r.bytes.toLocaleString('en-CA')} bytes; code and styles: ${code.map((f) => f.path).join(', ')}`);
      assert.ok(code.every((f) => f.path.startsWith('dist/')) && code.length <= 8, `code and styles come from the build, in at most eight files (${code.map((f) => f.path).join(', ')})`);
      assert.ok(r.requests <= 60, `${r.requests} requests, the cap is 60`);
      assert.deepEqual([r.failed, r.errors, r.audioFiles, r.audioCode], [[], [], [], []]);
      await r.context.close();
    });
    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
      await t.test(`every page looks as it does from the sources, at ${viewport.width}`, async () => {
        const a = await play(browser, plain, viewport), b = await play(browser, built, viewport);
        try {
          assert.deepEqual(b.problems, []);
          for (const k of Object.keys(a.seen)) {
            // where a picture is asked for by an address, the two pages stand on two ports and the sheet in two folders
            const same = (l) => l.map((x) => x.replace(/http:\/\/127\.0\.0\.1:\d+/g, ''));
            const x = same(a.seen[k]), y = same(b.seen[k]);
            const at = x.findIndex((l, i) => l !== y[i]);
            assert.equal(at, -1, `${k}: element ${at} of ${x.length}\n  sources: ${x[at]}\n  build:   ${y[at]}`);
            assert.equal(x.length, y.length, `${k}: as many elements`);
          }
          const own = b.asked.filter((p) => /\.js$/.test(p) && !p.startsWith('dist/'));
          assert.deepEqual(own, [], 'no module of the sources is fetched beside the build');
          if (viewport.width > 1000) {
            // the late parts: the riding map, the sound engine on the first gesture, and the snow with its worker
            assert.ok(b.asked.some((p) => /^dist\/map-/.test(p)), 'the riding map came from the build');
            await b.page.mouse.click(4, 4); await b.page.keyboard.press('Shift');
            await b.page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/dist\/audio-/.test(r.name)) && performance.getEntriesByType('resource').some((r) => /assets\/audio\/index\.json/.test(r.name)), null, { timeout: 15000 });
            // a turn is played to its review, and the next one opens
            await b.show('#office/end', '[data-action="commit-week"]');
            await b.page.click('[data-action="commit-week"]');
            await b.page.waitForSelector('.ui-wrap', { timeout: 60000 });
            await b.page.click('.ui-main [data-action="next-week"]');
            await b.page.waitForFunction(() => globalThis.__ALLPOL__.game.state.phase === 'open');
            assert.ok(await b.page.evaluate(() => globalThis.__ALLPOL__.game.state.week) > 1);
            assert.deepEqual(b.problems, []);
          }
        } finally { await a.context.close(); await b.context.close(); }
      });
    }
  } finally { await browser.close(); await plain.close(); await built.close(); await rm(out, { recursive: true, force: true }); }
});
