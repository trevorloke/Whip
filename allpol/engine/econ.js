// The economy (BUDGET-ECONOMY §2; ARCH §3 econ.js, D20). A port of design/calibration/econ-sim.mjs behind
// stepQuarter(): the same equations and coefficients, one quarter at a time, so the hands-off run reproduces the
// prototype exactly. M1a reads the indicators (CPI, unemployment, Bank rate, prime, oil, C$) interpolated weekly
// between quarters. fiscal.js, measures.js, bank.js, budget.js, regulation.js and regions.js are reserved for M2.
import { quarterIndex } from './time.js';
import { round, clamp } from './util.js';
import { rngFrom } from './rng.js';

// ---------- World inputs (exogenous; recalled series, quarterly; q = 0 is 1979Q1) ----------
export const WORLD_INPUTS = Object.freeze({
  usFF: [10.1, 10.2, 10.9, 13.6, 15.1, 12.7, 9.8, 15.9, 16.6, 17.8, 17.6, 13.6, 14.2, 14.5, 11.0, 9.3, 8.7, 8.8, 9.5, 9.4, 9.7, 10.6, 11.4, 9.3],
  usG: [0.7, 0.4, 2.9, 1.0, 1.3, -8.0, -0.5, 7.7, 8.1, -2.9, 4.9, -4.3, -6.1, 1.8, -1.5, 0.2, 5.4, 9.4, 8.1, 8.5, 8.2, 7.2, 4.0, 3.2],
  usPi: [10.0, 13.5, 12.5, 13.0, 16.5, 13.5, 8.5, 11.5, 10.5, 8.5, 11.0, 6.5, 3.0, 5.5, 6.5, 2.0, 1.0, 4.5, 4.0, 4.0, 5.0, 4.0, 4.0, 3.5],
  oilUsd: [16, 28, 34, 40, 37, 36, 36, 37, 38, 36, 34, 34, 33, 32, 33, 32, 29, 29, 30, 29, 29, 29, 28, 28],
  usd: [100, 100, 100, 100, 99, 98, 98, 101, 108, 114, 118, 116, 120, 124, 128, 128, 130, 133, 138, 138, 140, 143, 150, 152],
  usHs: [1.6, 1.8, 1.8, 1.6, 1.3, 1.1, 1.4, 1.5, 1.4, 1.2, 1.0, 0.9, 0.9, 1.0, 1.1, 1.3, 1.6, 1.7, 1.8, 1.7, 1.9, 1.9, 1.6, 1.6],
});

// ---------- The historical NPC policy track ----------
export const HIST_POLICY = Object.freeze({
  domOil: [13.0, 13.75, 14.0, 14.0, 15.0, 15.0, 16.75, 16.75, 18.75, 19.0, 19.5, 23.5, 27.0, 28.0, 30.5, 31.0, 33.0, 33.0, 34.0, 34.0, 36, 36, 37, 37],
  fiscalImpulse: [0, 0, 0, 0, 0, 0, 0, 0.4, 0.6, 0.6, 0.6, 0.3, 0.2, 0.2, 0.0, 0.0, 0.3, 0.6, 0.8, 0.8, 0.9, 1.0, 1.0, 1.0],
  bizShock: [0, 0, 0, 0, 0, 0, 0, -4, -2, -2, -5, -4, -3, 0, 0, 0, 3, 2, 0, 0, 0, 0, 3, 2],
  controls: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0, 0],
  indirect: [0, 0, 0, 0, 0, 0, 0, 0.3, 0.4, 0, 0, 0.3, 0.3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.2],
});

// ---------- Coefficients (the prototype's P, verbatim) ----------
export const COEF = Object.freeze({
  potG: (q) => (q < 8 ? 3.0 : 2.6), phi: 0.9, aUS: 0.14, aR: 0.2, rStar: 3.0, aF: 0.9, aOil: -0.010, aConf: 1.5, okun: 0.65,
  uAdj: 0.63, hyst: 0.08, lam: 0.48, mu: 0.22, beta: 0.24, oilPass: 0.036, fxPass: 0.2, ctrl: -1.1, rebound: 0.25, rho: 0.67,
  wUS: 0.72, usSpread: 0.6, fxDef: 0.42, fxComfort: 85.0, piTgt: 6.0, anchorW: 0.17, piLR: 4.6, kDiff: 1.08, kUsd: 0.14, kOil: 0.04,
  kConf: 0.06, eAdj: 0.4,
});
export const QUARTERS = 24;
export const INITIAL = Object.freeze({ y: 1.0, u: 7.5, uStar: 7.3, pi: 9.5, piE: 9.0, i: 11.25, e: 85.5, ePPP: 84.5, conf: 55, cons: 52, Ypot: 100, P: 100, ctrlStock: 0 });
const lastVal = (arr, q) => arr[Math.min(q, arr.length - 1)];

