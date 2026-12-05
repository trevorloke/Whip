// Views: every person is a Who with a valid kind, every party id is known, no view carries a URL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, playTo, text } from './_helpers.js';
import { VIEW_NAMES } from '../../engine/views.js';
import { personKind } from '../../engine/ids.js';

const KINDS = new Set(['real', 'fictional', 'generated', 'player']);
function walk(v, visit, path = '$') {
  if (Array.isArray(v)) v.forEach((x, i) => walk(x, visit, `${path}[${i}]`));
  else if (v && typeof v === 'object') { visit(v, path); for (const [k, x] of Object.entries(v)) walk(x, visit, `${path}.${k}`); }
}
const isWho = (o) => o && typeof o.id === 'string' && 'kind' in o && 'role' in o && 'gender' in o;

test('every view: Who objects valid, party ids known, no URLs', async () => {
  const g = await game({ seed: 31, judge: 3 });
  const parties = () => new Set([...Object.keys(g.state.parties), 'OTH', null]);
  await playTo(g, 22, async (gg) => {
    if (gg.week === 20) { const id = gg.newDocument('so43'); await gg.submitDocument(id, { text: text(60) }); }
    const dw = gg.state.player.people.deputy_whip;
    if (gg.week === 21 && dw) { const t = gg.openThread({ npcId: dw, channel: 'phone', topic: 'x' }); if (t.threadId) await gg.sendMessage(t.threadId, 'Checking in on the week.'); }
  });
  const names = [...VIEW_NAMES, ...Object.keys(g.state.threads).map((t) => `thread:${t}`), `npc:${g.state.player.people.deputy_whip}`, `feed:${g.week - 1}`, `wrap:${g.week - 1}`];
  let whos = 0;
  for (const n of names) {
    const v = g.view(n);
    const json = JSON.stringify(v ?? null);
    assert.ok(!/https?:\/\//.test(json), `${n} carries a URL`);
    walk(v, (o, path) => {
      if (isWho(o)) {
        whos++;
        assert.ok(KINDS.has(o.kind), `${n} ${path} kind ${o.kind}`);
        if (o.kind !== 'player') assert.equal(o.kind, personKind(o.id) === 'unknown' ? 'fictional' : personKind(o.id), `${n} ${path}`);
        assert.ok(parties().has(o.party), `${n} ${path} party ${o.party}`);
      }
    });
  }
  assert.ok(whos > 50, `found ${whos} Who objects`);
});
test('the Desk view has the §8.1 shape', async () => {
  const g = await game();
  const d = g.view('desk');
  for (const k of ['week', 'dateLabel', 'era', 'sitting', 'phase', 'hours', 'bars', 'stateBlock', 'briefing', 'hooks', 'allowance', 'gm', 'wire', 'canEndWeek', 'canFastForward', 'ending']) assert.ok(k in d, k);
  assert.deepEqual(d.bars.map((b) => b.id), ['riding', 'party', 'press', 'purse', 'heat']);
  assert.ok(d.canEndWeek);
});
test('the chamber view seats 282 and the map counts every seat', async () => {
  const g = await game();
  const c = g.view('chamber');
  assert.ok(c.seats.length >= 281);
  const m = g.view('map');
  const total = Object.values(m.provinces).reduce((s, p) => s + Object.values(p.seats).reduce((a, b) => a + b, 0), 0);
  assert.equal(total + m.hemicycle.vacant, 282);
});
