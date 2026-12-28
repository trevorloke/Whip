// The release smoke check (stage 4): the real server (`wrangler pages dev`, running the committed _worker.js bundle)
// in front of a local mock of the Anthropic API (functions-test/mock-anthropic.mjs; no key, no network). With
// Playwright at 390 px and 1280 px: load the game with no overrides (online by default), check the AI game master is
// in, quick-start a character, play two weeks with the AI game master (a judged press release, a phone call, a
// caucus speech, two end-of-week turns), switch to desk mode in the header and play two more weeks without a single
// call to the server, then reload and continue the save. Fails on any console or page error, any request to a host
// other than 127.0.0.1 and Google Fonts, any HTTP error, and any horizontal overflow.
// Run from the repository root after `npm ci`:  node --test allpol/tests/ui/online.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startMockAnthropic } from '../../../functions-test/mock-anthropic.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SHOTS = process.env.ALLPOL_SHOTS || fileURLToPath(new URL('./shots/online/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const ALLOWED = new Set(['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com']);
const PORT = 8797;

const RELEASE = `Peterborough member presses for Lift Lock repairs

PETERBOROUGH, June 1979. Peg Hollis, Member of Parliament for Peterborough, today asked Ottawa to put the repairs to the Lift Lock and the Trent-Severn locks on this year's list.

"Every boat that comes through brings business to our marinas, our restaurants and our shops on George Street," said Mrs. Hollis. "I will be asking the Minister of the Environment, who answers for Parks Canada, to fund the repairs before next season."

Mrs. Hollis will hold office hours every Friday this summer at her constituency office on Water Street.`;
const CAUCUS = 'Colleagues, a word from Peterborough. People at home are watching the price of gasoline and the mortgage rate. I will support the government, but I ask the Finance minister to meet the Ontario members before the budget is final.';

