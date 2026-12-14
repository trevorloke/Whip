// "Hear, hear!" and "Shame!" as real acts (owner feedback 7 Dec): the room's applause comes from where it stands, is
// kept with a frozen week and lifts a thread up its board; "Shame!" costs the author's regard. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { regard } from '../../engine/npc.js';
import { S, touch } from '../../ui/core.js';
import { BOARDS, threadsOf, freezeWeek } from '../../ui/forum/boards.js';
import { npcHears } from '../../ui/forum/people.js';

async function start(seed = 5) {
  const world = await loadWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  return { g, world };
}

test('"Shame!" costs the author\'s regard, and the Gallery or the whip notices', async () => {
  const { g, world } = await start(5);
  const lib = Object.values(world.npcs).filter((n) => n.party === 'LIB' && n.ridingId).slice(-3);
  const pc = Object.values(world.npcs).find((n) => n.party === 'PC' && n.ridingId && n.id !== g.state.player.id);
  const before = Object.fromEntries([...lib, pc].map((n) => [n.id, regard(g.state, world, n.id)]));
  const r = g.shame({ postId: 'floor-1~a', authorId: lib[0].id, threadId: 'floor-1', on: true });
  assert.ok(r.ok && r.on && r.regard < 0, 'the heckle costs regard');
  assert.equal(r.side, 'other');
  const own = g.shame({ postId: 'cau-w1~b', authorId: pc.id, threadId: 'cau-w1', on: true });
  assert.equal(own.side, 'own', 'heckling your own side is the whip\'s business');
  // toggling off takes it back
  g.shame({ postId: 'x~c', authorId: lib[1].id, on: true });
  g.shame({ postId: 'x~c', authorId: lib[1].id, on: false });
  assert.ok(!(g.state.pendingRegard || []).some((q) => (q.tags || []).includes('shame:x~c')), 'withdrawn');
  const wrap = await g.endWeek();
  const s = g.state;
  assert.ok(regard(s, world, lib[0].id) < before[lib[0].id], 'the other side\'s member thinks less of the player');
  assert.ok(regard(s, world, pc.id) < before[pc.id], 'so does the colleague');
  const led = JSON.stringify(wrap.ledger || s.ledger);
  assert.match(led, /heckler|Heckled/i, 'the effect is in the ledger');
});

test('applause comes from stance: a party applauds its own, a frozen week keeps its count, a loud thread rises', async () => {
  const { g, world } = await start(9);
  const pm = Object.values(world.npcs).find((n) => n.id === g.state.government?.pm) || Object.values(world.npcs).find((n) => n.party === 'PC' && n.ridingId);
  const ndp = Object.values(world.npcs).find((n) => n.party === 'NDP' && n.ridingId);
  const t = { id: 'floor-x', board: 'commons', title: 'Debate' };
  const big = npcHears({ author: { id: pm.id, name: pm.name, party: pm.party }, body: 'A word.' }, t);
  const small = npcHears({ author: { id: ndp.id, name: ndp.name, party: ndp.party }, body: 'A word.' }, t);
  assert.ok(big.hear > small.hear, `the government benches are louder (${big.hear} vs ${small.hear})`);
  assert.ok(big.heckle > 0, 'and the other side heckles in the House');
  assert.equal(npcHears({ author: { kind: 'player', name: 'Me' }, body: 'x' }, t).hear, 0);
  for (let i = 0; i < 2; i++) { freezeWeek(); await g.endWeek(); g.nextWeek(); touch(); }
  // in every board, threads of the same week are ordered loudest first (in tens of hear-hears), and some differ
  let differ = 0;
  for (const b of Object.keys(BOARDS).filter((x) => !BOARDS[x].href)) {
    const ts = threadsOf(b).filter((x) => !x.sticky);
    for (let i = 1; i < ts.length; i++) {
      const a = ts[i - 1], c = ts[i];
      if (a.lastWeek !== c.lastWeek) continue;
      assert.ok(Math.floor(a.hears / 10) >= Math.floor(c.hears / 10), `${b}: ${a.id} (${a.hears}) above ${c.id} (${c.hears})`);
      if (Math.floor(a.hears / 10) > Math.floor(c.hears / 10)) differ++;
    }
  }
  assert.ok(differ > 0, 'a well-applauded thread sits above a quiet one in the same week');
  // a past week's applause is kept with the frozen thread
  const past = Object.keys(BOARDS).filter((x) => !BOARDS[x].href).flatMap((b) => threadsOf(b)).find((x) => x.frozen && x.allPosts.some((p) => p.hears > 0));
  assert.ok(past, 'a frozen thread with applause');
  const kept = past.allPosts.map((p) => p.hears);
  touch();
  const again = threadsOf(past.board).find((x) => x.id === past.id);
  assert.deepEqual(again.allPosts.map((p) => p.hears), kept);
});
