// Batch 8: public appearances that fit the position. The venue is named by position (no 'foyer' scrum for a mayor;
// the City Hall steps, the union hall, the legislature foyer); a staffer briefs the Gallery on background and drafts
// for the principal under the principal's name, sharing the credit and the blame; a lobbyist holds a press conference
// with a client and testifies before a committee, and the client's file moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, ARCH } from '../engine/_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { regard } from '../../engine/npc.js';

async function as(position, extra = {}) {
  const world = await getWorld();
  const g = await newGame(world, { ...applyArchetype(world, ARCH), position, ridingId: null, ridingDeferred: true, ...extra }, { seed: 7, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

test('the venue fits the position: no foyer scrum for a mayor, the legislature foyer for an MLA, the union hall', async () => {
  const label = async (position, id) => (await as(position)).office().appearances.find((a) => a.id === id)?.label || '';
  const mayor = await as('mayor');
  for (const a of mayor.office().appearances) assert.doesNotMatch(a.label, /foyer|House|National Press Theatre/i, `mayor: ${a.label}`);
  assert.match(await label('mayor', 'scrum'), /City Hall steps/);
  assert.match(await label('mla', 'scrum'), /legislature foyer/);
  assert.match(await label('union', 'press_conference'), /union hall/);
  const r = mayor.holdAppearance('scrum', { topic: 'the arena roof' });
  assert.equal(r.ok, true, r.error);
  assert.doesNotMatch(r.text, /foyer/);
});

test('staffers and lobbyists each have at least two appearances of their own, and they do what they say', async () => {
  const st = await as('staffer', { life: { job: 'leader' } });
  const sa = st.office().appearances.map((a) => a.id);
  assert.ok(sa.includes('background') && sa.includes('ghost'), sa.join(','));
  assert.ok(!sa.includes('press_conference') && !sa.includes('scrum'), 'a staffer does not hold the principal\'s press conference');
  const pr = st.state.player.work.principalNpcId;
  const before = regard(st.state, st.world, pr);
  const r = st.holdAppearance('ghost', { topic: 'the energy price' });
  assert.equal(r.ok, true, r.error);
  assert.match(r.text, new RegExp(`under ${st.state.player.work.principalName}'s name`));
  assert.notEqual(regard(st.state, st.world, pr), before, 'the credit or the blame is shared with the principal');
  assert.equal(st.holdAppearance('background', { topic: 'the budget' }).ok, true);
  assert.equal(st.holdAppearance('press_conference', {}).ok, false);
  const lo = await as('lobbyist');
  const la = lo.office().appearances.map((a) => a.id);
  assert.ok(la.includes('client_presser') && la.includes('testimony'), la.join(','));
  const c0 = lo.office().lobby.book.clients[0];
  const t = lo.holdAppearance('testimony', { topic: c0.file });
  assert.equal(t.ok, true, t.error);
  assert.match(t.text, /the file stands at/);
  assert.ok(lo.office().lobby.book.clients.some((c) => c.log.some((l) => /Testimony/.test(l.name))), 'the testimony is in the client\'s log');
});
