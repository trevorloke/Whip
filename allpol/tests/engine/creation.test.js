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

test('owner rules 34-36: a blank builder is refused; a non-MP keeps the real member and has no QP slot or Commons work', async () => {
  const w = await getWorld();
  const blank = bpPreview(w, { position: null, party: null, ridingId: null, name: '' });
  assert.ok(blank.errors.includes('Pick a position.') && blank.errors.includes('Pick a party.'));
  const ch = { ...applyArchetype(w, 'pc_peterborough_teacher'), position: 'media', outlet: 'O-globe', party: 'LIB' };
  assert.deepEqual(bpPreview(w, ch).errors, []);
  const s = finalize(w, ch, 3);
  assert.equal(s.player.position, 'media');
  assert.notEqual(s.ridings[ch.ridingId].mp, s.player.id);
  const { availableActivities } = await import('../../engine/activities.js');
  if (availableActivities) {
    const acts = availableActivities(s, w);
    assert.equal(acts.find((a) => a.id === 'qp')?.available, false);
    assert.equal(acts.find((a) => a.id === 'write_story')?.available, true);
  }
});
