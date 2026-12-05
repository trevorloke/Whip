// Builds data/world-1979-1984.json: the quarterly exogenous WORLD series and the historical NPC policy
// track HIST (plus HIST_FISCAL and FISCAL_TARGET) copied verbatim from design/calibration/econ-sim.mjs
// (SOURCE, owner answer 16), so the engine never imports from design/ (ARCH §4.1).
import { WORLD, HIST, HIST_FISCAL, FISCAL_TARGET } from '../design/calibration/econ-sim.mjs';
import { writeData } from './lib.mjs';

const quarters = Array.from({ length: 24 }, (_, q) => `${1979 + Math.floor(q / 4)}Q${(q % 4) + 1}`);
for (const [k, v] of Object.entries({ ...WORLD, ...HIST })) {
  if (v.length !== 24) throw new Error(`series ${k} has ${v.length} quarters, expected 24`);
}

const UNITS = {
  usFF: 'US federal funds rate, quarterly average, %',
  usG: 'US real GDP growth, annualized q/q, %',
  usPi: 'US CPI inflation, annualized q/q, %',
  oilUsd: 'world crude, US$/bbl, quarterly average',
  usd: 'broad US dollar index, 1979 = 100',
  usHs: 'US housing starts, millions SAAR',
  domOil: 'Canadian domestic blended crude price paid by refiners, C$/bbl',
  fiscalImpulse: 'discretionary fiscal stance vs June 1979, % of GDP (positive = stimulus)',
  bizShock: 'business-confidence policy shocks, points',
  controls: 'wage/price controls intensity 0-1 (6 and 5 = 0.5)',
  indirect: 'indirect-tax price-level shocks, % of CPI',
};

const out = {
  meta: {
    source: 'design/calibration/econ-sim.mjs (WORLD, HIST, HIST_FISCAL, FISCAL_TARGET), copied verbatim by tools/build-world.mjs',
    quarterIndex: 'q = 0 is 1979Q1 ... 23 is 1984Q4; the simulation starts at q = 2 (1979Q3); game start 4 Jun 1979 is late Q2',
    quarters,
    conf: 'est',
    note: 'WORLD series are recalled historical values [est; hi/med recall]; HIST is the hands-off historical NPC policy track [est]. Never present these numbers as history in prose.',
  },
  world: Object.fromEntries(Object.entries(WORLD).map(([k, v]) => [k, { unit: UNITS[k], values: v, conf: 'est' }])),
  hist: Object.fromEntries(Object.entries(HIST).map(([k, v]) => [k, { unit: UNITS[k], values: v, conf: 'est' }])),
  histFiscal: { note: 'per fiscal year from 1979-80: budget measures as % changes or C$ billions (design values)', rows: HIST_FISCAL, conf: 'est' },
  fiscalTarget: { note: 'federal revenue, spending and deficit in C$ billions, restated (Fiscal Reference Tables)', rows: FISCAL_TARGET, conf: 'fairly_sure' },
};
writeData('world-1979-1984.json', out);
console.log('world-1979-1984.json', Object.keys(out.world).length, 'world series,', Object.keys(out.hist).length, 'hist series');
