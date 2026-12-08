// Third review, leftover gaps (E1–E6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo, getWorld } from './_helpers.js';
import { syncPrimeMinister, openRace, callElection, activeRace } from '../../engine/continuity.js';
import { viewRideau } from '../../engine/instrooms.js';

test('E1: a party that wins while choosing a leader is led into office by the new leader, sworn at Rideau Hall that week', async () => {
  const g = await game({ seed: 11 });
  const world = await getWorld();
  let outgoingServed = 0;
  for (let wk = 2; wk <= 40; wk++) {
    await holdTo(g, wk);
    const s = g.state;
    if (wk === 28) { s.flags.govt_defeated = true; s.polls.latest.avg.LIB += 6; }
    if (s.government.party === 'LIB' && s.government.pm === 'npc_pierre_trudeau') outgoingServed++;
    if (s.government.party === 'LIB') assert.equal(s.government.pm, s.parties.LIB.leaderId, `week ${wk}: the Prime Minister is the Liberal leader`);
  }
  const s = g.state;
  assert.equal(s.government.party, 'LIB', 'the scenario elects the Liberals');
  assert.equal(outgoingServed, 0, 'the leader who resigned never serves as Prime Minister');
  const race = s.races.find((r) => r.party === 'LIB');
  assert.equal(race.status, 'decided');
  assert.ok(race.conventionWeek <= 38 - 3, 'the convention was brought forward to before polling day');
  const sw = s.government.swearings.at(-1);
  assert.equal(sw.pm, s.government.pm); assert.equal(sw.cause, 'election'); assert.equal(sw.week, 38);
  assert.ok(s.continuityWire.some((x) => /sworn in as Prime Minister at Rideau Hall/.test(x.text)) || s.log.some((x) => x.type === 'sworn_in'));
  const th = viewRideau(s, world).threads.find((t) => /ministry is sworn/.test(t.title));
  assert.ok(th, 'Rideau Hall has the swearing-in');
  const body = th.posts[0].paras.join(' ');
  assert.match(body, /sworn as Prime Minister of Canada/); assert.match(body, /oath of office/);
  assert.ok(!/Trudeau/.test(body));
});

test('E1: the office follows the leadership mid-term, a vacancy is filled the same week, and an old save takes no ceremony', async () => {
  const g = await game({ seed: 3 });
  const world = await getWorld();
  await holdTo(g, 3);
  let s = g.state;
  // an old save: no record of who was sworn
  delete s.government.swornPm; delete s.government.swornParty; delete s.government.swearings;
  assert.equal(syncPrimeMinister(s, world), null);
  assert.equal(s.government.swornPm, 'npc_joe_clark');
  // the Prime Minister resigns the leadership: stays until the party has chosen, then hands over that week
  openRace(s, world, 'PC', { cause: 'resignation', weeks: 3 });
  assert.equal(syncPrimeMinister(s, world), null);
  assert.equal(s.government.pm, 'npc_joe_clark');
  await holdTo(g, s.week + 4);
  s = g.state;
  const race = s.races.find((r) => r.party === 'PC');
  assert.equal(race.status, 'decided');
  assert.equal(s.government.pm, race.winner);
  assert.equal(s.government.swearings.at(-1).cause, 'leadership');
  assert.equal(s.government.swearings.at(-1).week, race.conventionWeek, 'sworn the week of the convention');
  // the office falls vacant: someone is sworn that week, and a race opens
  const gone = s.government.pm;
  s.npcs[gone] = { ...(s.npcs[gone] || {}), status: 'dead' };
  const rec = syncPrimeMinister(s, world);
  assert.ok(rec && rec.interim && rec.pm !== gone);
  assert.equal(s.government.pm, rec.pm);
  assert.ok(activeRace(s, 'PC'));
  // an election called during a race brings the convention forward
  const due = callElection(s, world, { cause: 'defeat', weeks: 10 });
  assert.ok(activeRace(s, 'PC').conventionWeek <= due.week - 3);
});