let mock, wrangler, persist;
before(async () => {
  mock = await startMockAnthropic();
  persist = mkdtempSync(path.join(tmpdir(), 'allpol-online-'));
  const bindings = { ANTHROPIC_API_KEY: 'not-a-real-key', TOKEN_SECRET: 'x'.repeat(48), ANTHROPIC_BASE_URL: mock.url, ALLOW_LOCALHOST: 'true', SESSIONS_PER_IP_DAILY: '100', HEARTBEAT_SECONDS: '10' };
  const args = ['wrangler', 'pages', 'dev', '.', '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--ip', '127.0.0.1', '--persist-to', persist];
  for (const [k, v] of Object.entries(bindings)) args.push('--binding', `${k}=${v}`);
  wrangler = spawn('npx', args, { cwd: ROOT, env: { ...process.env, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = '';
  wrangler.stdout.on('data', (d) => { log += d; });
  wrangler.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 180; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/allpol/api/v1/health`); if (r.status === 200) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`wrangler did not start:\n${log}`);
});
after(async () => {
  try { process.kill(-wrangler.pid, 'SIGTERM'); } catch { /* gone */ }
  await mock?.close();
  try { rmSync(persist, { recursive: true, force: true }); } catch { /* temp */ }
});

const kindOf = (r) => { const p = r.params?.output_config?.format?.schema?.properties || {}; return p.minister_reply ? 'qp_exchange' : p.scores ? 'judge' : p.reply ? 'npc_turn' : p.week_summary ? 'world_turn' : p.chronicle ? 'compact' : p.answer && p.next_steps ? 'gm_answer' : 'other'; };
const upstream = () => mock.requests.filter((r) => r.url.startsWith('/v1/messages')).map(kindOf);

async function play(width) {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 800 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('request', (r) => { const u = r.url(); if (u.startsWith('data:') || u.startsWith('blob:')) return; if (!ALLOWED.has(new URL(u).hostname)) problems.push(`external request: ${u}`); });
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`); });
    const shot = async (name) => { await page.waitForTimeout(150); await page.screenshot({ path: `${SHOTS}/${width}-${name}.png` }); };
    const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
    const go = async (hash, sel, name) => { await page.evaluate((h) => { location.hash = h; }, hash); if (sel) await page.waitForSelector(sel); await page.waitForTimeout(150); await overflow(hash); if (name) await shot(name); };
    const gmLabel = () => page.evaluate(() => globalThis.__ALLPOL__.game.gmStatus());
    const post = async (hash, { title, text, kind, name }) => {
      await go(hash, 'form.ui-composer');
      if (kind) { const r = page.locator(`form.ui-composer input[data-comp="kind"][value="${kind}"]`); if (await r.count()) { await r.check(); await page.waitForTimeout(200); } }
      if (title) await page.fill('form.ui-composer [data-comp="title"]', title);
      await page.fill('form.ui-composer [data-comp="text"]', text);
      await page.click('form.ui-composer [data-action="comp-submit"]');
      // both staffers read a written piece first; the second press publishes it
      await page.waitForTimeout(300);
      if (await page.locator('form.ui-composer .ui-staffread').count()) await page.click('form.ui-composer [data-action="comp-submit"]');
      await page.waitForFunction(() => location.hash.startsWith('#thread/') && location.hash.endsWith('/last'));
      await page.waitForSelector('.ui-post--gm');
      await overflow(`${hash} posted`);
      if (name) await shot(name);
      return page.locator('.ui-post--gm .ui-post-kind--gm').last().textContent();
    };
    const endWeek = async (name) => {
      await go('#office/end', '[data-action="commit-week"]');
      await page.click('[data-action="commit-week"]');
      await page.waitForFunction(() => location.hash.startsWith('#wrap/'), null, { timeout: 60000 });
      await page.waitForSelector('.ui-wrap');
      await page.waitForTimeout(800);
      await overflow('wrap');
      if (name) await shot(name);
      await page.click('[data-action="next-week"]');
      await page.waitForFunction(() => location.hash === '#index');
    };
    const phoneKempling = async (text, name) => {
      await go('#pm/new', '[data-pm-q]');
      await page.fill('[data-pm-q]', 'Kempling'); await page.waitForTimeout(600);
      await page.locator('[data-action="pm-to"]').first().click();
      await page.waitForSelector('[data-action="pm-open"]');
      await page.fill('[data-pm-topic]', 'the whip line on the excise tax');
      await page.click('[data-action="pm-open"]');
      await page.waitForFunction(() => location.hash.startsWith('#pm/t_'));
      await page.fill('[data-pm-text]', text);
      await page.click('[data-action="pm-send"]');
      await page.waitForFunction(() => document.querySelectorAll('.ap-convo .ap-chat').length >= 2);
      await overflow('pm'); if (name) await shot(name);
      return page.locator('.ap-convo .ap-chat').last().textContent();
    };

    // ------------------------------------------------------------------ online by default
    const before = upstream().length;
    await page.goto(`http://127.0.0.1:${PORT}/allpol/?gm=auto&seed=7`);
    await page.waitForSelector('.ui-title');
    await page.waitForFunction(() => globalThis.__ALLPOL__?.server?.ok === true);
    await overflow('title'); await shot('01-title-online');
    await page.click('[data-action="new-game"]');
    await page.waitForSelector('.ui-life');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((x) => x.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, position: 'mp' }; });
    await go('#new/full/5', '.ui-poster');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'));
    await page.waitForFunction(() => globalThis.__ALLPOL__?.game?.gmStatus().mode === 'remote', null, { timeout: 20000 });
    await overflow('welcome'); await shot('02-welcome-online');

    // week 1 online
    const label1 = await post('#compose/releases/press_release', { title: 'Hollis presses for Lift Lock repairs', text: RELEASE, name: '03-release-online' });
    assert.equal(label1.trim(), 'Game Master', 'the AI game master judged the release');
    const reply = await phoneKempling('Bill, Peg Hollis here. I want to support the government on the budget, but my riding is nervous about the gas tax. Can we talk before caucus?', '04-call-online');
    assert.match(reply, /Leave it with me/, 'the AI game master played the whip');
    // Ask the GM, online: the live game master answers from the state of this game
    await post('#compose/gm_ask', { title: 'Does my vote matter?', text: 'Does my vote matter on the budget next week, and what should I do about the whip?', name: '04b-ask-gm-online' });
    const answer = await page.locator('.ui-post--gm').last().textContent();
    assert.match(answer, /Your own standing: (Riding|Whip) \d+ of 100/, 'the live game master answered from the player\'s own game');
    assert.match(answer, /What I would do next: \(1\)/, 'with next steps');
    await endWeek('05-wrap1-online');
    // week 2 online
    const label2 = await post('#compose/caucus/caucus_speech', { title: 'A word from Peterborough', text: CAUCUS, kind: 'caucus_speech', name: '06-caucus-online' });
    assert.equal(label2.trim(), 'Game Master');
    await endWeek('07-wrap2-online');
    const online = upstream().slice(before);
    for (const k of ['judge', 'npc_turn', 'world_turn', 'gm_answer']) assert.ok(online.includes(k), `a ${k} call reached the server (${online.join(', ')})`);
    assert.equal((await gmLabel()).mode, 'remote');
    await go('#settings', '.ui-settings', '08-settings-online');
    assert.match(await page.textContent('[data-gm-status]'), /reads your writing in full/);
    assert.doesNotMatch(await page.textContent('.ui-settings'), /online|offline|AI game master|Desk mode|server is down/i, 'no online/offline or AI status (owner, 7 Dec)');

    // ------------------------------------------------------------------ desk mode for two weeks
    // the game-master mode lives in Settings only (no status pill in the header)
    await page.check('input[data-pref="gm"][value="desk"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.gmStatus().want === 'desk');
    const deskStart = upstream().length;
    const label3 = await post('#compose/releases/press_release', { title: 'Hollis on the fall fair', text: RELEASE.replace('Lift Lock repairs', 'the fall fair'), name: '09-release-desk' });
    assert.equal(label3.trim(), "The aide's read");
    await post('#compose/gm_ask', { title: 'And at the desk?', text: 'How many seats does the government need to survive a confidence vote?', name: '09b-ask-gm-desk' });
    assert.match(await page.locator('.ui-post--gm').last().textContent(), /You asked: "How many seats.*A majority is \d+ of \d+/s, 'the desk answers when the game master is away');
    await endWeek('10-wrap3-desk');
    await phoneKempling('Bill, it is Peg again. Any word on the caucus schedule for September?', '11-call-desk');
    await endWeek('12-wrap4-desk');
    assert.equal(upstream().length, deskStart, 'desk mode makes no calls to the server');

    // ------------------------------------------------------------------ save, reload, continue
    const week = await page.evaluate(() => globalThis.__ALLPOL__.game.state.week);
    await page.goto(`http://127.0.0.1:${PORT}/allpol/?gm=auto&seed=7#title`);
    await page.reload(); // a hash-only goto keeps the page (and the game in memory, which the title offers as "Back to the game")
    await page.waitForSelector('[data-action="continue"]');
    await shot('13-title-continue');
    await page.click('[data-action="continue"]');
    await page.waitForFunction(() => location.hash === '#index');
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.week), week, 'the save continues where it left off');
    assert.equal((await gmLabel()).want, 'desk', 'the desk choice is remembered');
    await overflow('continued'); await shot('14-continued');
    await ctx.close();
    return { problems, online };
  } finally { await browser.close().catch(() => {}); }
}

