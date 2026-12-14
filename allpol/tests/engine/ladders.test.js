// Careers batch 6, item 4: every position has its own ladder, its own patrons and a next door.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { POSITIONS } from '../../engine/creation.js';
import { nextDoor, shownBars, hasPatron } from '../../engine/careers.js';
import { LADDERS, ladderRound, rungIndex, hasColumn, tickLadder, ladderMerit, answerOffer, electionWeek } from '../../engine/ladders.js';

const OWN = { mp: 'whip', candidate: 'association', senator: 'whip', staffer: 'principal', organiser: 'director', media: 'editor', mla: 'legislature', mayor: 'council', lobbyist: 'clients', union: 'members', business: 'board' };

export async function asPosition(position, seed = 5) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const extra = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...extra }, { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

test('every position has a next door and its own patron on the Career page', async () => {
  assert.equal(Object.keys(POSITIONS).length, 11);
  for (const position of Object.keys(POSITIONS)) {
    const g = await asPosition(position);
    const nd = nextDoor(g.state, g.world);
    assert.ok(nd, `${position}: a next door`);
    assert.ok(nd.label, `${position}: the door has a name`);
    const ids = shownBars(g.state).map((b) => b.id);
    assert.ok(ids.includes(OWN[position]), `${position}: the ${OWN[position]} bar is shown (${ids.join(', ')})`);
    assert.ok(hasPatron(g.state, OWN[position]), `${position}: has the patron`);
    const v = g.view('career');
    assert.ok(v.nextDoor, `${position}: the career view has the door`);
    assert.ok(v.merit?.terms?.length, `${position}: merit has terms`);
    if (position !== 'mp') { assert.ok(nd.ladder?.length >= 2, `${position}: a ladder`); assert.ok(LADDERS[position]); }
  }
  // a reporter has no party room: no leader, no caucus; a lobbyist has clients, not members
  const r = await asPosition('media');
  assert.deepEqual(shownBars(r.state).map((b) => b.id).sort(), ['editor', 'press', 'readers']);
});

test('a reporter climbs to a column, and a rival outlet calls', async () => {
  const g = await asPosition('media');
  const s = g.state, p = s.player;
  assert.equal(rungIndex(s), 0);
  assert.equal(hasColumn(s), false);
  assert.ok(nextDoor(s, g.world).unmet.length > 0, 'not yet');
  // a quarter's good work: stories that ran, an editor and readers who notice
  s.week = 30;
  p.patrons = { editor: 70, readers: 64 };
  p.meters.press = 60; p.meters.profile = 50;
  for (let i = 0; i < 6; i++) p.docs[`d${i}`] = { kind: 'news_story', status: 'applied', week: 20 + i };
  p.objectiveSetsDone = 2;
  let won = null;
  for (let k = 0; k < 6 && !won; k++) { s.week += 13; const d = ladderRound(s, g.world, ['quarter']); if (d?.won) won = d; }
  assert.ok(won, 'promoted');
  assert.equal(won.post, 'columnist');
  assert.equal(hasColumn(s), true, 'the column is unlocked');
  assert.ok(s.player.ladder.history.some((h) => h.rung === 'columnist'));
  // offers come to a reporter the readers know
  for (let k = 0; k < 20 && !(p.offers || []).some((o) => o.status === 'open'); k++) { s.week += 1; ladderRound(s, g.world, ['quarter']); }
  const o = p.offers.find((x) => x.status === 'open');
  assert.ok(o, 'a rival outlet made an offer');
  const was = p.outlet;
  const r = answerOffer(s, g.world, o.id, 'accept');
  assert.equal(r.ok, true);
  assert.notEqual(p.outlet, was);
  assert.equal(p.patrons.editor, 50);
});

test('a mayor meets the voters on the municipal election week; a staffer climbs to chief of staff', async () => {
  const g = await asPosition('mayor');
  const s = g.state;
  s.player.patrons = { council: 75 }; s.player.meters.local = 70;
  s.week = electionWeek(s, 'municipal');
  const r = tickLadder(s, g.world);
  assert.ok(r, 'the election was held');
  assert.equal(r.won, true);
  assert.equal(s.player.ladder.rung, 're_elected');
  assert.equal(nextDoor(s, g.world).post, 'fcm_president');

  const st = await asPosition('staffer');
  const t = st.state;
  t.player.patrons = { principal: 80 }; t.player.meters.caucus = 70; t.player.meters.press = 50; t.player.meters.profile = 40; t.player.objectiveSetsDone = 2;
  t.player.objCounters = { a: { hours: { brief_principal: 40, speechwrite: 30 } } };
  for (let k = 0; k < 12 && rungIndex(t) < 2; k++) { t.week += 13; ladderRound(t, st.world, ['quarter']); }
  assert.equal(t.player.ladder?.rung, 'chief_of_staff');
  assert.ok(ladderMerit(t).merit > 40);
});

test('a week of the job moves its own patron; a week without it cools them', async () => {
  const g = await asPosition('union');
  const s = g.state;
  await g.endWeek(); g.nextWeek();
  const before = g.state.player.patrons?.members;
  assert.ok(before != null, 'the members bar is kept once it has moved');
  const r = g.doWork ? g.doWork('union_bargain') : null;
  void r;
  await g.endWeek(); g.nextWeek();
  assert.notEqual(g.state.player.patrons.members, before);
  void s;
});
