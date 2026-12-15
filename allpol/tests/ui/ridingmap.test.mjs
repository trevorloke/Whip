// The riding map in the game (Big Board item 4): #results draws the map from map/map.js (loaded only there), a tap
// on a riding opens its card with every candidate, their votes and their share; on a phone the squares come first
// and the map is a tab. Nothing is fetched from anywhere but the game's own server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('#results: tap a riding on the map and see every candidate with votes and share', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  const outside = [];
  const mapLoads = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })).newPage();
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (r) => { const u = r.url(); if (/ridings-1976ro|map\/map\.js/.test(u)) mapLoads.push(u); if (!u.startsWith('http://127.0.0.1') && !u.startsWith('data:') && !/fonts\.(googleapis|gstatic)\.com/.test(u)) outside.push(u); });
    await page.goto(`${srv.url}?gm=desk&seed=11`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
    assert.deepEqual(mapLoads, [], 'the map is not loaded on screens without one');
    await page.evaluate(async () => {
      const S = globalThis.__ALLPOL__, G = S.game;
      const m = await import(new URL('engine/continuity.js', location.href));
      m.callElection(G.state, S.world, { weeks: 1 });
      for (let i = 0; i < 4 && !(G.state.elections || []).some((e) => e.kind === 'general'); i++) { await G.endWeek(); G.nextWeek(); }
    });
    await page.evaluate(() => { location.hash = '#results'; });
    await page.waitForSelector('.sb-rmap .rm-map path.rm-r');
    // a large riding on the national map, away from the insets
    const target = await page.evaluate(() => {
      const ps = [...document.querySelectorAll('.sb-rmap path.rm-r[data-frame="national"]')].map((p) => [p, p.getBoundingClientRect()]).filter(([, r]) => r.width > 30 && r.height > 30);
      ps.sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height);
      const [p] = ps[3] || ps[0];
      p.scrollIntoView({ block: 'center' });
      return p.dataset.id;
    });
    const box = await page.evaluate((id) => { const p = document.querySelector(`.sb-rmap path.rm-r[data-frame="national"][data-id="${id}"]`); const len = p.getTotalLength(); const svg = p.ownerSVGElement; const m = p.getScreenCTM(); const b = p.getBBox(); const pt = svg.createSVGPoint(); pt.x = b.x + b.width / 2; pt.y = b.y + b.height / 2; const s = pt.matrixTransform(m); return { x: s.x, y: s.y, inside: p.isPointInFill(pt), len }; }, target);
    // click the riding itself (its centre if inside, else the element)
    if (box.inside) await page.mouse.click(box.x, box.y); else await page.dispatchEvent(`.sb-rmap path.rm-r[data-frame="national"][data-id="${target}"]`, 'click');
    const picked = await page.waitForFunction(() => document.querySelector('[data-riding-pick] .sb-riding')?.dataset.rid).then((h) => h.jsonValue());
    const want = await page.evaluate((id) => (globalThis.__ALLPOL__.game.view('elections')[0].ballots[id] || []).map(([party, name]) => name), picked);
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-riding-pick] .sb-ballot tbody tr')].map((tr) => ({ name: tr.querySelector('.sb-bal-who')?.innerText || '', votes: tr.querySelector('.sb-bal-n')?.innerText || '', share: tr.querySelector('.sb-bal-pct')?.innerText || '' })));
    console.log('PICKED', picked, JSON.stringify(rows));
    assert.ok(want.length >= 2, 'the riding had a contest');
    assert.equal(rows.length, want.length, 'every candidate is on the card');
    for (const n of want) assert.ok(rows.some((r) => r.name.includes(n)), `${n} is on the card`);
    for (const r of rows) { assert.match(r.votes, /^\d{1,3}(,\d{3})*$/, `votes for ${r.name}`); assert.match(r.share, /\d+\.\d/, `share for ${r.name}`); }
    // the squares open a riding too, and on a phone they come first
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { location.hash = '#house'; });
    await page.waitForSelector('.ui-commons');
    await page.evaluate(() => { location.hash = '#results'; });
    await page.waitForSelector('.ui-anyriding .sb-tab[aria-selected="true"][data-tab="grid"]');
    const sq = await page.evaluate(() => { const a = [...document.querySelectorAll('.ui-anyriding .sb-sq')].find((x) => x.dataset.rid !== document.querySelector('[data-riding-pick] .sb-riding')?.dataset.rid); a.scrollIntoView({ block: 'center' }); return a.dataset.rid; });
    await page.click(`.ui-anyriding .sb-sq[data-rid="${sq}"]`);
    await page.waitForFunction((id) => document.querySelector('[data-riding-pick] .sb-riding')?.dataset.rid === id, sq);
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'no sideways scroll at 390');
    await page.click('.ui-anyriding .sb-tab[data-tab="map"]');
    await page.waitForSelector('.ui-anyriding .sb-rmap .rm-map');
    assert.ok(mapLoads.length > 0, 'the map was loaded on #results');
    assert.deepEqual(outside, [], 'nothing leaves the game\'s own server');
    assert.deepEqual(problems, []);
  } finally { await browser.close(); await srv.close(); }
});
