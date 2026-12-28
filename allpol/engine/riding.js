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
  if (p.ridingDeferred) {
    // no riding chosen: no cases arrive, no association meets, nothing at home fades. Only the person's own life runs.
    p.caseQueue.length = 0;
    const d0 = p.money.donors;
    d0.confidence = clamp(d0.confidence + (50 - d0.confidence) * 0.03, 0, 100);
    p.money.personal = Math.round(p.money.personal + RIDING.indemnityWeekly - RIDING.livingWeekly);
    if (p.meters.stress > 75) applyDelta(state, { path: 'health', amount: -1, reason: 'Stress above 75', kind: 'system' });
    else if (p.meters.stress < 40 && p.meters.health < 85) applyDelta(state, { path: 'health', amount: 0.5, reason: 'Rested', kind: 'system' });
    p.stressHistory.push(round(p.meters.stress, 1));
    if (p.stressHistory.length > 6) p.stressHistory.shift();
    if (!p.burnout && p.stressHistory.slice(-3).length === 3 && p.stressHistory.slice(-3).every((x) => x >= 99.5)) { p.burnout = state.week; state.log.push({ week: state.week, type: 'burnout' }); }
    return;
  }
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
  // batch 7: near the top, the riding expects more each week: what was a favour last year is the least it asks now
  if (p.meters.local > RIDING.localExpectFrom) applyDelta(state, { path: 'local', amount: -(p.meters.local - RIDING.localExpectFrom) * RIDING.localExpectRate, reason: 'The riding expects more of a popular member', source: 'riding', kind: 'system' });
  testStanding(state, world, r, rng);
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
  // only someone who will run for a seat is told to choose one; a reporter, a senator or a lobbyist has no doorsteps
  if (state.player.ridingDeferred) {
    const runs = ['mp', 'candidate'].includes(state.player.position || 'mp');
    return runs ? { text: 'No riding chosen: there are no doorsteps to read yet.', prose: 'You have no riding yet, so there is no talk at home to report. Choose one from My Office when you are ready.', tone: 'neutral', reasons: [] } : { text: '', prose: '', tone: 'neutral', reasons: [], none: true };
  }
  const r = world.ridingById[state.player.ridingId];
  const town = r.name.split(/[—–-]/)[0].trim();
  if (!e || !e.reasons.length) return { text: `Quiet week on the doorsteps of ${r.name}.`, prose: `A quiet week around ${town}; the member's name hardly came up.`, tone: 'neutral', reasons: [] };
  const top = [...e.reasons].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 3);
  const tone = e.after - e.before > 0.5 ? 'up' : e.after - e.before < -0.5 ? 'down' : 'flat';
  return { text: `${r.name}: ${top.map((t) => `${t.label} (${t.amount > 0 ? '+' : ''}${round(t.amount, 1)})`).join('; ')}`, prose: doorstepProse(top, town, tone, state.week), tone, reasons: top };
}
// What people said at the doorstep, in words a paper would print (owner review: the riding paper printed the ledger's
// labels, "the member's memories fade and casework"). Only labels with a known phrase are used; card texts, menace
// labels and internal reasons never reach print.
const DOOR_PHRASES = {
  'Casework': 'the constituency office getting people\'s cases moving', 'Constituency clinic': 'the Saturday clinic at the riding office', 'Local events circuit': 'the member turning up at the local events',
  'Town hall': 'the town hall meeting', 'Riding association executive': 'the riding association\'s new energy', 'Membership drive': 'the membership drive', 'Fundraising calls': 'the fundraising calls',
  'Door-knocking': 'the member knocking on doors', 'Take credit for an announcement': 'the federal announcement and who should get the credit', 'Petition': 'the petition the member presented in the House',
  'Picked up by the papers': 'seeing the member in the papers',
};
export function doorstepProse(reasons = [], town = 'the riding', tone = 'flat', week = 0) {
  const good = [], bad = [];
  for (const r of reasons) {
    const lbl = String(r.label || '');
    if (DOOR_PHRASES[lbl]) (r.amount >= 0 ? good : bad).push(DOOR_PHRASES[lbl]);
    else if (/cases older than a month/.test(lbl)) bad.push('cases left waiting at the riding office');
    else if (/absentee MP/i.test(lbl)) bad.push('how seldom the member is seen at home');
    else if (/: fell through$/.test(lbl)) bad.push('a riding project that fell through');
  }
  const OPEN = [`Around ${town} this week`, `On the doorsteps of ${town}`, `At the coffee shops in ${town}`, `In ${town} this week`];
  const open = OPEN[((week % OPEN.length) + OPEN.length) % OPEN.length];
  if (!good.length && !bad.length) return tone === 'down' ? `${open}, people said they had not seen much of the member lately.` : tone === 'up' ? `${open}, the member's name came up, mostly kindly.` : `${open}, a quiet week; the member's name hardly came up.`;
  const parts = [];
  const n = good.length && bad.length ? 1 : 2;
  if (good.length) parts.push(`${open}, people talked about ${good.slice(0, n).join(' and ')}.`);
  if (bad.length) parts.push(`${good.length ? 'Some grumbled about' : `${open}, the grumbling was about`} ${bad.slice(0, n).join(' and ')}.`);
  return parts.join(' ');
}
// The line stands beside the front pages, on the riding's own page and in the review. Where one of them leads on the
// member, people have read it: the two lines that say they saw and heard nothing of the member give way to these.
const READ = {
  'the member\'s name hardly came up': ['people had seen the member on the front page', 'what was said about the member came out of the paper', 'the member\'s name came up over the front page'],
  'people said they had not seen much of the member lately': ['people said they had seen more of the member in the paper than in person lately', 'people had read about the member, but said they had not met the member in a while', 'people said it was easier to find the member in the paper than on the street these days'],
};
/** The line from the doors as it reads beside these pages; it is put right on the riding's own page too, wherever it stands there. */
export function doorstepBeside(state, line, pages = []) {
  if (state.player.position === 'media' || !pages.some((x) => x.lead?.tag === 'player')) return line; // a reporter's own article is by them, not about them
  const say = (t) => Object.entries(READ).reduce((x, [old, now]) => x.replace(old, now[Math.floor(state.week / 2) % now.length]), String(t ?? ''));
  for (const pg of pages) if (/^O-local-/.test(pg.outlet?.id)) for (const x of [pg.lead, ...(pg.stories || [])]) if (x?.tag === 'riding' && Array.isArray(x.body)) x.body = x.body.map(say);
  return line && say(line);
}

