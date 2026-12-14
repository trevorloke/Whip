// The forum is a conversation (owner feedback 7 Dec: posts answer each other and the player, by name): each turn
// three to five topics, each a thread of posters in order, every post after the first answering the one before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld } from './_helpers.js';
import { forumSlots, situation } from '../../engine/copydesk.js';

const sur = (n) => String(n || '').split(' ').slice(-1)[0];

test('over fourteen turns at least half the talk threads run to three posts, each answering a named earlier poster', async () => {
  const g = await game({ seed: 21 });
  const w = await getWorld();
  const threads = [];
  for (let t = 0; t < 14; t++) {
    if (t % 3 === 0) { const id = g.newDocument('press_release'); await g.submitDocument(id, { text: 'Peterborough families are paying fourteen per cent on their mortgages this fall. The government promised relief in May and has delivered a study. I am calling on the Minister of Finance to bring the mortgage credit forward to January.' }); }
    const wk = g.week;
    await g.endWeek();
    const by = new Map();
    for (const x of g.state.press.forum[wk] || []) { const k = `${x.board}|${x.thread || x.topic}`; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
    threads.push(...by.values());
    g.nextWeek();
  }
  assert.ok(threads.length >= 14 * 3, `three or more threads a turn (${threads.length})`);
  const answered = (posts) => posts.length >= 3 && posts.slice(1).every((x, j) => {
    const earlier = posts.slice(0, j + 1).map((y) => w.npcs[y.npcId]?.name).filter(Boolean);
    return x.prevNpcId && earlier.includes(w.npcs[x.prevNpcId]?.name) && earlier.some((n) => x.text.includes(sur(n)));
  });
  const good = threads.filter(answered);
  assert.ok(good.length * 2 >= threads.length, `${good.length} of ${threads.length} threads are conversations`);
  // nobody posts twice in a thread, and nobody answers himself
  for (const posts of threads) { const ids = posts.map((x) => x.npcId); assert.equal(new Set(ids).size, ids.length); assert.ok(posts.every((x) => x.prevNpcId !== x.npcId)); }
});

test('each board has its own mix: caucus is the player\'s party, the lobbies cross the floor, the scrums are reporters and a minister', async () => {
  const g = await game({ seed: 4 });
  const w = await getWorld();
  const s = g.state;
  let seen = { caucus: 0, lobbies: 0, scrums: 0 };
  for (let t = 0; t < 4; t++) {
    const slots = forumSlots(s, w, { S: situation(s, w), stories: [{ title: 'Inflation and interest rates', issueId: 'inflation_rates' }, { title: 'The Atlantic fishery', issueId: 'fisheries' }, { title: 'Petro-Canada', issueId: 'petro_can' }] });
    assert.ok(slots.length <= 36 && slots.length >= 9);
    for (const sl of slots) {
      const party = w.npcs[sl.npc_id]?.party;
      if (sl.board === 'caucus') { seen.caucus++; assert.equal(party, s.player.party, 'caucus: own party only'); }
      if (sl.board === 'scrums') { seen.scrums++; assert.ok(sl.minister ? party === s.government.party : w.npcs[sl.npc_id]?.kind === 'reporter', 'scrums: reporters and a minister'); }
    }
    const lob = slots.filter((x) => x.board === 'lobbies');
    if (lob.length) { seen.lobbies++; assert.ok(new Set(lob.map((x) => w.npcs[x.npc_id]?.party)).size >= 2, 'lobbies: cross-party'); }
    await g.endWeek(); g.nextWeek();
  }
  assert.ok(seen.caucus && seen.scrums && seen.lobbies, JSON.stringify(seen));
});
