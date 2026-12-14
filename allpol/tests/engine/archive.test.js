// Results that look right and last (batch 5): every ballot is counted once (e.ballots carries the votes, so 'Your
// riding' and 'Riding by riding' agree), margins come in points and in votes, every election keeps a compact summary
// for good (the Prince Albert by-election of 1979 is still there ten years on), a by-election's swing is measured from
// the riding's last general election, and the party that forms the government never opens a leadership race that night.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, playTo, drive } from './_helpers.js';
import { tickElections } from '../../engine/continuity.js';
import { partyIds } from '../../engine/parties.js';
import { DETAIL_KEEP, marginVotes } from '../../engine/elections.js';

test('the archive keeps every election: Prince Albert ten years on, full detail only for the latest few', async () => {
  const g = await game({ seed: 21 });
  const pa = g.world.ridings.find((r) => r.name === 'Prince Albert');
  await playTo(g, 26);
  const first = g.state.elections.find((e) => e.kind === 'by' && e.ridingId === pa.id);
  assert.ok(first, 'the Prince Albert by-election is reported');
  assert.equal(first.swingSince, '1979', 'before any general election the swing is from 1979');
  assert.ok(first.marginVotes > 0 && first.headline.includes(`${first.marginVotes.toLocaleString('en-CA')} votes`), first.headline);
  await drive(g, 10);
  const s = g.state;
  const L = s.elections;
  const kept = L.find((e) => e.kind === 'by' && e.ridingId === pa.id && e.week === first.week);
  assert.ok(kept, 'the Prince Albert summary is still in the archive after ten years');
  assert.equal(kept.summary, true);
  assert.ok(kept.headline && kept.ballot?.length >= 2 && kept.winner, 'the summary keeps the headline, the ballot and the winner');
  assert.ok(L.length > DETAIL_KEEP + 5, `every election is kept (${L.length})`);
  const gens = L.filter((e) => e.kind === 'general');
  assert.ok(gens.length >= 2, `${gens.length} general elections`);
  assert.ok(gens.every((e) => e.seats && e.vote && e.headline && e.parliament), 'every general keeps its summary');
  assert.equal(gens.filter((e) => e.ballots).length, 1, 'only the latest general keeps every ballot');
  assert.ok(gens[gens.length - 1].ballots, 'the latest general keeps them');
  assert.ok(L.slice(-DETAIL_KEEP).filter((e) => e !== gens[gens.length - 1]).every((e) => !e.summary), 'the latest few keep full detail');
  // a by-election after a general measures its swing from that general, never from 1979
  const firstGen = gens[0].week;
  const after = L.filter((e) => e.kind === 'by' && e.week > firstGen);
  assert.ok(after.length >= 3, `${after.length} by-elections after the first general`);
  for (const e of after) {
    assert.equal(e.swingSince, 'the last election', e.headline);
    for (const d of Object.values(e.debrief || {})) assert.doesNotMatch(d.feedback, /since 1979/);
    assert.match(d0(e), /since the last election/);
  }
  // the parliament number on every report, for the archive by Parliament
  assert.ok(L.every((e) => e.parliament >= 31), 'every report knows its Parliament');
});
const d0 = (e) => Object.values(e.debrief || { x: { feedback: 'since the last election' } })[0].feedback;

test('one count of the votes: the player\'s riding report and the riding-by-riding ballot agree, margins in votes', async () => {
  const g = await game({ seed: 9 });
  const s = g.state;
  s.electionDue = { week: s.week, cause: 'test' };
  tickElections(s, g.world);
  const e = s.elections.filter((x) => x.kind === 'general').slice(-1)[0];
  const rows = e.ballots[e.mine.id];
  assert.equal(rows.length, e.mine.ballot.length);
  rows.forEach(([party, name, pct, votes], i) => {
    const c = e.mine.ballot[i];
    assert.deepEqual([party, name, pct, votes], [c.party, c.name, c.pct, c.votes], `row ${i}`);
  });
  assert.equal(e.mine.marginVotes, marginVotes(rows));
  assert.equal(e.mine.marginVotes, rows[0][3] - rows[1][3]);
  for (const r of Object.values(e.ballots)) assert.ok(r.every((x) => Number.isInteger(x[3]) && x[3] > 0));
});

test('the party that forms the government opens no leadership race on election night; losses are labelled', async () => {
  let opened = 0;
  for (const seed of [3, 5, 8, 13]) {
    const g = await game({ seed });
    const s = g.state, w = g.world;
    // every party comes in "holding" the whole House, so every party loses seats tonight, the winner included
    for (const k of partyIds(s)) s.parties[k].seats = 282;
    const oldGov = s.government.party;
    s.electionDue = { week: s.week, cause: 'test' };
    tickElections(s, w);
    const gov = s.government.party;
    const tonight = (s.races || []).filter((r) => r.openedWeek === s.week);
    assert.ok(!tonight.some((r) => r.party === gov), `seed ${seed}: no race for ${gov}, which forms the government`);
    for (const r of tonight) assert.equal(r.cause, r.party === oldGov && gov !== oldGov ? 'defeat' : 'losses', `${r.party}: ${r.cause}`);
    opened += tonight.length;
  }
  assert.ok(opened >= 2, `losing parties do open races (${opened})`);
});
