// Your party (owner, 7 Dec: party membership): the panel on Career and in My Office, the Party page, leaving with the
// consequences stated before the confirmation, the independents' corner in place of the party rooms, a hearing played
// in the room, an application pressed and answered; nothing of it for a Gallery reporter. At 390 and 1280 wide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

const GOOD = 'I was sent here by the people of Peterborough, not by a whip. On interest rates my party has stopped listening to the families at home. I remain their member and I will continue to serve every constituent.';

async function begin(extra = {}, width = 390) {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
  await page.goto(`${srv.url}?gm=desk&seed=11`);
  await page.waitForSelector('.ui-title');
  await page.evaluate(async (x) => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices, ...x }; }, extra);
  await page.evaluate(() => { location.hash = '#new/full/5'; });
  await page.waitForSelector('[data-action="take-oath"]');
  await page.click('[data-action="take-oath"]');
  await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(150); };
  const overflow = async (where) => { const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw) problems.push(`horizontal overflow at ${where}: ${sw} > ${iw}`); };
  const noIds = async (where) => { const t = await page.locator('#ui-main').innerText(); const m = t.match(/\b(npc_[a-z_]+|gen_\d{4}|pc_0|fic_[a-z_]+|[A-Z]{2}-\d{3})\b/); if (m) problems.push(`engine id on screen at ${where}: ${m[0]}`); };
  const game = (fn, arg) => page.evaluate(([f, a]) => { const G = globalThis.__ALLPOL__.game; return new Function('G', 'a', `return (${f})(G, a)`)(G, a); }, [fn.toString(), arg]);
  return { page, go, overflow, noIds, game, problems, close: async () => { await browser.close().catch(() => {}); await srv.close().catch(() => {}); } };
}

for (const width of [390, 1280]) {
  test(`a member leaves the party from the Party page and sits in the independents' corner (${width} wide)`, async () => {
    const t = await begin({}, width);
    try {
      const { page, go, overflow, noIds, problems } = t;
      await go('#career', '.ui-partypanel');
      assert.match(await page.locator('.ui-partypanel').innerText(), /Your party[\s\S]*In good standing[\s\S]*member of the Progressive Conservative caucus/i);
      await go('#office', '.ui-partypanel');
      await overflow('office');
      await go('#index', '[data-board="caucus"]');
      await go('#board/whip', '.ui-pty-strip');
      assert.match(await page.locator('.ui-pty-strip').innerText(), /file with the whip/);
      await page.click('.ui-pty-strip a');
      await page.waitForSelector('.ui-pty #discipline');
      await overflow('party page'); await noIds('party page');
      assert.match(await page.locator('#discipline').innerText(), /private warning[\s\S]*formal warning[\s\S]*hearing/i);
      await page.click('#discipline a[href="#party/leave"]');
      await page.waitForSelector('.ui-pty-leave');
      await overflow('leave page');
      const conseq = await page.locator('.ui-pty-conseq').innerText();
      assert.match(conseq, /no caucus rooms[\s\S]*from \d+ seats to \d+[\s\S]*Peterborough[\s\S]*cannot be taken back/i, 'the real consequences are stated before it happens');
      await page.fill('#party-reason', GOOD);
      await page.click('[data-action="party-reason"][data-id="riding"]');
      await page.waitForTimeout(200);
      assert.equal(await page.inputValue('#party-reason'), GOOD, 'choosing a reason keeps what was typed');
      await page.click('[data-action="party-leave"]');
      await page.waitForFunction(() => location.hash === '#party');
      await page.waitForSelector('.ui-pty #odds');
      assert.match(await page.locator('.ui-pty h1').innerText(), /You sit as an independent/);
      await overflow('independent page'); await noIds('independent page');
      assert.match(await page.locator('#odds').innerText(), /You \(Independent\)[\s\S]*%/);
      assert.match(await page.locator('#quests').innerText(), /balance of power[\s\S]*group of independents/i);
      // the first days: moments that come once
      assert.match(await page.locator('#first-days').innerText(), /old colleagues in the lobby[\s\S]*riding meeting that night[\s\S]*Question Period/i);
      await page.click('[data-action="party-moment"][data-moment="lobby"][data-id="hands"]');
      await page.waitForFunction(() => !document.querySelector('[data-action="party-moment"][data-moment="lobby"]'));
      await overflow('first days');
      // the forum: no party rooms, the independents' corner instead
      await go('#index', '[data-board="corner"]');
      assert.equal(await page.locator('[data-board="caucus"]').count(), 0, 'no caucus room');
      assert.equal(await page.locator('[data-board="whip"]').count(), 0, 'no whip');
      await overflow('index');
      await go('#board/corner', '.ui-tlist');
      await overflow('corner');
      await page.click('.ui-trows a[href^="#thread/ind-seats"]');
      await page.waitForSelector('.ui-thread');
      assert.match(await page.locator('.ui-thread').innerText(), /far end of the opposition side/);
      await overflow('corner thread'); await noIds('corner thread');
      await go('#board/caucus', '#ui-main');
      assert.match(await page.locator('#ui-main').innerText(), /not open to you/i);
      // every board still draws
      const boards = await page.evaluate(async () => { const m = await import('./ui/forum/boards.js'); return Object.keys(m.BOARDS).filter((b) => !m.BOARDS[b].href); });
      for (const b of boards) { await page.evaluate((h) => { location.hash = h; }, `#board/${b}`); await page.waitForTimeout(80); if (await page.locator('.ui-error').count()) problems.push(`board ${b}: ${await page.locator('.ui-error').innerText()}`); }
      await go('#career', '.ui-career');
      assert.match(await page.locator('.ui-career').innerText(), /Independent[\s\S]*Party record[\s\S]*Left to sit as an independent/);
      // the turn report says what happened between you and the parties, and the papers carry it
      await go('#office/end', '[data-action="commit-week"]');
      await page.click('[data-action="commit-week"]');
      await page.waitForFunction(() => location.hash.startsWith('#wrap/'), null, { timeout: 60000 });
      await page.waitForSelector('.ui-party-turn');
      assert.match(await page.locator('.ui-party-turn').innerText(), /You left the Progressive Conservative party to sit as an independent/);
      await overflow('wrap');
      assert.deepEqual(problems, []);
    } finally { await t.close(); }
  });
}

