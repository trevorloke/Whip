// Regional figures come from that week's regional poll (owner feedback 7 Dec: the world matches the game's state):
// the wrap keeps each week's regional numbers, and a past week's regional caucus quotes them. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import { threadsOf } from '../../ui/forum/boards.js';

test('a past week\'s regional caucus quotes that week\'s regional poll', async () => {
  const world = await loadWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed: 3, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world;
  for (let i = 0; i < 2; i++) { await g.endWeek(); g.nextWeek(); }
  const snap = g.state.press.snap[1];
  assert.ok(snap?.regions?.length >= 5, 'the week\'s regional poll is kept');
  const on = snap.regions.find((r) => r.region === 'Ontario');
  on.shares.PC = 77.7;   // a figure only that week had
  touch();
  const t = threadsOf('regional_caucus').find((x) => x.id === 'reg-w1');
  assert.ok(t, threadsOf('regional_caucus').map((x) => x.id).join(','));
  assert.match(JSON.stringify(t.posts[0].body), /77\.7/);
  const now = threadsOf('regional_caucus').find((x) => x.id === `reg-w${g.state.week}`);
  if (now) assert.doesNotMatch(JSON.stringify(now.posts[0].body), /77\.7/, 'this week reads this week\'s poll');
});
