// Hours (DESIGN §2.3, §5; ARCH §3 activities.js): the weekly budget, fixed blocks, presets, the Standing Plan,
// plan validation, expected-effect ranges, resolution of hours-only activities, the 4-week repeat window.
import { hasRiding, homeBase } from './home.js';
import { movePatron } from './careers.js';
import { HOURS, FIXED_SITTING, FIXED_RECESS, REPEAT, ACTIVITIES, PRESETS } from './rules/activities.js';
import { HOUSE } from './rules/balance.js';
import { applyDelta, DAMPENERS, accruesLocally } from './effects.js';
import { rngFor } from './rng.js';
import { isSitting, sitsIn } from './time.js';
import { clamp, round } from './util.js';
import { campaignPush } from './elections.js';
import { sitsOutside } from './parties.js';
import { newWeek } from './rules/claims.js';

export { ACTIVITIES, PRESETS };

/** A campaign is on for the player: a general election, or a called by-election they run in or help with. */
function inCampaign(state, a) {
  if (state.flags?.campaign) return true;
  if (a.general) return false;
  return Object.values(state.house?.byElections || {}).some((b) => b.status === 'called' && (b.playerCandidate || (b.playerHours || 0) > 0));
}
const weeksToVote = (state) => (state.electionDue ? state.electionDue.week - state.week : Math.min(99, ...Object.values(state.house?.byElections || {}).filter((b) => b.status === 'called').map((b) => (b.pollingWeek || 99) - state.week)));

/** H = 100 + (Stamina − 5) + trait modifiers; stress penalty ×0.9 above 70, ×0.8 above 85; campaign 110 (owner rule 30). */
export function hoursBudget(state) {
  const p = state.player;
  if (state.flags?.campaign) return HOURS.campaign;
  let h = HOURS.base;
  if (p.traits?.includes('workhorse')) h += HOURS.workhorse;
  if (p.traits?.includes('homebody')) h += HOURS.homebody;
  // a tired player's hours are cut here under the old rules only; under the new ones being tired is a warning and one
  // bad fortnight (claims.js)
  const st = newWeek(state) ? 0 : p.meters.stress;
  if (st > 85) h *= HOURS.stress85; else if (st > 70) h *= HOURS.stress70;
  if (p.house?.suspendedWeek === state.week) h = Math.max(h, 0);
  return Math.round(h * 2) / 2;
}

/** House duty hours for the player's side (§2.3). */
function houseDutyHours(state) {
  const govt = state.government?.party;
  const p = state.player;
  if (p.party === 'SC' || state.parties?.[p.party]?.status === 'no_status') return FIXED_SITTING.house_duty.socred;
  if (p.party === govt) return state.government?.minority ? FIXED_SITTING.house_duty.hours : FIXED_SITTING.house_duty.majority;
  return FIXED_SITTING.house_duty.opposition;
}

/**
 * This week's invitations (owner rule 30): [{id, label, hours, skippable, accepted, declined}]. None is booked until the
 * player accepts it; travel home comes with House duty. Only accepted ones take hours (validatePlan).
 */
