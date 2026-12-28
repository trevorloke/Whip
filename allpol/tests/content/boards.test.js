// Reference and dead boards (owner feedback 7 Dec): the Library's calendar is this game's (no dissolution unless this
// game had one, prose dates, no confidence tags), nothing waits for "a later milestone", the bookshop is gone, and no
// index description says its label twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asPosition, getWorld, playTo } from '../engine/_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import { BOARDS, boardDesc, boardName, boardPlain, findThread, threadsOf } from '../../ui/forum/boards.js';
import { viewAirport } from '../../engine/airport.js';

async function start(seed = 4) {
  const world = await getWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  return g;
}
const sents = (t) => String(t).split(/(?<=[.!?])\s+/).map((x) => x.trim().toLowerCase()).filter(Boolean);

test('the calendar is this game\'s; no later milestone; no bookshop; no index description repeats its label', async () => {
  const g = await start();
  const lib = threadsOf('library');
  const cal = lib.find((t) => t.id === 'lib-calendar');
  const text = JSON.stringify(cal.posts.map((p) => p.body));
  assert.doesNotMatch(text, /1979-12-14|dissol/i, 'no dissolution in a game that has had none');
  assert.doesNotMatch(text, /\[(firm|est|likely|\?)\]|\d{4}-\d{2}-\d{2}/, 'prose dates, no confidence tags');
  assert.match(text, /Throne Speech/);
  assert.match(text, /Sitting weeks to come/);
  assert.ok(!BOARDS.bookshop, 'the bookshop is gone');
  for (const id of Object.keys(BOARDS)) {
    const b = BOARDS[id];
    const desc = boardDesc(id);
    assert.doesNotMatch(`${desc} ${b.desc || ''} ${(() => { try { return b.lock?.({ p: g.state.player, s: g.state }) || ''; } catch { return ''; } })()}`, /later milestone/i, id);
    const ss = sents(desc);
    assert.equal(new Set(ss).size, ss.length, `${id}: a sentence twice: ${desc}`);
    const label = boardName(id).toLowerCase(), plain = (boardPlain(id) || '').toLowerCase();
    for (const x of ss.slice(1)) {
      assert.ok(x.replace(/[.!?]$/, '') !== label.replace(/^the /, '') && x.replace(/[.!?]$/, '') !== label, `${id}: repeats its label: ${desc}`);
      assert.ok(!plain || !x.startsWith(plain.split(':')[0]), `${id}: repeats its plain label: ${desc}`);
    }
  }
  // the convention floor and the riding have their own labels
  assert.equal(boardName('convention'), 'The convention floor');
  assert.match(boardName('riding'), /constituency office|campaign office/);
});

test('a game that dissolved Parliament says so on the calendar', async () => {
  const g = await start(5);
  g.state.log.push({ week: g.state.week, type: 'election_called', cause: 'defeat', week_due: g.state.week + 9 });
  g.state.flags.campaign = true;
  touch();
  const cal = threadsOf('library').find((t) => t.id === 'lib-calendar');
  const text = JSON.stringify(cal.posts.map((p) => p.body));
  assert.match(text, /Parliament was dissolved/);
  assert.match(text, /does not sit while the campaign is on/);
});

test('a thread belongs to one board, and its address opens that thread', async () => {
  // the Business Council's statements once carried the addresses of the House Leader's Thursday statements
  for (const position of ['business', 'mp', 'mayor']) {
    const g = await asPosition(position);
    S.game = g; S.world = g.world;
    await playTo(g, 20);   // the House sits
    touch();
    const home = new Map();
    for (const id of Object.keys(BOARDS)) for (const t of threadsOf(id)) {
      assert.ok(!home.has(t.id), `${position}: ${t.id} is on ${home.get(t.id)} and on ${id}`);
      home.set(t.id, id);
      assert.equal(findThread(t.id)?.title, t.title, `${position}: ${t.id} of ${id} opens another thread`);
    }
    assert.ok(home.size > 150, `${position}: ${home.size} threads`);
    assert.ok(threadsOf('business').length, `${position}: the House has its business`);
  }
});

