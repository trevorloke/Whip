// The second gap batch (owner feedback 7 Dec): casing of places, the riding put off, hear-hear with real effects,
// the editor's desk, interviews that feed the story, narrated position work, lobbyists for every position, named
// candidates who persist, scripted history gated on the game, and the obituary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld, playTo } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { lowerKeep, properPlace } from '../../engine/util.js';

export async function as(position, extra = {}, opts = {}) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const pos = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...pos, ...extra }, { seed: opts.seed ?? 21, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: opts.turnWeeks ?? 1 } });
  g.noAutosave = true;
  return g;
}

test('B7: titles dropped into a sentence keep the capitals of provinces, regions and institutions', async () => {
  assert.equal(lowerKeep('National unity and Quebec'), 'national unity and Quebec');
  assert.equal(lowerKeep('The Crow Rate'), 'the Crow rate');
  assert.equal(lowerKeep('Petro-Canada and the NDP'), 'Petro-Canada and the NDP');
  assert.equal(properPlace('quebec'), 'Quebec');
  assert.equal(properPlace('bc'), 'BC');
  const g = await game({ seed: 3 });
  await playTo(g, 4);
  const brief = g.view('polls');
  const text = Object.values(brief.advice).map((a) => a.text).join(' ');
  assert.doesNotMatch(text, /\b(quebec|ontario|alberta|canada|ottawa)\b/, 'no province in lower case in the advice');
  assert.match(JSON.stringify(brief.advice) + lowerKeep(brief.issues.find((i) => /Quebec/.test(i.title))?.title || 'Quebec'), /Quebec/);
});

test('B5: a riding put off is no riding at all, and choosing later from My Office works', async () => {
  const g = await as('organiser');
  const s = g.state, p = s.player;
  assert.equal(p.ridingDeferred, true);
  const local0 = p.meters.local, assoc0 = p.association.health;
  // nothing local accrues, by any route
  const { applyDelta } = await import('../../engine/effects.js');
  assert.equal(applyDelta(s, { path: 'local', amount: 5, reason: 'test' }), 0);
  assert.equal(applyDelta(s, { path: 'association', amount: -5, reason: 'test' }), 0);
  const riding = g.view('riding');
  assert.equal(riding.none, true); assert.equal(riding.riding.id, null); assert.match(riding.riding.name, /No riding/);
  assert.equal(g.view('desk').bars.find((b) => b.id === 'riding').none, true);
  const acts = g.view('desk').hours.available || (await import('../../engine/activities.js')).availableActivities(s, g.world);
  const bound = acts.filter((a) => ['events_circuit', 'door_knock', 'coffee_row', 'canvass'].includes(a.id));
  assert.ok(bound.length && bound.every((a) => !a.available && /riding/.test(a.why)), 'riding work is closed without a riding');
  const sp = g.office();
  assert.equal(sp.ridingDeferred, true);
  const r1 = g.holdAppearance('speech', { topic: 'interest rates' });
  assert.equal(r1.ok, true); assert.ok(!r1.effects.some((e) => e.path === 'local'), 'a speech moves nothing at home');
  for (let i = 0; i < 3; i++) { await g.endWeek(); g.nextWeek(); }
  assert.equal(g.state.player.meters.local, local0, 'local never moved'); assert.equal(g.state.player.association.health, assoc0); assert.equal(g.state.player.caseQueue.length, 0);
  assert.doesNotMatch(JSON.stringify(g.gmPayload?.('world_turn') || {}), /Ottawa Centre/);
  // choosing later
  const target = g.world.ridings.find((r) => r.winner1979 === 'LIB' && r.prov === 'NS');
  const res = g.chooseRiding(target.id);
  assert.equal(res.ok, true); assert.match(res.text, new RegExp(target.name.split('—')[0]));
  assert.equal(g.state.player.ridingDeferred, false); assert.equal(g.state.player.ridingId, target.id);
  assert.equal(g.view('riding').riding.name, target.name);
  assert.ok(applyDelta(g.state, { path: 'local', amount: 2, reason: 'test' }) > 0, 'local accrues once a riding is chosen');
  assert.equal(g.chooseRiding(target.id).ok, false, 'chosen once');
  await g.endWeek(); g.nextWeek();
  assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), []);
});

test('B6: applause for the player\'s piece is real (capped), and the player\'s own hear-hear lends to a side and an issue; the turn report shows both', async () => {
  const g = await game({ seed: 9, judge: 4 });
  const { text } = await import('./_helpers.js');
  const id = g.newDocument('press_release');
  const res = await g.submitDocument(id, { text: text(200), title: 'Petro-Canada must stay' });
  assert.ok(res.band);
  const doc = g.state.player.docs[id];
  assert.ok(doc.applause && doc.applause.count > 0, 'the piece drew applause when it was judged');
  assert.ok(doc.applause.by.every((n) => g.world.npcs[n].party === g.state.player.party), 'colleagues applaud by name');
  // the player applauds a colleague in a thread about a live issue
  const issue = g.world.issues.find((i) => (!i.live || i.live <= g.state.date) && (!i.until || i.until >= g.state.date));
  const mp = Object.values(g.world.npcs).find((n) => n.ridingId && n.party === 'PC').id;
  const r = g.hearHear({ postId: 'pp1', authorId: mp, title: issue.title });
  assert.equal(r.party, 'PC'); assert.equal(r.issueId, issue.id);
  const drivers0 = g.state.polls.drivers.length;
  const wrap = await g.endWeek();
  const rep = g.view('wrap').applause;
  assert.ok(rep, 'the turn report carries the applause');
  const got = rep.received.find((x) => x.docId === id);
  assert.ok(got && got.count === doc.applause.count);
  assert.ok(got.fx.some((e) => e.label === 'Profile' && e.amount > 0 && e.amount <= 0.5), 'prominence, capped');
  assert.ok(got.fx.some((e) => e.label === 'Caucus' && e.amount > 0 && e.amount <= 0.4), 'the room, capped');
  assert.equal(rep.given.length, 1); assert.ok(rep.given[0].issue.amount > 0);
  assert.ok(g.state.polls.issueTrust[issue.id].PC > 0, 'the side is trusted a little more on the issue');
  assert.ok(rep.side.some((s) => s.party === 'PC' && s.amount > 0 && s.amount <= 0.04), 'the side\'s standing, capped');
  assert.ok(g.state.polls.drivers.length > drivers0 || g.state.polls.drivers.some((d) => d.source === 'applause'));
  assert.ok(rep.lines.length >= 2 && rep.lines.every((l) => /Hear, hear|applause/.test(l)));
  assert.ok(g.state.ledger[wrap.week || g.state.week].some((e) => e.reasons.some((x) => /Hear, hear! from/.test(x.label))), 'the ledger names it');
  void wrap;
});
