// Shared helpers for the engine tests: one world per process; games driven through the real Game API with MockGM.
import { loadWorld, newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { weekStart } from '../../engine/time.js';
import { tickContinuity } from '../../engine/continuity.js';

let worldP = null;
export const getWorld = () => (worldP ||= loadWorld());
export const ARCH = 'pc_peterborough_teacher';

/**
 * A new game (week 1, open). opts: {seed, archetype, judge (0–4 number), desk, settings, rules}. rules: 'old' as every game
 * has been until now, or 'new' for the claims, the desk and the count (engine/steps.js newWeek).
 */
export async function game({ seed = 7, archetype = ARCH, judge = null, desk = judge == null, settings = {}, rules = 'old' } = {}) {
  const world = await getWorld();
  const g = await newGame(world, applyArchetype(world, archetype), { seed, rules, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1, ...settings }, mockOptions: { desk, judgePolicy: judge == null ? null : () => judge } });
  g.noAutosave = true;
  return g;
}
/** Hold weeks until the open phase of `week` (or the ending). */
export async function holdTo(g, week) {
  while (g.week < week && !g.state.ending) { await g.holdWeek(); if (g.state.ending) break; g.nextWeek(); }
  return g;
}
/** Play n fortnights by the new rules, on the staff's suggested week. `each(g)` runs at the open desk; a pause is gone on from. */
export async function fortnights(g, n, each = null) {
  const pauses = [];
  for (let i = 0; i < n && !g.state.ending; i++) {
    g.useSuggestion();
    if (each) await each(g, i);
    let r = await g.endFortnight();
    for (let k = 0; r?.pause && k < 6; k++) { pauses.push(r); r = await g.endFortnight(); }
    if (!g.state.ending) g.nextWeek();
  }
  return pauses;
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


/** A new game in a position outside (or inside) the House, as the Builder makes one (careers batch 6). opts: {rules, settings}. */
export async function asPosition(position, seed = 5, { rules = 'old', settings = {} } = {}) {
  const world = await getWorld();
  const base = applyArchetype(world, ARCH);
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const extra = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...extra }, { seed, rules, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1, ...settings }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

/**
 * Drive `years` of the world as the weekly resolve moves it, without the player's own week (batch 9): continuity
 * (elections, races, the lifecycle), the economy, and the institutions' week. `each(year)` runs at every year's end.
 */
export async function driveWorld(g, years, each = null) {
  const s = g.state, w = g.world;
  const { tickEconomy } = await import('../../engine/econ.js');
  const { openInstitutions } = await import('../../engine/institutions.js');
  const lr = await import('../../engine/issuegen.js').catch(() => null);
  const { tickPartySystem } = await import('../../engine/parties.js');
  const { isFirstWeekOfMonth } = await import('../../engine/time.js');
  for (let i = 0; i < 52 * years; i++) {
    s.week++; s.date = weekStart(s.week);
    if (isFirstWeekOfMonth(s.week)) tickPartySystem(s, w);
    tickContinuity(s, w);
    tickEconomy(s, w);
    if (lr?.tickIssues) lr.tickIssues(s, w);
    openInstitutions(s, w);
    if (s.week % 52 === 0 && each) each(+s.date.slice(0, 4));
  }
  return g;
}
