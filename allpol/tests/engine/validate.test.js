// The validator: accepts well-formed results, rejects malformed ones, clamps with warnings, and tolerates the
// server's placeholder shapes (GM-CONTRACT §10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { validate } from '../../engine/validate.js';
import { buildPayload, toBody } from '../../engine/gmreq.js';
import { createMockGM } from '../../engine/gm.js';
import { RUBRIC_DIMS } from '../../engine/gm-schemas.js';
import { clone } from '../../engine/util.js';

async function judgeCase() {
  const g = await game();
  const id = g.newDocument('press_release');
  const d = g.state.player.docs[id];
  d.text = text(160);
  const payload = buildPayload(g.state, g.world, 'judge', { doc: d });
  const res = await createMockGM({ world: g.world, desk: false, judgePolicy: () => 3 }).call('judge', payload);
  assert.ok(res.ok, res.errors?.join(';'));
  return { g, payload, good: res.result };
}
test('judge: a valid result passes; the request body carries only the allowed keys', async () => {
  const { payload, good } = await judgeCase();
  const v = validate('judge', clone(good), payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.deepEqual(Object.keys(toBody(payload).data).sort(), ['campaign_record', 'doc_kind', 'group', 'lang', 'recent', 'request', 'submission']);
});
test('judge: wrong enum and extra key are rejected', async () => {
  const { payload, good } = await judgeCase();
  const a = clone(good); a.risk = 9;
  assert.equal(validate('judge', a, payload).ok, false);
  const b = clone(good); b.surprise = 1;
  assert.equal(validate('judge', b, payload).ok, false);
});
test('judge: evidence not in the text caps a dimension at 2; a 4 without standout_reason becomes 3', async () => {
  const { payload, good } = await judgeCase();
  const a = clone(good);
  a.scores.clarity = { score: 4, evidence: 'words the player never wrote at all' };
  let v = validate('judge', a, payload);
  assert.equal(v.value.scores.clarity.score, 2);
  const b = clone(good);
  const ev = b.scores.message.evidence;
  b.scores.message = { score: 4, evidence: ev }; b.standout_reason = null;
  v = validate('judge', b, payload);
  assert.equal(v.value.scores.message.score, 3);
  assert.ok(v.warnings.some((w) => /standout_reason/.test(w)));
});
test('server tolerance: risk 4 → 3 and missing nullables are filled', async () => {
  const { payload, good } = await judgeCase();
  const a = clone(good); a.risk = 4; delete a.standout_reason; delete a.quotable;
  const v = validate('judge', a, payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.equal(v.value.risk, 3);
  assert.ok(v.tolerated.length >= 2);
});

async function npcCase(npcPick = (g) => g.state.player.people.deputy_whip) {
  const g = await game();
  const npcId = npcPick(g);
  const t = g.openThread({ npcId, channel: 'phone', topic: 'x' });
  assert.ok(t.threadId, JSON.stringify(t));
  const th = g.state.threads[t.threadId];
  const payload = buildPayload(g.state, g.world, 'npc_turn', { thread: th, text: 'Hello there, how are you?', menus: { intents: ['no_change', 'warmer', 'cooler', 'wants_something', 'offers_deal', 'refuses', 'ends_meeting', 'will_leak'], deals: [{ id: 'D-joint-release', label: 'x', terms: 'y' }], asks: [{ id: 'A-event', label: 'z' }] }, exchangeNo: 1, cap: 6 });
  const res = await createMockGM({ world: g.world }).call('npc_turn', payload);
  return { g, payload, good: res.result };
}
test('npc_turn: unknown menu id is dropped; offers_deal without a deal becomes no_change', async () => {
  const { payload, good } = await npcCase();
  const a = clone(good); a.intent = 'offers_deal'; a.deal = { menu_id: 'D-not-offered', terms_text: 'x' };
  const v = validate('npc_turn', a, payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.equal(v.value.deal, null); assert.equal(v.value.intent, 'no_change');
});
test('npc_turn: will_leak for a real NPC is rejected', async () => {
  const { payload, good } = await npcCase((g) => Object.values(g.state.ridings).map((r) => r.mp).find((id) => id && id.startsWith('npc_') && id !== g.state.player.id));
  assert.ok(payload.ctx.npc.real);
  const a = clone(good); a.intent = 'will_leak';
  assert.equal(validate('npc_turn', a, payload).ok, false);
});

async function worldCase() {
  const g = await game();
  const ctx = {
    weeks: [1], ledgerDigest: [], candidates: [{ id: 'EV-x#1-0', title: 'A thing', params: [{ key: 'tone', allowed: ['warm', 'cold'] }] }], maxEvents: 2, anchorsDue: [], npcMoves: [], gossip: [], inboxSlots: [],
    commentaryVoices: [], cartoon: null, outlets: [{ outlet_id: 'O-a', name: 'A', kind: 'broadsheet' }, { outlet_id: 'O-b', name: 'B', kind: 'weekly' }], playerStory: { picked_up: false, outlet_id: null, headline_hint: null, quotable: null }, newNpcSlots: [], headlineBand: [5, 8], doorstepHint: 'Quiet',
  };
  const payload = buildPayload(g.state, g.world, 'world_turn', { ctx });
  const res = await createMockGM({ world: g.world }).call('world_turn', payload);
  return { payload, good: res.result };
}
test('world_turn: an event not in the candidates is dropped; too many headlines are truncated with a warning', async () => {
  const { payload, good } = await worldCase();
  const a = clone(good);
  a.events = [{ candidate_id: 'EV-not-sent', params: [], text: 'x' }];
  a.headlines = Array.from({ length: 24 }, (_, i) => ({ outlet_id: i % 2 ? 'O-a' : 'O-b', text: `Headline ${i}`, topic: 'politics' }));
  const v = validate('world_turn', a, payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.equal(v.value.events.length, 0);
  assert.ok(v.value.headlines.length <= 16);
  assert.ok(v.value.headlines.every((h) => typeof h.body === 'string' && typeof h.deck === 'string'), 'older outputs get empty long-form fields');
  assert.deepEqual(v.value.broadcasts, []); assert.equal(v.value.gm_advice, null);
  assert.ok(v.warnings.some((w) => /headlines/.test(w)));
});
test('world_turn: the server placeholder shapes are normalized (params name → key, gossip/doorstep filled, inbox slot by order)', async () => {
  const { payload, good } = await worldCase();
  const a = clone(good);
  a.events = [{ candidate_id: 'EV-x#1-0', params: [{ name: 'tone', value: 'warm' }], text: 'x' }];
  delete a.gossip; delete a.doorstep;
  const v = validate('world_turn', a, payload);
  assert.ok(v.ok, v.errors.join(';'));
  assert.equal(v.value.events[0].params[0].key, 'tone');
  assert.deepEqual(v.value.gossip, []); assert.equal(typeof v.value.doorstep, 'string');
});
test('a malformed JSON string is rejected', async () => {
  const { payload } = await worldCase();
  assert.equal(validate('world_turn', '{"events": [', payload).ok, false);
});
void RUBRIC_DIMS;
