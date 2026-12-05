// AllPol economy model: reference prototype and calibration harness.
// Quarterly model, June 1979 -> Dec 1984. Run: node econ-sim.mjs [--json]
// All coefficients are design values [est], tuned so the hands-off (historical NPC policy)
// run reproduces the 1979-84 record in data/economy-1979.json within the stated tolerances.
// Quarter index q: 0 = 1979Q1 ... 23 = 1984Q4. Simulation starts at q=2 (1979Q3; game start 4 Jun 1979 is late Q2).

// ---------- World inputs (exogenous; recalled series [hi/med], quarterly) ----------
export const WORLD = {
  // US federal funds, quarterly average %
  usFF:   [10.1,10.2,10.9,13.6, 15.1,12.7,9.8,15.9, 16.6,17.8,17.6,13.6, 14.2,14.5,11.0,9.3, 8.7,8.8,9.5,9.4, 9.7,10.6,11.4,9.3],
  // US real GDP growth, annualized q/q %
  usG:    [0.7,0.4,2.9,1.0, 1.3,-8.0,-0.5,7.7, 8.1,-2.9,4.9,-4.3, -6.1,1.8,-1.5,0.2, 5.4,9.4,8.1,8.5, 8.2,7.2,4.0,3.2],
  // US CPI inflation, annualized q/q %
  usPi:   [10.0,13.5,12.5,13.0, 16.5,13.5,8.5,11.5, 10.5,8.5,11.0,6.5, 3.0,5.5,6.5,2.0, 1.0,4.5,4.0,4.0, 5.0,4.0,4.0,3.5],
  // World crude, US$/bbl (spot/RAC blend), quarterly average
  oilUsd: [16,28,34,40, 37,36,36,37, 38,36,34,34, 33,32,33,32, 29,29,30,29, 29,29,28,28],
  // Broad US dollar index (1979=100): the 1981-85 dollar surge
  usd:    [100,100,100,100, 99,98,98,101, 108,114,118,116, 120,124,128,128, 130,133,138,138, 140,143,150,152],
  // US housing starts (millions, SAAR): drives BC forestry
  usHs:   [1.6,1.8,1.8,1.6, 1.3,1.1,1.4,1.5, 1.4,1.2,1.0,0.9, 0.9,1.0,1.1,1.3, 1.6,1.7,1.8,1.7, 1.9,1.9,1.6,1.6],
};

// ---------- Historical NPC policy track (what happens if nobody changes anything) ----------
export const HIST = {
  // Domestic blended crude price paid by refiners, C$/bbl [lo]: Clark-Lougheed schedule, NEP, Sep 1981 deal
  domOil: [13.0,13.75,14.0,14.0, 15.0,15.0,16.75,16.75, 18.75,19.0,19.5,23.5, 27.0,28.0,30.5,31.0, 33.0,33.0,34.0,34.0, 36,36,37,37],
  // Discretionary fiscal STANCE, % of GDP, relative to the June 1979 structure (positive = stimulus), from the real
  // budgets [est]: NEP/energy spending from 1980Q4, 1981 reform tightening, 6&5 restraint 1982, 1983 recovery projects
  fiscalImpulse: [0,0,0,0, 0,0,0,0.4, 0.6,0.6,0.6,0.3, 0.2,0.2,0.0,0.0, 0.3,0.6,0.8,0.8, 0.9,1.0,1.0,1.0],
  // Business-confidence policy shocks (points): NEP Oct 1980, FIRA tightening/Dome 1981, recovery 1983
  bizShock: [0,0,0,0, 0,0,0,-4, -2,-2,-5,-4, -3,0,0,0, 3,2,0,0, 0,0,3,2],
  // Wage/price controls intensity 0-1: 6 and 5 = 0.5 (public sector pay + voluntary administered prices), 1982Q3-1984Q2;
  // a full AIB-style programme = 1
  controls: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0.5,0.5, 0.5,0.5,0.5,0.5, 0.5,0.5,0,0],
  // Indirect-tax price-level shocks, % of CPI (excise/energy charges; NEP charges 1981; MST +1pt Oct 1984)
  indirect: [0,0,0,0, 0,0,0,0.3, 0.4,0,0,0.3, 0.3,0,0,0, 0,0,0,0, 0,0,0,0.2],
};

