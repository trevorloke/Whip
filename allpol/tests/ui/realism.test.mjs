// The realism ratchet (tests/ui/_realism.mjs) and the stage in the page. The ratchet is the list of drawn things
// still allowed on screen, each with the batch of the realism build that removes it: it may only shrink, and is
// empty when the build is done. The walk that enforces it on every screen is tests/ui/contrast.test.mjs (one visit
// a screen); this file holds the list to its rules and checks the seams in a real page: #stage and #curtain are the
// same nodes after ten route changes, one scene event per change of scene, "press" on a click, the shot height in
// px, the freeze hook, and the three index files. Run alone: node --test tests/ui/realism.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { DRAWN, PRINTED, GONE, survey, tally } from './_realism.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

// The ratchet: the number of kinds of drawn thing still allowed. It was 22 when the realism build began (V0).
// A batch that removes a kind lowers this number in the same commit; it never goes up.
const CEILING = 4;

test('the ratchet: every drawn thing still allowed names the batch that removes it, and the list only shrinks', () => {
  const plan = JSON.parse(readFileSync(new URL('../../design/realism/batches.json', import.meta.url), 'utf8'));
  const batches = plan.chains.visual.map((b) => b.id);
  assert.ok(batches.includes('V0') && batches.includes('V15'), 'the visual batches are read from the plan');
  assert.ok(DRAWN.length <= CEILING, `${DRAWN.length} kinds of drawn art are allowed; the ceiling is ${CEILING} and only comes down`);
  const sels = new Set();
  for (const d of DRAWN) {
    assert.ok(d.sel && d.what && d.until, `an entry names its selector, what it is and its batch: ${JSON.stringify(d)}`);
    assert.ok(batches.includes(d.until), `${d.sel}: "${d.until}" is a visual batch of the plan`);
    assert.notEqual(d.until, 'V0', `${d.sel}: nothing is left to V0`);
    assert.ok(['svg', 'part', 'native', undefined].includes(d.kind), `${d.sel}: kind ${d.kind}`);
    assert.ok(!sels.has(d.sel), `${d.sel} is listed once`);
    sels.add(d.sel);
  }
  for (const [sel, what] of PRINTED) assert.ok(sel && what, 'a printed artefact names its selector and what it is');
  for (const sel of GONE) { assert.equal(typeof sel, 'string'); assert.ok(!sels.has(sel), `${sel} cannot be both allowed and gone`); }
  // V1b: picture slots, face() and the code-drawn cartoon are off the allowed list, and may not come back
  for (const sel of ['svg.pl-cut', 'svg.ap-cari', 'svg.ap-cartoon']) { assert.ok(![...sels].some((x) => x.includes(sel)), `${sel} is no longer allowed`); assert.ok(GONE.some((g) => g === sel || g.startsWith(`${sel}:not(`)), `${sel} is on the gone list`); }
  assert.ok(!DRAWN.some((d) => ['V1a', 'V1b', 'V2', 'V3'].includes(d.until)), 'nothing is left to a batch that has landed');
  // V3: icons, seals, badges and stamps are gone, and no native-looking form control is allowed any more
  for (const sel of ['svg.ap-icon', 'svg.ap-seal', 'svg.ap-badge', 'svg.ap-stamp']) assert.ok(GONE.includes(sel) && !sels.has(sel), `${sel} is on the gone list`);
  assert.ok(!DRAWN.some((d) => d.kind === 'native'), 'every select, radio, check box and range wears the kit');
  // R1: the sunburst, the drawn hero and the tower of the wait are gone
  for (const sel of ['.ui-burst', 'svg.ui-hero-art', 'svg.pr-tower']) assert.ok(GONE.includes(sel) && !sels.has(sel), `${sel} is on the gone list`);
  // when the build is done the list is empty: the last batch (V15) removes nothing itself
  assert.ok(!DRAWN.some((d) => d.until === 'V15'), 'nothing waits for the last batch');
});