// ---------- After the recalled years (batch 9): a world that keeps moving, and policy that is the game's own ----------
// Past 1984 the outside world is a set of seeded, mean-reverting processes (American growth, rates and prices, world
// oil, the U.S. dollar), with the odd American recession and oil shock; the policy track is no longer history's but
// what this game's governments do (econ.gamePolicy). Every variable is held inside plausible bounds.
export const LONG_RUN = Object.freeze({
  usG: { mean: 2.6, rho: 0.55, sd: 1.6, lo: -6, hi: 9 },
  usPi: { mean: 2.8, rho: 0.8, sd: 0.7, lo: -1.5, hi: 12 },
  usFF: { rho: 0.75, sd: 0.5, lo: 0.25, hi: 16 },           // the Fed's own reaction: neutral 1.5 real, plus its inflation and growth
  oilUsd: { rho: 0.85, sd: 0.09, trend: 0.02, base: 28, lo: 9, hi: 240 },   // log price around a trend that rises 2 per cent a year
  usd: { mean: 112, rho: 0.9, sd: 3, lo: 80, hi: 150 },
  usHs: { mean: 1.5, rho: 0.8, sd: 0.12, lo: 0.6, hi: 2.4 },
  recession: 0.035, oilShock: 0.03,
});
export const BOUNDS = Object.freeze({ y: [-7.9, 7.9], u: [2.5, 20], uStar: [4, 11], pi: [-2, 15], piE: [-1, 14], i: [0.25, 20], e: [50, 110], ePPP: [55, 105], conf: [5, 95], cons: [5, 95] });
/** The Bank's mandate after the recalled years: inflation targeting from 1991, a smaller weight on New York. */
export const MANDATE = Object.freeze({ fromQ: 48, piTgt: 2, piLR: 2.2, wUS: 0.35, fxComfort: 72, uStarHome: 7, uStarPull: 0.1, hyst: 0.03, anchorW: 0.35, piK: 1.0, yK: 0.5, pppHome: 80, pppPull: 0.02 });

/** The recalled inputs for quarter q, or the generated ones once the record runs out (kept on E.ext, two quarters deep). */
export function inputsAt(E, q, world = WORLD_INPUTS) {
  const n = world.usFF.length;
  if (q < n) return Object.fromEntries(Object.keys(world).map((k) => [k, world[k][q]]));
  E.ext ||= { q: n - 1, cur: Object.fromEntries(Object.keys(world).map((k) => [k, world[k][n - 1]])), prev: null, shocks: [] };
  while (E.ext.q < q) {
    const nq = E.ext.q + 1, c = E.ext.cur, r = rngFrom(E.seed ?? 1979, 'world-inputs', nq), L = LONG_RUN;
    const ar = (k, mean) => clamp(mean + L[k].rho * (c[k] - mean) + r.normal(0, L[k].sd), L[k].lo, L[k].hi);
    let usG = ar('usG', L.usG.mean);
    const rec = r.chance(L.recession);
    if (rec) { usG = clamp(usG - r.range(3, 6), L.usG.lo, L.usG.hi); E.ext.shocks.push({ q: nq, kind: 'us_recession' }); }
    const usPi = ar('usPi', L.usPi.mean);
    const ffStar = clamp(1.5 + usPi + 0.5 * (usPi - 2) + 0.4 * (usG - L.usG.mean), L.usFF.lo, L.usFF.hi);
    const usFF = clamp(L.usFF.rho * c.usFF + (1 - L.usFF.rho) * ffStar + r.normal(0, L.usFF.sd), L.usFF.lo, L.usFF.hi);
    const trend = Math.log(L.oilUsd.base) + L.oilUsd.trend * (nq - n) / 4;
    let lo = trend + L.oilUsd.rho * (Math.log(c.oilUsd) - trend) + r.normal(0, L.oilUsd.sd);
    if (r.chance(L.oilShock)) { const up = r.chance(0.55); lo += up ? r.range(0.25, 0.6) : -r.range(0.25, 0.5); E.ext.shocks.push({ q: nq, kind: up ? 'oil_spike' : 'oil_collapse' }); }
    const oilUsd = round(clamp(Math.exp(lo), L.oilUsd.lo, L.oilUsd.hi), 1);
    const usd = ar('usd', L.usd.mean), usHs = ar('usHs', L.usHs.mean);
    if (E.ext.shocks.length > 12) E.ext.shocks.splice(0, E.ext.shocks.length - 12);
    E.ext.prev = c;
    E.ext.cur = { usFF: round(usFF, 2), usG: round(usG, 2), usPi: round(usPi, 2), oilUsd, usd: round(usd, 1), usHs: round(usHs, 2) };
    E.ext.q = nq;
  }
  if (q === E.ext.q) return E.ext.cur;
  if (q === E.ext.q - 1 && E.ext.prev) return E.ext.prev;
  return E.ext.cur;
}

