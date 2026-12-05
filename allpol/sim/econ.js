#!/usr/bin/env node
// Reports the BUDGET-ECONOMY §2.10/§10 M0 tolerances for the engine's econ port (reported, not gated, in this stage).
//   node sim/econ.js [--json out.json]
// The port is the v0 prototype (design/calibration/econ-sim.mjs) behind engine/econ.js; it is deterministic (no
// seeded noise yet), so the 200-seed replay collapses to one path. The v1 fixes (known misses 1–3, the fiscal block)
// are M0 economy work for a later stage; this report says which tolerances the current port meets.
import { runHandsOff, annual } from '../engine/econ.js';
import { writeFileSync } from 'node:fs';

const TARGET = {
  g: { 1980: 2.1, 1981: 3.5, 1982: -3.2, 1983: 2.6, 1984: 5.9 },
  cpi: { 1980: 10.2, 1981: 12.5, 1982: 10.8, 1983: 5.8, 1984: 4.3 },
  u: { 1980: 7.5, 1981: 7.6, 1982: 11.0, 1983: 11.9, 1984: 11.3 },
  i: { 1980: 13.0, 1981: 17.9, 1982: 14.0, 1983: 9.5, 1984: 11.3 },
  e: { 1980: 85.5, 1981: 83.4, 1982: 81.0, 1983: 81.1, 1984: 77.2 },
};
const TOL = { g: 1.0, cpi: 1.0, u: 0.6, i: 1.5, e: 2.0 };
const LABEL = { g: 'Real growth', cpi: 'CPI', u: 'Unemployment', i: 'Bank rate', e: 'C$ (US¢)' };
const qName = (q) => `${1979 + Math.floor(q / 4)}Q${(q % 4) + 1}`;

export function report() {
  const S = runHandsOff();
  const A = annual(S);
  const rows = [];
  for (const k of Object.keys(TARGET)) for (const yr of Object.keys(TARGET[k])) {
    const model = A[yr][k];
    const diff = model - TARGET[k][yr];
    rows.push({ series: LABEL[k], year: +yr, model: +model.toFixed(2), target: TARGET[k][yr], diff: +diff.toFixed(2), tol: TOL[k], ok: Math.abs(diff) <= TOL[k] });
  }
  const q81 = S.filter((s) => Math.floor(s.q / 4) + 1979 === 1981);
  const bankPeak81 = Math.max(...q81.map((s) => s.i));
  const uPeak = S.reduce((m, s) => (s.u > m.u ? s : m), S[0]);
  const last = S[S.length - 1];
  const out1 = S.filter((s) => s.q >= 8 && s.q <= 15).map((s) => s.Y);
  const fall = out1.length ? 100 * (1 - Math.min(...out1) / Math.max(...out1)) : null;
  const shape = [
    { test: '1982 growth negative', value: +A[1982].g.toFixed(2), ok: A[1982].g < 0 },
    { test: '1981 Bank rate peak quarter ≥ 18', value: +bankPeak81.toFixed(2), ok: bankPeak81 >= 18 },
    { test: 'Unemployment peak 12.8 ± 0.5 in 1982Q4 ± 1 quarter', value: `${uPeak.u.toFixed(2)} in ${qName(uPeak.q)}`, ok: Math.abs(uPeak.u - 12.8) <= 0.5 && Math.abs(uPeak.q - 15) <= 1 },
    { test: 'u* 8.5–9.0 in 1984Q4', value: last.uStar != null ? +last.uStar.toFixed(2) : null, ok: last.uStar >= 8.5 && last.uStar <= 9.0 },
    { test: '1981–82 output fall ≥ 4%', value: fall == null ? null : +fall.toFixed(2), ok: fall != null && fall >= 4 },
    { test: '5-year mortgage ≥ 18% in 1981Q3 (gate before M1a ships)', value: S[10]?.mortgage != null ? +S[10].mortgage.toFixed(2) : 'not modelled in v0', ok: S[10]?.mortgage != null ? S[10].mortgage >= 18 : null },
  ];
  return { note: 'v0 port, deterministic; reported, not gated (ARCH §3 econ.js, BUDGET-ECONOMY §10)', annual: rows, inTolerance: `${rows.filter((r) => r.ok).length}/${rows.length}`, shape };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = report();
  const i = process.argv.indexOf('--json');
  if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(r, null, 1));
  console.log(`${r.note}\nAnnual series in tolerance: ${r.inTolerance}`);
  for (const x of r.annual) console.log(`${x.ok ? 'ok  ' : 'MISS'} ${x.series.padEnd(13)} ${x.year} model ${String(x.model).padStart(7)} target ${String(x.target).padStart(6)} (±${x.tol})`);
  for (const s of r.shape) console.log(`${s.ok === true ? 'ok  ' : s.ok === false ? 'MISS' : 'n/a '} ${s.test}: ${s.value}`);
}