export function fixedBlocks(state, world) {
  const sitting = sitsIn(state, world, state.week);
  // Parliament dissolved: no House, no caucus and no whip's roster until the new House meets
  if (state.flags?.campaign) return [];
  const r = world.ridingById[state.player.ridingId];
  const acc = new Set(state.player.acceptBlocks || []);
  const dec = new Set(state.player.skipBlocks || []);
  const mark = (b) => ({ ...b, accepted: acc.has(b.id) || (b.id === 'travel' && acc.has('house_duty')), declined: dec.has(b.id) });
  // owner feedback 7 Dec: only an MP has House duty; caucus is for MPs and Senators; the rest get no invitations
  const pos = state.player.position || 'mp';
  if (pos !== 'mp' && pos !== 'senator') return [];
  // an independent, or a member suspended from caucus, is invited to no caucus: only the House itself asks for them
  const outside = sitsOutside(state);
  if (outside && !sitting) return [];
  // a party leader chairs caucus and leads in the House; a member's invitations (regional caucus, the whip's roster) are not for them
  const leads = state.parties?.[state.player.party]?.leaderId === state.player.id && !outside;
  if (leads) {
    if (!sitting) return [{ id: 'caucus_phone', label: "The leader's call with caucus", hours: FIXED_RECESS.caucus_phone.hours, skippable: true }].map(mark);
    const out = [{ id: 'caucus', label: 'Chair the national caucus', hours: FIXED_SITTING.caucus.hours, skippable: true },
      ...(pos === 'mp' && Object.values(state.ridings || {}).some((x) => x.mp === state.player.id) ? [{ id: 'house_duty', label: 'In the House as leader: Question Period and the big debates', hours: Math.min(houseDutyHours(state), 8), skippable: true }] : [])];
    if (pos === 'mp' && r?.travelBand) out.push({ id: 'travel', label: `Travel home (${r.travelBand} h)`, hours: r.travelBand, skippable: true });
    return out.map(mark);
  }
  if (sitting) {
    const out = [
      ...(outside ? [] : [{ id: 'caucus', label: FIXED_SITTING.caucus.label, hours: FIXED_SITTING.caucus.hours, skippable: true },
        { id: 'regional_caucus', label: FIXED_SITTING.regional_caucus.label, hours: FIXED_SITTING.regional_caucus.hours, skippable: true }]),
      ...(pos === 'mp' ? [{ id: 'house_duty', label: outside ? 'House duty (your own choice: no whip keeps the roster)' : FIXED_SITTING.house_duty.label, hours: houseDutyHours(state), skippable: true }] : []),
    ];
    if (pos === 'mp' && r?.travelBand) out.push({ id: 'travel', label: `Travel home (${r.travelBand} h)`, hours: r.travelBand, skippable: true });
    return out.map(mark);
  }
  return [{ id: 'caucus_phone', label: FIXED_RECESS.caucus_phone.label, hours: FIXED_RECESS.caucus_phone.hours, skippable: true }].map(mark);
}
/** The invitations' ids the aide would accept (the suggestion): all of them. */
export const invitationIds = (state, world) => fixedBlocks(state, world).filter((b) => b.id !== 'travel').map((b) => b.id);

// Work that happens in a riding: closed to a player who has not chosen one (nothing local accrues without a riding).
const RIDING_BOUND = new Set(['local_ads', 'all_candidates_debate', 'canvass', 'endorsements', 'gotv', 'leader_tour_stop', 'nomination_work']);
const NEEDS_RIDING = (id, a) => RIDING_BOUND.has(id) || (a.group === 'riding' && id !== 'fundraising_calls');
// Work a party gives its own: closed to an independent and to a member suspended from caucus.
const PARTY_WORK = new Set(['caucus_speech', 'caucus_committee', 'platform_plank', 'regional_tour', 'committee_work']);
/** Activities the player may plan this week (hidden ones excluded unless opened by House business). */
export function availableActivities(state, world) {
  const sitting = isSitting(world, state.week);
  const p = state.player;
  const govt = p.party === state.government?.party;
  const out = [];
  const pos = p.position || 'mp';
  // a reporter is told plainly that the House's work is not theirs (owner rule: media never see MP-only things)
  const MP_ONLY = pos === 'media' ? 'not your job' : 'Members of Parliament only';
  for (const [id, a] of Object.entries(ACTIVITIES)) {
    let ok = true, why = null;
    // the first reason stands: what is not the position's job is said so, before any reason of timing or standing
    const no = (w) => { if (ok) { ok = false; why = w; } };
    if (a.hidden && !(id === 'maiden_speech' && state.house?.maidenSpeechOffered && !p.maiden.speech)) no('not offered');
    if (a.positions && !a.positions.includes(pos)) no('not your job');
    if (a.when === 'campaign' && pos === 'media') no('the Gallery covers campaigns; it does not run them');
    if (!a.positions && pos !== 'mp' && a.group === 'ottawa') no(MP_ONLY);
    // a reporter runs no riding and sends no releases; only a sitting member has a constituency office
    if (pos === 'media' && !a.positions && (a.group === 'riding' || ['press_release', 'scrum', 'cultivate_journalist', 'regional_tour', 'byelection_help'].includes(id))) no('not your job');
    if (pos !== 'mp' && (id === 'casework' || id === 'clinic')) no(MP_ONLY);
    // what is simply not the position's work stays that; otherwise riding work waits for a riding
    if (p.ridingDeferred && NEEDS_RIDING(id, a)) no(pos === 'media' ? 'not your job' : 'choose a riding first (My Office)');
    if (a.when === 'sitting' && !sitting) no('the House is not sitting');
    if (a.when === 'campaign' && !inCampaign(state, a)) no(a.general ? 'only in a general election' : 'no campaign under way');
    if (a.gov && !govt) no('government members only');
    if (a.gate?.whip != null && p.meters.whip < a.gate.whip) no('needs the whip on side');
    if (a.needsSlot && !state.house?.qpRoster?.[state.week]) no('no QP slot this week');
    if (a.needsCommittee && !p.house?.committee) no('no committee seat yet');
    if (a.needsArc && !Object.values(state.arcs).some((x) => x.status === 'open')) no('no open arc');
    if (a.needsByelection && !Object.values(state.house?.byElections || {}).some((b) => b.status === 'called')) no('no by-election called');
    if (a.needsProject && !(p.projectsWon || []).length) no('no federal project to announce');
    if (ok && PARTY_WORK.has(id) && sitsOutside(state)) no('you sit outside every caucus');
    if (p.house?.suspendedWeek === state.week && a.group === 'ottawa') no('named and suspended this week');
    out.push({ id, label: a.label, group: a.group, hours: a.hours, step: a.step, writes: a.writes || null, available: ok, why, exempt: !!a.exempt });
  }
  return out;
}

