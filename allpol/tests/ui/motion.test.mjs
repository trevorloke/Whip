// Motion rules (style bible 9; style bible 2, section 10): under reduced motion every staged screen shows its final
// state at once (election night, a division, the turn in review); a looping or a long animation runs inside #stage and
// nowhere else, and under reduced motion there is none at all; no big moment lays anything over the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function begin(context = {}) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, ...context })).newPage();
  page.setDefaultTimeout(30000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, body: '' }));
  await page.goto(`${srv.url}?gm=desk&seed=11`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async () => {
    const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher');
    globalThis.__ALLPOL__.creation = { ...a.choices };
  });
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); };
  return { page, go, errs, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}

test('reduced motion: election night, a division and the turn in review show their final values at once', { timeout: 300000 }, async () => {
  const t = await begin({ reducedMotion: 'reduce' });
  try {
    const { page, go, errs } = t;
    // a division held: its vote page shows the final count, the result in words and no Skip
    const vid = await page.evaluate(async () => {
      const G = globalThis.__ALLPOL__.game;
      for (let i = 0; i < 30 && !(G.state.house.divisions || []).some((d) => d.id && G.view(`vote:${d.id}`)?.result); i++) {
        for (const f of G.view('desk').hours.fixed) G.acceptBlock(f.id);
        await G.holdWeek(); G.nextWeek();
      }
      return (G.state.house.divisions || []).map((d) => d.id).find((id) => id && G.view(`vote:${id}`)?.result) || null;
    });
    assert.ok(vid, 'a division has been held');
    const want = await page.evaluate((id) => globalThis.__ALLPOL__.game.view(`vote:${id}`).result, vid);
    await go(`#vote/${vid}`, '.ui-votenight');
    await page.waitForTimeout(60);
    const div = await page.evaluate(() => ({
      counts: [...document.querySelectorAll('[data-count-up]')].map((e) => e.textContent.trim()),
      skip: [...document.querySelectorAll('[data-action="skip-division"]')].some((b) => !b.hidden && b.offsetParent),
      text: document.querySelector('.ui-votenight')?.innerText || '',
    }));
    if (div.counts.length >= 2) assert.deepEqual(div.counts.slice(0, 2), [String(want.yeas), String(want.nays)], 'yeas and nays are final at once');
    assert.ok(div.text.includes(String(want.yeas)) && div.text.includes(String(want.nays)), 'the count is on the page');
    assert.match(div.text, /CARRIED|NEGATIVED|carried|negatived|defeated|Defeated/, 'the result in words');
    assert.equal(div.skip, false, 'nothing is playing, so no Skip is shown');

    // the turn in review: the big numbers already read their final value
    await go('#office/end', '[data-action="commit-week"]');
    await page.click('[data-action="commit-week"]');
    await page.waitForFunction(() => location.hash.startsWith('#wrap/'), null, { timeout: 60000 });
    await page.waitForSelector('.ui-wrap[data-current]');
    const nums = await page.evaluate(() => [...document.querySelectorAll('.sb-wrapnum')].map((el) => ({ to: el.dataset.to, shown: (el.querySelector('.sb-num')?.textContent || '').replace(/[^\d.−-]/g, '') })));
    for (const n of nums) assert.equal(String(Math.abs(+n.shown.replace('−', '-'))), String(Math.abs(+n.to)), `the wrap number reads ${n.to} at once`);

    // election night: the declared result, the full board and the results link with no stepping
    await page.evaluate(async () => {
      const S = globalThis.__ALLPOL__; const m = await import(new URL('engine/continuity.js', location.href));
      if (S.game.state.phase === 'wrap') S.game.nextWeek();
      m.callElection(S.game.state, S.world, { weeks: 5 });
      for (let i = 0; i < 12 && S.game.state.flags.campaign; i++) { await S.game.holdWeek(); S.game.nextWeek(); }
    });
    await go('#index', '.ui-main');
    await go('#night', '.ui-night');
    const night = await page.evaluate(() => ({
      declared: document.querySelector('.ui-night .sb-declared')?.textContent || '',
      results: !!document.querySelector('.ui-night a[href^="#results/"]'),
      next: !!document.querySelector('.ui-night [data-action="live-next"]'),
    }));
    assert.ok(night.results && !night.next, 'the night is shown at its end, with no step to click');
    assert.match(night.declared, /government|seats/);
    assert.deepEqual(errs, []);
  } finally { await t.close(); }
});

