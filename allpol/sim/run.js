#!/usr/bin/env node
// Headless persona sims (ARCH §14). Each run: newGame from a fixed archetype (rotating the three PC archetypes),
// MockGM({desk:false, judgePolicy}), then per week the persona's policy plans, writes, talks and votes through the
// same Game API the UI uses.
//
//   node sim/run.js --persona grinder,loyalist,idle --runs 500 --to 29 [--seed 1] [--json out.json]
//   node sim/run.js --persona grinder,loyalist --runs 50 --to 135 --continue
import { loadWorld, newGame, applyArchetype } from '../engine/api.js';
import { memoryStore } from '../engine/save.js';
import { hashSeed, rngFrom } from '../engine/rng.js';
import { members } from '../engine/house.js';
import { availableActivities, validatePlan } from '../engine/activities.js';
import { ACTIVITIES } from '../engine/rules/activities.js';
import { RUBRIC_DIMS } from '../engine/gm-schemas.js';
import { writeFileSync } from 'node:fs';

const ARCHETYPES = ['pc_peterborough_teacher', 'pc_calgary_lawyer', 'pc_south_shore_fisheries'];

// ------------------------------------------------------------------------------------------------ args
export function parseArgs(argv) {
  const a = { persona: ['grinder', 'loyalist', 'idle'], runs: 50, to: 29, seed: 1, json: null, cont: false, quiet: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--persona') a.persona = argv[++i].split(',');
    else if (k === '--runs') a.runs = +argv[++i];
    else if (k === '--to') a.to = +argv[++i];
    else if (k === '--seed') a.seed = +argv[++i];
    else if (k === '--json') a.json = argv[++i];
    else if (k === '--continue') a.cont = true;
    else if (k === '--quiet') a.quiet = true;
  }
  if (a.to > 29) a.cont = true;
  return a;
}

// ------------------------------------------------------------------------------------------------ judge policies
const scoresFrom = (fn) => (payload) => Object.fromEntries(RUBRIC_DIMS.map((d) => [d, fn(d, payload)]));
export const JUDGE = {
  grinder: scoresFrom((d, p) => 2 + (hashSeed('grinder', d, p.meta?.requestId || '') % 2)),
  loyalist: () => 2,
  maxer: () => 3,
  idle: () => 2,
};

// ------------------------------------------------------------------------------------------------ text
const LINES = [
  'The families of {r} are paying more for everything, from the gas pump to the grocery store.',
  'People in {r} want a government that keeps its word and spends their money with care.',
  'I have met hundreds of constituents this month at the Legion, the arena and the church hall.',
  'Our small businesses and our farms need a plan that rewards work and saving.',
  'This government was elected to bring change to Ottawa, and change is what we are delivering.',
  'I will keep pressing the minister until the people of {r} see results on the ground.',
  'Energy prices must be fair to producers and consumers alike, in every region of this country.',
  'Our young people need jobs here at home, not a bus ticket to somewhere else.',
];
function textFor(game, kind, n = 6, salt = '') {
  const r = game.world.ridingById[game.state.player.ridingId].name.split(/[—–-]/)[0].trim();
  const rng = rngFrom(game.state.seed, 'simtext', game.week, kind, salt);
  const out = [];
  for (let i = 0; i < n; i++) out.push(rng.pick(LINES).replace('{r}', r));
  return out.join(' ');
}