// ---------- Coefficients (all [est]) ----------
export const P = {
  potG: q => (q < 8 ? 3.0 : 2.6),     // potential growth, % a year (productivity slowdown)
  phi: 0.9,          // output-gap persistence per quarter
  aUS: 0.14,          // US growth pass-through: gap pts per (US growth - 2.75)/4 ... scaled below
  aR: 0.2,           // real-rate effect per quarter per point of (r - r*)
  rStar: 3.0,         // neutral real bank rate
  aF: 0.9,            // fiscal multiplier on impulse (year-one, spending-weighted)
  aOil: -0.010,       // gap per % rise in world oil (C$) above domestic schedule: net importer east, exporter west ~ small
  aConf: 1.5,         // gap per 50 points of business confidence deviation
  okun: 0.65,         // u gap per point of output gap
  uAdj: 0.63,          // partial adjustment of u per quarter
  hyst: 0.08,         // NAIRU hysteresis per quarter
  lam: 0.48,          // inflation persistence
  mu: 0.22,           // weight on US inflation
  beta: 0.24,         // Phillips slope
  oilPass: 0.036,      // CPI pts per 1% rise in domestic oil price
  fxPass: 0.2,       // CPI pts per 1% fall in the C$ (annualized flow)
  ctrl: -1.1,
  rebound: 0.25,      // share of the suppressed-inflation stock released per quarter after controls end         // controls effect on annualized inflation while on (pts)
  rho: 0.67,          // bank-rate smoothing
  wUS: 0.72,          // weight on following the Fed
  usSpread: 0.6,      // normal Canada-US spread
  fxDef: 0.42,        // extra bank-rate pts per cent the C$ is below the governor's comfort level
  fxComfort: 85.0,    // Bouey's comfort level, US cents (est)
  piTgt: 6.0,
  anchorW: 0.17,       // weight of the long-run anchor in expectations
  piLR: 4.6,          // long-run anchor (est)         // implicit inflation goal under gradualism
  kDiff: 1.08,        // C$ % per point of interest differential (level effect)
  kUsd: 0.14,         // C$ elasticity to broad USD strength
  kOil: 0.04,         // C$ % per 10% world oil rise (terms of trade, small: Canada near balance)
  kConf: 0.06,        // C$ % per point of business confidence deviation
  eAdj: 0.4,          // C$ partial adjustment
};

export function run(policy = HIST, world = WORLD, p = P) {
  const N = 24, S = [];
  // initial conditions, 1979Q1-Q2 [med]
  let st = { y: 1.0, u: 7.5, uStar: 7.3, pi: 9.5, piE: 9.0, i: 11.25, e: 85.5, ePPP: 84.5, conf: 55, cons: 52,
             Ypot: 100, P: 100, ctrlStock: 0 };
  for (let q = 0; q < N; q++) {
    const prev = { ...st };
    if (q < 2) { // history: hold initial values, advance levels
      st.Ypot = prev.Ypot * Math.pow(1 + p.potG(q) / 100, 0.25);
      st.P = prev.P * Math.pow(1 + 9.0 / 100, 0.25);
      S.push({ q, ...st, Y: st.Ypot * (1 + st.y / 100) }); continue;
    }
    const oilC = world.oilUsd[q] / (prev.e / 100), oilCprev = world.oilUsd[q - 1] / (prev.e / 100);
    const dWorldOil = 100 * Math.log(oilC / oilCprev);
    const dDomOil = 100 * Math.log(policy.domOil[q] / policy.domOil[q - 1]);
    // business and consumer confidence
    const conf = 0.75 * prev.conf + 0.25 * (50 + 1.5 * prev.y - 0.8 * (prev.i - 12)) + policy.bizShock[q];
    const cons = 0.7 * prev.cons + 0.3 * (55 - 2.0 * (prev.u - 7.5) - 0.8 * (prev.pi - 8) - 0.5 * (prev.i - 12));
    // output gap
    const lag2 = S[S.length - 2] ?? prev; // rates bite with a two-quarter lag
    const r = lag2.i - lag2.piE;
    const fNow = p.aF * policy.fiscalImpulse[q], fPrev = p.aF * policy.fiscalImpulse[q - 1];
    const y = p.phi * (prev.y - fPrev) + fNow          // a sustained stance holds the gap up by aF x stance
      + p.aUS * (world.usG[q] - 2.75)
      - p.aR * (r - p.rStar)
      + p.aOil * dWorldOil
      + p.aConf * ((conf - 50) / 50) + 0.4 * ((cons - 50) / 50);
    // unemployment with hysteresis
    const uStar = prev.uStar + p.hyst * (prev.u - prev.uStar);
    const u = prev.u + p.uAdj * (uStar - p.okun * y - prev.u);
    // C$ (needed for pass-through)
    const ePPP = prev.ePPP * Math.exp(-(prev.pi - world.usPi[q]) / 400);
    const eStar = ePPP * Math.exp(( p.kDiff * (prev.i - world.usFF[q] - p.usSpread)
                     - p.kUsd * 100 * Math.log(world.usd[q] / 100)
                     + p.kOil * dWorldOil / 10 + p.kConf * (conf - 50)) / 100);
    const e = prev.e + p.eAdj * (eStar - prev.e);
    const dE = 100 * Math.log(e / prev.e) * 4;
    // inflation (annualized q/q)
    const anchor = p.anchorW * p.piLR + (1 - p.anchorW) * prev.piE;
    const pi = p.lam * prev.pi + p.mu * world.usPi[q] + (1 - p.lam - p.mu) * anchor
      + p.beta * prev.y + p.oilPass * dDomOil + p.fxPass * Math.max(-dE, -10)
      + 4 * policy.indirect[q] * 0.6 + p.ctrl * policy.controls[q]
      + (policy.controls[q] ? 0 : p.rebound * prev.ctrlStock);   // suppressed inflation comes back after decontrol
    const ctrlStock = policy.controls[q] ? prev.ctrlStock - p.ctrl * policy.controls[q] : prev.ctrlStock * (1 - p.rebound);
    const piE = 0.8 * prev.piE + 0.2 * (pi - p.ctrl * policy.controls[q]); // controls do not buy credibility
    // Bank of Canada (NPC governor)
    const taylor = p.rStar + prev.pi + 0.5 * (prev.pi - p.piTgt) + 0.3 * prev.y;
    const fxDef = p.fxDef * Math.max(0, p.fxComfort - e);
    const iStar = p.wUS * (world.usFF[q] + p.usSpread + fxDef) + (1 - p.wUS) * taylor;
    const i = p.rho * prev.i + (1 - p.rho) * iStar;
    const Ypot = prev.Ypot * Math.pow(1 + p.potG(q) / 100, 0.25);
    const Pl = prev.P * Math.exp(pi / 400);
    st = { y, u, uStar, pi, piE, i, e, ePPP, conf, cons, Ypot, P: Pl, ctrlStock };
    S.push({ q, ...st, Y: Ypot * (1 + y / 100), oilC, domOil: policy.domOil[q] });
  }
  return S;
}

