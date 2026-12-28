// THE RULES INSIDE THE REAL ENGINE. Called from the patched copies of turn.js, activities.js, effects.js and
// continuity.js. In the game this file would be allpol/engine/claims.js.
import { RULES as R, CLAIMS, ALL, LABEL, METER, POST_CLAIM } from './rules.mjs';
import * as MD from './model.mjs';
import { applyDelta } from '/home/user/whip/allpol/engine/effects.js';
import { rngFor, rngFrom } from '/home/user/whip/allpol/engine/rng.js';
import { isSitting } from '/home/user/whip/allpol/engine/time.js';
import { POSTS } from '/home/user/whip/allpol/engine/rules/thresholds.js';
import { ACTIVITIES } from '/home/user/whip/allpol/engine/rules/activities.js';
import { partyOf, recountSeats } from '/home/user/whip/allpol/engine/parties.js';
import { generateNpc } from '/home/user/whip/allpol/engine/npc.js';
import { byElectionOdds } from '/home/user/whip/allpol/engine/seats.js';
const clamp = MD.clamp, r1 = MD.r1;
export const on = (state) => !!state?.player?.claims;
const W_ = (state) => state.player.claims;
const HOURS_PATHS = new Set(['local', 'association', 'whip', 'leader.competence', 'caucus', 'press', 'family', 'stress']);
const OLD_DRIFTS = new Set(['No executive meeting this week', 'Memories fade', 'The riding expects more of a popular member', 'Away in Ottawa', 'A good week', 'Not at national caucus', 'At national caucus', 'House duty done', 'Long hours', 'The absentee MP']);
/** The old payoffs of the week that these rules replace: hours on the seven meters, and the hidden weekly drifts. */
export function muted(state, d) {
  if (!on(state) || d.claims) return false;
  if ((d.kind === 'hours' || d.source === 'hours') && HOURS_PATHS.has(d.path)) return true;
  return OLD_DRIFTS.has(d.reason) || /cases older than a month/.test(d.reason || '');
}
/** Quarterly objectives and other rewards the size of a quarter's work are cut: hours must decide, not a bonus. */
export const damp = (state, d) => (on(state) && !d.claims && /objectives (met|missed)/.test(d.reason || '') ? 0.35 : 1);