/** A neutral policy for a quarter past the recalled track (no state in hand): market oil, no impulse. */
const neutralPolicy = (oilC) => ({ domOil: oilC, fiscalImpulse: 0, bizShock: 0, controls: 0, indirect: 0 });
/**
 * The policy this game's government is running, for quarter q (past the historical track): the governing party's
 * stance on the budget (its economic ideology), a budget that survived its confidence vote or a government that has
 * just lost one, an election-year sweetener, a minority's price for support, and confidence shaken by a fall.
 */
export function gamePolicy(state, E, q, oilC) {
  const gov = state.government?.party || 'PC';
  const econ = state.parties?.[gov]?.ideology?.econ ?? 0;   // -100 the left .. 100 the right
  const prev = E.pol?.[q - 1] || {};
  let target = -econ / 100 * 0.9;                            // a party of the left runs bigger deficits; the right consolidates
  if (state.government?.minority) target += 0.25;
  if (state.flags?.campaign || state.electionDue) target += 0.3;
  const C = state.house?.conf;
  const yr = +String(state.date || '1985').slice(0, 4);
  const budget = (C?.budgets || []).find((b) => b.year === yr);
  const lost = (C?.history || []).some((h) => h.kind === 'budget' && h.lost && h.week > (state.week || 0) - 26);
  if (budget?.held && !lost) target += 0.15;                 // a budget that passed is spent
  if (lost) target -= 0.4;                                   // a budget the House threw out is never spent
  const fiscalImpulse = round(clamp(0.6 * (prev.fiscalImpulse ?? 0) + 0.4 * target, -1.5, 1.5), 3);
  const r = rngFrom(state.seed ?? 1979, 'biz', q);
  const bizShock = round((state.flags?.govt_defeated ? -2 : 0) + (state.government?.caretaker ? -1 : 0) + r.normal(0, 0.8), 2);
  const indirect = econ < -20 && budget?.held ? 0.15 : 0;
  return { domOil: round(oilC, 2), fiscalImpulse, bizShock, controls: 0, indirect, gov };
}

/** A fresh economy record (before quarter 0). */
export function newEconomy() {
  return { q: -1, st: { ...INITIAL }, series: [], policy: null, weekly: null };
}

/**
 * Advance one quarter (pure given the record): the prototype's loop body. `policy` defaults to the historical track;
 * world inputs past 1984 hold their last value (the M0 continuation does not go that far).
 * @param {{q:number, st:object, series:object[]}} E
 */
