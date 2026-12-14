// Batch 8: a home room for each position. 'Your legislature', the 'Council chamber', 'The union hall', 'The
// boardroom', 'The firm', the 'War room' and the 'National office' are each shown to their own position only, and
// their threads are written from that position's running files and what the player did with them. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import { BOARDS, buildThreads, indexView } from '../../ui/forum/boards.js';
import { HOME_ROOMS } from '../../ui/forum/homerooms.js';

const text = (ts) => ts.flatMap((t) => [t.title, ...(t.posts || []).map((p) => (Array.isArray(p.body) ? p.body.join(' ') : String(p.body || '')))]).join('\n');
let world;
async function start(position, extra = {}) {
  world ||= await loadWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), position, ...(position === 'mp' ? {} : { ridingId: null, ridingDeferred: true }), ...(position === 'media' ? { outlet: 'O-globe' } : {}), ...extra }, { seed: 5, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  return g;
}
const ROOMS = Object.keys(HOME_ROOMS);
const WORDS = { legislature: /order paper|Question Period/, council: /by-law|council/i, unionhall: /Local \d+/, boardroom: /board|tables sold/i, firm: /retainer|file/i, warroom: /Question Period books|rates your work/, natoffice: /members signed|Nominations/ };

test('each position sees its own room, and no other position\'s', async () => {
  for (const position of ['mp', 'senator', 'media', 'candidate', ...Object.values(HOME_ROOMS)]) {
    const g = await start(position);
    const shown = new Set(indexView().flatMap((c) => c.boards.map((b) => b.id)));
    for (const id of ROOMS) {
      const mine = HOME_ROOMS[id] === position;
      assert.equal(shown.has(id), mine, `${position}: ${id} ${mine ? 'shown' : 'hidden'}`);
      assert.equal(BOARDS[id].lock({ s: g.state, p: g.state.player }) === null, mine, `${position}: ${id} ${mine ? 'open' : 'locked'}`);
    }
  }
});

test('the rooms are written from the position\'s own files and work, and read cleanly', async () => {
  for (const [id, position] of Object.entries(HOME_ROOMS)) {
    const g = await start(position, position === 'union' ? { life: { job: 'auto' } } : {});
    // a little of the position's own work, so the room has the player's doings in it
    const w = g.office().work.find((x) => x.available !== false && x.options?.length);
    if (w) assert.equal(g.doWork(w.id, { option: w.options[0].id }).ok, true, `${position}: ${w.id}`);
    await g.endWeek(); g.nextWeek(); touch();
    const ts = buildThreads(id);
    assert.ok(ts.length >= 1, `${id}: has threads`);
    const t = text(ts);
    assert.doesNotMatch(t, /undefined|NaN|\[object|null\b|\{[a-z]+\}/, `${id}: clean text\n${t}`);
    assert.match(t, WORDS[id], `${id}: the position's own business`);
    assert.ok(ts.every((x) => x.title && (x.posts || []).length >= 1), `${id}: every thread has posts`);
    if (w && position !== 'lobbyist') assert.ok(ts.some((x) => x.tags?.includes('Your work')), `${id}: the player's own work is in the room`);
  }
});