for (const width of [390, 1280]) {
  test(`online with the AI game master (mock upstream), then desk mode, at ${width}px`, { timeout: 600000 }, async () => {
    const { problems, online } = await play(width);
    console.log(`  ${width}px: upstream calls while online: ${online.join(', ')}`);
    assert.deepEqual(problems, [], problems.join('\n'));
  });
}

/** A new game with the game master in, for the tests below. */
async function newGame(page) {
  await page.goto(`http://127.0.0.1:${PORT}/allpol/?gm=auto&seed=7`);
  await page.waitForFunction(() => globalThis.__ALLPOL__?.server?.ok === true);
  await page.click('[data-action="new-game"]');
  await page.waitForSelector('.ui-life');
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((x) => x.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, position: 'mp' }; });
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('.ui-poster');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'));
  await page.waitForFunction(() => globalThis.__ALLPOL__?.game?.gmStatus().mode === 'remote', null, { timeout: 20000 });
}
/** The answer the server gave to a call, out of the browser's own network record. */
const resultOf = (bodies) => { const r = bodies.join('').split('\n\n').find((b) => b.startsWith('event: result')); return JSON.parse(r.slice(r.indexOf('{'))); };
/** The review as the player reads it: the game master's words where they came, the desk's everywhere else, and no gap. */
async function tellsTheTurn(page, came) {
  const seen = await page.evaluate(() => {
    const g = globalThis.__ALLPOL__.game, w = g.state.lastWrap;
    const told = (x) => !!x.textContent.trim() || !!x.querySelector('svg, img, canvas, input, button');
    return {
      source: w.source,
      deck: [...document.querySelectorAll('.ui-wrap-deck')].at(-1)?.textContent.trim() || '',
      people: [...document.querySelectorAll('.ui-people li')].map((li) => li.querySelector('p').textContent.trim()),
      sent: (w.people || []).length,
      empty: [...document.querySelectorAll('.ui-main p, .ui-main li, .ui-main h1, .ui-main h2, .ui-main h3, .ui-main blockquote, .ui-main .ui-panel')].filter((x) => !told(x)).map((x) => x.outerHTML.slice(0, 160)),
      dead: [...document.querySelectorAll('.ui-main button, .ui-main a')].filter((x) => !told(x) && !x.getAttribute('aria-label')).map((x) => x.outerHTML.slice(0, 160)),
    };
  });
  assert.equal(seen.source, 'remote', 'the game used the game master\'s turn');
  assert.equal(seen.deck, came.week_summary, 'the summary heads the review');
  assert.equal(seen.people.length, seen.sent);
  assert.ok(seen.people.length >= 1, 'somebody did something about it');
  const said = [1, 2, 3, 4, 5].map((n) => came[`person_${n}`]).filter(Boolean);
  assert.deepEqual(seen.people.slice(0, said.length), said, 'and why, in the game master\'s words as far as they came');
  for (const t of seen.people) assert.ok(t.split(/\s+/).length > 6, `a line for each of the others too: ${t}`);
  assert.deepEqual(seen.empty, [], 'no empty box');
  assert.deepEqual(seen.dead, [], 'no key without a word on it');
  return seen;
}
/** The upstream requests for the end of a turn, since `from`. */
const turnsSince = (from) => mock.requests.slice(from).filter((r) => JSON.stringify(r.params.messages).includes('kind=\\"world_turn\\"'));