export function annual(S) {
  const out = {};
  for (let yr = 1979; yr <= 1984; yr++) {
    const qs = S.filter(s => Math.floor(s.q / 4) + 1979 === yr);
    const avg = k => qs.reduce((a, s) => a + s[k], 0) / qs.length;
    out[yr] = { Y: avg('Y'), P: avg('P'), u: avg('u'), i: avg('i'), e: avg('e'), y: avg('y'), conf: avg('conf'), cons: avg('cons') };
  }
  for (let yr = 1980; yr <= 1984; yr++) {
    out[yr].g = 100 * (out[yr].Y / out[yr - 1].Y - 1);
    out[yr].cpi = 100 * (out[yr].P / out[yr - 1].P - 1);
  }
  return out;
}

export const TARGET = { // data/economy-1979.json annual
  g:   {1980: 2.1, 1981: 3.5, 1982: -3.2, 1983: 2.6, 1984: 5.9},
  cpi: {1980: 10.2, 1981: 12.5, 1982: 10.8, 1983: 5.8, 1984: 4.3},
  u:   {1980: 7.5, 1981: 7.6, 1982: 11.0, 1983: 11.9, 1984: 11.3},
  i:   {1980: 13.0, 1981: 17.9, 1982: 14.0, 1983: 9.5, 1984: 11.3},
  e:   {1980: 85.5, 1981: 83.4, 1982: 81.0, 1983: 81.1, 1984: 77.2},
};

export function loss(A) {
  let L = 0;
  const w = { g: 1, cpi: 1, u: 1.5, i: 0.6, e: 0.3 };
  for (const k in TARGET) for (const yr in TARGET[k]) L += w[k] * (A[yr][k] - TARGET[k][yr]) ** 2;
  return L;
}

