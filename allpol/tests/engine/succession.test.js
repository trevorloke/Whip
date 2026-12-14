// A new character takes up the story (owner feedback 7 Dec: the game continues indefinitely; kill off and continue):
// the successor is born, aged and written in the year the story has reached, and takes a seat only as the House
// stands now (a vacant seat, through its by-election), never by moving a sitting member aside.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './_helpers.js';
import { blankLife, lifeErrors } from '../../engine/life.js';
import { weekStart, weekOf } from '../../engine/time.js';
import { GAME_YEAR } from '../../engine/gameyear.js';

for (const year of [2020, 2060]) {
  test(`a successor in ${year}: born, aged and written in ${year}, and alive five years on`, async () => {
    const g = await game({ seed: 11 });
    const s = g.state;
    s.week = weekOf(`${year}-03-02`); s.date = weekStart(s.week);
    g.endCharacter('death');
    const born = year - 46;
    const ch = { name: 'Colette Arsenault', position: 'organiser', party: 'LIB', ridingDeferred: true, life: { ...blankLife(9), styled: 'mrs', born, homeProv: 'NB', hometown: 'Moncton' }, record: [] };
    assert.deepEqual(lifeErrors(g.world, ch, s), []);
    await g.succeed(ch, { mode: 'death' });
    const p = g.state.player;
    assert.equal(p.name, 'Colette Arsenault');
    // the first character stays on file; the successor's arrival is dated the week she starts, with what carried over
    const arr = g.state.arrivals;
    assert.ok(arr.length >= 2 && arr[0].id !== p.id && arr[0].snap.name !== 'Colette Arsenault');
    const mine = arr.at(-1);
    assert.equal(mine.id, p.id); assert.equal(mine.week, g.state.week); assert.ok(mine.successor && mine.carried.length);
    assert.equal(p.ridingId, null); assert.equal(p.home?.prov, 'NB');
    assert.equal(p.born, born); assert.equal(p.age, 46, 'her age is counted to now');
    assert.equal(+g.state.date.slice(0, 4), year);
    const bio = p.bio;
    assert.match(bio, /\bShe\b|\bher\b/, 'the biography uses her pronouns'); assert.doesNotMatch(bio, /\bHe\b|\bhis\b/);
    assert.match(bio, new RegExp(`${born}|Moncton`));
    const view = g.backstory();
    assert.ok(view.timeline.some((t) => t.kind === 'now' && t.year === year), 'the timeline reaches this year');
    assert.ok(!view.timeline.some((t) => t.kind === 'now' && t.year === 1979));
    // the continuity rule kills only past 80: five years on she is 51
    assert.ok(year + 5 - p.born < 80, 'alive five years later');
    assert.equal(GAME_YEAR, 1979, 'the year is put back after the hand-over');
  });
}

test('a successor MP takes the seat left vacant, as the candidate in its by-election; no sitting member is moved', async () => {
  const g = await game({ seed: 13 });
  const s = g.state, old = s.player, rid = old.ridingId;
  const seatsBefore = Object.fromEntries(Object.entries(s.ridings).map(([k, v]) => [k, v.mp]));
  const absentBefore = Object.entries(s.npcs).filter(([, d]) => d.status === 'absent_from_world').map(([k]) => k).sort();
  g.endCharacter('death');
  // a seat with a sitting member cannot be taken by a new member
  const held = Object.keys(s.ridings).find((k) => k !== rid && s.ridings[k].mp && g.world.ridingById[k].winner1979 === 'PC' && !g.world.ridingById[k].locked);
  assert.match(lifeErrors(g.world, { name: 'Ian Fraser', position: 'mp', party: 'PC', ridingId: held, life: blankLife(4), record: [] }, s).join(' '), /vacant now/);
  await g.succeed({ name: 'Ian Fraser', position: 'mp', party: 'PC', ridingId: rid, life: { ...blankLife(4), styled: 'mr' }, record: [] }, { mode: 'death' });
  const p = g.state.player, be = g.state.house.byElections[rid];
  assert.equal(p.name, 'Ian Fraser');
  assert.equal(p.position, 'candidate', 'the party\'s candidate in the by-election');
  assert.deepEqual(p.contest, { kind: 'by', ridingId: rid });
  assert.equal(be.status, 'called'); assert.equal(be.playerCandidate, true); assert.ok(be.pollingWeek > g.week);
  assert.equal(g.state.ridings[rid].mp, null, 'the seat is vacant until polling day');
  for (const [k, mp] of Object.entries(seatsBefore)) if (k !== rid) assert.equal(g.state.ridings[k].mp, mp, `${k} keeps its member`);
  const absentAfter = Object.entries(g.state.npcs).filter(([, d]) => d.status === 'absent_from_world').map(([k]) => k).sort();
  assert.deepEqual(absentAfter, absentBefore, 'nobody else was set absent');
  assert.equal(Object.values(g.state.generated).filter((x) => x.status === 'absent_from_world').length, 0);
});
