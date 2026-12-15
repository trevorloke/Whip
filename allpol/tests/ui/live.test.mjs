// Live events as scenes (owner feedback 7 Dec): Question Period step by step with the player's turn, a leadership
// race through to convention night, the campaign trail and election night, and a candidate's nomination contest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

async function begin(extra = {}) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.goto(`${srv.url}?gm=desk&seed=11`);
  await page.waitForSelector('.ui-title');
  // the title is drawn before the world's data is in: wait for it before reading the ridings
  await page.waitForFunction(() => globalThis.__ALLPOL__.world);
  await page.evaluate(async (x) => {
    const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher');
    const c = { ...a.choices, ...x };
    if (x.ownSeat) { const W = globalThis.__ALLPOL__.world; c.ridingId = W.ridings.find((r) => r.winner1979 === c.party && !r.locked && r.mpNpcId).id; delete c.ownSeat; }
    globalThis.__ALLPOL__.creation = c;
  }, extra);
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  /** Run weeks in the engine (no waiting screen) until a condition on the game holds. */
  const until = (cond) => page.evaluate(async (src) => { const G = globalThis.__ALLPOL__.game; const f = new Function('G', `return (${src})(G)`); for (let i = 0; i < 60 && !f(G); i++) { await G.holdWeek(); G.nextWeek(); } return f(G); }, cond.toString());
  return { page, go, overflow, until, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}