// ------------------------------------------------------------------------------------------------ planning
function fill(game, plan, filler, reserve = 0) {
  const s = game.state, w = game.world;
  const avail = new Set(availableActivities(s, w).filter((a) => a.available).map((a) => a.id));
  let v = validatePlan(s, w, plan);
  let left = v.free - plan.reduce((t, a) => t + a.hours, 0) - reserve;
  for (const id of filler) {
    if (left < 1 || !avail.has(id)) continue;
    const def = ACTIVITIES[id];
    const cur = plan.find((a) => a.activityId === id);
    const have = cur?.hours || 0;
    let add = Math.min(left, def.hours[1] - have);
    add = Math.floor(add / def.step) * def.step;
    if (have + add < def.hours[0] || add <= 0) continue;
    if (cur) cur.hours += add; else plan.push({ activityId: id, hours: add });
    left -= add;
  }
  return plan;
}
function setRest(plan, h) {
  const r = plan.find((a) => a.activityId === 'rest');
  if (h <= 0) return plan.filter((a) => a.activityId !== 'rest');
  if (r) r.hours = h; else plan.push({ activityId: 'rest', hours: h });
  return plan;
}
function ensure(game, plan, id, hours) {
  const avail = availableActivities(game.state, game.world).find((a) => a.id === id);
  if (!avail?.available) return plan;
  const cur = plan.find((a) => a.activityId === id);
  if (cur) cur.hours = Math.max(cur.hours, hours); else plan.push({ activityId: id, hours });
  return plan;
}
/** Trim the plan until it validates (drop lowest-priority hours first). */
function fit(game, plan) {
  const order = ['family_time', 'events_circuit', 'file_study', 'social_circuit', 'door_knock', 'committee_work', 'fundraising_calls', 'casework', 'rest'];
  for (let i = 0; i < 60; i++) {
    const v = validatePlan(game.state, game.world, plan);
    if (v.ok) return plan;
    const id = order.find((x) => plan.some((a) => a.activityId === x && a.hours > ACTIVITIES[x].hours[0]));
    if (!id) { plan.pop(); continue; }
    const a = plan.find((x) => x.activityId === id);
    a.hours -= ACTIVITIES[id].step || 1;
  }
  return plan;
}

