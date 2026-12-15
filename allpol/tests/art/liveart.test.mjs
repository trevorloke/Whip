// The live art client hook (ui/kit/liveart.js) and the GM adapter's session token, with a stubbed fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveArt, configureLiveArt, resetLiveArt, slotKey, MAX_ASKS } from '../../ui/kit/liveart.js';
import { plate, setLiveResolver } from '../../art/index.js';
import '../../engine/api.js'; // loads the engine in its usual order (gm.js alone meets a circular import)
import { createGM } from '../../engine/gm.js';

const K = 'abcdefabcdefabcdefabcdefabcdef12';
const tick = () => new Promise((r) => setTimeout(r, 0));

function stub(answer) {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return answer(JSON.parse(init.body)); };
  return { calls, fetchImpl };
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

test('no token, no request; with a token, one POST per slot, and a ready url is used on the next render', async () => {
  resetLiveArt();
  let token = null;
  const s = stub((b) => json(b.kind === 'riding_plate' ? { status: 'ready', url: `/allpol/api/v1/art/${K}` } : { status: 'drawn' }));
  configureLiveArt({ getToken: () => token, fetchImpl: s.fetchImpl });
  const slots = { region: 'ontario', setting: 'farm', season: 'summer', variant: '1' };
  assert.equal(liveArt('riding_plate', slots), null);
  await tick();
  assert.equal(s.calls.length, 0, 'desk mode: no token, no request');
  token = 'session-token-123';
  assert.equal(liveArt('riding_plate', slots), null, 'the first render shows the fallback');
  assert.equal(liveArt('riding_plate', { ...slots }), null);
  await tick(); await tick();
  assert.equal(s.calls.length, 1, 'one request per slot per session');
  assert.equal(s.calls[0].url, '/allpol/api/v1/art');
  assert.equal(s.calls[0].init.headers.Authorization, 'Bearer session-token-123');
  assert.deepEqual(s.calls[0].body, { kind: 'riding_plate', slots });
  assert.equal(liveArt('riding_plate', slots), `/allpol/api/v1/art/${K}`);
  // through the slot function: the url replaces the cut's place, the figure carries the slot key
  const html = plate('region-ontario-town', { live: { kind: 'riding_plate', slots } });
  assert.match(html, new RegExp(`src="/allpol/api/v1/art/${K}"`));
  assert.ok(html.includes(`data-live="${slotKey('riding_plate', slots)}"`));
  // drawn: nothing, ever, this session
  const v = { venue: 'arena', city_size: 'city', light: 'night', season: 'winter' };
  liveArt('venue_plate', v);
  await tick(); await tick();
  assert.equal(liveArt('venue_plate', v), null);
  assert.ok(!plate('event-convention-hall', { live: { kind: 'venue_plate', slots: v } }).includes('<img'));
  assert.equal(s.calls.length, 2);
  setLiveResolver(null);
});

test('errors are swallowed and at most eight slots are asked in a session', async () => {
  resetLiveArt();
  let n = 0;
  configureLiveArt({ getToken: () => 'tok-abcdefghijk', fetchImpl: async () => { n++; if (n === 1) throw new TypeError('offline'); if (n === 2) return new Response('nope', { status: 500 }); if (n === 3) return json({ status: 'ready', url: 'https://elsewhere.example/x.png' }); return json({ status: 'pending' }); } });
  for (let i = 0; i < 12; i++) liveArt('wire_scene', { scene: `s${i}`, season: 'summer', decade: '1980s' });
  await tick(); await tick();
  assert.equal(n, MAX_ASKS);
  assert.equal(liveArt('wire_scene', { scene: 's2', season: 'summer', decade: '1980s' }), null, 'a foreign url is never used');
  assert.equal(liveArt('wire_scene', null), null);
  setLiveResolver(null);
  resetLiveArt();
});

test('the GM adapter gives its session token only while the AI game master is in use', async () => {
  assert.equal(createGM({ mode: 'desk' }).sessionToken(), null);
  assert.equal(createGM({ mode: 'mock' }).sessionToken(), null);
  const fetchImpl = async (url) => {
    if (String(url).endsWith('/health')) return json({ ok: true });
    if (String(url).endsWith('/session')) return json({ token: 'v1.session-token-for-test', expires_at: new Date(Date.now() + 864e5).toISOString(), tier: 'established' });
    if (String(url).endsWith('/budget')) return json({ remaining_cents: 100 });
    return json({}, 404);
  };
  const gm = createGM({ mode: 'auto', fetchImpl });
  assert.equal(gm.sessionToken(), null, 'not decided yet');
  await gm.probe();
  assert.equal(gm.sessionToken(), 'v1.session-token-for-test');
  gm.setMode('desk');
  assert.equal(gm.sessionToken(), null);
});
