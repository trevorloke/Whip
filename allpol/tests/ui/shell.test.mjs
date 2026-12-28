// The shell (ui/app.js, ui/kit/wire.js, ui/screens/side.js, ui/styles/shell.css): the poster header on the index
// only and a slim nameplate everywhere else; the Wire as one stepping teletype line; the margin beside the page on
// a wide screen and behind a strip and a drawer on a narrow one; the test card before the game has loaded.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { audit } from './_contrast.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

async function start(width) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height: width > 1000 ? 800 : 844 } })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.goto(`${srv.url}?gm=desk&seed=31`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async () => {
    const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher');
    globalThis.__ALLPOL__.creation = { ...a.choices };
    location.hash = '#new/full/5';
  });
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
  return { page, problems, close: async () => { await browser.close(); await srv.close(); } };
}
const go = async (page, hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
const look = (page, lk) => page.evaluate(async (l) => { const m = await import(new URL('ui/core.js', location.href)); m.setPref('light', l === 'night' ? 'lamp' : 'day'); await globalThis.__ALLPOL__.render(); }, lk);
const now = (page) => page.evaluate(() => [...document.querySelectorAll('.ui-wire-item')].findIndex((x) => x.hasAttribute('data-now')));

test('before the game has loaded the page shows the test card, and so does the "updated" notice', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const root = html.slice(html.indexOf('<div id="ui-root"'), html.indexOf('<div id="ui-toasts"'));
  assert.match(root, /class="pr-testcard"[\s\S]*pr-testcard-bars[\s\S]*AllPol[\s\S]*Please stand by/);
  assert.match(html, /class="pr-testcard ui-reload"[\s\S]*AllPol was updated[\s\S]*data-reload/);
  assert.doesNotMatch(html, /ui-loading/);
  assert.match(html, /print\.css">\s*<link rel="stylesheet" href="ui\/styles\/shell\.css">/, 'shell.css is linked right after print.css');
});

for (const width of [390, 1280]) {
  const narrow = width < 1000;
  test(`the shell at ${width}px: nameplate, section index, margin${narrow ? ', strip and drawer' : ''}`, async () => {
    const t = await start(width);
    const { page } = t;
    try {
      // a page other than the index: the slim nameplate, never the poster
      await go(page, '#board/commons', '.ui-board, .ui-subforums, #ui-main');
      assert.equal(await page.locator('.ui-hero, .pr-hero').count(), 0, 'no poster header anywhere');
      const plate = page.locator('header.pr-plate');
      const h = (await plate.boundingBox()).height;
      assert.ok(narrow ? h <= 96 : h <= 60, `the nameplate is ${h}px high`);
      const folio = await page.locator('.pr-plate-folio').innerText();
      assert.match(folio, /4–17 June 1979/);
      assert.match(folio, /31st Parliament/);
      assert.match(folio, /recess|sits|sitting/i);
      if (!narrow) assert.match(folio, /\d+ h free/);
      // the typed date, the player's name in gilt, and the sound key beside Home and Settings
      const type = await page.evaluate(() => { const q = (s) => getComputedStyle(document.querySelector(`.pr-plate ${s}`)); return { date: q('.pr-plate-date').fontFamily, name: document.querySelector('.pr-plate-who').textContent.trim(), player: globalThis.__ALLPOL__.game.state.player.name, gilt: q('.pr-plate-who').color, brass: document.querySelectorAll('.pr-plate .m-brass').length, sound: document.querySelector('.pr-plate [data-action="sound-key"]').getAttribute('role') }; });
      assert.match(type.date, /Courier Prime/);
      assert.equal(type.name, type.player, 'the name in the header is the player');
      assert.equal(type.gilt, 'rgb(226, 177, 60)');
      assert.equal(type.brass, 0, 'no brass on the rail');
      assert.equal(type.sound, 'switch');
      // (a phone's rail is one row: Settings is on the More card there)
      assert.equal(await page.locator('.pr-plate .ui-setbtn').isVisible(), !narrow);
      if (narrow) assert.ok((await page.locator('.pr-plate').boundingBox()).height <= 60, 'one row');
      for (const [sel, href, word] of [['.ui-homebtn', '#title', 'Home'], ...(narrow ? [] : [['.ui-setbtn', '#settings', 'Settings']]), ['.pr-plate-mark', '#index', 'AllPol']]) {
        const k = page.locator(`.pr-plate ${sel}`);
        assert.equal(await k.getAttribute('href'), href);
        assert.equal((await k.innerText()).trim(), word, 'the key says its word');
        const b = await k.boundingBox();
        assert.ok(b.width >= 44 && b.height >= (sel === '.pr-plate-mark' ? 36 : 44), `${sel} is a key one can hit (${b.width}x${b.height})`);
      }
      // the section index: six entries, the one for this page marked, the mark not carried by colour alone
      assert.equal(await page.locator('.ui-tabs .ui-tab').count(), 6);
      assert.equal(await page.locator('.ui-tabs .ui-tab[aria-current="page"]').getAttribute('href'), '#index');
      const tabs = await page.evaluate(() => { const on = document.querySelector('.ui-tab.is-on'); const cs = getComputedStyle(on); return { pos: getComputedStyle(on.parentElement).position, bg: cs.backgroundColor, shadow: cs.boxShadow, words: [...document.querySelectorAll('.ui-tab')].map((x) => [...x.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim()), drawn: document.querySelectorAll('.ui-tab svg, .ui-tab img, .ui-tab canvas').length }; });
      assert.deepEqual(tabs.words, ['Hill', 'Office', 'Calls', 'News', 'House', 'More'], 'five words and More');
      assert.equal(tabs.drawn, 0, 'and no pictograms');
      if (narrow) assert.equal(tabs.pos, 'fixed', 'a bar at the foot of a phone');
      assert.match(tabs.shadow, /inset/, 'a rule marks the section as well as the gilt');
      await page.click('[data-action="more"]');
      assert.ok(await page.locator('#ui-more a[href="#rolodex"]').isVisible(), 'More opens');
      await page.keyboard.press('Escape');
      assert.ok(await page.locator('#ui-more').isHidden());

      if (narrow) {
        // the page is under half its former height (3780px before the margin moved into the drawer)
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        assert.ok(height < 1890, `a board page at 390 is ${height}px high`);
        assert.equal(await page.locator('.ui-layout > .ui-side').count(), 0, 'the margin is not appended to the page');
        // the strip: hours, the desk count, End the turn; each does something
        const strip = page.locator('.pr-strip');
        assert.match(await strip.innerText(), /\d+\s*h free[\s\S]*on your desk[\s\S]*End the turn/i);
        const desk = page.locator('[data-action="margin"]');
        assert.equal(await desk.getAttribute('aria-expanded'), 'false');
        assert.ok(await page.locator('#pr-drawer').isHidden());
        await desk.click();
        assert.equal(await desk.getAttribute('aria-expanded'), 'true');
        assert.ok(await page.locator('#pr-drawer .ui-sidecard--notes').isVisible(), 'the drawer opens with the margin in it');
        for (const lk of ['poster', 'night']) {
          await look(page, lk);
          await page.waitForFunction(() => !document.querySelector('.ui-toast'), null, { timeout: 15000 }); // a slip on the rail is read on its own (tests/ui/dialog.test.mjs)
          await page.click('[data-action="margin"]');
          await page.evaluate(() => Promise.all(document.querySelector('#pr-drawer').getAnimations().map((a) => a.finished)));
          const r = await audit(page);
          const bad = r.failures.filter((f) => /pr-drawer|pr-strip|pr-plate|ui-wire|ui-tab|ui-foot/.test(f.path));
          assert.deepEqual(bad.map((f) => `${f.path} ${f.text} ${f.fg} on ${f.bg} ${f.ratio}`), [], `the shell and the open drawer read at AA (${lk})`);
          assert.equal(r.overflow, null, 'no sideways scroll with the drawer open');
        }
        await look(page, 'poster');
        await page.click('[data-action="margin"]');
        await page.keyboard.press('Escape');
        assert.ok(await page.locator('#pr-drawer').isHidden(), 'Escape shuts the drawer');
        assert.equal(await page.evaluate(() => document.activeElement?.dataset.action), 'margin', 'and focus is back on its key');
        await page.click('[data-action="margin"]');
        await page.click('#pr-drawer a[href="#intray"]');
        await page.waitForSelector('.ui-intray');
        assert.ok(await page.locator('#pr-drawer').isHidden(), 'a new page starts with the drawer shut');
        await page.click('.pr-strip-hours');
        await page.waitForSelector('.ui-office');
        await page.click('.pr-strip-end');
        await page.waitForSelector('.ui-endweek');
      } else {
        assert.equal(await page.locator('.pr-strip').count(), 0, 'no strip beside a margin');
        const rail = await page.evaluate(() => { const a = document.querySelector('.ui-layout > .ui-side'); const cs = getComputedStyle(a); return { pos: cs.position, max: cs.maxHeight, over: cs.overflowY, boxed: [...a.querySelectorAll('.ui-sidecard')].filter((c) => { const s = getComputedStyle(c); return parseFloat(s.borderLeftWidth) > 0 || s.boxShadow !== 'none'; }).length }; });
        assert.deepEqual(rail, { pos: 'sticky', max: 'none', over: 'visible', boxed: 0 }, 'beside any page but the index the margin is the turn alone, sticky: no box, no inner scroll');
        assert.equal(await page.locator('.ui-layout > .ui-side .ui-who, .ui-layout > .ui-side .ui-activity').count(), 0, 'People to know and the boards live on the Hill index only');
        assert.equal(await page.locator('.ui-layout > .ui-side .ui-sidecard--hours a[href="#office/end"]').count(), 1, 'the turn and End the turn stay');
      }

      // the index keeps the same nameplate, the season's photograph on the stage above it and the whole margin
      // Settings names the light in the story's own words, and holds it either way
      await go(page, '#settings', '.ui-settings');
      assert.deepEqual(await page.locator('input[data-pref="light"]').evaluateAll((els) => els.map((x) => [x.value, x.closest('label').innerText.trim()])), [['follow', 'Follow the day'], ['day', 'Always daylight'], ['lamp', 'Always lamplight']]);
      await page.check('input[data-pref="light"][value="lamp"]');
      await page.waitForFunction(() => document.documentElement.dataset.look === 'night');
      await page.check('input[data-pref="light"][value="follow"]');
      await page.waitForFunction(() => document.documentElement.dataset.look === 'poster');
      await go(page, '#index', '.ui-boards');
      await page.waitForFunction(() => { const i = document.querySelector('#stage .st-plate.is-up img'); return i && i.complete && i.naturalWidth > 0 && !document.documentElement.classList.contains('is-arriving') && !document.getElementById('stage').classList.contains('is-pull'); });
      const shot = await page.evaluate(() => ({ plate: document.getElementById('stage').dataset.plate, cut: document.documentElement.dataset.shot, gap: Math.round(document.querySelector('.st-gap').getBoundingClientRect().height), rail: Math.round(document.querySelector('.pr-plate').getBoundingClientRect().top + scrollY) }));
      assert.deepEqual([shot.plate, shot.cut], ['hill-summer', 'strip']);
      assert.ok(shot.gap >= 150 && Math.abs(shot.gap - shot.rail) <= 1, `the nameplate is the edge under the shot (${JSON.stringify(shot)})`);
      assert.equal(await page.locator('.pr-plate').count(), 1, 'one nameplate on every screen, the index too');
      assert.equal(await page.locator('.ui-datecard').count(), 0, 'no boxed date card repeating the margin');
      assert.equal(await page.locator('.pr-strip').count(), 0);
      assert.ok(await page.locator('.ui-layout > .ui-side .ui-sidecard--hours').isVisible());
      const who = page.locator('.ui-layout > .ui-side .ui-who li');
      assert.ok(await who.count() >= 1 && await who.count() <= 4, 'People to know: four at most');
      assert.equal(await page.locator('.ui-layout > .ui-side a.ui-who-more[href="#rolodex"]').count(), 1, 'with a way to the Rolodex');
      assert.equal(await page.locator('.ui-foot').innerText().then((x) => /fiction/i.test(x)), false, 'no notice in the footer');
      assert.equal(await page.locator('.ui-foot a[href="#settings"]').count(), 1);
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });

  test(`the Wire at ${width}px: one line that steps, waits for a reader, and links to its stories`, async () => {
    const t = await start(width);
    const { page } = t;
    try {
      await page.evaluate(() => { globalThis.__bells = 0; document.addEventListener('allpol:moment', (e) => { if (e.detail.name === 'wire-urgent') globalThis.__bells++; }); });
      // a second turn, so the papers have headlines
      await page.evaluate(async () => { await globalThis.__ALLPOL__.game.endWeek(); });
      const hold = (ms) => page.evaluate(async (v) => { const m = await import(new URL('ui/kit/wire.js', location.href)); m.WIRE.hold = v; await globalThis.__ALLPOL__.render(); }, ms);
      await go(page, '#board/commons', '.ui-wire');
      // a bulletin rings the bell once, whatever is drawn again after it (the moment goes through the one event seam)
      const bulletins = await page.locator('.ui-wire-item[data-bulletin]').count();
      assert.ok(bulletins >= 1, 'the week has a bulletin');
      assert.match(await page.locator('.ui-wire-item[data-bulletin]').first().innerText(), /^Bulletin:/);
      const paper = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.ui-wire')); return { font: c.fontFamily, ink: c.color }; });
      assert.match(paper.font, /Courier Prime/, 'typed on the roll');
      await hold(60000); await hold(6000);
      assert.equal(await page.evaluate(() => globalThis.__bells), 1, 'once for the bulletin, not once for each redraw');
      const n = await page.locator('.ui-wire-item').count();
      assert.ok(n >= 3, `${n} headlines on the Wire`);
      assert.equal(await page.locator('.ui-wire-item[data-now]').count(), 1, 'one headline on the line');
      assert.equal(await now(page), 0);
      assert.equal(await page.locator('.ui-wire-track, .ui-wire-run[aria-hidden]').count(), 0, 'no marquee track');
      // the first headline is whole: nothing is typing, nothing is clipped off the right edge
      const first = await page.evaluate(() => { const x = document.querySelector('.ui-wire-item[data-now]'); const w = document.querySelector('.ui-wire-window').getBoundingClientRect(); const b = x.getBoundingClientRect(); return { typing: x.hasAttribute('data-typing'), anim: x.getAnimations().length, inside: b.left >= w.left - 0.5 && b.right <= w.right + 0.5 && b.top >= w.top - 0.5 && b.bottom <= w.bottom + 0.5, cut: x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).whiteSpace === 'nowrap', moving: getComputedStyle(x.parentElement).animationName }; });
      assert.deepEqual(first, { typing: false, anim: 0, inside: true, cut: false, moving: 'none' });
      const hWire = (await page.locator('.ui-wire').boundingBox()).height;
      // it steps on its own
      await hold(500);
      await page.mouse.move(width / 2, 600);
      await page.waitForFunction(() => [...document.querySelectorAll('.ui-wire-item')].findIndex((x) => x.hasAttribute('data-now')) === 1, null, { timeout: 4000 });
      assert.equal(await page.locator('.ui-wire-item[data-now][data-typing]').count(), 1, 'the next headline types on');
      assert.equal((await page.locator('.ui-wire').boundingBox()).height, hWire, 'the strip keeps its height');
      // the pointer on the strip holds the line; so does the keyboard
      await page.hover('.ui-wire-window');
      const held = await now(page);
      await page.waitForTimeout(1300);
      assert.equal(await now(page), held, 'it waits while the pointer is on it');
      await page.mouse.move(width / 2, 600);
      await page.waitForFunction((k) => [...document.querySelectorAll('.ui-wire-item')].findIndex((x) => x.hasAttribute('data-now')) !== k, held, { timeout: 4000 });
      await page.evaluate(() => document.querySelectorAll('a.ui-wire-item')[0].focus());
      assert.equal(await now(page), 0, 'a headline reached by keyboard comes onto the line');
      await page.waitForTimeout(1300);
      assert.equal(await now(page), 0, 'and it waits while the keyboard is on it');
      // the Next key steps by hand and says where it is
      await page.click('[data-wire-next]');
      assert.equal(await now(page), 1);
      assert.match(await page.locator('[data-wire-next]').getAttribute('aria-label'), new RegExp(`2 of ${n}`));
      // under reduced motion nothing types and nothing moves until that key is pressed
      await page.evaluate(async () => { const m = await import(new URL('ui/core.js', location.href)); m.setPref('motion', 'reduce'); });
      await hold(300);
      await page.mouse.move(width / 2, 600);
      await page.waitForTimeout(1000);
      assert.equal(await now(page), 0, 'no stepping under reduced motion');
      await page.click('[data-wire-next]');
      assert.equal(await now(page), 1);
      assert.equal(await page.locator('.ui-wire-item[data-typing]').count(), 0);
      // every headline is still a link to its story
      const hrefs = await page.$$eval('.ui-wire-item', (els) => els.map((e) => e.getAttribute('href')));
      assert.ok(hrefs.every((x) => /^#news\//.test(String(x))), `every headline links to the newsstand (${hrefs.join(' ')})`);
      await page.click('.ui-wire-item[data-now]');
      await page.waitForFunction(() => location.hash.startsWith('#news/'));
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}
