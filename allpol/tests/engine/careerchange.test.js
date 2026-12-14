// Careers batch 6, item 6: change careers. The character is kept, with consequences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asPosition } from './_helpers.js';
import { careerChoices, changeCareer } from '../../engine/careerchange.js';
import { nextDoor, shownBars } from '../../engine/careers.js';
import { nominationDoor } from '../../engine/office.js';
import { queueRegard, applyPendingRegard } from '../../engine/npc.js';

test('a reporter becomes a lobbyist: the same person, the same friends, and the Gallery remembers', async () => {
  const g = await asPosition('media', 3);
  for (let i = 0; i < 4; i++) { await g.endWeek(); g.nextWeek(); }
  const s0 = g.state, w = g.world;
  // somebody the reporter knows, and what they think of the reporter
  const friend = Object.keys(w.npcs || {}).find((id) => w.npcs[id]?.party === 'LIB') || Object.keys(s0.npcs)[0];
  queueRegard(s0, friend, 6, 'a fair story', { source: 'code' });
  applyPendingRegard?.(s0, w);
  const before = { name: s0.player.name, money: s0.player.money.personal, press: s0.player.meters.press, rolodex: g.view('rolodex').people.map((x) => `${x.id}:${x.regard?.value ?? ''}`).sort(), npcs: JSON.stringify(s0.npcs), outlet: s0.player.outlet };
  assert.equal(nominationDoor(s0, w).ok, false, 'a reporter must resign before seeking a nomination');
  const ch = careerChoices(s0, w);
  assert.ok(ch.ok && ch.options.some((o) => o.id === 'lobbyist'));
  assert.ok(ch.cost.some((x) => /will not have you back/.test(x)), 'the cost is shown before the move');
  const r = g.changeCareer('lobbyist');
  assert.equal(r.ok, true, r.error);
  const s = g.state, p = s.player;
  assert.equal(p.position, 'lobbyist');
  assert.equal(p.name, before.name, 'the same person');
  assert.equal(p.money.personal, before.money, 'the same money');
  assert.ok(p.meters.press <= before.press - 9.9, `the press standing penalty (${before.press} -> ${p.meters.press})`);
  assert.equal(JSON.stringify(s.npcs), before.npcs, 'what everyone thinks of you is unchanged');
  assert.deepEqual(g.view('rolodex').people.map((x) => `${x.id}:${x.regard?.value ?? ''}`).sort(), before.rolodex, 'the rolodex is kept');
  assert.equal(p.outlet, null);
  assert.equal(p.formerOutlets.find((x) => x.outlet === before.outlet)?.left, 'resigned');
  assert.ok(p.formerOutlets.find((x) => x.outlet === before.outlet).standing < 50, 'the old paper marks you down');
  assert.equal(p.careerHistory.at(-1).from, 'media');
  // the lobbyist's own ladder, patrons and objectives
  assert.equal(nextDoor(s, w).post, 'partner');
  assert.ok(shownBars(s).some((b) => b.id === 'clients'));
  assert.ok(!shownBars(s).some((b) => b.id === 'editor'));
  assert.ok(p.objectives.some((o) => o.patron === 'clients' && o.status === 'open'), 'the clients set this quarter\'s work');
  assert.ok(p.objectives.filter((o) => o.patron === 'editor').every((o) => o.status !== 'open'), 'the editor\'s work is set aside');
  // and the nomination is open now (batch 5's Seek the nomination)
  assert.equal(nominationDoor(s, w).ok, true);
  // back to the Gallery at the old paper: the editor remembers
  const back = g.changeCareer('media', { outlet: before.outlet });
  assert.equal(back.ok, true, back.error);
  assert.ok(g.state.player.patrons.editor <= 40, `the old editor remembers (${g.state.player.patrons.editor})`);
  await g.endWeek(); g.nextWeek();
});

test('a staffer who leaves loses the principal; an MP and a candidate cannot change careers from here', async () => {
  const g = await asPosition('staffer', 4);
  await g.endWeek(); g.nextWeek();
  const s = g.state;
  const loyal = s.player.meters.leader.loyalty, caucus = s.player.meters.caucus;
  const r = g.changeCareer('business');
  assert.equal(r.ok, true, r.error);
  assert.ok(g.state.player.meters.caucus < caucus && g.state.player.meters.leader.loyalty < loyal);
  assert.ok(g.state.player.careerHistory.at(-1).patron.now < g.state.player.careerHistory.at(-1).patron.was, 'the principal\'s regard is marked down');
  assert.equal(g.state.player.patrons?.principal, undefined, 'the principal is no longer a bar');
  for (let i = 0; i < 3; i++) { await g.endWeek(); g.nextWeek(); }
  assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), []);
  const mp = await asPosition('mp');
  assert.equal(mp.careerChoices().ok, false);
  assert.equal(mp.changeCareer('lobbyist').ok, false);
  const cand = await asPosition('candidate');
  assert.equal(cand.changeCareer('lobbyist').ok, false);
});
