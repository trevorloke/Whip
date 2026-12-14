// Reference and dead boards (owner feedback 7 Dec): the Library's calendar is this game's (no dissolution unless this
// game had one, prose dates, no confidence tags), nothing waits for "a later milestone", the bookshop is gone, and no
// index description says its label twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from '../engine/_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import { BOARDS, boardDesc, boardName, boardPlain, threadsOf } from '../../ui/forum/boards.js';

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
