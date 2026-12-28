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

test('no cartoon is drawn in code: without an ink drawing there is no cartoon box and the letters take the space; with one, a cartoon appears at most twice', { timeout: 240000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const errs = [];
  // a 3x2 PNG stands for every ink drawing in the second pass
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEElEQVR4nGP4z8AARFCKgQEAHvgD/Wm3rAgAAAAASUVORK5CYII=', 'base64');
  const TOONS = ['toon-big-top', 'toon-hill-lawn', 'toon-commons-floor', 'toon-gas-station', 'toon-open-sea', 'toon-snowbank', 'toon-prairie-road'];
  try {
    for (const inked of [false, true]) {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })).newPage();
      page.setDefaultTimeout(30000);
      page.on('pageerror', (e) => errs.push(e.message));
      if (inked) {
        await page.route('**/assets/gen/index.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 1, files: Object.fromEntries(TOONS.map((id) => [id, { files: { 1280: `${id}-1280.0a1b2c3d.png` }, w: 1200, h: 800, focal: [0.5, 0.5], avg: '#e9e2cf' }])) }) }));
        await page.route('**/assets/gen/toon-*', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
      }
      await startGame(page, srv, { weeks: 4 });
      const { week, outlet, others, held } = await page.evaluate(() => {
        const s = globalThis.__ALLPOL__.game.state;
        const week = Math.max(...Object.keys(s.press.feed).map(Number).filter((w) => s.press.feed[w]?.pages && s.press.feed[w]?.cartoon));
        const f = s.press.feed[week];
        return { week, outlet: f.cartoonOutletId, held: !!f.cartoon.sceneId, others: f.pages.map((p) => p.outlet).filter((o) => o.id !== f.cartoonOutletId && o.mastheadStyle !== 'monthly_magazine').slice(0, 3).map((o) => o.id) };
      });
      assert.ok(held, 'the engine still picks a scene, a cast and a caption every week: its data is untouched');
      const toons = async () => page.evaluate(() => [...document.querySelectorAll('.ui-main figure.ap-toon')].map((x) => ({ label: x.querySelector('img')?.getAttribute('alt') || '', scene: x.dataset.scene, cap: !!x.querySelector('.ap-toon-cap') })));
      const drawn = async () => page.evaluate(() => document.querySelectorAll('.ui-main svg.ap-cartoon, .ui-main svg.ap-cartoon-head').length);
      if (!inked) {
        await go(page, `#news/${week}`, '.ui-news');
        assert.equal(await page.locator('.ui-toonbox').count(), 0, 'no cartoon box on the Newsstand');
        assert.deepEqual([await drawn(), (await toons()).length], [0, 0]);
        await go(page, `#news/paper/${week}/${outlet}`, '.ap-issue');
        assert.deepEqual([await drawn(), (await toons()).length, await page.locator('.ap-fp-cartoon').count()], [0, 0, 0], 'none in its own paper, and no frame left for one');
        assert.ok(await page.locator('.np-section--opinion .ap-letters, .ap-fp-letters').count() >= 1, 'the letters column is there');
      } else {
        const seen = new Map();
        const add = (ls) => { for (const l of ls) seen.set(l.label, (seen.get(l.label) || 0) + 1); };
        await go(page, `#news/${week}`, '.ui-toonbox');
        assert.match(await page.textContent('.ui-toonbox h2'), /This week's cartoon/);
        const rack = await toons();
        assert.equal(rack.length, 1, 'one cartoon on the rack');
        assert.ok(rack[0].cap && /^Editorial cartoon/.test(rack[0].label), 'the ink drawing with its caption in type');
        add(rack);
        await go(page, `#news/paper/${week}/${outlet}`, '.ap-issue');
        const own = await toons();
        assert.equal(own.length, 1, 'once inside its own paper');
        add(own);
        await go(page, `#wrap/${week}`, '.ui-main');
        add(await toons());
        for (const [l, k] of seen) assert.ok(k <= 2, `${k} copies of: ${l}`);
        const scenes = [];
        for (const id of others) {
          await go(page, `#news/paper/${week}/${id}`, '.ap-issue');
          scenes.push((await toons()).map((x) => x.scene));
        }
        const all = scenes.flat();
        assert.ok(all.every((x, i) => all.indexOf(x) === i), `a different scene in every paper: ${all.join(', ')}`);
        assert.ok(scenes.every((x) => x.length <= 1));
        assert.equal(await drawn(), 0, 'nothing is drawn in code');
      }
      await page.context().close();
    }
  } finally { await browser.close(); await srv.close(); }
  assert.deepEqual(errs, []);
});

