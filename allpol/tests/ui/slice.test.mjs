// Plays the whole M1a slice in desk mode at phone and desktop widths (ARCH §13.4): session zero, the full creation
// route (a life in five questions, the story that writes itself, the poster), a quick start, a press release with the aide's pre-read, a caucus
// speech, a phone call, the in-tray, the hours plan, end of week and the wrap, fast-forward through the recess,
// the Throne Speech, a QP question with a supplementary, the maiden speech, an S.O. 43, routine divisions, the
// Prince Albert by-election weeks, the December confidence vote night, and the ending. Fails on any console or
// page error, any request to a host other than 127.0.0.1 and Google Fonts, and any horizontal overflow.
// Screenshots: $ALLPOL_SHOTS or tests/ui/shots/. Run: node --test tests/ui/  (never `playwright install`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const SHOTS = process.env.ALLPOL_SHOTS || fileURLToPath(new URL('./shots/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const ALLOWED = new Set(['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com']);

const RELEASE = `Peterborough member welcomes summer works on the Trent-Severn

PETERBOROUGH, June 1979. Peg Hollis, Member of Parliament for Peterborough, today welcomed the start of the summer season on the Trent-Severn Waterway and the reopening of the Lift Lock to pleasure craft, and promised to press Ottawa for the repairs the locks have waited on for a decade.

"The Lift Lock is not a postcard, it is a working part of this city," said Mrs. Hollis. "Every boat that comes through brings business to our marinas, our restaurants and our shops on George Street. I will be asking the Minister of the Environment, who answers for Parks Canada, to put the lock repairs on this year's list, not next decade's."

Mrs. Hollis, a history teacher and two-term alderman, said she will hold open office hours at her constituency office every Friday this summer, and invited boaters, merchants and lockmasters to bring their concerns.

"Peterborough sent me to Ottawa to be its voice there, not Ottawa's voice here," she said. "That starts with the canal."

The constituency office is on Water Street and is open from nine to five, Monday to Friday. For further information, call the office.`;
const CAUCUS = `Colleagues, a word from Peterborough. We won seats like mine by promising to be careful with the public's money and to listen to the regions. People at home are watching the price of gasoline and the mortgage rate. If we go ahead with the excise increase, we must be able to explain on every doorstep where the money goes. I will support the government, but I ask the Finance minister to meet the Ontario members before the budget is final.`;
const QP = `Mr. Speaker, my question is for the minister. Families in Peterborough are paying more for heating oil every month. What will the government do this winter to help the families and seniors who cannot afford it?`;
const SUPP = `Mr. Speaker, will the minister then meet the mayor of Peterborough and the Ontario members this month?`;
const MAIDEN = `Mr. Speaker, it is an honour to rise for the first time in this House as the Member for Peterborough, a city on the Otonabee River and the Trent-Severn Waterway, home of the Lift Lock, of Trent University, of the Quaker Oats mill and of the General Electric plant where so many of my neighbours have worked for generations.

I was a teacher of history before I was a member of this House, and an alderman before that. I have taught the story of this country to the young people of Peterborough for nearly twenty years, and I know that the story is not finished. It is written each day in places like my riding, by people who build things, grow things, teach and heal.

Let me speak first of work. Peterborough has always been a manufacturing town. Our factories have made canoes, cereal, electrical machinery and a great deal more. Today those jobs feel less certain than they did a decade ago. Prices are rising faster than wages. Young families are told that a house of their own is out of reach. The government was elected to change that, and I mean to hold it to that promise as firmly as I support it.

Let me speak second of the waterway. The Trent-Severn is a national treasure and a working canal. It brings visitors and business to every town along its length. It also needs care. The locks are old and the repairs are overdue. I will be asking, in this House and outside it, for a plan to keep the waterway open and safe for the next fifty years.

Let me speak third of this Parliament. No party has a majority. That is not a failure of democracy; it is democracy asking us to work together. I hope to earn the respect of members on all sides by doing my homework, by keeping my word, and by never forgetting who sent me here.

Mr. Speaker, the people of Peterborough are practical people. They do not expect miracles from Ottawa. They expect honesty, hard work and fair play. I intend to give them all three. Thank you.`;
const SO43 = `Mr. Speaker, this weekend the people of Peterborough will gather at the Lift Lock for the annual fall fair on the Trent-Severn. Volunteers from every service club in the city have worked all summer to raise money for the new wing at Civic Hospital. I invite every member of this House to visit, and I thank the volunteers who make my city what it is.`;

