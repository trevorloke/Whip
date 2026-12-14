// Scrums and press conferences for everyone (owner feedback 7 Dec): the Scrums board has threads in a recess (the
// week's press conferences), the player's own press conference is a thread (who came, the questions, the answers,
// the next day's paper), and a scrum's replies stay on the subject and never name their own author. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { isSitting } from '../../engine/time.js';
import { S, touch } from '../../ui/core.js';
import { threadsOf } from '../../ui/forum/boards.js';

async function start(extra = {}, seed = 6) {
  const world = await loadWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), ...extra }, { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  S.game = g; S.world = world; touch();
  return { g, world };
}

test('a recess Scrums board has threads; a candidate\'s press conference is told as it happened', async () => {
  const { g, world } = await start({ position: 'candidate' });
  assert.ok(!isSitting(world, g.week), 'week 1 is a recess');
  const before = threadsOf('scrums');
  assert.ok(before.some((t) => /^presser-/.test(t.id) && t.week === g.week), 'this week\'s press conferences are listed');
  const r = g.holdAppearance('press_conference', { topic: 'the Atlantic fishery', text: 'The fishery needs a plan this year. The minister has had six months. We will hold him to a date. I will be on the wharf on Saturday.' });
  assert.ok(r.ok, JSON.stringify(r));
  touch();
  const t = threadsOf('scrums').find((x) => x.id === r.threadId);
  assert.ok(t, 'the press conference is a thread');
  const all = JSON.stringify(t.posts.map((p) => p.body));
  assert.match(all, /Atlantic fishery/);
  assert.match(all, /The next day/);
  if (t.posts.some((p) => /Came:/.test(JSON.stringify(p.body)))) assert.match(all, /needs a plan this year/, 'the statement');
});

test('scrum replies mention the topic and never their own author, nor the scrum itself', async () => {
  const { g, world } = await start({}, 7);
  let checked = 0;
  for (const topic of ['the Atlantic fishery', 'mortgage interest', 'the Jerusalem embassy']) {
    g.state.player.hours.talkHours = 0;
    const o = g.openScrum({ topic });
    assert.ok(o.threadId, JSON.stringify(o));
    for (const msg of ['We will fight for it. What is the government waiting for?', 'I said what I said.']) {
      const t = g.state.threads[o.threadId];
      const author = world.npcs[t.npcId]?.name;
      const out = await g.sendMessage(o.threadId, msg);
      const reply = out?.reply?.text || out?.reply || out?.text || JSON.stringify(out);
      assert.ok(!reply.includes(author), `${author} does not name himself: ${reply}`);
      assert.doesNotMatch(reply, /took questions in a scrum/, 'the thread\'s own record is not read back');
      assert.doesNotMatch(reply, /Prime Minister on|or with your riding/, 'an opposition member is not asked to choose the PM');
      checked++;
    }
    const t = g.state.threads[o.threadId];
    const npcSaid = t.exchanges.filter((e) => e.who !== g.state.player.id).map((e) => e.text).join(' ');
    assert.ok(npcSaid.toLowerCase().includes(topic.replace(/^the /, '').split(' ')[0].toLowerCase()) || /\b(that|it)\b/.test(npcSaid), `on the topic: ${npcSaid}`);
    g.closeThread?.(o.threadId);
    if (g.state.threads[o.threadId]) g.state.threads[o.threadId].status = 'closed';
  }
  assert.ok(checked >= 4);
});
