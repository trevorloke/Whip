// A two-week turn may wait minutes for the game master. A page that is closed or reloaded in the middle must come back
// to the desk as it stood, with the plan: a save never holds a turn of which only the first week is done.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, newGame, loadGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';

const world = await loadWorld();
/** A game at its first desk whose game master does not answer the end of a turn until answer() is called. */
async function waitingGame() {
  const store = memoryStore();
  const g = await newGame(world, applyArchetype(world, 'pc_peterborough_teacher'), { seed: 8, gmMode: 'desk', store });
  let answer, asked;
  const reached = new Promise((r) => { asked = r; });
  const held = new Promise((r) => { answer = r; });
  const call = g.gm.call.bind(g.gm);
  g.gm.call = async (kind, ...rest) => { if (kind === 'world_turn') { asked(); await held; } return call(kind, ...rest); };
  g.autosaveMs = 5;
  return { g, store, reached, answer };
}
const later = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Wait for the save itself, not for a time: on a busy machine a save of 5 ms takes far longer. */
const saved = async (store) => { for (let i = 0; i < 500 && !(await store.get('auto')); i++) await later(10); };
const reopened = (store) => loadGame(world, 'auto', { store, gmMode: 'desk' });

test('a page closed while a turn is written comes back to the whole turn, with the last change at the desk', async () => {
  const { g, store, reached, answer } = await waitingGame();
  const week = g.state.week;
  const plan = g.view('desk').hours.suggested.slice(0, 2).map((a) => ({ activityId: a.activityId, hours: a.hours }));
  assert.ok(g.setPlan(plan).ok && plan.length, 'a plan');   // its save is still waiting when the turn ends
  assert.ok(g.pairsNext(), 'the turn covers two weeks');
  const end = g.endWeek();
  await reached;
  await later(30);                                // longer than any waiting save
  await g.flushAutosave();                        // the page is hidden or closed
  await g.flushAutosave(true);
  const back = await reopened(store);
  assert.equal(back.state.week, week, 'the save is at the desk of the first week');
  assert.equal(back.state.phase, 'open');
  assert.deepEqual(back.state.player.hours.plan, plan, 'with the plan as it stood');
  // the same turn, ended again after the reload, covers both weeks and has its review
  const wrap = await back.endWeek();
  assert.deepEqual(back.state.lastWrap.turnWeeks, [week, week + 1]);
  assert.equal(wrap.week, week + 1);
  // and the page that stayed open is saved when its turn is whole
  answer();
  await end;
  const whole = await reopened(store);
  assert.equal(whole.state.phase, 'wrap');
  assert.deepEqual(whole.state.lastWrap.turnWeeks, [week, week + 1]);
});

test('a turn that breaks off leaves saving on: the next change at the desk is kept', async () => {
  const { g, store } = await waitingGame();
  g.gm.call = async (kind) => { throw new Error(`broken on purpose: ${kind}`); };
  await assert.rejects(g.endWeek(), /broken on purpose/);
  assert.equal(g.midTurn, false);
  g.changed();
  await saved(store);
  const back = await reopened(store);
  assert.equal(back.state.week, g.state.week);
});
