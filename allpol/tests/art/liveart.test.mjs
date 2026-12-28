// Live art is off in the direction "On the Record" (LIVE_ART = false): the client hook (ui/kit/liveart.js) asks
// for nothing. The GM adapter's session token is still checked here, with a stubbed fetch.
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

test('live art is off: with or without a token nothing is asked, and no picture comes from the art route', async () => {
  for (const token of [null, K]) {
    resetLiveArt();
    const { calls, fetchImpl } = stub(() => ({ ok: true, json: async () => ({ status: 'ready', url: '/api/art/file/v2/00000000000000000000000000000000.png' }) }));
    configureLiveArt({ fetchImpl, gmUrl: '/api/gm', token: () => token, enabled: () => true });
    assert.equal(liveArt('wire-scrum', { scene: 'a scrum', week: 3 }), null);
    await tick();
    assert.equal(calls.length, 0, 'no request to the art route');
    // the pictures seam ignores a resolver and the live option altogether
    setLiveResolver(() => { throw new Error('never asked'); });
    assert.equal(plate('wire-scrum', { live: { scene: 'a scrum', week: 3 } }), '');
  }
  assert.equal(typeof slotKey('wire-scrum', { week: 3 }), 'string');
  assert.ok(MAX_ASKS >= 1);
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
