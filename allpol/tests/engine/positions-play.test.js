// The final pass (owner: test from many angles): every position plays several two-week turns at the desk (no AI),
// through a leadership race and a general election, opening every view and every live scene and taking every turn
// that is offered. Nothing may throw, and the state must stay sound.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { POSITIONS } from '../../engine/creation.js';
import { openRace, callElection } from '../../engine/continuity.js';

const VIEWS = ['desk', 'intray', 'threads', 'house', 'caucus', 'riding', 'rolodex', 'pulse', 'map', 'chamber', 'career', 'feed', 'papers', 'gossip', 'hansard', 'settings', 'diary', 'polls', 'elections'];

function scenes(g, label) {
  const s = g.state;
  for (const v of VIEWS) assert.doesNotThrow(() => g.view(v), `${label}: view ${v} (week ${s.week})`);
  assert.doesNotThrow(() => g.office(), `${label}: office`);
  const on = g.live();
  for (const x of on) assert.ok(x.href && x.label && x.note, `${label}: a live entry is complete`);
  const qp = g.live('qp');
  if (qp.sitting && !qp.done && s.phase === 'open') { const r = g.liveAct('qp', qp.turn.options[s.week % qp.turn.options.length].id); assert.equal(r.ok, true, `${label}: QP turn: ${r.error}`); assert.ok(g.live('qp').done); }
  for (const r0 of s.races || []) {
    const rs = g.live('race', r0.id);
    assert.ok(rs.candidates.length >= 2, `${label}: race candidates`);
    if (rs.mine.canEndorse && s.week % 2) assert.equal(g.endorse(rs.candidates[0].id).ok, true);
    for (const a of rs.mine.actions) if (!g.live('race', r0.id).mine.acted) assert.equal(g.liveAct('race', a.id, null, r0.id).ok, true, `${label}: race act ${a.id}`);
  }
  const camp = g.live('campaign');
  if (camp) { if (camp.mine.plan) g.liveAct('campaign', 'plan', 'statesman'); if (camp.mine.after) assert.equal(g.liveAct('campaign', camp.mine.after[0].id).ok, true, `${label}: debate night`); }
  const nom = g.live('nomination');
  if (nom?.kind === 'contest' && s.phase === 'open') { assert.equal(g.liveAct('nomination', 'sell').ok, true, `${label}: nomination`); g.liveAct('nomination', 'speech', 'local'); }
  if (nom?.kind === 'lost') assert.equal(g.liveAct('nomination', 'another').ok, true);
}

for (const position of Object.keys(POSITIONS)) {
  test(`desk-mode play: ${position}, twelve turns with a leadership race and a general election`, async () => {
    const world = await getWorld();
    const base = applyArchetype(world, 'pc_peterborough_teacher');
    const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
    const extra = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
    const g = await newGame(world, { ...base, ...extra }, { seed: 21, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 2 } });
    g.noAutosave = true;
    for (let turn = 0; turn < 12 && !g.state.ending; turn++) {
      if (turn === 2) openRace(g.state, g.world, g.state.player.party, { weeks: 5 });
      if (turn === 3) openRace(g.state, g.world, 'LIB', { weeks: 4 });
      if (turn === 6) callElection(g.state, g.world, { weeks: 6 });
      scenes(g, position);
      const wrap = await g.endWeek();
      assert.ok(wrap, `${position}: a wrap`);
      assert.doesNotThrow(() => g.view('wrap'), `${position}: wrap view`);
      scenes(g, `${position} (wrap)`);
      assert.deepEqual(g.invariants().filter((x) => !x.startsWith('plan')), [], `${position}: invariants, week ${g.week}`);
      g.nextWeek();
    }
    assert.ok(g.week >= 12, `${position}: the game moved on (week ${g.week})`);
    assert.ok(g.state.elections?.some((e) => e.kind === 'general'), `${position}: the election was held`);
    assert.ok(g.state.races.some((r) => r.status === 'decided' && r.ballots.length), `${position}: a convention was held`);
  });
}