// The live service refused every end-of-fortnight call with a 400 (December 2026), and the game wrote the turn from
// its own engine without a word. Now the server asks once more in a plain form, and the game must take that answer.
test('the end of a turn is still written by the game master when the service refuses the reply schema', { timeout: 300000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    page.setDefaultTimeout(30000);
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    const record = []; // what the browser's own network record holds for the end-of-turn call
    page.on('response', (r) => { if (r.url().endsWith('/gm/world_turn')) record.push(r.text()); });
    await newGame(page);

    mock.markers = 'MOCK_400_SCHEMA';
    const from = mock.requests.length;
    await page.evaluate(() => { location.hash = '#office/end'; });
    await page.click('[data-action="commit-week"]');
    await page.waitForFunction(() => location.hash.startsWith('#wrap/'), null, { timeout: 60000 });
    await page.waitForSelector('.ui-wrap');

    const turns = turnsSince(from);
    assert.deepEqual(turns.map((r) => Boolean(r.params.output_config.format)), [true, false], 'the enforced form, then the plain form');
    const data = resultOf(await Promise.all(record));
    assert.equal(data.valid, true);
    assert.match(data.refused_first.message, /^The compiled grammar is too large/, 'the reason is kept in the browser\'s own network record');
    await tellsTheTurn(page, data.output);
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.gmStatus().mode), 'remote');
    const state = await page.evaluate(() => JSON.stringify(globalThis.__ALLPOL__.game.state));
    for (const text of [state, await page.evaluate(() => document.body.textContent)]) assert.doesNotMatch(text, /compiled grammar|too large, which|refused_first|invalid_request_error/, 'the reason is neither shown nor saved');
    assert.deepEqual(problems, [], problems.join('\n'));
  } finally { mock.markers = ''; await browser.close().catch(() => {}); }
});

// A reply that reaches its limit is cut off in the middle of a word. What is whole of it is on the page, the desk's
// words stand in every other place, and nobody is told.
test('a reply that is cut off is used as far as it is whole, and the desk\'s words fill the rest', { timeout: 300000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    page.setDefaultTimeout(30000);
    const problems = [], record = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('response', (r) => { if (r.url().endsWith('/gm/world_turn')) record.push(r.text()); });
    await newGame(page);
    await page.waitForTimeout(500);

    mock.markers = 'MOCK_CUT_IN_person_2';
    const from = mock.requests.length;
    await page.evaluate(() => { location.hash = '#office/end'; });
    await page.click('[data-action="commit-week"]');
    await page.waitForFunction(() => location.hash.startsWith('#wrap/'), null, { timeout: 60000 });
    await page.waitForSelector('.ui-wrap');
    assert.equal(turnsSince(from).length, 1, 'one call, and no second one to mend it');
    const data = resultOf(await Promise.all(record));
    assert.deepEqual([data.valid, data.partial, data.stop_reason], [true, true, 'max_tokens']);
    assert.ok(data.output.week_summary && data.output.person_1, 'what came first is what is worth most');
    assert.ok(!data.output.story_1_body, 'the stories never came');
    const seen = await tellsTheTurn(page, data.output);
    assert.equal(data.used_fields, 2, 'the line about the second person was cut in the middle, so none of it is used');
    assert.ok(seen.sent >= 2, 'the desk told what the others did');
    const paper = await page.evaluate(() => { const f = globalThis.__ALLPOL__.game.state.press.feed, p = f[Math.max(...Object.keys(f).map(Number))].pages; return p.map((x) => [x.lead.headline, (x.lead.body || []).join(' ').length]); });
    for (const [head, long] of paper) assert.ok(head && long > 60, `the desk's story stands under "${head}"`);
    await page.evaluate(() => { location.hash = '#news'; });
    await page.waitForSelector('.ui-news, .ui-main');
    await page.waitForTimeout(300);
    assert.doesNotMatch(await page.evaluate(() => document.body.textContent), /max_tokens|cut off|partial/i);
    assert.deepEqual(problems, [], problems.join('\n'));
  } finally { mock.markers = ''; await browser.close().catch(() => {}); }
});