// ---------- Fiscal block (fiscal years Apr-Mar; $bn, restated basis) ----------
export function fiscal(S, budgets = HIST_FISCAL) {
  // nominal GDP index: 1979 = 277 $bn [med]
  const A = annual(S);
  const nom = q => S[q].Y * S[q].P / (S[3].Y * S[3].P) * 285; // FY79-80 run-rate ~ $285bn
  const rows = [];
  let debt = 85; let iEff = 9.6;          // interest-bearing debt Mar 1979 [est]; effective rate [est]
  for (let fy = 0; fy < 6; fy++) {        // FY1979-80 .. FY1984-85: quarters 5+4fy-3 .. (Apr-Mar = Q2..Q1)
    const qs = [1, 2, 3, 4].map(k => 4 * fy + k).filter(q => q < S.length);
    const qq = qs.map(q => Math.max(q, 2));
    const m = f => qq.reduce((a, q) => a + f(q), 0) / qq.length;
    const Yn = m(nom), Y0 = 285;
    const gap = m(q => S[Math.max(q - 2, 0)].y), u = m(q => S[q].u), pLvl = m(q => S[q].P) / S[3].P;
    const b = budgets[fy];
    const rev = {
      pit: 17.0 * (Yn / Y0) * (1 + b.pit),
      cit: 6.9 * (Yn / Y0) * Math.max(0.35, 1 + 0.07 * (gap - 1)) * (1 + b.cit),
      ui_premiums: 3.3 * (Yn / Y0) * (1 + b.uiPrem),
      mst: 4.4 * (Yn / Y0) * (1 + b.mst),
      customs: 2.9 * (Yn / Y0) * (1 - 0.03 * fy),
      excise: 1.9 * (1 + 0.02 * fy) + b.excise,          // per-unit: not indexed
      energy: 1.2 + b.energyRev,                          // export charge, then NEP taxes (PGRT, NGGLT, PCC net, COSC)
      other_tax: 0.7 * (Yn / Y0),
      nontax: 5.0 * (Yn / Y0),
    };
    debt += 0; // updated after deficit
    const iMkt = m(q => S[q].i) - 0.4;
    iEff = iEff + 0.3 * (iMkt - iEff);
    const sp = {
      debt_charges: debt * iEff / 100,
      elderly: 5.6 * pLvl * Math.pow(1.035, fy),
      ui_benefits: (4.0 + 0.75 * (u - 7.4)) * pLvl * (1 + b.uiGen),
      family_allowances: 1.7 * Math.min(pLvl, b.faCap ?? 99),
      equalization: 3.4 * (Yn / Y0) * (1 + b.eqz),
      epf_cash: 5.2 * (Yn / Y0) * (1 + b.epf),
      cap: 1.9 * pLvl * (1 + 0.05 * (u - 7.4)),
      other_prov: 0.6 * pLvl,
      defence: 4.4 * pLvl * Math.pow(1.03, fy),
      energy: 2.0 + b.energySpend,
      discretionary: (5.5 + 3.0 + 1.2 + 8.3) * pLvl * Math.pow(1 + b.realGrowth, 1) * (b.level ?? 1),
    };
    const R = Object.values(rev).reduce((a, v) => a + v, 0);
    const X = Object.values(sp).reduce((a, v) => a + v, 0);
    const D = X - R;
    debt += D;
    rows.push({ fy: `${1979 + fy}-${String(80 + fy).slice(-2)}`, nominalGdp: Yn, revenue: R, spending: X, deficit: D, debtCharges: sp.debt_charges, debt, rev, sp });
  }
  return rows;
}

// Historical NPC budget packages, as parameter changes vs the 1979 structure [est]. Each line corresponds to a
// real budget measure set (Chretien Nov 1978 carry-over; MacEachen 1980 NEP; 1981 reform; 1982 6&5; Lalonde 1983/84).
export const HIST_FISCAL = [
  { pit: 0, cit: 0, uiPrem: 0, mst: 0, excise: 0, energyRev: 0, uiGen: 0, eqz: 0, epf: 0, energySpend: 0.0, realGrowth: 0.0 },
  { pit: 0.02, cit: 0.08, uiPrem: 0.05, mst: 0, excise: 0.3, energyRev: 3.6, uiGen: 0, eqz: 0.05, epf: 0, energySpend: 3.2, realGrowth: 0.08 },
  { pit: 0.09, cit: 0.20, uiPrem: 0.10, mst: 0.02, excise: 0.7, energyRev: 9.0, uiGen: 0, eqz: 0.05, epf: 0, energySpend: 5.6, realGrowth: 0.12 },
  { pit: 0.08, cit: 0.05, uiPrem: 0.25, mst: 0.03, excise: 0.9, energyRev: 8.3, uiGen: 0.05, eqz: 0.0, epf: 0, energySpend: 6.2, realGrowth: 0.15, faCap: 1.40 },
  { pit: 0.03, cit: 0.0, uiPrem: 0.40, mst: 0.03, excise: 1.0, energyRev: 4.6, uiGen: 0.05, eqz: -0.05, epf: -0.03, energySpend: 4.6, realGrowth: 0.09, faCap: 1.45 },
  { pit: 0.02, cit: 0.03, uiPrem: 0.40, mst: 0.06, excise: 1.0, energyRev: 3.4, uiGen: 0.05, eqz: -0.05, epf: -0.05, energySpend: 4.5, realGrowth: 0.20, faCap: 1.50 },
];
export const FISCAL_TARGET = [ // firm, Wikipedia/FRT restated
  { fy: '1979-80', revenue: 43.3, spending: 55.3, deficit: 12.0 },
  { fy: '1980-81', revenue: 53.2, spending: 67.7, deficit: 14.6 },
  { fy: '1981-82', revenue: 67.3, spending: 83.0, deficit: 15.7 },
  { fy: '1982-83', revenue: 67.4, spending: 96.5, deficit: 29.0 },
  { fy: '1983-84', revenue: 65.3, spending: 97.6, deficit: 32.4 },
  { fy: '1984-85', revenue: 72.0, spending: 109.2, deficit: 37.2 },
];

