// THE RULES AS PURE FUNCTIONS. No engine, no screen: the same code runs inside the engine (week.mjs), in the quick
// simulator (fast.mjs) and in the head of the player who looks ahead (bots.mjs).
import { RULES as R, CLAIMS, ALL, SIDE, ATTR, POST_CLAIM } from './rules.mjs';
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r1 = (x) => Math.round(x * 10) / 10;

/** M: {pos, phase, L:{claim: 0..100}, W: the record below, attrs, staff:{riding:skill, hill:skill}, band: travel hours} */
export function newRecord({ challengerBias = 0, rivalBias = 0 } = {}) {
  return { v: 1, worn: {}, strain: R.strain.start, laidUp: 0, fixtures: [], held: [], challenger: { s: R.challenger.start, bias: challengerBias, quietTo: R.challenger.quietStart }, meeting: null, nomination: 'held', hillRival: { s: R.hillRival.start, bias: rivalBias }, friend: { t: R.friend.start, lost: false, favour: null }, hist: [], story: [], give: {} };
}
export const tiredBand = (strain) => [...R.tired].reverse().find((b) => strain >= b.from);
/** Hours you can use this week, and why they are fewer than 112. */
export function usable(M) {
  const W = M.W;
  if (W.laidUp > 0) return { hours: R.strain.breakHours, lost: R.hours - R.strain.breakHours, why: 'laid up' };
  const t = tiredBand(W.strain);
  return { hours: R.hours - t.lost, lost: t.lost, why: t.lost ? t.word : null };
}
export const travelFor = (M, plan) => (M.pos === 'mp' && M.phase === 'sitting' && ((plan.riding || 0) + (plan.assoc || 0)) >= 6 ? M.band : 0);
const heldDuty = (M, c) => (M.W.held || []).filter((h) => h.claim === c).reduce((n, h) => n + R.keep.duty[h.tier] - R.keep.help[h.tier], 0);
/** What each claim asks for this week, with its parts. */
export function asks(M) {
  const B = R.base[M.pos === 'mp' ? 'mp' : 'candidate'][M.phase];
  const out = {};
  for (const c of ALL) {
    const L = M.L[c] ?? 50;
    const plain = B[c] * (R.askAtZero + (1 - R.askAtZero) * L / 50);
    const duty = B[c] || c === 'file' || c === 'caucus' || c === 'press' ? (M.pos === 'mp' && M.phase !== 'campaign' ? heldDuty(M, c) : 0) : 0;
    const fx = (M.W.fixtures || []).filter((f) => f.week === M.week && f.claim === c);
    const fix = fx.reduce((n, f) => n + f.hours, 0);
    const fav = c === 'caucus' && M.W.friend.favour?.week === M.week ? R.friend.favourHours : 0;
    out[c] = { base: B[c], plain, duty, fixture: fix, favour: fav, total: plain + duty + fix + fav };
  }
  return out;
}
export const fresh = (W, c) => Math.max(R.worn.floor, 1 - R.worn.perWeek * (W.worn[c] || 0));
/** Hours that count, from hours given. */
export function counted(M, c, h, base) {
  const t = tiredBand(M.W.strain);
  const f = fresh(M.W, c);
  const own = (Math.min(h, base) + Math.max(0, h - base) * f) * R.skill(M.attrs[ATTR[c]] ?? 5) * t.work;
  const staff = c === 'riding' ? R.staffHours(M.staff.riding ?? 3) : c === 'file' && M.pos === 'mp' ? R.staffHours(M.staff.hill ?? 3) : c === 'press' && M.pos !== 'mp' ? R.staffHours(M.staff.hill ?? 3) : 0;
  return base > 0 || h > 0 ? own + (base > 0 ? staff : 0) : 0;
}
export function odds(M, f) {
  const F = R.fixture, t = tiredBand(M.W.strain);
  return clamp(F.odds + F.perAttr * ((M.attrs[ATTR[f.claim]] ?? 5) - 5) + F.perLevel * ((M.L[f.claim] ?? 50) - 50) + t.odds, F.lo, F.hi);
}
/**
 * One week. plan: hours for the six claims (home gets the rest). roll: () => 0..1, or null for the expected value.
 * Returns {dL, home, asks, eff, fixtures:[{f, made, won}], strain, ...}; changes M.W (worn, strain, rivals, friend).
 */
