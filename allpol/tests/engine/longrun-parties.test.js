// Living new parties (batch 9): a party born of a movement chooses a leader within the year, the same movement is never
// founded twice, support is regional, parties that split a vote try to merge, and the player can found one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, driveWorld } from './_helpers.js';
import { foundParty, transformShares } from '../../engine/parties.js';
import { applyOptions } from '../../engine/defection.js';
import { partyView, partyAct } from '../../engine/party.js';
import { tickNewParties } from '../../engine/continuity.js';

test('forty years: every new party has a leader within a year, no template twice, regional support', async () => {
  let born = 0;
  for (const seed of [3, 5]) {
    const g = await game({ seed });
    const s = g.state;
    const firstLeader = {};
    await driveWorld(g, 40, () => { for (const p of Object.values(s.parties)) if (p.emergent && p.leaderId && firstLeader[p.id] == null) firstLeader[p.id] = s.week; });
    const emergent = Object.values(s.parties).filter((p) => p.emergent && !p.mergedFrom);
    born += emergent.length;
    for (const p of emergent) {
      assert.ok(firstLeader[p.id] != null && firstLeader[p.id] - p.foundedWeek <= 52, `seed ${seed}: ${p.name} founded week ${p.foundedWeek}, leader by ${firstLeader[p.id]}`);
      assert.ok(!/X$/.test(p.id), `no WESTX: ${p.id}`);
      // stronger where the movement is (while it lives)
      if (['defunct', 'merged'].includes(p.status)) continue;
      const regs = ['Atlantic', 'Quebec', 'Ontario', 'Prairies', 'BC'].map((r) => transformShares(s, { PC: 0.35, LIB: 0.4, NDP: 0.2, OTH: 0.05 }, r)[p.id] || 0);
      assert.ok(Math.max(...regs) - Math.min(...regs) >= 0.008, `seed ${seed}: ${p.name} has regional variation ${regs}`);
    }
    const live = emergent.filter((p) => !['defunct', 'merged'].includes(p.status)).map((p) => p.template);
    assert.equal(new Set(live).size, live.length, `seed ${seed}: a movement founded twice: ${live}`);
  }
  assert.ok(born >= 2, `${born} new parties in eighty simulated years`);
});

test('the same movement is never founded twice; a leaderless party takes applications by its founding executive', async () => {
  const g = await game({ seed: 4 });
  const s = g.state, w = g.world;
  const a = foundParty(s, w, 'western_protest');
  assert.ok(a);
  assert.equal(foundParty(s, w, 'western_protest'), null);
  const opt = applyOptions(s, w).find((o) => o.party === a);
  assert.ok(opt && opt.leaderless && /founding executive/.test(opt.addressee), JSON.stringify(opt));
  // the founding race opens at once, with notables (and any member who crosses)
  tickNewParties(s, w);
  const race = s.races.find((r) => r.party === a && r.status === 'open');
  assert.ok(race && race.candidates.length >= 2 && race.cause === 'founding');
});

test('the player founds a party and leads it; mergers are put to both conventions', async () => {
  const g = await game({ seed: 6 });
  const s = g.state, w = g.world;
  s.player.meters.profile = 40;
  const v = partyView(s, w);
  assert.ok(v.found.some((o) => o.id === 'own') && v.found.some((o) => o.id === 'green'));
  const r = partyAct(s, w, 'found', { template: 'own', name: 'Kawartha Reform Party' });
  assert.ok(r.ok, r.error);
  assert.equal(s.player.party, r.party);
  assert.equal(s.parties[r.party].leaderId, s.player.id);
  assert.equal(s.parties[r.party].name, 'Kawartha Reform Party');
  // two parties that split one side's vote: pressure, talks, and a vote at both conventions
  const b = foundParty(s, w, 'western_protest');
  s.parties[b].leaderId = 'npc_test_leader';
  s.polls.latest = { avg: { PC: 20, LIB: 38, NDP: 17, [b]: 19, OTH: 2 } };
  s.partySystem.lastMajorWeek = -1000;
  for (let i = 0; i < 100 && !Object.keys(s.partySystem.mergers || {}).length; i++) { s.week += 1; tickNewParties(s, w); }
  const m = Object.values(s.partySystem.mergers)[0];
  assert.ok(m && m.parties.includes('PC') && m.parties.includes(b), 'the PCs and the new western party open merger talks');
  for (let i = 0; i < 30 && m.status === 'negotiating'; i++) { s.week += 1; tickNewParties(s, w); }
  assert.ok(['passed', 'failed'].includes(m.status) && m.votes.PC && m.votes[b], 'both conventions voted');
});