export function personName(state, world, id) { return id === state.player.id ? state.player.name : world.npcs?.[id]?.name || state.generated?.[id]?.name || null; }
export function phaseOf(state, world, wk = state.week) { return state.flags?.campaign ? 'campaign' : isSitting(world, wk) ? 'sitting' : 'recess'; }
export function levels(state) {
  const p = state.player, m = p.meters;
  return { riding: m.local, assoc: p.association?.health ?? 50, house: (m.whip + 100) / 2, file: m.leader.competence, caucus: m.caucus, press: m.press, home: m.family };
}
export function model(state, world) {
  const p = state.player, W = W_(state);
  return { pos: (p.position || 'mp') === 'mp' ? 'mp' : 'candidate', phase: phaseOf(state, world), week: state.week, L: levels(state), W, attrs: p.attrs, staff: { riding: p.office?.staff?.riding?.skill ?? 0, hill: p.office?.staff?.hill?.skill ?? 0 }, band: world.ridingById[p.ridingId]?.travelBand || 4 };
}
export function init(state, world) {
  const p = state.player;
  const b = rngFrom(state.seed, 'claims-bias');
  p.claims = MD.newRecord({ challengerBias: r1(b.normal(0, 6)), rivalBias: r1(b.normal(0, 6)) });
  const W = p.claims;
  W.challenger.id = p.people?.local_rival || null; W.challenger.name = personName(state, world, W.challenger.id) || 'the local rival';
  pickHill(state, world);
  W.nextOpening = R.contest.first;
  W.hillRival.form = r1(b.normal(0, R.contest.form));
  W.friend.nextFavour = 5;
  W.meterStress = p.meters.stress;
  openTurn(state, world);
}
/** The rival on the Hill is a real colleague from the same party and region, and only ever does lawful things. */
function pickHill(state, world) {
  const p = state.player, W = W_(state);
  const region = world.ridingById[p.ridingId]?.region;
  const pool = Object.keys(state.ridings).filter((rid) => world.ridingById[rid]?.region === region).map((rid) => state.ridings[rid].mp).filter((id) => id && id !== p.id && partyOf(state, world, id) === p.party).sort();
  const rng = rngFrom(state.seed, 'claims-hill', p.party || '-');
  const ok = (id) => id && pool.includes(id);
  if (!ok(W.hillRival.id)) { const id = (p.rivals || []).find(ok) || rng.pick(pool) || null; W.hillRival.id = id; W.hillRival.name = personName(state, world, id) || 'a colleague'; }
  // the friend is invented: a friendship that cools is a private matter, never pinned on a real person
  if (!W.friend.id) { W.friend.id = generateNpc(state, world, { role: 'caucus_organizer', kind: 'party', region, party: p.party, tier: 'A' }); W.friend.name = personName(state, world, W.friend.id) || 'your old friend'; }
}
const low = (c) => LABEL[c].replace(/^The /, 'the ');
export function tell(state, kind, text, extra = {}) { const W = W_(state); W.story.push({ week: state.week, kind, text, ...extra }); }
/** Why something went: the hours of the last eight weeks, in plain words. */
export function because(state, claim, n = 8) {
  const H = W_(state).hist.slice(-n); if (!H.length) return '';
  const g = H.reduce((s, h) => s + (h.gave[claim] || 0), 0) / H.length, a = H.reduce((s, h) => s + (h.ask[claim] || 0), 0) / H.length;
  return `${LABEL[claim]} asked for about ${Math.round(a)} hours a week over the last ${H.length} weeks and was given ${Math.round(g)}.`;
}
/** A turn opens: its set-pieces, and next turn's in pencil. Called once a turn (not in the second week of a pair). */
export function openTurn(state, world) {
  const W = W_(state); if (!W) return;
  const rng = rngFor(state, 'claims-fixtures');
  const M = model(state, world);
  const fix = (list) => (list || []).map((f) => ({ ...f, week: state.week, id: `fx-${state.week}-${f.claim}` }));
  const base = R.base[M.pos][M.phase];
  W.fixtures = fix((W.next || MD.drawFixtures(M, state.week, M.phase, rng)).filter((f) => base[f.claim] > 0));
  if (!W.fixtures.length && M.phase !== 'recess') W.fixtures = MD.drawFixtures(M, state.week, M.phase, rng);
  const nextPhase = state.flags?.campaign && state.electionDue && state.electionDue.week > state.week + 2 ? 'campaign' : isSitting(world, state.week + 2) ? 'sitting' : 'recess';
  W.next = MD.drawFixtures(M, state.week + 2, nextPhase, rng); W.nextPhase = nextPhase;
  if (state.week >= (W.friend.nextFavour ?? 5) && !W.friend.lost && M.phase !== 'campaign') { W.friend.favour = { week: state.week }; W.friend.nextFavour = state.week + R.friend.favourEvery; }
}
export function hoursThisWeek(state) { return MD.usable({ W: W_(state) }).hours; }