// Batch 7: a high standing at home is tested. Above 70, now and then, something happens that the member did not cause
// and must answer: the plant closes, a scandal touches the association, the old opponent starts organising. The news
// costs standing at once; the card on the desk is the chance to earn some of it back.
const TESTS = [
  { id: 'card_test_plant', hit: [3, 6], why: (t) => `The plant in ${t} is closing` },
  { id: 'card_test_scandal', hit: [2.5, 5], why: () => 'A scandal in the riding association' },
  { id: 'card_test_rival', hit: [2, 4], why: () => 'Your old opponent is organising' },
];
export function testStanding(state, world, r, rng) {
  const p = state.player, L = p.meters.local;
  if (!['mp', 'candidate'].includes(p.position || 'mp') || L < 70) return null;
  const T = (p.ridingTests ||= []);
  const last = T.length ? T[T.length - 1].week : -99;
  if (state.week - last < 5 || !rng.chance(clamp(0.1 + (L - 70) / 60, 0, 0.6))) return null;
  const recent = new Set(T.filter((x) => state.week - x.week < 20).map((x) => x.id));
  const pool = TESTS.filter((t) => !recent.has(t.id) && world.cardById?.[t.id]);
  if (!pool.length) return null;
  const t = rng.pick(pool);
  const town = String(r?.name || 'the riding').split(/[—–-]/)[0].trim();
  const hit = round(t.hit[0] + rng.next() * (t.hit[1] - t.hit[0]) + (L - 70) / 10, 1);
  applyDelta(state, { path: 'local', amount: -hit, reason: t.why(town), source: 'riding', kind: 'system' });
  if (!state.hand.some((h) => h.cardId === t.id)) state.hand.push({ cardId: t.id, drawnWeek: state.week, urgent: false, test: true });
  T.push({ week: state.week, id: t.id, hit });
  if (T.length > 20) T.shift();
  state.log.push({ week: state.week, type: 'riding_test', ref: t.id });
  return t.id;
}
