// RemoteGM against API.md: the body carries only the fields each kind takes, the judge gets its speaker context,
// cap and refusal replies go to the desk with a friendly notice, and the live judge's extra `rewrite` is accepted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { createMockGM, createRemoteGM, createGM } from '../../engine/gm.js';
import { buildPayload, toBody, fitData } from '../../engine/gmreq.js';
import { validate } from '../../engine/validate.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const sse = (events) => new Response(events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });

async function judgePayload() {
  const g = await game();
  const id = g.newDocument('press_release');
  const d = g.state.player.docs[id];
  d.text = text(160);
  return { g, p: buildPayload(g.state, g.world, 'judge', { doc: d }) };
}

test('toBody: judge carries doc_kind, submission and request.context; world_turn carries neither', async () => {
  const { g, p } = await judgePayload();
  const b = toBody(p);
  assert.equal(b.v, 1);
  assert.equal(typeof b.data.submission, 'string');
  assert.ok(['press_release', 'speech', 'caucus_remark', 'letter', 'op_ed', 'memo', 'cabinet_memo'].includes(b.data.doc_kind));
  const c = b.data.request.context;
  assert.equal(c.speaker, g.state.player.name);
  assert.ok(['PC', 'LIB', 'NDP', 'SC'].includes(c.party));
  assert.match(c.date, /^19\d\d-\d\d-\d\d$/);
  for (const v of Object.values(c)) assert.ok(typeof v === 'string' && v.length <= 80);
  assert.ok(Array.isArray(b.data.request.npcs));
  const w = toBody({ kind: 'world_turn', record: {}, recent: {}, ctx: { weeks: [3] }, meta: { requestId: 'r' }, submission: null, docKind: null });
  assert.ok(!('submission' in w.data) && !('doc_kind' in w.data), 'the server refuses these fields for world_turn');
});

test('fitData keeps the data inside the server bounds', () => {
  const deep = { a: { b: { c: { d: { e: { f: { g: { h: { i: { j: 1 } } } } } } } } } };
  const out = fitData('request', { 'bad key!': 1, ok: 'x'.repeat(2000), deep, many: Array.from({ length: 5000 }, (_, i) => i) });
  assert.ok(!('bad key!' in out));
  assert.equal([...out.ok].length, 1500);
  assert.ok(out.many.length < 4000);
  let depth = 0; let x = out.deep; while (x && typeof x === 'object') { depth++; x = Object.values(x)[0]; }
  assert.ok(depth <= 8);
});

test('budget_exhausted goes to the desk with the server message and stops calling until the reset', async () => {
  const { g, p } = await judgePayload();
  let gmCalls = 0;
  const fetchImpl = async (url) => {
    if (String(url).endsWith('/session')) return json({ token: 't', tier: 'new' }, 201);
    gmCalls++;
    return json({ error: 'budget_exhausted', cap: 'player_daily', message: "Today's GM ink is used up. The week goes on at your desk.", desk_mode: true, hold_for_gm: false, resets_at: '1979-06-05T00:00:00.000Z' }, 429);
  };
  let t = Date.parse('1979-06-04T12:00:00Z');
  const gm = createRemoteGM({ fetchImpl, world: g.world, fallback: createMockGM({ world: g.world }), clock: () => t });
  const r1 = await gm.call('judge', p);
  assert.ok(r1.ok && r1.desk);
  assert.equal(r1.why, 'budget_exhausted');
  assert.match(r1.notice, /GM ink/);
  await gm.call('judge', p);
  assert.equal(gmCalls, 1, 'no second call before the reset');
  assert.equal(gm.status().blocked, 'budget_exhausted');
  t = Date.parse('1979-06-05T00:00:01Z');
  await gm.call('judge', p);
  assert.equal(gmCalls, 2, 'calls again after the reset');
});

test('a refusal in the stream goes to the desk and keeps hold_for_gm', async () => {
  const { g, p } = await judgePayload();
  const fetchImpl = async (url) => (String(url).endsWith('/session') ? json({ token: 't' }, 201)
    : sse([['meta', { request_id: 'r1', kind: 'judge' }], ['heartbeat', { t: 1 }], ['refusal', { request_id: 'r1', discard_partial: true, desk_mode: true, hold_for_gm: true, message: 'The game master declined this one. Your aide will handle it at the desk.' }], ['done', { request_id: 'r1', cost_usd: 0.01, remaining_usd: 9 }]]));
  const gm = createRemoteGM({ fetchImpl, world: g.world, fallback: createMockGM({ world: g.world }) });
  const r = await gm.call('judge', p);
  assert.ok(r.desk && r.holdForGm);
  assert.match(r.notice, /declined/);
});

test('the live judge result (with rewrite, risk 4 and fact id "none") validates', async () => {
  const { p } = await judgePayload();
  const words = String(p.submission).split(/\s+/);
  const q = words.slice(0, 6).join(' ');
  const out = {
    kind_echo: 'press_release', lang: 'en',
    scores: Object.fromEntries(['clarity', 'message', 'relevance', 'persuasion', 'audience_fit', 'authenticity'].map((d) => [d, { evidence: q, score: 3 }])),
    risk: 4, french_quality: null, flags: [], factual_errors: [{ claim: 'x', fact_pack_id: 'none' }],
    weakest_point: 'w', strongest_point: 's', standout_reason: null, rewrite: { original: q, revised: 'Better words.' },
    topics: [], reactions: [], quotable: null, headline_if_picked_up: null,
  };
  const v = validate('judge', out, p);
  assert.ok(v.ok, v.errors.join('; '));
  assert.equal(v.value.risk, 3);
  assert.equal(v.value.factual_errors[0].fact_pack_id, null);
  assert.equal(v.value.rewrite.revised, 'Better words.');
});

test('createGM auto: health not ok means desk, with no GM calls; a notice fires on a fallback', async () => {
  const { g, p } = await judgePayload();
  let gmCalls = 0;
  const down = async (url) => { if (String(url).endsWith('/health')) return json({ ok: false, configured: { anthropic_key: false } }, 503); gmCalls++; return json({}, 500); };
  const gm = createGM({ mode: 'auto', world: g.world, fetchImpl: down });
  const r = await gm.call('judge', p);
  assert.ok(r.ok && r.desk);
  assert.equal(gmCalls, 0);
  assert.equal(gm.status().mode, 'desk');
  const notices = [];
  const up = async (url) => {
    const u = String(url);
    if (u.endsWith('/health')) return json({ ok: true });
    if (u.endsWith('/session')) return json({ token: 't' }, 201);
    if (u.endsWith('/budget')) return json({ tier: 'new', remaining_cents: 900, caps: { new_player_daily: { limit_usd: 10, remaining_usd: 9 } } });
    return json({ error: 'upstream_busy' }, 503);
  };
  const gm2 = createGM({ mode: 'auto', world: g.world, fetchImpl: up, onNotice: (t) => notices.push(t) });
  const st = await gm2.probe();
  assert.equal(st.mode, 'remote');
  assert.equal(st.ink.cap, 1000);
  const r2 = await gm2.call('judge', p);
  assert.ok(r2.desk);
  assert.equal(notices.length, 1);
});