const LIST = {
  riding: [['casework', 10], ['clinic', 4], ['events_circuit', 8], ['door_knock', 8], ['canvass', 12], ['gotv', 6], ['endorsements', 4], ['campaign_media', 4], ['coffee_row', 4], ['school_visit', 4]],
  assoc: [['riding_exec', 2], ['fundraising_calls', 6], ['membership_drive', 6], ['phone_bank', 6], ['nomination_work', 4]],
  house: [['house_duty_extra', 8], ['whip_duty', 6]], file: [['committee_work', 10], ['file_study', 8], ['briefing_books', 8]],
  caucus: [['social_circuit', 6], ['mentor_lunch', 2], ['regional_tour', 8]], press: [['cultivate_journalist', 2], ['language_lessons', 4]],
};
/** Turn hours per claim into the engine's own activities, so its casework, money, promises and objectives still run. */
export function toActivities(state, world, give, { availableActivities, validatePlan, fixedBlocks }) {
  const p = state.player;
  const avail = new Set(availableActivities(state, world).filter((a) => a.available && !a.writes).map((a) => a.id));
  const blocks = fixedBlocks(state, world); const take = [];
  let h = give.house || 0;
  for (const id of ['caucus', 'house_duty', 'regional_caucus', 'caucus_phone']) { const b = blocks.find((x) => x.id === id); if (b && (id === 'caucus_phone' || h >= b.hours)) { take.push(id); h -= b.hours; } }
  p.acceptBlocks = take; p.skipBlocks = [];
  const plan = [];
  for (const c of CLAIMS) {
    let left = c === 'house' ? h : give[c] || 0;
    for (const [id, max] of LIST[c]) {
      if (!avail.has(id) || !ACTIVITIES[id]) continue;
      const d = ACTIVITIES[id], st = d.step || 1; let x = Math.min(left, max, d.hours[1]); x = Math.floor(x / st) * st;
      if (x < d.hours[0] || x <= 0) continue;
      plan.push({ activityId: id, hours: x }); left -= x;
    }
  }
  while (plan.length && !validatePlan(state, world, plan).ok) plan.pop();
  p.hours.plan = plan;
}

