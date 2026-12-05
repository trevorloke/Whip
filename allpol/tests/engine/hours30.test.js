// Owner rule 30: the game books no hours; fixed events are invitations; a member's week is far longer than 60 hours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, holdTo } from './_helpers.js';
import { ACTIVITIES } from '../../engine/rules/activities.js';

test('a sitting week opens with nothing booked and the invitations unanswered', async () => {
  const g = await game({ seed: 3 });
  await holdTo(g, 19);
  const d = g.view('desk');
  assert.ok(d.hours.budget >= 95, `budget ${d.hours.budget}`);
  assert.equal(d.hours.plan.length, 0, 'no activity booked');
  assert.ok(d.hours.fixed.length >= 3, 'caucus, regional caucus and House duty are offered');
  assert.ok(d.hours.fixed.every((f) => !f.accepted), 'no invitation accepted for the player');
  assert.equal(d.hours.free, d.hours.budget, 'every hour is free');
  for (const a of g.state.player.hours.suggested) assert.ok(!ACTIVITIES[a.activityId]?.writes, `the aide does not book writing (${a.activityId})`);
});

test('accepting an invitation takes its hours; House duty brings the trip; the aide accepts them all', async () => {
  const g = await game({ seed: 3 });
  await holdTo(g, 19);
  const free0 = g.view('desk').hours.free;
  g.acceptBlock('caucus', true);
  assert.equal(g.view('desk').hours.free, free0 - 3);
  g.acceptBlock('caucus', false);
  const d1 = g.view('desk');
  assert.equal(d1.hours.free, free0);
  assert.ok(d1.hours.fixed.find((f) => f.id === 'caucus').declined);
  g.useSuggestion();
  const d2 = g.view('desk');
  assert.ok(!d2.hours.fixed.find((f) => f.id === 'caucus').accepted, 'a declined invitation stays declined');
  assert.ok(d2.hours.fixed.find((f) => f.id === 'house_duty').accepted);
  const trip = d2.hours.fixed.find((f) => f.id === 'travel');
  if (trip) assert.ok(trip.accepted, 'travel comes with House duty');
  assert.ok(d2.hours.free - d2.hours.plan.reduce((n, a) => n + a.hours, 0) >= 10, 'the suggestion leaves hours free for the whip and QP');
});

test('an idle week rests a little, not a cure', async () => {
  const g = await game({ seed: 3 });
  g.state.player.meters.stress = 60;
  await g.endWeek();
  const e = (g.state.ledger[g.week] || []).find((x) => x.path === 'stress');
  const idle = e?.reasons.find((r) => /Unbooked/.test(r.label));
  assert.ok(idle && idle.amount >= -4 - 1e-9, JSON.stringify(e?.reasons));
});
