// The desk from straight above, on its bare stand (tests/ui/stand/desk.html): what the player does, and what the desk
// answers. The fixtures are the played pages (design/PLAYED.md) and cases made to strain it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audit } from './_contrast.mjs';
import { sit } from './stand/sit.mjs';
import { seats, scaleFor } from '../../ui/desk/lay.js';
import { firstWords, lightFor, andList } from '../../ui/desk/pieces.js';
import { FACES } from '../../ui/desk/faces.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const CASES = ['first-fortnight', 'recess', 'debts', 'vote', 'first', 'quiet', 'reporter'];
const T = { timeout: 180000 };
/** Everything of the page that lies on top of a word of another thing: nothing may. */
const covered = (page) => page.evaluate(() => {
  const own = (el) => el.closest('.dk-notice, .dk-mark, .dk-person, .dk-who, .dk-shadow, .dk-plate, .dk-folder, .dk-diary, .dk-news, .dk-prop, .dk-end, .dk-when-card, .dk-over, .dk-strip');
  const out = [], w = document.createTreeWalker(document.querySelector('.dk-over') || document.querySelector('.dk-stage'), NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let t = w.nextNode(); t; t = w.nextNode()) {
    const el = t.parentElement;
    if (!/\S/.test(t.nodeValue) || el.closest('style, .sb-sr, [aria-hidden="true"]') || !el.checkVisibility()) continue;
    range.selectNodeContents(t);
    for (const r of range.getClientRects()) for (const k of [0.1, 0.5, 0.9]) {
      const x = r.left + r.width * k, y = r.top + r.height / 2;
      if (r.width < 4 || y > innerHeight - 1 || y < 1) continue;                    // below the window: the page scrolls to it
      const top = document.elementFromPoint(x, y);
      if (!top || own(top) !== own(el)) out.push(`"${t.nodeValue.trim().slice(0, 30)}" under ${top?.className || 'the edge of the window'}`);
    }
  }
  return [...new Set(out)];
});

test('the small rules of the desk', () => {
  assert.equal(firstWords('No. The winter port people come Tuesday. I need the hour.'), 'No. The winter port people come Tuesday.');
  assert.equal(firstWords("There's ten days' oil in Mrs. Doyle's tank. I put the stick in myself."), "There's ten days' oil in Mrs. Doyle's tank.", 'the full stop of a title ends nothing');
  assert.equal(firstWords("It's 5 p.m. at St. John's. Bring a coat."), "It's 5 p.m. at St. John's.");
  assert.equal(andList(['Zinck', 'MacIsaac', 'Murphy']), 'Zinck, MacIsaac and Murphy');
  for (const [planned, light] of [[0, 'morning'], [70, 'morning'], [80, 'afternoon'], [149, 'afternoon'], [160, 'dusk'], [223, 'dusk'], [224, 'night'], [240, 'night']]) assert.equal(lightFor({ open: 224, planned }), light, `${planned} hours`);
  // the stage is scaled as a whole: a print is the same print at 1920, and the things spread over what is left
  assert.equal(scaleFor(1280, 800).s, 1); assert.equal(scaleFor(1920, 1080).s, 1.35); assert.ok(scaleFor(1920, 1080).more > 100);
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const at = seats([...'wwwhhh'].slice(6 - n).map((c) => (c === 'w' ? 'work' : 'home')));
    assert.equal(at.length, n);
    for (let i = 1; i < n; i++) assert.ok(at[i].x >= at[i - 1].x + at[i - 1].w, 'nobody lies on somebody else');
    if (n > 2) assert.ok(new Set(at.map((p) => p.y)).size > 1, 'and nobody used a ruler');
  }
});

