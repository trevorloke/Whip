// The desk from straight above (ui/kit/deskset.js) on its stand: which pictures are asked for and when, the change of
// light, reduced motion, a missing file, and ink on the lit paper measured from the pictures the browser shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function open(browser, srv, query, { w = 1280, h = 800, route = null, ...more } = {}) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, ...more })).newPage();
  const asked = [], errs = [];
  page.on('request', (r) => { const m = /assets\/gen\/(desk-[^/]+)$/.exec(r.url()); if (m) asked.push(m[1]); });
  page.on('pageerror', (e) => errs.push(e.message));
  if (route) await page.route(route, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(`${srv.url}tests/ui/stand/desk-set.html?${query}`);
  await page.waitForSelector('.dk-top');
  await page.waitForLoadState('networkidle');
  return { page, asked, errs };
}
const OTHER = { morning: /-(afternoon|dusk|night|lamp)-/, night: /desk-(above|paper)-(\d|afternoon|dusk)|desk-cup-\d/ };

test('only the pictures of the light that is on are asked for; the rest come when the browser is idle', { timeout: 120000 }, async () => {
  const srv = await serve(0), browser = await chromium.launch();
  try {
    for (const light of ['morning', 'night']) {
      const { page, asked, errs } = await open(browser, srv, `light=${light}&nowarm`);
      assert.deepEqual(errs, []);
      assert.equal(asked.filter((f) => f.startsWith('desk-above')).length, 1, asked.join(' '));
      assert.match(asked.find((f) => f.startsWith('desk-above')), /-1760\./, 'at the size of the window');
      assert.ok(asked.some((f) => f.startsWith('desk-paper')) && asked.some((f) => f.startsWith('desk-telephone')));
      assert.deepEqual(asked.filter((f) => OTHER[light].test(f)), []);
      assert.equal(await page.$$eval('.dk-top, .dk-thing', (es) => es.every((e) => e.getAttribute('aria-hidden') === 'true' && getComputedStyle(e).pointerEvents === 'none')), true);
      await page.context().close();
    }
    const { page, asked } = await open(browser, srv, 'light=dusk');
    await page.waitForFunction(() => performance.getEntriesByType('resource').filter((r) => /desk-above-/.test(r.name)).length >= 4, null, { timeout: 30000 });
    assert.equal(new Set(asked.filter((f) => f.startsWith('desk-above'))).size, 4);
  } finally { await browser.close(); await srv.close(); }
});

test('the light changes: the new picture fades in over the old one; under reduced motion it is a cut; without its picture the leather stands', { timeout: 120000 }, async () => {
  const srv = await serve(0), browser = await chromium.launch();
  const state = () => [...document.querySelectorAll('.dk-top img')].map((i) => ({ src: i.currentSrc, o: Number(getComputedStyle(i).opacity), t: getComputedStyle(i).transitionDuration, w: i.naturalWidth }));
  try {
    const a = await open(browser, srv, 'light=dusk&nowarm');
    await a.page.click('a[data-l="night"]');
    await a.page.waitForFunction(() => { const i = [...document.querySelectorAll('.dk-top img')]; return i.length === 2 && !i[1].classList.contains('is-wait'); });
    await a.page.waitForTimeout(1400);
    const s = await a.page.evaluate(state);
    assert.match(s[0].src, /desk-above-dusk/); assert.match(s[1].src, /desk-above-night/); assert.equal(s[1].o, 1); assert.equal(s[1].t, '1.1s');
    const b = await open(browser, srv, 'light=dusk&nowarm', { reducedMotion: 'reduce' });
    await b.page.click('a[data-l="night"]');
    assert.deepEqual([...new Set((await b.page.evaluate(state)).map((x) => x.t))], ['0s']);
    const c = await open(browser, srv, 'light=night&nowarm', { route: /desk-(above|cup)-night|desk-cup-lamp|desk-paper-night/ });
    assert.deepEqual(c.errs, []);
    const bare = await c.page.evaluate(() => ({ tile: getComputedStyle(document.querySelector('.dk-top i')).backgroundImage, paper: getComputedStyle(document.querySelector('#stage .dk-sheet')).backgroundColor, box: document.querySelector('.dk-top').getBoundingClientRect().height }));
    assert.match(bare.tile, /leather/); assert.notEqual(bare.paper, 'rgba(0, 0, 0, 0)'); assert.equal(bare.box, 800);
  } finally { await browser.close(); await srv.close(); }
});

