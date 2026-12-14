// Leadership reviews and races that bite (batch 9): over twenty years, reviews fall in every band (out at half or
// less, weak under seventy, safe), and after 1990 the parties are led by the game's own people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, driveWorld } from './_helpers.js';
import { card, ageOf } from '../../engine/npc.js';
import { approvalTerms } from '../../engine/convfloor.js';
import { VOTE } from '../../engine/rules/conventions.js';

test('twenty years over three seeds: reviews in every band, and new faces win the races after 1990', async () => {
  const bands = { out: 0, weak: 0, safe: 0 };
  let late = 0, lateFictional = 0;
  for (const seed of [3, 4, 7]) {
    const g = await game({ seed });
    await driveWorld(g, 20);
    const s = g.state;
    for (const c of s.conventions.list) if (c.vote?.band) bands[c.vote.band] += 1;
    for (const r of s.races || []) {
      if (!r.winner || !r.ballots?.length) continue;
      const wk = r.conventionWeek ?? r.openedWeek;
      const id = r.winnerId || r.winner;
      if (wk > 52 * 11) { late += 1; if (!card(s, g.world, id)?.real) lateFictional += 1; }
      for (const c of r.candidates) { const a = ageOf(s, g.world, c.id); if (wk > 52 * 11 && a) assert.ok(a <= 71, `a candidate aged ${a} in a race of week ${wk}`); }
    }
  }
  for (const b of ['out', 'weak', 'safe']) assert.ok(bands[b] >= 1, `no review in the ${b} band: ${JSON.stringify(bands)}`);
  assert.ok(late >= 6 && lateFictional / late >= 0.8, `after 1990, ${lateFictional} of ${late} race winners are the game's own people`);
});

test('the long-run terms: losses under a leader, years out of office and age all count against a review', async () => {
  const g = await game({ seed: 12 });
  const s = g.state, w = g.world;
  s.week = 52 * 15; s.date = '1994-06-06';
  const L = s.parties.LIB.leaderId;
  s.government.party = 'PC';
  s.elections = [{ kind: 'general', week: 52 * 6, government: 'PC', seats: {}, prevSeats: {} }, { kind: 'general', week: 52 * 10, government: 'PC', seats: {}, prevSeats: {} }, { kind: 'general', week: 52 * 14, government: 'PC', seats: {}, prevSeats: {} }];
  const conv = { id: 'cv-test', party: 'LIB', delegates: 2000, org: {} };
  const ids = approvalTerms(s, w, conv).terms.map((t) => t.id);
  assert.ok(ids.includes('wilderness'), `years out of office: ${ids}`);
  if ((ageOf(s, w, L) || 0) > VOTE.age.from) assert.ok(ids.includes('age'));
  assert.ok(VOTE.base <= 70 && VOTE.noise >= 5);
});