test('the faces: a print belongs to one person, and fits the name', () => {
  const lib = read('assets/portraits/index.json').portraits, seen = new Map();
  for (const [name, ids] of Object.entries(FACES)) for (const id of ids) {
    if (!/^fic_/.test(id)) { assert.match(id, /^pool-[mw]\d0-\d\d$/, 'never one that the player can choose'); }
    assert.ok(!seen.has(id), `${id} is ${seen.get(id)} and ${name}`);
    seen.set(id, name);
  }
  // those who come to a desk in the fixtures have a print, and it can carry their surname
  const desk = ['Gord Gallant', 'Betty MacNeil', 'Norma MacKinnon', 'Terry Smeltzer', 'Peter Crowell', 'Keith Murphy', 'Dorothy Zinck', 'Wendell MacIsaac', 'Norman Hendriks', 'Verne Burry', 'Allan Hatfield', 'Sandy MacRury', 'Karen Arsenault', 'Gary Snook', 'Dale Gillis', 'Barry Rafuse', 'Duncan McCallum', 'Doris Fehr', 'Edith Mann', 'Leonard Derksen', 'Walter Kostiuk', 'Keith Stewart', 'Russell Pike'];
  const first = desk.map((n) => FACES[n].find((id) => lib[id]?.files));
  assert.ok(first.every(Boolean), desk.filter((_, i) => !first[i]).join(', '));
  assert.equal(new Set(first).size, desk.length);
  const FAMILY = { Hendriks: 'germanic', Zinck: 'germanic', Fehr: 'germanic', Mann: 'germanic', Smeltzer: 'germanic', Arsenault: 'french', Theriault: 'french', Paquette: 'french', Ferreira: 'portuguese', Roy: 'french', Rafuse: 'germanic', Olson: 'nordic' };
  for (const [name, ids] of Object.entries(FACES)) for (const id of ids) if (lib[id]?.names) assert.ok(lib[id].names.includes(FAMILY[name.split(' ').pop()] || 'british'), `${name}: ${id}`);
  const women = new Set(['Doris Fehr', 'Edith Mann', 'Betty MacNeil', 'Norma MacKinnon', 'Joan Theriault', 'Dorothy Zinck', 'Karen Arsenault', 'Donna Armstrong']);
  for (const [name, ids] of Object.entries(FACES)) for (const id of ids) if (lib[id]?.presents) assert.equal(lib[id].presents, women.has(name) ? 'woman' : 'man', `${name}: ${id}`);
});