test('a looping or long animation runs only inside the stage; reduced motion leaves no animation on any screen', { timeout: 300000 }, async () => {
  const stops = [['#index', '.ui-cat'], ['#board/commons', '.ui-main'], ['#thread/cl-welcome', '.ui-main'], ['#office', '.ui-office'], ['#pm', '.ui-main'], ['#house', '.ui-main'], ['#news', '.ui-main'], ['#pulse', '.ui-pulse'], ['#settings', '.ui-settings'], ['#title', '.ui-title']];
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const t = await begin({ reducedMotion });
    try {
      const { page, go, errs } = t;
      let onStage = 0;
      for (const [hash, sel] of stops) {
        await go(hash, sel);
        await page.evaluate(() => document.querySelectorAll('#ui-toasts > *').forEach((x) => x.remove()));
        await page.waitForFunction(() => !document.getElementById('stage').classList.contains('is-pull'));
        await page.waitForTimeout(reducedMotion === 'reduce' ? 40 : 500);
        const live = await page.evaluate(() => document.getAnimations().map((a) => { const x = a.effect.getTiming(), el = a.effect.target; return { name: a.animationName || a.transitionProperty || 'script', ms: x.duration, times: String(x.iterations), stage: !!el?.closest?.('#stage, .tube'), at: el?.className?.baseVal ?? el?.className ?? '' }; }));
        if (reducedMotion === 'reduce') { assert.deepEqual(live, [], `${hash}: nothing is animated`); continue; }
        for (const a of live) assert.ok(a.stage || (a.times !== 'Infinity' && a.ms <= 1200), `${hash}: ${JSON.stringify(a)} loops or runs long outside the stage`);
        onStage += live.filter((a) => a.stage && a.name === 'st-push' && a.ms === 20000 && a.times === '1').length;
      }
      if (reducedMotion !== 'reduce') assert.ok(onStage >= 3, `the push-in ran on ${onStage} screens`);
      assert.deepEqual(errs, []);
    } finally { await t.close(); }
  }
});

test('the oath hands the member a certificate and covers nothing; only the four big moments are staged', { timeout: 120000 }, async () => {
  const t = await begin();
  try {
    const { page, go } = t;
    await page.waitForSelector('#ui-main .ot-paper');
    const r = await page.evaluate(async () => {
      const paper = document.querySelector('#ui-main .ot-paper'), box = paper?.getBoundingClientRect();
      const over = [...document.querySelectorAll('body > *')].filter((x) => !['ui-root', 'ui-toasts', 'stage', 'curtain'].includes(x.id) && !/^(SCRIPT|STYLE|LINK|NOSCRIPT)$/.test(x.tagName) && x.getBoundingClientRect().height > 8).map((x) => x.className || x.id || x.tagName);
      return { name: paper?.querySelector('.ot-name')?.textContent, player: globalThis.__ALLPOL__.game.state.player.name, stamp: !!paper?.querySelector('.ap-stamp'), first: document.querySelector('#ui-main').firstElementChild.contains(paper), wide: box && box.right <= innerWidth && box.left >= 0, plate: document.getElementById('stage').dataset.plate, over };
    });
    assert.equal(r.name, r.player, 'the certificate is made out to the member');
    assert.ok(r.stamp && r.wide, 'stamped, and inside the window');
    assert.equal(r.plate, 'oath-rideau-hall', 'the photograph of Rideau Hall is over it');
    assert.deepEqual(r.over, [], 'nothing lies over the page');
    const m = await page.evaluate(async () => {
      const d = await import(new URL('ui/kit/delight.js', location.href)); const heard = [];
      document.addEventListener('allpol:moment', (e) => heard.push(e.detail.name));
      const key = `t:${Date.now()}`;
      return { routine: d.bigMoment('Carried', { moment: 'routine' }), leader: d.bigMoment('A new leader', { moment: 'leader', key }), again: d.bigMoment('A new leader', { moment: 'leader', key }), heard: heard.length, slip: document.getElementById('ui-toasts').innerText };
    });
    assert.deepEqual([m.routine, m.leader, m.again], [false, true, false], 'a routine result earns nothing, and a moment is said once');
    assert.ok(m.heard >= 1, 'the sound is told of it');
    // slips come one at a time: this one waits for the slip of the oath to go
    await page.waitForFunction(() => /A new leader/.test(document.getElementById('ui-toasts').innerText), null, { timeout: 20000 });
    // the certificate is for the day of the oath: it is gone when the member has been elsewhere
    await go('#index', '.ui-cat');
    await go('#thread/cl-welcome', '.ui-post');
    assert.equal(await page.locator('.ot-paper').count(), 0);
  } finally { await t.close(); }
});
