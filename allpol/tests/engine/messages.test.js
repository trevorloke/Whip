// Private messages to anyone (owner feedback 7 Dec): a cold approach their office does not put through still opens
// a thread; the player's message is delivered and the thread closes unanswered, with no GM call and no allowance.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';

test('anyone can be messaged uninvited; an unanswered message is delivered and closes', async () => {
  const g = await game({ seed: 5 });
  const s = g.state;
  // the most senior people are hardest to reach: try the ministers until one office says no
  const ids = (g.world.ministry || []).map((m) => m.npcId).filter(Boolean);
  let r = null;
  for (const id of ids) { r = g.openThread({ npcId: id, channel: 'letter', topic: 'the riding' }); if (r.unsolicited) break; }
  if (!r?.unsolicited) { s.flags.reachTried = Object.fromEntries(ids.map((id) => [id, s.week])); r = g.openThread({ npcId: ids.at(-1), channel: 'letter', topic: 'again' }); }
  assert.ok(r.threadId, 'a thread opens even when the office does not put you through');
  assert.equal(r.unsolicited, true);
  const used = s.allowance.used;
  const out = await g.sendMessage(r.threadId, 'I would welcome ten minutes on the harbour file.');
  assert.equal(out.noReply, true);
  assert.equal(s.threads[r.threadId].status, 'closed');
  assert.equal(s.threads[r.threadId].exchanges.length, 1);
  assert.equal(s.allowance.used, used);
});