// ------------------------------------------------------------------------------------------------ personas
const SOCRED_TERMS = ['D-party-status', 'D-excise', 'D-quebec-projects'];
export const PERSONAS = {
  async grinder(game, { rest = 6 } = {}) {
    const s = game.state;
    const sitting = s.house.sitting;
    game.applyPreset(sitting ? 'ottawa' : 'riding');
    let plan = s.player.hours.plan.map((a) => ({ ...a }));
    plan = plan.filter((a) => a.activityId !== 'family_time');
    plan = setRest(plan, rest);
    if (s.player.caseQueue.length >= 8) plan = ensure(game, plan, 'casework', 10);
    if (sitting && s.week >= 26) plan = ensure(game, plan, 'whip_duty', 4);
    plan = ensure(game, plan, 'byelection_help', 4);
    if (s.house.maidenSpeechOffered && !s.player.maiden.speech) plan = ensure(game, plan, 'maiden_speech', 3);
    if (s.house.qpRoster[s.week]) plan = ensure(game, plan, 'qp', 3);
    plan = fill(game, plan, sitting ? ['committee_work', 'social_circuit', 'casework', 'events_circuit', 'file_study'] : ['door_knock', 'events_circuit', 'fundraising_calls', 'casework', 'file_study'], 2.5);
    game.setPlan(fit(game, plan));
    await write(game, 'press_release');
    await write(game, sitting ? 'so43' : 'caucus_speech');
    if (s.house.maidenSpeechOffered && !s.player.maiden.speech) await write(game, 'maiden_speech', 12);
    if (s.house.qpRoster[s.week]) await write(game, 'qp_question', 3, { supplementary: textFor(game, 'supp', 1, 'x') });
    await answerOpeners(game, 1);
    if (s.week % 3 === 0 && s.player.people.deputy_whip) await talk(game, s.player.people.deputy_whip, 'phone', 'the week ahead');
    if (s.week >= 22 && s.week <= 28) await workSocred(game);
    for (const v of s.house.pendingVotes) { const l = game.view(`vote:${v.id}`)?.whip?.line; if (l && l !== 'free') game.setVote(v.id, l); }
  },
  async loyalist(game) {
    const s = game.state;
    const sitting = s.house.sitting;
    game.applyPreset(sitting ? 'ottawa' : 'riding');
    let plan = s.player.hours.plan.map((a) => ({ ...a }));
    if (sitting) { plan = ensure(game, plan, 'house_duty_extra', 4); plan = ensure(game, plan, 'whip_duty', 3); plan = ensure(game, plan, 'committee_work', 5); plan = ensure(game, plan, 'social_circuit', 3); }
    else { plan = ensure(game, plan, 'clinic', 4); plan = ensure(game, plan, 'fundraising_calls', 4); plan = ensure(game, plan, 'riding_exec', 2); }
    if (s.player.caseQueue.length >= 8) plan = ensure(game, plan, 'casework', 8);
    plan = plan.filter((a) => !['so43', 'press_release'].includes(a.activityId));
    if (s.house.maidenSpeechOffered && !s.player.maiden.speech) plan = ensure(game, plan, 'maiden_speech', 3);
    game.setPlan(fit(game, plan));
    if (s.house.maidenSpeechOffered && !s.player.maiden.speech) await write(game, 'maiden_speech', 12);
    else await write(game, s.week % 2 ? 'caucus_speech' : 'press_release');
    await answerOpeners(game, 1);
    if (s.week % 4 === 1 && s.player.people.deputy_whip) await talk(game, s.player.people.deputy_whip, 'phone', 'what the whip needs');
    for (const v of s.house.pendingVotes) { const l = game.view(`vote:${v.id}`)?.whip?.line; if (l && l !== 'free') game.setVote(v.id, l); }
  },
  async maxer(game) { return PERSONAS.grinder(game, { rest: 0 }); },
  async idle() { /* holds */ },
};
async function write(game, kind, n = 6, extra = {}) {
  try {
    const id = game.newDocument(kind);
    await game.submitDocument(id, { text: textFor(game, kind, n), ...extra });
  } catch { /* not available this week */ }
}
async function talk(game, npcId, channel, topic, msgs = 1) {
  const r = game.openThread({ npcId, channel, topic });
  if (!r.threadId) return null;
  for (let i = 0; i < msgs; i++) { const x = await game.sendMessage(r.threadId, textFor(game, 'msg', 1, `${npcId}${i}`)); if (x.error || x.closed) break; }
  return r.threadId;
}
async function answerOpeners(game, n) {
  const slips = game.state.inbox.slips.filter((x) => !x.answered && x.kind === 'opener').slice(0, n);
  for (const sl of slips) { const r = game.answerSlip(sl.id, 'R-call'); if (r.threadId) await game.sendMessage(r.threadId, 'Thanks for calling. How can I help?'); }
}
async function workSocred(game) {
  const s = game.state;
  const sc = members(s, game.world).filter((m) => m.party === 'SC').map((m) => m.mpId);
  if (!sc.length) return;
  const deal = s.house.deal.SC;
  for (let k = 0; k < 2; k++) {
    const npc = sc[(2 * (s.week - 22) + k) % sc.length];
    const r = game.openThread({ npcId: npc, channel: 'phone', topic: 'the budget vote' });
    if (!r.threadId) continue;
    await game.sendMessage(r.threadId, 'Your members have been fair to this government. What would it take to have your support on the budget?');
    for (const t of SOCRED_TERMS) if (!deal.terms.includes(t)) game.proposeMenu(r.threadId, t);
  }
}

