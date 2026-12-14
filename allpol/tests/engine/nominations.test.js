// Seeking a nomination (batch 5): any partisan without a seat can seek one. The door says what is given up; the
// player becomes a candidate; a provincial member resigns and a mayor takes leave on nomination day; the candidate is
// on the next general-election ballot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { callElection } from '../../engine/continuity.js';
import { nominationDoor, seekNomination } from '../../engine/office.js';
import { nominate } from '../../engine/candidates.js';

async function as(position, seed = 3) {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), position, ridingId: null, ridingDeferred: true, ...(position === 'media' ? { outlet: 'O-globe' } : {}) }, { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  if (position === 'mla') g.state.player.present = { kind: 'member', prov: 'ON', place: 'Peterborough' };
  if (position === 'mayor') g.state.player.present = { kind: 'mayor', prov: 'ON', place: 'Peterborough' };
  return g;
}

for (const position of ['staffer', 'organiser', 'mla', 'mayor']) {
  test(`a ${position} seeks and wins a nomination, and is on the next general-election ballot`, async () => {
    const g = await as(position);
    const s = g.state, w = g.world;
    const door = nominationDoor(s, w);
    assert.ok(door.ok && door.needsRiding && door.gives.length >= 1, 'the door says what is given up');
    // a seat another party holds, where a past candidate of the party wants the nomination too: a real contest
    const rid = Object.keys(s.ridings).find((r) => r.startsWith('ON') && s.ridings[r].mp && s.ridings[r].mp !== s.player.id && !['PC'].includes(g.world.npcs[s.ridings[r].mp]?.party));
    const rival = Object.values(s.generated).find((x) => x.party === 'PC' && !x.ridingId) ? null : null; void rival;
    const R = (s.cands ||= {})[rid] ||= {};
    R.PC = { n: 'Gordon Pettigrew', g: 'm', since: 1, runs: [[1, 'g', 22.5, 0]] };
    const r = seekNomination(s, w, rid);
    assert.equal(r.ok, true, r.error);
    assert.equal(s.player.position, 'candidate');
    assert.equal(s.player.formerPosition, position);
    assert.equal(s.player.contest.kind, 'nomination');
    // the campaign for members: sell memberships and work the executive, then the meeting
    s.player.contest.meetingWeek = s.week + 2;
    s.player.meters.local = 70;
    for (let i = 0; i < 4 && s.player.contest.kind === 'nomination'; i++) {
      if (s.phase === 'open') { g.liveAct('nomination', 'sell'); g.liveAct('nomination', 'executive'); s.player.contest.sway = 60; }
      await g.endWeek(); g.nextWeek();
    }
    const st = g.state, p = st.player;
    assert.equal(p.contest.kind, 'general', 'the nomination was won');
    assert.ok(p.contest.nominated);
    if (position === 'mla') assert.equal(p.formerLeft, 'resigned');
    if (position === 'mayor') assert.equal(p.formerLeft, 'leave');
    callElection(st, g.world, { weeks: 2 });
    for (let i = 0; i < 4 && !(g.state.elections || []).some((e) => e.kind === 'general'); i++) { await g.endWeek(); g.nextWeek(); }
    const e = g.state.elections.find((x) => x.kind === 'general');
    assert.ok(e.ballots[rid].some(([party, name]) => party === 'PC' && name === p.name), `${p.name} on the ${rid} ballot`);
    assert.ok(e.mine?.ballot.some((c) => c.name === p.name));
  });
}

test('a reporter must leave the paper first; a member has no door', async () => {
  const g = await as('media'); void g;
  const d = nominationDoor(g.state, g.world);
  assert.equal(d.ok, false);
  assert.match(d.why, /Resign from the paper/);
  assert.equal(seekNomination(g.state, g.world, 'ON-061').ok, false);
  const m = await as('staffer');
  m.state.player.position = 'mp';
  assert.equal(nominationDoor(m.state, m.world), null);
  void nominate;
});
