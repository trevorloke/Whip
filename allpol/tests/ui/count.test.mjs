// Three evenings and the bells (ui/screens/count.js, ui/december/rules/, ui/styles/bench.css): the page's rules give
// the tested rules' results; the three lines after a vote agree with the record; the final count is on no page before
// the last name; the whole count can be worked by keyboard and by touch, with the sound off and motion reduced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { audit } from './_contrast.mjs';
import { beats } from '../../ui/december/rules/beats.js';
import { openVote, stateOf, tally } from '../../ui/december/rules/rules.js';
import { recordedNight, decemberNight } from '../fixtures/game/count-open.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const REC = JSON.parse(readFileSync(new URL('../fixtures/game/count-house.json', import.meta.url), 'utf8'));
const SHAPES = JSON.parse(readFileSync(new URL('../fixtures/game/count.json', import.meta.url), 'utf8'));
/** Play the recorded moves of one vote, evening by evening. */
const playOut = (x, night) => { for (const m of x.moves) { for (const [id, k, kind] of m) { const r = night.move(id, { k, kind }); assert.ok(r.ok, `${x.vote.id}: ${k} ${kind || ''} on ${id}: ${r.why || ''}`); } night.night(); } return night.bells(); };

test('20 recorded votes: the same seed and the same moves give the result that the tested rules give', () => {
  assert.equal(REC.votes.length, 20);
  for (const [i, x] of REC.votes.entries()) {
    const night = recordedNight(REC, i), b = playOut(x, night);
    if (x.sheet) assert.deepEqual([...night.view().people.map((p) => p.id)].sort(), [...x.sheet].sort(), `${x.vote.id}: the same five names`);
    assert.deepEqual(b.record.res, x.res, `${x.vote.id}: the result`);
    assert.deepEqual(b.record.without, x.without, `${x.vote.id}: the count without the player`);
    assert.equal(b.record.used, x.used, `${x.vote.id}: the hours`);
    assert.deepEqual(b.record.owe.map((p) => [p.to, p.kind, p.due]).sort(), x.owe.slice().sort(), `${x.vote.id}: what is owed`);
    for (const f of b.faces) if (x.how[f.id]) assert.equal(f.vote, { yea: 'yea', nay: 'nay' }[x.how[f.id]] || 'away', `${x.vote.id}: ${f.name}`);
  }
});

