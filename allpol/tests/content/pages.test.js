// The pages as they are written, read without a browser: the turn in review, the career page and the calendar of the
// waiting screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from '../engine/_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { S, touch } from '../../ui/core.js';
import * as week from '../../ui/screens/week.js';
import * as people from '../../ui/screens/people.js';
import { calendarDay } from '../../ui/kit/waiting.js';

async function start(seed = 3) {
  const world = await getWorld();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed, gmMode: 'desk', store: memoryStore() });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  return g;
}
const review = () => { touch(); return week.render({ sub: 'wrap', args: [] }); };
const numbers = (html) => html.match(/<h2 id="nums-h">(.*?)<\/h2>/)?.[1];

test('the numbers of the review say which weeks they are of', async () => {
  const g = await start();
  await g.endWeek();
  assert.equal(numbers(review()), 'The fortnight in numbers');
  g.nextWeek(); await g.endWeek();
  const r = await g.fastForward({ maxWeeks: 12 });
  assert.ok(r.weeks.length > 2, 'several weeks went by');
  assert.equal(numbers(review()), 'The last week in numbers', 'the summary tells of all the weeks away, the numbers of the last one');
});

test('a convention turn opens with the place and the result', () => {
  const conv = { id: 'c1', party: 'NDP', kind: 'policy', status: 'held', week: 10, host: { name: 'Winnipeg' }, leaderAtVote: 'npc_ed_broadbent', leaderName: 'Ed Broadbent', vote: { pct: 87.5, band: 'safe' } };
  const deck = (x) => week.turnEvent({ week: 10, turnWeeks: [9, 10] }, { player: { id: 'pc_0', party: 'PC' }, conventions: { list: [{ ...conv, ...x }] } }).deck;
  assert.equal(deck({}), 'The New Democratic policy convention, in Winnipeg. Ed Broadbent had the approval of 87.5 per cent of the delegates.');
  assert.equal(deck({ vote: { pct: 47, band: 'out' } }), 'The New Democratic policy convention, in Winnipeg. Ed Broadbent had the approval of 47 per cent of the delegates and is out as leader.');
  assert.equal(deck({ leaderAtVote: 'pc_0', leaderName: 'Peg Hollis' }), 'The New Democratic policy convention, in Winnipeg. You had the approval of 87.5 per cent of the delegates.');
  assert.equal(deck({ vote: null, host: null }), 'The New Democratic policy convention.');
});

test('the line pulled out of a column can stand by itself', async () => {
  const g = await start();
  await g.endWeek();
  const column = (text) => { g.state.lastWrap.commentary = [{ voice_id: 'V-one', text }]; return review().match(/<blockquote class="np-pull"><p>(.*?)<\/p>/)?.[1] || ''; };
  const good = 'The bill for a cold winter goes to the kitchen table first.';
  for (const leans of ['It would like to see the collection plate passed the other way for once in this long year.', 'They were the backbenchers who went home, listened, and came back with something to say.', 'Mr. Hnatyshyn says an agreement with the producing provinces is worth more than a price imposed on them.']) {
    assert.equal(column(`Ottawa has had a long week of it. ${leans} ${good}`), good);
    assert.equal(column(`Ottawa has had a long week of it. ${leans}`), leans, 'better that one than none');
  }
});

test('a rival on the career page is one link, with a name', async () => {
  await start();
  const html = people.render({ sub: 'career', args: [] }), box = html.slice(html.indexOf('<h2>Rivals and friends</h2>'), html.indexOf('<h2>The scrapbook</h2>'));
  const links = [...box.matchAll(/<a class="ui-rival" href="#person\/([^"]+)">(.*?)<\/a>/gs)];
  assert.ok(links.length >= 2);
  for (const [, id, inside] of links) {
    assert.ok(!/<a\b/.test(inside), 'no link inside a link: a browser takes the name out of the first one');
    assert.ok(inside.includes(S.world.npcs[id]?.name || S.game.state.generated?.[id]?.name), id);
  }
});

test('the calendar of the waiting screen runs through the fortnight once and never goes back', () => {
  let last = -1;
  for (let ms = 0; ms <= 120000; ms += 500) { const d = calendarDay(ms); assert.ok(d >= last && d <= 13, `${ms} ms: ${last} then ${d}`); last = d; }
  assert.equal(calendarDay(0), 0);
  assert.equal(calendarDay(2000), 1);
  assert.equal(last, 13);
});