test('at 390 by 844 the notice, the next step and four people stand on the first screen, and a finger hits everything', T, async () => {
  const t = await sit('chair=0', { width: 390 });
  try {
    const at = await t.page.evaluate(() => {
      const bar = document.querySelector('.dk-strip').getBoundingClientRect().top, r = (e) => e.getBoundingClientRect();
      return { bar, notice: r(document.querySelector('.dk-notice')).bottom, next: r(document.querySelector('.dk-next')).bottom, people: [...document.querySelectorAll('.dk-who')].filter((e) => r(e.querySelector('.dk-slip b')).bottom < bar && r(e.querySelector('.dk-print')).top > 0).length, print: r(document.querySelector('.dk-print')).width, wide: document.documentElement.scrollWidth, head: r(document.querySelector('.dk-when-card')).bottom, top: r(document.querySelector('.dk-notice')).top };
    });
    assert.ok(at.notice < at.bar && at.next < at.bar, 'the notice and the next step');
    assert.ok(at.people >= 4, `${at.people} people on the first screen`);
    assert.ok(at.print >= 96, 'a face can be read');
    assert.ok(at.wide <= 390, 'nothing scrolls sideways');
    assert.ok(at.head <= at.top + 1 && at.top < 100, 'the date and the name take one row');
    assert.deepEqual(await t.small(), []);
    for (const q of ['recess', 'debts', 'quiet']) { await t.open(`chair=0&case=${q}`); assert.deepEqual(await t.small(), [], q); assert.ok(await t.page.evaluate(() => document.documentElement.scrollWidth) <= 390, q); }
    // a card, a folder and the diary, whole on the phone
    await t.open('chair=0');
    for (const s of ['.dk-person', '.dk-folder', '.dk-diary']) {
      await t.page.tap(s);
      await t.page.waitForSelector('.dk-over');
      assert.deepEqual(await t.small(), [], s);
      assert.deepEqual(await t.page.evaluate(() => [...document.querySelectorAll('.dk-held *')].filter((e) => { const r = e.getBoundingClientRect(); return e.checkVisibility() && !e.closest('[aria-hidden="true"]') && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => e.className)), [], `${s}: nothing past the side`);
      await t.page.tap('button[data-dk=close]');
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the desk says about 250 words, says the hours once, and nothing lies on a word', T, async () => {
  const t = await sit('chair=0');
  try {
    for (const q of CASES) for (const [width, height] of [[1280, 800], [1920, 1080], [1536, 730]]) {
      await t.page.setViewportSize({ width, height });
      await t.open(`chair=0&case=${q}`);
      const n = await t.words();
      assert.ok(n <= 270, `${q}: ${n} words`);
      assert.deepEqual(await covered(t.page), [], `${q} at ${width}`);
      const s = await t.page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, high: document.documentElement.scrollHeight - innerHeight, hours: document.querySelector('.dk-stage').innerText.match(/\b224\b|\b214\b/g)?.length || 0 }));
      assert.ok(s.wide <= 0 && s.high <= 1, `${q} at ${width}: the desk is the window`);
      assert.ok(s.hours <= 1, `${q}: the hours of the fortnight stand once`);
    }
    // a taken folder is the fullest desk there is
    await t.page.setViewportSize({ width: 1280, height: 800 });
    for (const q of CASES.slice(0, 3)) for (const k of ['a', 'b']) {
      await t.open(`chair=0&case=${q}`);
      await t.key(k); await t.page.click('[data-dk=take]'); await t.key('Escape');
      assert.deepEqual(await covered(t.page), [], `${q}, planned by ${k}`);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('by keyboard: everything in reading order, a letter or a number for each, and the focus is never lost', T, async () => {
  const t = await sit('chair=0');
  const on = () => t.page.evaluate(() => document.activeElement?.dataset?.focusKey || document.activeElement?.className || '');
  try {
    await t.page.evaluate(() => { document.activeElement?.blur(); });
    const order = [];
    for (let i = 0; i < 17; i++) { await t.key('Tab'); order.push(await on()); }
    assert.deepEqual(order.map((k) => k.replace(/^dk-p-.*/, 'person')), ['dk-notice', 'dk-next', ...Array(6).fill('person'), 'dk-shadow', 'dk-diary', 'dk-f-karen', 'dk-f-gary', 'dk-news', 'dk-phone', 'dk-rooms', 'dk-drawer', 'dk-end']);
    // a number turns a print over, a number answers, and the focus is on the same person again
    await t.key('1');
    assert.match(await t.page.textContent('.dk-over h2'), /Norman Hendriks/);
    await t.key('1');
    await t.page.waitForSelector('.dk-over', { state: 'detached' });
    assert.deepEqual(await t.log(), [['answer', order[2].slice(5), 'yes']]);
    assert.match(await t.page.textContent('.dk-who'), /Yes\. 12 hours\./);
    assert.match(await on(), /^dk-p-/);
    // and it can be taken back until the fortnight ends
    await t.key('Tab');
    assert.match(await on(), /^dk-r-/);
    await t.key('Enter');
    assert.deepEqual((await t.log()).map((x) => x[2]), [null]);
    assert.match(await on(), /^dk-p-/, 'the focus goes back to the photograph');
    for (const [k, name] of [['7', 'Dale Gillis'], ['n', 'What is counted next'], ['d', '3 to 16 December 1979'], ['a', 'Karen Arsenault’s folder'], ['b', 'Gary Snook’s folder']]) {
      await t.key(k);
      assert.equal(await t.page.textContent('.dk-over h2'), name, k);
      for (let i = 0; i < 12; i++) await t.key('Tab');
      assert.ok(await t.page.evaluate(() => !!document.activeElement.closest('.dk-over')), 'the tab key stays in the sheet');
      await t.key('Escape');
      assert.equal(await t.page.locator('.dk-over').count(), 0);
      assert.ok((await on()).startsWith('dk-'), `${k}: the focus is back on the desk`);
    }
    for (const [k, what] of [['t', 'phone'], ['r', 'rooms']]) { await t.key(k); assert.equal(await t.page.evaluate(() => document.documentElement.dataset.opened), what); }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the card: three lines, four answers with their price, and one tap answers', T, async () => {
  const t = await sit('chair=0');
  try {
    await t.page.click('.dk-person >> nth=1');
    const card = await t.page.evaluate(() => ({ text: document.querySelector('.dk-card').innerText, answers: [...document.querySelectorAll('.dk-answer')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()), role: document.querySelector('.dk-over').getAttribute('role'), inputs: document.querySelectorAll('.dk input, .dk select, .dk textarea').length }));
    assert.match(card.text, /Dorothy Zinck/); assert.match(card.text, /She wants/); assert.match(card.text, /You give/); assert.match(card.text, /Who pays/);
    assert.deepEqual(card.answers.map((a) => a.split(/ (?=\d|nothing|one hour|it is out)/)[0]), ['Yes', 'My word', 'No, to her face', 'Leave it']);
    for (const a of card.answers) assert.ok(a.split(' ').length > 2, `the price stands beside it: ${a}`);
    assert.equal(card.role, 'dialog'); assert.equal(card.inputs, 0, 'nothing is a form');
    await t.page.click('[data-how=word]');
    await t.page.waitForSelector('.dk-over', { state: 'detached' });
    // one word a fortnight: the next card says to whom it is out
    await t.page.click('.dk-person >> nth=3');
    assert.ok(await t.page.locator('[data-how=word]').isDisabled());
    assert.match(await t.page.innerText('[data-how=word]'), /out already, to Dorothy Zinck: one in a fortnight/);
    await t.key('Escape');
    // the same answer again takes it back; so does the line under the card
    await t.page.click('.dk-person .dk-slip >> nth=1');
    assert.equal(await t.page.getAttribute('[data-how=word]', 'aria-pressed'), 'true');
    await t.page.click('.dk-back');
    assert.equal((await t.log()).pop()[2], null);
    await t.key('Escape');
    assert.equal(await t.page.locator('.dk-mark').count(), 0);
    assert.deepEqual(await t.page.evaluate(() => [...new Set(globalThis.moments)].sort()), ['close-sheet', 'open-sheet', 'plan-cleared', 'plan-set']);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('a folder is a whole answer: one key pencils it in, and each line can be rubbed out', T, async () => {
  const t = await sit('chair=0');
  try {
    await t.key('a');
    assert.match(await t.page.innerText('.dk-open'), /Goes up[\s\S]*Goes down[\s\S]*Karen bets/);
    assert.equal(await t.page.locator('.dk-rub').count(), 0, 'nothing to rub out before it is in');
    await t.page.click('[data-dk=take]');
    await t.page.waitForSelector('.dk-rub');
    assert.deepEqual(await t.log(), [['takeFolder', 'karen']]);
    await t.page.waitForFunction(() => document.querySelector('.dk').dataset.light === 'dusk', null, { timeout: 5000 });      // the hours are spoken for, and the light turns
    const rows = await t.page.locator('.dk-rub').count();
    await t.page.click('.dk-rub >> nth=0');
    await t.page.waitForFunction((n) => document.querySelectorAll('.dk-rub').length === n - 1, rows);
    assert.equal(await t.page.locator('.dk-lines li.is-out').count(), 1, 'the line stays, struck out');
    await t.page.click('[data-dk="rub-hours"] >> nth=0');
    await t.page.waitForFunction((n) => document.querySelectorAll('.dk-rub').length === n - 2, rows);
    await t.key('Escape');
    assert.equal(await t.page.locator('.dk-mark').count(), 5);
    assert.match(await t.page.innerText('.dk-folder--a'), /Pencilled in/);
    await t.key('d');
    assert.match(await t.page.innerText('.dk-over'), /not spoken for/);
    await t.page.click('[data-dk=clear]');
    await t.page.waitForFunction(() => !document.querySelector('.dk-mark') && document.querySelector('.dk').dataset.light === 'morning');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('who is leaving lies face down, who has gone leaves the place, and what is coming loose says how long', T, async () => {
  const t = await sit('chair=0&case=recess');
  try {
    const murphy = t.page.locator('.dk-who.is-going');
    assert.match(await murphy.innerText(), /Keith\s+Murphy[\s\S]*Last time I ask/);
    assert.equal(await murphy.locator('img').count(), await murphy.locator('.dk-print .dk-obj img').count(), 'the face is not shown');
    await murphy.locator('button').first().click();
    assert.match(await t.page.innerText('.dk-last'), /goes for good/, 'the danger is said before it is too late');
    await t.key('Escape');
    assert.match(await t.page.innerText('.dk-plate.is-cracked'), /Deputy chair[\s\S]*Loose\. One week left/);
    assert.match(await t.page.innerText('.dk-plate.is-gone'), /Rafuse has it now/);
    // the crack is the largest thing on the plate, and crosses no letter
    const crack = await t.page.evaluate(() => { const p = document.querySelector('.dk-plate.is-cracked .dk-plate-in'), c = p.querySelector('.dk-cut'), range = document.createRange(); range.selectNodeContents(c); return { plate: p.offsetHeight, right: Math.max(...[...range.getClientRects()].map((r) => r.right)) - p.getBoundingClientRect().left, wide: p.offsetWidth }; });
    assert.ok(crack.right < crack.wide * 0.7, `the letters end before the crack (${Math.round(crack.right)})`);
    await t.open('chair=0&case=debts');
    const gone = t.page.locator('.dk-who.is-gone');
    assert.match(await gone.innerText(), /Keith Murphy/);
    assert.equal(await gone.locator('button').count(), 0, 'nobody answers there');
    // a word that has come due asks to be kept, put off once, or broken
    await t.page.click('.dk-person >> nth=0');
    assert.deepEqual(await t.page.locator('.dk-answer b').allTextContents(), ['Keep it', 'Ask for another day', 'Break it, to his face']);
    await t.page.click('[data-how=later]');
    assert.equal((await t.log())[0][0], 'settleWord');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the end of the fortnight asks once when the diary is empty, says who was left, and then it is morning', T, async () => {
  const t = await sit('chair=0');
  try {
    await t.key('e');
    assert.match(await t.page.innerText('.dk-over'), /The diary is empty[\s\S]*Take Karen’s, take Gary’s, or leave it empty\?/);
    await t.key('Escape');
    await t.key('2'); await t.key('3');
    await t.page.waitForSelector('.dk-over', { state: 'detached' });
    await t.key('e');
    assert.match(await t.page.innerText('.dk-over'), /have had no answer[\s\S]*find out in the morning/, 'it says who');
    assert.ok(!/Zinck/.test(await t.page.innerText('.dk-over h2')), 'and not who has one');
    await t.page.click('[data-dk="end-now"]');
    await t.page.waitForSelector('html[data-ready=morning]');
    assert.ok((await t.page.evaluate(() => globalThis.moments)).includes('turn-commit'));
    await t.page.click('[data-dk=desk]');
    await t.page.waitForSelector('html[data-ready=desk]');
    assert.match(await t.page.innerText('.dk-diary'), /17 to 30 December/);
    // an empty diary with a folder taken from the question itself
    await t.key('e');
    await t.page.click('[data-dk="end-take"] >> nth=0');
    await t.page.waitForSelector('html[data-ready=morning]');
    assert.deepEqual((await t.log()).slice(-2).map((x) => x[0]), ['takeFolder', 'endFortnight']);
    // a diary that is mostly free asks as well, and says that a folder writes over what is pencilled in
    await t.open('chair=0');
    await t.page.click('.dk-person .dk-slip >> nth=3'); await t.page.click('[data-how=yes]');
    await t.page.waitForSelector('.dk-mark');
    await t.key('e');
    assert.match(await t.page.innerText('.dk-over'), /214 hours are not spoken for[\s\S]*Take Karen’s, take Gary’s, or leave them as rest\?[\s\S]*writes over the answers/);
    await t.page.click('[data-dk="end-take"] >> nth=1');
    await t.page.waitForSelector('html[data-ready=morning]');
    // on a phone the morning is read from its first line, however far down the End key was
    await t.page.setViewportSize({ width: 390, height: 844 });
    await t.open('chair=0');
    await t.page.click('.dk-end');
    await t.page.click('[data-dk="end-now"]');
    await t.page.waitForSelector('html[data-ready=morning]');
    assert.equal(await t.page.evaluate(() => scrollY), 0);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the view from the chair comes once in a session, one key ends it, and reduced motion never sees it', T, async () => {
  const t = await sit('chair=1', { reduced: false });
  try {
    // the stand is ready while the room is still there; the desk is under it
    await t.page.waitForSelector('.dk-chair', { state: 'detached', timeout: 6000 });
    assert.equal(await t.page.evaluate(() => sessionStorage.getItem('allpol.chair')), '1');
    await t.page.evaluate(() => sessionStorage.clear());
    await t.page.goto(t.page.url());
    await t.page.waitForSelector('.dk-chair.is-here');
    assert.match(await t.page.textContent('.dk-room-name'), /Nora Breen/, 'the name is on the plate');
    await t.key('1');
    await t.page.waitForSelector('.dk-chair', { state: 'detached', timeout: 1500 });
    assert.equal(await t.page.locator('.dk-over').count(), 0, 'and the key does nothing else');
    await t.page.goto(t.page.url());
    await t.page.waitForSelector('html[data-ready]');
    assert.equal(await t.page.locator('.dk-chair').count(), 0, 'once in a session');
    await t.page.evaluate(() => sessionStorage.clear());
    await t.page.emulateMedia({ reducedMotion: 'reduce' });
    await t.page.goto(t.page.url());
    await t.page.waitForSelector('html[data-ready]');
    assert.equal(await t.page.locator('.dk-chair').count(), 0, 'not with reduced motion');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('every paper has the light of its own place, and every word can be read in all four lights', T, async () => {
  const t = await sit('chair=0');
  try {
    const at = await t.page.evaluate(() => [...document.querySelectorAll('.dk-sheet')].map((e) => { const r = e.getBoundingClientRect(); return [e.style.getPropertyValue('--x'), e.style.getPropertyValue('--y'), r.left, r.top].map(parseFloat); }));
    assert.ok(at.length > 14);
    for (const [x, y, left, top] of at) assert.ok(Math.abs(x - left) < 14 && Math.abs(y - top) < 14, `the light at ${x}, ${y} falls on what lies at ${Math.round(left)}, ${Math.round(top)}`);
    for (const [width, height] of [[1280, 800], [390, 844]]) for (const light of ['morning', 'afternoon', 'dusk', 'night']) {
      await t.page.setViewportSize({ width, height });
      await t.open(`chair=0&light=${light}`);
      assert.equal(await t.page.evaluate(() => document.querySelector('.dk').dataset.light), light);
      const a = await audit(t.page);
      assert.deepEqual(a.failures.map((f) => `${f.text} (${f.path}) ${f.ratio}`), [], `${light} at ${width}`);
      assert.equal(a.overflow, null);
      await t.page.click('.dk-person >> nth=0');
      const b = await audit(t.page);
      assert.deepEqual(b.failures.map((f) => `${f.text} (${f.path}) ${f.ratio}`), [], `the card by ${light} at ${width}`);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('a print that does not come leaves a card with the initials, and nothing on the desk is a dead button', T, async () => {
  const t = await sit('chair=0&bare=1');
  try {
    assert.deepEqual(await t.page.evaluate(() => [...document.querySelectorAll('.dk button')].map((b) => b.dataset.dk).filter((k) => ['phone', 'rooms', 'news', 'drawer', 'house', 'run-on'].includes(k))), [], 'what opens nothing is no button');
    await t.page.route('**/assets/portraits/*.avif', (r) => r.fulfill({ status: 200, contentType: 'image/avif', body: '' }));
    await t.open('chair=0');
    await t.page.waitForFunction(() => document.querySelectorAll('.dk-who .is-blank').length === 6, null, { timeout: 9000 });
    assert.match(await t.page.innerText('.dk-who .is-blank'), /N\. ?H\./);
  } finally { await t.close(); }
});

// ---- found by the second reader
const title = (t) => t.page.evaluate(() => document.querySelector('.dk-over h2')?.textContent || null);
const ready = (t) => t.page.evaluate(() => document.documentElement.dataset.ready);

test('a page that is left with a card open does not hold the next page still', T, async () => {
  const t = await sit('chair=0', { width: 390 });
  const moves = () => t.page.evaluate(() => { scrollTo(0, 300); return scrollY; });
  try {
    await t.page.tap('.dk-person');
    await t.page.waitForSelector('.dk-over');
    await t.page.evaluate(() => scrollTo(0, 0));
    assert.equal(await t.page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden', 'under a card the desk lies still');
    // the back key, or a strip of keys: the router draws the next page and says nothing to this one
    await t.page.evaluate(() => { document.getElementById('ui-main').innerHTML = '<p style="height:4000px">Another page</p>'; });
    assert.equal(await moves(), 300);
    // and a window that grows into a desk has no page to hold
    await t.open('chair=0');
    await t.page.tap('.dk-person');
    await t.page.setViewportSize({ width: 1280, height: 700 });
    assert.notEqual(await t.page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('a double click opens a card and answers nothing, and so does a key that is held down', T, async () => {
  const t = await sit('chair=0');
  try {
    for (let i = 0; i < 6; i++) {
      await t.open('chair=0');
      const name = await t.page.innerText(`.dk-person .dk-slip b >> nth=${i}`);
      await t.page.dblclick(`.dk-person .dk-hours >> nth=${i}`);
      await t.page.waitForTimeout(80);
      assert.deepEqual(await t.log(), [], `${name}: nobody was answered`);
      assert.equal(await title(t), name);
    }
    // put down with a double click: the second click opens nothing
    const at = await t.page.locator('button[data-dk=close]').boundingBox();
    await t.page.mouse.dblclick(at.x + 20, at.y + at.height / 2);
    assert.equal(await title(t), null);
    // the red key, twice: the question stands
    await t.page.dblclick('.dk-end');
    await t.page.waitForTimeout(80);
    assert.match(await title(t), /The diary is empty/);
    assert.equal(await ready(t), 'desk');
    await t.key('Escape');
    for (let i = 0; i < 6; i++) await t.page.keyboard.down('1');
    await t.page.waitForTimeout(80);
    await t.page.keyboard.up('1');
    assert.deepEqual(await t.log(), []);
    assert.equal(await title(t), 'Norman Hendriks');
    await t.key('1');
    assert.equal((await t.log()).length, 1, 'and pressed again it answers');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('E asks before it ends the fortnight, also when everybody has an answer', T, async () => {
  const t = await sit('chair=0&case=recess');
  try {
    await t.key('a'); await t.page.click('[data-dk=take]'); await t.key('Escape');
    await t.key('e');
    assert.equal(await ready(t), 'desk', 'one letter does not end a fortnight');
    assert.match(await t.page.innerText('.dk-over'), /End the fortnight\?[\s\S]*Everybody has an answer\. \d+ hours are not spoken for\./);
    await t.key('Escape');
    assert.equal(await title(t), null);
    await t.key('e'); await t.key('Enter');
    await t.page.waitForSelector('html[data-ready=morning]');
    // the red key itself is one stroke
    await t.open('chair=0&case=recess');
    await t.key('a'); await t.page.click('[data-dk=take]'); await t.key('Escape');
    await t.page.click('.dk-end');
    await t.page.waitForSelector('html[data-ready=morning]');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('if the fortnight cannot be ended the lamp comes back on, and it can be ended again', T, async () => {
  const t = await sit('chair=0');
  try {
    await t.page.evaluate(() => { const g = globalThis.stand.game, end = g.endFortnight; g.endFortnight = async () => { g.endFortnight = end; throw new Error('the disk is full'); }; });
    await t.page.click('.dk-end'); await t.page.click('[data-dk=end-now]');
    await t.page.waitForTimeout(300);
    assert.deepEqual(await t.page.evaluate(() => [document.querySelector('.dk').classList.contains('is-over'), document.querySelector('.dk-stage').inert]), [false, false]);
    assert.deepEqual(t.problems.splice(0), ['page error: the disk is full'], 'and nobody hides the mistake');
    await t.page.click('.dk-end'); await t.page.click('[data-dk=end-now]');
    await t.page.waitForSelector('html[data-ready=morning]');
  } finally { await t.close(); }
});

test('what somebody costs is said the same way everywhere: who goes for good, and a word that is due', T, async () => {
  const t = await sit('chair=0&case=recess');
  try {
    await t.page.click('.dk-who.is-going button');
    const rows = await t.page.locator('.dk-answer').allInnerTexts();
    assert.match(rows[2], /one hour; he goes for good/); assert.match(rows[3], /nothing; he goes for good/);
    assert.match(rows[1], /two fortnights/, 'your word still holds him');
    await t.key('Escape');
    // the last question names him, and what the others do
    await t.key('1'); await t.key('1');
    await t.page.waitForSelector('.dk-mark');
    await t.key('e'); await t.key('Escape'); await t.key('e');
    const end = await t.page.innerText('.dk-over');
    assert.match(end, /Keith Murphy goes for good\./); assert.match(end, /find out in the morning, and mind it more than a no\./);
    // a word that is due: its hours stand on the slip, and leaving it is breaking it
    await t.open('chair=0&case=debts');
    assert.match(await t.page.innerText('.dk-who >> nth=0'), /You gave your word: 10 hours/);
    await t.key('e'); await t.key('Escape'); await t.key('e');
    assert.match(await t.page.innerText('.dk-over'), /You gave Duncan McCallum and Sandy MacRury your word\. With no answer it is broken\./);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
  // a folder that says no to him says what that is
  const { folderSheet } = await import('../../ui/desk/pieces.js'), more = read('tests/fixtures/game/more.json').sheets.recess;
  const gary = { ...more.folders[0], yes: ['ask:burry'], no: ['ask:murphy', 'ask:crowell'] };
  const no = folderSheet(gary, more).split('A polite no, for you')[1].split('</ul>')[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(no, /Keith Murphy one hour; he goes for good Rev\. Peter Crowell one hour/);
});

test('a long name stays on its plate in the room', T, async () => {
  const t = await sit('chair=0', { reduced: false });
  try {
    for (const [width, height] of [[1280, 800], [1920, 1080], [390, 844]]) for (const name of ['Nora Breen', 'Christopher MacKenzie', 'Marie-Antoinette Beauchemin-Lafontaine']) {
      await t.page.setViewportSize({ width, height });
      const r = await t.page.evaluate(async (name) => {
        const { sitDown } = await import(new URL('ui/desk/chair.js', document.baseURI));
        const down = sitDown(document.querySelector('.dk'), { room: 'room-mp-office', name, light: 'morning', hold: 60, force: true, wait: 4000 });
        while (!document.querySelector('.dk-chair.is-here')) await new Promise((ok) => setTimeout(ok, 10));
        const p = document.querySelector('.dk-room-name'), box = p.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(p);
        const lines = [...range.getClientRects()], out = { left: Math.min(...lines.map((l) => l.left)) - box.left, right: box.right - Math.max(...lines.map((l) => l.right)), high: Math.max(...lines.map((l) => l.bottom)) - Math.min(...lines.map((l) => l.top)), wide: box.width, size: parseFloat(getComputedStyle(p).fontSize) };
        dispatchEvent(new PointerEvent('pointerdown')); await down;
        return out;
      }, name);
      assert.ok(r.left > r.wide * 0.05 && r.right > r.wide * 0.05, `${name} at ${width}: ${JSON.stringify(r)}`);
      assert.ok(r.high < r.wide * 0.17 && r.size >= 11, `${name} at ${width} is no taller than the plate and can be read: ${JSON.stringify(r)}`);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the tap that ends the view from the chair opens nothing on the desk', T, async () => {
  const t = await sit('chair=0', { width: 390, reduced: false });
  try {
    const at = await t.page.locator('.dk-person >> nth=0').boundingBox(), finger = await t.page.context().newCDPSession(t.page);
    await t.page.evaluate(() => sessionStorage.clear());
    await t.page.goto(t.page.url().replace('chair=0', 'chair=1'));
    await t.page.waitForSelector('.dk-chair.is-here');
    await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x + 40, y: at.y + 60 }] });
    await t.page.waitForTimeout(90);
    await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await t.page.waitForTimeout(500);
    assert.equal(await t.page.locator('.dk-chair').count(), 0, 'the view is over');
    assert.equal(await title(t), null, 'and nobody was opened');
    await t.page.waitForTimeout(300);
    await t.page.tap('.dk-person');
    assert.match(await title(t), /\w/, 'the next tap opens');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the print in the hand goes the way of the print on the desk when it does not come, and the focus finds its way back', T, async () => {
  const t = await sit('chair=0');
  try {
    // on a sharp screen the desk asks for the small file and the card for the large one, and only the large one fails
    const sharp = await t.page.context().newCDPSession(t.page);
    await sharp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
    await t.open('chair=0');
    await t.page.route('**/assets/portraits/*-512.*', (r) => r.fulfill({ status: 200, contentType: 'image/avif', body: '' }));
    await t.page.click('.dk-person >> nth=0');
    await t.page.waitForFunction(() => document.querySelector('.dk-card .dk-print.is-blank'), null, { timeout: 5000 });
    assert.match(await t.page.innerText('.dk-card .dk-print'), /N\. ?H\./);
    await t.key('Escape');
    // some browsers give a button no focus when it is clicked: the focus goes back to what was pressed all the same
    await t.page.evaluate(() => { document.activeElement?.blur(); document.querySelectorAll('.dk-person')[3].click(); });
    await t.key('Escape');
    assert.equal(await t.page.evaluate(() => document.activeElement?.dataset?.focusKey), await t.page.getAttribute('.dk-person >> nth=3', 'data-focus-key'));
  } finally { await t.close(); }
});

test('a plate that is gone has taken its screws with it, and the hole of a tag is in the tag', T, async () => {
  const t = await sit('chair=0&case=recess');
  try {
    for (const width of [1280, 390]) {
      await t.page.setViewportSize({ width, height: 844 });
      const look = await t.page.evaluate(() => {
        const screws = (q) => { const e = document.querySelector(`${q} .dk-plate-in`), s = getComputedStyle(e, '::before'); return s.content !== 'none' && s.display !== 'none'; };
        return { gone: screws('.dk-plate.is-gone'), sound: screws('.dk-plate.is-sound') || !!document.querySelector('.dk-plate.is-sound .dk-thing'), tags: [...document.querySelectorAll('.dk-tag')].filter((e) => e.checkVisibility()).map((e) => getComputedStyle(e).position) };
      });
      assert.deepEqual([look.gone, look.sound], [false, true], `at ${width}`);
      assert.ok(look.tags.length >= 2 && !look.tags.includes('static'), `at ${width}: ${look.tags}`);
    }
  } finally { await t.close(); }
});

test("a minister's title stays on its plate, sound or loose", T, async () => {
  const t = await sit('chair=0');
  try {
    for (const width of [1280, 390, 320]) {
      await t.page.setViewportSize({ width, height: 844 });
      await t.open('chair=0');
      const off = await t.page.evaluate(async () => {
        const { sitAt } = await import(new URL('ui/screens/desk.js', document.baseURI)), s = stand.game.desk();
        s.plates = [{ label: 'Minister of Indian Affairs and Northern Development', weeksLeft: 2 }, { label: 'Parliamentary secretary to the Minister of Indian Affairs', weeksLeft: null }, { label: 'Vice-chair, Standing Committee on Regional Development', weeksLeft: null }];
        await sitAt(document.getElementById('ui-main'), { game: { desk: () => s }, open: {}, chair: false });
        return [...document.querySelectorAll('.dk-plate-in')].map((e) => { const a = e.getBoundingClientRect(), b = e.querySelector('.dk-cut').getBoundingClientRect(); return [Math.round(b.top - a.top), Math.round(a.bottom - b.bottom), e.querySelector('.dk-cut').scrollHeight - e.querySelector('.dk-cut').clientHeight]; });
      });
      assert.equal(off.length, 3);
      for (const [top, foot, cut] of off) assert.ok(top >= 2 && foot >= 2 && cut <= 1, `at ${width}: ${JSON.stringify(off)}`);
    }
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('who says nothing gets no empty quotation marks', async () => {
  const { card, folderSheet } = await import('../../ui/desk/pieces.js'), s = read('tests/fixtures/game/sheet.json');
  assert.match(card(s.six[0], s), /<blockquote>“[^”]+”/);
  assert.doesNotMatch(card({ ...s.six[0], says: null }, s), /“”|null/);
  assert.match(folderSheet(s.folders[0], s), /bets:<\/b> “[^”]+”/);
  assert.doesNotMatch(folderSheet({ ...s.folders[0], bet: null }, s), /“”|null|bets:/);
});
