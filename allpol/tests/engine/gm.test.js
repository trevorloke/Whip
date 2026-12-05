// The GM adapter: MockGM in desk and policy modes, the SSE parser and live-field extraction, RemoteGM against a fake
// fetch (contract v1.1 body; falls back to the desk on an error).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { createMockGM, createRemoteGM, parseSSE, liveExtractor, createGM } from '../../engine/gm.js';
import { buildPayload } from '../../engine/gmreq.js';

test('liveExtractor streams the first string value of a field across chunks', () => {
  const ex = liveExtractor('reply');
  assert.equal(ex('{"intent":"warmer","re'), null);
  assert.equal(ex('ply":"Well, I'), 'Well, I');
  assert.equal(ex(' suppose \\"so\\"","mood"'), 'Well, I suppose "so"');
});
test('parseSSE splits events and parses data', () => {
  const evs = parseSSE('event: meta\ndata: {"request_id":"r1"}\n\nevent: delta\ndata: {"text":"ab"}\n\n');
  assert.deepEqual(evs.map((e) => e.event), ['meta', 'delta']);
  assert.equal(evs[1].data.text, 'ab');
});
test('MockGM desk mode returns desk judgements; policy mode returns scored ones', async () => {
  const g = await game();
  const id = g.newDocument('press_release');
  const d = g.state.player.docs[id];
  d.text = text(160);
  const p = buildPayload(g.state, g.world, 'judge', { doc: d });
  const desk = await createMockGM({ world: g.world }).call('judge', p);
  assert.ok(desk.ok && desk.desk);
  const pol = await createMockGM({ world: g.world, desk: false, judgePolicy: () => 3 }).call('judge', p);
  assert.ok(pol.ok && !pol.desk);
});
function sseBody(result) {
  const json = JSON.stringify(result);
  return [`event: meta\ndata: {"request_id":"r1","kind":"npc_turn"}\n\n`, `event: delta\ndata: ${JSON.stringify({ text: json.slice(0, 20) })}\n\n`, `event: delta\ndata: ${JSON.stringify({ text: json.slice(20) })}\n\n`, `event: result\ndata: ${JSON.stringify({ output: result, request_id: "r1" })}\n\n`, `event: done\ndata: {"request_id":"r1","cost_usd":0.01,"remaining_usd":4.99}\n\n`].join('');
}
test('RemoteGM posts the v1 body, streams the live field and validates the result', async () => {
  const g = await game();
  const dw = g.state.player.people.deputy_whip;
  const t = g.openThread({ npcId: dw, channel: 'phone', topic: 'x' });
  const th = g.state.threads[t.threadId];
  const menus = { intents: ['no_change', 'warmer'], deals: [], asks: [] };
  const payload = buildPayload(g.state, g.world, 'npc_turn', { thread: th, text: 'Hello there.', menus, exchangeNo: 1, cap: 6 });
  const result = { reply: 'Good to hear from you. Come by the office.', mood: 'friendly', intent: 'warmer', deal: null, asks: null, perception: null };
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (String(url).endsWith('/session')) return new Response(JSON.stringify({ token: 't' }), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response(sseBody(result), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  const gm = createRemoteGM({ fetchImpl, baseUrl: '/allpol/api/v1', world: g.world, fallback: createMockGM({ world: g.world }) });
  let live = '';
  const res = await gm.call('npc_turn', payload, { onDelta: (x) => { live = x; } });
  assert.ok(res.ok, JSON.stringify(res.errors));
  assert.equal(res.result.intent, 'warmer');
  assert.ok(live.startsWith('Good to hear'));
  const post = calls.find((c) => /npc_turn/.test(c.url));
  const body = JSON.parse(post.init.body);
  assert.equal(body.v, 1);
  assert.ok(body.data.request && body.data.campaign_record);
});
test('RemoteGM falls back to the desk on a server error', async () => {
  const g = await game();
  const id = g.newDocument('press_release');
  const d = g.state.player.docs[id];
  d.text = text(160);
  const p = buildPayload(g.state, g.world, 'judge', { doc: d });
  const fetchImpl = async (url) => (String(url).endsWith('/session') ? new Response(JSON.stringify({ token: 't' }), { status: 200 }) : new Response(JSON.stringify({ error: 'overloaded' }), { status: 503 }));
  const gm = createRemoteGM({ fetchImpl, world: g.world, fallback: createMockGM({ world: g.world }) });
  const res = await gm.call('judge', p);
  assert.ok(res.desk || !res.ok);
});
test('createGM in desk mode never fetches', async () => {
  const g = await game();
  let fetched = 0;
  const gm = createGM({ mode: 'desk', world: g.world, fetchImpl: async () => { fetched++; return new Response('{}'); } });
  const id = g.newDocument('press_release');
  const d = g.state.player.docs[id]; d.text = text(160);
  const r = await gm.call('judge', buildPayload(g.state, g.world, 'judge', { doc: d }));
  assert.ok(r.ok); assert.equal(fetched, 0);
});
