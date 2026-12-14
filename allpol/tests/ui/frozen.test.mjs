// Past weeks are frozen (owner feedback 7 Dec: history stays put): a week's threads are kept in the save once the
// week has passed and shown from there, still read; rolling rooms whose words change show as new. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import { BOARDS, threadsOf, freezeWeek } from '../../ui/forum/boards.js';
import { markThreadRead, isUnread, threadHash, ui } from '../../ui/forum/store.js';

const all = () => Object.keys(BOARDS).filter((b) => !BOARDS[b].href).flatMap((b) => threadsOf(b));
const words = (t) => JSON.stringify([t.title, ...(t.posts || []).map((p) => [p.author?.name || '', p.body])]);

test('everything read, a turn ends: past threads are unchanged and still read; changed rolling rooms show as new', async () => {
  const world = await loadWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed: 8, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  for (let i = 0; i < 3; i++) { freezeWeek(); await g.endWeek(); g.nextWeek(); touch(); }
  for (const t of all()) markThreadRead(t);
  touch();
  const before = new Map(all().filter((t) => t.week < g.state.week && t.frozen).map((t) => [t.id, words(t)]));
  assert.ok(before.size >= 5, `past weeks are kept (${before.size})`);
  assert.ok(all().every((t) => !isUnread(t)), 'all read');
  // the game moves on: a change of government, a new week
  freezeWeek(); await g.endWeek(); g.nextWeek();
  const s = g.state;
  const lib = Object.values(world.npcs).find((n) => n.party === 'LIB' && n.ridingId && n.id !== 'npc_pierre_trudeau');
  s.parties.LIB.leaderId = lib.id; s.government = { ...s.government, party: 'LIB', pm: lib.id, since: s.date };
  touch();
  const after = new Map(all().map((t) => [t.id, t]));
  let same = 0;
  for (const [id, w] of before) {
    const t = after.get(id);
    if (!t) continue;   // aged off its board's list
    assert.equal(words(t), w, `${id} is as it was`);
    assert.ok(!isUnread(t), `${id} is still read`);
    same++;
  }
  assert.ok(same >= 3, `past threads still listed and unchanged (${same})`);
  // a rolling room rebuilt with new words is new again, at the same length
  const rolling = [...after.values()].filter((t) => !t.frozen && t.week < s.week);
  assert.ok(rolling.some((t) => isUnread(t)), 'a changed rolling room shows as new');
  // the store is bounded: summaries after eight weeks, nothing after twenty-six
  const F = ui().frozen;
  for (const f of Object.values(F)) f.week -= 30;
  freezeWeek();
  assert.equal(Object.keys(ui().frozen).filter((k) => ui().frozen[k].week < s.week - 26).length, 0);
  void threadHash;
});
