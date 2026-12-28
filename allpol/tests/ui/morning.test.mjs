// The morning after, on the bare stand: the story of the fortnight in one line, what was counted, up to five people
// with what each did and because of what, what is owed, a loss and the way back, a bet and one headline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { audit } from './_contrast.mjs';
import { sit } from './stand/sit.mjs';

const T = { timeout: 180000 };
const CASES = ['first-fortnight', 'recess', 'debts', 'fell'];
const at = (q, more = '') => `page=morning&case=${q}${more}`;

test('the morning page: 250 words at most, one screen on a desk and under three on a phone', T, async () => {
  const t = await sit(at('first-fortnight'));
  try {
    for (const [width, height, most] of [[1280, 800, 800], [1920, 1080, 1080], [390, 844, 2400]]) for (const q of CASES) {
      await t.page.setViewportSize({ width, height });
      await t.open(at(q));
      const n = await t.words();
      assert.ok(n <= 250, `${q}: ${n} words`);
      const s = await t.page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, high: document.documentElement.scrollHeight }));
      assert.ok(s.wide <= 0 && s.high <= most + 1, `${q} at ${width}: ${JSON.stringify(s)}`);
      assert.deepEqual(await t.small(), [], `${q} at ${width}`);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('it says in this order: the story, the result and what you had to do with it, the people, what you owe', T, async () => {
  const t = await sit(at('first-fortnight'));
  try {
    const text = await t.page.innerText('.dk-am-lay');
    const order = ['Monday 17 December 1979', 'You read the file', 'The government stands, by two.', 'It would have stood without you, by one.', 'because you said it to their faces', 'because you had read the file', 'You owe Mr. McCallum', 'Karen was right.'];
    let last = -1;
    for (const w of order) { const i = text.indexOf(w); assert.ok(i > last, `"${w}" stands after what comes before it (${i})`); last = i; }
    assert.equal(await t.page.locator('h1').count(), 1);
    assert.equal(await t.page.evaluate(() => document.activeElement?.tagName), 'H1', 'a reader starts at the story');
    const li = t.page.locator('.dk-am-did li');
    assert.ok(await li.count() <= 5 && await li.count() >= 3);
    assert.equal(await t.page.locator('.dk-am-did .dk-print').count(), await li.count(), 'each with a face');
    // a person's piece opens on the name and closes again, by the keyboard too
    const first = t.page.locator('button.dk-did').first();
    assert.equal(await t.page.locator('.dk-did-more:visible').count(), 0, 'nothing is open at first');
    await first.focus(); await t.key('Enter');
    assert.equal(await first.getAttribute('aria-expanded'), 'true');
    assert.equal(await t.page.locator('.dk-did-more:visible').count(), 1);
    await t.key('Enter');
    assert.equal(await t.page.locator('.dk-did-more:visible').count(), 0);
    assert.equal(await t.page.locator('.k-key:visible, .k-act:visible').count(), 1, 'one main thing to do');
    await t.page.click('[data-dk=rest]');
    assert.equal(await t.page.evaluate(() => document.documentElement.dataset.opened), 'more');
    await t.page.click('[data-dk=desk]');
    await t.page.waitForSelector('html[data-ready=desk]');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('a loss is a scene: the plate is off the wood, with who has it now, why, and the way back', T, async () => {
  const t = await sit(at('debts'));
  try {
    const loss = await t.page.innerText('.dk-loss');
    assert.match(loss, /Deputy chair[\s\S]*Barry Rafuse has it now\. The caucus[\s\S]*The way back:/);
    assert.equal(await t.page.locator('.dk-loss .dk-print img').count(), 1, 'the face of whoever has it');
    // the engine may send the way back as a thing with a line
    await t.page.evaluate(async () => { const { readAt } = await import(new URL('ui/screens/morning.js', document.baseURI)); await readAt(document.getElementById('ui-main'), { page: { story: 'A morning.', loss: { label: 'Whip', name: 'Barry Rafuse', line: 'He has it now' }, back: { line: 'the next opening is in April', day: null } } }); });
    assert.match(await t.page.innerText('.dk-loss'), /The way back: the next opening is in April\./);
    await t.open(at('first-fortnight'));
    assert.equal(await t.page.locator('.dk-loss').count(), 0);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('every word of the morning can be read, at both widths', T, async () => {
  const t = await sit(at('debts'));
  try {
    for (const [width, height] of [[1280, 800], [390, 844]]) for (const q of ['first-fortnight', 'debts']) {
      await t.page.setViewportSize({ width, height });
      await t.open(at(q));
      const a = await audit(t.page);
      assert.deepEqual(a.failures.map((f) => `${f.text} (${f.path}) ${f.ratio}`), [], `${q} at ${width}`);
      assert.equal(a.overflow, null);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the odd morning: a title is no name, a thing with a number for a word, and a page that says next to nothing', T, async () => {
  const { morningHtml } = await import('../../ui/screens/morning.js');
  const plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), under = (h) => [...h.matchAll(/<u>(.*?)<\/u>/g)].map((m) => m[1]);
  const say = (d) => morningHtml({ story: 'A morning.', did: [{ more: 'He said more.', ...d }] });
  assert.deepEqual(under(say({ name: 'Betty MacNeil', line: 'Mr. Gillis said grace at your supper,', because: 'because you were away.' })), ['Mr. Gillis said grace at your supper'], 'the deed opens the piece where the name is not in it, and not the title');
  assert.deepEqual(under(say({ name: 'Rev. Peter Crowell', line: 'Mr. Crowell found the school himself,', because: 'because you told him no.' })), ['Mr. Crowell']);
  assert.match(plain(morningHtml({ story: 'A morning.', bet: { aide: 'Gary Snook', right: true, line: 'It holds', of: 13 } })), /Gary was right\./);
  assert.doesNotMatch(plain(morningHtml({})), /undefined|null|NaN/);
  const t = await sit(at('first-fortnight'));
  try {
    // the two last keys are pressed on the sheet itself: no second sheet lies on it
    assert.doesNotMatch(await t.page.evaluate(() => getComputedStyle(document.querySelector('.dk-am-go')).backgroundImage), /url/);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});
