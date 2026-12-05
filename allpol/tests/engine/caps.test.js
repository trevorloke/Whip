// Property tests on caps (seeded loops): all-4 judgements never break the weekly Profile and regard caps; meters stay
// in range; no single judgement awards an Accomplishment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { METER_RANGES } from '../../engine/rules/thresholds.js';
import { getPath } from '../../engine/state.js';

for (const seed of [3, 17]) {
  test(`caps hold under all-4 judgements (seed ${seed})`, async () => {
    const g = await game({ seed, judge: 4 });
    while (g.week <= 24 && !g.state.ending) {
      const accBefore = g.state.player.accomplishments.length;
      for (const k of ['press_release', 'caucus_speech', ...(g.state.house.sitting ? ['so43'] : [])]) {
        const id = g.newDocument(k);
        await g.submitDocument(id, { text: text(k === 'press_release' ? 160 : 70) });
        assert.equal(g.state.player.accomplishments.length, accBefore, 'a judgement alone never awards an Accomplishment');
      }
      const dw = g.state.player.people.deputy_whip;
      if (dw) { const t = g.openThread({ npcId: dw, channel: 'phone', topic: 'x' }); if (t.threadId) for (let i = 0; i < 3; i++) await g.sendMessage(t.threadId, 'Thank you, that is very kind of you.'); }
      await g.endWeek();
      const c = g.state.player.weekCaps;
      assert.ok(c.profileNat <= 3 + 1e-9, `national profile ${c.profileNat} in week ${g.week}`);
      assert.ok(c.localRiding <= 6 + 1e-9, `riding profile ${c.localRiding} in week ${g.week}`);
      for (const [id, v] of Object.entries(c.regard || {})) assert.ok(v <= 6 + 1e-9, `regard ${id} +${v}`);
      for (const [path, [lo, hi]] of Object.entries(METER_RANGES)) { const v = getPath(g.state.player.meters, path); assert.ok(v >= lo && v <= hi, `${path}=${v}`); }
      if (g.state.ending) break;
      g.nextWeek();
    }
  });
}
test('aide drafts never Flop or Backfire', async () => {
  const g = await game({ judge: 0 });
  for (let i = 0; i < 5; i++) { const id = g.newDocument('press_release'); const r = g.delegateToAide(id); assert.equal(r.band, 'desk'); }
});
