// Ask the GM and the GM's private word (owner feedback 7 Dec): the desk answers the question asked, from this game;
// a reporter's advice has no member's chores in it; no step is given twice in a row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, game } from '../engine/_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { deskAnswer } from '../../engine/askgm.js';
import { deskAdvice } from '../../engine/copydesk.js';
import { ministerFor } from '../../engine/ministry.js';

test('four sample questions: who to see, running for leader, nonsense, the convention only when asked', async () => {
  const g = await game({ seed: 4 });
  const s = g.state, w = g.world;
  const who = deskAnswer(s, w, 'Who should I talk to about oil pricing with Alberta?').join(' ');
  const m = ministerFor(s, w, 'Energy');
  assert.ok(who.includes(m.name), 'the minister who holds the file');
  assert.match(who, /Official Opposition/, 'the critic');
  assert.match(who, /Petroleum Association/, 'the lobby');
  const lead = deskAnswer(s, w, 'Can I run for the leadership of my party?').join(' ');
  assert.match(lead, /Caucus 35/);
  assert.doesNotMatch(lead, /For next turn/, 'an answer, not a sermon');
  const junk = deskAnswer(s, w, 'asdf qwer zxcv');
  assert.match(junk.join(' '), /Could you say more\?/);
  assert.equal(junk.length, 2);
  // the convention line only for a question about the convention
  const plain = deskAnswer(s, w, 'Who should I talk to about the fishery?').join(' ');
  assert.doesNotMatch(plain, /convention is/);
  for (const a of [who, lead, plain]) assert.doesNotMatch(a, /online|offline/i);
});

test('a reporter\'s private word has no member\'s chores; the first turn is never called quiet', async () => {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), position: 'media', outlet: 'O-globe', ridingId: null, ridingDeferred: true }, { seed: 5, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  const first = deskAdvice(g.state, world);
  assert.doesNotMatch(first, /quiet turn|nothing in writing|invisible/i, 'nobody has had a quiet turn yet');
  const texts = [first];
  for (let i = 0; i < 8; i++) { await g.endWeek(); g.nextWeek(); texts.push(deskAdvice(g.state, world)); }
  for (const t of texts) {
    assert.doesNotMatch(t, /\briding\b|\bwhip\b|\bcaucus\b|Question Period|Hansard|House duty|constituen|your seat/i, t);
    assert.match(t, /source|lock-up|scoop|story|file/i);
  }
});

test('no step of the desk\'s advice is repeated in two consecutive pieces of advice', async () => {
  for (const seed of [4, 9]) {
    const g = await game({ seed });
    for (let i = 0; i < 16; i++) { await g.endWeek(); g.nextWeek(); }
    const log = g.state.adviceLog || [];
    assert.ok(log.length >= 3, `advice was given (${log.length})`);
    for (let i = 1; i < log.length; i++) for (const k of log[i].keys) assert.ok(!log[i - 1].keys.includes(k), `week ${log[i].wk} repeats "${k}"`);
    // each piece of advice is kept, to reread
    assert.ok(Object.values(g.state.wraps).filter((x) => x.advice).length >= log.length);
  }
});