export function week(M, plan0, roll = null) {
  const W = M.W, A = asks(M);
  const U = usable(M);
  const plan = {}; for (const c of CLAIMS) plan[c] = Math.max(0, plan0[c] || 0);
  const living = M.pos === 'mp' ? 0 : M.phase === 'campaign' ? 0 : R.living;
  let travel = travelFor(M, plan);
  const eve = W.evening || 0; let room = U.hours - travel - living - eve;
  const sum = () => CLAIMS.reduce((n, c) => n + plan[c], 0);
  let cut = 0;
  if (sum() > room) { cut = sum() - room; const k = room / sum(); for (const c of CLAIMS) plan[c] *= k; }
  const home = Math.max(0, U.hours - travel - living - eve - sum());
  const out = { asks: A, given: { ...plan, home }, eff: {}, dL: {}, fixtures: [], travel, living, usable: U, cut, home };
  // the claims
  for (const c of CLAIMS) {
    const a = A[c];
    const eff = counted(M, c, plan[c], a.base + a.duty + a.fixture + a.favour);
    out.eff[c] = eff;
    out.dL[c] = a.total > 0 ? clamp(R.gain[c] * (eff - a.total), -R.capWeek, R.capWeek) : 0;
    if (a.base > 0 && plan[c] >= R.worn.pushAt * (a.base + a.duty)) W.worn[c] = Math.min(R.worn.max, (W.worn[c] || 0) + 1);
    else if ((W.worn[c] || 0) > 0) W.worn[c] -= 1;
  }
  W.remembered = (W.remembered ?? 50) + R.memory.rate * ((M.L.riding ?? 50) - (W.remembered ?? 50));
  // home, and tiredness
  const restCounts = (M.L.home ?? 50) < R.strain.coldHome ? R.strain.coldRest : 1;
  out.dL.home = clamp(R.gain.home * (home - A.home.total), -R.capWeek, R.capWeek);
  out.eff.home = home;
  // fixtures: the week's set-piece on each side
  for (const f of (W.fixtures || []).filter((x) => x.week === M.week)) {
    const made = f.yes !== undefined ? f.yes : out.eff[f.claim] >= R.fixture.needs * A[f.claim].total - 0.01;
    const p = odds(M, f);
    let d, won = null;
    if (!made) { d = -f.swing * R.fixture.miss; if (f.claim === 'riding' || f.claim === 'assoc') W.challenger.s = Math.min(100, W.challenger.s + R.fixture.missRival); else W.hillRival.s = Math.min(100, W.hillRival.s + R.fixture.missRival); }
    else { const seen = f.swing * (R.fixture.pressAt0 + R.fixture.pressPer * (M.L.press ?? 35)); // what the papers saw counts for more
      if (roll) { won = roll() < p; d = won ? seen : seen * R.fixture.consolation; } else d = seen * (p + (1 - p) * R.fixture.consolation); }
    out.dL[f.claim] += d;
    out.fixtures.push({ f, made, won, odds: p, d });
  }
  const s0 = W.strain;
  let ds = clamp(R.strain.perHour * (R.strain.rest - home * restCounts) + R.strain.drift, R.strain.down, R.strain.up);
  W.strain = clamp(W.strain + ds, 0, 100);
  out.laidUp = false;
  if (W.laidUp > 0) W.laidUp -= 1;
  if (W.strain >= R.strain.breakAt) { W.strain = R.strain.breakTo; W.laidUp = R.strain.breakWeeks; out.laidUp = true; }
  out.strain = { from: s0, to: W.strain };
  // the friend
  const F = W.friend;
  if (F.favour?.week === M.week) { const ok = F.favour.yes !== undefined ? F.favour.yes : out.eff.caucus >= R.friend.needs * A.caucus.total - 0.01; out.favour = ok; F.t = clamp(F.t + (ok ? R.friend.done : R.friend.missed), 0, 100); F.favour = null; }
  { const gap = Math.min(100, (M.L.caucus ?? 50) + R.friend.above) - F.t; F.t = clamp(F.t + (gap > 0 ? R.friend.rateUp : R.friend.rate) * gap, 0, 100); }
  // the rivals: strong where you are weak
  const Lr = M.L.riding ?? 50, La = M.L.assoc ?? 50;
  const C = R.challenger, T = clamp(C.top - C.a * La - C.r * Lr + (W.challenger.bias || 0), 0, 100);
  W.challenger.s = clamp(W.challenger.s + C.rate * (T - W.challenger.s), 0, 100);
  const H = R.hillRival, TH = clamp(H.top - H.file * (M.L.file ?? 40) - H.caucus * (M.L.caucus ?? 40) - H.house * (M.L.house ?? 50) + (W.hillRival.bias || 0), 0, 100);
  W.hillRival.s = clamp(W.hillRival.s + H.rate * (TH - W.hillRival.s), 0, 100);
  if (W.meeting) W.meeting.push = Math.min(R.vote.pushCap / R.vote.pushPerHour, (W.meeting.push || 0) + Math.max(0, plan.assoc - A.assoc.base));
  return out;
}
/** Points your name is worth on the ballot: some of your standing now, more of what the riding remembers. */
export const namePts = (M) => clamp((R.memory.share * M.L.riding + (1 - R.memory.share) * (M.W.remembered ?? 50) - R.memory.at) / R.memory.div, -R.memory.cap, R.memory.cap);
/** Your share of the hall if the nomination meeting were tonight (per cent, before luck). */
export function hall(M) {
  const V = R.vote, W = M.W;
  return 50 + V.a * (M.L.assoc - V.aAt) + V.r * (M.L.riding - V.rAt) - V.s * (W.challenger.s - V.sAt) + Math.min(V.pushCap, V.pushPerHour * (W.meeting?.push || 0)) + (W.friend.lost ? -V.friend : W.friend.t >= 60 ? V.friend : 0);
}
/** Your score and the rival's for an opening. */
export function contestScores(M, { claim, tier }) {
  const K = R.contest, L = M.L, W = M.W;
  const mine = K.post * L[claim] + K.caucus * L.caucus + K.house * L.house + K.press * L.press + K.file * L.file + (W.friend.lost ? -K.friend : W.friend.t >= 60 ? K.friend : 0);
  const theirs = K.tier[tier] + K.s * (W.hillRival.s - 50) + (W.hillRival.form || 0);
  return { mine, theirs };
}
export const lineFor = (h) => R.keep.line[h.tier];
/** Is a thing you hold under its line now? */
export const under = (M, h) => M.L[h.claim] < lineFor(h) || M.L.house < R.keep.house;

