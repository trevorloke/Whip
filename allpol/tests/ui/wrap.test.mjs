// The turn in review (batch 5, item 7): one screen for the player first (what they did, the turn in numbers counting up,
// what people did about it and why, the one thing that needs them, the Game Master's word, the key to go on), then the
// ledger, the Commentariat as column heads and the front page folded at the fold. Run alone: node --test tests/ui/wrap.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function startGame(page, srv, weeks) {
  await page.goto(`${srv.url}?gm=desk&seed=31`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
  await page.evaluate(async (n) => { const G = globalThis.__ALLPOL__.game; for (let i = 0; i < 60 && G.state.week < n; i++) { await G.holdWeek(); G.nextWeek(); } }, weeks);
}

test('the turn in review: the player\'s numbers on the first screen at 390, the ledger, the columns, the folded paper', { timeout: 300000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await startGame(page, srv, 4);
    await page.evaluate(() => { location.hash = '#office/end'; });
    await page.waitForSelector('[data-action="commit-week"]');
    await page.click('[data-action="commit-week"]');
    await page.waitForFunction(() => location.hash.startsWith('#wrap/'), null, { timeout: 60000 });
    await page.waitForSelector('.ui-wrap[data-current]');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    const first = await page.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
      return { nums: r('.sb-wrapnums'), n: document.querySelectorAll('.sb-wrapnums .sb-wrapnum').length, keys: document.querySelectorAll('.ui-main [data-action="next-week"]').length, h: innerHeight, deck: document.querySelector('.ui-wrap-deck')?.textContent || '' };
    });
    assert.ok(first.nums, 'the turn in numbers, a typed table');
    assert.ok(first.n >= 1 && first.n <= 4, `one to four rows (${first.n})`);
    assert.ok(first.nums.bottom <= first.h, `the player's own results are on the first screen at 390 (${Math.round(first.nums.bottom)} of ${first.h})`);
    assert.equal(first.keys, 1, 'one red key: On to the next turn');
    assert.ok(first.deck.trim().split(/\s+/).length > 12, `the summary says what the turn was: ${first.deck}`);
    await noDeadKey(page);
    // what people did about the player, and why: a name and a line each, never an empty row, and no sentence twice
    const people = await readPeople(page);
    assert.ok(people.rows.length >= 1 && people.rows.length <= 5, `one to five people (${people.rows.length})`);
    assert.equal(people.title, 'What they did about it');
    for (const x of people.rows) { assert.ok(x.name.length > 2 && x.text.split(/\s+/).length > 8 && x.text.startsWith(x.name) && x.mark > 0 && x.inside, JSON.stringify(x)); }
    assert.equal(new Set(people.rows.map((x) => x.text)).size, people.rows.length);
    // the ledger panel sizes to its own content; the paper is folded until opened
    const led = await page.evaluate(() => { const l = document.querySelector('.ui-wrap-ledger'); return l ? { w: l.getBoundingClientRect().width, main: document.querySelector('.ui-main').getBoundingClientRect().width } : null; });
    assert.ok(led && led.w <= led.main + 1, 'the ledger panel fits the page');
    if (await page.locator('[data-action="wrap-open-paper"]').count()) {
      assert.equal(await page.locator('.ui-fold.is-folded').count(), 1, 'the front page is folded at the fold');
      assert.deepEqual(await emptyFrames(page), [], 'no empty picture frame above the fold');
      await page.click('[data-action="wrap-open-paper"]');
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.ui-fold.is-folded').count(), 0, 'Open the paper unfolds it');
      assert.equal(await page.getAttribute('[data-action="wrap-open-paper"]', 'aria-expanded'), 'true');
    }
    const cols = await page.locator('.np-comm .np-col').count();
    if (cols) assert.ok(await page.locator('.np-comm .np-col .ap-face').count() >= 1, 'columnists drawn at the head of their columns');
    // the line pulled out of a column is the columnist's own, and not the one that stands right below it
    for (const c of await page.locator('.np-comm .np-col').evaluateAll((els) => els.map((x) => ({ pull: x.querySelector('.np-pull')?.textContent.trim() || '', first: x.querySelector(':scope > p')?.textContent.trim() || '' })))) { assert.ok(!c.pull || !c.first.startsWith(c.pull), c.pull); assert.doesNotMatch(c.pull, /["\d]/); }
    assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll at 390');
    // an election, budget or convention turn names its event
    const ev = await page.evaluate(async () => { const M = await import(new URL('ui/screens/week.js', location.href)); return [M.turnEvent({ week: 10, election: { headline: 'Tories to form a minority', playerWon: true } }), M.turnEvent({ week: 10, turnWeeks: [9, 10] })]; });
    assert.equal(ev[0].kind, 'election');
    assert.match(ev[0].deck, /Tories to form a minority/);
    assert.equal(ev[0].plate, 'event-election-night');
    assert.equal(ev[1], null, 'a working fortnight names no event');
    // the summary at its full eighty words leaves the numbers on the first screen; on an event turn it follows the event
    const again = async (set) => {
      await page.evaluate(async (x) => { const w = globalThis.__ALLPOL__.game.state.lastWrap; Object.assign(w, x); location.hash = '#index'; await new Promise((r) => setTimeout(r, 300)); location.hash = `#wrap/${w.week}`; }, set);
      await page.waitForSelector('.ui-wrap[data-current]');
      await page.waitForTimeout(300);
      return page.evaluate(() => { window.scrollTo(0, 0); return { decks: [...document.querySelectorAll('.ui-wrap-deck')].map((x) => x.textContent), nums: document.querySelector('.sb-wrapnums').getBoundingClientRect().bottom, h: innerHeight, people: document.querySelectorAll('.ui-people').length, event: document.querySelector('.ui-wrap').dataset.event || null }; });
    };
    const long = `${'You asked the minister in writing for one thing and had no date, and people at home noticed. '.repeat(4)}Four people wait for a call from you.`;
    assert.equal(long.split(/\s+/).length, 80);
    const full = await again({ summary: long, people: [] });
    assert.ok(full.nums <= full.h, `the numbers stay on the first screen under a full summary (${Math.round(full.nums)} of ${full.h})`);
    assert.equal(full.people, 0, 'with nobody to tell of there is no panel');
    const event = await again({ election: { headline: 'Tories to form a minority', playerWon: true } });
    assert.equal(event.event, 'election');
    assert.equal(event.decks.length, 2, 'the event, then what the player did');
    assert.match(event.decks[0], /Tories to form a minority/);
    assert.equal(event.decks[1], long);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForTimeout(400);
    assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll at 1280');
    assert.deepEqual(await emptyFrames(page), [], 'no empty picture frame above the fold at 1280');
    // wherever the fold falls, no heading of the side column stands above it with all of its lines below
    const bare = await page.evaluate(async () => {
      const { foldCut } = await import(new URL('ui/screens/week.js', location.href)), fold = document.querySelector('.ui-wrap .ui-fold.is-folded'), out = [];
      const own = (x) => [...x.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()), seen = (x) => getComputedStyle(x).visibility !== 'hidden';
      for (let h = 240; h <= 960; h += 12) {
        fold.style.height = `${h}px`; fold.style.maxHeight = `${h}px`; foldCut(fold);
        for (const hd of fold.querySelectorAll('.ap-fp-side h3, .ap-fp-side h4')) {
          const lines = [...hd.parentElement.querySelectorAll('*')].filter((x) => x !== hd && !hd.contains(x) && own(x));
          if (seen(hd) && lines.length && !lines.some(seen)) out.push(`${h} px: ${hd.textContent}`);
        }
      }
      fold.style.height = fold.style.maxHeight = ''; foldCut(fold);
      return { out, heads: fold.querySelectorAll('.ap-fp-side h3, .ap-fp-side h4').length };
    });
    assert.ok(bare.heads > 0, 'the paper has a side column');
    assert.deepEqual(bare.out, []);
    // opened, the paper has no blank column, even under a lead of one paragraph
    await page.evaluate(() => { const w = globalThis.__ALLPOL__.game.state.lastWrap; w.reveal = structuredClone(w.reveal); w.reveal.lead.body = w.reveal.lead.body.slice(0, 1); w.reveal.lead.photo = null; });
    await again({});
    await page.click('[data-action="wrap-open-paper"]');
    await page.waitForTimeout(400);
    const feet = await page.evaluate(() => { const b = (q) => document.querySelector(`.ui-wrap [data-fp-grid] > ${q}`).getBoundingClientRect(); const l = b('.ap-fp-lead'), r = b('.ap-fp-side'); return { gap: Math.round(Math.abs(l.bottom - r.bottom)), beside: r.left > l.left + 50 }; });
    assert.ok(feet.beside && feet.gap <= 200, `a blank column of ${feet.gap} px`);
    await noDeadKey(page);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

test('while you were away: the weeks in words, who did what about it and why, and one key that goes on', { timeout: 300000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await startGame(page, srv, 4);
    await page.evaluate(() => { location.hash = '#office/end'; });
    await page.click('[data-action="commit-week"]');
    await page.waitForSelector('.ui-wrap[data-current]', { timeout: 60000 });
    await page.click('.ui-main a[href="#ff"]');
    await page.click('[data-action="run-ff"]');
    await page.waitForSelector('.ui-ff .ui-ffweeks', { timeout: 120000 });
    const got = await page.evaluate(() => ({ head: document.querySelector('.ui-pagehead p')?.textContent || '', empty: [...document.querySelectorAll('.ui-main p, .ui-main li, .ui-main section')].filter((x) => !x.textContent.trim() && !x.querySelector('svg,img')).length, keys: document.querySelectorAll('.ui-main [data-action="next-week"]').length }));
    assert.ok(got.head.split(/\s+/).length > 12, `the weeks in words: ${got.head}`);
    assert.equal(got.empty, 0, 'no empty paragraph, row or panel');
    assert.equal(got.keys, 1);
    const people = await readPeople(page);
    assert.ok(people.rows.length >= 1, 'somebody did something about it in all those weeks');
    for (const x of people.rows) assert.ok(x.text.startsWith(x.name) && x.text.split(/\s+/).length > 8 && x.mark > 0, JSON.stringify(x));
    // the page is drawn again when the phone is turned: the report is still there, and the weeks are not on offer twice
    const report = () => page.evaluate(() => ({ people: document.querySelectorAll('.ui-people li').length, weeks: document.querySelectorAll('.ui-ffweeks li').length, again: document.querySelectorAll('[data-action="run-ff"]').length }));
    const first = await report();
    for (const [width, height] of [[390, 844], [844, 390], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      assert.deepEqual(await report(), first, `${width} by ${height}`);
    }
    // a look at one of the weeks and back
    await page.click('.ui-ffweeks a');
    await page.waitForSelector('.ui-wrap');
    await page.goBack();
    await page.waitForSelector('.ui-ff .ui-ffweeks');
    assert.deepEqual(await report(), first);
    await page.click('.ui-main [data-action="next-week"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.phase === 'open' && location.hash === '#index');
    // once the next turn has begun, its page has no key that does nothing
    await page.evaluate(() => { location.hash = '#ff/report'; });
    await page.waitForSelector('.ui-ff');
    assert.equal(await page.locator('.ui-main [data-action="next-week"], .ui-main [data-action="run-ff"]').count(), 0);
    assert.ok(await page.locator('.ui-ff .ui-endbar a').count() >= 1, 'and a way on');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

/** The panel as the player sees it: its title, and for each row the name, the whole line, the mark beside it and whether both stand inside the page. */
const readPeople = (page) => page.evaluate(() => {
  const box = document.querySelector('.ui-people');
  return { title: box?.querySelector('h2')?.textContent || null, rows: [...document.querySelectorAll('.ui-people li')].map((li) => {
    const mark = li.querySelector('.ui-people-mark .ap-face')?.getBoundingClientRect(), main = document.querySelector('.ui-main').getBoundingClientRect();
    return { name: li.querySelector('.ui-people-name')?.textContent || '', text: li.querySelector('p')?.textContent || '', mark: mark?.width || 0, inside: !!mark && mark.left >= main.left && mark.right <= main.right };
  }) };
});
/** Beside the review the way on is the same key again, not a link to the page the player is on; on every other page it leads to the review. */
async function noDeadKey(page) {
  const beside = () => page.evaluate(() => [...document.querySelectorAll('.pr-strip-end, .ui-sidecard--hours .ui-btn')].map((x) => ({ text: x.textContent.trim(), href: x.getAttribute('href'), act: x.dataset.action || null })));
  const back = await page.evaluate(() => location.hash);
  for (const x of await beside()) assert.deepEqual(x, { text: 'On to the next turn ›', href: null, act: 'next-week' });
  assert.ok((await beside()).length >= 1);
  await page.evaluate(() => { location.hash = '#news'; });
  await page.waitForSelector('.ui-news, .ui-main');
  await page.waitForTimeout(300);
  for (const x of await beside()) assert.deepEqual(x, { text: 'The turn in review', href: back, act: null });
  await page.evaluate((h) => { location.hash = h; }, back);
  await page.waitForSelector('.ui-wrap[data-current]');
  await page.waitForTimeout(300);
}
/** Picture frames that stand above the fold with nothing to see in them. */
const emptyFrames = (page) => page.evaluate(() => {
  const fold = document.querySelector('.ui-wrap .ui-fold.is-folded');
  if (!fold) return [];
  const cut = fold.getBoundingClientRect().bottom, seen = (x) => getComputedStyle(x).visibility !== 'hidden';
  return [...fold.querySelectorAll('.ap-face-img, .np-pic .pl')].filter((f) => f.getBoundingClientRect().top < cut && seen(f) && ![...f.querySelectorAll('svg, img')].some(seen)).map((f) => f.className);
});