test('the stage in the page: the same nodes after ten route changes, one scene event per scene, the shot in px', { timeout: 120000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  // an unknown scene, moment or detail key is an error here, not a silence
  await context.addInitScript(() => { globalThis.__allpolStrict = true; });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('response', (r) => { if (r.url().startsWith(srv.url) && r.status() >= 400) problems.push(`${r.url()} answered ${r.status()}`); });
  const real = tally();
  try {
    await page.goto(`${srv.url}?gm=desk`);
    await page.waitForSelector('.ui-title');
    const stageOf = () => page.evaluate(async () => (await import(new URL('ui/kit/stage.js', location.href))).current());
    assert.equal((await stageOf()).name, 'title', 'the first redraw sent the title scene');
    assert.equal((await stageOf()).route, 'title');
    await page.evaluate(() => {
      globalThis.__heard = { scenes: [], moments: [] };
      document.addEventListener('allpol:scene', (e) => globalThis.__heard.scenes.push(e.detail));
      document.addEventListener('allpol:moment', (e) => globalThis.__heard.moments.push(e.detail));
    });
    real.add('title', await survey(page));
    const first = await survey(page);
    assert.equal(first.drawn['svg.pl-cut'], undefined, 'no drawn cut is left in a picture slot');
    // the title's picture: one photograph on the stage, loaded, behind the window the page leaves for it
    await page.waitForFunction(() => { const i = document.querySelector('#stage .st-plate.is-up img'); return i && i.complete && i.naturalWidth > 0; });
    assert.deepEqual([...first.slots, ...first.doubled, ...first.returned, ...first.unlisted], [], 'no empty box, no broken picture, nothing drawn off the list');
    assert.equal((await survey(page)).stage.state, 'picture', 'the title opens on its photograph');
    // the nodes: before the page, taking nothing, holding nothing focusable, painting nothing
    const nodes = await page.evaluate(() => {
      const s = document.getElementById('stage'), c = document.getElementById('curtain');
      globalThis.__nodes = { s, c, kids: [...s.children] };
      return { kids: [...s.children].map((k) => `${k.tagName.toLowerCase()}.${k.classList[0]}`), next: c.nextElementSibling?.getAttribute('class'), root: document.getElementById('ui-root').previousElementSibling?.getAttribute('class'),
        vis: [getComputedStyle(s).visibility, getComputedStyle(c).visibility], pos: [getComputedStyle(s).position, getComputedStyle(c).position], filters: ['engrave', 'ntsc'].map((id) => document.getElementById(id)?.tagName.toLowerCase()),
        defs: (() => { const r = document.querySelector('svg.st-defs').getBoundingClientRect(); return [r.width, r.height]; })(), sheets: [...document.styleSheets].map((x) => (x.href || '').split('/').pop()).slice(-3) };
    });
    assert.deepEqual(nodes.kids, ['div.st-plate', 'div.st-plate', 'canvas.st-weather', 'div.st-grade', 'div.st-grain']);
    assert.equal(nodes.root, 'st-defs', 'the filter definitions, then the page');
    assert.deepEqual(nodes.vis, ['visible', 'hidden'], 'the photograph is up; the curtain is not drawn');
    assert.deepEqual(nodes.pos, ['fixed', 'fixed']);
    assert.deepEqual(nodes.filters, ['filter', 'filter'], '#engrave and #ntsc are defined');
    assert.deepEqual(nodes.defs, [0, 0], 'the definitions take no room');
    assert.deepEqual(nodes.sheets, ['stage.css', 'material.css', 'inputs.css'], 'the new sheets are the last three, in this order');
    // ten route changes: the stage and the curtain are the very same nodes, with the same children
    const hops = ['#settings', '#title', '#new/full/1', '#settings', '#title', '#zero', '#title', '#settings', '#new/full/1', '#title'];
    for (const h of hops) {
      await page.evaluate((hash) => { location.hash = hash; }, h);
      await page.waitForFunction((hash) => document.getElementById('ui-root').dataset.route === hash.slice(1).split('/')[0], h);
      real.add(h, await survey(page));
    }
    assert.equal(hops.length, 10);
    assert.equal(await page.evaluate(() => { const n = globalThis.__nodes; const s = document.getElementById('stage'); return n.s === s && n.c === document.getElementById('curtain') && n.kids.every((k, i) => k === s.children[i]) && s.children.length === n.kids.length; }), true, '#stage and #curtain are the same nodes after ten route changes');
    assert.deepEqual(real.problems(), []);
    // one event per change of scene: the builder with no name typed is still the title
    const names = async () => (await page.evaluate(() => globalThis.__heard.scenes.map((d) => d.name))).join(' ');
    assert.equal(await names(), 'settings title settings title settings title', 'ten route changes, six changes of scene: the builder with no name stays in the title scene, and the title after it sends nothing');
    // ten redraws of one screen give no further event
    const before = (await page.evaluate(() => globalThis.__heard.scenes.length));
    await page.evaluate(async () => { for (let i = 0; i < 10; i++) { globalThis.__ALLPOL__.keepScroll = true; await globalThis.__ALLPOL__.render(); } });
    assert.equal(await page.evaluate(() => globalThis.__heard.scenes.length), before, 'ten redraws of one screen send nothing');
    // a name typed in the builder makes it its own scene
    await page.evaluate((hash) => { location.hash = hash; }, '#new/full/1');
    await page.waitForFunction(() => document.getElementById('ui-root').dataset.route === 'new');
    await page.evaluate(async () => { const S = globalThis.__ALLPOL__; S.creation = { ...(S.creation || {}), name: 'Peg Hollis' }; S.keepScroll = true; await S.render(); });
    assert.equal((await stageOf()).name, 'builder');
    const d = await page.evaluate(() => globalThis.__heard.scenes.at(-1));
    assert.deepEqual(Object.keys(d), ['name', 'route', 'place', 'phase', 'season', 'weather', 'region', 'progress', 'own', 'won']);
    assert.deepEqual([d.route, d.phase, d.season, d.weather], ['new', 'morning', 'summer', 'clear']);
    // a click on a control sends the moment "press"
    await page.evaluate(() => { location.hash = '#title'; });
    await page.waitForSelector('.ui-title a[href="#settings"]');
    const pressed = await page.evaluate(() => globalThis.__heard.moments.length);
    await page.click('.ui-title a[href="#settings"]');
    await page.waitForSelector('.ui-settings');
    const moments = await page.evaluate(() => globalThis.__heard.moments);
    assert.equal(moments.length, pressed + 1, 'one press for one click');
    assert.equal(moments.at(-1).name, 'press');
    // a click on bare paper is not a press
    await page.mouse.click(2, 2);
    assert.equal(await page.evaluate(() => globalThis.__heard.moments.length), pressed + 1);

    // the shot's height is a number of pixels on <html>, and the freeze hook holds it while the window is resized
    const shot = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--shot').trim());
    assert.equal(await shot(), '272px', 'min(34svh, 320px) of an 800 px window');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--shot').trim() === '219px');
    assert.equal(await page.evaluate(() => typeof globalThis.__allpolFreeze), 'function');
    assert.equal(await page.evaluate(() => globalThis.__allpolFreeze()), true);
    assert.deepEqual(await page.evaluate(() => ['stage', 'curtain'].map((id) => document.getElementById(id).classList.contains('is-frozen'))), [true, true]);
    await page.setViewportSize({ width: 1280, height: 6000 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await shot(), '219px', 'frozen: a tall window does not stretch the shot');
    assert.equal(await page.evaluate(() => globalThis.__allpolFreeze(false)), false);
    assert.equal(await shot(), '320px', 'let go: the shot is set for the window as it is');
    assert.deepEqual(await page.evaluate(() => ['stage', 'curtain'].map((id) => document.getElementById(id).classList.contains('is-frozen'))), [false, false]);

    // the three index files answer and parse (empty until the art chain fills them)
    const idx = await page.evaluate(async () => Promise.all(['assets/gen/index.json', 'assets/portraits/index.json', 'assets/people/index.json'].map(async (f) => { const r = await fetch(new URL(f, location.href)); return { f, status: r.status, type: r.headers.get('content-type'), json: await r.json() }; })));
    for (const x of idx) { assert.equal(x.status, 200, x.f); assert.match(x.type, /^application\/json/, x.f); assert.equal(x.json.v, 1, x.f); }
    assert.equal(typeof idx[0].json.files, 'object');
    assert.equal(typeof idx[1].json.enabled, 'boolean');
    assert.equal(typeof idx[1].json.portraits, 'object');
    assert.equal(idx[2].json.enabled, false, 'the people layer is off');
    assert.deepEqual(idx[2].json.people, {}, 'and empty');
    assert.deepEqual(problems, []);
  } finally {
    await browser.close().catch(() => {});
    await srv.close().catch(() => {});
  }
});

test('with the three index files empty no slot is there: no picture, no drawing, no empty box, the page starts at the rail, nothing fails', { timeout: 180000 }, async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    for (const [width, height] of [[390, 844], [1280, 800]]) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      page.on('pageerror', (e) => problems.push(`${width}: page error: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') problems.push(`${width}: console error: ${m.text()}`); });
      page.on('requestfailed', (r) => problems.push(`${width}: request failed: ${r.url()}`));
      page.on('response', (r) => { if (r.url().startsWith(srv.url) && !r.url().includes('/api/') && r.status() >= 400) problems.push(`${width}: ${r.url()} answered ${r.status()}`); });
      const pictures = [];
      page.on('request', (r) => { if (/\/assets\/(gen|portraits|people)\/[^/]+\.(avif|webp|png|jpe?g)$/.test(r.url())) pictures.push(r.url()); });
      await page.route('**/assets/gen/index.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"v":1,"files":{}}' }));
      await page.route('**/assets/portraits/index.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"v":1,"enabled":false,"portraits":{}}' }));
      await page.route('**/assets/people/index.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"v":1,"enabled":false,"people":{}}' }));
      await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); });
      await page.goto(`${srv.url}?gm=desk&seed=11`);
      await page.waitForSelector('.ui-title');
      const real = tally();
      const stop = async (name) => {
        const sv = await survey(page);
        real.check(`${name} @${width}`, sv);
        const st = await page.evaluate(() => ({
          figs: document.querySelectorAll('#ui-root .pl').length, imgs: document.querySelectorAll('#ui-root img').length,
          none: document.getElementById('stage').classList.contains('st-none'), gap: document.querySelector('#ui-root .st-gap')?.getBoundingClientRect().height || 0,
          // the first sheet starts at the rail: nothing stands between the nameplate and the page but the page
          afterRail: (() => { const r = document.querySelector('.pr-plate'); return r ? (r.nextElementSibling?.getAttribute('class') || r.nextElementSibling?.tagName || 'nothing') : 'no rail'; })(),
        }));
        assert.equal(st.figs, 0, `${name} @${width}: no picture slot is there`);
        assert.equal(st.imgs, 0, `${name} @${width}: no <img> at all`);
        assert.equal(st.none, true, `${name} @${width}: the stage has st-none`);
        assert.doesNotMatch(st.afterRail, /\bpl\b/, `${name} @${width}: the page starts at the rail`);
        assert.equal(st.gap, 0, `${name} @${width}: no height is kept for a shot`);
      };
      await stop('title');
      assert.equal(await page.locator('.pr-title-rail .ui-wordmark').innerText(), 'AllPol', 'the title is its rail alone, on the leather');
      await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
      await page.evaluate(() => { location.hash = '#new/full/5'; });
      await page.waitForSelector('[data-action="take-oath"]');
      await stop('new/5');
      await page.click('[data-action="take-oath"]');
      await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
      for (const [hash, sel] of [['#index', '.ui-cat'], ['#office', '.ui-office'], ['#board/commons', '.ui-main'], ['#board/riding', '.ui-main'], ['#rolodex', '.ui-main'], ['#career', '.ui-career'], ['#house', '.ui-main'], ['#news', '.ui-main']]) {
        await page.evaluate((h) => { location.hash = h; }, hash);
        await page.waitForSelector(sel);
        await page.waitForTimeout(150);
        await stop(hash);
      }
      const person = await page.evaluate(() => Object.keys(globalThis.__ALLPOL__.world.npcs).find((id) => id === 'npc_joe_clark') || null);
      if (person) { await page.evaluate((id) => { location.hash = `#person/${id}`; }, person); await page.waitForSelector('.pr-dossier'); await stop('person'); assert.equal(await page.locator('.pr-nameplate .m-brass').count(), 1, 'the name is on the brass plate'); assert.doesNotMatch(await page.innerText('.ui-person'), /photograph/i, 'nothing marks a missing photograph'); }
      assert.deepEqual(pictures, [], `${width}: no picture file is asked for`);
      assert.deepEqual(real.problems(), [], `${width}: the survey`);
      await context.close();
    }
    assert.deepEqual(problems, []);
  } finally {
    await browser.close().catch(() => {});
    await srv.close().catch(() => {});
  }
});