export function stepQuarterPure(E, policy = HIST_POLICY, world = WORLD_INPUTS, p = COEF) {
  const q = E.q + 1;
  const S = E.series;
  const prev = { ...E.st };
  let st;
  if (q < 2) {
    st = { ...prev, Ypot: prev.Ypot * Math.pow(1 + p.potG(q) / 100, 0.25), P: prev.P * Math.pow(1 + 9.0 / 100, 0.25) };
    S.push({ q, ...st, Y: st.Ypot * (1 + st.y / 100) });
    E.q = q; E.st = st;
    return S[S.length - 1];
  }
  const late = q >= world.usFF.length;
  const Wn = inputsAt(E, q, world), Wb = inputsAt(E, q - 1, world);
  const W = (k) => Wn[k], Wp = (k) => Wb[k];
  const oilC = W('oilUsd') / (prev.e / 100), oilCprev = Wp('oilUsd') / (prev.e / 100);
  // the policy for quarters past the recalled track: the game's own (set by stepQuarter), or neutral
  if (q >= QUARTERS) { E.pol ||= {}; E.pol[q] ||= neutralPolicy(oilC); }
  const histQ = (k, qq) => lastVal(policy[k], qq);
  const Pq = (k, qq = q) => (qq >= QUARTERS && E.pol?.[qq] ? E.pol[qq][k] : qq >= QUARTERS && k === 'domOil' ? (E.pol?.[qq - 1]?.domOil ?? histQ(k, qq)) : qq >= QUARTERS && k !== 'domOil' ? 0 : histQ(k, qq));
  const M = q >= MANDATE.fromQ ? MANDATE : null;
  const dWorldOil = 100 * Math.log(oilC / oilCprev);
  const dDomOil = 100 * Math.log(Pq('domOil') / Pq('domOil', q - 1));
  const conf = 0.75 * prev.conf + 0.25 * (50 + 1.5 * prev.y - 0.8 * (prev.i - 12)) + Pq('bizShock');
  const cons = 0.7 * prev.cons + 0.3 * (55 - 2.0 * (prev.u - 7.5) - 0.8 * (prev.pi - 8) - 0.5 * (prev.i - 12));
  const lag2 = S[S.length - 2] ?? prev;
  const r = lag2.i - lag2.piE;
  const fNow = p.aF * Pq('fiscalImpulse'), fPrev = p.aF * Pq('fiscalImpulse', q - 1);
  const y = p.phi * (prev.y - fPrev) + fNow + p.aUS * (W('usG') - 2.75) - p.aR * (r - p.rStar) + p.aOil * dWorldOil
    + p.aConf * ((conf - 50) / 50) + 0.4 * ((cons - 50) / 50);
  const uStar = prev.uStar + (late ? MANDATE.hyst : p.hyst) * (prev.u - prev.uStar) + (late ? MANDATE.uStarPull * (MANDATE.uStarHome - prev.uStar) : 0);
  const u = prev.u + p.uAdj * (uStar - p.okun * y - prev.u);
  const ePPP = prev.ePPP * Math.exp(-(prev.pi - W('usPi')) / 400) + (late ? MANDATE.pppPull * (MANDATE.pppHome - prev.ePPP) : 0);
  const eStar = ePPP * Math.exp((p.kDiff * (prev.i - W('usFF') - p.usSpread) - p.kUsd * 100 * Math.log(W('usd') / 100) + p.kOil * dWorldOil / 10 + p.kConf * (conf - 50)) / 100);
  const e = prev.e + p.eAdj * (eStar - prev.e);
  const dE = 100 * Math.log(e / prev.e) * 4;
  const aw = M ? M.anchorW : p.anchorW;
  const anchor = aw * (M ? M.piLR : p.piLR) + (1 - aw) * prev.piE;
  const ctrlQ = Pq('controls');
  const pi = p.lam * prev.pi + p.mu * W('usPi') + (1 - p.lam - p.mu) * anchor + p.beta * prev.y + p.oilPass * dDomOil + p.fxPass * Math.max(-dE, -10)
    + 4 * Pq('indirect') * 0.6 + p.ctrl * ctrlQ + (ctrlQ ? 0 : p.rebound * prev.ctrlStock);
  const ctrlStock = ctrlQ ? prev.ctrlStock - p.ctrl * ctrlQ : prev.ctrlStock * (1 - p.rebound);
  const piE = 0.8 * prev.piE + 0.2 * (pi - p.ctrl * ctrlQ);
  // the Bank's reaction function: a Taylor rule on its own target, leaning on New York and the dollar (less so once it
  // targets inflation)
  const taylor = p.rStar + prev.pi + (M ? M.piK : 0.5) * (prev.pi - (M ? M.piTgt : p.piTgt)) + (M ? M.yK : 0.3) * prev.y;
  const fxDef = p.fxDef * Math.max(0, (M ? M.fxComfort : p.fxComfort) - e);
  const wUS = M ? M.wUS : p.wUS;
  const iStar = wUS * (W('usFF') + p.usSpread + fxDef) + (1 - wUS) * taylor;
  const i = p.rho * prev.i + (1 - p.rho) * iStar;
  const Ypot = prev.Ypot * Math.pow(1 + p.potG(q) / 100, 0.25);
  const Pl = prev.P * Math.exp(pi / 400);
  st = { y, u, uStar, pi, piE, i, e, ePPP, conf, cons, Ypot, P: Pl, ctrlStock };
  if (late) bound(st);
  // What people did to the economy from outside the model (a Governor leaned on, a directive, a run on the dollar):
  // each nudge moves one variable for a number of quarters, and the equations carry it from there. None by default,
  // so the hands-off run is the prototype's.
  for (const n of E.nudges || []) { if (n.quarters > 0 && Number.isFinite(st[n.k])) { st[n.k] += n.amount; n.quarters -= 1; } }
  if (E.nudges) E.nudges = E.nudges.filter((n) => n.quarters > 0);
  if (late) bound(st);
  if (E.adj) E.adj = null;   // what was felt at once is now in the quarter's own figures
  S.push({ q, ...st, Y: Ypot * (1 + st.y / 100), oilC, domOil: Pq('domOil'), oilUsd: W('oilUsd'), usFF: W('usFF') });
  // the record keeps the last twelve years quarter by quarter (the annual figures before that are in E.years)
  if (S.length > 48) { const gone = S.splice(0, S.length - 48); for (const g of gone) yearOf(E, g); }
  if (E.pol) for (const k of Object.keys(E.pol)) if (+k < q - 4) delete E.pol[k];
  E.q = q; E.st = st;
  return S[S.length - 1];
}

