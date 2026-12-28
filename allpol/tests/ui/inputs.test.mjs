// The five input objects (ui/kit/inputs.js, ui/styles/inputs.css) on real screens, by keyboard and by touch: a line,
// a ring, a tick, the tabbed pages of a file and a wheel. Each keeps its native element, its label in the
// accessibility tree, the browser's own keys and a 44 px target, and none looks like the browser's own control.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ring, tick, line, lines, pick, wheel, pages } from '../../ui/kit/inputs.js';
import { game } from './_game.mjs';

test('the typewriter: a line break and a send are heard, a key is not, and never more than twice in a second', { timeout: 60000 }, async () => {
  const t = await game({ width: 1280 });
  const { page, go } = t;
  try {
    await go('#compose/releases/press_release', '.ui-main textarea');
    await page.evaluate(() => { globalThis.__typed = []; document.addEventListener('allpol:moment', (e) => { if (e.detail.name === 'typing') globalThis.__typed.push(performance.now()); }); });
    const heard = () => page.evaluate(() => globalThis.__typed.length);
    await page.focus('.ui-main textarea');
    await page.keyboard.type('The mill is closing.', { delay: 5 });
    assert.equal(await heard(), 0, 'twenty keys, not a sound');
    for (let i = 0; i < 12; i++) await page.keyboard.press('Enter');
    const one = await page.evaluate(() => globalThis.__typed);
    assert.ok(one.length >= 1, 'the carriage comes back');
    for (let i = 1; i < one.length; i++) assert.ok(one[i] - one[i - 1] >= 495, 'half a second apart at least');
    await page.waitForTimeout(600);
    const n = await heard();
    await page.locator('[data-action="comp-submit"]').click();
    assert.equal(await heard(), n + 1, 'and again when the sheet is sent');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the builders: a native element inside its own label, everything the player typed escaped', () => {
  const evil = '"><b>x</b>';
  for (const [name, html, native] of [
    ['ring', ring({ name: 'a', value: evil, label: evil, note: evil, checked: true }), /<input class="k-ring" type="radio"[^>]* checked>/],
    ['tick', tick({ label: evil, value: evil, checked: true }), /<input class="k-tick" type="checkbox"[^>]* checked>/],
    ['line', line({ label: evil, value: evil, placeholder: evil }), /<input class="k-line" type="text"/],
    ['lines', lines({ label: evil, value: evil }), /<textarea class="k-lines" rows="4"/],
    ['pick', pick({ label: evil, options: [[evil, evil, true], ['b', 'B']] }), /<select class="k-pick"[\s\S]*<option value="[^"]*" selected>/],
    ['wheel', wheel({ label: evil, value: 35, unit: 'per cent' }), /<input class="k-wheel" type="range" min="0" max="100" step="5" value="35"[^>]*aria-valuetext="35 per cent"/],
  ]) {
    assert.match(html, native, name); assert.match(html, /^<label/, `${name} is its own label`);
    assert.ok(!html.includes(evil), `${name}: escaped`); assert.doesNotMatch(html, /undefined|NaN/, name);
  }
  assert.match(pages({ label: 'File', items: [{ label: 'A', href: '#a', on: true }, { label: 'B', href: '#b' }] }), /^<nav class="k-pages" aria-label="File"><a class="k-page is-on" href="#a" aria-current="page"/);
  assert.match(pages({ label: 'File', items: [{ label: 'A', on: true }, { label: 'B' }] }), /^<div class="k-pages" aria-label="File" role="tablist"><button type="button" class="k-page is-on" role="tab" aria-selected="true"/);
});

/** Every visible form control on the page: its kit class, no native look, a target of 44 px (its label counts), a name. */
const controls = (page) => page.evaluate(() => {
  const KIT = { radio: 'k-ring', checkbox: 'k-tick', range: 'k-wheel' };
  const bad = []; let n = 0;
  for (const el of document.querySelectorAll('#ui-root select, #ui-root textarea, #ui-root input:not([type="file"]):not([type="hidden"])')) {
    if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
    n++;
    const kit = el.tagName === 'SELECT' ? 'k-pick' : el.tagName === 'TEXTAREA' ? 'k-lines' : KIT[el.type] || 'k-line';
    const who = `${el.type} ${el.name || el.dataset.action || el.className}`;
    if (!el.classList.contains(kit)) bad.push(`${who}: no ${kit}`);
    if (getComputedStyle(el).appearance !== 'none') bad.push(`${who}: native look`);
    const box = (el.closest('label') && /radio|checkbox/.test(el.type) ? el.closest('label') : el).getBoundingClientRect();
    if (box.height < 43.5 || box.width < 43.5) bad.push(`${who}: ${Math.round(box.width)}x${Math.round(box.height)}`);
    if (!(el.labels?.length && [...el.labels].some((l) => l.textContent.trim())) && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) bad.push(`${who}: no name`);
  }
  return { n, bad };
});

for (const touch of [false, true]) {
  test(`the inputs ${touch ? 'by touch at 390' : 'by keyboard at 1280'}`, { timeout: 120000 }, async () => {
    const t = await game({ width: touch ? 390 : 1280, touch, begin: false });
    const { page, go } = t;
    const use = async (loc) => { if (touch) await loc.tap(); else { await loc.focus(); await page.keyboard.press('Space'); } };
    try {
      // 1. a line: typed on a rule, no box
      await go('#new/full/1', '.ui-life');
      const name = page.getByRole('textbox', { name: /name/i }).first();
      if (touch) await name.tap(); else await name.focus();
      await page.keyboard.type('Peg Hollis');
      assert.equal(await name.inputValue(), 'Peg Hollis');
      const l = await name.evaluate((e) => { const c = getComputedStyle(e); return { font: c.fontFamily, sides: [c.borderTopWidth, c.borderLeftWidth, c.borderRightWidth], under: parseFloat(c.borderBottomWidth), bg: c.backgroundColor }; });
      assert.match(l.font, /Courier Prime/); assert.deepEqual(l.sides, ['0px', '0px', '0px']); assert.ok(l.under >= 1); assert.match(l.bg, /, 0\)|transparent/);
      assert.deepEqual((await controls(page)).bad, []);

      // Tab, or a press on something else, straight after typing goes where it was sent, though the page is drawn again
      if (!touch) {
        await page.keyboard.press('Tab'); await page.waitForTimeout(250);
        assert.equal(await page.evaluate(() => document.activeElement?.dataset.field), 'styled', 'Tab leaves the line for the next control and stays there');
        await name.focus(); await page.keyboard.type(' '); await page.locator('.ui-pill[data-field="styled"]').nth(1).click();
        await page.waitForFunction(() => document.querySelectorAll('.ui-pill[data-field="styled"]')[1].getAttribute('aria-pressed') === 'true');
      }

      // a card laid on the sheet: chosen by its own key, and it stays the focused thing
      const card = page.locator('button.ui-card').nth(1);
      await use(card);
      await page.waitForFunction(() => globalThis.__ALLPOL__.creation.position === 'candidate');
      await page.waitForTimeout(150);
      if (!touch) assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY');

      // 4. the pages of a file: each step a tab along its edge, the one in hand in front and in view
      const third = page.locator('.ui-steps a').nth(2);
      if (touch) { await third.scrollIntoViewIfNeeded(); await third.tap(); } else { await third.focus(); await page.keyboard.press('Enter'); }
      await page.waitForFunction(() => /full\/3$/.test(location.hash) && document.querySelector('.ui-steps .is-on a')?.getAttribute('href').endsWith('/3'));
      await page.waitForTimeout(150);
      const tab = await page.evaluate(() => { const a = document.querySelector('.ui-steps .is-on a'), r = a.getBoundingClientRect(), f = a.closest('.ui-steps').getBoundingClientRect(); return { cur: a.getAttribute('aria-current'), h: r.height, seen: r.left >= f.left - 1 && r.right <= f.right + 1, flat: Math.abs(r.bottom - f.bottom) <= 1 }; });
      assert.deepEqual({ ...tab, h: tab.h >= 44 }, { cur: 'step', h: true, seen: true, flat: true });

      // 2. a ring: real radios, one tab stop, the arrow keys
      await go('#settings', '.ui-settings');
      const look = () => page.locator('input[name="light"]:checked').inputValue();
      const box = page.getByRole('radio', { name: 'Always lamplight' });
      assert.equal(await box.count(), 1, 'the radio is in the accessibility tree under its words');
      if (touch) await page.locator('label', { hasText: 'Always lamplight' }).tap();
      else { await page.locator('input[name="light"]:checked').focus(); for (let i = 0; i < 3 && await look() !== 'lamp'; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250); } }
      await page.waitForFunction(() => document.documentElement.dataset.look === 'night');
      assert.equal(await look(), 'lamp');
      const rung = await page.evaluate(() => { const on = document.querySelector('input[name="light"]:checked').closest('label').querySelector('b'), off = document.querySelector('input[name="light"]:not(:checked)').closest('label').querySelector('b'); return [getComputedStyle(on).backgroundImage !== 'none', getComputedStyle(off).backgroundImage === 'none', getComputedStyle(document.querySelector('input[name="light"]')).opacity]; });
      assert.deepEqual(rung, [true, true, '0'], 'the chosen words are ringed, the others are not, and the button itself is not seen');

      // 5. a wheel: the arrow keys turn it a notch, a tap turns it to where the finger is
      const vol = page.getByRole('slider', { name: 'Volume' });
      const was = +(await vol.inputValue());
      if (touch) { await vol.scrollIntoViewIfNeeded(); const b = await vol.boundingBox(); await page.touchscreen.tap(b.x + b.width * 0.2, b.y + b.height / 2); await page.waitForFunction((v) => +document.querySelector('[data-sound="volume"]').value < v, was); } else { await vol.focus(); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(200); assert.equal(+(await vol.inputValue()), was - 5); assert.equal(await page.evaluate(() => document.activeElement?.dataset.sound), 'volume', 'the wheel keeps the focus'); }
      const v = await vol.evaluate((e) => [e.value, e.getAttribute('aria-valuetext')]);
      assert.equal(v[1], `${v[0]} per cent`);
      const c = await controls(page);
      assert.ok(c.n >= 8, `${c.n} controls on Settings`); assert.deepEqual(c.bad, []);
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });

  test(`the tick and the longer lines ${touch ? 'by touch at 390' : 'by keyboard at 1280'}`, { timeout: 120000 }, async () => {
    const t = await game({ width: touch ? 390 : 1280, touch });
    const { page, go } = t;
    try {
      // 3. a tick: a real check box, by the space bar or a tap on its words
      await go('#party/apply', '.ui-pty-apply');
      const debts = page.getByRole('checkbox', { name: /campaign debts/ });
      assert.equal(await debts.isChecked(), false);
      for (const want of [true, false]) {
        if (touch) await page.locator('label', { hasText: 'campaign debts' }).tap(); else { await debts.focus(); await page.keyboard.press('Space'); }
        await page.waitForFunction((w) => document.querySelector('[data-action="party-debts"]').checked === w, want);
        await page.waitForTimeout(100);
        if (!touch) assert.equal(await page.evaluate(() => document.activeElement?.dataset.action), 'party-debts', 'the tick keeps the focus through the redraw');
      }
      assert.deepEqual((await controls(page)).bad, [], 'the application form');
      // and every other form of the game wears the kit
      for (const [hash, sel] of [['#office', '.ui-office'], ['#rolodex', '#ui-main'], ['#pm/new', '#ui-main'], ['#search/', '#ui-main'], ['#career', '#ui-main']]) { await go(hash, sel); assert.deepEqual((await controls(page)).bad, [], hash); }
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}
