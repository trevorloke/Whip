// The guard rail for the look of the game (owner feedback 7 Dec: "black-on-black unreadable text"): one seeded desk
// game is walked through every main screen at phone width (390) and desktop width (1280), in the day look and the
// night look, and every visible piece of text must reach WCAG AA contrast against what is painted behind it
// (tests/ui/_contrast.mjs). No page may scroll sideways, and no text may be set outside the four font families. Run alone: node --test tests/ui/contrast.test.mjs
// The look is held by the player's own setting for the light (Always daylight, Always lamplight), whatever the hour of
// the story. After every change of look the page must say it is in the look asked for, so a screen is never measured twice in
// one look and passed for both; the walk reports that both looks were audited at every stop. The realism checks
// (tests/ui/_realism.mjs: drawn art outside the ratchet, the stage nodes, native-looking controls) ride on this walk,
// one visit a screen, and the walk fails on a page error or a request to the game's own files that fails.
// CONTRAST_DUMP=<file> writes every finding as JSON (for looking at, never read by the test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { audit } from './_contrast.mjs';
import { survey, tally } from './_realism.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

const WIDTHS = [[390, 844], [1280, 800]];
const LOOKS = ['poster', 'night'];
// the four families of the print look (style bible 4): no text may be set in anything else
const FAMILIES = ['Archivo', 'Newsreader', 'Courier Prime', 'UnifrakturMaguntia'];

