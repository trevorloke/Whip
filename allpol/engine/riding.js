// The riding (DESIGN §4.1, §5.1; ARCH §3 riding.js): casework queue, association, donors and the money pots,
// health/stress/family drift, and the doorstep facts the world turn words into the one-line doorstep read.
import { CASES } from './rules/activities.js';
import { RIDING, NMR } from './rules/balance.js';
import { applyDelta, ledgerFor } from './effects.js';
import { rngFor } from './rng.js';
import { isSitting } from './time.js';
import { clamp, round } from './util.js';

const CASE_KINDS = ['immigration', 'pension', 'unemployment_insurance', 'veterans', 'passport', 'tax', 'post_office', 'farm_credit'];

export function initRiding(state, world) {
  const rng = rngFor(state, 'riding-init');
  const q = state.player.caseQueue;
  for (let i = 0; i < RIDING.caseStart; i++) q.push({ id: `case_0_${i}`, week: 1, kind: rng.pick(CASE_KINDS), story: false });
}

/** Weekly riding tick (Resolve step 13). */
export function tickRiding(state, world, { halfVariance = false } = {}) {
  const p = state.player;
  const r = world.ridingById[p.ridingId];
  const rng = rngFor(state, 'riding');
  // casework grows; the constituency staff clear some; aged cases cost Local
  const grow = rng.int(CASES.growMin, CASES.growMax) + (r.setting === 'urban' ? CASES.urbanExtra : 0);
  for (let i = 0; i < grow; i++) p.caseQueue.push({ id: `case_${state.week}_${i}`, week: state.week, kind: rng.pick(CASE_KINDS), story: rng.chance(0.05) });
  const staff = (p.staff.constituency || []).length * CASES.staffClear;
  p.caseQueue.splice(0, Math.min(staff, p.caseQueue.length));
  const aged = p.caseQueue.filter((c) => state.week - c.week >= CASES.ageWeeks).length;
  if (aged) applyDelta(state, { path: 'local', amount: Math.max(CASES.agedCap, aged * CASES.agedLocal), reason: `${aged} cases older than a month`, source: 'riding', kind: 'system' });
  // association health decays without executive work
  const exec = (p.hours.plan || []).some((a) => a.activityId === 'riding_exec' && a.hours > 0);
  if (!exec) applyDelta(state, { path: 'association', amount: -RIDING.associationDecay, reason: 'No executive meeting this week', source: 'riding', kind: 'system' });
  // donors churn 10% a year; confidence drifts to 50
  const d = p.money.donors;
  d.count = Math.max(0, d.count - d.count * (RIDING.donorChurnYear / 52));
  d.confidence = clamp(d.confidence + (50 - d.confidence) * 0.03, 0, 100);
  // money: indemnity in, living costs out; riding account: passive giving minus office extras
  p.money.personal = Math.round(p.money.personal + RIDING.indemnityWeekly - RIDING.livingWeekly);
  p.money.riding = Math.round(p.money.riding + d.count * d.avgGift * 0.004 * (d.yieldMult ?? 1) - RIDING.officeWeekly);
  // Local drifts gently toward 50 (memory fades both ways)
  const pull = (RIDING.localDriftTo - p.meters.local) * RIDING.localDriftRate;
  if (Math.abs(pull) > 0.01) applyDelta(state, { path: 'local', amount: pull, reason: 'Memories fade', source: 'riding', kind: 'system' });
  // health, stress, family (§4.4)
  if (p.meters.stress > 75) applyDelta(state, { path: 'health', amount: -1, reason: 'Stress above 75', kind: 'system' });
  else if (p.meters.stress < 40 && p.meters.health < 85) applyDelta(state, { path: 'health', amount: 0.5, reason: 'Rested', kind: 'system' });
  if (p.family !== 'single' && isSitting(world, state.week)) applyDelta(state, { path: 'family', amount: -(1 + (r.travelBand || 0) / 4), reason: 'Away in Ottawa', kind: 'system' });
  // burnout: stress at 100 for 3 weeks (reported by sims)
  p.stressHistory.push(round(p.meters.stress, 1));
  if (p.stressHistory.length > 6) p.stressHistory.shift();
  if (!p.burnout && p.stressHistory.slice(-3).length === 3 && p.stressHistory.slice(-3).every((x) => x >= 99.5)) { p.burnout = state.week; state.log.push({ week: state.week, type: 'burnout' }); }
  // NMR: after 4 consecutive holds, Local −2 a week
  if (p.nmr.consecutive >= NMR.missedForPenalty) applyDelta(state, { path: 'local', amount: NMR.localPenalty, reason: 'The absentee MP', kind: 'system' });
  // association president's mood for the bars
  p.association.health = clamp(p.association.health, 0, 100);
}

/** Code facts for the doorstep read: the biggest Local movers this week. */
export function doorstepFacts(state, world) {
  const L = ledgerFor(state);
  const e = L.find((x) => x.path === 'local');
  const r = world.ridingById[state.player.ridingId];
  if (!e || !e.reasons.length) return { text: `Quiet week on the doorsteps of ${r.name}.`, tone: 'neutral', reasons: [] };
  const top = [...e.reasons].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 2);
  const tone = e.after - e.before > 0.5 ? 'up' : e.after - e.before < -0.5 ? 'down' : 'flat';
  return { text: `${r.name}: ${top.map((t) => `${t.label} (${t.amount > 0 ? '+' : ''}${round(t.amount, 1)})`).join('; ')}`, tone, reasons: top };
}
