// Instant replies answer what was said (ui/forum/chatter.js repliesFor): a question is answered, a proposal weighed
// by what it costs and who pays, a claim agreed with or rebutted; one fixed person per role in a thread; no template
// twice in a thread. No browser: the reply planner is a pure function of the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import { repliesFor, classify } from '../../ui/forum/chatter.js';

let world;
async function start(seed = 5) {
  world ||= await loadWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  return g;
}

test('the planner reads questions, proposals, claims and facts', () => {
  assert.equal(classify('What will the government do about interest rates?'), 'question');
  assert.equal(classify('The minister should bring the mortgage credit forward to January.'), 'proposal');
  assert.equal(classify('Fourteen per cent mortgages are breaking families in Peterborough.'), 'fact');
  assert.equal(classify('This government has lost its way on the economy.'), 'claim');
});

test('a question gets an answer, not "Well said"; each NPC keeps one name and one id; no template twice in a thread', async () => {
  await start();
  const q = 'What is the government actually going to do about interest rates before Christmas?';
  for (const board of ['commons', 'caucus', 'party_forum', 'lobbies']) {
    const rs = repliesFor(board, q, { week: 1, threadId: `t-${board}`, prior: [] });
    assert.ok(rs.length >= 2, board);
    for (const x of rs) assert.doesNotMatch(x.text, /^Well said|Well said\./, `${board}: ${x.text}`);
    assert.ok(rs.some((x) => /our answer is|Here is our answer|The short answer|I will answer it|we have been clear|The answer we got|The figure I have|per cent|seats of|The answer was|That is the number|already know/i.test(x.text)), `${board} answers: ${rs.map((x) => x.text).join(' | ')}`);
    assert.ok(rs.every((x) => !/undefined|\{[a-z]+\}/.test(x.text)));
  }
  // the same thread, posted in twice: the same people, one id per name, and no template repeated
  const tid = 'pf-thread-1';
  const a = repliesFor('party_forum', 'Our association should hold a policy night on rates. Who will come?', { week: 1, threadId: tid, prior: [] });
  const b = repliesFor('party_forum', 'Rates are at fourteen per cent and the members are angry. We need a resolution for the convention.', { week: 1, threadId: tid, prior: a.map((x) => x.text) });
  const idOf = (x) => (typeof x.author === 'string' ? x.author : x.author.id), nameOf = (x) => (typeof x.author === 'string' ? world.npcs[x.author]?.name : x.author.name);
  const byName = new Map();
  for (const x of [...a, ...b]) { const n = nameOf(x); if (byName.has(n)) assert.equal(byName.get(n), idOf(x), `${n} has one id`); byName.set(n, idOf(x)); }
  assert.deepEqual(a.slice(0, 2).map(idOf), b.slice(0, 2).map(idOf), 'the same people answer in the same thread');
  const frag = (t) => t.replace(/"[^"]*"/g, '').trim();
  for (const x of b) assert.ok(!a.some((y) => frag(y.text) && frag(y.text) === frag(x.text)), `no repeated template: ${x.text}`);
});