test('every screen reads at AA contrast at 390 and 1280, day and night, and none scrolls sideways', { timeout: 900000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  // a scene, a moment or a detail key that is not in the vocabulary is a page error on this walk, not a silence
  await context.addInitScript(() => { globalThis.__allpolStrict = true; });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  // a file of the game that does not arrive (the API is not served here: its 404 is what puts the game in desk mode)
  const own = (u) => u.startsWith(srv.url) && !u.startsWith(`${srv.url}api/`);
  page.on('requestfailed', (r) => { if (own(r.url()) && !/ERR_ABORTED/.test(r.failure()?.errorText || '')) problems.push(`request failed: ${r.url().slice(srv.url.length)} (${r.failure()?.errorText})`); });
  page.on('response', (r) => { if (own(r.url()) && r.status() >= 400) problems.push(`request answered ${r.status()}: ${r.url().slice(srv.url.length)}`); });
  const findings = [];
  let checked = 0, sampled = 0;
  const stops = [];
  /** route → the looks audited at each width ("390 poster", ...): every stop must end with all four */
  const audited = [];
  /** the screens whose menu bar was read with the page under it */
  const scrolled = [];
  const real = tally();
  try {
    await page.goto(`${srv.url}?gm=desk&seed=31`);
    await page.waitForSelector('.ui-title');
    const putLook = (look) => page.evaluate(async (lk) => { const m = await import(new URL('ui/core.js', location.href)); m.setPref('light', lk === 'night' ? 'lamp' : 'day'); const S = globalThis.__ALLPOL__; S.keepScroll = true; await S.render(); return document.documentElement.dataset.look; }, look);
    /** Switch the look and make sure the page is in it: a look that did not take would be measured as the other one. */
    const setLook = async (look, where = '') => { const got = await putLook(look); assert.equal(got, look, `${where}: asked for the ${look} look and the page is in ${got}`); return got; };
    /** Audit the screen that is up now, at both widths and in both looks. */
    const look = async (route) => {
      stops.push(route);
      const t0 = Date.now();
      // the sunburst and toasts are passing overlays (tests/ui/dialog.test.mjs reads a toast on its own): one that
      // arrives while a screen is being measured would be read as the ground of whatever it happens to cover
      await page.evaluate(() => {
        document.querySelectorAll('.ui-burst, #ui-toasts > *').forEach((x) => x.remove());
        if (!document.getElementById('t-no-overlays')) { const st = document.createElement('style'); st.id = 't-no-overlays'; st.textContent = '.ui-burst, #ui-toasts { display: none !important; }'; document.head.appendChild(st); }
      });
      // one level-one heading per page, so a screen reader lands on the page's own title
      const h1s = await page.evaluate(() => { const m = document.querySelector('#ui-main') || document.getElementById('ui-root'); return [...m.querySelectorAll('h1, [role="heading"][aria-level="1"]')].filter((h) => !(h.tagName === 'H1' && h.getAttribute('aria-level') && h.getAttribute('aria-level') !== '1')).length; });
      if (h1s !== 1) findings.push({ route, look: '-', width: 0, path: 'headings', text: `${h1s} level-one headings (wants exactly one)`, ratio: 0, need: 0 });
      // what is drawn on this screen, and whether the stage is still the same two nodes (one visit a screen)
      real.add(route, await survey(page));
      const seen = [];
      audited.push({ route, seen });
      for (const [w, h] of WIDTHS) {
        await page.setViewportSize({ width: w, height: h });
        for (const lk of LOOKS) {
          await setLook(lk, `${route} @${w}`);
          await page.waitForTimeout(120);
          const r = await audit(page, { families: FAMILIES });
          // at both widths and in both looks: no drawing off the ratchet, no empty or broken picture slot, no name
          // set twice in a row, nothing sideways
          real.check(`${route} @${w} ${lk}`, await survey(page));
          seen.push(`${w} ${await page.evaluate(() => document.documentElement.dataset.look)}`);
          checked += r.checked; sampled += r.sampled;
          const where = { route, look: lk, width: w };
          const all = [...r.failures, ...r.fonts.map((f) => ({ path: f.path, text: `"${f.text}" is set in ${f.family}, not one of the four families`, ratio: 0, need: 0 })), ...(r.overflow ? [{ path: 'overflow', text: `the page is ${r.overflow.scrollWidth}px wide in a ${r.overflow.innerWidth}px window`, ratio: 0, need: 0 }] : [])];
          for (const f of all) findings.push({ ...where, ...f });
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await setLook('poster', route);
      if (process.env.CONTRAST_TIMES) console.log(`  ${route}: ${Date.now() - t0} ms`);
    };
    const go = async (hash, sel, name) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(200); await look(name || hash.slice(1)); };
    /** The menu bar of a wide screen sticks to the top of the window and pages pass under it: read it there, on a page
     *  that is part way up, in both looks. */
    const scrolledBar = async (route) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const lk of LOOKS) {
        await setLook(lk, `${route}, scrolled`);
        const at = await page.evaluate(async () => { scrollTo(0, 0); await new Promise((r) => setTimeout(r, 60)); scrollTo(0, 520); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const b = document.querySelector('.ui-tabs').getBoundingClientRect(); const under = document.querySelector('.ui-main').getBoundingClientRect(); return { y: scrollY, top: Math.round(b.top), over: under.top < b.top && under.bottom > b.bottom }; });
        assert.ok(at.y > 300 && at.top === 0 && at.over, `${route}: the menu bar is at the top of the window with the page under it (${JSON.stringify(at)})`);
        const r = await audit(page, { maxHeight: 800, families: FAMILIES });
        const bar = r.failures.filter((f) => /ui-tab/.test(f.path));
        checked += r.checked;
        for (const f of bar) findings.push({ route: `${route}, scrolled`, look: lk, width: 1280, ...f });
        scrolled.push(`${route} ${lk}`);
      }
      await page.evaluate(() => scrollTo(0, 0));
      await page.setViewportSize({ width: 390, height: 844 });
      await setLook('poster', route);
    };
    const hrefOf = (sel) => page.evaluate((s) => document.querySelector(s)?.getAttribute('href') || null, sel);
    const until = async (cond) => { const t0 = Date.now(); const r = await untilRaw(cond); if (process.env.CONTRAST_TIMES) console.log(`  until: ${Date.now() - t0} ms`); return r; };
    const untilRaw = (cond) => page.evaluate(async (src) => { const G = globalThis.__ALLPOL__.game; const f = new Function('G', `return (${src})(G)`); for (let i = 0; i < 60 && !f(G); i++) { await G.holdWeek(); G.nextWeek(); } return f(G); }, cond.toString());

    // ------------------------------------------------------------ before the game
    await look('title');
    await go('#new/full/1', '.ui-life', 'new/1');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await go('#new/full/5', '[data-action="take-oath"]', 'new/5');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });

    // ------------------------------------------------------------ the first turn
    await look('thread');
    // the sunburst card, alone on the screen, in both looks at both widths (it once kept dark type on a night card)
    for (const [w, h] of WIDTHS) {
      await page.setViewportSize({ width: w, height: h });
      for (const lk of LOOKS) {
        await setLook(lk, `burst @${w}`);
        for (const tone of ['blue', 'red', 'green', 'gold']) {
          await page.evaluate(async (tn) => {
            document.getElementById('t-no-overlays')?.remove();
            if (!document.getElementById('t-burst-only')) { const st = document.createElement('style'); st.id = 't-burst-only'; st.textContent = '#ui-root, #ui-toasts { visibility: hidden !important; } .ui-burst, .ui-burst * { animation: none !important; transition: none !important; opacity: 1 !important; }'; document.head.appendChild(st); }
            const m = await import(new URL('ui/kit/delight.js', location.href));
            document.querySelectorAll('.ui-burst').forEach((x) => x.remove());
            const el = m.sunburst('Sworn in!', { moment: 'sworn', tone: tn, sub: 'Member of Parliament for Peterborough' });
            if (el) el.replaceWith(el.cloneNode(true));   // its own timer would take it away mid-measure
          }, tone);
          await page.waitForTimeout(60);
          assert.equal(await page.locator('.ui-burst-word').count(), 1, 'a sunburst is up to be measured');
          const r = await audit(page, { families: FAMILIES });
          checked += r.checked;
          for (const f of r.failures) findings.push({ route: `burst/${tone}`, look: lk, width: w, ...f });
        }
        await page.evaluate(() => { document.querySelectorAll('.ui-burst').forEach((x) => x.remove()); document.getElementById('t-burst-only')?.remove(); });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await setLook('poster', 'after the burst');
    await go('#index', '.ui-main', 'index');
    await scrolledBar('index');
    await go('#board/commons', '.ui-main', 'board/commons');
    await go('#board/bank', '.ui-main', 'board/bank');
    await go('#compose/releases/press_release', '.ui-main textarea', 'compose');
    await go('#pm', '.ui-main', 'pm');
    const convo = await hrefOf('.ui-main a[href^="#pm/"]:not([href="#pm/new"])');
    if (convo) await go(convo, '.ui-main', 'pm/one');
    // a conversation with a line of the player's own in it (their bubble was once dark type on a dark ground)
    await page.evaluate(() => { location.hash = '#pm/new'; });
    await page.waitForSelector('[data-pm-q]');
    await page.fill('[data-pm-q]', 'Kempling'); await page.waitForTimeout(600);
    await page.locator('[data-action="pm-to"]').first().click();
    await page.waitForSelector('[data-action="pm-open"]');
    await page.fill('[data-pm-topic]', 'the whip line on the excise tax');
    await page.click('[data-action="pm-open"]');
    await page.waitForFunction(() => location.hash.startsWith('#pm/t_'));
    await page.fill('[data-pm-text]', 'Bill, Peg Hollis here. My riding is nervous about the gasoline tax. Can we talk before caucus?');
    await page.click('[data-action="pm-send"]');
    await page.waitForFunction(() => document.querySelectorAll('.ap-convo .ap-chat').length >= 2, null, { timeout: 15000 });
    assert.ok(await page.locator('.ap-convo .ap-chat.is-mine').count(), 'the conversation holds a line of the player\'s own');
    await look('pm/talk');
    await go('#office', '.ui-office', 'office');
    await go('#office/aides', '.ui-office', 'office/aides');
    await go('#office/staff', '.ui-office', 'office/staff');
    await go('#intray', '.ui-intray', 'intray');
    await go('#rolodex', '.ui-rolodex', 'people');
    const person = await hrefOf('.ui-rolodex a[href^="#person/"]');
    assert.ok(person, 'the Rolodex links to a person');
    await go(person, '.ui-person', 'person');
    await go('#career', '.ui-career', 'career');
    await go('#polls', '.ui-polls', 'polls');
    await go('#pulse', '.ui-pulse', 'pulse');
    await go('#house', '.ui-house', 'house');
    await scrolledBar('house');
    // Settings with two drawers of the credits open (they stay open through the redraws of the walk)
    await page.evaluate(() => { location.hash = '#settings'; });
    await page.waitForSelector('.pr-credit', { state: 'attached' });
    for (const id of ['photographs-share-alike', 'music-sound', 'fonts']) await page.click(`[data-credits="${id}"] > summary`);
    await go('#settings', '.ui-settings', 'settings');
    assert.equal(await page.locator('.pr-credits[open]').count(), 3, 'the drawers stayed open');
    // the credit lines are there in the words their makers ask for, and a share-alike notice leads to the file it names
    const owed = await page.evaluate(async () => { const c = await (await fetch('assets/credits.json')).json(); const rows = c.groups.flatMap((g) => g.rows).filter((r) => r.credit_line); return Promise.all(rows.map(async (r) => { const li = document.querySelector(`[data-credit="${r.id}"]`); const f = [...li.querySelectorAll('a')].find((a) => a.textContent.startsWith('assets/')); return { id: r.id, line: li.textContent.includes(r.credit_line), file: r.share_alike_notice ? (await fetch(f.href, { method: 'HEAD' })).ok : true }; })); });
    assert.ok(owed.length >= 6, `${owed.length} credit lines`);
    assert.deepEqual(owed.filter((x) => !x.line || !x.file), []);

    // ------------------------------------------------------------ the turn in review
    await page.evaluate(async () => { await globalThis.__ALLPOL__.game.holdWeek(); });
    await go('#wrap', '.ui-wrap', 'wrap');
    await page.evaluate(() => { globalThis.__ALLPOL__.game.nextWeek(); });
    await go('#news', '.ui-main', 'news');
    const paper = await hrefOf('.ui-main a[href^="#news/paper/"]');
    assert.ok(paper, 'the newsstand links to a paper');
    await go(paper, '.ui-main', 'news/paper');
    await go('#news/tv', '.ui-main', 'news/tv');

    // ------------------------------------------------------------ a sitting week: Question Period and a division
    assert.ok(await until((G) => G.live('qp').sitting), 'a sitting week');
    await go('#qp', '.ui-qp', 'qp');
    for (let i = 0; i < 14 && !(await page.$('#qp-turn')); i++) await page.click('[data-action="live-next"]');
    await look('qp/turn');
    assert.ok(await until((G) => (G.state.house.divisions || []).length > 0), 'a division is recorded');
    await go('#board/division', '.ui-main', 'board/division');
    const div = await hrefOf('.ui-main a[href^="#thread/div-"]');
    assert.ok(div, 'a recorded division has a thread');
    await go(div, '.ui-main', 'thread/division');

    // ------------------------------------------------------------ a general election: the night and the results
    await page.evaluate(async () => { const S = globalThis.__ALLPOL__; const m = await import(new URL('engine/continuity.js', location.href)); m.callElection(S.game.state, S.world, { weeks: 5 }); });
    assert.ok(await until((G) => !G.state.flags.campaign), 'the election is held');
    await go('#night', '.ui-night', 'night');
    for (let i = 0; i < 6 && (await page.$('.ui-night [data-action="live-next"]')); i++) await page.click('.ui-night [data-action="live-next"]');
    await page.waitForFunction(() => !!document.querySelector('.ui-night a[href^="#results/"]'));
    await look('night/done');
    await go('#results', '.ui-results', 'results');
  } finally {
    await browser.close().catch(() => {});
    await srv.close().catch(() => {});
  }
  if (process.env.CONTRAST_DUMP) writeFileSync(process.env.CONTRAST_DUMP, JSON.stringify(findings, null, 1));
  if (process.env.REALISM_DUMP) writeFileSync(process.env.REALISM_DUMP, JSON.stringify({ all: real.all(), drawn: real.drawn(), unseen: real.unseen(), problems: real.problems() }, null, 1));
  // every stop was measured in both looks at both widths, and the page said so itself each time
  const want = WIDTHS.flatMap(([w]) => LOOKS.map((lk) => `${w} ${lk}`));
  const short = audited.filter((a) => want.some((x) => !a.seen.includes(x)) || a.seen.length !== want.length).map((a) => `${a.route}: ${a.seen.join(', ') || 'nothing'}`);
  const line = (f) => `${f.route} @${f.width} ${f.look}: ${f.path}${f.need ? ` | "${f.text}" ${f.fg} on ${f.bg} = ${f.ratio} (needs ${f.need}, ${f.size}px, ${f.how})` : ` | ${f.text}`}`;
  console.log(`contrast: ${stops.length} screens x ${WIDTHS.length} widths x ${LOOKS.length} looks; ${short.length ? `${short.length} stops NOT audited in both looks` : `both looks audited at every stop (${audited.length} of ${stops.length})`}; ${checked} pieces of text checked (${sampled} against sampled pixels)`);
  console.log(real.line());
  assert.deepEqual(problems, []);
  assert.equal(audited.length, stops.length, 'every stop was audited');
  assert.deepEqual(short, [], 'every stop is audited in both looks at both widths');
  assert.deepEqual(scrolled, ['index poster', 'index night', 'house poster', 'house night'], 'the menu bar over a light page and over a dark one, in both looks');
  assert.deepEqual(real.problems(), [], 'realism: drawn art outside the ratchet, a native-looking control, or the stage disturbed');
  assert.equal(findings.length, 0, `${findings.length} contrast or overflow findings:\n${[...new Set(findings.map(line))].slice(0, 80).join('\n')}`);
});
