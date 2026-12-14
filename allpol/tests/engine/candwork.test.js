// A candidate's work while waiting for the writ (batch 5): a nominated candidate has their own POSITION_WORK (the
// team, the war chest, poll captains, members, the incumbent on local radio, the member's casework, a by-election
// elsewhere), the staff's weekly proposal puts it in the week, and accepting the proposal does it. The stakes rise as
// an election nears, and the work leaves points for the day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { workFor, candStakes, POSITION_WORK } from '../../engine/office.js';
import { prepPts } from '../../engine/seats.js';

async function nominated(seed = 5) {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, 'pc_peterborough_teacher'), position: 'staffer', ridingId: null, ridingDeferred: true }, { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  const s = g.state;
  // a seat another party holds, with no past PC candidate in the way: the player is acclaimed
  const rid = Object.keys(s.ridings).find((r) => r.startsWith('ON') && s.ridings[r].mp && g.world.npcs[s.ridings[r].mp]?.party === 'LIB');
  if (s.cands?.[rid]) delete s.cands[rid].PC;
  const r = g.seekNomination(rid);   // as the Career page does: the week's proposal is amended at once
  assert.equal(r.ok, true, r.error);
  return { g, rid };
}

test('a nominated candidate has their own work, and the staff proposal uses it for 20 turns', async () => {
  const { g, rid } = await nominated();
  const s0 = g.state;
  assert.equal(s0.player.position, 'candidate');
  assert.equal(s0.player.contest.kind, 'general', 'acclaimed');
  const items = workFor(s0, g.world);
  assert.equal(items.length, POSITION_WORK.candidate.length);
  for (const id of ['cand_team', 'cand_chest', 'cand_captains', 'cand_members', 'cand_radio', 'cand_casework', 'cand_byhelp']) assert.ok(items.some((w) => w.id === id), id);
  assert.match(items.find((w) => w.id === 'cand_radio').label, /on local radio/);
  const used = new Set();
  let turns = 0;
  for (let i = 0; i < 20; i++) {
    const s = g.state;
    if (s.player.position !== 'candidate') break;
    const pr = g.office().proposal;
    assert.equal(pr.week, s.week);
    assert.ok(pr.work.length >= 2, `week ${s.week}: the proposal carries the candidate's own work`);
    assert.ok(pr.why[0].includes(pr.work[0].label), 'the proposal says why');
    const r = g.useSuggestion();
    assert.notEqual(r.ok, false, JSON.stringify(r.errors));
    assert.ok(r.work?.length, 'accepting the proposal did the work');
    for (const w of r.work) { if (w.ok) used.add(w.id); }
    assert.ok(r.work.some((w) => w.ok), JSON.stringify(r.work));
    assert.ok(g.state.player.office.work.some((x) => x.week === s.week && x.id.startsWith('cand_') && x.narration.length > 80));
    await g.endWeek(); g.nextWeek();
    turns++;
  }
  assert.equal(turns, 20, 'still a candidate after 20 turns');
  assert.ok(used.size >= 5, `the proposal rotates through the work: ${[...used]}`);
  const p = g.state.player;
  assert.equal(p.candPrep.ridingId, rid);
  assert.ok(prepPts(g.state) > 1, `the work leaves points for the day: ${prepPts(g.state)}`);
  assert.ok(prepPts(g.state) <= 2.5);
});

test('the stakes rise as an election nears', async () => {
  const { g } = await nominated(7);
  const s = g.state;
  s.government.minority = false; s.government.since = s.date;
  const far = candStakes(s, g.world);
  s.flags.campaign = true;
  const near = candStakes(s, g.world);
  assert.ok(near.mult > far.mult && near.near === 1, `${far.mult} < ${near.mult}`);
  assert.notEqual(far.word, near.word);
  // the work moves more with the writ out
  const before = s.player.association.health;
  s.player.association.health = 40;
  void before;
  const w = workFor(s, g.world).find((x) => x.id === 'cand_team');
  assert.equal(w.stakes, near.mult);
});
