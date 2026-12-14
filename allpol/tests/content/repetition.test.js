// A phrase ledger against repetition (engine/phrases.js): over twenty turns of forum talk no sentence of seven words
// or more appears more than three times, and none twice in one thread.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from '../engine/_helpers.js';
import { sentences, words } from '../../engine/util.js';

test('twenty turns of forum talk: no sentence of seven words or more more than three times', async () => {
  const g = await game({ seed: 31 });
  const seen = new Map();
  const threads = [];
  for (let t = 0; t < 20; t++) {
    if (t % 4 === 1) { const id = g.newDocument('press_release'); await g.submitDocument(id, { text: 'Peterborough families are paying fourteen per cent on their mortgages this fall. The government promised relief in May and has delivered a study. I am calling on the Minister of Finance to bring the mortgage credit forward to January.' }); }
    const wk = g.week;
    await g.endWeek();
    const by = new Map();
    for (const x of g.state.press.forum[wk] || []) {
      for (const s of sentences(x.text)) if (words(s).length >= 7) { const k = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); seen.set(k, (seen.get(k) || 0) + 1); }
      const k = `${x.board}|${x.thread}`; if (!by.has(k)) by.set(k, []); by.get(k).push(x.text);
    }
    threads.push(...by.values());
    g.nextWeek();
  }
  const over = [...seen].filter(([, n]) => n > 3).sort((a, b) => b[1] - a[1]);
  assert.equal(over.length, 0, over.slice(0, 8).map(([s, n]) => `${n}× ${s}`).join('\n'));
  for (const posts of threads) {
    const ss = posts.flatMap((p) => sentences(p)).filter((s) => words(s).length >= 7).map((s) => s.toLowerCase());
    assert.equal(new Set(ss).size, ss.length, 'no sentence twice in a thread');
  }
  assert.ok(seen.size > 300, `plenty said (${seen.size})`);
});
