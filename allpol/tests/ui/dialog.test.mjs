// The one dialog (ui/kit/dialog.js) and the pink slip (ui/core.js toast): confirm, cancel and Escape; focus is
// held inside the sheet and goes back to the control that asked; nothing native is used; slips come one at a time,
// are laid on the edge of the rail, wait while a staged moment runs and are cleared by a route change; armed stamps never widen the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { audit } from './_contrast.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

async function start(width) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('dialog', (d) => { problems.push(`a native dialog opened: ${d.message()}`); d.dismiss(); });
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
const go = async (page, hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); };
const sheet = '.pr-dialog[role="alertdialog"]';

for (const width of [390, 1280]) {
  test(`the dialog at ${width}px: cancel, Escape and confirm; focus is trapped and returns; both looks read at AA`, async () => {
    const t = await start(width);
    const { page } = t;
    try {
      await go(page, '#party/leave', '[data-action="party-leave"]');
      const leave = page.locator('[data-action="party-leave"]');
      // Cancel: nothing happens, and focus is back on the key that asked
      await leave.focus();
      await leave.press('Enter');
      await page.waitForSelector(sheet);
      assert.match(await page.locator(sheet).innerText(), /Leave the .* party\?[\s\S]*cannot be taken back/);
      assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-dialog-cancel')), true, 'a question that cannot be undone starts on Cancel');
      // focus cannot leave the sheet
      for (let i = 0; i < 5; i++) { await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => !!document.activeElement?.closest('.pr-dialog')), true, 'Tab stays inside the sheet'); }
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => !!document.activeElement?.closest('.pr-dialog')), true, 'Shift+Tab stays inside the sheet');
      // the sheet fits the screen and reads at AA in both looks
      for (const look of ['poster', 'night']) {
        await page.evaluate(async (lk) => { const m = await import(new URL('ui/core.js', location.href)); m.setPref('light', lk === 'night' ? 'lamp' : 'day'); }, look);
        await page.evaluate(() => Promise.all(document.querySelector('.pr-dialog').getAnimations().map((a) => a.finished)));
        const box = await page.locator(sheet).boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= width + 0.5, `the sheet fits a ${width}px screen`);
        if (width < 640) assert.ok(Math.abs(box.y + box.height - 844) <= 1, 'on a phone it is a bottom sheet');
        const r = await audit(page, { maxHeight: 844 });
        const bad = r.failures.filter((f) => /pr-dialog/.test(f.path));
        assert.deepEqual(bad.map((f) => `${f.text} ${f.fg} on ${f.bg} ${f.ratio}`), [], `the sheet reads at AA (${look})`);
        assert.equal(r.overflow, null, 'no sideways scroll with the sheet open');
      }
      await page.evaluate(async () => { const m = await import(new URL('ui/core.js', location.href)); m.setPref('light', 'day'); });
      await page.click('[data-dialog-cancel]');
      await page.waitForSelector(sheet, { state: 'detached' });
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.action), 'party-leave', 'focus returns to the key that asked');
      assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.party), 'PC', 'cancel changes nothing');
      // Escape cancels
      await leave.click();
      await page.waitForSelector(sheet);
      await page.keyboard.press('Escape');
      await page.waitForSelector(sheet, { state: 'detached' });
      assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.party), 'PC', 'Escape changes nothing');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.action), 'party-leave');
      // a click beside the sheet cancels; a route change with the sheet open is a cancel too
      await leave.click();
      await page.waitForSelector(sheet);
      await page.mouse.click(4, 4);
      await page.waitForSelector(sheet, { state: 'detached' });
      await leave.click();
      await page.waitForSelector(sheet);
      await page.evaluate(() => { location.hash = '#office'; });
      await page.waitForSelector(sheet, { state: 'detached' });
      assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.party), 'PC');
      // Confirm goes ahead
      await go(page, '#party/leave', '[data-action="party-leave"]');
      await page.click('[data-action="party-leave"]');
      await page.waitForSelector(sheet);
      await page.click('[data-dialog-ok]');
      await page.waitForSelector(sheet, { state: 'detached' });
      await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.player.party !== 'PC');
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}