// ------------------------------------------------------------------------------------------------ the two staff weeks
/** Fill hours in order, each step up to a share of the ask, until the room is gone. */
function fill(M, steps, rest) {
  const A = asks(M), U = usable(M), plan = Object.fromEntries(CLAIMS.map((c) => [c, 0]));
  const living = M.pos === 'mp' || M.phase === 'campaign' ? 0 : R.living;
  const t = tiredBand(M.W.strain);
  const need = (c, share, of = 'ask') => { // hours to give so that the counted hours reach a share of the ask (or of the ask at 50)
    const a = A[c]; if (!a.total) return 0;
    const b = a.base + a.duty + a.fixture + a.favour; const sk = R.skill(M.attrs[ATTR[c]] ?? 5) * t.work;
    const want = (of === 'push' ? a.total + share * a.base : share * (of === 'base' ? b : a.total)) - counted(M, c, 0, b);
    if (want <= 0) return 0;
    const h = want / sk; return h <= b ? h : b + (h - b) / fresh(M.W, c);
  };
  for (const [c, share, of] of steps) {
    const w = Math.max(plan[c], need(c, share, of));
    const used = CLAIMS.reduce((n, k) => n + plan[k], 0);
    const tr = travelFor(M, { ...plan, [c]: w });
    const room = U.hours - living - rest - tr - used + plan[c];
    plan[c] = Math.max(plan[c], Math.min(w, Math.max(0, room)));
  }
  for (const c of CLAIMS) plan[c] = Math.floor(plan[c] * 2) / 2;
  return plan;
}
export { fill };
/** The riding staffer's week and the Hill staffer's week: each pushes its own side and spreads what is left over the rest. */
function sideWeek(M, own, rest) {
  const P = R.proposal, others = CLAIMS.filter((c) => !(c in own));
  // a staffer pushes a weak claim hard and only holds one that already stands high
  const ownSteps = Object.entries(own).sort((p, q) => (M.L[p[0]] ?? 50) - (M.L[q[0]] ?? 50)).map(([c, k]) => [c, k * clamp((P.holdAt - (M.L[c] ?? 50)) / 25, P.ease, 1), 'push']);
  const used = (p) => CLAIMS.reduce((n, c) => n + p[c], 0) + travelFor(M, p);
  const at = (x, k = 0) => fill(M, [...ownSteps.map(([c, s, o]) => [c, s + k, o]), ...others.map((c) => [c, x * (P.other[c] ?? 1), 'base'])], rest);
  const room = usable(M).hours - rest - (M.pos === 'mp' || M.phase === 'campaign' ? 0 : R.living);
  let lo = 0, hi = 1, plan = at(0);
  for (let i = 0; i < 7; i++) { const x = (lo + hi) / 2, p = fillFree(M, [...ownSteps, ...others.map((c) => [c, x * (P.other[c] ?? 1), 'base'])]); if (used(p) <= room) { lo = x; } else hi = x; }
  plan = at(lo);
  // hours still over: more of the staffer's own side
  if (lo > 0.95) { let kl = 0, kh = 1.2; for (let i = 0; i < 6; i++) { const k = (kl + kh) / 2, p = fillFree(M, [...ownSteps.map(([c, s, o]) => [c, s + k, o]), ...others.map((c) => [c, lo * (P.other[c] ?? 1), 'base'])]); if (used(p) <= room) kl = k; else kh = k; } plan = at(lo, kl); }
  return plan;
}
/** The hours a set of shares would take, with no limit. */
function fillFree(M, steps) { const m = { ...M, W: { ...M.W, laidUp: 0 } }; return fill(m, steps, -400); }
export function proposals(M) {
  const W = M.W, P = R.proposal;
  const rest = W.strain >= P.restAt ? P.restMore : P.rest;
  const hk = M.phase === 'campaign' ? 'campaign' : M.pos === 'mp' ? 'hill' : 'party';
  // with a nomination meeting called, the Hill staffer clears the time for it too
  const hillOwn = W.meeting ? { assoc: P.meetingPush, ...P[hk] } : P[hk];
  const a = { id: 'home', by: 'riding', plan: sideWeek(M, M.phase === 'campaign' ? P.homeCampaign : P.home, rest) }, b = { id: 'hill', by: 'hill', plan: sideWeek(M, hillOwn, rest) };
  const fx = (side) => (W.fixtures || []).filter((f) => SIDE[f.claim] === side).reduce((n, f) => n + f.swing, 0);
  const d = fx('home') - fx('hill');
  const homeFirst = W.meeting ? true : M.phase === 'campaign' ? true : d === 0 ? Math.floor(M.week / 2) % 2 === 0 : d > 0;
  return homeFirst ? [a, b] : [b, a];
}
/** What a plan would do over the next two weeks, for the card: whole-number ranges the player can read. */
export function forecast(M, plan) {
  const m = clone(M); const t = Object.fromEntries(ALL.map((c) => [c, 0]));
  for (let i = 0; i < 2; i++) { const r = week(m, plan, null); for (const c of ALL) { t[c] += r.dL[c]; m.L[c] = clamp(m.L[c] + r.dL[c], 0, 100); } m.week += 1; }
  return { dL: Object.fromEntries(ALL.map((c) => [c, Math.round(t[c])])), strain: Math.round(m.W.strain - M.W.strain) };
}
export const clone = (M) => ({ ...M, L: { ...M.L }, W: { ...M.W, worn: { ...M.W.worn }, challenger: { ...M.W.challenger }, hillRival: { ...M.W.hillRival }, friend: { ...M.W.friend, favour: M.W.friend.favour ? { ...M.W.friend.favour } : null }, meeting: M.W.meeting ? { ...M.W.meeting } : null, held: M.W.held.map((h) => ({ ...h })), fixtures: M.W.fixtures } });
/** The set-pieces of a week, drawn one turn ahead so they can be pencilled in. rng: engine-style {int, range, chance, pick}. */
export function drawFixtures(M, wk, phase, rng) {
  const F = R.fixture, out = [];
  const mk = (claim) => ({ id: `fx-${wk}-${claim}`, week: wk, claim, hours: rng.int(F.hours[0], F.hours[1]), swing: rng.int(F.swing[0], F.swing[1]) });
  if (phase === 'sitting') { out.push(mk(rng.pick(['riding', 'riding', 'riding', 'assoc', 'assoc']))); out.push(mk(rng.pick(M.pos === 'mp' ? ['house', 'file', 'file', 'caucus', 'press'] : ['caucus', 'press']))); }
  else if (phase === 'recess') { if (rng.chance(F.recessHome)) out.push(mk(rng.pick(['riding', 'riding', 'riding', 'assoc', 'assoc']))); if (rng.chance(F.recessHill)) out.push(mk(rng.pick(M.pos === 'mp' ? ['file', 'caucus', 'press'] : ['caucus', 'press']))); }
  else out.push(mk('riding'));
  return out;
}
export { r1 };
