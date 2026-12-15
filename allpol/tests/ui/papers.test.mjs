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

/** A seeded desk game, a few weeks in, with Saturday's papers on the rack. */
export async function startGame(page, srv, { seed = 31, weeks = 4 } = {}) {
  await page.goto(`${srv.url}?gm=desk&seed=${seed}`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
  await page.evaluate(async (n) => { const G = globalThis.__ALLPOL__.game; for (let i = 0; i < 60 && G.state.week < n; i++) { await G.holdWeek(); G.nextWeek(); } }, weeks);
}
export const go = async (page, hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(300); };

test('every front page on the rack runs both columns to the foot: no more than 200px of empty paper', { timeout: 240000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await startGame(page, srv, { weeks: 6 });
    await go(page, '#news', '.ui-main');
    const papers = await page.evaluate(() => [...new Set([...document.querySelectorAll('.ui-main a[href^="#news/paper/"]')].map((a) => a.getAttribute('href')))]);
    assert.ok(papers.length >= 3, 'several papers on the rack');
    const gaps = [];
    for (const href of papers) {
      await go(page, href, '.ap-issue [data-fp-grid]');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(200);
      const r = await page.evaluate(() => {
        const g = document.querySelector('.ap-issue [data-fp-grid]');
        const lead = g.querySelector(':scope > .ap-fp-lead'), side = g.querySelector(':scope > .ap-fp-side');
        const end = (el) => Math.max(...[...el.children].map((c) => c.getBoundingClientRect().bottom), el.getBoundingClientRect().top);
        const bottom = g.getBoundingClientRect().bottom;
        return { lead: Math.round(bottom - end(lead)), side: Math.round(bottom - end(side)), cols: getComputedStyle(g).gridTemplateColumns.split(' ').length, pic: !!g.querySelector('.np-pic .pl') };
      });
      assert.ok(r.cols > 1, `${href}: two columns at 1280`);
      if (r.lead > 200 || r.side > 200) gaps.push(`${href}: lead leaves ${r.lead}px, rail leaves ${r.side}px`);
    }
    assert.deepEqual(gaps, [], gaps.join('\n'));
  } finally { await browser.close(); await srv.close(); }
  assert.deepEqual(errs, []);
});

test('the turn after a general election opens on the Extra, on the rack and in every daily', { timeout: 240000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const errs = [];
  try {
    for (const width of [390, 1280]) {
      const page = await (await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })).newPage();
      page.setDefaultTimeout(30000);
      page.on('pageerror', (e) => errs.push(e.message));
      await startGame(page, srv, { weeks: 3 });
      // a general election held in the latest published week, as the engine records one
      await page.evaluate(() => {
        const G = globalThis.__ALLPOL__.game, s = G.state;
        const week = Math.max(...Object.keys(s.press.feed).map(Number).filter((w) => s.press.feed[w]?.pages));
        const rs = (G.world?.ridings || []).slice(0, 60);
        const ps = ['LIB', 'PC', 'NDP'];
        (s.elections ||= []).push({ kind: 'general', week, seats: { LIB: 147, PC: 103, NDP: 32 }, prevSeats: { PC: 136, LIB: 114, NDP: 26, SC: 6 }, government: 'LIB', majority: true, ridings: Object.fromEntries(rs.map((r, i) => [r.id, [ps[i % 3], 'PC', 4.2]])), mine: null });
      });
      await go(page, '#news', '.ui-main [data-extra]');
      const rack = await page.evaluate(() => {
        const x = document.querySelector('.ui-main [data-extra]');
        const first = [...document.querySelectorAll('.ui-main .ap-paper')][0];
        return { first: first === x, hl: x.querySelector('.np-xhl').textContent, bar: !!x.querySelector('.np-xbar[role="img"]'), leaders: x.querySelectorAll('.np-xleader').length, sq: x.querySelectorAll('.sb-sq').length, scroll: document.documentElement.scrollWidth - innerWidth, top: Math.round(x.getBoundingClientRect().top) };
      });
      assert.ok(rack.first, 'the rack opens on the Extra');
      assert.equal(rack.hl, 'Liberals win a majority');
      assert.ok(rack.bar && rack.sq > 0, 'seat bar and the squares of the House');
      assert.ok(rack.scroll <= 0, `no horizontal scroll at ${width}`);
      const href = await page.evaluate(() => document.querySelector('.ui-extra-wrap a[href^="#news/paper/"]').getAttribute('href'));
      await go(page, href, '.ap-issue');
      assert.ok(await page.evaluate(() => { const i = document.querySelector('.ap-issue'); const x = i.querySelector('[data-extra]'); return x && x.compareDocumentPosition(i.querySelector('[data-fp-grid], .np-cover')) & Node.DOCUMENT_POSITION_FOLLOWING; }), 'the paper opens on its Extra');
      await page.context().close();
    }
  } finally { await browser.close(); await srv.close(); }
  assert.deepEqual(errs, []);
});

test('one cartoon appears at most twice: once on the Newsstand, once in its own paper; other papers draw other scenes', { timeout: 240000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await startGame(page, srv, { weeks: 4 });
    const { week, outlet, others } = await page.evaluate(() => {
      const s = globalThis.__ALLPOL__.game.state;
      const week = Math.max(...Object.keys(s.press.feed).map(Number).filter((w) => s.press.feed[w]?.pages && s.press.feed[w]?.cartoon));
      const f = s.press.feed[week];
      return { week, outlet: f.cartoonOutletId, others: f.pages.map((p) => p.outlet).filter((o) => o.id !== f.cartoonOutletId && o.mastheadStyle !== 'monthly_magazine').slice(0, 3).map((o) => o.id) };
    });
    const labels = async () => page.evaluate(() => [...document.querySelectorAll('.ui-main svg.ap-cartoon')].map((x) => x.getAttribute('aria-label')));
    const seen = new Map();
    const add = (ls) => { for (const l of ls) seen.set(l, (seen.get(l) || 0) + 1); };
    await go(page, `#news/${week}`, '.ui-toonbox');
    assert.match(await page.textContent('.ui-toonbox h2'), /This week's cartoon/);
    const rack = await labels();
    assert.equal(rack.length, 1, 'one cartoon on the rack');
    add(rack);
    await go(page, `#news/paper/${week}/${outlet}`, '.ap-issue');
    const own = await labels();
    assert.equal(own.length, 1, 'once inside its own paper');
    add(own);
    await go(page, `#wrap/${week}`, '.ui-main');
    add(await labels());
    for (const [l, k] of seen) assert.ok(k <= 2, `${k} copies of: ${l}`);
    const scenes = [];
    for (const id of others) {
      await go(page, `#news/paper/${week}/${id}`, '.ap-issue');
      scenes.push(await page.evaluate(() => [...document.querySelectorAll('.ui-main svg.ap-cartoon')].map((x) => x.dataset.scene)));
    }
    const all = scenes.flat();
    assert.ok(all.every((x, i) => all.indexOf(x) === i), `a different scene in every paper: ${all.join(', ')}`);
    assert.ok(scenes.every((x) => x.length <= 1));
  } finally { await browser.close(); await srv.close(); }
  assert.deepEqual(errs, []);
});