// ---------- Calibration (coordinate search inside economically sensible bounds) ----------
export const BOUNDS = { phi: [0.75, 0.9], aUS: [0.1, 0.3], aR: [0.08, 0.2], aConf: [0.5, 1.5], okun: [0.45, 0.65],
  uAdj: [0.4, 0.8], hyst: [0.03, 0.08], lam: [0.4, 0.65], mu: [0.15, 0.35], beta: [0.15, 0.35], oilPass: [0.03, 0.06],
  fxPass: [0.1, 0.3], ctrl: [-2.5, -0.8], rho: [0.4, 0.7], wUS: [0.5, 0.85], usSpread: [0.3, 1.0], fxDef: [0.2, 0.8],
  kDiff: [0.3, 1.2], kUsd: [0.1, 0.25], anchorW: [0.1, 0.4], piLR: [4, 7] };
function calibrate() {
  const keys = ['anchorW','piLR','oilPass','phi','aUS','aR','aConf','okun','uAdj','hyst','lam','mu','beta','fxPass','ctrl','rho','wUS','usSpread','fxDef','kDiff','kUsd'];
  let best = { ...P }, bestL = loss(annual(run(HIST, WORLD, best)));
  for (let pass = 0; pass < 40; pass++) {
    for (const k of keys) for (const f of [0.85, 0.95, 1.05, 1.15]) {
      const t = { ...best, [k]: Math.min(BOUNDS[k]?.[1] ?? 1e9, Math.max(BOUNDS[k]?.[0] ?? -1e9, best[k] * f)) };
      const L = loss(annual(run(HIST, WORLD, t)));
      if (L < bestL) { bestL = L; best = t; }
    }
  }
  return { best, bestL };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const doCal = process.argv.includes('--calibrate');
  let p = P;
  if (doCal) { const c = calibrate(); p = c.best; console.log('loss', c.bestL.toFixed(2)); console.log(JSON.stringify(Object.fromEntries(Object.entries(p).filter(([k,v]) => typeof v === 'number').map(([k,v]) => [k, +v.toFixed(3)])))); }
  const S = run(HIST, WORLD, p), A = annual(S);
  console.log('year   g(t)   cpi(t)   u(t)   bank(t)   C$(t)');
  for (let yr = 1980; yr <= 1984; yr++) {
    const a = A[yr], T = TARGET;
    console.log(yr, `${a.g.toFixed(1)}(${T.g[yr]})`, `${a.cpi.toFixed(1)}(${T.cpi[yr]})`, `${a.u.toFixed(1)}(${T.u[yr]})`, `${a.i.toFixed(1)}(${T.i[yr]})`, `${a.e.toFixed(1)}(${T.e[yr]})`);
  }
  console.log('loss', loss(A).toFixed(2));
  console.log('quarter  gap  u  pi  bank  C$  conf');
  for (const s of S) if (s.q >= 2) console.log(`${1979 + Math.floor(s.q / 4)}Q${s.q % 4 + 1}`, s.y.toFixed(1), s.u.toFixed(1), s.pi.toFixed(1), s.i.toFixed(1), s.e.toFixed(1), s.conf.toFixed(0));
  const F = fiscal(S);
  console.log('FY  rev(t) spend(t) def(t) debtChg');
  F.forEach((r, k) => console.log(r.fy, `${r.revenue.toFixed(1)}(${FISCAL_TARGET[k].revenue})`, `${r.spending.toFixed(1)}(${FISCAL_TARGET[k].spending})`, `${r.deficit.toFixed(1)}(${FISCAL_TARGET[k].deficit})`, r.debtCharges.toFixed(1), 'nomGDP', r.nominalGdp.toFixed(0)));
}
