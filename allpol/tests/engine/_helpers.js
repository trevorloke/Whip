// Shared helpers for the engine tests: one world per process; games driven through the real Game API with MockGM.
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { weekStart } from '../../engine/time.js';
import { tickContinuity } from '../../engine/continuity.js';

let worldP = null;
export const getWorld = () => (worldP ||= loadWorld());
export const ARCH = 'pc_peterborough_teacher';

/** A new game (week 1, open). opts: {seed, archetype, judge (0–4 number), desk, settings}. */
export async function game({ seed = 7, archetype = ARCH, judge = null, desk = judge == null, settings = {} } = {}) {
  const world = await getWorld();
  const g = await newGame(world, applyArchetype(world, archetype), { seed, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1, ...settings }, mockOptions: { desk, judgePolicy: judge == null ? null : () => judge } });
  g.noAutosave = true;
  return g;
}
/** Hold weeks until the open phase of `week` (or the ending). */
export async function holdTo(g, week) {
  while (g.week < week && !g.state.ending) { await g.holdWeek(); if (g.state.ending) break; g.nextWeek(); }
  return g;
}
/** Play weeks with the default plan (no writing) until the open phase of `week`. */
export async function playTo(g, week, each = null) {
  while (g.week < week && !g.state.ending) { if (each) await each(g); await g.endWeek(); if (g.state.ending) break; g.nextWeek(); }
  return g;
}
export const text = (n = 30) => Array.from({ length: n }, (_, i) => ['Peterborough', 'families', 'deserve', 'a', 'fair', 'deal', 'on', 'prices', 'and', 'jobs'][i % 10]).join(' ') + '.';

/** Drive `years` of weeks through the continuity hook; `each(year)` runs at every year's end. */
export async function drive(g, years, each = null) {
  const s = g.state, w = g.world;
  const out = { byes: [] };
  for (let i = 0; i < 52 * years; i++) {
    s.week++; s.date = weekStart(s.week);
    const r = tickContinuity(s, w);
    for (const b of r.byElections || []) out.byes.push({ week: s.week, year: +s.date.slice(0, 4), ridingId: b.ridingId });
    if (s.week % 52 === 0 && each) each(+s.date.slice(0, 4));
  }
  return out;
}