// The turn is finished and saved before the game master is asked for its words. So a page reloaded while they are
// being written comes back to the finished turn, with the desk's words, and nothing is asked or paid for twice. The
// server holds a player to one call at a time, and needs a heartbeat or two to see that a player has left. Here a
// heartbeat is due every 10 s (5 s on the live site), so the next turn meets the lock of the call that was given up.
test('a page reloaded in the middle of the end of a turn comes back to the finished turn, and the next one is the game master\'s', { timeout: 300000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    page.setDefaultTimeout(30000);
    const answers = [];
    page.on('response', (r) => { if (r.url().endsWith('/gm/world_turn')) answers.push(r.status()); });
    await newGame(page);
    await page.waitForTimeout(1500); // the game saves itself
    const endTurn = async () => { await page.evaluate(() => { location.hash = '#office/end'; }); await page.click('[data-action="commit-week"]'); };

    mock.markers = 'MOCK_SLOW_60000';
    const from = mock.requests.length;
    const started = await page.evaluate(() => globalThis.__ALLPOL__.game.state.week);
    await endTurn();
    for (let i = 0; i < 300 && !turnsSince(from).length; i++) await page.waitForTimeout(100);
    assert.equal(turnsSince(from).length, 1, 'the game master is writing the turn');
    await page.waitForTimeout(500);
    await page.reload();
    mock.markers = '';
    await page.waitForFunction(() => !!globalThis.__ALLPOL__);
    await page.evaluate(() => { location.hash = '#title'; });
    await page.click('[data-action="continue"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__?.game?.gmStatus().mode === 'remote', null, { timeout: 20000 });
    const back = await page.evaluate(() => { const s = globalThis.__ALLPOL__.game.state; return { phase: s.phase, week: s.week, source: s.lastWrap?.source, summary: s.lastWrap?.summary || '' }; });
    assert.equal(back.phase, 'wrap', 'the turn is done');
    assert.ok(back.week > started, `and its weeks are played (${started} to ${back.week})`);
    assert.equal(back.source, 'desk');
    assert.ok(back.summary.split(/\s+/).length > 12, 'in the desk\'s words');
    assert.equal(turnsSince(from).length, 1, 'nothing was asked twice');

    await page.evaluate((w) => { location.hash = `#wrap/${w}`; }, back.week);
    await page.waitForSelector('.ui-wrap[data-current]');
    await page.click('.ui-main [data-action="next-week"]');
    await page.waitForFunction(() => globalThis.__ALLPOL__.game.state.phase === 'open' && location.hash === '#index'); // the page saves the game first
    answers.length = 0;
    await endTurn();
    await page.waitForFunction((w) => location.hash.startsWith('#wrap/') && location.hash !== `#wrap/${w}`, back.week, { timeout: 120000 });
    await page.waitForSelector('.ui-wrap');

    const busy = answers.filter((x) => x === 429).length;
    console.log(`  after the reload the server answered: ${answers.join(', ')}`);
    assert.ok(busy > 0, 'the server still held the first call, so this test saw what it is for');
    assert.deepEqual(answers, [...Array(busy).fill(429), 200]);
    const wrap = await page.evaluate(() => globalThis.__ALLPOL__.game.state.lastWrap.source);
    assert.equal(wrap, 'remote', 'the game master wrote the turn');
    assert.doesNotMatch(await page.evaluate(() => document.body.textContent), /game master is still on|request_in_flight|still running/, 'and the player is told nothing about it');
  } finally { mock.markers = ''; await browser.close().catch(() => {}); }
});

test('no request to the mock upstream broke a documented rule of the real service', () => {
  assert.ok(mock.requests.length > 0);
  assert.deepEqual(mock.violations, []);
});