/** The week, resolved. Called where the old week's payoffs were. */
export function resolveClaims(state, world, { hold = false } = {}) {
  const p = state.player, W = W_(state);
  const M = model(state, world);
  // the rest of the engine speaks to stress (events, cards, a lost vote): half of it lands in tiredness
  const other = (p.meters.stress ?? 0) - (W.meterStress ?? 0);
  if (other) W.strain = clamp(W.strain + other * 0.5, 0, 100);
  syncHeld(state, world);
  const rng = rngFor(state, 'claims-week');
  const before = { ...M.L };
  const quiet = (p.position || 'mp') !== 'mp' && (p.position || 'mp') !== 'candidate';
  const r = MD.week(M, hold ? {} : W.give || {}, () => rng.next());
  const reason = (c) => { const a = r.asks[c]; return `${LABEL[c]}: asked ${Math.round(a.total)} h, given ${Math.round(r.given[c])} h${W.worn[c] >= 2 && r.given[c] > a.base ? `, worn (extra hours count ${Math.round(MD.fresh(W, c) * 100)}%)` : ''}`; };
  if (!quiet) for (const c of ALL) {
    if (!r.dL[c]) continue;
    applyDelta(state, { path: METER[c], amount: c === 'house' ? r.dL[c] * 2 : r.dL[c], reason: reason(c), kind: 'system', noCurve: true, claims: true });
  }
  if (r.laidUp) { applyDelta(state, { path: 'health', amount: -R.strain.breakHealth, reason: 'Laid up: too many weeks without rest', kind: 'system', claims: true }); tell(state, 'laid_up', `You were laid up for ${R.strain.breakWeeks} weeks. ${because(state, 'home')}`); }
  p.meters.stress = Math.round(W.strain * 10) / 10; W.meterStress = p.meters.stress;
  for (const f of r.fixtures) tell(state, f.made ? (f.won ? 'fixture_won' : 'fixture_flat') : 'fixture_missed', `${LABEL[f.f.claim]}: ${f.made ? (f.won ? 'it came off' : 'you were there; it did not take') : `missed; ${['riding', 'assoc'].includes(f.f.claim) ? W.challenger.name : W.hillRival.name} went in your place`} (${f.d > 0 ? '+' : ''}${Math.round(f.d)}).`, { claim: f.f.claim, d: r1(f.d), minor: true });
  W.hist.push({ week: state.week, ask: Object.fromEntries(ALL.map((c) => [c, r1(r.asks[c].total)])), gave: Object.fromEntries(ALL.map((c) => [c, r1(r.given[c] || 0)])), travel: r.travel, usable: r.usable.hours, L: Object.fromEntries(ALL.map((c) => [c, Math.round(before[c])])), strain: Math.round(W.strain) });
  if (W.hist.length > 26) W.hist.splice(0, W.hist.length - 26);
  if (W.story.length > 400) W.story.splice(0, W.story.length - 400);
  W.lastWeek = { week: state.week, asks: Object.fromEntries(ALL.map((c) => [c, r.asks[c]])), given: r.given, eff: r.eff, dL: r.dL, usable: r.usable, travel: r.travel, cut: r.cut };
}
function syncHeld(state) {
  const p = state.player, W = W_(state);
  const old = Object.fromEntries((W.held || []).map((h) => [h.post, h]));
  W.held = (p.posts || []).map((x) => ({ post: x.post, tier: x.tier ?? POSTS[x.post]?.tier ?? 0, claim: x.claim || POST_CLAIM[x.post] || 'file', label: x.detail || POSTS[x.post]?.label || x.post, clock: old[x.post]?.clock || 0, warned: old[x.post]?.warned || false, since: x.since, review: old[x.post]?.review ?? null }));
  for (const h of W.held) if (h.tier >= R.review.from && h.review == null) h.review = state.week + R.review.every;
}
/** After the engine's own events of the week: clocks, contests, the nomination. */
export function settle(state, world) {
  seatCheck(state);
  const p = state.player, W = W_(state), wk = state.week;
  const M = model(state, world), L = M.L;
  pickHill(state, world); syncHeld(state);
  const rng = rngFor(state, 'claims-settle');
  const mp = (p.position || 'mp') === 'mp' && Object.values(state.ridings).some((r) => r.mp === p.id);
  const camp = M.phase === 'campaign';
  // --- the friend
  const F = W.friend;
  if (!F.lost && F.t < R.friend.line) { F.lost = true; F.lostWeek = wk; tell(state, 'friend_lost', `${F.name} no longer takes your calls. ${because(state, 'caucus')}`, { loss: 'friend' }); }
  else if (F.lost && F.t >= R.friend.back) { F.lost = false; tell(state, 'friend_back', `${F.name} came by your office and sat down. You are speaking again.`, { back: 'friend', after: wk - F.lostWeek }); }
  // --- what you hold: a line and a clock
  if (mp && !camp) for (const h of [...W.held]) {
    if (MD.under(M, h) && wk - (h.since || 0) >= (R.keep.grace || 0)) {
      h.clock += 1;
      if (h.clock === 2 && !h.warned) { h.warned = true; const c = L[h.claim] < MD.lineFor(h) ? h.claim : 'house'; tell(state, 'post_warning', `${h.label}: ${low(c)} stands at ${Math.round(L[c])}; the line is ${c === 'house' ? R.keep.house : MD.lineFor(h)}. ${R.keep.clock - h.clock} weeks to put it right.`); }
      if (h.clock >= R.keep.clock) {
        const c = L[h.claim] < MD.lineFor(h) ? h.claim : 'house';
        p.posts = p.posts.filter((x) => x.post !== h.post);
        if (h.post === 'committee_member') { p.house.committee = null; W.committeeFrom = wk + 6; W.lostCommittee = wk; }
        if (['minister_of_state', 'minister'].includes(h.post)) p.minister = null;
        W.held = W.held.filter((x) => x !== h);
        W.lastLost = { tier: h.tier, week: wk };
        tell(state, 'post_lost', `${h.label} goes to ${W.hillRival.name}. ${because(state, c)}`, { loss: h.tier === 0 ? 'committee' : 'post', post: h.post, tier: h.tier, to: W.hillRival.id });
      }
    } else { h.clock = Math.max(0, h.clock - 1); if (!h.clock) h.warned = false; }
  }
  // --- the shuffle: twice a year the leader weighs you against the colleague who wants it
  if (mp && !camp) for (const h of [...W.held]) if (h.review != null && wk >= h.review) {
    h.review = wk + R.review.every;
    const S = MD.contestScores(M, { claim: h.claim, tier: Math.min(3, h.tier) }); let mine = S.mine + rng.normal(0, R.contest.sdMine), theirs = S.theirs + rng.normal(0, R.contest.sdTheirs);
    if (HOOK.review) { const z = HOOK.review(state, M, { rung: h.tier, claim: h.claim, theirs: S.theirs, post: h.post }); mine = z.y; theirs = z.won ? Math.min(z.n, z.y) : Math.max(z.n, z.y + 0.1); }
    if (mine + R.review.edge >= theirs) { tell(state, 'post_kept', `${h.tier >= 2 ? 'The leader shuffled the front bench' : 'The caucus posts were handed out again'}. You keep yours: ${h.label} (${Math.round(mine)} to ${W.hillRival.name}'s ${Math.round(theirs)}).`); continue; }
    p.posts = p.posts.filter((x) => x.post !== h.post); if (['minister_of_state', 'minister'].includes(h.post)) p.minister = null;
    W.held = W.held.filter((x) => x !== h); W.lastLost = { tier: h.tier, week: wk };
    tell(state, 'post_lost', `${h.tier >= 2 ? 'The leader shuffled the front bench' : 'The caucus posts were handed out again'}. ${h.label} goes to ${W.hillRival.name} (${Math.round(theirs)} to ${Math.round(mine)}). ${because(state, h.claim)}`, { loss: 'post', post: h.post, tier: h.tier, to: W.hillRival.id, how: 'shuffle' });
  }
  // --- the committee seat: struck at week 20, and again each quarter for a member who has none
  if (mp && !camp && !p.house?.committee && !W.held.some((h) => h.tier >= 2) && wk >= 20 && wk >= (W.committeeFrom ?? 20)) {
    if (L.file >= (wk === 20 ? 25 : R.committeeAgain.file) && L.house >= (wk === 20 ? 25 : R.committeeAgain.house)) {
      W.assign = true;   // the engine's own assignCommittee fills it (patched turn.js)
      tell(state, 'committee_won', !W.hadCommittee ? 'The striking committee gives you a seat.' : 'The striking committee gives you a seat again.', W.lostCommittee ? { back: 'committee', after: wk - W.lostCommittee } : {}); W.lostCommittee = null;
      W.hadCommittee = true;
    } else { W.committeeFrom = wk + (wk === 20 ? R.committeeAgain.every : 4); if (wk === 20) tell(state, 'committee_passed', `The striking committee leaves you off. ${W.hillRival.name} gets the seat you wanted. ${because(state, L.file < 25 ? 'file' : 'house')}`, { loss: 'opening' }); }
  }
  // --- an opening: you and a named colleague want the same post
  if (mp && !camp && wk >= (W.nextOpening ?? R.contest.first)) { W.nextOpeningWas = W.nextOpening; W.nextOpening = wk + R.contest.every; opening(state, world, M, rng); W.hillRival.form = r1(rng.normal(0, R.contest.form)); }
  // --- the nomination
  nomination(state, world, M, rng, mp, camp);
}
export const HOOK = { opening: null, review: null };
function opening(state, world, M, rng) {
  const p = state.player, W = W_(state);
  const top = Math.max(0, ...p.posts.map((x) => x.tier ?? POSTS[x.post]?.tier ?? 0));
  const gov = state.government?.party === p.party;
  const rung = top >= 2 ? null : top >= 1 ? 2 : top >= 0.5 ? 1 : 0.5;
  if (rung == null) return;
  const kinds = rung === 0.5 ? ['caucus_committee_secretary', 'special_committee_seat', 'deputy_regional_chair', ...(gov ? ['bill_lead'] : [])] : rung === 1 ? (gov ? ['parl_secretary', 'regional_chair', 'prized_committee'] : ['critic', 'prized_committee']) : gov ? ['minister_of_state'] : ['front_critic'];
  const post = rng.pick(kinds), claim = POST_CLAIM[post];
  if (rung === 2 && gov) return;   // the ministry is the Prime Minister's: the engine's own cabinet code decides it
  const label = post === 'front_critic' ? 'Front-bench critic' : POSTS[post].label;
  const need = R.keep.line[rung];
  if (M.L[claim] < need || M.L.house < R.contest.minHouse) { tell(state, 'opening_unready', `${label} came open. You were not ready: ${low(M.L[claim] < need ? claim : 'house')} at ${Math.round(M.L[M.L[claim] < need ? claim : 'house'])}. ${W.hillRival.name} took it.`, { post, tier: rung, loss: 'opening' }); return; }
  const S = MD.contestScores(M, { claim, tier: rung });
  let mine = S.mine + rng.normal(0, R.contest.sdMine), theirs = S.theirs + rng.normal(0, R.contest.sdTheirs);
  if (HOOK.opening) { const z = HOOK.opening(state, M, { rung, claim, theirs: S.theirs }); mine = z.y; theirs = z.won ? Math.min(z.n, z.y) : Math.max(z.n, z.y + 0.1); }
  if (mine >= theirs) {
    p.posts = p.posts.filter((x) => (x.tier ?? POSTS[x.post]?.tier ?? 0) === 0);
    p.posts.push({ post: post === 'front_critic' ? 'critic' : post, detail: label, since: state.week, tier: rung, claim });
    state.log.push({ week: state.week, type: 'post_won', ref: post, tier: rung });
    const back = W.lastLost && W.lastLost.tier >= 0.5 && rung >= W.lastLost.tier ? { back: 'post', after: state.week - W.lastLost.week } : {}; if (back.back) W.lastLost = null;
    tell(state, 'post_won', `${label} is yours. ${W.hillRival.name} wanted it too (${Math.round(mine)} to ${Math.round(theirs)}).`, { post, tier: rung, ...back });
  } else tell(state, 'post_missed', `${label} goes to ${W.hillRival.name} (${Math.round(theirs)} to ${Math.round(mine)}).`, { post, tier: rung, loss: 'opening' });
}
function nomination(state, world, M, rng, mp, camp) {
  const p = state.player, W = W_(state), wk = state.week, C = W.challenger;
  const R0 = R.challenger, canStand = mp || p.position === 'candidate';
  if (!canStand || p.contest?.kind === 'by' || p.ridingDeferred) { W.meeting = null; return; }
  const due = state.electionDue?.week ?? null;
  if (!W.meeting) {
    if (W.nomination === 'held' && wk > (C.quietTo ?? 0)) {
      if (!camp && C.s >= R0.fileAt) { W.meeting = { week: wk + R0.meeting, push: 0, kind: 'challenge' }; tell(state, 'challenge', `${C.name} files for the nomination in your riding. The meeting is in ${R0.meeting} weeks. ${because(state, 'assoc')}`); }
      else if (camp && due && due - wk > 5 && C.s >= R0.writAt) { W.meeting = { week: wk + R0.writMeeting, push: 0, kind: 'writ' }; tell(state, 'challenge', `The writs are out and ${C.name} wants your place on the ballot. The meeting is in ${R0.writMeeting} weeks.`); }
    } else if (W.nomination === 'lost' && wk >= (W.lostNomWeek ?? 0) + R.reopen.after && M.L.assoc >= R.reopen.assoc && !(due && due - wk < 3)) { W.meeting = { week: Math.min(wk + R.reopen.meeting, due ? due - 2 : 1e9), push: 0, kind: 'again' }; tell(state, 'reopened', `Enough members have signed: the nomination is open again. The meeting is in ${W.meeting.week - wk} weeks.`); }
    return;
  }
  if (due && W.meeting.week > due - 2) W.meeting.week = Math.max(wk, due - 2);
  if (wk < W.meeting.week) return;
  const share = clamp(MD.hall(M) + rng.normal(0, R.vote.sd), 5, 95), mem = Math.round((p.association?.members || 900) * 0.45);
  const mine = Math.round(mem * share / 100), theirs = mem - mine, won = share >= 50;
  const kind = W.meeting.kind;
  W.meeting = null;
  if (won) {
    const back = W.nomination === 'lost' ? { back: 'nomination', after: wk - W.lostNomWeek } : {};
    W.nomination = 'held'; C.s = R0.resetWin; C.quietTo = wk + R0.quietAfterWin;
    if (p.position === 'candidate') p.contest = { kind: 'general', ridingId: p.ridingId, nominated: true, stayed: true };
    tell(state, 'nomination_won', `The members kept you, ${mine} to ${theirs}. ${C.name} shook your hand.`, back);
  } else {
    if (W.nomination !== 'lost') tell(state, 'nomination_lost', `${C.name} took your nomination, ${theirs} to ${mine}. ${because(state, 'assoc')}`, { loss: 'nomination', to: C.id }); else tell(state, 'nomination_lost_again', `The members said no again, ${theirs} to ${mine}.`);
    W.nomination = 'lost'; W.lostNomWeek = wk; C.quietTo = wk;
    if (p.position === 'candidate') p.contest = { kind: 'lost', ridingId: p.ridingId, heldWeek: wk };
  }
}
/** Election night, before the count: who is on the ballot, and what the campaign's hours were worth in points. */
export function beforeElection(state, world) {
  const p = state.player, W = W_(state); if (!W) return null;
  W.electionWasMp = Object.values(state.ridings).some((r) => r.mp === p.id);
  const M = model(state, world);
  if (W.nomination === 'lost') {
    if (W.electionWasMp) { state.ridings[p.ridingId].mp = null; p.position = 'candidate'; p.contest = { kind: 'lost', ridingId: p.ridingId, heldWeek: state.week }; tell(state, 'seat_lost', `You were not on the ballot. ${W.challenger.name} had the nomination.`, { loss: 'seat', why: 'nomination' }); W.lostSeatWeek = state.week; }
    return null;
  }
  const E = R.election, camp = W.hist.filter((h) => h.week >= state.week - 10 && h.ask.riding >= 30).slice(-10);
  const avg = camp.length ? camp.reduce((s, h) => s + h.gave.riding, 0) / camp.length : 0;
  const ground = clamp((avg - E.groundAt) / E.groundPer, -E.groundCap, E.groundCap), press = clamp((M.L.press - E.pressAt) / E.pressPer, -E.pressCap, E.pressCap);
  // the engine already counts (standing - 50) / 8, held to 6: give it the difference
  const engine = clamp((M.L.riding - 50) / 8, -6, 6), name = MD.namePts(M);
  W.electionPts = { local: r1(name), remembered: Math.round(W.remembered ?? 50), ground: r1(ground), press: r1(press), hours: Math.round(avg) };
  if (p.position !== 'mp' && p.position !== 'candidate') return null;
  return { [p.ridingId]: { [p.party]: ground + press + name - engine } };
}
export function afterElection(state, world, res) {
  const p = state.player, W = W_(state); if (!W) return;
  const seat = Object.values(state.ridings).some((r) => r.mp === p.id);
  const mine = res?.playerMargin;
  W.lastElection = { week: state.week, was: W.electionWasMp, seat, pts: W.electionPts || null, share: res?.playerShare != null ? r1(res.playerShare * 100) : null, ran: W.nomination !== 'lost' };
  (W.elections ||= []).push({ week: state.week, was: W.electionWasMp, seat, ran: W.nomination !== 'lost', pts: W.nomination !== 'lost' ? W.electionPts || null : null, margin: mine != null ? r1(seat ? Math.abs(mine) : -Math.abs(mine)) : null, L: Object.fromEntries(Object.entries(levels(state)).map(([k, v]) => [k, Math.round(v)])) });
  if (W.electionWasMp && !seat && W.nomination !== 'lost') {
    tell(state, 'seat_lost', `You lost the seat${mine != null ? ` by ${r1(Math.abs(mine))} points` : ''}. Your standing at home was worth ${W.electionPts.local} points, the campaign ${W.electionPts.ground}.`, { loss: 'seat', why: 'vote' });
    W.lostSeatWeek = state.week;
    W.challenger.s = Math.min(100, W.challenger.s + R.challenger.afterDefeat);
    if ((p.association?.health ?? 0) < R.keepNomination.assoc || W.challenger.s >= R.keepNomination.s) { W.nomination = 'lost'; W.lostNomWeek = state.week; p.contest = { kind: 'lost', ridingId: p.ridingId, heldWeek: state.week }; tell(state, 'nomination_lost', `The association will choose someone else next time: ${W.challenger.name} is asking.`, { loss: 'nomination', to: W.challenger.id }); }
  } else if (!W.electionWasMp && seat) { tell(state, 'seat_won', 'You are back in the House.', W.lostSeatWeek ? { back: 'seat', after: state.week - W.lostSeatWeek } : {}); W.lostSeatWeek = null; }
  else if (seat) tell(state, 'seat_held', `You held the seat${mine != null ? ` by ${r1(Math.abs(mine))} points` : ''}.`);
  else if (p.position === 'candidate' && p.contest?.kind === 'lost' && W.nomination === 'held') p.contest = { kind: 'general', ridingId: p.ridingId, nominated: true, stayed: true };
  if (!seat) { p.posts = []; if (p.house) p.house.committee = null; W.held = []; }
  W.nextOpening = state.week + 8; W.committeeFrom = state.week + 4;
}
/** By-elections: the way back between general elections. */
export function seatRoad(state, world) {
  const p = state.player, W = W_(state); if (!W || p.position !== 'candidate' || p.contest?.kind === 'by') return null;
  // the party finds a seat for a beaten member whose friends in caucus still speak for them
  const O = R.seatOffer;
  if (W.lostSeatWeek && state.week >= W.lostSeatWeek + O.after && !state.flags?.campaign && state.week >= (W.nextOffer ?? 0)) {
    W.nextOffer = state.week + O.every;
    const rng = rngFor(state, 'claims-seat-offer');
    if (p.meters.caucus >= O.caucus && rng.chance(O.chance)) {
      const odds = Object.keys(state.ridings).filter((rid) => rid !== p.ridingId && state.ridings[rid].mp && partyOf(state, world, state.ridings[rid].mp) === p.party && !state.house.byElections?.[rid]).sort();
      const pick = rng.pick(odds.filter((rid) => world.ridingById[rid].region === world.ridingById[p.ridingId].region)) || rng.pick(odds);
      if (pick) {
        const old = state.ridings[pick].mp; state.ridings[pick].mp = null; if (state.npcs[old]) state.npcs[old].status = 'retired'; recountSeats(state, world);
        state.house.byElections[pick] = { ridingId: pick, vacantWeek: state.week, status: 'called', calledWeek: state.week, pollingWeek: state.week + 6, auto: true, cause: 'resignation', formerMp: old };
        tell(state, 'seat_offer', `The party has a seat for you to fight: ${world.ridingById[pick].name}. Polling day is in 6 weeks.`);
      }
    }
  }
  const called = Object.values(state.house?.byElections || {}).filter((b) => b.status === 'called' && b.pollingWeek - state.week >= 3);
  const good = called.map((b) => { let lead = -99; try { const sh = byElectionOdds(state, world, b.ridingId).shares; const me = (sh[p.party] || 0) * 100; const best = Math.max(...Object.entries(sh).filter(([k]) => k !== p.party).map(([, v]) => v * 100)); lead = me - best; } catch { /* */ } return { rid: b.ridingId, lead: r1(lead) }; }).sort((a, b) => b.lead - a.lead);
  return good[0] || null;
}
/** The engine moved the player to a new riding (a by-election): its association and challenger start again. */
export function newRiding(state, world) { const W = W_(state); W.meeting = null; W.challenger.s = 25; W.challenger.quietTo = state.week + 30; W.nomination = 'held'; void world; }
export function seatCheck(state) { // a by-election won between turns
  const p = state.player, W = W_(state); const seat = Object.values(state.ridings).some((r) => r.mp === p.id);
  if (seat && W.lostSeatWeek) { tell(state, 'seat_won', 'You are back in the House, by a by-election.', { back: 'seat', after: state.week - W.lostSeatWeek }); W.lostSeatWeek = null; W.nomination = 'held'; W.nextOpening = state.week + 8; W.committeeFrom = state.week + 4; }
  return seat;
}
