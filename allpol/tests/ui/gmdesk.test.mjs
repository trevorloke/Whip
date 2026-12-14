// The Game Master's desk on the forum (owner feedback 7 Dec): each private word is kept as its own thread to reread,
// every desk post is labelled out of character, and the FAQ says nothing of online or offline. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import { threadsOf } from '../../ui/forum/boards.js';

test('a private word: week N is kept on Ask the GM, out of character', async () => {
  const world = await loadWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed: 4, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  await g.endWeek(); g.nextWeek(); touch();
  const ts = threadsOf('gm_ask');
  const word = ts.find((t) => t.id === 'gm-word-1');
  assert.ok(word, ts.map((t) => t.id).join(','));
  assert.equal(word.title, 'A private word: week 1');
  for (const t of ts) for (const p of t.allPosts) if (p.kind === 'gm') assert.equal(p.label, "The Game Master's desk · out of character");
  const faq = ts.find((t) => t.id === 'gm-faq');
  assert.doesNotMatch(JSON.stringify(faq.posts), /online|offline|Desk mode/i);
});