/** Repeat factor for an activity from its uses in the previous 3 weeks (rolling 4-week window, §5). */
export function repeatFactor(state, id) {
  const a = ACTIVITIES[id];
  if (!a || a.exempt || newWeek(state)) return 1;   // no hidden penalty for repeating under the new rules
  const uses = (state.player.repeatWindow[id] || []).filter((w) => w < state.week && state.week - w < REPEAT.windowWeeks).length;
  return REPEAT.factors[Math.min(uses, REPEAT.factors.length - 1)];
}

const attrMult = (state, id) => { const a = ACTIVITIES[id]?.attr; return a ? 0.8 + 0.05 * (state.player.attrs[a] ?? 3) : 1; };

/** Base (Success, before curve) effects of `hours` on activity `id`, as a map meter → amount. */
export function baseEffects(state, world, id, hours) {
  const a = ACTIVITIES[id];
  const e = a?.effects || {};
  const out = {};
  const add = (k, v) => { if (v) out[k] = (out[k] || 0) + v; };
  const r = world.ridingById[state.player.ridingId];
  switch (id) {
    case 'casework': add('local', 0.3 * Math.min(hours, state.player.caseQueue.length || hours)); break;
    case 'clinic': add('local', e.local); add(`groups.${mainGroup(r)}`, 0.2); break;
    case 'events_circuit': add('local', (hours / 3) * e.localPer3h * (isFairSeason(state) ? a.fallFair : 1)); add(`groups.${mainGroup(r)}`, 0.2); add('money.riding', -Math.min(200, 25 * hours)); break;
    case 'town_hall': add('local', e.local); add(`groups.${mainGroup(r)}`, 0.4); add('money.riding', -300); break;
    case 'riding_exec': add('association', e.association); break;
    case 'membership_drive': add('members', (e.membersMin + e.membersMax) / 2); add('money.riding', -500); add('association', 1); break;
    // no riding, no riding account: the calls raise money for party HQ (or, for a lobbyist or a business leader, the
    // firm's political fund), which shows as standing with the party, not as dollars in an account the player holds
    case 'fundraising_calls': if (!hasRiding(state.player)) { add(['lobbyist', 'business', 'union'].includes(state.player.position) ? 'profile' : 'partyBase', hours * 0.25); break; } add('money.riding', hours * (e.dollarsPerHour + e.perOrg * (state.player.attrs.organization - 3)) * (state.player.money.donors.yieldMult ?? 1)); add('donors', hours * e.donorsPerHour); break;
    case 'door_knock': add('local', (hours / 4) * e.localPer4h); break;
    case 'take_credit': add('local', e.local); break;
    case 'house_duty_extra': case 'whip_duty': add('whip', (hours / 2) * e.whipPer2h); break;
    case 'petition': add('local', e.local); add(`groups.${mainGroup(r)}`, 0.2); break;
    case 'written_question': add(`file.${state.player.house?.committeeFile || 'transport'}`, 1); break;
    case 'committee_work': add(`file.${state.player.house?.committeeFile || 'transport'}`, (hours / 3) * e.filePer3h); add('caucus', (hours / 6) * e.caucusPer6h); break;
    case 'lobby_minister': break;
    case 'write_story': add('profile', e.profile * hours / 2); add('press', e.press); break;
    case 'work_sources': add('caucus', e.caucus * hours); break;
    case 'senate_sitting': case 'brief_principal': add(`file.${topFile(state)}`, (hours / 3) * e.filePer3h); if (e.caucus) add('caucus', e.caucus); break;
    case 'speechwrite': add('caucus', e.caucus); break;
    case 'nomination_work': add('association', e.association); add('local', e.local); break;
    case 'social_circuit': add('caucus', 0.25 * hours); add('money.personal', -100); break;
    case 'scrum': add('press', 1); add('profile', e.profile * 0.5); break;
    case 'cultivate_journalist': add('press', e.press); break;
    case 'file_study': add(`file.${state.player.studyFile || topFile(state)}`, (hours / 2) * e.filePer2h); break;
    case 'byelection_help': add('partyBase', (hours / 4) * e.partyBasePer4h); break;
    case 'leader_tour_stop': add('local', e.local); add('profile', e.profile); add('money.riding', -400); break;
    case 'local_ads': add('local', e.local); add('money.riding', -1500); break;
    case 'all_candidates_debate': add('local', e.local); break;
    case 'platform_plank': case 'debate_prep': add('caucus', e.caucus); break;
    case 'canvass': add('local', (hours / 4) * e.localPer4h); break;
    case 'endorsements': add('local', e.local); add(`groups.${mainGroup(r)}`, 0.3); break;
    case 'gotv': add('local', (hours / 4) * e.localPer4h * (weeksToVote(state) <= e.lastWeeks ? 1.5 : 0.6)); break;
    case 'campaign_media': add('local', e.local); add('profile', e.profile); break;
    case 'school_visit': add('local', e.local); break;
    case 'coffee_row': add('local', (hours / 2) * e.localPer2h); add('stress', hours * e.stressPerHour); break;
    case 'phone_bank': add('association', (hours / 2) * e.associationPer2h); add('donors', (hours / 2) * e.donorsPer2h); break;
    case 'regional_tour': add('partyBase', (hours / 4) * e.partyBasePer4h); add('profile', e.profile); break;
    case 'briefing_books': add(`file.${state.player.studyFile || topFile(state)}`, (hours / 2) * e.filePer2h); add('caucus', e.caucus); break;
    case 'mentor_lunch': add('caucus', e.caucus); add('whip', e.whip); break;
    case 'exercise': add('stress', hours * e.stressPerHour); add('health', hours * e.healthPerHour); break;
    case 'rest': add('stress', hours * e.stressPerHour); break;
    case 'family_time': add('family', hours * e.familyPerHour); add('stress', hours * e.stressPerHour); break;
    default:
      // a position's own week (batch 7): per-hour effects on its meters and its patrons
      if (a?.perHour) for (const [k, v] of Object.entries(a.perHour)) add(k === 'file' ? `file.${state.player.studyFile || topFile(state)}` : k === 'prov.@' ? `prov.${homeBase(state, world).prov}` : k, v * hours);
      break;
  }
  return out;
}
const isFairSeason = (state) => ['08', '09', '10'].includes(state.date.slice(5, 7));
export function mainGroup(r) {
  if (!r) return 'business';
  if (['Atlantic', 'BC'].includes(r.region) && r.setting === 'rural') return 'fisheries';
  if (r.setting === 'rural') return 'farm';
  if (r.setting === 'urban') return 'labour';
  return 'business';
}
const topFile = (state) => Object.entries(state.player.fileMastery || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || 'transport';

/** Expected-effect ranges for one allocation (display only). */
export function expected(state, world, alloc) {
  const eff = baseEffects(state, world, alloc.activityId, alloc.hours);
  const m = attrMult(state, alloc.activityId) * repeatFactor(state, alloc.activityId);
  return Object.entries(eff).filter(([k]) => !k.startsWith('money.') && accruesLocally(state, k)).map(([meter, v]) => {
    const lo = v * m * 0.8, hi = v * m * 1.2;
    return { meter, lo: round(Math.min(lo, hi), 1), hi: round(Math.max(lo, hi), 1) };
  });
}

/**
 * Validate a plan: [{activityId, hours}]. Returns {ok, errors[], budget, fixed[], fixedHours, free, planned, expected}.
 */
export function validatePlan(state, world, plan) {
  const budget = hoursBudget(state);
  const fixed = fixedBlocks(state, world).filter((b) => b.accepted);
  const fixedHours = fixed.reduce((s, b) => s + b.hours, 0);
  const free = Math.max(0, budget - fixedHours);
  const errors = [];
  const avail = Object.fromEntries(availableActivities(state, world).map((a) => [a.id, a]));
  let planned = 0;
  const seen = new Set();
  for (const a of plan || []) {
    const def = ACTIVITIES[a.activityId];
    if (!def) { errors.push(`Unknown activity ${a.activityId}.`); continue; }
    if (seen.has(a.activityId)) errors.push(`${def.label} is listed twice.`);
    seen.add(a.activityId);
    if (!avail[a.activityId]?.available) { errors.push(`${def.label}: ${avail[a.activityId]?.why || 'not available'}.`); continue; }
    if (!(a.hours >= def.hours[0] && a.hours <= def.hours[1]) && a.hours !== 0) errors.push(`${def.label} takes ${def.hours[0]}–${def.hours[1]} h.`);
    planned += a.hours;
  }
  if (planned > free + 1e-9) errors.push(`Planned ${planned} h but only ${free} h are free.`);
  return { ok: !errors.length, errors, budget, fixed, fixedHours, free, planned, expected: (plan || []).map((a) => ({ activityId: a.activityId, ranges: ACTIVITIES[a.activityId] ? expected(state, world, a) : [] })) };
}

/** Scale a preset to the free hours and drop what is unavailable this week. */
export function presetPlan(state, world, presetId, { scaleMax = 1.5 } = {}) {
  const preset = PRESETS[presetId];
  if (!preset) throw new Error(`unknown preset ${presetId}`);
  const v = validatePlan(state, world, []);
  const avail = Object.fromEntries(availableActivities(state, world).map((a) => [a.id, a]));
  const rows = preset.filter(([id]) => avail[id]?.available);
  const tot = rows.reduce((s, [, h]) => s + h, 0) || 1;
  const scale = Math.min(scaleMax, v.free / tot);
  const plan = [];
  let used = 0;
  for (const [id, h] of rows) {
    const def = ACTIVITIES[id];
    let hh = Math.round((h * scale) / def.step) * def.step;
    hh = clamp(hh, def.hours[0], def.hours[1]);
    if (used + hh > v.free) hh = Math.floor((v.free - used) / def.step) * def.step;
    if (hh < def.hours[0] || hh <= 0) continue;
    plan.push({ activityId: id, hours: hh });
    used += hh;
  }
  return plan;
}

/**
 * Resolve the player's hours-only activities (Resolve step 5). Writing activities resolve through documents; a
 * planned writing activity with no submitted document this week is drafted by the LA at 0.5× (never a Flop).
 * @returns {{worked: number, byActivity: object}}
 */
export function resolveActivities(state, world, { mult = 1, halfVariance = false, hold = false } = {}) {
  const p = state.player;
  const rng = rngFor(state, 'activities');
  const v = validatePlan(state, world, p.hours.plan);
  const plan = v.ok ? p.hours.plan : p.hours.plan.filter((a) => ACTIVITIES[a.activityId] && validatePlan(state, world, [a]).ok);
  let worked = v.fixedHours;
  const by = {};
  const ctr = objCounters(state);
  for (const a of plan) {
    const def = ACTIVITIES[a.activityId];
    if (!a.hours) continue;
    if (a.activityId !== 'rest' && a.activityId !== 'family_time') worked += a.hours;   // rest is not work (§4.4)
    by[a.activityId] = a.hours;
    ctr.hours[a.activityId] = (ctr.hours[a.activityId] || 0) + a.hours;
    if (def.writes) continue; // documents (or the aide's draft) resolve in writing.js
    const rf = repeatFactor(state, a.activityId);
    const am = attrMult(state, a.activityId);
    const noise = 1 + (halfVariance ? 0.5 : 1) * rng.range(-0.2, 0.2);
    const eff = baseEffects(state, world, a.activityId, a.hours);
    for (const [path, amt] of Object.entries(eff)) {
      const isMoney = path.startsWith('money.') || path === 'members' || path === 'donors';
      const raw = isMoney ? amt * (path.startsWith('money.') && amt < 0 ? 1 : noise * mult) : amt * am * noise * mult;
      if (path.startsWith('patron.')) { movePatron(state, path.slice(7), raw * (rf < 1 ? rf : 1), def.label); continue; }
      const d = { path, amount: raw, reason: def.label, source: 'hours', kind: 'hours' };
      if (rf < 1 && !isMoney) { d.mult = rf; d.multLabel = `${DAMPENERS.repeat} ×${rf}`; }
      if (hold && !isMoney) { d.mult = (d.mult || 1) * 1; }
      applyDelta(state, d);
    }
    if (!def.exempt) (p.repeatWindow[a.activityId] ||= []).push(state.week);
    // every week an activity was worked (exempt or not): side quests count their steps from it
    { const aw = ((p.actWeeks ||= {})[a.activityId] ||= []); if (!aw.includes(state.week)) aw.push(state.week); if (aw.length > 20) aw.splice(0, aw.length - 20); }
    // side effects that are not meters
    if (a.activityId === 'casework') { const n = Math.min(p.caseQueue.length, Math.round(a.hours * am)); p.caseQueue.splice(0, n); state.stats.casesCleared += n; ctr.casesCleared = (ctr.casesCleared || 0) + n; }
    if (a.activityId === 'language_lessons') { const l = p.native === 'fr' ? 'en' : 'fr'; p.xp[l] = (p.xp[l] || 0) + a.hours; if (p.xp[l] >= 100 && (p.lang[l] || 0) < 3) { p.xp[l] -= 100; p.lang[l] = (p.lang[l] || 0) + 1; } }
    if (a.activityId === 'arc_work') { const arc = Object.values(state.arcs).find((x) => x.status === 'open'); if (arc) arc.hoursSpent += a.hours; }
    if (def.effects?.national) campaignPush(state, def.effects.national * am);
    if (a.activityId === 'all_candidates_debate') applyDelta(state, { path: 'local', amount: rng.range(-1, 1) * def.effects.swing, reason: 'How the debate went', source: 'hours', kind: 'hours' });
    if (def.when === 'campaign') { const be = Object.values(state.house.byElections || {}).find((b) => b.status === 'called' && b.playerCandidate); if (be && !state.flags.campaign) be.playerHours = (be.playerHours || 0) + a.hours; }
    if (a.activityId === 'byelection_help') { const be = Object.values(state.house.byElections).find((b) => b.status === 'called'); if (be) be.playerHours = (be.playerHours || 0) + a.hours; }
    if (a.activityId === 'membership_drive') { p.association.members = Math.round(p.association.members); ctr.members = (ctr.members || 0) + 80; }
    if (a.activityId === 'fundraising_calls' && hasRiding(p)) { ctr.raised = (ctr.raised || 0) + a.hours * 300; p.money.donors.confidence = clamp(p.money.donors.confidence + a.hours * 0.6, 0, 100); }
    if (a.activityId === 'riding_exec') ctr.exec = (ctr.exec || 0) + 1;
    if (a.activityId === 'social_circuit' || a.activityId === 'cultivate_journalist') state.queue.push({ kind: 'social', activityId: a.activityId, hours: a.hours });
    if (a.activityId === 'whip_duty' || a.activityId === 'house_duty_extra') { (state.house.whipHours ||= {})[state.week] = (state.house.whipHours[state.week] || 0) + a.hours; }
  }
  // unspent hours → rest at 0.5/h; overwork → stress
  const restH = plan.reduce((t, a) => t + (a.activityId === 'rest' || a.activityId === 'family_time' ? a.hours || 0 : 0), 0);
  worked += (p.hours.talkHours || 0) + (p.hours.cardHours || 0);
  const unspent = Math.max(0, v.budget - worked - restH);
  if (unspent > 0) applyDelta(state, { path: 'stress', amount: Math.max(HOURS.unspentStressCap, HOURS.unspentStressPerHour * unspent) * mult, reason: 'Unbooked hours (a little rest)', source: 'hours', kind: 'hours' });
  const over = Math.max(0, worked - HOURS.longHours);
  if (over > 0) applyDelta(state, { path: 'stress', amount: HOURS.stressPerHourOver * over * (state.flags?.campaign ? 1.5 : 1), reason: 'Long hours', source: 'hours', kind: 'system' });
  p.hoursWorked = worked;
  return { worked, byActivity: by };
}

/** Per-quarter counters used by patron objectives (careers.js). */
export function objCounters(state) {
  const p = state.player;
  const q = p.objectiveQuarter || 'start';
  p.objCounters ||= {};
  return (p.objCounters[q] ||= { hours: {}, docs: {}, confidenceVotes: { attended: 0, missed: 0 }, casesCleared: 0, raised: 0, members: 0, exec: 0, offLine: 0, deals: 0, caucusAttended: 0, caucusSkipped: 0 });
}

/** House duty shortfall in hours this week (missed-vote risk, §7.3). */
export function houseDutyShortfall(state, world) {
  if (!isSitting(world, state.week)) return 0;
  const need = houseDutyHours(state);
  const there = (state.player.acceptBlocks || []).includes('house_duty');
  return there ? 0 : need;
}
export const MISS_PER_SHORT_HOUR = HOUSE.missChancePerShortHour;