async function play(width) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  try { return await run(width, srv, browser); } finally { await browser.close().catch(() => {}); await srv.close().catch(() => {}); }
}
async function run(width, srv, browser) {
  const height = width < 500 ? 844 : 800;
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('request', (r) => { const u = r.url(); if (u.startsWith('data:') || u.startsWith('blob:')) return; const h = new URL(u).hostname; if (!ALLOWED.has(h)) problems.push(`external request: ${u}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/allpol/api/')) problems.push(`HTTP ${r.status()} ${r.url()}`); });
  const shot = async (name) => { await page.waitForTimeout(120); await page.screenshot({ path: `${SHOTS}/${width}-${name}.png` }); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  const go = async (hash, sel, name) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    if (sel) await page.waitForSelector(sel, { timeout: 15000 });
    await page.waitForTimeout(150);
    await overflow(hash);
    if (name) await shot(name);
  };
  const S = () => page.evaluate(() => { const st = globalThis.__ALLPOL__.game.state; return { week: st.week, phase: st.phase, ending: !!st.ending, sitting: !!globalThis.__ALLPOL__.game.view('desk').sitting, votes: st.house.pendingVotes.map((v) => ({ id: v.id, week: v.week, confidence: !!v.confidence, line: v.line, mine: v.playerVote })), qp: !!st.house.qpRoster[st.week], maiden: !!st.house.maidenSpeechOffered && !st.player.maiden.speech }; });
  const post = async (hash, { title, text, supp, kind, name, preread }) => {
    await go(hash, 'form.ui-composer');
    if (kind) { const r = page.locator(`form.ui-composer input[data-comp="kind"][value="${kind}"]`); if (await r.count()) { await r.check(); await page.waitForTimeout(200); } }
    if (title) await page.fill('form.ui-composer [data-comp="title"]', title);
    await page.fill('form.ui-composer [data-comp="text"]', text);
    if (supp) await page.fill('form.ui-composer [data-comp="supp"]', supp);
    if (preread) { await page.click('form.ui-composer [data-action="comp-preread"]'); await page.waitForSelector('.ui-preread .ap-slip'); await overflow(`${hash} pre-read`); if (name) await shot(`${name}-preread`); }
    await page.click('form.ui-composer [data-action="comp-submit"]');
    // both staffers read a written piece first; the second press publishes it
    await page.waitForTimeout(300);
    if (await page.locator('form.ui-composer .ui-staffread').count()) await page.click('form.ui-composer [data-action="comp-submit"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/') && location.hash.endsWith('/last'), null, { timeout: 20000 });
    if (kind !== 'post') await page.waitForSelector('.ui-post--gm', { timeout: 15000 }); else await page.waitForSelector('.ui-posts .ui-post');
    await overflow(`${hash} posted`);
    if (name) await shot(name);
  };
  const endWeek = async (name) => {
    await go('#office/end', '[data-action="commit-week"]', name ? `${name}-end` : null);
    await page.click('[data-action="commit-week"]');
    await page.waitForFunction(() => location.hash.startsWith('#wrap/'), null, { timeout: 30000 });
    await page.waitForSelector('.ui-wrap');
    await overflow('wrap');
    await page.waitForTimeout(1000);
    if (name) await shot(`${name}-wrap`);
  };

  // -------------------------------------------------------------------------- title, session zero, creation
  await page.goto(`${srv.url}?gm=desk&seed=42`);
  await page.waitForSelector('.ui-title');
  await overflow('title'); await shot('01-title');
  // New game goes straight to the builder; the tone of the papers is one link away and keeps its defaults
  await page.click('[data-action="new-game"]');
  await page.waitForSelector('.ui-life');
  await go('#zero', '.ui-satire-sample');
  await page.check('input[data-field="satire"][value="savage"]');
  await page.waitForTimeout(200);
  assert.match(await page.textContent('.ui-satire-sample blockquote'), /\S/);
  await overflow('zero'); await shot('02-session-zero');
  // a life in five questions: no points anywhere, and every answer writes the story beside it
  await go('#new/full/1', '.ui-life', '03-who-blank');
  assert.equal(await page.locator('.ui-ledger, .ui-bp').count(), 0, 'no Bio Point ledger');
  assert.doesNotMatch(await page.locator('.ui-life').innerText(), /\bBP\b|Bio Point/, 'no point-counting on the page');
  assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.creation.position), null, 'a blank builder: nothing chosen for the player');
  await page.fill('input[data-field="name"]', 'Test Member'); await page.press('input[data-field="name"]', 'Tab'); await page.waitForTimeout(200);
  await page.click('[data-field="styled"][data-value="mrs"]');
  await page.click('[data-field="position"][data-value="mp"]');
  await page.click('[data-field="party"][data-value="PC"]');
  await page.click('[data-field="homeProv"][data-value="NS"]');
  await page.locator('[data-field="hometown"]').first().click();
  await page.waitForSelector('.ui-rlist');
  const freeRiding = page.locator('.ui-rlist input[name="riding"]:not([disabled])').first();
  await freeRiding.click(); await page.waitForTimeout(250);
  assert.match(await page.locator('.ui-life-text').innerText(), /Test Member/, 'the story has begun');
  await overflow('who'); await shot('05-who');
  await go('#new/full/2', '[data-field="trade"]');
  await page.locator('[data-field="trade"]').first().click(); await page.waitForTimeout(150);
  await overflow('before'); await shot('06-before');
  await go('#new/full/3', '[data-action="add-office"]');
  await page.click('[data-action="add-office"][data-kind="mayor"]'); await page.waitForSelector('.ui-office');
  await page.click('.ui-blank[data-blank="known0"]'); await page.waitForSelector('.ui-blank-ed');
  await page.locator('.ui-blank-ed [data-action="set-blank"]').nth(2).click(); await page.waitForTimeout(150);
  assert.match(await page.locator('.ui-life-text').innerText(), /mayor of/i, 'the office is in the story');
  assert.ok(await page.locator('.ui-tl--office').count() >= 1, 'and on the timeline');
  await overflow('held'); await shot('07-held');
  await go('#new/full/4', '[data-field="temper"]');
  await page.click('[data-field="temper"][data-value="hall"]'); await page.click('[data-field="temper"][data-value="brief"]'); await page.waitForTimeout(150);
  assert.equal(await page.locator('[data-field="flaw"][data-value="heavy_drinker"], [data-field="flaw"][data-value="greedy"], [data-field="flaw"][data-value="poor_health"]').count(), 0, 'no up-front baggage');
  await overflow('like'); await shot('08-like');
  await go('#new/full/5', '.ui-poster');
  await page.locator('[data-field="want"]').first().click(); await page.waitForTimeout(150);
  assert.ok((await page.inputValue('textarea[data-action="bio-text"]')).split(/\n\n/).length >= 4, 'a biography of several paragraphs, written from the answers');
  await page.click('.ui-tune summary'); await page.click('[data-action="tune"][data-attr="media"]'); await page.click('[data-action="tune"][data-attr="oratory"]'); await page.waitForTimeout(150);
  assert.match(await page.locator('.ui-tune').innerText(), /2 of 3 moves left/);
  await page.click('[data-action="story-tab"][data-tab="paper"]'); await page.waitForSelector('.ui-hpaper');
  await overflow('want'); await shot('10-want');
  // No quick start (owner rule 34): fill the blank builder as Peg Hollis of Peterborough and begin.
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((x) => x.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, position: 'mp' }; });
  await go('#new/full/5', '.ui-poster');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
  await page.waitForSelector('.ui-thread');
  await overflow('welcome'); await shot('12-clerk-welcome');
  // Owner rule 30: the week opens with nothing booked; the engine's plan is only the aide's suggestion.
  await go('#office', '.ui-planner');
  assert.equal(await page.locator('.ui-plan li').count(), 0, 'the week opens with an empty plan');
  assert.ok(await page.locator('.ui-suggest [data-action="plan-take"]').isVisible(), "the aide's suggestion is offered");
  const officeText = await page.textContent('.ui-office');
  assert.doesNotMatch(officeText, /NaN|undefined/, 'My Office prints no NaN');
  // the hours free: in the margin on a wide screen, in the strip on a phone
  assert.match(await page.textContent('.ui-layout .ui-hours-big b, .pr-strip-hours b'), /^\d+(\.\d)?$/);

  // -------------------------------------------------------------------------- week 1: the forum, writing, talking, planning
  await go('#index', '.ui-boards', '13-index');
  await go('#board/library', '.ui-tlist', '14-board-library');
  await post('#compose/releases/press_release', { title: 'Hollis welcomes summer season on the Trent-Severn', text: RELEASE, name: '15-press-release', preread: true });
  await post('#compose/caucus/caucus_speech', { title: 'A word from Peterborough on the budget', text: CAUCUS, kind: 'caucus_speech', name: '16-caucus-speech' });
  await go('#intray', '.ui-intray', '17-intray');
  const slipBtn = page.locator('[data-action="slip"]').first();
  if (await slipBtn.count()) { await slipBtn.click(); await page.waitForTimeout(300); }
  await go('#pm/new', '[data-pm-q]');
  await page.fill('[data-pm-q]', 'Kempling'); await page.waitForTimeout(600);
  await page.locator('[data-action="pm-to"]').first().click();
  await page.waitForSelector('[data-action="pm-open"]');
  await page.fill('[data-pm-topic]', 'the whip line on the excise tax');
  await shot('18-pm-new');
  await page.click('[data-action="pm-open"]');
  await page.waitForTimeout(400);
  if ((await page.evaluate(() => location.hash)).startsWith('#pm/t_')) {
    await page.fill('[data-pm-text]', 'Bill, Peg Hollis here. I want to support the government on the budget, but my riding is nervous about the gas tax. Can we talk before caucus?');
    await page.click('[data-action="pm-send"]');
    await page.waitForFunction(() => document.querySelectorAll('.ap-convo .ap-chat').length >= 2, null, { timeout: 15000 });
    await overflow('pm thread'); await shot('19-pm-thread');
  }
  await go('#pm', '.ui-pm', '20-pm-inbox');
  await go('#office', '.ui-planner');
  await page.click('.pr-planmore > summary'); // presets fold behind a disclosure
  await page.click('[data-action="preset"][data-preset="riding"]'); await page.waitForTimeout(300);
  await overflow('office'); await shot('21-office');
  await go('#house', '.ui-house', '22-house');
  const legend = await page.textContent('.ui-commons .sb-house-board');
  for (const t of ['Progressive Conservative', 'Liberal', 'New Democratic', 'Social Credit']) assert.ok(legend.includes(t), `the board shows ${t}`);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.ui-commons .sb-house-board *')].filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5).length), 0, 'nothing on the board runs off the page');
  await go('#rolodex', '.ui-rolodex', '23-rolodex');
  await go('#person/npc_joe_clark', '.ui-person', '24-person');
  await endWeek('25-week1');
  await go('#news', '.ui-rack', '26-newsstand');
  const wire = await page.$$eval('.ui-wire-run:not([aria-hidden]) .ui-wire-item', (els) => els.map((e) => e.firstChild.textContent.trim().toLowerCase()));
  assert.ok(wire.length >= 1);
  assert.equal(new Set(wire).size, wire.length, 'the Wire repeats no headline');
  const firstPaper = page.locator('.ui-rack-item').first();
  await firstPaper.click();
  await page.waitForSelector('.ap-issue');
  await overflow('paper'); await shot('27-paper');
  await page.click('[data-action="pin-page"]'); await page.waitForTimeout(200);
  await go('#news/tv/1', '.ui-news', '28-tv');
  await go('#news/radio/1', '.ui-news', '29-radio');
  await go('#news/gossip/1', '.ui-news', '30-gossip');
  await go('#pulse', '.ui-pulse', '31-pulse');
  await go(`#wrap/${(await S()).week}`, '.ui-wrap');
  await page.click('[data-action="next-week"]');
  await page.waitForFunction(() => location.hash === '#index');

  // -------------------------------------------------------------------------- the rest of the slice
  const shotsTaken = new Set();
  let ffDone = false, guard = 0;
  for (;;) {
    if (++guard > 45) throw new Error('slice did not reach week 31');
    let s = await S();
    if (s.ending || s.week >= 31) break;
    if (s.phase === 'wrap') { await go(`#wrap/${s.week}`, '.ui-wrap'); await page.click('[data-action="next-week"]'); await page.waitForTimeout(250); continue; }
    if (s.week === 2) await post('#compose/party_forum', { title: 'Summer in the riding', text: 'Back home in Peterborough for the summer. The Lift Lock is busy, the fall fair committee is meeting, and everyone wants to know about the gas tax.', kind: 'post' });
    if (s.qp && s.maiden) {
      await go(`#thread/qp-${s.week}`, '.ui-slot', '32-qp-slot');
      await post(`#thread/qp-${s.week}`, { text: QP, supp: SUPP, name: '33-qp-exchange' });
      await post('#compose/commons/maiden_speech', { title: 'Maiden speech: the Member for Peterborough', text: MAIDEN, kind: 'maiden_speech', name: '34-maiden-speech' });
      await go('#board/commons', '.ui-tlist', '35-commons');
    } else if (s.qp) {
      await post(`#thread/qp-${s.week}`, { text: QP });
    }
    if (s.sitting && !shotsTaken.has('so43')) {
      shotsTaken.add('so43');
      await post('#compose/so43/so43', { title: 'The Peterborough fall fair', text: SO43, kind: 'so43', name: '36-so43' });
      await go('#board/qp', '.ui-tlist', '37-board-qp');
      await go('#board/division', '.ui-tlist', '38-division-lobby');
    }
    s = await S();
    for (const v of s.votes.filter((x) => x.week <= s.week && !x.mine)) {
      const choice = v.confidence ? (width < 500 ? v.line : (v.line === 'yea' ? 'nay' : 'yea')) : v.line;
      await go(`#vote/${v.id}`, '.ui-votenight', v.confidence ? '39-vote-night-confidence' : (shotsTaken.has('vote') ? null : '39-vote-night'));
      shotsTaken.add('vote');
      await page.click(`[data-action="cast-vote"][data-choice="${choice}"]`);
      await page.waitForTimeout(250);
    }
    const conf = s.votes.find((x) => x.confidence && x.week <= s.week);
    if (s.week === 22 || s.week === 24) await go('#board/byelections', '.ui-tlist', `40-byelections-w${s.week}`);
    await endWeek(conf ? '41-confidence' : [3, 19, 20].includes(s.week) ? `wk${s.week}` : null);
    if (conf) {
      await go(`#vote/${conf.id}`, '.ui-votenight.is-done');
      await page.waitForTimeout(900);
      await overflow('division'); await shot('42-division-result');
      const skip = page.locator('[data-action="skip-division"]');
      if (await skip.isVisible().catch(() => false)) await skip.click();
      await go(`#wrap/${s.week}`, '.ui-wrap');
    }
    s = await S();
    assert.ok(!s.ending, 'the game never ends at the vote or the election call');
    const ff = page.locator('a[href="#ff"]');
    if (!ffDone && await ff.count()) {
      await ff.click();
      await page.waitForSelector('[data-action="run-ff"]');
      await shot('43-ff');
      await page.click('[data-action="run-ff"]');
      await page.waitForSelector('.ui-ff .ui-ffweeks', { timeout: 30000 });
      await overflow('ff'); await shot('44-ff-result');
      ffDone = true;
    }
    await page.click('[data-action="next-week"]');
    await page.waitForTimeout(200);
  }

  // -------------------------------------------------------------------------- the game goes on
  const st = await S();
  assert.ok(!st.ending && st.week >= 31, 'play continues past the December vote');
  const end = await page.evaluate(() => { const g = globalThis.__ALLPOL__.game; const v = g.state.log.find((x) => x.type === 'confidence_vote'); return { kind: v ? (v.survived ? 'government_survived' : 'government_fell') : 'none', title: `week ${g.state.week}` }; });
  await go('#career', '.ui-career', '46-career');
  await go('#settings', '.ui-gamemenu', '47-settings');
  await go('#chamber', '.ui-chamber', '48-chamber');
  return { problems, ending: end };
}

for (const width of [390, 1280]) {
  test(`the M1a slice plays end to end in desk mode at ${width}px`, { timeout: 600000 }, async () => {
    const { problems, ending } = await play(width);
    console.log(`  ${width}px ending: ${ending.kind} (${ending.title})${ending.broughtDown ? ', brought down by the player' : ''}`);
    assert.deepEqual(problems, [], problems.join('\n'));
  });
}