// ------------------------------------------------------------------------------------------------ one run
const hasFace = (f) => !!(f?.pages?.some((p) => p.lead?.photo || p.lead?.byline || p.stories?.some((x) => x.photo || x.byline)) || f?.tv?.anchor || f?.radio?.host || f?.gossip?.columnist || f?.cartoon?.cast?.length);
export async function runOne(world, persona, i, opts) {
  const seed = (opts.seed * 1000003 + i * 7919 + hashSeed(persona)) >>> 0;
  const arche = ARCHETYPES[i % ARCHETYPES.length];
  const game = await newGame(world, applyArchetype(world, arche), {
    seed, gmMode: 'mock', store: memoryStore(), mockOptions: { desk: persona === 'idle', judgePolicy: JUDGE[persona] || JUDGE.grinder },
    settings: { continuation: !!opts.cont },
  });
  game.noAutosave = true;
  const out = { persona, seed, archetype: arche, feedFail: [], invariantFail: [], firstTier1: null, firstTier05: null, firstObjSet: null };
  while (game.week <= opts.to && !game.state.ending) {
    if (persona === 'idle') await game.holdWeek();
    else { await PERSONAS[persona](game); await game.endWeek(); }
    const f = game.state.press.feed[game.week];
    if (!f || !f.pages?.length || !hasFace(f)) out.feedFail.push(game.week);
    const inv = game.invariants().filter((x) => !x.startsWith('plan'));
    if (inv.length) out.invariantFail.push({ week: game.week, inv });
    const p = game.state.player;
    if (out.firstTier05 == null && p.posts.some((x) => x.tier === 0.5)) out.firstTier05 = game.week;
    if (out.firstTier1 == null && p.posts.some((x) => (x.tier ?? 0) >= 1)) out.firstTier1 = game.week;
    if (out.firstObjSet == null && (p.objectiveSetsDone || 0) > 0) out.firstObjSet = game.week;
    if (game.week === 29) out.milestones29 = game.state.milestones.length;
    if (game.week === 28) { const pl = game.state.polls.published.slice(-1)[0]; out.pcGallupDec = pl?.national?.PC ?? null; }
    if (game.state.ending || game.week >= opts.to) break;
    game.nextWeek();
  }
  const s = game.state, p = s.player;
  const nets = s.stats.weeks.filter((x) => x.week <= 29).map((x) => x.net);
  out.medianNet = median(nets);
  out.meanNet = nets.reduce((a, b) => a + b, 0) / Math.max(1, nets.length);
  out.milestones29 ??= s.milestones.filter((m) => m.week <= 29).length;
  out.promoted = p.posts.some((x) => (x.tier ?? 0) > 0);
  out.survived = s.flags.govt_survived ? true : s.flags.govt_defeated ? false : null;
  const dv = s.house.divisions.find((d) => d.id === 'V-1979-12-13');
  out.vote = dv ? `${dv.yeas}-${dv.nays}` : null;
  out.dealScore = s.house.deal.SC.score;
  out.princeAlbert = s.log.find((l) => l.type === 'byelection')?.winner || null;
  out.burnout = p.burnout;
  out.finalMeters = { local: Math.round(p.meters.local), caucus: Math.round(p.meters.caucus), whip: Math.round(p.meters.whip), stress: Math.round(p.meters.stress), press: Math.round(p.meters.press) };
  out.week = s.week;
  out.ending = s.ending?.kind || null;
  out.playerWon1980 = s.flags.election_1980_held ? !s.ending || s.ending.kind !== 'defeated' : null;
  out.government1980 = s.flags.election_1980_held ? s.government?.party : null;
  return out;
}
const median = (xs) => { if (!xs.length) return null; const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const pct = (xs, f) => (xs.length ? Math.round((1000 * xs.filter(f).length) / xs.length) / 10 : null);

// ------------------------------------------------------------------------------------------------ summary + gates
export function summarize(byPersona, opts) {
  const rep = { runs: opts.runs, to: opts.to, personas: {}, gates: {}, reported: {} };
  for (const [persona, runs] of Object.entries(byPersona)) {
    const m = {
      medianOfMedianNet: round2(median(runs.map((r) => r.medianNet))), pctMedianNetPositive: pct(runs, (r) => r.medianNet > 0),
      pctTier05OrObjBy26: pct(runs, (r) => (r.firstTier05 != null && r.firstTier05 <= 26) || (r.firstObjSet != null && r.firstObjSet <= 26)),
      pctTier05By26: pct(runs, (r) => r.firstTier05 != null && r.firstTier05 <= 26), pctObjSetBy26: pct(runs, (r) => r.firstObjSet != null && r.firstObjSet <= 26),
      pctPromoted: pct(runs, (r) => r.promoted), medianMilestones29: median(runs.map((r) => r.milestones29)),
      pctSurvived: pct(runs.filter((r) => r.survived != null), (r) => r.survived), medianDealScore: median(runs.map((r) => r.dealScore)),
      votes: tally(runs.map((r) => r.vote)), princeAlbert: tally(runs.map((r) => r.princeAlbert)), pcGallupDecMedian: round2(median(runs.map((r) => r.pcGallupDec).filter((x) => x != null))),
      burnoutWeeks: runs.map((r) => r.burnout).filter((x) => x != null), medianBurnout: median(runs.map((r) => r.burnout).filter((x) => x != null)), pctBurnout: pct(runs, (r) => r.burnout != null),
      feedFailures: runs.reduce((s, r) => s + r.feedFail.length, 0), invariantFailures: runs.reduce((s, r) => s + r.invariantFail.length, 0),
      finalMetersMedian: Object.fromEntries(['local', 'caucus', 'whip', 'stress', 'press'].map((k) => [k, median(runs.map((r) => r.finalMeters[k]))])),
    };
    if (opts.cont) {
      const t1 = runs.map((r) => r.firstTier1).filter((x) => x != null);
      Object.assign(m, { pctTier1: pct(runs, (r) => r.firstTier1 != null), medianFirstTier1Week: median(t1), medianFirstTier1Months: t1.length ? round2((median(t1) - 1) * 7 / 30.44) : null, pctWon1980: pct(runs.filter((r) => r.playerWon1980 != null), (r) => r.playerWon1980), gov1980: tally(runs.map((r) => r.government1980)) });
    }
    rep.personas[persona] = m;
  }
  const P = rep.personas;
  const g = (name, ok, value) => { rep.gates[name] = { ok, value }; };
  for (const pz of ['grinder', 'loyalist']) if (P[pz]) {
    g(`${pz}: median week net > 0`, P[pz].medianOfMedianNet > 0, P[pz].medianOfMedianNet);
    g(`${pz}: tier-0.5 or objective set by wk 26 ≥ 80%`, P[pz].pctTier05OrObjBy26 >= 80, P[pz].pctTier05OrObjBy26);
  }
  if (P.idle) g('idle: promoted < 1%', P.idle.pctPromoted < 1, P.idle.pctPromoted);
  for (const [pz, x] of Object.entries(P)) g(`${pz}: every week has a feed with a front page and a face`, x.feedFailures === 0, x.feedFailures);
  if (P.grinder) rep.reported['grinder milestones by wk 29 (median, target ≥ 5)'] = P.grinder.medianMilestones29;
  if (P.idle) rep.reported['idle government survival % (target ≤ 15)'] = P.idle.pctSurvived;
  if (P.grinder) rep.reported['grinder government survival % (target 25–55)'] = P.grinder.pctSurvived;
  if (P.maxer) rep.reported['maxer burnout week (target 8–12)'] = P.maxer.medianBurnout;
  if (P.idle) rep.reported['Prince Albert, no player help (NDP ≥ 50%)'] = P.idle.princeAlbert;
  for (const [pz, x] of Object.entries(P)) rep.reported[`${pz} PC Gallup Dec (hist ~28–31)`] = x.pcGallupDecMedian;
  return rep;
}
const round2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
const tally = (xs) => xs.reduce((o, x) => { const k = x ?? 'none'; o[k] = (o[k] || 0) + 1; return o; }, {});

// ------------------------------------------------------------------------------------------------ main
export async function main(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const world = await loadWorld();
  const byPersona = {};
  for (const persona of opts.persona) {
    byPersona[persona] = [];
    for (let i = 0; i < opts.runs; i++) {
      byPersona[persona].push(await runOne(world, persona, i, opts));
      if (!opts.quiet && (i + 1) % 25 === 0) process.stderr.write(`${persona} ${i + 1}/${opts.runs}\n`);
    }
  }
  const rep = summarize(byPersona, opts);
  if (opts.json) writeFileSync(opts.json, JSON.stringify({ ...rep, runs: byPersona }, null, 1));
  console.log(JSON.stringify(rep, null, 1));
  return rep;
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
