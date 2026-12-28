// The two December fortnights at #december (batch S4). First the prepared save and the rules that turn it into pages,
// without a browser; then both fortnights played to the end, by hand and by keyboard, on a desk and on a phone.
// Goes with ui/december/ (G9j).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { audit } from './_contrast.mjs';
import { namesOf, odds, refuse, LEAST } from '../../tools/bench/prepare.mjs';
import { load, newSlot, goodSlot, december, printed } from '../../ui/december/adapter.js';
import { DECEMBER_FACES } from '../../ui/december/faces.js';
import { openRecord, RECORD_MAX } from '../../ui/december/slot.js';

const J = (f) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
const D = await load(async (f) => J(`data/${f}`)), RAW = J('data/matters/december.json');
const T = { timeout: 240000 };
const strings = (x, out = []) => { if (typeof x === 'string') out.push(x); else if (x && typeof x === 'object') Object.values(x).forEach((y) => strings(y, out)); return out; };
const wordsIn = (x) => strings(x).join(' ').split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;

/** One game without a page. said, then: the answers of the two desks by person; moves[evening] = [k, kind]; own: the player's vote. */
function played({ luck = 1, said = {}, folder = null, moves = [], own = 'side', then = {}, second = null } = {}) {
  const slot = newSlot(luck), G = december(D, slot), g = G.game, out = { G, slot, g };
  if (folder) g.takeFolder(folder);
  for (const [w, how] of Object.entries(said)) g.answer(`ask:${w}`, how);
  out.first = g.desk(); g.endFortnight();
  const c = G.count();
  for (let v = c.count(), r = 0; v.phase === 'evening'; v = c.count(), r++) {
    for (const [k, kind] of moves[r] || []) for (const p of v.people) { const m = c.count().people.find((x) => x.id === p.id).moves.find((x) => x.k === k && x.can && (!kind || x.kind)); if (m) c.countMove(null, p.id, { k, kind: m.kind }); }
    c.countNight();
  }
  if (own !== 'side') c.declare(null, own);
  if (c.count().phase === 'call') c.lastCall(own === 'away' ? 'home' : 'no');
  out.bells = c.bells(); G.counted(); out.morning = G.morning(); G.next(); out.slips = G.slips();
  if (second) g.takeFolder(second);
  for (const [w, how] of Object.entries(then)) { const p = g.desk().six.find((x) => x.who === w); if (!p) continue; if (p.owed) g.settleWord(p.id, { yes: 'keep', word: 'later' }[how] || 'break'); else g.answer(p.id, how); }
  out.second = g.desk(); g.endFortnight(); out.last = G.morning();
  return out;
}
const did = (m, who) => m.did.find((d) => d.who === who);

// ------------------------------------------------------------------------------------------------ the prepared save
test('the prepared save is Monday 3 December 1979, one vote short, and every name of the words has a place in it', () => {
  const s = D.save, known = new Set([...(J('data/npcs-core.json').npcs || J('data/npcs-core.json')), ...(J('data/npcs-mps.json').npcs || J('data/npcs-mps.json').mps || J('data/npcs-mps.json'))].map((x) => x.name));
  assert.equal(s.date, '1979-12-03'); assert.equal(new Date(`${s.polling}T00:00Z`).getUTCDay(), 1, 'an election is on a Monday');
  assert.equal(played().first.notice.line, 'If nothing changes, the government falls, 136 to 135.');
  const names = new Set([...s.names.there, ...s.names.putIn, ...Object.values(s.house.who).map((w) => w.name)]);
  for (const p of [...Object.values(RAW.cast), RAW.rival, ...Object.values(RAW.aides), RAW.kerr, ...Object.values(RAW.members), ...Object.values(RAW.ours)]) assert.ok(names.has(p.name), `${p.name} has no place in the save`);
  // whoever wavers, plots or is bought is nobody real
  for (const n of names) assert.ok(!known.has(n), `${n} sat in the House`);
  for (const id of s.house.deck) assert.ok(s.house.inv.includes(id) && Object.values(RAW.members).some((m) => m.name === s.house.who[id].name), `${id} on the card has words`);
  assert.deepEqual(namesOf({ generated: { a: { name: 'Evelyn Burry' } }, player: {} }, RAW).there, ['Evelyn Burry']);
});

test('the names on the whip’s card are always five who have words of their own', () => {
  const own = new Set(D.save.house.deck.map((id) => D.save.house.who[id].name));
  for (let luck = 0; luck < 150; luck++) {
    const G = december(D, newSlot(luck)); G.game.answer('ask:macisaac', 'yes'); G.game.endFortnight();
    const five = G.count().count().people.map((p) => p.name);
    assert.equal(new Set(five).size, 5); for (const n of five) assert.ok(own.has(n), `${n}, luck ${luck}`);
  }
});

test('forty draws of the silent player and forty of the careful one agree with what the save was measured at', T, () => {
  const was = D.save.odds, now = odds(D.save, { draws: 40, from: 2000 });
  assert.equal(was.draws, 200);
  for (const k of ['silent', 'careful']) assert.ok(Math.abs(now[k] - was[k]) <= 10, `${k}: ${now[k]} here, ${was[k]} there`);
  assert.ok(was.careful - was.silent >= LEAST); assert.equal(refuse(was), '');
  assert.match(refuse({ silent: 40, careful: 40 + LEAST - 1 }), /refused/, 'a save where care hardly helps is not used');
});