test('the newscast steps with the keyboard, never plays by itself, and sits beside its script at 1280 and above it at 390', { timeout: 240000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await startGame(page, srv, { weeks: 4 });
    await go(page, '#news', '.ui-main');
    const href = await page.evaluate(() => document.querySelector('.ui-main a[href^="#news/tv"]')?.getAttribute('href'));
    assert.ok(href, 'the Newsstand links the newscast');
    await go(page, href, '[data-newscast] .sb-tv-slide');
    const state = () => page.evaluate(() => {
      const c = document.querySelector('[data-newscast]');
      const slides = [...c.querySelectorAll('.sb-tv-slide')];
      return { n: slides.length, on: slides.findIndex((s) => !s.hidden), shown: slides.filter((s) => !s.hidden).length, pip: [...c.querySelectorAll('.sb-pip')].findIndex((p) => p.getAttribute('aria-current')), li: [...c.querySelectorAll('.sb-script > li')].findIndex((p) => p.getAttribute('aria-current')), play: c.querySelector('.sb-tv-play').getAttribute('aria-pressed') };
    });
    let s = await state();
    assert.ok(s.n >= 3, `a newscast of several segments (${s.n})`);
    assert.deepEqual([s.on, s.shown, s.pip, s.li, s.play], [0, 1, 0, 0, 'false'], 'paused on the first slide');
    const off = () => page.evaluate(() => ['tv-prev', 'tv-next'].map((k) => document.querySelector(`[data-newscast] [data-action="${k}"]`).getAttribute('aria-disabled') === 'true'));
    assert.deepEqual(await off(), [true, false], 'Previous has nowhere to go from the first slide, and says so');
    await page.waitForTimeout(6500);
    assert.equal((await state()).on, 0, 'no autoplay');
    // keyboard: Tab to Next and press Enter, then Space
    await page.focus('[data-newscast] [data-action="tv-next"]');
    await page.keyboard.press('Enter');
    s = await state();
    assert.deepEqual([s.on, s.pip, s.li], [1, 1, 1], 'Next steps one slide; the pip and the script follow');
    assert.deepEqual(await off(), [false, false]);
    await page.keyboard.press('Space');
    assert.equal((await state()).on, 2);
    await page.focus('[data-newscast] [data-action="tv-prev"]');
    await page.keyboard.press('Enter');
    assert.equal((await state()).on, 1, 'Previous steps back');
    // the arrow keys step while the set has focus
    await page.focus('[data-newscast] .sb-tv');
    await page.keyboard.press('ArrowRight');
    assert.equal((await state()).on, 2);
    await page.keyboard.press('ArrowLeft');
    assert.equal((await state()).on, 1);
    // a pip and a script item jump
    await page.focus(`[data-newscast] .sb-pip >> nth=${s.n - 1}`);
    await page.keyboard.press('Enter');
    assert.equal((await state()).on, s.n - 1);
    assert.deepEqual(await off(), [false, true], 'nor has Next from the last');
    await page.click('[data-newscast] .sb-script-go >> nth=0');
    assert.equal((await state()).on, 0, 'a script item jumps the set to its slide');
    // Play advances and toggles to Pause; Pause stops
    await page.click('[data-newscast] [data-action="tv-play"]');
    assert.equal((await state()).play, 'true');
    await page.click('[data-newscast] [data-action="tv-play"]');
    assert.equal((await state()).play, 'false');
    const lay = () => page.evaluate(() => { const t = document.querySelector('[data-newscast] .sb-tv').getBoundingClientRect(); const sc = document.querySelector('[data-newscast] .sb-script').getBoundingClientRect(); return { tvW: t.width, beside: sc.left >= t.right - 1, above: sc.top >= t.bottom - 1, overflow: document.documentElement.scrollWidth > innerWidth }; });
    let l = await lay();
    assert.ok(l.tvW <= 561, `the set is capped at 560px (${l.tvW})`);
    assert.ok(l.beside && !l.overflow, 'beside its script at 1280');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    l = await lay();
    assert.ok(l.above && !l.overflow, 'above its script at 390, no sideways scroll');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

test('the Newsstand: every link goes somewhere, the Wire page links each bulletin, Hansard is never empty, the rack has no gap', { timeout: 300000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await startGame(page, srv, { weeks: 4 });
    await go(page, '#news', '.np-rack');
    // the rack: the lead double width and the last row run to the right edge (no empty cell)
    const rack = await page.evaluate(() => {
      const r = document.querySelector('.np-rack'); const cs = getComputedStyle(r);
      const right = r.getBoundingClientRect().right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
      const its = [...r.querySelectorAll('.ui-rack-item')].map((a) => a.getBoundingClientRect());
      const top = Math.max(...its.map((x) => Math.round(x.top)));
      return { n: its.length, lead: its[0].width, one: Math.min(...its.slice(1).map((x) => x.width)), lastRight: Math.max(...its.filter((x) => Math.round(x.top) === top).map((x) => x.right)), right };
    });
    assert.ok(rack.n >= 3);
    assert.ok(rack.lead > rack.one * 1.8, `the lead paper is double width (${rack.lead} vs ${rack.one})`);
    assert.ok(rack.right - rack.lastRight < 4, `the last row reaches the right of the rack (${rack.lastRight} of ${rack.right})`);
    assert.equal(await page.locator('.np-four .np-obj').count(), 4, 'four objects in the second row');
    // the Wire line under the header opens the Wire page
    assert.equal(await page.getAttribute('.ui-wire-label', 'href'), '#news/wire');
    // every link on #news goes somewhere; every button does something
    const { links, dead } = await page.evaluate(() => ({
      links: [...new Set([...document.querySelectorAll('.ui-main a[href]')].map((a) => a.getAttribute('href')))],
      dead: [...document.querySelectorAll('.ui-main button')].filter((b) => !b.dataset.action && b.type !== 'submit').map((b) => b.outerHTML.slice(0, 80)),
    }));
    assert.deepEqual(dead, [], 'no button without an action');
    for (const h of links) {
      assert.match(h, /^#[a-z]/, `a real route: ${h}`);
      await go(page, h, '.ui-main');
      const t = await page.evaluate(() => ({ err: !!document.querySelector('.ui-error'), len: document.querySelector('.ui-main').innerText.trim().length }));
      assert.ok(!t.err && t.len > 40, `${h} draws a page`);
    }
    // the Wire page: a canary roll, each bulletin a link to its story
    await go(page, '#news/wire', '.ap-wire--roll');
    const wire = await page.evaluate(() => [...document.querySelectorAll('.ap-wire--roll .ap-wire-item')].map((x) => x.querySelector('a.ap-wire-go')?.getAttribute('href') || null));
    assert.ok(wire.length >= 1 && wire.every((h) => h && /^#news\/(paper|tv)\//.test(h)), `every bulletin links to its story: ${wire.join(' ')}`);
    // Hansard: the week's report, never an empty sentence
    const hh = await page.evaluate(() => document.querySelector('.ui-main a[href^="#news/hansard"]')?.getAttribute('href'));
    await go(page, hh, '.ap-hansard');
    const hn = await page.evaluate(() => ({ run: !!document.querySelector('.ap-hn-run'), len: document.querySelector('.ap-hn-body').innerText.trim().length, empty: !!document.querySelector('.ui-main .ui-empty') }));
    assert.ok(hn.run && hn.len > 80 && !hn.empty, 'the Official Report with its running head');
    // gossip: the standing head and a stamp on every item
    const gh = await page.evaluate(() => document.querySelector('.ui-main a[href^="#news/gossip"]')?.getAttribute('href'));
    await go(page, gh, '.ap-gossip');
    const gs = await page.evaluate(() => ({ stand: !!document.querySelector('.ap-gossip-stand'), items: document.querySelectorAll('.ap-gossip-items li').length, stamps: document.querySelectorAll('.ap-gossip-items .ap-rstamp').length, quiet: !!document.querySelector('.ap-gossip-quiet') }));
    assert.ok(gs.stand && (gs.items ? gs.items === gs.stamps : gs.quiet));
    await page.setViewportSize({ width: 390, height: 844 });
    for (const h of ['#news', '#news/wire', hh, gh]) {
      await go(page, h, '.ui-main');
      assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${h}: no sideways scroll at 390`);
    }
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});