test('no sentence on a board or in the newscast ends twice, and an average has its own article', async () => {
  const g = await start(7);
  await g.endWeek();
  const f = g.state.press.feed[g.state.week];
  f.pages[0].lead.headline = 'LAYOFFS!'; f.pages[1].lead.headline = 'Who is minding the store?';
  Object.assign(f.tv.items[0], { headline: 'Who will buy Petro-Canada?', text: 'The cabinet is divided.' });
  touch();
  const said = (list) => list.flatMap((t) => (t.posts || []).flatMap((x) => [x.body ?? x.paras ?? []].flat())).join('\n');
  const text = `${said(threadsOf('editorials'))}\n${said(threadsOf('broadcast'))}`;
  for (const line of ['LAYOFFS!', 'Who is minding the store?', 'Who will buy Petro-Canada? The cabinet is divided.']) assert.ok(text.includes(line), line);
  // whoever is arriving at Uplands: a Westminster member's letters end on a stop of their own
  let arrivals = '';
  for (let wk = 1; wk <= 40; wk++) arrivals += `\n${said(viewAirport({ ...g.state, week: wk }, g.world).threads.filter((t) => t.arrivals))}`;
  assert.match(arrivals, /Sir Julian Fairweather, M\.P\. They/);
  assert.doesNotMatch(`${text}\n${arrivals}`, /[!?]\.|(?<!\.)\.\.(?!\.)/);
  // a figure the members argue with: every one that can come up has the right article
  const seen = new Set(), from = g.state.week;
  for (let wk = from; wk < from + 24; wk++) {
    g.state.week = wk; touch();
    for (const m of said(threadsOf('caucus_committees')).matchAll(/With (an? [a-z]+)/g)) seen.add(m[1]);
  }
  assert.ok(seen.has('an average'), [...seen].join(' | '));
  assert.ok(![...seen].some((x) => /^a [aeio]/.test(x)), [...seen].join(' | '));
});

test('an answer to the player\'s post is dated after the post, on the board as in the player\'s own thread', async () => {
  const world = await getWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed: 7, gmMode: 'desk', store: memoryStore() });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  const s = g.state, id = `pt-party_forum-${s.week}-x`, text = 'The canal earns its keep. If the Lift Lock closes for a season, every marina from here to Kirkfield loses its summer.';
  s.ui = { v: 1, posts: { [id]: [{ id: 'p1', author: s.player.id, week: s.week, day: 2, time: '20:00', kind: 'post', body: [text], board: 'party_forum', threadTitle: 'The Lift Lock and the canal', addressed: [] }] }, threads: { [id]: { id, board: 'party_forum', title: 'The Lift Lock and the canal', starter: s.player.id, week: s.week, tags: [] } }, read: {}, drafts: {}, gm: [], seen: {}, groups: {} };
  await g.endWeek(); touch();
  const when = (x) => { const [, d, m, h, min] = String(x.at).match(/^\w+ (\d+) (\w+), (\d+):(\d+)$/); return Date.parse(`${m} ${d}, 1979 ${h}:${min} UTC`); };
  const answers = Object.values(g.state.press.forum).flat().filter((x) => x.playerPost), list = threadsOf('party_forum');
  assert.ok(answers.length >= 2, 'somebody answered');
  const mine = list.find((t) => t.id === id), own = new Map((mine.allPosts || mine.posts).map((x) => [[x.body].flat().join(' '), x]));
  const wrote = when(own.get(text));
  let n = 0;
  for (const t of list.filter((x) => /-talk\d+-/.test(x.id))) for (const x of t.posts) {
    const said = [x.body].flat().join(' ');
    if (!answers.some((y) => y.text === said)) continue;
    n++;
    assert.ok(when(x) > wrote, `${x.at}: ${said.slice(0, 60)}`);
    if (own.has(said)) assert.equal(x.at, own.get(said).at, 'one answer has one date');
  }
  assert.ok(n >= 2, 'the board has the answers');
});
