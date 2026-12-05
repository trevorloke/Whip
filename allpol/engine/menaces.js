// Rumour, Evidence, Nerve, Stigma and baggage (DESIGN §3.8, §4.3, §10A.2; ARCH §3 menaces.js). In M1a the
// menaces are fed only by baggage and NPC attacks; the §10A.2 thresholds are live.
import { BAGGAGE } from './rules/creation.js';
import { MENACE } from './rules/balance.js';
import { RUMOUR, EVIDENCE, RUMOUR_EFFECTS } from './rules/thresholds.js';
import { applyDelta, applyEffects } from './effects.js';
import { rngFor } from './rng.js';
import { clamp } from './util.js';

/** Weekly exposure growth, storylets and surfacing for each liability (Resolve step 9). Returns news. */
export function tickMenaces(state, world, { halfVariance = false } = {}) {
  const p = state.player;
  const out = { surfaced: [], storylets: [], crossings: [] };
  // nothing surfaces in the week of the December vote: that week belongs to the vote (player review); it waits a week
  const protectedNow = state.week <= (p.protectedUntil || 0) || (state.week === 28 && !state.flags?.december_vote_held);
  for (const L of p.liabilities) {
    const def = BAGGAGE[L.id];
    if (!def || L.surfaced || def.exposure == null) continue;
    let g = MENACE.exposureBase;
    if (p.meters.profile >= 70) g += MENACE.exposureProfile70; else if (p.meters.profile >= 40) g += MENACE.exposureProfile40;
    if (state.flags?.[`digging_${L.id}`]) g += MENACE.digging;
    L.exposure = clamp(L.exposure + g * (halfVariance ? 0.5 : 1), 0, 100);
    const rng = rngFor(state, 'menace', L.id);
    // storylets at 30 and 60 (weekly chance once past)
    for (const at of MENACE.storyletAt) {
      if (L.exposure >= at && !L.storyletsSeen.includes(at) && rng.chance(MENACE.storyletWeekly * 2)) {
        L.storyletsSeen.push(at);
        const st = (world.storylets || []).filter((s) => s.baggageId === L.id && !state.inbox.storylets.some((x) => x.id === s.id));
        if (st.length) { state.inbox.storylets.push({ id: st[0].id, week: state.week, baggageId: L.id }); out.storylets.push(st[0].id); }
      }
    }
    if (protectedNow) continue;
    if (L.exposure >= 100 || rng.chance(MENACE.surfaceRoll * (L.exposure / 100))) {
      L.surfaced = true; L.surfacedWeek = state.week;
      applyEffects(state, def.hit || {}, `Surfaced: ${def.label}`, { kind: 'event' });
      applyDelta(state, { path: 'rumour', amount: MENACE.rumourOnSurface, reason: `Surfaced: ${def.label}`, kind: 'event' });
      if (def.severity === 'major') p.accomplishmentsLog.push({ week: state.week, kind: 'scandal_major', id: L.id });
      out.surfaced.push(L.id);
      state.log.push({ week: state.week, type: 'baggage_surfaced', ref: L.id });
    }
  }
  // Rumour decays one point after 8 clean weeks, down to its floor
  if (!out.surfaced.length && !(state.queue || []).some((q) => q.kind === 'rumour')) p.menaces.cleanWeeks = (p.menaces.cleanWeeks || 0) + 1;
  else p.menaces.cleanWeeks = 0;
  if (p.menaces.cleanWeeks >= RUMOUR.decayCleanWeeks && p.menaces.rumour > (p.menaces.rumourFloor || 0)) {
    applyDelta(state, { path: 'rumour', amount: -1, reason: 'Eight quiet weeks', kind: 'system' });
    p.menaces.cleanWeeks = 0;
  }
  p.menaces.rumour = Math.max(p.menaces.rumour, p.menaces.rumourFloor || 0);
  out.crossings = thresholdEffects(state, world);
  return out;
}

/** §10A.2: apply effects on crossing each Rumour/Evidence level (once), and the ongoing ones. */
export function thresholdEffects(state, world) {
  const p = state.player, m = p.menaces;
  const crossed = (m.crossed ||= {});
  const out = [];
  for (const lvl of [3, 5, 7, 8, 10]) {
    const key = `r${lvl}`;
    if (m.rumour >= lvl && !crossed[key]) {
      crossed[key] = state.week;
      out.push({ meter: 'rumour', level: lvl });
      const eff = RUMOUR_EFFECTS[lvl];
      if (eff.caucusNow) applyDelta(state, { path: 'caucus', amount: eff.caucusNow, reason: 'Widely suspected', kind: 'event' });
      if (eff.stigma && !m.stigma.includes(eff.stigma)) { m.stigma.push(eff.stigma); m.rumourFloor = Math.max(m.rumourFloor || 0, lvl === 5 ? 1 : 2); }
      if (eff.donorsCut) p.money.donors.count = Math.round(p.money.donors.count * (1 - eff.donorsCut));
      if (eff.stepAside) { p.posts = p.posts.filter((x) => x.post === 'committee_member'); state.log.push({ week: state.week, type: 'step_aside' }); }
      if (eff.outOfCaucus) { p.outOfCaucus = state.week; state.log.push({ week: state.week, type: 'out_of_caucus' }); }
    } else if (m.rumour < lvl - 1 && crossed[key]) delete crossed[key];
  }
  if (m.rumour >= RUMOUR.suspected) applyDelta(state, { path: 'caucus', amount: -1, reason: 'Still widely suspected', kind: 'system' });
  if (p.outOfCaucus && m.rumour < RUMOUR.suspected) { delete p.outOfCaucus; state.log.push({ week: state.week, type: 'back_in_caucus' }); }
  p.money.donors.yieldMult = m.rumour >= 5 ? 0.75 : m.rumour >= 3 ? 0.9 : 1;
  if (p.bars?.donors?.collapsed) p.money.donors.yieldMult *= 0.5;
  for (const lvl of [EVIDENCE.investigation, EVIDENCE.charges]) {
    const key = `e${lvl}`;
    if (m.evidence >= lvl && !crossed[key]) {
      crossed[key] = state.week;
      out.push({ meter: 'evidence', level: lvl });
      if (lvl === EVIDENCE.investigation) applyDelta(state, { path: 'rumour', amount: 3, reason: 'An investigation opens', kind: 'event' });
      if (lvl === EVIDENCE.charges) { p.outOfCaucus = state.week; state.log.push({ week: state.week, type: 'charged' }); }
    }
  }
  return out;
}

/** The player answers a private storylet. */
export function respondStorylet(state, world, id, choiceId) {
  const i = state.inbox.storylets.findIndex((s) => s.id === id);
  if (i < 0) return { ok: false, error: 'No such storylet.' };
  const st = world.storyletById[id];
  const ch = st?.choices?.find((c) => c.id === choiceId);
  if (!ch) return { ok: false, error: 'Unknown choice.' };
  const L = state.player.liabilities.find((x) => x.id === st.baggageId);
  if (L && ch.exposure) L.exposure = clamp(L.exposure + ch.exposure, 0, 100);
  if (ch.money) state.player.money.personal += ch.money;
  if (ch.regard) state.queue.push({ kind: 'regard', ...ch.regard });
  state.inbox.storylets.splice(i, 1);
  state.log.push({ week: state.week, type: 'storylet', ref: id, choice: choiceId });
  return { ok: true };
}