test('the three lines after the bells agree with the record, for the same 20 votes and for every way of voting', () => {
  let did = 0, vote = 0;
  for (const [i, x] of REC.votes.entries()) for (const how of ['side', 'away', 'against']) {
    const night = recordedNight(REC, i); night.declare(how);
    const b = playOut(x, night), F = b.first, r = b.record, good = (q) => (x.side > 0 ? q.y > q.n : q.y <= q.n);
    const say = `${x.vote.id} ${how}: ${F.result} ${F.changed}`;
    assert.equal(b.won, good(r.res), say);
    assert.ok(F.result.includes(`${Math.max(r.res.y, r.res.n)} to ${Math.min(r.res.y, r.res.n)}`), say);
    assert.equal(r.without.y, x.without.y, 'the second count is made with the player in his seat, whatever he did');
    if (/^You did that/.test(F.changed)) { did++; assert.notEqual(good(r.res), good(r.without), say); assert.ok(F.changed.includes(`${Math.max(r.without.y, r.without.n)} to ${Math.min(r.without.y, r.without.n)}`), say); }
    else if (/^Your vote did it/.test(F.changed)) { vote++; assert.notEqual(how, 'side', say); }
    else { assert.equal(good(r.res), good(r.without), say); assert.match(F.changed, x.moves.flat().length ? /^It would have (\w+ )+without your calls/ : /^You phoned nobody/); }
    assert.equal(F.owe.filter((q) => /^You owe (Mr|Mrs|Miss)/.test(q)).length, r.owe.length, say);
    assert.equal(!!F.nearest, !b.won && !!F.nearest); assert.equal(!!F.yourVote, how !== 'side');
    // the blocks, the faces and the player's own name add up to the Speaker's numbers
    const sum = (v) => b.blocks.filter((q) => q.vote === v).reduce((s, q) => s + q.n, 0) + b.faces.filter((q) => q.vote === v).length + (b.you.vote === v ? 1 : 0);
    assert.deepEqual([sum('yea'), sum('nay')], [b.yeas, b.nays], say);
    for (const t of [F.result, F.changed, F.nearest, F.odds, ...F.owe, ...b.speaker]) assert.doesNotMatch(t, /undefined|null|NaN|\{|\bher her\b|\.\./, t);
  }
  assert.ok(did >= 6 && vote >= 2, `both kinds were seen (${did}, ${vote})`);
});

test('who rang nobody is told so, and whether the House turned on that one vote', () => {
  const seen = new Set();
  for (const [i, x] of REC.votes.entries()) for (const how of ['side', 'away', 'against']) {
    const night = recordedNight(REC, i); night.declare(how); while (night.view().phase === 'evening') night.night(); if (night.view().phase === 'call') night.lastCall('no');
    const { first: F, record: r, won } = night.bells(), good = (y, n) => (x.side > 0 ? y > n : y <= n), one = how === 'side' && good(r.res.y - (x.side > 0 ? 1 : 0), r.res.n - (x.side < 0 ? 1 : 0)) !== won;
    if (/^Your vote did it/.test(F.changed)) { assert.notEqual(how, 'side'); continue; }
    assert.match(F.changed, one ? /^You phoned nobody, and your own vote settled it\.$/ : /^You phoned nobody, and .* not (turn on|decide)/, `${x.vote.id} ${how}: ${F.changed}`); seen.add(F.changed);
  }
  assert.ok(seen.size >= 3, [...seen].join(' | '));
});

test('the same list of moves gives the same night back, and an evening is the same however it is reached', () => {
  const a = decemberNight(REC, { salt: 3 }), five = a.view().people.map((p) => p.id);
  a.move(five[0], { k: 'sound' }); a.move(five[2], { k: 'reach' }); a.night(); a.move(five[0], { k: 'promise', kind: 'visit' }); a.declare('away'); a.night(); a.night();
  if (a.view().phase === 'call') a.lastCall('no');
  const seen = a.view(), last = a.bells();
  const b = decemberNight(REC, { salt: 3, log: JSON.parse(JSON.stringify(a.log.slice(0, -1))) });
  assert.deepEqual(JSON.parse(JSON.stringify(b.view())), JSON.parse(JSON.stringify(seen)));
  assert.deepEqual(JSON.parse(JSON.stringify(b.bells())), JSON.parse(JSON.stringify(last)));
});

test('only invented people stand on the card with a want or a price, and nobody real is said to waver', () => {
  const real = Object.entries(REC.npcs).filter(([id]) => !REC.who[id]).map(([, c]) => c.name);
  for (const [i] of REC.votes.entries()) {
    const night = recordedNight(REC, i), inv = new Set(REC.votes[i].inv);
    for (let r = 0; r < 3; r++) {
      const v = night.view();
      assert.equal(v.people.length <= 5, true);
      for (const p of v.people) { assert.ok(inv.has(p.id), `${p.name} is invented`); if (p.moves[0]?.can) night.move(p.id, p.moves[0]); }
      const words = JSON.stringify([night.view().heard, night.view().mate, night.view().rival]);
      for (const n of real) assert.ok(!words.includes(n), `${n} is not named`);
      night.night();
    }
    if (night.view().phase === 'call') night.lastCall('no');
    const b = night.bells(), line = REC.votes[i].vote.lines;
    for (const f of b.faces) assert.ok(inv.has(f.id));
    // a real name is read out only among those who vote with their own party
    for (const q of b.blocks) for (const n of q.names) if (real.includes(n)) assert.equal(q.rebels, false, `${n} ${q.vote} ${JSON.stringify(line)}`);
  }
});

test('every name on a card of the prepared game has a print of its own, from the desk\'s one table', async () => {
  const { FACES } = await import('../../ui/desk/faces.js'), all = new Set([SHAPES.count, SHAPES.second].flatMap((c) => c.people.map((p) => p.name)));
  assert.ok(all.size >= 5);
  for (const name of all) assert.match(FACES[name]?.[0] || '', /^pool-/, name);
});

test('what the page is given has the shape of the direction, Appendix 3, and every string is ready to print', () => {
  const keys = (o) => Object.keys(o).sort();
  const v = SHAPES.count;
  for (const k of ['id', 'kind', 'line', 'need', 'forecast', 'guess', 'round', 'rounds', 'hoursLeft', 'lines', 'people', 'you', 'rival', 'mate', 'heard', 'owed', 'lastCall']) assert.ok(k in v, k);
  for (const k of ['id', 'name', 'place', 'lean', 'sure', 'wants', 'putsOff', 'seenWith', 'moved', 'moves']) assert.ok(k in v.people[0], k);
  for (const k of ['k', 'kind', 'label', 'hours', 'guess', 'owe']) assert.ok(k in v.people[0].moves[0], k);
  for (const k of ['how', 'may', 'cost', 'line']) assert.ok(k in v.you, k);
  for (const k of ['who', 'says', 'offer']) assert.ok(k in SHAPES.call.lastCall, k);
  for (const k of ['result', 'changed', 'without', 'yourVote', 'owe', 'nearest', 'odds']) assert.ok(k in SHAPES.bells.first, k);
  const now = decemberNight(REC).view();
  assert.deepEqual(keys(now), keys(v)); assert.deepEqual(keys(now.people[0]), keys(v.people[0])); assert.equal(now.line, 'If nothing changes, the government falls, 136 to 135.');
  assert.doesNotMatch(JSON.stringify(SHAPES), /undefined|NaN|\bpoints toward\b/);
});

// ------------------------------------------------------------------------------------------------ found when the batch was checked
test('the first sentence follows the player’s own vote, and counts him in his seat whatever his own card was dealt', () => {
  const night = decemberNight(REC), line = (how) => { night.declare(how); return `${night.view().line} ${night.view().need}`; };
  assert.equal(line('away'), 'If nothing changes, the government falls, 136 to 134. You are two short.');
  assert.equal(line('against'), 'If nothing changes, the government falls, 137 to 134. You are three short.');
  assert.equal(line('side'), 'If nothing changes, the government falls, 136 to 135. You are one short.');
  // members of the player's own party who were dealt away, or against it: each of them as the player
  let tried = 0;
  for (const [i, x] of REC.votes.entries()) {
    const some = recordedNight(REC, i), off = openVote(some.H, x.vote).mem.filter((m) => m.m.party === some.H.party && !m.fixed && (m.away || stateOf(m.S, m.band) !== some.side)).slice(0, 2);
    for (const m of off) {
      const n = recordedNight(REC, i, { youId: m.id }), t = tally(openVote(n.H, x.vote).mem.map((q) => (q.you ? { ...q, away: false, S: 60 * n.side } : q))), v = n.view(); tried++;
      if (t.y !== t.n) assert.ok(v.line.includes(`${Math.max(t.y, t.n)} to ${Math.min(t.y, t.n)}`), `${x.vote.id} ${m.id}: ${v.line} but ${t.y} and ${t.n}`); else assert.match(v.line, /it is a tie/);
    }
  }
  assert.ok(tried > 10, String(tried));
  // an even count that decides it by one vote is told as a tie, in the words that follow the vote too
  { const n = decemberNight(REC), id = n.view().people[0].id, was = JSON.stringify(n.view()); for (const m of [{}, { k: 'bribe' }, { k: 'promise' }, { k: 'promise', kind: 'money' }]) assert.equal(n.move(id, m).ok, false, 'a call that the rules do not know costs no hours'); assert.equal(JSON.stringify(n.view()), was); }
  let even = 0;
  for (const salt of [0, 1, 4]) {
    const n = decemberNight(REC, { salt }); n.declare('away');
    while (n.view().phase === 'evening') { for (const p of n.view().people) { n.move(p.id, { k: 'sound' }); n.move(p.id, n.view().people.find((q) => q.id === p.id).moves.find((m) => m.k === 'promise' && m.can) || {}); } n.night(); }
    const { changed } = n.bells().first; if (/(\d{3}) to \1/.test(changed)) { even++; assert.match(changed, /With you beside your side, it is a tie, (\d{3}) to \1, and the government stands\.$/); }
  }
  assert.ok(even > 0, 'a tie was among them');
});

test('whoever spoke to a name is the one who is named for it, a promise is listed once, and a card says why a name has moved', () => {
  const night = decemberNight(REC), who = night.view().people.find((p) => p.moves.some((m) => m.k === 'reach')), at = () => night.view().people.find((p) => p.id === who.id);
  night.move(who.id, { k: 'reach' }); assert.equal(at().seenWith, '', 'the answer to the press has just said it');
  night.night(); assert.match(at().seenWith, /Dorothy Zinck has spoken to her\./);
  if (!night.C.mem.find((x) => x.id === who.id).pushes.some((p) => p.by === 'colleague' && !p.reach)) assert.doesNotMatch(at().seenWith, /MacIsaac/);
  let moved = 0, pairs = 0;
  for (const [i] of REC.votes.entries()) {
    const n = recordedNight(REC, i);
    const words = () => JSON.stringify(n.view()); assert.doesNotMatch(words(), /\ba [AEIOU]/, REC.votes[i].vote.id);
    while (n.view().phase === 'evening') {
      for (const p of n.view().people) if (!n.move(p.id, { k: 'sound' }).ok) n.move(p.id, p.moves.find((m) => m.k === 'promise' && m.can) || {});
      n.night(); const v = n.view(); if (v.phase !== 'evening') break;
      // five hours were five questions: they talk to him, and nobody moves without a line that says why
      for (const p of v.people) if (p.moved) { moved++; assert.ok([...v.heard, ...v.mate.did].some((t) => t.includes(p.sir)), `${REC.votes[i].vote.id}: ${p.sir} moved to ${p.lean}; the card says ${v.heard.join(' ')}`); }
      assert.doesNotMatch(words(), /\ba [AEIOU]/, REC.votes[i].vote.id);
    }
    if (n.view().phase === 'call') n.lastCall('no');
    n.bells(); const owed = n.view().owed; assert.equal(new Set(owed.map((o) => o.to + o.line)).size, owed.length, `${REC.votes[i].vote.id}: owed once`); assert.equal(n.view().rung, true);
  }
  assert.ok(moved > 8, String(moved));
  // a man who is paired has said that he stays at home: the card and the bells say the same
  for (const [i] of REC.votes.entries()) {
    const n = recordedNight(REC, i);
    const said = new Set();
    while (n.view().phase === 'evening') { for (const p of n.view().people) { const m = p.moves.find((q) => q.k === 'pair' && q.can); if (!m || !n.move(p.id, m).ok) continue; const q = n.view().people.find((x) => x.id === p.id), yes = n.C.mem.find((x) => x.id === p.id).pushes.at(-1).agreed; if (yes) { pairs++; said.add(p.id); assert.equal(q.lean, 'In the corridor', q.said); } else assert.doesNotMatch(q.said, /yours|One a side/i); } n.night(); }
    if (n.view().phase === 'call') n.lastCall('no');
    for (const f of n.bells().faces) if (said.has(f.id)) assert.match(f.more, { away: /did what (he|she) said/, against: /^(Last night (he|she) told you something else\.)?$/, with: /Nobody had that/ }[f.how] || /^$/);
  }
  assert.ok(pairs > 1, String(pairs));
});

// ------------------------------------------------------------------------------------------------ the bells, before a browser
test('the bells: one tick for each block and no other, and no beat gives the final count before the last name', () => {
  for (const [i, x] of REC.votes.entries()) for (const how of ['side', 'away', 'against']) {
    const night = recordedNight(REC, i); night.declare(how);
    const b = playOut(x, night), list = beats(b), at = (k) => list.findIndex((q) => q.k === k);
    const ticks = list.filter((q) => (q.moments || []).some(([m]) => m === 'count-tick'));
    assert.equal(ticks.length, b.blocks.length); assert.ok(ticks.every((q) => q.k === 'block'));
    assert.deepEqual(list[0].moments, [['bells']]);
    const last = at('mine');
    assert.ok(last > at('you') && at('you') > at('wait') && at('wait') > at('face') && at('speaker') > last, 'the wait stands before the player’s own name, and his name is the last');
    // the numbers on the tally only grow, they end where the Speaker ends, and no text before the last name says them
    for (let k = 1; k < list.length; k++) assert.ok(list[k].yeas >= list[k - 1].yeas && list[k].nays >= list[k - 1].nays);
    assert.deepEqual([list[last].yeas, list[last].nays], [b.yeas, b.nays]);
    const final = new RegExp(`\\b${b.yeas}\\b.*\\b${b.nays}\\b|\\b${b.nays}\\b.*\\b${b.yeas}\\b`);
    if (how !== 'away') for (const q of list.slice(0, last)) assert.doesNotMatch(`${q.head} ${q.sub} ${q.note || ''}`, final);
    // the faces come in the order of how sure the player could be, and each is called before he answers
    assert.equal(list.filter((q) => q.k === 'call').length, b.faces.length);
    for (const [k, q] of list.entries()) if (q.k === 'face') { assert.equal(list[k - 1].k, 'call'); assert.equal(list[k - 1].who.id, q.who.id); assert.ok(!('vote' in list[k - 1])); }
    // two seconds of nothing when a government falls
    const fall = list.at(-1);
    assert.equal(fall.k === 'fall', b.falls);
    if (b.falls) { assert.ok(fall.ms >= 2000); assert.equal(`${fall.head}${fall.sub}${fall.note}`, ''); assert.deepEqual(fall.moments, [['government-falls', { own: b.won, won: b.won }]]); }
  }
});

test('a player without a seat has no vote to declare, and the wait stands before the last name of the card', () => {
  const night = decemberNight(REC, { youId: null }), v = night.view();
  assert.deepEqual(v.you.may, []); assert.equal(v.you.id, null);
  for (let i = 0; i < 3; i++) night.night();
  assert.notEqual(night.view().phase, 'call', 'nobody rings to buy a vote that is not there');
  const b = night.bells(), list = beats(b), k = list.map((q) => q.k);
  assert.ok(!k.includes('you') && !k.includes('mine')); assert.equal(k.filter((x) => x === 'wait').length, 1); assert.equal(list[k.indexOf('wait') + 1].who.id, b.faces.at(-1).id);
  const last = k.lastIndexOf('face'); for (const q of list.slice(0, last)) assert.ok(q.yeas + q.nays < b.yeas + b.nays || b.faces.at(-1).vote === 'away');
  assert.match(b.first.result, /^The government (stands|falls)/);
});

test('no line of the last names is heard twice in one vote', () => {
  for (const [i, x] of REC.votes.entries()) { const did = playOut(x, recordedNight(REC, i)).faces.map((f) => f.did); assert.equal(new Set(did).size, did.length, did.join(' | ')); }
});

// ------------------------------------------------------------------------------------------------ the page on its stand
async function stand({ width = 1280, height = width > 1000 ? 800 : 844, touch = false, reduced = true, query = '', clock = false } = {}) {
  const srv = await serve(0), browser = await chromium.launch(), problems = [];
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  // the type comes from another server: the page is whole without it
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('requestfailed', (r) => { if (!/net::ERR_ABORTED/.test(r.failure()?.errorText || '')) problems.push(`failed ${r.url()}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/api/')) problems.push(`${r.status()} ${r.url()}`); });
  if (clock) await page.clock.install();
  await page.goto(`${srv.url}tests/ui/stand/count.html${query}`);
  await page.waitForSelector('html[data-ready="count"]');
  const close = async () => { await browser.close(); await srv.close(); };
  return { page, problems, close, url: srv.url, focus: () => page.evaluate(() => { const e = document.activeElement; return e === document.body ? '' : e.dataset.fk || e.dataset.go || e.id || e.tagName; }), moments: () => page.evaluate(() => stand.seen.filter(([t]) => t === 'moment').map(([, n]) => n)) };
}
const PRESS = 'a[href], button, summary, input, [role="radio"]';
const small = (page) => page.evaluate((press) => [...document.querySelectorAll(press)].filter((e) => e.checkVisibility({ checkVisibilityCSS: true })).map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width < 43.9 || r.height < 43.9).map(([e, r]) => `${e.className} "${e.textContent.slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`), PRESS);
/** What holds for every state of the page. */
async function whole(t, what, width) {
  const { page } = t;
  assert.deepEqual(await small(page), [], `${what}: everything one can press is 44 px`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what}: nothing scrolls sideways`);
  const keys = await page.evaluate(() => [...document.querySelectorAll('.ct-paper, .ct-band, .ct-first')].filter((e) => e.checkVisibility()).map((e) => [e.className, [...e.querySelectorAll('.k-key')].filter((k) => k.checkVisibility()).length]));
  for (const [name, n] of keys) assert.ok(n <= 1, `${what}: ${name} has one raised key, not ${n}`);
  assert.equal(await page.locator('.k-act').count(), 0, `${what}: the red act belongs to the end of the turn`);
  const a = await audit(page, { bodyText: '.ct-said, .ct-beat-note' });
  assert.ok(a.checked > (what === 'the bells: fall' ? 0 : 3), `${what}: there is text`);
  assert.deepEqual(a.failures, [], `${what} at ${width}: contrast`);
}

for (const width of [1280, 390]) {
  test(`three evenings, the last call and the bells at ${width}: readable, 44 px, one raised key on a sheet`, { timeout: 240000 }, async () => {
    const t = await stand({ width, touch: width < 1000 }), { page } = t, phone = width < 1000;
    const press = async (s) => { await page.locator(s).first().click(); };
    const name = async (i) => { if (phone && await page.locator('.ct-slip').count()) await press('[data-do=shut]'); await page.locator('.ct-name[data-who]').nth(i).click(); };
    try {
      assert.match(await page.locator('.ct-line').textContent(), /^If nothing changes, the government falls, 136 to 135\.$/);
      const top = await page.locator('.ct-line').boundingBox(); assert.ok(top.y < 180, `the first line of the game stands high on the page (${top.y})`);
      if (phone) for (const s of ['.ct-line', '.ct-bar', '.ct-names li:nth-child(5)', '.ct-foot']) { const b = await page.locator(s).boundingBox(); assert.ok(b.y + b.height <= 845, `${s} is on the first screen`); }
      await whole(t, 'the first evening', width);
      // the first evening is what you find out: asking is the raised key, and the promises wait behind a line
      await name(0); assert.match(await page.locator('.ct-move.k-key').textContent(), /^Ask him/); assert.equal(await page.locator('.ct-move', { hasText: 'Promise' }).count(), 0);
      await whole(t, 'a name opened', width);
      await press('.ct-move.k-key'); assert.match(await page.locator('.ct-said').textContent(), /^“.+”$/); assert.match(await page.locator('.ct-facts').textContent(), /Wants.*What puts him off/);
      assert.match(await page.locator('.ct-row').first().textContent(), /Wants a day in Bellechasse/);
      assert.match(await page.locator('.ct-move.k-key').textContent(), /^Promise him a day/);
      assert.match(await page.locator('.ct-moves li').first().locator('p').textContent(), /Two hours\. (Should|Might) be enough\. You would owe it by 4 February 1980\. Keeping it takes ten hours\./);
      await press('.ct-more'); await whole(t, 'every move of a name', width);
      const rest = await page.evaluate(() => [[...document.querySelectorAll('.ct-worth')].map((e) => e.textContent), [...document.querySelectorAll('.is-rest p')].map((e) => e.textContent)]);
      assert.match(rest[0][0], /^Should be enough, two hours each\.$/); assert.equal(new Set(rest[0]).size, rest[0].length); assert.ok(rest[1].length >= 5 && rest[1].every((x) => !/enough|Two hours\./.test(x)), 'what the moves share is said once, above them');
      await press('.ct-move.k-key'); assert.match(await page.locator('.ct-iou').textContent(), /I owe Mr\. Paquette.*by 4 February 1980/);
      if (phone) await press('[data-do=shut]');
      const five = await page.locator('.ct-foot').textContent(); assert.match(five, /Two hours left tonight/);
      await press('[data-do=night]');
      // after the first evening the card prints large only the names that moved
      assert.match(await page.locator('.ct-kind').textContent(), /^The second evening/);
      assert.equal(await page.locator('.ct-row:not(.is-quiet)').count(), await page.locator('.ct-row s').count());
      assert.match(await page.locator('.ct-since').textContent(), /^Since last night /);
      await whole(t, 'the second evening', width);
      await press('[data-do=night]'); assert.match(await page.locator('.ct-bill').textContent(), /What it has cost.*out of your own evenings at home/);
      await whole(t, 'the last evening', width);
      const dark = await page.evaluate(() => getComputedStyle(document.querySelector('.ct-stage')).getPropertyValue('--night')); assert.equal(Number(dark), 2, 'the lamp is at its lowest');
      await press('[data-do=night]');
      if (await page.locator('.ct-call').count()) {
        await whole(t, 'the telephone', width); await press('[data-do=pick]'); await whole(t, 'the last call', width);
        assert.match(await page.locator('.ct-call').textContent(), /Gerald Kerr.*Your side would count one empty seat tomorrow, and it would be yours\./); await press('[data-do=refuse]');
      }
      // the player's own vote, on the last of the card
      await whole(t, 'the day of the vote', width);
      const before = await page.locator('.ct-need').textContent();
      await press('[data-how=away]'); assert.notEqual(await page.locator('.ct-need').textContent(), before); assert.match(await page.locator('.ct-own-cost').textContent(), /one empty seat/); await whole(t, 'away from your own vote', width);
      await press('[data-how=side]'); assert.equal(await page.locator('.ct-need').textContent(), before);
      await press('[data-do=house]');
      for (const s of ['pause', 'next', 'skip']) { const b = await page.locator(`[data-go=${s}]`).boundingBox(); assert.ok(b.y + b.height <= (phone ? 844 : 800) && b.x >= 0 && b.x + b.width <= width, `${s} is on the first screen`); }
      await press('[data-go=pause]');
      for (let i = 0, k = ''; i < 40; i++) {
        const now = await page.locator('.ct-house').getAttribute('data-k');
        if (now !== k) await whole(t, `the bells: ${now}`, width);
        k = now; if (now === 'end') break;
        await press('[data-go=next]'); if (await page.locator('[data-go=pause][aria-pressed=false]').count()) await press('[data-go=pause]');
      }
      const F = await page.evaluate(() => stand.night.bells().first), page3 = await page.locator('.ct-first').textContent();
      for (const line of [F.result, F.changed, ...F.owe, F.yourVote, F.nearest, F.odds].filter(Boolean)) assert.ok(page3.includes(line), line);
      await press('[data-go=done]'); assert.deepEqual(await page.evaluate(() => stand.done), F);
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}

test('a count worked from start to end by keyboard gives what the same moves give, and the focus is never lost', { timeout: 120000 }, async () => {
  const t = await stand({ width: 1280 }), { page } = t, key = async (k) => { await page.keyboard.press(k); assert.notEqual(await t.focus(), '', `after ${k} the focus is somewhere`); };
  try {
    await page.keyboard.press('ArrowDown'); assert.match(await t.focus(), /^n-/);
    await key('ArrowDown'); await key('ArrowUp'); await key('Enter');
    assert.equal(await t.focus(), 'm-0', 'opening a name goes to its first move');
    await key('1'); await key('1');                                              // ask, then promise what he wants
    await key('Escape'); assert.match(await t.focus(), /^n-/); await key('ArrowDown'); await key('Enter'); await key('1');
    await key('n'); assert.equal(await t.focus(), 'ct-line', 'a new evening is read from its first line');
    await key('ArrowDown'); await key('Enter'); await key('1'); await key('n'); await key('n');
    if (await page.locator('.ct-call').count()) { assert.equal(await t.focus(), 'ct-call-h'); await key('Tab'); await key('Enter'); await key('Tab'); await key('Enter'); }
    await page.locator('[data-how=side]').focus(); await key('ArrowRight'); assert.equal(await t.focus(), 'v-away'); await key('ArrowLeft'); assert.equal(await t.focus(), 'v-side');
    await page.locator('[data-do=house]').focus(); await key('Enter');
    assert.equal(await t.focus(), 'next');
    for (let i = 0; i < 40 && await page.locator('.ct-band').count(); i++) await key(i % 2 ? 'ArrowRight' : 'Enter');
    assert.equal(await t.focus(), 'ct-first-h');
    const { log, first, record } = await page.evaluate(() => ({ log: stand.night.log, first: stand.night.bells().first, record: stand.night.bells().record }));
    assert.ok(log.filter((e) => e[0] === 'm').length >= 4, JSON.stringify(log));
    const same = decemberNight(REC, { log }).bells();
    assert.deepEqual(JSON.parse(JSON.stringify([same.first, same.record])), [first, record]);
    await key('Tab'); assert.equal(await t.focus(), 'done');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

for (const reduced of [false, true]) {
  test(`the bells run by themselves, tick once a block and end in the three lines (${reduced ? 'motion reduced' : 'with motion'})`, { timeout: 120000 }, async () => {
    const t = await stand({ width: 390, touch: true, reduced, clock: true, query: '?to=house&salt=1' }), { page } = t;
    try {
      const b = await page.evaluate(() => JSON.parse(JSON.stringify(stand.night.view().phase)));
      assert.equal(b, 'bells');
      await page.locator('[data-do=house]').click();
      const seen = [], say = () => page.evaluate(() => [document.querySelector('.ct-house').dataset.k, document.querySelector('[data-y]')?.textContent, document.querySelector('[data-n]')?.textContent, document.querySelector('[data-out]')?.textContent || '']);
      let held = null;
      for (let s = 0; s < 240; s++) {
        const now = await say(); seen.push(now); if (now[0] === 'end') break;
        if (now[0] === 'block' && !held) { held = now; await page.locator('[data-go=pause]').click(); await page.clock.runFor(9000); assert.deepEqual(await say(), now, 'Pause holds the count'); await page.locator('[data-go=pause]').click(); }
        await page.clock.runFor(400);
      }
      assert.equal(seen.at(-1)[0], 'end', 'nobody had to press anything');
      const order = seen.map((x) => x[0]).filter((k, i, a) => k !== a[i - 1]);
      assert.deepEqual(order.slice(0, 3), ['ring', 'block', 'faces']); assert.deepEqual(order.slice(-6), ['wait', 'you', 'mine', 'speaker', 'fall', 'end']);
      const V = await page.evaluate(() => { const v = stand.night.bells(); return { y: v.yeas, n: v.nays, blocks: v.blocks.length }; });
      for (const [k, y, n] of seen.slice(0, seen.findIndex((x) => x[0] === 'mine'))) assert.ok(!(Number(y) === V.y && Number(n) === V.n), `${k}: the final count is not out before the last name`);
      const at = seen.filter((x) => x[0] === 'fall'); assert.ok(at.length >= 5 && at.every((x) => x[3] === ''), 'two seconds of nothing');
      const m = await t.moments();
      assert.equal(m.filter((x) => x === 'bells').length, 1); assert.equal(m.filter((x) => x === 'count-tick').length, V.blocks);
      assert.ok(m.indexOf('bells') < m.indexOf('count-tick') && m.lastIndexOf('count-tick') < m.indexOf('order') && m.indexOf('order') < m.indexOf('division-result') && m.indexOf('division-result') < m.indexOf('government-falls'), m.join(' '));
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}

// eight names, two of them without a photograph, long ridings, a tie: nothing in the band lies on anything else
for (const [width, height, q, what] of [[1280, 800, 'vote=13', 'eight'], [1152, 720, 'vote=13', 'eight'], [390, 844, 'vote=13', 'eight'], [390, 844, 'salt=1', 'six'], [844, 390, 'vote=13', 'eight']]) {
  test(`a vote with ${what} names keeps its words apart at ${width}x${height}`, { timeout: 120000 }, async () => {
    const t = await stand({ width, height, touch: width < 1000, query: `?to=house&${q}` }), { page } = t;
    try {
      await page.locator('[data-do=house]').click(); await page.locator('[data-go=pause]').click();
      for (let i = 0; i < 40 && await page.locator('.ct-band').count(); i++) {
        const bad = await page.evaluate(() => {
          const box = (e) => e.getBoundingClientRect(), seen = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })), band = box(document.querySelector('.ct-band')), out = [];
          const words = seen('.ct-beat :is(h2, p)').filter((e) => e.textContent).map((e) => { const r = document.createRange(); r.selectNodeContents(e); return [e.textContent.slice(0, 30), r.getBoundingClientRect()]; });
          const other = seen('.ct-laid li, .ct-keys button, .ct-tally').map((e) => [e.className || e.textContent.slice(0, 20), box(e)]);
          for (const [a, r] of words) { if (r.bottom > band.bottom || r.right > innerWidth) out.push(`${a} leaves the band`); for (const [b, q] of other) if (r.left < q.right - 1 && r.right > q.left + 1 && r.top < q.bottom - 3 && r.bottom > q.top + 3) out.push(`${a} lies on ${b}`); }
          const tags = seen('.ct-laid li > span:not(.ct-print)').filter((e) => box(e).width > 2).map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
          tags.forEach((r, i) => { if (i && r.left < tags[i - 1].right + 1) out.push('two names under the prints run together'); });
          return [document.querySelector('.ct-house').dataset.k, out];
        });
        assert.deepEqual(bad[1], [], bad[0]);
        await page.locator('[data-go=next]').click(); if (await page.locator('[data-go=pause][aria-pressed=false]').count()) await page.locator('[data-go=pause]').click();
      }
      assert.equal(await page.locator('.ct-first').count(), 1); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(await small(page), []); assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}

test('Skip goes to the three lines from the first moment, and what the House decided is still heard', { timeout: 60000 }, async () => {
  const t = await stand({ width: 390, touch: true, query: '?to=house&you=away&salt=2' }), { page } = t;
  try {
    await page.locator('[data-do=house]').click(); await page.locator('[data-go=skip]').click();
    assert.match(await page.locator('.ct-first').textContent(), /You were in the corridor\. Your side counted one empty seat, and it was yours\./);
    const m = await t.moments(); assert.equal(m.filter((x) => /^(division-result|government-falls)$/.test(x)).length, 1);
    assert.deepEqual(m.slice(m.indexOf('bells')), ['bells', 'count-tick', m.at(-1)], 'the bells stop when the vote is skipped: only a count stops them');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

// ------------------------------------------------------------------------------------------------ found when the batch was checked
test('the key for the night and the price of the player’s own vote are in the window, however long a name’s slip is', { timeout: 240000 }, async () => {
  const t = await stand({ width: 1280 }), { page } = t;
  try {
    for (const [width, height, q] of [[1280, 800, '?vote=0'], [1280, 800, '?vote=13'], [1920, 1080, ''], [1366, 657, '?vote=13']]) {
      await page.setViewportSize({ width, height }); await page.goto(`${t.url}tests/ui/stand/count.html${q}`); await page.waitForSelector('html[data-ready="count"]');
      for (let i = 0; i < 6 && await page.locator('[data-do=night]').count(); i++) {
        const b = await page.evaluate(() => { const box = (s) => document.querySelector(s)?.getBoundingClientRect(), f = box('.ct-foot'), over = [...document.querySelectorAll('.ct-card, .ct-slip, .ct-memo, .ct-iou, .ct-bill')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top; }).map((e) => e.className); return { foot: f.bottom, over }; });
        assert.ok(b.foot <= height, `${width}x${height}${q}, step ${i}: the key ends at ${Math.round(b.foot)}`); assert.deepEqual(b.over, [], 'and it lies on nothing');
        if (i % 2 === 0 && await page.locator('.ct-move.k-key').count()) await page.locator('.ct-move.k-key').click(); else await page.locator('[data-do=night]').click();
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 }); await page.goto(`${t.url}tests/ui/stand/count.html`); await page.waitForSelector('html[data-ready="count"]');
    await page.locator('[data-how=against]').click(); const c = await page.locator('.ct-own-cost').boundingBox(); assert.ok(c.y + c.height <= 800, `what it costs ends at ${Math.round(c.y + c.height)}`);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('a double click and a held key are one press: they spend nothing twice', { timeout: 120000 }, async () => {
  const t = await stand({ width: 1280 }), { page } = t, log = () => page.evaluate(() => stand.night.log.map((e) => e[0] + (e[2] || '')).join(' '));
  try {
    await page.locator('.ct-move.k-key').dblclick(); assert.equal(await log(), 'msound', 'the promise that took its place was not pressed');
    await page.waitForTimeout(450); await page.locator('[data-do=night]').dblclick(); assert.equal(await log(), 'msound n', 'one evening, not two');
    const hold = async (k) => { for (let i = 0; i < 12; i++) await page.keyboard.down(k); await page.keyboard.up(k); };
    await hold('1'); assert.equal((await log()).split(' ').length, 3, await log()); await page.locator('.ct-moves button').first().focus(); await hold('Enter'); assert.equal((await log()).split(' ').length, 4, await log());
    await hold('n'); assert.equal((await log()).split(' ').filter((x) => x === 'n').length, 2);
    await page.keyboard.press('n'); if (await page.locator('.ct-call').count()) { await page.locator('[data-do=pick]').click(); await page.locator('[data-do=refuse]').click(); }
    await page.locator('[data-do=house]').focus(); await hold('Enter'); assert.equal(await page.locator('.ct-house').getAttribute('data-k'), 'ring', 'and nobody runs through the names');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
  // two taps of a finger, at the same place
  const f = await stand({ width: 390, touch: true });
  try {
    const b = await f.page.locator('[data-do=night]').boundingBox(), tap = () => f.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await Promise.all([tap(), tap()]); // sent together: on a busy machine two awaited taps come more than 400 ms apart, and that is not a double tap
    assert.deepEqual(await f.page.evaluate(() => stand.night.log), [['n']], 'one evening, not two');
    await f.page.waitForTimeout(450); await f.page.locator('[data-do=night]').tap(); assert.equal(await f.page.evaluate(() => stand.night.log.length), 2, 'a second tap that is meant is heard');
  } finally { await f.close(); }
});

test('a player who has gone to another page has left the count: no key, no sound and no scene is held behind it', { timeout: 120000 }, async () => {
  const t = await stand({ width: 1280, reduced: false }), { page } = t;
  const elsewhere = () => page.evaluate(async () => { const { staged } = await import('/allpol/ui/kit/stage.js'); document.getElementById('ui-root').innerHTML = '<textarea></textarea>'; stand.seen.length = 0; document.querySelector('textarea').focus(); await null; return staged(); });
  try {
    assert.equal(await elsewhere(), false, 'the next page has its own light and sound');
    await page.keyboard.type('no, not 1 or 2'); assert.equal(await page.inputValue('textarea'), 'no, not 1 or 2'); assert.equal(await page.evaluate(() => stand.night.log.length), 0, 'no evening is gone');
    await page.goto(`${t.url}tests/ui/stand/count.html?to=house`); await page.waitForSelector('html[data-ready="count"]'); await page.locator('[data-do=house]').click(); await page.waitForSelector('.ct-house');
    assert.equal(await elsewhere(), false); await page.waitForTimeout(4500); assert.deepEqual(await t.moments(), [], 'the count does not go on out of sight');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('the card and the slip say what is so: fewer names, no names, only one thing left to try, a vote that has been taken', { timeout: 120000 }, async () => {
  const log = [['m', 'npc_jesse_flis', 'promise', 'seat'], ['m', 'npc_jesse_flis', 'argue', null], ['m', 'npc_jesse_flis', 'sound', null], ['n']];
  const t = await stand({ width: 1280, query: `?salt=4&log=${encodeURIComponent(JSON.stringify(log))}` }), { page } = t;
  try {
    await page.locator('[data-who=npc_jesse_flis]').click(); const slip = () => page.locator('.ct-slip').textContent();
    assert.match(await slip(), /More you could try \(1\)/); assert.doesNotMatch(await slip(), /There is nothing more to do/);
    await page.locator('.ct-more').click(); assert.match(await page.locator('.ct-moves .ct-move').textContent(), /^Press him at home$/, 'the line that promises more shows it');
    const cardOf = (n) => page.evaluate(async (n) => { const { workAt } = await import('/allpol/ui/screens/count.js'), { gameOf } = await import('/allpol/ui/december/rules/night.js'), { decemberNight } = await import('/allpol/tests/fixtures/game/count-open.mjs'); const five = stand.night.view().people.map((p) => p.id); await workAt(document.getElementById('ui-root'), { game: gameOf(decemberNight(stand.rec, { sheet: five.slice(0, n), reach: null })), id: 'x' }); return [...document.querySelectorAll('.ct-rest span')].map((e) => e.textContent).filter(Boolean); }, n);
    assert.equal((await cardOf(5))[0], 'Five names. Choose one.'); assert.equal((await cardOf(2))[0], 'Two names. Choose one.'); assert.equal((await cardOf(1))[0], 'One name');
    assert.deepEqual(await cardOf(0), ['Nobody is near enough to a change of mind to be worth a call.']); assert.equal(await page.locator('.ct-slip').count(), 0);
    // a page opened again after the bells tells the vote again, and asks for no vote that can no longer be given
    const rung = [['n'], ['n'], ['n'], ['c', 'no'], ['b']];
    await page.goto(`${t.url}tests/ui/stand/count.html?log=${encodeURIComponent(JSON.stringify(rung))}`); await page.waitForSelector('html[data-ready="count"]');
    assert.equal(await page.locator('.ct-house').count(), 1); assert.equal(await page.locator('.ct-vote').count(), 0);
    // paused, Next goes one step on and stays: a slow reader has his own time
    await page.locator('[data-go=pause]').click(); await page.locator('[data-go=next]').click();
    assert.equal(await page.locator('[data-go=pause]').getAttribute('aria-pressed'), 'true');
    // and the keys of the bells stay where the thumb is, on every beat
    const at = new Set(); for (let i = 0; i < 40 && await page.locator('.ct-band').count(); i++) { at.add(Math.round((await page.locator('[data-go=skip]').boundingBox()).y)); await page.locator('[data-go=next]').click(); }
    assert.equal(at.size, 1, `Skip stands at ${[...at].join(', ')}`);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});