test('the faces: one print each, and it fits the name', () => {
  const lib = J('assets/portraits/index.json').portraits, ids = Object.values(DECEMBER_FACES).flat(), woman = new Set(Object.values(RAW.cast).filter((c) => c.sex === 'f').map((c) => c.name));
  for (const a of Object.values(RAW.aides)) if (a.sex === 'f') woman.add(a.name);
  assert.equal(new Set(ids).size, ids.length);
  for (const [name, list] of Object.entries(DECEMBER_FACES)) for (const id of [].concat(list)) {
    assert.ok(lib[id]?.files, `${name}: ${id} is in the library`);
    if (lib[id].presents && [...Object.values(RAW.cast), ...Object.values(RAW.aides)].some((c) => c.name === name)) assert.equal(lib[id].presents, woman.has(name) ? 'woman' : 'man', `${name}: ${id}`);
  }
});

// ------------------------------------------------------------------------------------------------ the rules
test('one night can be given once: the second yes on it is the one he does not come to, and the card says so first', () => {
  const G = december(D, newSlot(3)), g = G.game, of = (w) => g.desk().six.find((p) => p.who === w);
  assert.equal(of('ernst').over, null);
  g.answer('ask:burry', 'yes');
  assert.match(of('ernst').over, /Evelyn has your Wednesday 12 December\. Say yes here too, and it is Mr\. Ernst you do not come to/);
  g.answer('ask:ernst', 'yes');
  const o = played({ luck: 3, said: { burry: 'yes', ernst: 'yes' } });
  assert.ok(did(o.morning, 'ernst').line !== did(played({ luck: 3, said: { ernst: 'yes' } }).morning, 'ernst').line, 'and the morning says that you were not there');
  assert.match(o.second.six.find((p) => p.who === 'ernst')?.why || o.slips.join(' '), /did not come|Ernst/);
});

test('one word in a fortnight; it comes back on the next desk, and with no answer it is broken', () => {
  const o = played({ luck: 5, said: { zinck: 'word' }, then: {} }), G = december(D, newSlot(5));
  G.game.answer('ask:zinck', 'word');
  G.game.answer('ask:burry', 'word');
  assert.deepEqual(G.game.desk().six.filter((p) => p.answered === 'word').map((p) => p.who), ['zinck'], 'one word is out, and it is the first one');
  const owed = o.second.six.find((p) => p.who === 'zinck');
  assert.ok(owed?.owed, 'he is on the second desk, and the desk says that he holds your word');
  const kept = played({ luck: 5, said: { zinck: 'word' }, then: { zinck: 'yes' } }), later = played({ luck: 5, said: { zinck: 'word' }, then: { zinck: 'word' } });
  assert.equal(new Set([o, kept, later].map((x) => did(x.last, 'zinck').line)).size, 3, 'kept, put off and broken are three mornings');
});

test('a folder is a whole fortnight: 224 hours, six answers, and a morning that says what the rest of them did', () => {
  for (const f of ['petersen', 'chan']) {
    const o = played({ luck: 8, folder: f, moves: [[['sound']]], second: f });
    for (const d of [o.first, o.second]) { assert.ok(d.six.every((p) => p.answered), f); assert.ok(d.diary.planned <= 224 && d.diary.planned >= 190, `${f}: ${d.diary.planned} hours`); }
    assert.notEqual(o.morning.rest, played({ luck: 8, moves: [[['sound']]] }).morning.rest, 'what was pencilled for the days after the vote still happened');
    assert.ok(o.last.bet.line && o.morning.bet.of);
  }
});

test('the fortnight of the vote has the count in its middle, and the diary stays', () => {
  const slot = newSlot(9), G = december(D, slot), g = G.game;
  g.answer('ask:macisaac', 'yes'); g.answer('ask:zinck', 'yes');
  const planned = g.desk().diary.planned;
  g.endFortnight(); assert.equal(slot.at, 'count'); assert.equal(slot.half, 0);
  const c = G.count(), v = c.count(); assert.equal(v.rounds, 3); c.countMove(null, v.people[0].id, { k: 'sound' }); c.countNight(); c.countNight(); c.countNight();
  // whoever comes back stands where he left off: the slot alone gives the same evening, the same words and the same House
  const back = december(D, JSON.parse(JSON.stringify(slot)));
  assert.deepEqual(back.count().count(), G.count().count());
  assert.equal(back.game.desk().diary.planned, planned);
  G.count().lastCall?.('no'); G.count().bells(); G.counted(); assert.equal(slot.at, 'morning');
  assert.ok(did(G.morning(), 'zinck').line, 'the Saturday that was given to Terry happened');
  assert.ok(goodSlot(slot)); for (const bad of [null, {}, { ...slot, half: 3 }, { ...slot, desks: [] }, { ...slot, at: 'moon' }]) assert.equal(goodSlot(bad), false);
});