test('pink slips: one at a time on the rail, queued, held back by a staged moment, read at AA, cleared by a route change; stamps never widen the page', async () => {
  const t = await start(390);
  const { page } = t;
  try {
    await go(page, '#office', '.ui-office');
    await page.waitForFunction(() => !document.querySelector('.ui-toast'), null, { timeout: 12000 });
    await page.evaluate(async () => { const m = await import(new URL('ui/core.js', location.href)); m.toast('First telegram.'); m.toast('Second telegram.', { kind: 'warn' }); m.toast('Third telegram.', { kind: 'milestone' }); });
    await page.waitForSelector('.ui-toast');
    assert.equal(await page.locator('.ui-toast:not(.is-out)').count(), 1, 'one strip on screen at a time');
    assert.match(await page.locator('.ui-toast:not(.is-out)').innerText(), /First telegram/);
    // it is laid on the rail's lower edge, not over the bottom of the page; pink stock with a shadow, typed
    await page.evaluate(() => Promise.all(document.querySelector('.ui-toast').getAnimations().map((a) => a.finished)));
    const pos = await page.evaluate(() => { const s = document.querySelector('.ui-toast').getBoundingClientRect(); const h = document.querySelector('.pr-plate').getBoundingClientRect(); const cs = getComputedStyle(document.querySelector('.ui-toast')); const x = document.querySelector(".ui-toast-x").getBoundingClientRect(), k = document.querySelector(".pr-strip")?.getBoundingClientRect(); const edge = k?.height ? k.bottom : h.bottom; return { top: s.top, bottom: s.bottom, x: Math.min(s.top, x.top) >= edge, edge, right: s.right, left: s.left, font: cs.fontFamily, bg: cs.backgroundColor, shadow: cs.boxShadow !== 'none', border: cs.borderTopWidth }; });
assert.ok(pos.top >= pos.edge - 2 && pos.top <= pos.edge + 14, `the slip hangs from the rail's lower edge, below the strip of keys (${JSON.stringify(pos)})`);
    assert.equal(pos.x, true, 'nothing of it is over the strip');
    assert.match(pos.font, /Courier Prime/); assert.equal(pos.shadow, true); assert.equal(pos.border, '0px');
    const [r0, g0, b0] = pos.bg.match(/\d+/g).map(Number); assert.ok(r0 > g0 + 20 && b0 > 150, `pink stock (${pos.bg})`);
    assert.ok(pos.left >= 0 && pos.right <= 390.5, 'the strip fits the screen');
    for (const look of ['poster', 'night']) {
      await page.evaluate(async (lk) => { const m = await import(new URL('ui/core.js', location.href)); m.setPref('light', lk === 'night' ? 'lamp' : 'day'); }, look);
      // the strip fades from one light to the other: it is read when it has arrived
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.target?.closest?.('#ui-toasts')).map((a) => a.finished)).catch(() => {}));
      const r = await audit(page, { maxHeight: 844 });
      assert.deepEqual(r.failures.filter((f) => /ui-toast/.test(f.path)).map((f) => `${f.text} ${f.fg} on ${f.bg} ${f.ratio}`), [], `the strip reads at AA (${look})`);
    }
    // the queue moves on: the second takes the first one's place
    await page.waitForFunction(() => /Second telegram/.test(document.querySelector('.ui-toast:not(.is-out)')?.innerText || ''), null, { timeout: 6000 });
    assert.equal(await page.locator('.ui-toast:not(.is-out)').count(), 1);
    // a press on the pink paper is the slip's own: it puts the slip away, and never reaches the key under it
    const hit = await page.evaluate(() => { const s = document.querySelector('.ui-toast:not(.is-out) .ui-toast-text').getBoundingClientRect(); const e = document.elementFromPoint(s.left + 20, s.top + 8); return !!e?.closest('.ui-toast'); });
    assert.equal(hit, true, 'the slip takes the press that lands on it');
    // a route change clears what the last page left behind (after a moment, so it is not the click's own strip)
    await page.waitForTimeout(900);
    await page.evaluate(() => { location.hash = '#house'; });
    await page.waitForFunction(() => location.hash === '#house' && !document.querySelector('.ui-toast:not(.is-out)'), null, { timeout: 4000 });
    assert.equal(await page.locator('.ui-toast:not(.is-out)').count(), 0, 'no strip follows the player to the next page');
    // while a staged moment holds the screen a slip waits, and comes when it is over
    await page.evaluate(async () => { const st = await import(new URL('ui/kit/stage.js', location.href)); st.hold('question-period'); const m = await import(new URL('ui/core.js', location.href)); m.toast('After the bells.', { ms: 20000 }); });
    await page.waitForTimeout(900);
    assert.equal(await page.locator('.ui-toast:not(.is-out)').count(), 0, 'nothing is laid on a staged moment');
    await page.evaluate(async () => { (await import(new URL('ui/kit/stage.js', location.href))).release(); });
    await page.waitForFunction(() => /After the bells/.test(document.querySelector('.ui-toast:not(.is-out)')?.innerText || ''), null, { timeout: 4000 });
    await page.click('.ui-toast-x');
    await page.waitForFunction(() => !document.querySelector('.ui-toast:not(.is-out)'));
    // the close key dismisses a slip
    await page.evaluate(async () => { const m = await import(new URL('ui/core.js', location.href)); m.toast('Dismiss me.', { ms: 20000 }); });
    await page.click('.ui-toast-x');
    await page.waitForFunction(() => !document.querySelector('.ui-toast:not(.is-out)'));
    // stamps: visible while armed, and the page is never wider than the screen
    await go(page, '#thread/cl-welcome', '.ui-post');
    const armed = await page.evaluate(() => {
      const host = document.querySelector('.ui-post-body') || document.querySelector('.ui-post');
      const d = document.createElement('div'); d.setAttribute('data-stamp-in', ''); d.className = 'is-armed'; d.style.cssText = 'margin-left:auto;width:140px;height:60px'; d.textContent = 'CARRIED';
      host.appendChild(d);
      const cs = getComputedStyle(d);
      return { opacity: cs.opacity, transform: cs.transform, scroll: document.documentElement.scrollWidth, inner: innerWidth };
    });
    assert.equal(armed.opacity, '1', 'an armed stamp is visible at once');
    assert.equal(armed.transform, 'none', 'an armed stamp is not scaled up');
    assert.ok(armed.scroll <= armed.inner, 'armed stamps never widen the page');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('no confirm() is left in the interface code', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const root = new URL('../../ui/', import.meta.url);
  const walk = (u) => readdirSync(u).flatMap((n) => { const c = new URL(n + (statSync(new URL(n, u)).isDirectory() ? '/' : ''), u); return c.href.endsWith('/') ? walk(c) : [c]; });
  const bad = walk(root).filter((u) => u.href.endsWith('.js') && !u.href.endsWith('/kit/dialog.js')).filter((u) => /(^|[^\w.])(window\.)?confirm\(/.test(readFileSync(u, 'utf8').replace(/confirmDialog\(/g, '')));
  assert.deepEqual(bad.map((u) => u.href.split('/ui/')[1]), []);
});

test('a slip of four lines while the Wire is up leaves the Wire and every key of the strip in sight at 390', async () => {
  const t = await start(390);
  const { page } = t;
  try {
    await page.evaluate(async () => { await globalThis.__ALLPOL__.game.holdWeek(); globalThis.__ALLPOL__.game.nextWeek(); });
    await go(page, '#office', '.ui-office');
    await page.waitForSelector('.ui-wire');
    await page.waitForFunction(() => !document.querySelector('.ui-toast'), null, { timeout: 20000 });
    await page.evaluate(async () => { (await import(new URL('ui/core.js', location.href))).toast('The riding association telephoned twice, the whip would like a word before the bells, a reporter is waiting on line two, and the mill has sent its brief for Thursday.', { ms: 20000 }); });
    await page.waitForSelector('.ui-toast');
    await page.evaluate(() => Promise.all(document.querySelector('.ui-toast').getAnimations().map((a) => a.finished)));
    const r = await page.evaluate(() => {
      const s = document.querySelector('.ui-toast').getBoundingClientRect(), text = document.querySelector('.ui-toast-text');
      const covered = [...document.querySelectorAll('.ui-wire, .pr-strip a, .pr-strip button, .pr-plate .ui-btn')].filter((e) => e.checkVisibility()).filter((e) => { const b = e.getBoundingClientRect(); return b.bottom > s.top && b.top < s.bottom && b.right > s.left && b.left < s.right; }).map((e) => e.className);
      const end = [...document.querySelectorAll('.k-act')].find((e) => e.checkVisibility()), b = end.getBoundingClientRect();
      return { lines: Math.round(text.scrollHeight / parseFloat(getComputedStyle(text).lineHeight)), covered, end: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.k-act') === end };
    });
    assert.ok(r.lines >= 3, `a long slip (${r.lines} lines)`);
    assert.deepEqual(r.covered, [], 'nothing of the shell is under it');
    assert.equal(r.end, true, 'End the turn can be pressed');
  } finally { await t.close(); }
});