test('ink on the lit paper reads at its darkest place: over 7 to 1 by day, over 5 to 1 by lamp, on a desk and on a phone', { timeout: 180000 }, async (t) => {
  const srv = await serve(0), browser = await chromium.launch();
  try {
    for (const [w, h] of [[1280, 800], [390, 844]]) for (const light of ['morning', 'afternoon', 'dusk', 'night']) {
      const { page, asked } = await open(browser, srv, `light=${light}&nowarm`, { w, h });
      const m = await page.evaluate(async () => {
        const cs = getComputedStyle(document.querySelector('#stage .dk-sheet')), im = new Image();
        im.src = /url\("([^"]+)"\)/.exec(cs.backgroundImage)[1]; await im.decode();
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = (r, G, b) => 0.2126 * lin(r / 255) + 0.7152 * lin(G / 255) + 0.0722 * lin(b / 255);
        const d = g.getImageData(0, 0, c.width, c.height).data; let least = 9;
        for (let i = 0; i < d.length; i += 4) least = Math.min(least, lum(d[i], d[i + 1], d[i + 2]));
        const of = (hex) => { const n = parseInt(hex.slice(1), 16); return (least + 0.05) / (lum(n >> 16, (n >> 8) & 255, n & 255) + 0.05); };
        const st = getComputedStyle(document.getElementById('desk'));
        return { ink: of(st.getPropertyValue('--dk-ink').trim()), ink2: of(st.getPropertyValue('--dk-ink2').trim()), size: cs.backgroundSize, wide: document.documentElement.scrollWidth };
      });
      const lamp = light === 'dusk' || light === 'night';
      t.diagnostic(`${light} at ${w}: ink ${m.ink.toFixed(2)}, second ink ${m.ink2.toFixed(2)}`);
      assert.ok(m.ink >= (lamp ? 5 : 7), `${light} at ${w}: ink ${m.ink.toFixed(2)}`);
      assert.ok(m.ink2 >= 4.5, `${light} at ${w}: second ink ${m.ink2.toFixed(2)}`);
      assert.equal(m.wide, w, 'nothing runs off to the side');
      if (w === 390) { assert.match(m.size, /^390px 1500(\.\d+)?px$/); assert.ok(asked.some((f) => /desk-above.*-780x3000\./.test(f))); assert.ok(!asked.some((f) => /desk-above.*-(880|1760|2640)\./.test(f))); }
      await page.context().close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('type on a thing can be read before its picture has come: the ground is there, and no edge of it shows round the picture', { timeout: 120000 }, async () => {
  const srv = await serve(0), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 700, height: 420 } })).newPage();
    await page.goto(`${srv.url}tests/ui/stand/desk-set.html?light=morning&nowarm`); await page.waitForSelector('.dk-top');
    for (const light of ['morning', 'night']) for (const name of ['folder', 'diary', 'newspaper', 'plate', 'plate-cracked', 'print-back', 'tag']) {
      const m = await page.evaluate(async ([n, l]) => {
        const { deskThing } = await import('/allpol/ui/kit/deskset.js');
        const box = document.createElement('div'); box.innerHTML = deskThing(n, l); document.body.append(box);
        const e = box.querySelector('.dk-thing'), cs = getComputedStyle(e), im = box.querySelector('img');
        const [, r, g, b] = /rgb\((\d+), (\d+), (\d+)\)/.exec(cs.backgroundImage).map(Number), [x, y] = cs.backgroundPosition.split(' ').map(parseFloat), [w, h] = cs.backgroundSize.split(' ').map(parseFloat);
        im.src = im.currentSrc || im.src; await im.decode();
        const k = im.naturalWidth / im.offsetWidth, c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const d = c.getContext('2d', { willReadFrequently: true }); d.drawImage(im, 0, 0);
        const a = d.getImageData(0, 0, c.width, c.height).data; let least = 255;
        for (let v = y - im.offsetTop + 1; v < y + h - im.offsetTop - 1; v++) for (let u = x - im.offsetLeft + 1; u < x + w - im.offsetLeft - 1; u++) least = Math.min(least, a[(Math.round(v * k) * c.width + Math.round(u * k)) * 4 + 3]);
        const lin = (q) => (q / 255 <= 0.04045 ? q / 255 / 12.92 : ((q / 255 + 0.055) / 1.055) ** 2.4);
        box.remove();
        return { least, lum: 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) };
      }, [name, light]);
      assert.ok((m.lum + 0.05) / (0.0103 + 0.05) > 3.4 && (/plate/.test(name) || (m.lum + 0.05) / (0.0103 + 0.05) >= 4.5), `${name} by ${light}: ink on the ground alone`);
      assert.ok(m.least > 230, `${name} by ${light}: the picture covers its ground (${m.least})`);
    }
  } finally { await browser.close(); await srv.close(); }
});
