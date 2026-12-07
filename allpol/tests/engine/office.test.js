// The MP's office (owner feedback 7 Dec): staff, constituent requests, staff review, the proposed schedule, travel,
// lobbyists, side quests, public appearances, conversation options and aide drafts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, text } from './_helpers.js';
import { travelFor } from '../../engine/office.js';

test('an MP has one riding staffer and one Hill staffer, and can hire, manage and replace them', async () => {
  const g = await game();
  const o = g.office();
  assert.ok(o.hasOffice && o.staff.riding && o.staff.hill);
  const r = g.openHiring('hill');
  assert.equal(r.applicants.length, 3);
  const h = g.hireStaff('hill', r.applicants[1].id);
  assert.ok(h.ok);
  assert.equal(g.office().staff.hill.name, r.applicants[1].name);
  assert.ok(g.manageStaff('riding', 'praise').ok);
});

test('the staff propose a schedule; it is never booked until the player accepts it', async () => {
  const g = await game();
  const o = g.office();
  assert.equal(o.proposal.status, 'proposed');
  assert.equal(g.state.player.hours.plan.length, 0);
  assert.ok(o.proposal.plan.length > 0);
  assert.ok(g.answerProposal(true).ok);
  assert.ok(g.state.player.hours.plan.length > 0);
});

test('constituent requests arrive and can be handled; written pieces get both staffers\' notes, oral ones do not', async () => {
  const g = await game({ seed: 3 });
  let req = g.office().requests[0];
  for (let i = 0; !req && i < 4; i++) { await g.endWeek(); g.nextWeek(); req = g.office().requests[0]; }
  assert.ok(req, 'a request arrives within a few weeks');
  const r = g.handleRequest(req.id, 'call');
  assert.ok(r.ok && ['solved', 'failed'].includes(r.status));
  const id = g.newDocument('press_release');
  const rev = g.staffReview(id, text(60));
  assert.equal(rev.notes.length, 2);
  assert.ok(g.aideDraft(id).text.includes('FOR IMMEDIATE RELEASE'));
  const so = g.newDocument('caucus_speech');
  assert.equal(g.staffReview(so, text(60)), null);
});

test('travel time depends on distance: Ottawa commutes, BC and the North take most of a day', async () => {
  const g = await game();
  const rs = g.world.ridings;
  const ott = rs.find((r) => r.name === 'Ottawa Centre');
  const bc = rs.find((r) => r.prov === 'BC' && r.setting === 'rural');
  const nt = rs.find((r) => r.prov === 'NT');
  assert.equal(ott.travelBand, 0);
  assert.ok(travelFor(bc).hours >= 9 && travelFor(nt).hours > travelFor(bc).hours);
});

test('public appearances, lobbyists with a visible ledger, side quests and reply options', async () => {
  const g = await game({ seed: 5 });
  const a = g.holdAppearance('press_conference', { topic: 'the plant' });
  assert.ok(a.ok && typeof a.pressCame === 'boolean');
  assert.equal(g.holdAppearance('press_conference').ok, false);
  let ask = g.office().lobby.open[0];
  for (let i = 0; !ask && i < 6; i++) { await g.endWeek(); g.nextWeek(); ask = g.office().lobby.open[0]; }
  assert.ok(ask);
  const r = g.answerLobbyist(ask.id, 'agree');
  assert.ok(r.ok && r.effects.length);
  assert.equal(g.office().lobby.ledger[0].how, 'agree');
  assert.ok(g.office().quests.some((q) => q.commitment));
  assert.ok(g.takeQuest('q_members').ok);
  const t = g.openThread({ npcId: Object.keys(g.world.npcs).find((k) => k !== g.state.player.id && g.openThread), channel: 'phone', topic: 'the bridge' });
  if (t?.threadId) assert.equal(g.responseOptions(t.threadId).length, 4);
});
