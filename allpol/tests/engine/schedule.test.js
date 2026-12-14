// Batch 7: the staff's proposed week, for every position. A realistic share of the 112 hours, every block with a
// reason in the position's own terms, two or three other weeks beside it, and nothing the position cannot do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asPosition, holdTo, getWorld } from './_helpers.js';
import { POSITIONS } from '../../engine/creation.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { validatePlan } from '../../engine/activities.js';

function check(g, label) {
  const s = g.state, p = s.player, pr = g.office().proposal;
  assert.equal(pr.week, s.week, label);
  assert.ok(pr.hours >= 60, `${label}: the proposal books ${pr.hours} of 112 hours`);
  assert.ok(pr.plan.every((a) => a.reason && a.reason.length > 8), `${label}: every block says why`);
  assert.ok(pr.plan.some((a) => a.activityId === 'rest'), `${label}: a deliberate rest block`);
  const noRiding = p.ridingDeferred || !p.ridingId;
  const reasons = [...pr.why, ...pr.plan.map((a) => a.reason), ...(pr.alts || []).flatMap((x) => x.why)].join(' | ');
  if (noRiding) assert.doesNotMatch(reasons, /Be seen in the riding|the riding account|riding executive|on the doors in/i, `${label}: no riding work without a riding`);
  assert.ok(validatePlan(s, g.world, pr.plan).ok, `${label}: ${validatePlan(s, g.world, pr.plan).errors}`);
  assert.ok((pr.alts || []).length >= 2 && pr.alts.length <= 3, `${label}: two or three other weeks (${(pr.alts || []).map((x) => x.id)})`);
  for (const a of pr.alts) { assert.ok(a.label && a.hours >= 50, `${label}: ${a.id} ${a.hours} h`); assert.ok(validatePlan(s, g.world, a.plan).ok, `${label}: alt ${a.id}`); }
  // accepting it fits the week, the invitations included, and leaves hours for the whip and Question Period
  const r = g.useSuggestion();
  assert.notEqual(r.ok, false, `${label}: ${JSON.stringify(r.errors)}`);
  const d = g.view('desk');
  assert.ok(d.hours.free - d.hours.plan.reduce((n, a) => n + a.hours, 0) - (p.hours.cardHours || 0) >= 9.9, `${label}: hours left after accepting`);
}

for (const position of Object.keys(POSITIONS)) {
  test(`the staff's week: ${position}, in recess and in a sitting week`, async () => {
    const g = await asPosition(position, 11);
    check(g, `${position} week ${g.week}`);
    await holdTo(g, 19);
    check(g, `${position} week ${g.week}`);
  });
}

test('an MP from the far north in a sitting week still gets a full week, and can take another', async () => {
  const world = await getWorld();
  const r = world.ridings.find((x) => x.prov === 'BC' && x.winner1979 === 'PC' && !x.locked && x.mpNpcId && x.setting === 'rural') || world.ridings.find((x) => x.prov === 'BC' && x.winner1979 === 'PC' && !x.locked);
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const g = await newGame(world, { ...base, ridingId: r.id }, { seed: 4, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  await holdTo(g, 19);
  const pr = g.office().proposal;
  assert.ok(pr.hours >= 60, `${pr.hours}`);
  const alt = pr.alts[0];
  const c = g.chooseWeek(alt.id);
  assert.equal(c.ok, true);
  assert.deepEqual(g.state.player.hours.suggested.map((a) => a.activityId), alt.plan.map((a) => a.activityId));
  assert.ok(g.office().proposal.alts.some((x) => x.id === 'staff'), 'the staff\'s own week stays on offer');
  check(g, 'north, the other week');
});
