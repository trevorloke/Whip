// The payloads the engine builds use only the ctx keys GM-CONTRACT §5 documents (no silent shape drift).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { buildPayload } from '../../engine/gmreq.js';
import { createMockGM } from '../../engine/gm.js';

const WORLD_KEYS = ['weeks', 'ledgerDigest', 'candidates', 'maxEvents', 'anchorsDue', 'npcMoves', 'gossip', 'inboxSlots', 'commentaryVoices', 'cartoon', 'outlets', 'playerStory', 'newNpcSlots', 'headlineBand', 'doorstepHint', 'standings', 'playerActs', 'tvGraphics', 'forumSlots', 'coverage', 'adviceDue', 'adviceHints', 'liveScenes', 'institutions', 'sceneSlots', 'playerPosts'];
const NPC_KEYS = ['thread', 'npc', 'playerMessageWords', 'menus', 'exchangeNo', 'exchangeCap', 'liveScenes'];
const THREAD_KEYS = ['id', 'channel', 'privacy', 'topic', 'summary', 'last', 'present'];

test('world_turn ctx keys are the contract keys', async () => {
  const g = await game({ seed: 2 });
  const seen = [];
  const spy = { async call(kind, payload, o) { if (kind === 'world_turn') seen.push(payload); return createMockGM({ world: g.world }).call(kind, payload, o); }, status: () => ({ mode: 'mock' }) };
  g.gm = spy;
  for (let i = 0; i < 3; i++) { await g.endWeek(); g.nextWeek(); }
  assert.ok(seen.length >= 3);
  for (const p of seen) {
    for (const k of Object.keys(p.ctx)) assert.ok(WORLD_KEYS.includes(k), `undocumented world_turn ctx key ${k}`);
    for (const k of WORLD_KEYS) assert.ok(k in p.ctx, `missing world_turn ctx key ${k}`);
  }
});
test('npc_turn ctx keys are the contract keys', async () => {
  const g = await game();
  const t = g.openThread({ npcId: g.state.player.people.deputy_whip, channel: 'phone', topic: 'x' });
  const th = g.state.threads[t.threadId];
  const p = buildPayload(g.state, g.world, 'npc_turn', { thread: th, text: 'Hello.', menus: { intents: ['no_change'], deals: [], asks: [] }, exchangeNo: 1, cap: 6 });
  for (const k of Object.keys(p.ctx)) assert.ok(NPC_KEYS.includes(k), `undocumented npc_turn ctx key ${k}`);
  for (const k of Object.keys(p.ctx.thread)) assert.ok(THREAD_KEYS.includes(k), `undocumented thread key ${k}`);
  assert.ok(p.ctx.npc.facts.some((f) => f.startsWith('Regard:')));
});
test('judge ctx carries the brief and no meters', async () => {
  const g = await game();
  const id = g.newDocument('press_release');
  const d = g.state.player.docs[id]; d.text = text(160);
  const p = buildPayload(g.state, g.world, 'judge', { doc: d });
  assert.ok(p.ctx.brief && p.ctx.rubricColumn && p.ctx.weights);
  assert.ok(!JSON.stringify(p.record).includes('"meters"'), 'the campaign record carries no meters');
});