test('Question Period live, a leadership race to convention night, the campaign and election night', async () => {
  const t = await begin();
  try {
    const { page, go, overflow, until, problems } = t;
    assert.ok(await until((G) => G.live('qp').sitting), 'a sitting week');
    await go('#house', '.ui-live-hub');
    await go('#qp', '.ui-qp');
    await overflow('qp');
    for (let i = 0; i < 14 && !(await page.$('#qp-turn')); i++) await page.click('[data-action="live-next"]');
    assert.ok(await page.$('#qp-turn'), 'the player\'s turn comes');
    assert.ok((await page.locator('.ui-live-ex').count()) >= 1, 'questions were heard first');
    await page.click('#qp-turn [data-action="qp-act"]');
    await page.waitForSelector('.ui-live-result');
    await overflow('qp after the turn');
    await page.click('[data-action="live-skip"]');
    await page.waitForFunction(() => /Orders of the day/.test(document.querySelector('.ui-qp')?.textContent || ''));

    // a leadership race in the player's party: run, campaign, plan, then watch the ballots
    const raceId = await page.evaluate(async () => { const S = globalThis.__ALLPOL__; const m = await import(new URL('engine/continuity.js', location.href)); S.game.state.player.meters.caucus = 60; return m.openRace(S.game.state, S.world, 'PC', { weeks: 4 }).id; });
    await go(`#race/${raceId}`, '.ui-race-page');
    await overflow('race');
    assert.ok((await page.locator('.ui-live-cand').count()) >= 3);
    await page.click('[data-action="race-run"]');
    await page.waitForSelector('[data-action="race-act"]');
    await page.click('[data-action="race-act"]');
    await page.waitForSelector('.ui-race-page .ui-ok');
    await until(new Function('G', `return G.state.races.find((r) => r.id === '${raceId}').conventionWeek - G.state.week <= 1`));
    await go('#live', '.ui-live-list');
    await go(`#race/${raceId}`, '[data-kind="speech"]');
    await page.click('[data-kind="speech"]');
    await until(new Function('G', `return G.state.races.find((r) => r.id === '${raceId}').status !== 'open'`));
    await go('#index', '.ui-main');
    await go(`#race/${raceId}`, '.ui-live-convention');
    for (let i = 0; i < 8 && (await page.$('.ui-live-convention [data-action="live-next"]')); i++) await page.click('.ui-live-convention [data-action="live-next"]');
    await page.waitForSelector('.ui-live-convention .ui-live-result');
    await overflow('convention night');

    // the campaign and election night
    await page.evaluate(async () => { const S = globalThis.__ALLPOL__; const m = await import(new URL('engine/continuity.js', location.href)); m.callElection(S.game.state, S.world, { weeks: 5 }); });
    await go('#campaign', '.ui-campaign-page');
    await overflow('campaign');
    await until((G) => (G.state.campaign?.events || []).some((e) => e.id === 'debate') || !G.state.flags.campaign);
    await go('#index', '.ui-main');
    await go('#campaign', '.ui-live-debate');
    for (let i = 0; i < 5 && (await page.$('.ui-live-debate [data-action="live-next"]')); i++) await page.click('.ui-live-debate [data-action="live-next"]');
    await page.waitForSelector('.ui-live-debate .ui-live-result');
    if (await page.$('[data-action="campaign-act"]')) await page.click('[data-action="campaign-act"]');
    await overflow('the debate');
    await until((G) => !G.state.flags.campaign);
    await go('#night', '.ui-night');
    for (let i = 0; i < 6 && (await page.$('.ui-night [data-action="live-next"]')); i++) await page.click('.ui-night [data-action="live-next"]');
    await page.waitForFunction(() => !!document.querySelector('.ui-night a[href^="#results/"]'));
    // the night on the studio ground: the board, the declared line, the 282 squares, all called
    const nightView = await page.evaluate(() => ({ studio: !!document.querySelector('.ui-night .g-studio .sb-board'), declared: document.querySelector('.ui-night .sb-declared')?.textContent || '', squares: document.querySelectorAll('.ui-night .sb-sq').length, open: document.querySelectorAll('.ui-night .sb-sq.is-open').length, yours: [...document.querySelectorAll('.sb-night-yours .sb-race-val b')].map((b) => b.textContent) }));
    assert.ok(nightView.studio, 'the seat board stands on the studio ground');
    assert.match(nightView.declared, /government|seats/);
    assert.equal(nightView.squares, 282);
    assert.equal(nightView.open, 0, 'every seat called at the end of the night');
    await overflow('election night');
    if (nightView.yours.length) {
      // one count of the votes: the night and #results agree on the player's riding
      await go('#results', '.ui-myriding');
      const res = await page.evaluate(() => [...document.querySelectorAll('.ui-myriding .sb-bal-n')].map((td) => td.textContent));
      assert.deepEqual(res, nightView.yours, 'the same votes on the night and on #results');
    }
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a candidate fights the nomination, then watches Question Period from the public gallery', async () => {
  const t = await begin({ position: 'candidate', ownSeat: true });
  try {
    const { page, go, overflow, until, problems } = t;
    await go('#nomination', '.ui-nom');
    await overflow('nomination');
    await page.click('[data-action="nom-act"]');
    await page.waitForFunction(() => /1 push left/.test(document.querySelector('.ui-nom')?.textContent || ''));
    await page.click('[data-action="nom-speech"]');
    assert.ok(await until((G) => G.state.player.contest.kind !== 'nomination'), 'the meeting is held');
    await go('#index', '.ui-main');
    await go('#nomination', '.ui-live .ui-sharebars');
    await overflow('nomination result');
    assert.ok(await until((G) => G.live('qp').sitting));
    await go('#qp', '.ui-qp');
    assert.match(await page.locator('.ui-qp .ui-pagehead').innerText(), /public gallery/);
    await page.click('[data-action="live-skip"]');
    await page.waitForSelector('#qp-turn');
    await page.click('#qp-turn [data-action="qp-act"]');
    await page.waitForSelector('.ui-live-result');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a party leader without a seat directs Question Period from the gallery, asks for a seat and fights the by-election', async () => {
  const t = await begin({ party: 'LIB', position: 'organiser', ridingDeferred: true, ridingId: null });
  try {
    const { page, go, overflow, until, problems } = t;
    await page.evaluate(() => { const G = globalThis.__ALLPOL__.game; G.state.parties.LIB.leaderId = G.state.player.id; });
    assert.ok(await until((G) => G.live('qp').sitting), 'a sitting week');
    await go('#live', '.ui-live .ui-live-list');
    assert.match(await page.locator('.ui-live .ui-live-list').first().innerText(), /A seat in the House/);
    await go('#qp', '.ui-qp');
    assert.match(await page.locator('.ui-qp .ui-pagehead').innerText(), /without a seat/i);
    await overflow('qp from the gallery');
    for (let i = 0; i < 14 && !(await page.$('#qp-turn')); i++) await page.click('[data-action="live-next"]');
    assert.match(await page.locator('#qp-turn').innerText(), /Your call, from the gallery/);
    assert.match(await page.locator('#qp-turn').innerText(), /your House leader/);
    assert.ok((await page.locator('#qp-turn [data-action="qp-act"]').count()) >= 2, 'lines of attack to choose from');
    await page.click('#qp-turn [data-action="qp-act"]');
    await page.waitForSelector('.ui-live-result');
    assert.match(await page.locator('.ui-live-ex.is-mine').innerText(), /asking for you/);
    await overflow('qp after the call');
    // the way into the House
    await go('#seat', '.ui-live-cand');
    await overflow('a seat in the House');
    assert.ok((await page.locator('.ui-live-cand').count()) >= 3, 'the party\'s safest seats');
    await page.locator('[data-action="seat-ask"]').first().click();
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.live('seat').kind === 'campaign' || globalThis.__ALLPOL__.game.state.live.seat?.refused?.length > 0);
    if ((await page.evaluate(() => globalThis.__ALLPOL__.game.live('seat').kind)) !== 'campaign') {
      // refused: one conversation a week; ask the next colleague next week
      await page.evaluate(async () => { const G = globalThis.__ALLPOL__.game; for (let i = 0; i < 6 && G.live('seat').kind !== 'campaign'; i++) { await G.holdWeek(); G.nextWeek(); const o = G.live('seat').options.find((x) => x.willing !== 'no'); if (o) G.liveAct('seat', 'ask', o.ridingId); } });
      await go('#index', '.ui-main');
    }
    await go('#seat', '.ui-nom [data-action="seat-act"]');
    await overflow('the by-election');
    assert.match(await page.locator('.ui-nom .ui-pagehead').innerText(), /by-election/i);
    await page.click('[data-action="seat-act"]');
    await page.waitForFunction(() => /1 push left/.test(document.querySelector('.ui-nom')?.textContent || ''));
    assert.ok(await until((G) => G.live('seat')?.kind !== 'campaign'), 'polling day comes');
    await go('#index', '.ui-main');
    await go('#seat', '.ui-live');
    await overflow('the by-election result');
    assert.match(await page.locator('.ui-live').innerText(), /You are the member for|You lost the by-election/);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
