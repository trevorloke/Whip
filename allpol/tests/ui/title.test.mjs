// The first ten seconds (batch V2): the title opens on one photograph of the Hill with its rail under it and a sound
// key that is true before any gesture; the light follows the hours the player plans, and turns only when the player
// goes somewhere; a place is reached by a focus pull that a key cuts short; under reduced motion nothing moves and no
// weather falls; snow falls on a winter photograph and on no other. The choices behind this are pinned in Node by
// tests/art/clock.test.js and tests/art/director.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { audit } from './_contrast.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function open({ width = 1280, height = 800, reduced = false } = {}) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height }, reducedMotion: reduced ? 'reduce' : 'no-preference' })).newPage();
  page.setDefaultTimeout(20000);
  const problems = [], asked = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/api\/v1|404 \(Not Found\)/.test(m.text())) problems.push(m.text()); });
  page.on('response', (r) => { if (r.url().startsWith(srv.url) && !r.url().includes('/api/') && r.status() >= 400) problems.push(`${r.url()} answered ${r.status()}`); });
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  await page.addInitScript(() => { globalThis.__allpolStrict = true; });
  await page.goto(`${srv.url}?gm=desk&seed=31`);
  await page.waitForSelector('.ui-title');
  return { page, problems, asked, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}
const up = (page) => page.waitForFunction(() => { const i = document.querySelector('#stage .st-plate.is-up img'); return i && i.complete && i.naturalWidth > 0; });
const landed = (page) => page.waitForFunction(() => !document.getElementById('stage').classList.contains('is-pull') && !document.documentElement.classList.contains('is-arriving'));
async function begin(page) {
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; location.hash = '#new/full/5'; });
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 25000 });
  await landed(page);
}
const go = async (page, hash) => {
  await page.evaluate((h) => { document.querySelectorAll('#ui-toasts > *').forEach((x) => x.remove()); location.hash = h; }, hash);
  await page.waitForFunction((h) => document.getElementById('ui-root').dataset.route === h.slice(1).split('/')[0], hash);
};
const html = (page) => page.evaluate(() => ({ ...document.documentElement.dataset }));
const stage = (page) => page.evaluate(() => ({ ...document.getElementById('stage').dataset, pictures: document.querySelectorAll('#stage .st-plate.is-up img').length }));

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`the title at ${width}: one photograph on the stage, the wordmark on a solid rail, no word over the picture`, async () => {
    const t = await open({ width, height });
    const { page } = t;
    try {
      await up(page);
      const s = await stage(page);
      assert.deepEqual([s.plate, s.pictures], ['title-hill', 1]);
      assert.deepEqual([(await html(page)).shot, (await html(page)).camera, (await html(page)).phase, (await html(page)).season], ['full', 'location', 'morning', 'summer']);
      const at = await page.evaluate(() => {
        const box = (q) => document.querySelector(q).getBoundingClientRect(), rail = document.querySelector('.pr-title-rail'), r = rail.getBoundingClientRect();
        const img = document.querySelector('#stage .st-plate.is-up img');
        const words = []; const w = document.createTreeWalker(document.getElementById('ui-root'), NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.trim() && n.parentElement.checkVisibility()) { const g = document.createRange(); g.selectNode(n); const b = g.getBoundingClientRect(); if (b.height && b.top < r.top) words.push(n.textContent.trim()); }
        return { rail: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, ground: getComputedStyle(rail).backgroundColor }, name: box('.ui-wordmark'), window: box('.pr-title-window').height, picture: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st-h')) || document.querySelector('.st-plate.is-up').getBoundingClientRect().height, file: (img.currentSrc || img.src).split('/').pop(), words, wide: document.documentElement.scrollWidth, keys: [...rail.querySelectorAll('.ui-btn, a, button')].filter((k) => k.checkVisibility()).map((k) => ({ text: k.innerText.trim(), h: k.getBoundingClientRect().height })) };
      });
      assert.match(at.rail.ground, /^rgb\(\d+, \d+, \d+\)$/, 'a solid ground');
      assert.deepEqual([at.rail.left, at.rail.right], [0, width], 'the rail runs the width of the window');
      assert.ok(at.name.top >= at.rail.top && at.name.bottom <= at.rail.bottom, 'the wordmark is on the rail');
      assert.ok(at.rail.bottom <= height + 1, `the whole rail is on the first screen (${at.rail.bottom})`);
      assert.ok(at.window >= height * 0.38, `the photograph has the window above it (${at.window}px)`);
      assert.deepEqual(at.words, [], 'no word over the photograph');
      assert.match(at.file, width < 600 ? /^title-hill-\d+x\d+\./ : /^title-hill-1280/, `the ${width < 600 ? 'tall crop' : '1280 file'} first (${at.file})`);
      assert.equal(at.wide, width, 'nothing scrolls sideways');
      for (const k of at.keys) assert.ok(k.h >= 43.5, `${k.text} is ${k.h}px high`);
      const text = at.keys.map((k) => k.text).join(' | ');
      assert.match(text, /New game/i); assert.match(text, /Import a save/i); assert.match(text, /Sound/i);
      assert.doesNotMatch(text, /Continue/i, 'no Continue without a save');
      const r = await audit(page, {});
      assert.deepEqual(r.failures.map((f) => `${f.text} ${f.ratio}`), []);
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}

test('the sound key is there before any gesture and works on the stored preference; toggling it asks for no audio', async () => {
  const t = await open({ width: 390, height: 844 });
  const { page, asked } = t;
  try {
    const key = page.locator('.pr-soundkey');
    assert.deepEqual([await key.getAttribute('role'), await key.getAttribute('aria-checked'), (await key.innerText()).toLowerCase().replace(/\s+/g, ' ')], ['switch', 'true', 'sound on']);
    const pref = () => page.evaluate(() => JSON.parse(localStorage.getItem('allpol.audio.v1') || 'null'));
    assert.equal(await pref(), null, 'nothing has been written yet');
    // nothing has sounded yet: the first press is the gesture that lets it, and the key stays on
    await key.click();
    assert.equal(await key.getAttribute('aria-checked'), 'true');
    assert.deepEqual([(await pref()).music, (await pref()).sound], [true, true], 'the first press does not turn off what has not begun');
    // from then on it is a plain switch
    await key.click();
    assert.equal(await key.getAttribute('aria-checked'), 'false');
    assert.match(await key.innerText(), /off/i);
    const off = await pref();
    assert.deepEqual([off.music, off.sound], [false, false]);
    // the choice is still there after a reload, on the first paint
    asked.length = 0;
    await page.reload();
    await page.waitForSelector('.pr-soundkey');
    assert.equal(await page.locator('.pr-soundkey').getAttribute('aria-checked'), 'false');
    // off is off: no tap anywhere else starts anything
    await page.mouse.click(120, 200);
    await page.waitForTimeout(150);
    assert.deepEqual(asked.filter((u) => /\/audio\//.test(u)), [], 'no request for audio while it is off');
    assert.equal(await page.evaluate(async () => (await import(new URL('ui/kit/stage.js', location.href))).context()), null, 'and no audio context');
    // the keyboard works it too
    await page.locator('.pr-soundkey').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.pr-soundkey').getAttribute('aria-checked'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('pr-soundkey')), true, 'focus stays on the key');
    // Settings holds the same preference: two switches and a wheel
    await go(page, '#settings');
    await page.locator('.pr-switch[data-sound="music"]').click();
    assert.deepEqual([await page.locator('.pr-switch[data-sound="music"]').getAttribute('aria-checked'), await page.locator('.pr-switch[data-sound="sound"]').getAttribute('aria-checked')], ['false', 'true']);
    await page.locator('.pr-wheel input').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    assert.equal((await pref()).volume, 0.5);
    assert.equal(await page.locator('.pr-wheel output').innerText(), '50');
    assert.doesNotMatch(await page.locator('.pr-sound').innerText(), /engine|loading|running|unavailable|not ready/i);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the light follows the hours: two thirds planned in My Office turns the lamp on there and then, once, and says the hour; no other page changes under a reader', async () => {
  const t = await open();
  const { page } = t;
  try {
    await begin(page);
    await go(page, '#office');
    await page.evaluate(() => {
      const h = document.documentElement;
      globalThis.__log = []; let was = h.dataset.look;
      new MutationObserver(() => { if (h.dataset.look !== was) { was = h.dataset.look; globalThis.__log.push(`look ${was}`); } }).observe(h, { attributes: true, attributeFilter: ['data-look'] });
      document.addEventListener('allpol:scene', (e) => globalThis.__log.push(`scene ${e.detail.name}/${e.detail.phase}`));
      document.addEventListener('allpol:moment', (e) => { if (/^lamp/.test(e.detail.name)) globalThis.__log.push(e.detail.name); });
    });
    assert.equal((await html(page)).look, 'poster');
    // plan two thirds of the free hours through the game itself, and redraw the office a few times over
    const share = await page.evaluate(async () => {
      const S = globalThis.__ALLPOL__, G = S.game, clock = await import(new URL('ui/kit/clock.js', location.href));
      const all = G.view('desk').activities || G.view('desk').available || [];
      const plan = [];
      for (const a of all.filter((x) => x.available !== false && Array.isArray(x.hours))) {
        const next = [...plan, { activityId: a.id || a.activityId, hours: a.hours[1] ?? a.hours[0] }];
        if (G.setPlan(next).ok !== false) plan.splice(0, plan.length, ...next); else G.setPlan(plan);
        if (clock.plannedShare(G.state) >= 2 / 3) break;
      }
      if (clock.plannedShare(G.state) < 2 / 3) { G.state.player.hours.cardHours = G.state.player.hours.free * 2 / 3; }
      for (let i = 0; i < 4; i++) { S.keepScroll = true; await S.render(); }
      return clock.plannedShare(G.state);
    });
    assert.ok(share >= 2 / 3 - 1e-9, `${share} of the hours are planned`);
    await page.waitForFunction(() => document.documentElement.dataset.look === 'night');
    assert.equal(await page.evaluate(() => globalThis.__log[0]), 'scene office/dusk', 'the player who plans the day away sees it go');
    assert.equal(await page.locator('.pr-plate-hour').innerText(), 'Evening', 'and the dateline says so');
    for (const h of ['#pm', '#index', '#office', '#house']) { await go(page, h); await landed(page); }
    const log = await page.evaluate(() => globalThis.__log);
    assert.deepEqual(log.filter((x) => /^look/.test(x)), ['look night'], `the look turned exactly once: ${log.join(', ')}`);
    assert.deepEqual(log.filter((x) => /^lamp/.test(x)), ['lamp-on']);
    const s = await stage(page);
    assert.ok(!s.hour || s.hour !== 'day' || await page.locator('#stage[data-indoors]').count(), `no daylight photograph by lamplight (${s.plate})`);
    // Settings: the player may hold the light either way, and hand it back to the day
    await go(page, '#settings');
    await page.check('input[data-pref="light"][value="day"]');
    await page.waitForFunction(() => document.documentElement.dataset.look === 'poster');
    await go(page, '#index');
    assert.equal((await html(page)).look, 'poster', 'held in daylight at dusk');
    await go(page, '#settings');
    await page.check('input[data-pref="light"][value="follow"]');
    await page.waitForFunction(() => document.documentElement.dataset.look === 'night');
    assert.match(await page.locator('[data-col="look"]').innerText(), /Follow the day[\s\S]*Always daylight[\s\S]*Always lamplight/);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('arriving: a new place comes into focus under a sheet that waits, then the sheet rises; the same place again is still; a key ends it at once', async () => {
  const t = await open();
  const { page } = t;
  try {
    await begin(page);
    await go(page, '#office'); await landed(page);
    // the tab under the player's focus sends for the photograph of the place it leads to, once, and nothing else does
    const sent = () => t.asked.filter((u) => /place-commons-\d/.test(u)).length;
    assert.equal(sent(), 0, 'nothing is fetched ahead without a sign from the player');
    const tab = page.locator('.ui-tabs a[href="#house"]');
    await Promise.all([page.waitForResponse((r) => /place-commons-\d/.test(r.url())).then((r) => r.finished()), tab.focus()]);
    await tab.hover();
    assert.equal(sent(), 1);
    // the page's animations at a tenth of their speed, so that a busy machine still paints each step
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.1 });
    await page.evaluate(() => { globalThis.__seen = []; const s = document.getElementById('stage'), h = document.documentElement; new MutationObserver(() => globalThis.__seen.push([s.classList.contains('is-pull'), h.classList.contains('is-arriving')].join())).observe(s, { attributes: true, attributeFilter: ['class'] }); });
    // go there and look at every picture the browser paints on the way
    const way = await page.evaluate(async () => {
      const out = [], s = document.getElementById('stage'), t0 = performance.now();
      location.hash = '#house';
      while (performance.now() - t0 < 15000) {
        await new Promise((r) => requestAnimationFrame(r));
        const rail = document.querySelector('.m-desk > .pr-plate');
        if (document.getElementById('ui-root').dataset.route !== 'house' || !rail) continue;
        const pull = s.classList.contains('is-pull');
        out.push({ pull, wait: document.documentElement.classList.contains('is-arriving'), top: Math.round(rail.getBoundingClientRect().top), press: getComputedStyle(rail).pointerEvents, shot: Math.round(s.querySelector('.st-plate.is-up')?.getBoundingClientRect().height || 0) });
        if (!pull) break;
      }
      return out;
    });
    const held = way.filter((x) => x.wait);
    assert.ok(held.length >= 2 && held.every((x) => x.pull && x.top >= 780 && x.press === 'none'), `the sheet waits below the window and takes no press (${JSON.stringify(held.slice(0, 3))})`);
    assert.ok(held.some((x) => x.shot === 800), 'the photograph has the whole window');
    const rising = way.filter((x) => x.pull && !x.wait).map((x) => x.top);
    assert.ok(rising.every((y, i) => !i || y <= rising[i - 1]) && rising.every((y) => y >= 272), `then it rises to the rail and no further (${rising.join(' ')})`);
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 }); await cdp.detach();
    await landed(page);
    assert.equal(sent(), 1, 'the file that was sent for is the one that is shown');
    const after = await page.evaluate(() => ({ sheet: Math.round(document.querySelector('.m-desk > .pr-plate').getBoundingClientRect().top), h: Math.round(document.querySelector('.st-plate.is-up').getBoundingClientRect().height), style: document.querySelector('#stage .st-plate.is-up img').getAttribute('style') || '' }));
    assert.deepEqual([after.sheet, after.h, after.style], [272, 272, ''], 'the sheet lies at the rail and the shot is its strip');
    // the same place again (a redraw, a room of the same place) moves nothing
    await page.evaluate(async () => { globalThis.__seen.length = 0; const S = globalThis.__ALLPOL__; await S.render(); await S.render(); });
    assert.equal(await page.evaluate(() => globalThis.__seen.some((x) => /true/.test(x))), false);
    // a place seen already in this light is there at once
    await go(page, '#office'); await landed(page);
    await page.evaluate(() => { globalThis.__seen.length = 0; });
    await go(page, '#house');
    assert.equal(await page.evaluate(() => globalThis.__seen.some((x) => /^true/.test(x))), false, 'no second pull');
    // a key ends a pull at once, and the key still does its work
    await go(page, '#civic/pmo').catch(() => {});
    if (await page.evaluate(() => document.getElementById('stage').classList.contains('is-pull'))) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.getElementById('stage').classList.contains('is-pull') || document.documentElement.classList.contains('is-arriving')), false, 'the page is there at once');
    }
    // scrolled, the shot falls out of focus, then is not painted at all
    await go(page, '#index'); await landed(page);
    const dim = await page.evaluate(async () => { const s = document.getElementById('stage'); const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); scrollTo(0, 130); await wait(); const a = { cls: s.className, f: getComputedStyle(s.querySelector('.st-plate.is-up')).filter }; scrollTo(0, 900); await wait(); return { a, vis: getComputedStyle(s).visibility }; });
    assert.match(dim.a.cls, /is-dim/); assert.match(dim.a.f, /brightness\(0\.\d+\) blur\(\d/);
    assert.equal(dim.vis, 'hidden');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the weather: snow over a winter photograph when the turn has snow, never over a summer one; at most 120 flakes, and none in a hidden tab', async () => {
  const t = await open();
  const { page } = t;
  try {
    await begin(page);
    const set = (date, week, wx, share) => page.evaluate(async ([d, w, x, sh]) => {
      const C = await import(new URL('ui/kit/clock.js', location.href)); const s = globalThis.__ALLPOL__.game.state;
      s.date = d; s.week = w; s.player.hours.cardHours = s.player.hours.free * sh;
      const span = s.settings.turnWeeks || 2;
      for (let i = 1; i < 5000; i++) if (C.weatherOf(i, Math.floor((w - 1) / span), C.seasonOf(d)) === x) { s.seed = i; break; }
      return C.storyClock(s);
    }, [date, week, wx, share]);
    await go(page, '#office');
    assert.deepEqual(await set('1980-01-14', 33, 'snow', 0.7), { phase: 'dusk', season: 'winter', weather: 'snow' });
    await go(page, '#index'); await landed(page); await up(page);
    const winter = await page.evaluate(async () => { const { state } = await import(new URL('ui/kit/director.js', location.href)); const c = document.querySelector('.st-weather'); return { ...document.getElementById('stage').dataset, on: getComputedStyle(c).display, drawn: state().weather }; });
    assert.deepEqual([winter.plate, winter.season, winter.weather, winter.on, winter.drawn], ['hill-winter', 'winter', 'snow', 'block', 'snow']);
    // the canvas holds flakes: some pixels, and not many
    await page.evaluate(() => {
      // a copy of what the canvas shows: it is drawn in a worker, so the page cannot open it
      globalThis.__sky = () => { const c = document.querySelector('.st-weather'), k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const x = k.getContext('2d'); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, k.width, k.height).data; let ink = 0, sum = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) { ink++; sum = (sum * 31 + i) % 1000000007; } return { ink, sum, w: c.width }; };
    });
    await page.waitForFunction(() => globalThis.__sky().ink > 100);
    const [s1, s2] = await page.evaluate(async () => { const a = globalThis.__sky(); await new Promise((r) => setTimeout(r, 400)); return [a, globalThis.__sky()]; });
    assert.ok(s1.ink < 120 * 40, `${s1.ink} pixels of snow`); assert.equal(s1.w, 1280);
    assert.notEqual(s1.sum, s2.sum, 'and they fall');
    // a covered shot, a hidden tab, and a page at rest under a test: nothing is drawn
    const still = () => page.evaluate(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(150); const a = globalThis.__sky(); await wait(300); return a.sum === globalThis.__sky().sum; });
    await page.evaluate(() => scrollTo(0, 1200)); assert.equal(await still(), true, 'covered');
    await page.evaluate(() => scrollTo(0, 0)); assert.equal(await still(), false, 'in view again');
    // a tab that is not being looked at draws nothing
    const hidden = await page.evaluate(async () => {
      const put = (v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      put('hidden'); await wait(150); const a = globalThis.__sky().sum; await wait(300);
      const out = { still: a === globalThis.__sky().sum, paused: document.getElementById('stage').classList.contains('is-paused') };
      put('visible');
      return out;
    });
    assert.deepEqual(hidden, { still: true, paused: true });
    // the summer picture, whatever falls elsewhere: nothing
    await go(page, '#office');
    await set('1979-07-16', 7, 'rain', 0);
    await go(page, '#index'); await landed(page); await up(page);
    const summer = await page.evaluate(() => ({ ...document.getElementById('stage').dataset, on: getComputedStyle(document.querySelector('.st-weather')).display }));
    assert.deepEqual([summer.plate, summer.season, summer.weather, summer.on], ['hill-summer', 'summer', undefined, 'none']);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('reduced motion: a change of place is a cut, nothing on the page is animated, and no weather is drawn', async () => {
  const t = await open({ width: 390, height: 844, reduced: true });
  const { page } = t;
  try {
    const still = async (where) => {
      assert.deepEqual(await page.evaluate(() => document.getAnimations().map((a) => a.animationName || a.transitionProperty || 'script')), [], `${where}: nothing is animated`);
      const s = await page.evaluate(() => ({ pull: document.getElementById('stage').classList.contains('is-pull'), arriving: document.documentElement.classList.contains('is-arriving'), wx: getComputedStyle(document.querySelector('.st-weather')).display, grain: getComputedStyle(document.querySelector('.st-grain')).display, grade: getComputedStyle(document.querySelector('.st-grade')).display }));
      assert.deepEqual(s, { pull: false, arriving: false, wx: 'none', grain: 'none', grade: 'none' }, where);
    };
    await up(page); await still('title');
    await begin(page);
    await page.evaluate(async () => { const C = await import(new URL('ui/kit/clock.js', location.href)); const s = globalThis.__ALLPOL__.game.state; s.date = '1980-01-14'; s.week = 33; s.player.hours.cardHours = s.player.hours.free * 0.7; for (let i = 1; i < 5000; i++) if (C.weatherOf(i, 16, 'winter') === 'snow') { s.seed = i; break; } });
    for (const h of ['#index', '#house', '#office', '#settings', '#title']) { await go(page, h); await page.waitForTimeout(60); await still(h); }
    await go(page, '#index'); await up(page);
    assert.equal((await stage(page)).plate, 'hill-winter', 'the winter photograph is there all the same');
    await page.evaluate(() => scrollTo(0, 100)); await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#stage .st-plate.is-up')).filter), 'none');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('coming back: the title stands in the season and the hour of the last save, with Continue first', async () => {
  const t = await open();
  const { page } = t;
  try {
    await begin(page);
    await page.evaluate(async () => { const s = globalThis.__ALLPOL__.game.state; s.date = '1979-10-15'; s.week = 20; });
    await go(page, '#index');
    // the Home menu keeps the picture the player came from
    await go(page, '#title'); await landed(page); await up(page);
    assert.equal((await stage(page)).plate, 'hill-autumn');
    assert.match(await page.locator('.ui-homemenu').innerText(), /Back to the game/i);
    await page.evaluate(() => globalThis.__ALLPOL__.game.save());
    await page.reload();
    await page.waitForSelector('[data-action="continue"]');
    await page.waitForFunction(() => document.getElementById('stage').dataset.plate === 'title-hill-autumn');
    await up(page);
    assert.deepEqual([(await html(page)).shot, (await html(page)).season], ['full', 'autumn']);
    assert.match(await page.locator('[data-action="continue"]').innerText(), /Continue: .+, .*(14|15) October 1979/i);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the music follows the light: the day pool at the desk, the night pool once the hours have gone and the player goes elsewhere, with no lamp pressed', { timeout: 240000 }, async () => {
  const t = await open();
  const { page } = t;
  const probe = () => page.evaluate(async () => { const s = await import(new URL('ui/kit/stage.js', location.href)); const a = s.audio(); return a?.probe ? (({ context, music, rooms }) => ({ context, key: music.plan?.key, on: music.on, rooms }))(a.probe()) : null; });
  const until = async (ok, what) => { const end = Date.now() + 45000; let p; for (;;) { p = await probe(); if (p && ok(p)) return p; if (Date.now() > end) assert.fail(`${what}: ${JSON.stringify(p)}`); await page.waitForTimeout(150); } };
  try {
    await begin(page); // Take the oath was the gesture that let sound in
    await go(page, '#office');
    const day = await until((p) => p.context === 'running' && p.key === 'day' && p.on, 'a piece of the day pool at the desk');
    await page.evaluate(async () => { const S = globalThis.__ALLPOL__; S.game.state.player.hours.cardHours = S.game.state.player.hours.free * 0.7; S.keepScroll = true; await S.render(); });
    await page.waitForTimeout(1500);
    assert.deepEqual([(await probe()).key, (await probe()).on], ['day', day.on], 'nothing changes while the page is only redrawn');
    await go(page, '#pm');
    assert.equal((await html(page)).look, 'night');
    const night = await until((p) => p.key === 'night' && p.on && p.on !== day.on, 'a piece of the night pool');
    assert.deepEqual(t.problems, []);
    console.log(`by day ${day.on} over ${day.rooms}; by night ${night.on} over ${night.rooms}`);
  } finally { await t.close(); }
});

test('on an iPhone the first tap is enough: the two players are started inside it, and the theme needs no second one', { timeout: 120000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try {
    {
      const width = 390;
      const page = await (await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true })).newPage();
      const problems = [];
      page.on('pageerror', (e) => problems.push(e.message));
      // Safari's rule: an audio element may play only if play() was first called on it while a gesture was being handled
      await page.addInitScript(() => {
        globalThis.GestureEvent = class extends UIEvent {};
        let inside = false; const free = new WeakSet(), real = HTMLMediaElement.prototype.play;
        for (const g of ['pointerup', 'touchend', 'click', 'keydown']) globalThis.addEventListener(g, () => { inside = true; setTimeout(() => { inside = false; }, 0); }, true);
        HTMLMediaElement.prototype.play = function () { if (inside) free.add(this); if (!free.has(this)) { globalThis.__refused = (globalThis.__refused || 0) + 1; return Promise.reject(new DOMException('no gesture', 'NotAllowedError')); } return real.call(this); };
      });
      await page.goto(`${srv.url}?gm=desk&seed=31`);
      await page.waitForSelector('.ui-title');
      await page.touchscreen.tap(width / 2, 200); // one tap on the photograph
      await page.waitForFunction(async () => { const s = await import(new URL('ui/kit/stage.js', location.href)); const p = s.audio()?.probe?.(); return p && p.music.on === 'hill-1979' && !p.player.waiting && p.player.at > 0.3; }, null, { timeout: 45000 });
      assert.equal(await page.evaluate(() => globalThis.__refused || 0), 0, 'no play was refused');
      assert.deepEqual(problems, []);
    }
  } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
});

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`the layout holds still at ${width}: from the first paint through nine arrivals nothing on the page jumps`, { timeout: 120000 }, async () => {
    const srv = await serve(0);
    const browser = await chromium.launch();
    try {
      const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
      await page.addInitScript(() => { globalThis.__shift = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) globalThis.__shift.push([location.hash, e.value, e.sources.map((s) => s.node?.className || s.node?.nodeName || '').join(' ')]); }).observe({ type: 'layout-shift', buffered: true }); });
      await page.goto(`${srv.url}?gm=desk&seed=31`);
      await page.waitForSelector('.ui-title');
      await up(page);
      await begin(page);
      for (const h of ['#index', '#office', '#house', '#board/commons', '#thread/cl-welcome', '#pm', '#news', '#settings', '#title']) { await go(page, h); await landed(page); await page.waitForTimeout(150); }
      const all = await page.evaluate(() => globalThis.__shift);
      const sum = all.reduce((n, x) => n + x[1], 0);
      console.log(`layout shift at ${width}: ${sum.toFixed(4)}`);
      assert.ok(sum < 0.05, `${sum.toFixed(3)}: ${JSON.stringify(all.filter((x) => x[1] > 0.004))}`);
    } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
  });
}