test('a Gallery reporter has no party page, no panel and no link to one', async () => {
  const t = await begin({ position: 'media', outlet: 'O-globe', ridingId: null, ridingDeferred: true });
  try {
    const { page, go, problems } = t;
    await go('#career', '.ui-career');
    assert.equal(await page.locator('.ui-partypanel').count(), 0);
    await go('#office', '.ui-office');
    assert.equal(await page.locator('.ui-partypanel').count(), 0);
    assert.equal(await page.locator('#ui-more a[href="#party"]').count(), 0);
    await go('#party', '.ui-pty');
    assert.match(await page.locator('.ui-pty').innerText(), /carries no party card/);
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a caucus hearing is played in the room: the charges, the people, a defence in your own words, the decision', async () => {
  const t = await begin({}, 390);
  try {
    const { page, go, overflow, noIds, problems } = t;
    await page.evaluate(async () => {
      const S = globalThis.__ALLPOL__, s = S.game.state, w = S.game.world;
      const D = await import('./engine/discipline.js'); const M = await import('./engine/membership.js');
      D.noteOffence(s, w, 'confidence_against', { text: 'voted against the party on a matter of confidence: the budget' });
      D.noteOffence(s, w, 'attack_leader', { text: 'attacked the leader in a statement to the press' });
      const m = M.mem(s); m.heat = 82; m.stage = 2; m.stageWeek = s.week - 1; m.lastOffenceWeek = s.week;
      m.warnings.push({ week: s.week, level: 'formal', from: D.officerOf(s, w), text: 'This is a formal warning, in writing.', answered: null });
      D.tickDiscipline(s, w);
      m.case.hearingWeek = s.week;
      S.game.changed();
    });
    await go('#party', '.ui-pty #hearing');
    await overflow('party page with a hearing');
    assert.match(await page.locator('#needs').innerText(), /hearing/i);
    await page.click('#hearing a[href="#party/hearing"]');
    await page.waitForSelector('.ui-pty-hearing #hearing-turn');
    await overflow('hearing'); await noIds('hearing');
    const room = await page.locator('.ui-pty-hearing').innerText();
    assert.match(room, /The charges[\s\S]*budget[\s\S]*In the room[\s\S]*the leader[\s\S]*What the room will weigh/);
    await page.fill('#party-defence', 'I voted against the budget because the people of Peterborough cannot carry another rise in interest rates. I did not attack the leader and I will not. I remain a loyal member and I will hold the line on every question of confidence from this day.');
    await page.click('[data-action="party-hearing"][data-id="defend"]');
    await page.waitForFunction(() => /What has been said/.test(document.querySelector('.ui-pty-hearing')?.innerText || ''));
    await page.click('[data-action="party-hearing"][data-id="apologise"]');
    await page.waitForFunction(() => (document.querySelectorAll('.ui-pty-hearing .ui-live-ex').length >= 2));
    await overflow('hearing after two turns');
    await page.click('[data-action="party-hearing"][data-id="decide"]');
    await page.waitForFunction(() => /cleared|suspended|expelled|independent/i.test(document.querySelector('.ui-pty h1')?.innerText || ''));
    const st = await page.evaluate(() => globalThis.__ALLPOL__.game.party().status);
    assert.ok(['member', 'suspended', 'independent'].includes(st));
    await go('#party', '.ui-pty');
    await overflow('party page after the hearing'); await noIds('after the hearing');
    if (st === 'suspended') {
      assert.match(await page.locator('#suspension').innerText(), /The way back/);
      await page.click('[data-action="party-return"]');
      await page.waitForSelector('.ui-toast, [role="status"]').catch(() => {});
      await go('#index', '[data-board="caucus"]');
      await go('#board/caucus', '.ui-lockreason');
      assert.match(await page.locator('.ui-lockreason').innerText(), /suspended from the Progressive Conservative caucus[\s\S]*way back/i, 'the locked door says how to get back');
    }
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('applying to another party: choose, approach, sponsors, terms, a letter; then the status, pressing, and the answer', async () => {
  const t = await begin({}, 1280);
  try {
    const { page, go, overflow, noIds, problems } = t;
    await page.evaluate(async () => {
      const S = globalThis.__ALLPOL__, s = S.game.state, w = S.game.world;
      const M = await import('./engine/membership.js');
      for (const id of [s.parties.LIB.leaderId, ...M.caucusOf(s, w, 'LIB').slice(0, 6)]) { const d = (s.npcs[id] ||= {}); (d.rel ||= { memory: [], trust: 50, perceptions: [] }).memory.push({ wk: s.week, what: 'worked with you across the floor', effect: 60, salience: 5, tags: [] }); }
      s.player.meters.profile = 60; s.player.meters.local = 80;
      S.game.changed();
    });
    await go('#party/apply', '.ui-pty-apply');
    await overflow('apply'); await noIds('apply');
    await page.click('[data-action="party-pick"][data-id="LIB"]');
    await page.waitForTimeout(150);
    await page.click('[data-action="party-approach"][data-id="direct"]');
    await page.waitForTimeout(150);
    await page.locator('[data-action="party-sponsor"]').first().check();
    await page.waitForTimeout(150);
    await page.fill('#party-letter', 'I have voted with your benches on energy and on interest rates. The people of Peterborough want a member who can work with a party that listens. I bring a seat and a riding that knows me, and I will face your members like anyone else.');
    await page.click('[data-action="party-apply"]');
    await page.waitForFunction(() => location.hash === '#party/application');
    await page.waitForSelector('#application .ui-pty-deciders');
    await overflow('application'); await noIds('application');
    const txt = await page.locator('#application').innerText();
    assert.match(txt, /pending[\s\S]*decision is expected in \d+ weeks?[\s\S]*Who decides[\s\S]*the leader[\s\S]*the caucus[\s\S]*the riding association[\s\S]*Press your case/i);
    await page.click('[data-action="party-press"][data-id="leader"]');
    await page.waitForFunction(() => /So far/.test(document.querySelector('#application')?.innerText || ''));
    assert.equal(await page.evaluate(() => globalThis.__ALLPOL__.game.state.player.party), 'PC', 'still a Tory while they decide');
    // the decision week arrives
    await page.evaluate(async () => { const S = globalThis.__ALLPOL__, s = S.game.state; const X = await import('./engine/defection.js'); s.membership.application.decisionWeek = s.week; s.membership.application.leaked = s.membership.application.leaked || null; X.tickDefection(s, S.game.world); S.game.changed(); });
    await go('#party', '.ui-pty #application');
    const status = await page.evaluate(() => globalThis.__ALLPOL__.game.party().application.status);
    assert.ok(['accepted', 'conditional', 'deferred', 'refused'].includes(status), status);
    await overflow('answer');
    if (status === 'accepted' || status === 'conditional') {
      assert.match(await page.locator('#application').innerText(), /The offer:/);
      await page.click('[data-action="party-take"]');
      await page.waitForFunction(() => location.hash === '#party');
      await page.waitForTimeout(300);
      const now = await page.evaluate(() => globalThis.__ALLPOL__.game.party());
      assert.ok(now.status === 'member' ? now.party === 'LIB' : now.status === 'independent' && now.probation, 'crossed, or sitting out the condition');
      if (now.status === 'member') { await go('#index', '[data-board="caucus"]'); assert.match(await page.locator('#ui-main').innerText(), /Your party: Liberal/); }
    } else {
      await page.click('[data-action="party-ack"]');
      await page.waitForTimeout(200);
    }
    await overflow('after the answer');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});

test('a member founds a party of their own from the Party page and leads it (batch 9)', async () => {
  const t = await begin({}, 390);
  const { page, go, overflow, noIds, problems } = t;
  try {
    await page.evaluate(() => { globalThis.__ALLPOL__.game.state.player.meters.profile = 45; });
    await go('#party', '#found');
    const txt = await page.locator('#found').innerText();
    assert.match(txt, /A party of your own/);
    assert.match(txt, /Ecology Party|Western Reform Movement/);
    await page.fill('#party-found-name', 'Kawartha Reform Party');
    await page.click('#found [data-action="party-found"][data-id="own"]');
    await page.waitForFunction(() => { const s = globalThis.__ALLPOL__.game.state; return s.parties[s.player.party]?.name === 'Kawartha Reform Party'; });
    const lead = await page.evaluate(() => { const s = globalThis.__ALLPOL__.game.state; return s.parties[s.player.party].leaderId === s.player.id; });
    assert.ok(lead, 'the founder leads the new party');
    await go('#party', '.ui-pty, #ui-main');
    assert.match(await page.locator('#ui-main').innerText(), /Kawartha Reform/);
    await overflow('the party page after founding');
    await noIds('the party page after founding');
    assert.deepEqual(problems, []);
  } finally { await t.close(); }
});