function bound(st) {
  for (const [k, [lo, hi]] of Object.entries(BOUNDS)) if (Number.isFinite(st[k])) st[k] = clamp(st[k], lo, hi); else st[k] = (lo + hi) / 2;
}
/** Fold a quarter that leaves the detailed record into its year's averages (E.years: {1985: {u, pi, i, e, y, n}}). */
function yearOf(E, s) {
  const yr = Math.floor(s.q / 4) + 1979;
  const Y = ((E.years ||= {})[yr] ||= { u: 0, pi: 0, i: 0, e: 0, y: 0, n: 0 });
  for (const k of ['u', 'pi', 'i', 'e', 'y']) Y[k] = round((Y[k] * Y.n + s[k]) / (Y.n + 1), 2);
  Y.n += 1;
}

/** The hands-off run over N quarters (the prototype's run()). */
export function runHandsOff(n = QUARTERS, policy = HIST_POLICY, seed = 1979) {
  const E = newEconomy();
  E.seed = seed;
  for (let k = 0; k < n; k++) stepQuarterPure(E, policy);
  return E.series;
}

/** Annual averages and growth rates (the prototype's annual()). */
export function annual(S) {
  const out = {};
  const years = [...new Set(S.map((s) => Math.floor(s.q / 4) + 1979))];
  for (const yr of years) {
    const qs = S.filter((s) => Math.floor(s.q / 4) + 1979 === yr);
    const avg = (k) => qs.reduce((a, s) => a + s[k], 0) / qs.length;
    out[yr] = { Y: avg('Y'), P: avg('P'), u: avg('u'), i: avg('i'), e: avg('e'), y: avg('y'), conf: avg('conf'), cons: avg('cons') };
  }
  for (const yr of years.slice(1)) { out[yr].g = 100 * (out[yr].Y / out[yr - 1].Y - 1); out[yr].cpi = 100 * (out[yr].P / out[yr - 1].P - 1); }
  return out;
}

