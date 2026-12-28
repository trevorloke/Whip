// The keyboard never loses its place (ui/app.js render, V3): after a same-page action the control that was used, or
// the one that stands where it stood, still has the focus, with the caret where it was; a control that has gone
// hands the focus to the page's heading, never to <body>. And the one act, End the turn, answers the press with a
// painted curtain within 100 ms, before any of its work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_game.mjs';

const active = (page) => page.evaluate(() => { const e = document.activeElement; return { tag: e.tagName, action: e.dataset?.action || null, data: { ...e.dataset }, name: e.getAttribute('name'), value: e.value ?? null, text: (e.textContent || '').trim().slice(0, 40), inPage: document.getElementById('ui-root').contains(e) }; });
/** Mark the page's nodes, act, and wait until the redraw has replaced them. */
async function redrawn(page, act) {
  await page.evaluate(() => { document.querySelector('#ui-root > *').__old = true; });
  await act();
  await page.waitForFunction(() => !document.querySelector('#ui-root > *').__old, null, { timeout: 8000 });
  await page.waitForTimeout(60);
}

for (const width of [390, 1280]) {
  test(`a same-page action keeps the focus at ${width}px`, { timeout: 120000 }, async () => {
    const t = await game({ width });
    const { page, go } = t;
    try {
      // a choice of words: the standing instructions, by Enter and by Space
      await go('#office/aides', '.ui-pill[aria-pressed]');
      const pill = page.locator('#ui-main .ui-pill[aria-pressed="false"]').nth(1);
      const want = await pill.evaluate((e) => ({ ...e.dataset }));
      await pill.focus();
      await redrawn(page, () => page.keyboard.press('Enter'));
      let a = await active(page);
      assert.notEqual(a.tag, 'BODY'); assert.deepEqual(a.data, want, 'Enter: the same option has the focus after the redraw');
      await redrawn(page, () => page.evaluate(async () => { const S = globalThis.__ALLPOL__; S.keepScroll = true; await S.render(); }));
      assert.deepEqual((await active(page)).data, want, 'a redraw nobody asked for leaves it there too');

      // the Rolodex: a filter is a link to the same page
      await go('#rolodex', '.ui-chips a, .ui-chips button');
      const filter = page.locator('.ui-chips a, .ui-chips button').nth(1);
      const f = await filter.evaluate((e) => ({ ...e.dataset }));
      await filter.focus();
      await redrawn(page, () => page.keyboard.press('Enter'));
      a = await active(page);
      assert.deepEqual(a.data, f, 'the filter still has it');

      // a radio in Settings, by the arrow keys
      await go('#settings', '.ui-settings');
      await page.locator('input[name="light"]:checked').focus();
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(400);
      a = await active(page);
      assert.equal(a.name, 'light'); assert.notEqual(a.tag, 'BODY');

      // the composer: a change of kind keeps the radio, and a redraw keeps the caret inside what was being written
      await go('#compose/releases/press_release', '.ui-main textarea');
      await page.fill('textarea', 'The mill is closing.\nSo is the bridge.');
      await page.evaluate(() => { const x = document.querySelector('textarea'); x.focus(); x.setSelectionRange(9, 14); });
      await redrawn(page, () => page.evaluate(async () => { const S = globalThis.__ALLPOL__; S.keepScroll = true; await S.render(); }));
      const caret = await page.evaluate(() => { const x = document.activeElement; return [x.tagName, x.selectionStart, x.selectionEnd, x.value]; });
      assert.deepEqual(caret, ['TEXTAREA', 9, 14, 'The mill is closing.\nSo is the bridge.'], 'the words, the caret and the selection are where they were');

      // a control that is used up: the focus goes to the page's heading, not to the body
      await go('#office/aides', '.ui-pill[aria-pressed]');
      await page.evaluate(() => { const b = document.createElement('button'); b.type = 'button'; b.id = 't-gone'; b.textContent = 'Gone'; document.querySelector('#ui-main').append(b); b.focus(); });
      await redrawn(page, () => page.evaluate(async () => { const S = globalThis.__ALLPOL__; S.keepScroll = true; await S.render(); }));
      a = await active(page);
      assert.match(a.tag, /^H[1-3]$/, `the heading has it (${JSON.stringify(a)})`);
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}

test('End the turn: the key is down and the curtain painted within 100 ms of the press, then the work begins', { timeout: 120000 }, async (run) => {
  const t = await game({ width: 1280, reduced: false });
  const { page, go, browser } = t;
  try {
    await go('#office/end', '[data-action="commit-week"]');
    await page.waitForTimeout(700); // the page has settled
    await page.evaluate(() => {
      const T = (globalThis.__t = {});
      document.addEventListener('pointerup', () => { T.up = performance.now(); performance.mark('t-up'); }, { capture: true });
      const g = globalThis.__ALLPOL__.game, end = g.endWeek.bind(g);
      g.endWeek = (...a) => { T.work ??= performance.now(); performance.mark('t-work'); return end(...a); };
      const c = document.getElementById('curtain');
      new MutationObserver(() => { if (c.classList.contains('is-on') && !T.on) { T.on = performance.now(); T.down = !!document.querySelector('[data-action="commit-week"].is-down'); T.shown = getComputedStyle(c).visibility; } if (T.on && !c.classList.contains('is-on')) T.off ??= performance.now(); }).observe(c, { attributes: true });
    });
    await browser.startTracing(page, { categories: ['devtools.timeline', 'blink.user_timing'] });
    await page.click('[data-action="commit-week"]');
    await page.waitForFunction(() => globalThis.__t.work, null, { timeout: 15000 });
    await page.waitForTimeout(400);
    const trace = JSON.parse((await browser.stopTracing()).toString()).traceEvents;
    const up = trace.find((e) => e.name === 't-up'), work = trace.find((e) => e.name === 't-work');
    assert.ok(up && work, 'the press and the start of the work are in the trace');
    const paints = trace.filter((e) => e.name === 'Paint' && e.pid === up.pid && e.ts > up.ts).map((e) => (e.ts - up.ts) / 1000).sort((a, b) => a - b);
    assert.ok(paints.length, 'the trace has paints');
    run.diagnostic(`first paint ${paints[0].toFixed(1)} ms after pointer-up; the work begins at ${((work.ts - up.ts) / 1000).toFixed(1)} ms`);
    assert.ok(paints[0] <= 100, `the first paint comes ${paints[0].toFixed(1)} ms after pointer-up`);
    assert.ok(paints[0] < (work.ts - up.ts) / 1000, 'and before the work');
    const T = await page.evaluate(() => globalThis.__t);
    assert.equal(T.down, true, 'the key is pressed in the same frame');
    assert.equal(T.shown, 'visible');
    assert.ok(T.on - T.up < 60, `the curtain is raised at once (${(T.on - T.up).toFixed(1)} ms)`);
    assert.ok(T.work > T.on, 'the work starts behind it');
    // it lifts by itself and leaves nothing over the page
    await page.waitForFunction(() => globalThis.__t.off, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('curtain')).visibility), 'hidden');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('every page of the news has one level-one heading, and arriving there puts the focus on it', { timeout: 120000 }, async () => {
  const t = await game({ width: 390 });
  const { page, go } = t;
  try {
    for (const hash of ['#news', '#news/tv', '#news/radio', '#news/hansard', '#news/gossip', '#news/polls', '#news/wire', '#news/clippings']) {
      await go(hash, '#ui-main');
      const r = await page.evaluate(() => { const e = document.activeElement; return { h1: document.querySelectorAll('#ui-main h1').length, on: e.tagName, inside: !!e.closest('#ui-main') }; });
      assert.deepEqual(r, { h1: 1, on: 'H1', inside: true }, hash);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('a key goes down under the finger and comes up again, without waiting for :active', { timeout: 60000 }, async () => {
  const t = await game({ width: 390, touch: true });
  const { page, go, context } = t;
  try {
    await go('#index', '.ui-boards');
    const key = page.locator('.pr-plate .ui-btn:visible').first();
    const b = await key.boundingBox();
    const cdp = await context.newCDPSession(page);
    const down = () => key.evaluate((e) => ({ on: e.classList.contains('is-down'), moved: getComputedStyle(e).transform !== 'none' }));
    const point = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForTimeout(120);
    assert.deepEqual(await down(), { on: true, moved: true }, 'held down');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y + 140 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.waitForTimeout(320);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.is-down[data-down], [data-down]').length), 0, 'nothing stays down when the finger slides away');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});