test('a game\'s first screens are drawn once each, and a print the library holds shows in its own person\'s file with its credit', { timeout: 180000 }, async () => {
  const lib = JSON.parse(readFileSync(new URL('../../assets/portraits/index.json', import.meta.url), 'utf8'));
  // the pool and the player's contact sheet are stock: their prints belong to nobody, so no person's file shows one
  const ids = lib.enabled ? Object.keys(lib.portraits).filter((id) => !['pool', 'player'].includes(lib.portraits[id].set)) : [];
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('response', (r) => { if (r.status() >= 400 && !/\/api\//.test(r.url())) problems.push(`${r.status()} ${r.url().split('/allpol/')[1]}`); });
    // the print index is slow to come, so the player has moved on to the index while the first screen still waits for it
    await page.route('**/assets/portraits/index.json', async (r) => { await new Promise((ok) => setTimeout(ok, 500)); await r.continue(); });
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); });
    await page.goto(`${srv.url}?gm=desk&seed=11`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'));
    // straight on to the index, as a player in a hurry does: it is drawn once (the print indexes were read before the
    // game's first screen, so nothing redraws the page under the player a moment later)
    await page.evaluate(() => {
      globalThis.__draws = 0;
      new MutationObserver((ms) => { if (ms.some((m) => m.target.id === 'ui-root' && m.addedNodes.length)) globalThis.__draws += 1; }).observe(document.getElementById('ui-root'), { childList: true });
      location.hash = '#index';
    });
    await page.waitForSelector('.ui-index');
    const open = () => page.evaluate(() => [...document.querySelectorAll('.ui-index details.ui-cat')].filter((d) => d.open).length);
    const first = await open();
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => globalThis.__draws), 1, 'the index is drawn once');
    assert.equal(await open(), first, 'and what was open on the first look stays open');
    // every print the library holds, in its own person's file
    for (const id of ids) {
      await page.evaluate((h) => { location.hash = h; }, `#person/${id}`);
      await page.waitForSelector(`.pr-dossier [data-print="${id}"] img.ap-print`);
      await page.waitForFunction(() => { const i = document.querySelector('.pr-dossier img.ap-print'); return i && i.complete; });
      const f = await page.evaluate(() => { const d = document.querySelector('.pr-dossier'); const i = d.querySelector('img.ap-print'); return { w: i.naturalWidth, shown: i.getBoundingClientRect().width, credit: d.querySelector('.ap-print-credit')?.textContent || '', plates: d.querySelectorAll('.m-brass').length, text: d.innerText, sideways: document.documentElement.scrollWidth > innerWidth }; });
      assert.ok(f.w > 0 && f.shown >= 96, `${id}: the print loaded and is shown at ${f.shown} px`);
      assert.match(f.credit, /^Photograph: \S/, `${id}: its credit is typed beneath it`);
      assert.doesNotMatch(f.text, /generat|invented|fiction|machine|no photograph/i, `${id}: nothing says how the picture was made`);
      assert.equal(f.plates, 1, `${id}: one brass plate`);
      assert.equal(f.sideways, false, `${id}: nothing scrolls sideways`);
    }
    // a real person's file holds no print, and says nothing about it (the place the member comes from may be shown)
    await page.evaluate(() => { location.hash = '#person/npc_joe_clark'; });
    await page.waitForSelector('.pr-dossier.pr-dossier--plain');
    assert.equal(await page.locator('.pr-dossier img.ap-print, .pr-dossier .ap-print-credit').count(), 0);
  } finally { await browser.close(); await srv.close(); }
  assert.deepEqual(problems, []);
});
