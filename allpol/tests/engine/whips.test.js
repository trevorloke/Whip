// Whips for every party (owner batch 4): a member of any party has a whip from that party (the regional deputy whip
// where the party has one, else the party's whip as officersNow has it) and caucus rivals from that caucus; both
// change when the member changes party, and an independent has no whip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { leaveParty, joinParty, whipOf } from '../../engine/membership.js';
import { officersNow, partyWhip } from '../../engine/ministry.js';
import { partyOf } from '../../engine/parties.js';

for (const [arch, party] of [['pc_peterborough_teacher', 'PC'], ['lib_montreal_notaire', 'LIB'], ['ndp_steelworker_soo', 'NDP'], ['sc_lotbiniere_creditiste', 'SC']]) {
  test(`a ${party} member has a ${party} whip and ${party} rivals from the first day`, async () => {
    const g = await game({ archetype: arch });
    const s = g.state, w = g.world;
    assert.equal(s.player.party, party);
    const c = g.view('caucus');
    assert.ok(c.whip, 'caucus.whip is not null');
    assert.equal(partyOf(s, w, c.whip.id), party, 'the whip is of the member\'s own party');
    assert.notEqual(c.whip.id, s.player.id);
    assert.ok(s.player.people.deputy_whip, 'p.people.deputy_whip is set');
    assert.equal(partyOf(s, w, s.player.people.deputy_whip), party);
    assert.ok(c.chiefWhip && partyOf(s, w, c.chiefWhip.id) === party, 'and the party\'s chief whip');
    assert.ok(c.rivals.length >= 2, `caucus rivals (${c.rivals.length})`);
    for (const r of c.rivals) assert.equal(partyOf(s, w, r.id), party, `${r.name} sits in the same caucus`);
  });
}

test('every party in the House has a whip in officersNow', async () => {
  const g = await game({});
  const O = officersNow(g.state, g.world);
  for (const k of ['PC', 'LIB', 'NDP', 'SC']) {
    assert.ok(O.whips[k], `${k} whip`);
    assert.equal(partyOf(g.state, g.world, O.whips[k]), k);
    assert.notEqual(O.whips[k], g.state.parties[k].leaderId, 'not the leader');
  }
  assert.equal(O.whips.PC, O.chiefGovernmentWhip);
  assert.equal(O.whips.LIB, O.chiefOppositionWhip);
});

test('the whip changes with the party: sitting as an independent, then crossing to another caucus', async () => {
  const g = await game({ archetype: 'lib_montreal_notaire' });
  const s = g.state, w = g.world;
  const before = g.view('caucus').whip.id;
  const rivalsBefore = s.player.rivals.slice();
  const out = leaveParty(s, w, { reason: 'quiet' });
  assert.notEqual(out.ok, false, out.error);
  assert.equal(s.player.people.deputy_whip, null, 'an independent has no whip');
  assert.equal(g.view('caucus').whip, null);
  const r = joinParty(s, w, 'NDP', { via: 'application' });
  assert.notEqual(r?.ok, false, r?.error);
  assert.equal(s.player.party, 'NDP');
  const after = g.view('caucus').whip;
  assert.ok(after, 'a New Democratic whip');
  assert.notEqual(after.id, before, 'a different whip');
  assert.equal(partyOf(s, w, after.id), 'NDP');
  assert.equal(after.id, whipOf(s, w, 'NDP'));
  assert.ok(s.player.rivals.length >= 1 && s.player.rivals.every((id) => partyOf(s, w, id) === 'NDP'), 'rivals from the new caucus');
  assert.notDeepEqual(s.player.rivals, rivalsBefore);
  assert.equal(partyWhip(s, w, 'NDP'), officersNow(s, w).whips.NDP);
});