test('the number on the whip’s card never moves without a word about it: after a question, overnight, and before the bells', () => {
  const by = (v) => { const m = v.line.match(/(stands|falls)(?: by (\w+))?/); return v.line.includes('tie') ? 0 : (m[1] === 'stands' ? 1 : -1) * (v.line.match(/(\d+) to (\d+)/) ? Number(v.line.match(/(\d+) to (\d+)/)[1]) - Number(v.line.match(/(\d+) to (\d+)/)[2]) : ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].indexOf(m[2])); };
  let asked = 0, nights = 0, last = 0;
  for (let luck = 0; luck < 120; luck++) {
    const G = december(D, newSlot(luck)); G.game.answer('ask:macisaac', 'yes'); G.game.endFortnight(); const c = G.count(); let v = c.count();
    for (let r = 0; r < 3; r++) {
      const who = v.people.find((p) => p.moves.some((m) => m.k === 'sound' && m.can));
      if (who) {
        const a = by(v), x = c.countMove(null, who.id, { k: 'sound' }), b = by(v = c.count()), told = /^It is as you were told/.test(x.line);
        if (told && a !== b) { asked++; assert.match(x.line, b > a ? /The count is \w+ better\.$/ : /The count is \w+ worse\.$/, `luck ${luck}`); }
        if (told && a === b) assert.doesNotMatch(x.line, /The count is/);
      }
      const a = by(v); c.countNight(); v = c.count(); const b = by(v), said = v.heard.join(' ');
      if (a !== b) { nights++; if (r === 2) last++; assert.match(said, b > a ? /The count is \w+ better\./ : /The count is \w+ worse\./, `luck ${luck}, evening ${r + 1}: ${a} to ${b}`); } else assert.doesNotMatch(said, /The count is/);
    }
  }
  assert.ok(asked && nights && last, `${asked} questions, ${nights} nights, ${last} of them the last`);
});

test('no line about home stands twice on a desk, and none of the first desk comes back on the second', () => {
  const home = (d) => d.six.filter((p) => p.pays.who === 'Home').map((p) => p.pays.line);
  for (let i = 0; i < 80; i++) {
    const how = ['no', 'yes', 'leave'][i % 3], o = played({ luck: i, said: { burry: how, ernst: 'no' }, then: { parsons: 'no', burry: how, crowell: 'no' } });
    const one = home(o.first), two = home(o.second); assert.equal(new Set([...one, ...two]).size, one.length + two.length, `game ${i}: ${[...one, ...two].join(' / ')}`);
  }
});

test('whoever stands up against his own side, or is not in his chair, reads that first in the morning', () => {
  const seen = new Set();
  for (const [own, line] of [['against', /^You stood up with the other side/], ['away', /chair was empty/]]) for (let luck = 1; luck <= 30; luck++) {
    const m = played({ luck, own, said: { macisaac: 'yes', burry: 'yes' }, moves: [[['sound']], [['argue']], [['promise', 1]]] }).morning;
    assert.match(m.story, line, `${own}, luck ${luck}`); assert.ok(m.first.yourVote); seen.add(m.story);
  }
  assert.equal(seen.size, 4, 'and it says whether the government is still there');
});

test('a word that is given a taken day is broken, and the morning says who had the day', () => {
  let n = 0;
  for (let luck = 1; luck < 40 && !n; luck++) {
    const o = played({ luck, said: { burry: 'word' }, then: { parsons: 'yes', burry: 'yes' } }), p = o.second.six.find((x) => x.who === 'burry');
    if (p?.answered !== 'keep' || !/Friday/.test(p.day) || !/twice/.test(o.second.diary.over || '')) continue;
    n++; assert.equal(did(o.last, 'burry').because, 'Mrs. Parsons had your Friday.');
  }
  assert.ok(n, 'the two Fridays meet in one game or another');
});

test('a no and a silence are two different things to the man who comes back', () => {
  // two places are free in the second fortnight when the government stands: with Evelyn answered, these two take them
  const back = (how) => { for (let luck = 1; luck < 60; luck++) { const o = played({ luck, said: { burry: 'yes', ernst: how, zinck: how, macisaac: 'yes' }, moves: [[['sound']], [['argue']], [['promise', 1]]] }); if (/stands/.test(o.morning.first.result)) return o.second.six; } return []; };
  const no = back('no'), left = back('leave'), says = (six, who) => six.find((p) => p.who === who)?.says;
  for (const who of ['ernst', 'zinck']) { assert.ok(says(no, who) && says(left, who), `${who} comes back`); assert.notEqual(says(no, who), says(left, who), `${who} says the same after a no and after nothing`); }
});