/** The game's step: advance the state's economy to quarter q (the model step, seeded noise none in M1a). */
export function stepQuarter(state, world, policy = null) {
  const E = (state.economy ||= newEconomy());
  E.seed ??= state.seed ?? 1979;
  const q = E.q + 1;
  // past the historical track the game's governments set the policy: worked out before the quarter is stepped
  if (q >= QUARTERS && !policy) {
    const W = inputsAt(E, q);
    (E.pol ||= {})[q] = gamePolicy(state, E, q, W.oilUsd / ((E.st.e || 80) / 100));
  }
  return stepQuarterPure(E, policy || E.policy || HIST_POLICY);
}

/** Initialize the state's economy through the quarter that contains the game date. */
export function initEconomy(state, world) {
  state.economy = newEconomy();
  const qNow = quarterIndex(state.date);
  while (state.economy.q < qNow) stepQuarter(state, world);
  state.economy.weekly = indicatorsAt(state.economy, state.date);
}

/** Weekly tick (Resolve step 1): step any quarter that has begun, then interpolate the indicators. */
export function tickEconomy(state, world) {
  if (!state.economy) initEconomy(state, world);
  const qNow = quarterIndex(state.date);
  const stepped = [];
  while (state.economy.q < qNow) stepped.push(stepQuarter(state, world));
  state.economy.weekly = indicatorsAt(state.economy, state.date);
  return { stepped: stepped.map((s) => s.q), indicators: state.economy.weekly };
}

/** Indicators at a date: the current quarter's values blended with the previous by position in the quarter. */
export function indicatorsAt(E, dateIso) {
  const S = E.series;
  const cur = S[S.length - 1];
  const prev = S[S.length - 2] || cur;
  const m = +dateIso.slice(5, 7), d = +dateIso.slice(8, 10);
  const pos = (((m - 1) % 3) * 30 + d) / 90;
  const adj = E.adj || {};
  const mix = (k) => prev[k] + (cur[k] - prev[k]) * Math.min(1, 0.5 + pos / 2) + (adj[k] || 0);
  const bank = mix('i');
  const oilUsd = cur.oilUsd ?? lastVal(WORLD_INPUTS.oilUsd, cur.q);
  return {
    quarter: cur.q, cpi: round(mix('pi'), 1), unemployment: round(mix('u'), 1), bankRate: round(bank, 2), prime: round(bank + 1.25, 2),
    cad: round(mix('e'), 1), oilWorldUsd: oilUsd, oilDomestic: cur.domOil ?? lastVal(HIST_POLICY.domOil, cur.q), gap: round(mix('y'), 2),
    confidence: round(mix('conf'), 1), consumer: round(mix('cons'), 1),
  };
}
/** Indicators for the view layer (the read-only Economy card, BUDGET-ECONOMY §12.1 item 8). */
export function indicators(state) {
  return state.economy?.weekly || null;
}

/**
 * Push the economy from outside the model: `k` is one of the model's variables ('i' the Bank Rate, 'e' the dollar in
 * U.S. cents, 'conf' business confidence, 'cons' consumer confidence), moved by `amount` in each of the next
 * `quarters` quarters, and felt at once in the weekly indicators until the next quarter takes it in.
 */
export function nudgeEconomy(state, k, amount, quarters = 1) {
  const E = state.economy;
  if (!E || !Number.isFinite(amount) || !amount) return null;
  (E.nudges ||= []).push({ k, amount, quarters: Math.max(1, quarters | 0), week: state.week });
  E.adj = { ...(E.adj || {}), [k]: ((E.adj || {})[k] || 0) + amount };
  if (E.series?.length) E.weekly = indicatorsAt(E, state.date);
  return E.weekly;
}
/** Where the model is heading: the next quarter's figures, worked on a copy (a forecast, not a promise). */
export function outlook(state) {
  const E = state.economy;
  if (!E?.series?.length) return null;
  const copy = { q: E.q, seed: E.seed, st: { ...E.st }, series: E.series.slice(-3).map((x) => ({ ...x })), nudges: (E.nudges || []).map((n) => ({ ...n })), adj: null, ext: E.ext ? JSON.parse(JSON.stringify(E.ext)) : undefined, pol: E.pol ? { ...E.pol } : undefined };
  const next = stepQuarterPure(copy, E.policy || HIST_POLICY);
  return { bankRate: round(next.i, 2), cpi: round(next.pi, 1), unemployment: round(next.u, 1), cad: round(next.e, 1), gap: round(next.y, 2) };
}
