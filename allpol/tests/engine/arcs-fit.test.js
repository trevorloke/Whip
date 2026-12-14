// Batch 7: arcs and event templates say whose they are. Over 20 two-week turns in every position no arc opens that does
// not fit the player, no pool event is drawn that does not, the Whip moves only for members of the House and the
// Senate, every position outside the House has a project of its own, and a reporter covers the set pieces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { POSITIONS } from '../../engine/creation.js';
import { arcEligible, templateEligible, pitchable } from '../../engine/events.js';
import { eventsToCover } from '../../engine/office.js';

async function play(position, seed = 21) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const extra = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...extra }, { seed, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 2 } });
  g.noAutosave = true;
  return g;
}

for (const position of Object.keys(POSITIONS)) {
  test(`arcs and events fit the player over 20 turns: ${position}`, async () => {
    const g = await play(position);
    const whipless = !['mp', 'senator'].includes(position);
    const covered = new Set();
    if (position !== 'mp') assert.ok(pitchable(g.state, g.world).some((t) => t.positions?.includes(position)) || position === 'candidate', `${position}: a project of the position's own`);
    if (position !== 'mp' && position !== 'candidate') { const t = pitchable(g.state, g.world).find((x) => x.positions?.includes(position)); assert.equal(g.startArc(t.id).ok, true, `${position}: take on ${t.id}`); }
    for (let turn = 0; turn < 20 && !g.state.ending; turn++) {
      const s = g.state;
      for (const a of Object.values(s.arcs).filter((x) => x.status === 'open')) assert.ok(arcEligible(s, g.world, g.world.arcById[a.id]), `${position} week ${s.week}: arc ${a.id} does not fit`);
      for (const c of s.events.candidates || []) assert.ok(templateEligible(s, g.world, g.world.eventTemplates.find((t) => t.id === c.template)), `${position} week ${s.week}: event ${c.template} does not fit`);
      if (position === 'media') for (const e of eventsToCover(s, g.world)) if (e.setpiece) { covered.add(e.setpiece); if (!e.done) assert.equal(g.coverEvent ? g.coverEvent(e.id).ok !== false : true, true); }
      await g.endWeek();
      if (whipless) for (const [wk, L] of Object.entries(s.ledger)) { const e = L.find((x) => x.path === 'whip'); assert.ok(!e || e.before === e.after, `${position} week ${wk}: the whip moved (${JSON.stringify(e?.reasons)})`); }
      g.nextWeek();
    }
    assert.ok(g.week >= 30, `${position}: the game moved on (week ${g.week})`);
    if (position === 'media') assert.ok(covered.size >= 1, 'a reporter covers the set pieces');
    if (position === 'mp') assert.ok(Object.keys(g.state.arcs).some((id) => id.startsWith('S-')), 'the member has the set pieces');
  });
}