test('two hundred games: nothing is left blank, the count and the morning say one thing, and the reading is short', T, () => {
  const HOW = ['yes', 'word', 'no', 'leave', null], KINDS = [['sound'], ['argue'], ['promise', 1]], lost = new Set(), stories = new Set();
  let n = 7; const pick = (a) => { n = (Math.imul(n, 1103515245) + 12345) >>> 0; return a[(n >>> 16) % a.length]; };
  const answers = (who) => { let word = false; const o = {}; for (const w of who) { let h = pick(HOW); if (h === 'word' && word) h = 'no'; if (h === 'word') word = true; if (h) o[w] = h; } return o; };
  for (let i = 0; i < 200; i++) {
    const o = played({ luck: i * 31 + 5, said: answers(['burry', 'ernst', 'zinck', 'macisaac']), then: answers(['parsons', 'burry', 'ernst', 'zinck', 'vail', 'dykeman', 'crowell']), folder: pick([null, null, 'petersen', 'chan']), second: pick([null, null, 'petersen', 'chan']), moves: [[pick(KINDS)], [pick(KINDS)], [pick(KINDS)]], own: pick(['side', 'side', 'side', 'away', 'against']) });
    for (const s of strings([o.first, o.morning, o.second, o.last, o.slips, o.bells.first])) assert.doesNotMatch(s, /undefined|null|NaN|[{}]|\[object|\.\.| {2}| ,|"|\w'\w/, `game ${i}: ${s}`);
    // one voice for the numbers: the page under the bells and the morning say the same count, the larger side first
    const [, a, b] = o.bells.first.result.match(/(\d+) to (\d+)/).map(Number); assert.ok(a >= b); assert.ok(o.morning.first.result.includes(`${a} to ${b}`), `game ${i}`); assert.ok(o.morning.news.line.includes(`${a} to ${b}`));
    if (/did not change one vote/.test(o.bells.first.changed)) assert.doesNotMatch(o.morning.first.without, /moved/, `game ${i}`);
    for (const [m, d] of [[o.morning, o.first], [o.last, o.second]]) {
      assert.equal(m.did.length + (m.loss?.who ? 1 : 0), d.six.length, 'nobody is forgotten in the morning');
      // the page prints five; if there is a sixth, he is the one whose cards the first line has counted already
      for (const x of m.did.slice(5)) assert.equal(x.who, 'parsons', `game ${i}: what ${x.who} did is never told`);
      if (m.loss) { lost.add(m.loss.label); assert.ok(m.loss.line && m.back?.line, 'a loss has a way back'); }
      stories.add(m.story);
    }
    assert.ok(wordsIn(o.morning) < 320 && wordsIn(o.last) < 320, `game ${i}`);
  }
  assert.equal(lost.size, 4, [...lost].join(', ')); assert.ok(stories.size >= 14, `${stories.size} stories`);
});

test('the words are set as a printer sets them, and the record holds its length', () => {
  assert.deepEqual(printed({ says: ['How do you spell "resign"? I\'d ask.'], line: 'It begins "Dear Member".' }), { says: ['How do you spell ‘resign’? I’d ask.'], line: 'It begins “Dear Member”.' });
  let t = 0; const r = openRecord({ now: () => (t += 1000) });
  for (let i = 0; i < RECORD_MAX + 20; i++) r.add('press', String(i));
  assert.equal(r.lines.length, RECORD_MAX); assert.equal(r.lines.at(-1)[2], String(RECORD_MAX + 19)); assert.match(r.lines[0][0], /^1970-01-01T/);
});

// ------------------------------------------------------------------------------------------------ in the browser
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

/** The page at #december, with a player's own saved things in the browser before it. */
async function at({ width = 1280, height = width > 1000 ? 800 : 844, reduced = true, luck = 1, address = '#december', slot = null } = {}) {
  const srv = await serve(0), browser = await chromium.launch(), phone = width < 600;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, reducedMotion: reduced ? 'reduce' : 'no-preference', acceptDownloads: true }), page = await context.newPage();
  const problems = [], asked = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/404|fonts\.g/.test(m.text() + (m.location().url || ''))) problems.push(`console: ${m.text()}`); });
  page.on('response', (r) => { if (r.url().startsWith(srv.url) && !r.url().includes('/api/') && r.status() >= 400) problems.push(`${r.url()} answered ${r.status()}`); });
  page.on('requestfailed', (r) => { if (r.url().startsWith(srv.url) && !/\.(mp3|m4a|ogg)/.test(r.url())) problems.push(`${r.url()} failed: ${r.failure()?.errorText}`); });   // a piece of music that is put away before it is whole is not a fault
  page.on('request', (r) => asked.push({ url: r.url(), method: r.method() }));
  await context.addInitScript(({ first }) => {
    if (!location.protocol.startsWith('http')) return;
    globalThis.__allpolStrict = true; globalThis.said = [];
    for (const t of ['scene', 'moment']) document.addEventListener(`allpol:${t}`, (e) => said.push(`${t} ${e.detail?.name} ${e.detail?.phase || ''}`.trim()), true);
    if (first && !localStorage.getItem('allpol.december')) localStorage.setItem('allpol.december', first);
  }, { first: JSON.stringify(slot || newSlot(luck)) });
  const open = async (a = address) => { await page.goto(`${srv.url}${a}`); await page.waitForSelector(a === '#december' ? '.dk-who, .dk-am, .ct' : '.ui-title'); await page.evaluate(() => document.fonts.ready); };
  /** The words on the page that a player sees. */
  const words = () => page.evaluate(() => {
    let n = 0; const w = document.createTreeWalker(document.querySelector('.dk-over') || document.querySelector('#ui-main') || document.body, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) if (/\S/.test(t.nodeValue) && !t.parentElement.closest('style, script, .sb-sr, [hidden]') && t.parentElement.checkVisibility()) n += t.nodeValue.trim().split(/\s+/).filter((x) => /[\p{L}\d]/u.test(x)).length;
    return n;
  });
  /** What holds on every page: a finger hits every key, nothing past the side, nothing to type in, and the focus somewhere. */
  const sound = async (where) => {
    const r = await page.evaluate(() => ({
      small: [...document.querySelectorAll('#ui-root button, #ui-root a[href]')].filter((e) => e.checkVisibility({ checkVisibilityCSS: true }) && !e.closest('[inert]')).map((e) => [e, e.getBoundingClientRect(), parseFloat(getComputedStyle(e, '::after').height) || 0]).filter(([e, b, after]) => Math.max(e.offsetHeight, after) < 43.5 || e.offsetWidth < 43.5).map(([e, b]) => `${e.textContent.trim().slice(0, 24)} ${Math.round(b.width)}x${Math.round(b.height)}`),
      wide: document.documentElement.scrollWidth - innerWidth, typed: document.querySelectorAll('#ui-root input, #ui-root textarea, #ui-root [contenteditable]').length, focus: document.activeElement?.isConnected && document.activeElement !== document.body,
      text: document.body.innerText,
    }));
    assert.deepEqual(r.small, [], `${where}: every key is 44 px`); assert.ok(r.wide <= 0, `${where}: nothing past the side (${r.wide})`); assert.equal(r.typed, 0, `${where}: nothing to type in`); if (where !== 'the first desk') assert.ok(r.focus, `${where}: the focus is on something`);
    assert.doesNotMatch(r.text, /\b(test|prototype|demo|sample|offline|online)\b|\bAI\b/i, `${where}: it says nothing about what it is`);
  };
  const read = async (where) => { const a = await audit(page); assert.deepEqual(a.failures, [], `${where}: every word can be read`); };
  return { srv, browser, context, page, problems, asked, open, words, sound, read, close: async () => { await browser.close(); await srv.close(); } };
}
/** A player's own game, sworn in and saved, and his settings. */
const GAME = '?gm=desk&seed=31#title', world = (page) => page.waitForFunction(() => !!globalThis.__ALLPOL__?.world, null, { timeout: 30000 });
async function begin(page) {
  await world(page);
  await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; location.hash = '#new/full/5'; });
  await page.click('[data-action="take-oath"]'); await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 20000 });
  await page.waitForTimeout(600); await page.evaluate(() => localStorage.setItem('allpol.mine', 'as it was'));
}
const mine = (page) => page.evaluate(async () => {
  const own = Object.fromEntries(Object.entries(localStorage).filter(([k]) => !k.startsWith('allpol.december') && k !== 'allpol.audio.heard.v1').sort());   // the gramophone knows which pieces it has played, here as everywhere
  const list = (await indexedDB.databases()).map((d) => d.name).sort(), kept = {};
  for (const name of list) {
    const db = await new Promise((ok, no) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    for (const s of [...db.objectStoreNames]) { const st = db.transaction(s).objectStore(s), get = (q) => new Promise((ok) => { q.onsuccess = () => ok(q.result); }); kept[`${name}/${s}/${db.version}`] = [await get(st.getAllKeys()), await get(st.getAll())]; }
    db.close();
  }
  return JSON.stringify([own, kept], (k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? [...new Uint8Array(v.buffer || v)] : v));
});

/** Both fortnights from the page itself, with a mouse or a finger. each(where) is called on every page. */
async function byHand(t, { first = [], calls = 2, own = null, second = [], take = false, each = async () => {} }) {
  const { page } = t, tap = async (s) => { const el = page.locator(`${s}:visible`).first(); await el.scrollIntoViewIfNeeded(); await (t.touch ? el.tap() : el.click()); };
  const desk = async (list, where) => {
    await page.waitForSelector('.dk-who'); await each(where);
    for (const [what, how] of list) {
      if (what === 'folder') { await tap(`[data-focus-key="dk-f-${how}"]`); await page.waitForSelector('.dk-over'); await each(`${where}, a folder`); await tap('[data-dk="take"]'); await page.waitForTimeout(80); await page.keyboard.press('Escape'); continue; }
      if (!await page.locator(`[data-focus-key="dk-p-ask:${what}"]`).count()) continue;
      await tap(`[data-focus-key="dk-p-ask:${what}"]`); await page.waitForSelector('.dk-answer'); await each(`${where}, ${what}'s card`); await tap(`.dk-answer[data-how="${how}"]`); await page.waitForFunction(() => !document.querySelector('.dk-over'));
    }
    await each(`${where}, answered`); await tap('[data-dk="end"]'); await page.waitForTimeout(120);
    if (await page.locator('[data-dk="end-now"]').count()) { await each(`${where}, the end`); await tap('[data-dk="end-now"]'); }
  };
  await desk(first, 'the first desk');
  await page.waitForSelector('.ct'); await each('the evening');
  for (let r = 0; r < 3 && await page.locator('[data-do="night"]').count(); r++) {
    if (r < calls) { if (t.touch) await tap('.ct-name[data-who]'); await tap('.ct-move:not([disabled])'); await each(`evening ${r + 1}, after a call`); if (await page.locator('[data-do="shut"]:visible').count()) await tap('[data-do="shut"]'); }
    await tap('[data-do="night"]'); await page.waitForTimeout(120);
  }
  if (await page.locator('[data-do="pick"]').count()) { await each('the telephone'); await tap('[data-do="pick"]'); await each('the last call'); await tap(take ? '[data-do="take"]' : '[data-do="refuse"]'); }
  if (own) await tap(`[data-do="vote"][data-how="${own}"]`);
  await each('the last of the card'); await tap('[data-do="house"]'); await page.waitForSelector('.ct-house'); await each('the chamber'); await tap('[data-go="skip"]'); await page.waitForSelector('[data-go="done"]'); await each('the count'); await tap('[data-go="done"]');
  await page.waitForSelector('.dk-am'); await each('the first morning'); await tap('[data-dk="desk"]');
  await desk(second, 'the second desk');
  await page.waitForSelector('.dk-am'); await each('the last morning');
}

for (const [width, plan] of [
  [1280, { luck: 1, first: [['macisaac', 'yes'], ['burry', 'yes'], ['zinck', 'word'], ['ernst', 'no']], second: [['parsons', 'yes'], ['zinck', 'keep'], ['crowell', 'no'], ['burry', 'leave']] }],
  [390, { luck: 4, first: [['folder', 'petersen']], calls: 3, own: 'away', second: [['parsons', 'leave'], ['ernst', 'leave'], ['burry', 'yes']] }],
]) {
  test(`both fortnights to the end by hand at ${width}: every page is sound, short and readable, and the player's own games are not touched`, T, async (c) => {
    const t = await at({ width, luck: plan.luck }); t.touch = width < 600;
    try {
      // a player who has a game: the title page has opened the saves once
      await t.open(GAME); assert.doesNotMatch(await t.page.locator('#ui-root').innerHTML(), /december/i, 'nothing on the title page points here');
      await begin(t.page);
      const before = await mine(t.page), seen = {}; assert.match(before, /Peg Hollis/, 'there is a saved game');
      await t.page.goto('about:blank'); await t.open();
      await byHand(t, { ...plan, each: async (where) => {
        await t.sound(where); seen[where] = await t.words();
        if (/^(the first desk|the evening|the last of the card|the count|the first morning|the second desk|the last morning)$|card$|folder$/.test(where)) await t.read(where);
      } });
      const vote = seen['the first desk'] + seen['the evening'] + seen['the last of the card'] + seen['the count'] + seen['the first morning'], other = seen['the second desk'] + seen['the last morning'];
      const cards = (w) => Object.entries(seen).filter(([k]) => k.startsWith(w) && /card$|folder$/.test(k)).reduce((a, [, n]) => a + n, 0);
      c.diagnostic(`${width}: the fortnight of the vote ${vote} words and ${cards('the first desk')} on what he opened; the other ${other} and ${cards('the second desk')}`);
      assert.ok(vote + cards('the first desk') <= 1500, `the fortnight of the vote reads ${vote} words and ${cards('the first desk')} on the cards`);
      assert.ok(other + cards('the second desk') <= 1000, `the other one reads ${other} words and ${cards('the second desk')} on the cards`);
      assert.ok(await mine(t.page) === before, 'the player’s own games and settings are the same, byte for byte');
      assert.deepEqual(t.problems, []);
    } finally { await t.close(); }
  });
}

test('both fortnights to the end by keyboard, with the focus never lost, and the record knows what was pressed', T, async () => {
  const t = await at({ luck: 11 }), { page } = t, key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(70); } };
  const on = async (where) => assert.ok(await page.evaluate(() => document.activeElement && document.activeElement !== document.body && document.activeElement.isConnected), `${where}: the focus`);
  try {
    await t.open(); await key('Tab'); await on('the desk');
    await key('1'); await page.waitForSelector('.dk-answer'); await on('a card'); await key('1'); await on('after an answer');
    await key('2', '3', '3', '4', '4', '2'); await on('the desk, answered');
    assert.equal(await page.locator('.dk-who.is-answered').count(), 4);
    await key('d'); await page.waitForSelector('.dk-over--diary'); await key('Escape'); await on('the diary put down');
    await key('e'); await page.waitForTimeout(150); if (await page.locator('[data-dk="end-now"]').count()) { await on('the end'); await page.locator('[data-dk="end-now"]').focus(); await key('Enter'); }
    await page.waitForSelector('.ct'); await on('the count');
    if (await page.locator('[data-do="night"]').count()) { await key('1'); await on('after a call'); await key('n', 'n', 'n'); }
    if (await page.locator('[data-do="pick"]').count()) { await page.locator('[data-do="pick"]').focus(); await key('Enter'); await on('the call'); await page.locator('[data-do="refuse"]').focus(); await key('Enter'); }
    await on('the last of the card'); await page.locator('[data-do="house"]').focus(); await key('Enter'); await page.waitForSelector('.ct-house'); await on('the chamber');
    await key('Escape'); await page.waitForSelector('[data-go="done"]'); await on('the result'); await key('Tab', 'Enter');
    await page.waitForSelector('.dk-am'); await on('the morning'); await key('Tab');
    await page.locator('[data-dk="desk"]').focus(); await key('Enter'); await page.waitForSelector('.dk-who'); await on('the second desk');
    await key('1', '1', '2', '4', 'e'); await page.waitForTimeout(150); if (await page.locator('[data-dk="end-now"]').count()) { await page.locator('[data-dk="end-now"]').focus(); await key('Enter'); }
    await page.waitForSelector('.dk-am'); await on('the last morning');
    const lines = await page.evaluate(() => JSON.parse(localStorage.getItem('allpol.december.record')).lines);
    assert.ok(lines.every((l) => /^\d{4}-\d\d-\d\dT/.test(l[0]))); assert.ok(lines.some((l) => l[1] === 'key' && l[2] === '1') && lines.some((l) => l[1] === 'answer'), JSON.stringify(lines.slice(0, 8)));
    // begin again: a new Monday, and nothing pencilled in
    await page.locator('[data-dk="desk"]').focus(); await key('Enter'); await page.waitForSelector('.dk-who');
    assert.equal(await page.locator('.dk-who.is-answered').count(), 0); assert.match(await page.locator('.dk-notice').innerText(), /136 to 135/);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('whoever comes back stands where he left off, on every page', T, async () => {
  const t = await at({ luck: 21 }), { page } = t;
  const back = async () => { await page.reload(); await page.waitForSelector('.dk-who, .dk-am, .ct, .ct-house'); await page.waitForTimeout(150); };
  const text = () => page.evaluate(() => document.querySelector('#ui-main').innerText.replace(/\s+/g, ' '));
  const same = async (where) => { const was = await text(); await back(); assert.equal(await text(), was, where); };
  try {
    await t.open();
    await page.locator('[data-focus-key="dk-p-ask:macisaac"]').click(); await page.locator('.dk-answer[data-how="yes"]').click(); await page.waitForTimeout(100); await same('the desk');
    await page.locator('[data-dk="end"]').click(); await page.waitForTimeout(100); if (await page.locator('[data-dk="end-now"]').count()) await page.locator('[data-dk="end-now"]').click();
    await page.waitForSelector('.ct-name'); await page.locator('.ct-move:not([disabled])').first().click(); await page.waitForTimeout(100);
    const line = () => page.locator('.ct-card').innerText(); const card = await line(); await back(); assert.equal(await line(), card, 'the evening');
    for (let i = 0; i < 3; i++) { await page.keyboard.press('n'); await page.waitForTimeout(100); }
    await same('the last call'); if (await page.locator('[data-do="pick"]').count()) { await page.locator('[data-do="pick"]').click(); await page.locator('[data-do="refuse"]').click(); }
    await page.locator('[data-do="house"]').click(); await page.waitForSelector('.ct-house'); await back(); assert.ok(await page.locator('.ct-house').count(), 'the bells had rung: he is in the chamber');
    await page.locator('[data-go="skip"]').click(); const said = await page.locator('.ct-house').innerText(); await page.locator('[data-go="done"]').click(); await page.waitForSelector('.dk-am');
    assert.match(said, new RegExp((await text()).match(/\d+ to \d+/)[0]), 'and the House decides what it decided');
    await same('the morning'); await page.locator('[data-dk="desk"]').click(); await page.waitForSelector('.dk-who'); await same('the second desk');
    await page.locator('[data-dk="end"]').click(); await page.waitForTimeout(100); if (await page.locator('[data-dk="end-now"]').count()) await page.locator('[data-dk="end-now"]').click(); await page.waitForSelector('.dk-am'); await same('the last morning');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('it opens by itself: no engine, no save, no sound before a gesture, and few things to fetch', T, async () => {
  const t = await at({ luck: 1 }), { page, asked } = t;
  try {
    await t.open(); await page.waitForLoadState('networkidle');
    const own = asked.map((r) => r.url).filter((u) => u.startsWith(t.srv.url)).map((u) => u.slice(t.srv.url.length).split('?')[0]);
    assert.ok(own.filter((u) => u.startsWith('engine/')).length <= 5 && !own.some((u) => /^engine\/(api|state|turn|data|save|views)\.js$/.test(u)), 'the engine stays where it is'); assert.deepEqual(own.filter((u) => /^(ui\/app|ui\/core)\.js$|^assets\/audio\/.*\.(mp3|m4a|ogg)$|^ui\/audio\//.test(u)), []);
    // the first tap brings the sound, and nothing of the old game with it
    const n = asked.length; await page.mouse.click(1100, 200); await page.waitForTimeout(1200); await page.waitForLoadState('networkidle');
    const then = asked.slice(n).map((r) => r.url).filter((u) => u.startsWith(t.srv.url)).map((u) => u.slice(t.srv.url.length).split('?')[0]);
    assert.ok(then.includes('ui/audio/index.js'), 'the sound'); assert.deepEqual(then.filter((u) => /^(engine|ui\/(core|app|bridge|kit|forum|screens))/.test(u)), []);
    assert.ok(own.length <= 125, `${own.length} requests`); assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name)), [], 'no save was opened');
    // the record is a file of the player's own, and nothing of it is sent
    await page.locator('[data-dk="drawer"]:visible').first().click(); assert.match(await page.locator('.dk-over').innerText(), /kept in this browser, and nothing is sent/);
    await t.sound('the drawer');
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-dk="save-record"]').click()]);
    assert.equal(file.suggestedFilename(), 'allpol-december.json');
    const kept = JSON.parse(readFileSync(await file.path(), 'utf8')); assert.ok(kept.lines.some((l) => l[1] === 'drawer'));
    assert.deepEqual(asked.filter((r) => r.method !== 'GET'), []); assert.deepEqual([...new Set(asked.map((r) => new URL(r.url).host).filter((h) => h && h !== new URL(t.srv.url).host && !/fonts\.(googleapis|gstatic)\.com$/.test(h)))], []);
    // the title page is one press away, and the rest of the game comes with it
    await page.locator('[data-dk="title"]').click(); await page.waitForSelector('.ui-title'); assert.equal(await page.locator('.dk').count(), 0);
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('from the open game and back: the old pages work as they did, and the hour is the same by both ways in', T, async () => {
  const t = await at({ luck: 1, address: GAME, reduced: false }), { page } = t;
  const look = () => page.evaluate(() => { const d = document.documentElement.dataset; return [d.theme, d.look, d.phase, d.season].join(' '); });
  try {
    await t.open(); await world(page);
    const title = await page.locator('.ui-title').innerText(), was = await look();
    await page.evaluate(() => { said.length = 0; location.hash = '#december'; }); await page.waitForSelector('.dk-who'); await page.waitForTimeout(300);
    assert.equal(await look(), 'day poster morning winter');
    await page.keyboard.press('Shift'); await page.keyboard.press('x');   // any key, and he is in the chair
    await page.waitForTimeout(300); await page.keyboard.press('a'); await page.waitForSelector('[data-dk="take"]'); await page.locator('[data-dk="take"]').click(); await page.waitForTimeout(700); await page.keyboard.press('Escape');
    assert.equal(await look(), 'night night dusk winter', 'a full diary is a late afternoon');
    await page.keyboard.press('e'); await page.waitForTimeout(400); if (await page.locator('[data-dk="end-now"]').count()) await page.locator('[data-dk="end-now"]').click();
    await page.waitForSelector('.ct-name'); assert.equal(await look(), 'night night night winter');
    for (let i = 0; i < 3; i++) { await page.keyboard.press('n'); await page.waitForTimeout(1300); }
    if (await page.locator('[data-do="pick"]').count()) { await page.locator('[data-do="pick"]').click(); await page.locator('[data-do="refuse"]').click(); }
    await page.locator('[data-do="house"]').click(); await page.waitForSelector('.ct-house'); await page.locator('[data-go="skip"]').click(); await page.locator('[data-go="done"]').click(); await page.waitForSelector('.dk-am'); await page.waitForTimeout(300);
    assert.equal(await look(), 'day poster morning winter', 'first light');
    const said = await page.evaluate(() => globalThis.said), scenes = said.filter((s) => s.startsWith('scene')).filter((s, i, a) => s !== a[i - 1]);
    assert.deepEqual(scenes, ['scene office morning', 'scene office dusk', 'scene office night', 'scene division night', 'scene review morning']);
    for (const m of ['open-sheet', 'plan-set', 'turn-commit', 'page-turn', 'bells', 'count-tick']) assert.ok(said.some((s) => s.startsWith(`moment ${m}`)), `${m} was heard`);
    await page.evaluate(() => { location.hash = '#title'; }); await page.waitForSelector('.ui-title'); await page.waitForTimeout(400);
    assert.equal(await page.locator('.ui-title').innerText(), title); assert.equal(await look(), was); assert.equal(await page.locator('.dk, .ct').count(), 0);
    await page.evaluate(() => { location.hash = '#december'; }); await page.waitForSelector('.dk-am'); await page.goBack(); await page.waitForSelector('.ui-title');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('a slot that leads nowhere is Monday again, and never an empty page', T, async () => {
  const odd = { ...newSlot(3), half: 1, at: 'desk', log: [['m', 'nobody', { k: 'moon' }]] }, t = await at({ slot: odd });
  try {
    await t.open(); assert.match(await t.page.locator('.dk-notice').innerText(), /136 to 135/);
    const lines = await t.page.evaluate(() => JSON.parse(localStorage.getItem('allpol.december.record')).lines); assert.ok(lines.some((l) => l[1] === 'error'), 'and the record says so');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});

test('four stand two and two on a phone, the diary knows whose the evenings are, nothing old is read out, and the last page says it is the last', T, async () => {
  const t = await at({ width: 390, luck: 0 }), { page } = t;
  const end = async () => { await page.locator('[data-dk="end"]').click(); await page.waitForTimeout(150); if (await page.locator('[data-dk="end-now"]').count()) await page.locator('[data-dk="end-now"]').click(); };
  try {
    await t.open();
    const at4 = await page.locator('.dk-who').evaluateAll((a) => a.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y / 40)]; }));
    assert.equal(at4.length, 4); assert.equal(new Set(at4.map((p) => p[0])).size, 2); assert.equal(at4[0][1], at4[1][1]); assert.equal(at4[2][1], at4[3][1]); assert.ok(at4[2][1] > at4[0][1]);
    assert.match(await page.locator('.dk-diary').innerText(), /None is spoken for\./);
    await page.locator('[data-focus-key="dk-p-ask:macisaac"]').click(); await page.locator('.dk-answer[data-how="yes"]').click(); await page.waitForTimeout(150);
    assert.match(await page.locator('.dk-diary').innerText(), /Only the evenings\s+are\s+spoken\s+for\./);
    await end(); await page.waitForSelector('.ct-name'); await page.locator('.ct-name').first().click(); await page.locator('.ct-move:visible:not([disabled])').first().click(); await page.waitForTimeout(150);
    const live = () => page.locator('.ct [data-live], .ct-view [data-live], [data-live]').first().textContent(); assert.match(await live(), /\w/, 'the answer is read out');
    for (let i = 0; i < 3; i++) { await page.locator('[data-do="shut"]:visible').first().click({ timeout: 500 }).catch(() => {}); await page.locator('[data-do="night"]').click(); await page.waitForTimeout(150); assert.equal((await live()).trim(), '', `evening ${i + 1} is over`); }
    if (await page.locator('[data-do="pick"]').count()) { await page.locator('[data-do="pick"]').click(); await page.locator('[data-do="refuse"]').click(); }
    await page.locator('[data-do="house"]').click(); await page.locator('[data-go="skip"]').click(); await page.locator('[data-go="done"]').click(); await page.waitForSelector('.dk-am');
    assert.equal(await page.locator('.dk-am-end').count(), 0, 'the first morning is not the last'); await page.locator('[data-dk="desk"]').click(); await page.waitForSelector('.dk-who'); await end(); await page.waitForSelector('.dk-am');
    assert.equal(await page.locator('.dk-am-end').innerText(), 'The two fortnights end here. What you did is kept until you begin again.');
    assert.deepEqual(t.problems, []);
  } finally { await t.close(); }
});
