// Counterfactual checks quoted in BUDGET-ECONOMY.md §2.11. Run: node counterfactuals.mjs
import { run, annual, fiscal, HIST, WORLD, P, HIST_FISCAL } from './econ-sim.mjs';
const show = (name, pol = HIST, p = P, fis = HIST_FISCAL) => {
  const S = run(pol, WORLD, p), A = annual(S), F = fiscal(S, fis);
  const row = [1980, 1981, 1982, 1983, 1984].map(y => `${y}: g ${A[y].g.toFixed(1)} cpi ${A[y].cpi.toFixed(1)} u ${A[y].u.toFixed(1)} i ${A[y].i.toFixed(1)} C$ ${A[y].e.toFixed(1)}`);
  console.log(`\n== ${name}\n` + row.join('\n') + '\n' + F.map(r => `${r.fy} def ${r.deficit.toFixed(1)}`).join('  '));
};
show('A. Hands-off (historical NPC track)');
// B. Crosbie budget survives: 18c/gal energy tax (+0.5% CPI level 1980Q1), restraint impulse, Crosbie oil schedule, no NEP shock
const crosbieOil = HIST.domOil.map((v, q) => q < 4 ? v : Math.min(0.85 * WORLD.oilUsd[q] / 0.84, 13.75 + 4 + 4.5 * ((q - 4) / 4)));
show('B. Crosbie budget passes, no NEP', { ...HIST, domOil: crosbieOil,
  indirect: HIST.indirect.map((v, q) => q === 4 ? 0.5 : (q === 7 || q === 8 ? 0 : v)),
  fiscalImpulse: HIST.fiscalImpulse.map((v, q) => q >= 4 ? v - 0.5 : v),
  bizShock: HIST.bizShock.map((v, q) => q >= 7 && q <= 12 ? Math.max(v, 0) + (q === 4 ? 2 : 0) : v) },
  P, HIST_FISCAL.map((b, k) => k === 0 ? b : { ...b, energyRev: b.energyRev * 0.6 + 1.5, energySpend: b.energySpend * 0.5, excise: b.excise + 2.0 }));
// C. A dovish governor who follows the Fed less and ignores the dollar
show('C. Dovish governor (wUS 0.45, no FX defence)', HIST, { ...P, wUS: 0.45, fxDef: 0.0 });
// D. Wage and price controls from 1980Q3 for 8 quarters (AIB II)
show('D. Controls 1980Q3-1982Q2', { ...HIST, controls: HIST.controls.map((v, q) => (q >= 6 && q <= 13) ? 1 : v) });
// E. Stimulus: +1.5% of GDP fiscal impulse through 1982 (deficit-financed public works)
show('E. 1982 stimulus +1.5% GDP for 4 quarters', { ...HIST, fiscalImpulse: HIST.fiscalImpulse.map((v, q) => (q >= 12 && q <= 15) ? v + 1.5 : v) },
  P, HIST_FISCAL.map((b, k) => k === 3 ? { ...b, realGrowth: b.realGrowth + 0.23 } : b));
