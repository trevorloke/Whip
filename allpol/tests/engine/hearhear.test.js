// "Hear, hear!" works like a like (owner feedback 7 Dec): it toggles, lifts the author's regard for the player,
// lends a little to the side the post speaks for, and cannot be farmed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { regard } from '../../engine/npc.js';

const mpOf = (g, party, skip = []) => Object.values(g.world.npcs).find((n) => n.ridingId && n.party === party && !skip.includes(n.id)).id;

test('a hear, hear for a colleague lifts their regard and the caucus a little; it toggles off cleanly', async () => {
  const g = await game({ seed: 5 });
  const a = mpOf(g, 'PC');
  const caucus0 = g.state.player.meters.caucus;
  const r = g.hearHear({ postId: 'p1', authorId: a, threadId: 't1' });
  assert.equal(r.ok, true); assert.equal(r.on, true); assert.equal(r.side, 'own'); assert.ok(r.regard > 0);
  assert.ok(g.state.player.meters.caucus > caucus0, 'caucus up a little');
  assert.equal(g.state.pendingRegard.filter((q) => q.id === a).length, 1);
  assert.equal(g.hearHear({ postId: 'p1', authorId: a }).regard, r.regard, 'a second click on the same post adds nothing');
  assert.equal(g.state.pendingRegard.filter((q) => q.id === a).length, 1);
  const off = g.hearHear({ postId: 'p1', authorId: a, on: false });
  assert.equal(off.on, false);
  assert.equal(g.state.pendingRegard.filter((q) => q.id === a).length, 0);
  assert.ok(Math.abs(g.state.player.meters.caucus - caucus0) < 1e-9, 'caucus back where it was');
  assert.equal(g.state.player.hears.p1, undefined);
});

test('the regard arrives at the end of the week; farming is capped; the whip notices applause for the other side', async () => {
  const g = await game({ seed: 5 });
  const a = mpOf(g, 'PC'), lib = mpOf(g, 'LIB');
  const before = regard(g.state, g.world, a);
  for (let i = 0; i < 6; i++) g.hearHear({ postId: `p${i}`, authorId: a });
  assert.equal(g.state.pendingRegard.filter((q) => q.id === a).length, 2, 'two per author per week count');
  assert.equal(Object.values(g.state.player.hears).filter((h) => h.side === 'own').length, 3, 'three a week lend weight');
  const whip0 = g.state.player.meters.whip;
  const r = g.hearHear({ postId: 'x1', authorId: lib });
  assert.equal(r.side, 'other'); assert.ok(r.regard > 0.5);
  assert.ok(g.state.player.meters.whip < whip0, 'the whip saw it');
  assert.equal(g.hearHear({ postId: 'x2', authorId: null }).regard, 0, 'an office or the Chair has no regard to give');
  await g.endWeek();
  assert.ok(regard(g.state, g.world, a) > before, 'the colleague thinks better of the player');
});
