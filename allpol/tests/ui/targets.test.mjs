// Everything one can press in the shell is at least 44 by 44 px on a phone (V3): the three keys of the header, the
// Wire, the five words and More, the strip, the drawer, the More card, the slip's close key and the foot. And there
// is one red act on a screen, never two.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_game.mjs';

const PRESS = 'a[href], button, summary, select, input:not([type="hidden"]), textarea, [role="tab"], [role="switch"]';
/** What can be pressed inside `sel`, smaller than 44 px either way; an invisible part of the control counts (::after). */
const small = (page, sel) => page.evaluate(([s, press]) => {
  const out = [];
  for (const host of document.querySelectorAll(s)) for (const el of [...(host.matches(press) ? [host] : []), ...host.querySelectorAll(press)]) {
    if (el.checkVisibility && !el.checkVisibility({ checkVisibilityCSS: true })) continue;
    if (el.closest('.ui-wire-item:not([data-now])') || el.matches('.ui-sr')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 43.9 || r.height < 43.9) out.push(`${el.className || el.tagName} "${(el.textContent || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return out;
}, [sel, PRESS]);
const count = (page, sel) => page.locator(sel).count();
const acts = (page) => page.evaluate(() => [...document.querySelectorAll('.k-act')].filter((e) => e.checkVisibility()).map((e) => e.textContent.trim()));

test('the shell at 390: every target is 44 px, and there is one red act', { timeout: 120000 }, async () => {
  const t = await game({ width: 390, touch: true });
  const { page, go } = t;
  try {
    await page.evaluate(async () => { await globalThis.__ALLPOL__.game.endWeek(); });
    await go('#board/commons', '.ui-wire');
    for (const s of ['.pr-plate .ui-hero-tools', '.pr-plate-mark', '.ui-wire', '.ui-tabs', '.pr-strip']) {
      assert.ok(await count(page, s), `${s} is on the page`);
      if (s !== '.pr-plate-mark') assert.deepEqual(await small(page, s), [], s);
    }
    // the gap between two keys of the header is never an overlap
    const keys = await page.locator('.pr-plate .ui-btn').evaluateAll((els) => els.filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]));
    assert.equal(keys.length, 2, 'Settings is on the More card on a phone');
    for (let i = 1; i < keys.length; i++) assert.ok(keys[i][0] >= keys[i - 1][1] + 4, `the keys stand apart (${JSON.stringify(keys)})`);
    await page.tap('[data-action="more"]');
    assert.deepEqual(await small(page, '#ui-more'), [], 'the More card');
    const card = await page.evaluate(() => { const m = document.getElementById('ui-more'), r = m.getBoundingClientRect(), b = document.querySelector('.ui-tabs').getBoundingClientRect(); return { font: getComputedStyle(m.querySelector('a')).fontFamily, top: r.top, bottom: r.bottom, bar: b.top }; });
    assert.match(card.font, /Courier Prime/, 'the More menu is typed');
    assert.ok(card.top >= 0 && card.bottom <= card.bar + 1, `the card is whole above the bar (${JSON.stringify(card)})`);
    await page.keyboard.press('Escape');
    await page.tap('[data-action="margin"]');
    assert.deepEqual(await small(page, '#pr-drawer'), [], 'the drawer');
    await page.keyboard.press('Escape');
    await page.evaluate(async () => { (await import(new URL('ui/core.js', location.href))).toast('A slip.', { ms: 9000 }); });
    await page.waitForSelector('.ui-toast');
    assert.deepEqual(await small(page, '#ui-toasts'), [], 'the close key of a slip');
    for (const [hash, sel] of [['#index', '.ui-boards'], ['#board/commons', '#ui-main'], ['#office', '#ui-main'], ['#news', '.k-pages'], ['#pm', '#ui-main'], ['#house', '#ui-main']]) {
      await go(hash, sel);
      assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.phase), 'wrap', 'the turn is done');
      assert.deepEqual(await acts(page), [], `${hash}: nothing red while the turn is written up`);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

for (const width of [390, 1280]) {
  test(`one red act on every screen of an open turn at ${width}px`, { timeout: 120000 }, async () => {
    const t = await game({ width });
    const { page, go } = t;
    try {
      for (const [hash, sel] of [['#index', '.ui-boards'], ['#board/commons', '#ui-main'], ['#thread/cl-welcome', '.ui-post'], ['#office', '.ui-office'], ['#office/end', '.ui-endweek'], ['#intray', '#ui-main'], ['#news', '#ui-main'], ['#pm', '#ui-main'], ['#house', '#ui-main'], ['#rolodex', '#ui-main'], ['#career', '#ui-main'], ['#party', '#ui-main'], ['#pulse', '#ui-main']]) {
        await go(hash, sel);
        assert.deepEqual(await acts(page), ['End the turn'], hash);
        // and it is the only thing on the page in that leather: red on a key anywhere else is a mistake
        const reds = await page.evaluate(() => [...document.querySelectorAll('#ui-root button, #ui-root a')].filter((e) => e.checkVisibility() && !e.matches('.k-act')).filter((e) => { const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return (m[3] ?? 1) > 0.5 && m[0] > 110 && m[0] > 2.2 * m[1] && m[0] > 2.2 * m[2]; }).map((e) => e.textContent.trim().slice(0, 30)));
        assert.deepEqual(reds, [], `${hash}: no second red key`);
        // no drawing in any control
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('nav svg, button svg, summary svg, .ui-btn svg, [role="tab"] svg')].filter((e) => e.checkVisibility() && !e.matches('svg svg, .ap-emblem--logo, .ap-emblem--new, .ap-mh svg, .ap-np svg, .ch-svg, .ap-map, .ap-chamber, .ap-hemi')).map((e) => e.outerHTML.slice(0, 120))), [], `${hash}: no icon in a control`);
      }
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}

/** The same on the page itself. Only a link inside a sentence is let off: at least a dozen letters of plain text stand
 *  round it in the same line of prose. */
const smallOnPage = (page) => page.evaluate((press) => {
  const inText = (el) => {
    if (el.tagName !== 'A') return false;
    const b = el.closest('p, li, blockquote, dd, td, figcaption, small, span:not(a span)');
    if (!b) return false;
    const c = b.cloneNode(true);
    c.querySelectorAll('a, button, .ui-sr').forEach((x) => x.remove());
    return c.textContent.replace(/[\s·›‹,|]+/g, ' ').trim().length >= 12;
  };
  const out = [];
  for (const el of document.querySelectorAll(press.split(', ').map((x) => `#ui-main ${x}`).join(', '))) {
    if (!el.checkVisibility({ checkVisibilityCSS: true }) || el.matches('.ui-sr') || (el.matches('input') && el.closest('label')) || inText(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 43.9 || r.height < 43.9) out.push(`${el.parentElement.className || el.parentElement.tagName} > ${el.className || el.tagName} "${(el.textContent || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return out;
}, PRESS);

test('the pages at 390: every link that stands by itself, and every key, is 44 px', { timeout: 120000 }, async () => {
  const t = await game({ width: 390, touch: true });
  const { page, go } = t;
  try {
    const thread = await page.evaluate(() => { const g = globalThis.__ALLPOL__.game.state; return Object.keys(g.threads || {}).find((id) => /^cau/.test(id)) || 'cl-welcome'; });
    for (const hash of ['#index', '#board/commons', '#board/caucus', '#thread/cl-welcome', `#thread/${thread}`, '#pm', '#qp', '#house', '#career', '#office', '#intray', '#news', '#news/polls', '#news/hansard', '#news/radio', '#polls', '#live', '#results', '#person/npc_joe_clark', '#settings']) {
      await go(hash, '#ui-main');
      assert.deepEqual(await smallOnPage(page), [], hash);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});
