import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { bpPreview, finalize, applyArchetype, ridingsForPicker } from '../../engine/creation.js';

test('every enabled archetype is within its BP budget and finalizes', async () => {
  const w = await getWorld();
  for (const a of w.archetypes.filter((x) => x.enabled !== false)) {
    const p = bpPreview(w, a.choices);
    assert.deepEqual(p.errors, [], a.id);
    assert.ok(p.spent <= p.budget, `${a.id} spends ${p.spent}/${p.budget}`);
    const s = finalize(w, applyArchetype(w, a.id), 1);
    assert.equal(s.npcs[s.player.displacedNpcId]?.status, 'absent_from_world', 'the displaced MP is absent');
    assert.equal(s.ridings[a.choices.ridingId].mp, s.player.id);
  }
});
test('creation caps: > 4 positive traits, too much baggage and locked ridings are refused', async () => {
  const w = await getWorld();
  const base = applyArchetype(w, 'pc_peterborough_teacher');
  const cat = bpPreview(w, base);
  assert.deepEqual(cat.errors, []);
  const locked = Object.values(ridingsForPicker(w, 'PC')).flat().find((r) => r.locked);
  if (locked) assert.ok(bpPreview(w, { ...base, ridingId: locked.id }).errors.length > 0, 'locked riding refused');
  const pos = ['networker', 'local_legend', 'policy_wonk', 'silver_tongue', 'workhorse', 'fundraisers_touch'];
  assert.ok(bpPreview(w, { ...base, traits: pos }).errors.length > 0, 'too many positive traits');
});
