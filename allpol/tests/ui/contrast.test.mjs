// The guard rail for the look of the game (owner feedback 7 Dec: "black-on-black unreadable text"): one seeded desk
// game is walked through every main screen at phone width (390) and desktop width (1280), in the day look and the
// night look, and every visible piece of text must reach WCAG AA contrast against what is painted behind it
// (tests/ui/_contrast.mjs). No page may scroll sideways, and no text may be set outside the four font families. Run alone: node --test tests/ui/contrast.test.mjs
// CONTRAST_DUMP=<file> writes every finding as JSON (for looking at, never read by the test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { audit, knownFor } from './_contrast.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

const WIDTHS = [[390, 844], [1280, 800]];
const LOOKS = ['poster', 'night'];
// the four families of the print look (style bible 4): no text may be set in anything else
const FAMILIES = ['Archivo', 'Newsreader', 'Courier Prime', 'UnifrakturMaguntia'];

// Findings that are known and not yet fixed: skipped, but printed on every run. { selector, route, look } where
// selector is a piece of the finding's path, and route or look may be '*'. Later work deletes entries; an entry
// that no longer matches anything is printed as stale.
const KNOWN = [
  { selector: 'g > text', route: 'house', look: '*' },
  { selector: 'svg.ap-chamber.ap-chamber--portrait > text', route: 'house', look: '*' },
  { selector: 'svg.ap-chamber.ap-chamber--portrait > text.ap-speaker-label', route: 'house', look: '*' },
  { selector: 'details.ui-prop-more > summary', route: 'office', look: 'night' },
  { selector: 'div > b', route: 'office', look: 'night' },
  { selector: 'div > p', route: 'office', look: 'night' },
  { selector: 'p.ui-prop-alts > span', route: 'office', look: 'night' },
  { selector: 'div.ap-meter.ap-meter--regard > span.ap-meter-text', route: 'people', look: '*' },
  { selector: 'g.ap-prov-label > text', route: 'pulse', look: '*' },
  { selector: 'svg.ap-emblem.ap-emblem--badge > text', route: 'pulse', look: '*' },
  { selector: 'ol.ui-live-order > li.is-done', route: 'qp/turn', look: 'poster' },
  { selector: 'g.ap-prov-label > text', route: 'results', look: '*' },
  { selector: 'div.ui-title-card > h1.ui-title-name.ui-wordmark', route: 'title', look: 'poster' },
  { selector: 'li > span.ap-rstamp.ap-rstamp--rumour', route: 'wrap', look: '*' },
];

test('every screen reads at AA contrast at 390 and 1280, day and night, and none scrolls sideways', { timeout: 900000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  const findings = [];
  const used = new Set();
  let checked = 0, sampled = 0;
  const stops = [];
  try {
    await page.goto(`${srv.url}?gm=desk&seed=31`);
    await page.waitForSelector('.ui-title');
    const setLook = (look) => page.evaluate(async (lk) => { const m = await import(new URL('ui/core.js', location.href)); m.setPref('theme', lk); const S = globalThis.__ALLPOL__; S.keepScroll = true; await S.render(); }, look);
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
      for (const [w, h] of WIDTHS) {
        await page.setViewportSize({ width: w, height: h });
        for (const lk of LOOKS) {
          await setLook(lk);
          await page.waitForTimeout(120);
          const r = await audit(page, { families: FAMILIES });
          checked += r.checked; sampled += r.sampled;
          const where = { route, look: lk, width: w };
          const all = [...r.failures, ...r.fonts.map((f) => ({ path: f.path, text: `"${f.text}" is set in ${f.family}, not one of the four families`, ratio: 0, need: 0 })), ...(r.overflow ? [{ path: 'overflow', text: `the page is ${r.overflow.scrollWidth}px wide in a ${r.overflow.innerWidth}px window`, ratio: 0, need: 0 }] : [])];
          for (const f of all) { const ks = knownFor(KNOWN, f, where); for (const k of ks) used.add(k); findings.push({ ...where, ...f, known: ks.length > 0 }); }
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await setLook('poster');
      if (process.env.CONTRAST_TIMES) console.log(`  ${route}: ${Date.now() - t0} ms`);
    };
    const go = async (hash, sel, name) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(200); await look(name || hash.slice(1)); };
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
    await go('#index', '.ui-main', 'index');
    await go('#board/commons', '.ui-main', 'board/commons');
    await go('#board/bank', '.ui-main', 'board/bank');
    await go('#compose/releases/press_release', '.ui-main textarea', 'compose');
    await go('#pm', '.ui-main', 'pm');
    const convo = await hrefOf('.ui-main a[href^="#pm/"]:not([href="#pm/new"])');
    if (convo) await go(convo, '.ui-main', 'pm/one');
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
    await go('#settings', '.ui-settings', 'settings');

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
  const line = (f) => `${f.route} @${f.width} ${f.look}: ${f.path}${f.need ? ` | "${f.text}" ${f.fg} on ${f.bg} = ${f.ratio} (needs ${f.need}, ${f.size}px, ${f.how})` : ` | ${f.text}`}`;
  const fresh = findings.filter((f) => !f.known);
  const skipped = findings.length - fresh.length;
  console.log(`contrast: ${stops.length} screens x ${WIDTHS.length} widths x ${LOOKS.length} looks; ${checked} pieces of text checked (${sampled} against sampled pixels)`);
  if (KNOWN.length) {
    console.log(`KNOWN, skipped (${KNOWN.length} entries covering ${skipped} findings):`);
    for (const k of KNOWN) console.log(`  ${used.has(k) ? '' : 'STALE '}${k.route} ${k.look}: ${k.selector}`);
  }
  assert.deepEqual(problems, []);
  assert.equal(fresh.length, 0, `${fresh.length} new contrast or overflow findings:\n${[...new Set(fresh.map(line))].slice(0, 80).join('\n')}`);
});
