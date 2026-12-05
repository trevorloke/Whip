// node --test allpol/map/map.test.mjs
// Checks the derived riding map (ridings-1976ro.topo.json), the id crosswalk and the pure parts of map.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  decodeTopology, standardViews, countSeats, fillFor, marginBand, tintFor, mixOklab, labelColour, exportFilename, PAPER, DEFAULT_PARTIES,
} from './map.js';
import { validateTrace, winners1979 } from '../tools/map/trace-checks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ALLPOL = path.resolve(HERE, '..');
const TOPO_FILE = path.join(HERE, 'ridings-1976ro.topo.json');
const topoText = fs.readFileSync(TOPO_FILE, 'utf8');
const topo = JSON.parse(topoText);
const crosswalk = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'data/riding-ids-1976ro.json'), 'utf8'));
const ridings = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'data/ridings-1979.json'), 'utf8'));
const geo = decodeTopology(topo);
const allIds = crosswalk.ridings.map((r) => r.id);
const traceCheck = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'tools/map/trace-check.json'), 'utf8'));
const checks = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'tools/map/checks-1976ro.json'), 'utf8'));
const winners = winners1979(crosswalk, ridings);

// raw rings (sheet px) per feature, for geometric tests
const arcsAbs = (() => {
  const { scale, translate } = topo.transform || { scale: [1, 1], translate: [0, 0] };
  return topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
})();
const ringPts = (r) => r.flatMap((i, k) => { const a = i >= 0 ? arcsAbs[i] : arcsAbs[~i].slice().reverse(); return k ? a.slice(1) : a; });
const polygonsOf = (g) => (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []).map((p) => p.map(ringPts));
const ringArea = (pts) => { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(a / 2); };
const inRing = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const inPolygon = (x, y, rings) => inRing(x, y, rings[0]) && !rings.slice(1).some((h) => inRing(x, y, h));
const segDist = ([x, y], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
const rideFrames = Object.keys(topo.objects).filter((n) => !n.endsWith('_foreign') && !n.endsWith('_prov'));

// gzip budgets (bytes); the same numbers build-map.mjs enforces
const BUDGET = { national: 220_000, inset: 20_000, total: 600_000 };

test('one feature per riding: 282 distinct ids across the national map and insets', () => {
  const ids = new Set();
  for (const [frame, feats] of Object.entries(geo.features)) {
    const inFrame = feats.map((f) => f.id);
    assert.equal(new Set(inFrame).size, inFrame.length, `duplicate id inside frame ${frame}`);
    inFrame.forEach((id) => ids.add(id));
  }
  assert.equal(ids.size, 282);
  assert.equal(allIds.length, 282);
});

test('every crosswalk id is drawn, in exactly the frames the crosswalk lists, and nothing else is', () => {
  const where = new Map();
  for (const [frame, feats] of Object.entries(geo.features)) for (const f of feats) (where.get(f.id) || where.set(f.id, []).get(f.id)).push(frame);
  for (const r of crosswalk.ridings) {
    assert.ok(where.has(r.id), `${r.id} ${r.name} missing from the map`);
    assert.deepEqual([...where.get(r.id)].sort(), [...r.frames].sort(), `${r.id} frames`);
  }
  for (const id of where.keys()) assert.ok(allIds.includes(id), `unknown id ${id} in the map`);
});

test('crosswalk: unique ids and names, every ridings-1979 name matched, ids well formed', () => {
  assert.equal(new Set(allIds).size, allIds.length, 'duplicate id');
  const names = crosswalk.ridings.map((r) => r.name);
  assert.equal(new Set(names).size, names.length, 'duplicate name');
  assert.equal(ridings.length, 282);
  const byName = new Map(crosswalk.ridings.map((r) => [r.name, r]));
  for (const r of ridings) {
    const m = byName.get(r.name);
    assert.ok(m, `ridings-1979 name not matched: ${r.name}`);
    assert.equal(m.province, r.provinceCode, `${r.name} province`);
  }
  for (const r of crosswalk.ridings) assert.match(r.id, new RegExp(`^${r.province}-\\d{3}$`));
  assert.equal(crosswalk.count, 282);
  assert.equal(crosswalk.nameMatching.exact + crosswalk.nameMatching.manual.length, 282);
});

test('crosswalk: Atlas map codes run 1..n within each province', () => {
  const byProv = {};
  for (const r of crosswalk.ridings) if (!['YT', 'NT'].includes(r.province)) (byProv[r.province] ||= []).push(r.atlasCode);
  for (const [p, codes] of Object.entries(byProv)) {
    assert.deepEqual([...codes].sort((a, b) => a - b), codes.map((_, i) => i + 1), `${p} map codes`);
  }
});

test('crosswalk is up to date with ridings-1979.json and no id has changed', () => {
  const out = execFileSync(process.execPath, [path.join(ALLPOL, 'tools/map/make-crosswalk.mjs'), '--check'], { encoding: 'utf8' });
  assert.match(out, /up to date/);
});

test('every feature has a path, and its label point lies inside its own polygon and its frame', () => {
  for (const [frame, feats] of Object.entries(geo.features)) {
    const [x0, y0, x1, y1] = geo.frames[frame].rect;
    for (const f of feats) {
      assert.ok(f.d && f.d.startsWith('M'), `${frame}/${f.id} has no path`);
      assert.ok(f.lx >= x0 && f.lx <= x1 && f.ly >= y0 && f.ly <= y1, `${frame}/${f.id} label point outside the frame`);
    }
  }
  for (const name of rideFrames) {
    for (const g of topo.objects[name].geometries) {
      const { lx, ly } = g.properties;
      assert.ok(polygonsOf(g).some((rings) => inPolygon(lx, ly, rings)), `${name}/${g.id} label point ${lx},${ly} is not inside the riding`);
    }
  }
});

test('trace: each riding is filled with its 1979 winner colour, no stray land, far parts and national ridings as allowed', () => {
  const errors = validateTrace(traceCheck, checks, winners);
  assert.deepEqual(errors, []);
  // the check file covers exactly the drawn features
  for (const name of rideFrames) {
    const drawn = topo.objects[name].geometries.map((g) => g.id).sort();
    assert.deepEqual(Object.keys(traceCheck.frames[name] || {}).sort(), drawn, `${name}: trace-check.json and the map disagree`);
  }
});

test('ridings the reviews found missing from the national map are drawn there', () => {
  const national = new Set(topo.objects.national.geometries.map((g) => g.id));
  for (const id of ['QC-022', 'ON-046', 'QC-029', 'QC-026', 'NS-009', 'NL-006']) {
    assert.ok(national.has(id), `${id} not on the national map`);
    assert.ok(checks.nationalRequired.includes(id), `${id} not in nationalRequired`);
  }
  for (const id of checks.nationalRequired) assert.ok(national.has(id), `${id} required on the national map`);
});

test('geometry: no part of a riding lies more than 40 px from its main body unless allowed with a reason', () => {
  const allowed = checks.farPartsAllowed || {};
  for (const name of rideFrames) {
    for (const g of topo.objects[name].geometries) {
      const polys = polygonsOf(g);
      if (polys.length < 2) continue;
      const main = polys.reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a));
      for (const p of polys) {
        if (p === main) continue;
        let best = Infinity;
        // to the main body's outer ring or its holes (islands in a lake lie inside a hole)
        for (const pt of p[0]) for (const R of main) for (let i = 0, j = R.length - 1; i < R.length; j = i++) best = Math.min(best, segDist(pt, R[j], R[i]));
        if (best > 40) assert.ok(allowed[name]?.[g.id], `${name}/${g.id}: a ${Math.round(ringArea(p[0]))} px part ${Math.round(best)} px from the main body`);
      }
    }
  }
});

test('province borders and inset locators are in the map', () => {
  assert.ok(geo.prov.national && geo.prov.national.length > 1000, 'national province borders');
  assert.deepEqual(Object.keys(geo.features).sort(), rideFrames.sort(), '_prov and _foreign objects are not frames');
  for (const [name, f] of Object.entries(topo.meta.frames)) {
    if (name === 'national') continue;
    assert.ok(Array.isArray(f.locator) && f.locator.length >= 4, `${name} locator`);
    const [x0, y0, x1, y1] = topo.meta.frames.national.rect;
    for (const [x, y] of f.locator) assert.ok(x >= x0 && x <= x1 && y >= y0 && y <= y1, `${name} locator outside the national frame`);
  }
});

test('neighbours come from shared arcs', () => {
  const nb = geo.neighbours.national;
  assert.ok(nb.get('ON-052').has('ON-022') || nb.get('ON-052').size > 0);
  for (const [id, set] of nb) for (const o of set) assert.ok(nb.get(o).has(id), `${id}-${o} not symmetric`);
});

const views = standardViews(ridings, crosswalk, {});
const real = standardViews(ridings, crosswalk, { showRealHistory: true });
const seats = (key) => countSeats(allIds, views[key].data);

test('seat counts, 1979: PC 136, LIB 114, NDP 26, SC 6', () => {
  assert.deepEqual(seats('result1979'), { PC: 136, LIB: 114, NDP: 26, SC: 6 });
});

test('seat counts drawn on the map: every riding id in the geometry, counted once, gives the 1979 totals', () => {
  const drawn = [...new Set(rideFrames.flatMap((n) => topo.objects[n].geometries.map((g) => g.id)))];
  assert.equal(drawn.length, 282);
  assert.deepEqual(countSeats(drawn, views.result1979.data), { PC: 136, LIB: 114, NDP: 26, SC: 6 });
});

test('history rule: the real 1980 result and real flips appear only with showRealHistory, labelled as real', () => {
  assert.ok(!Object.keys(views).some((k) => /1980/.test(k)), 'no 1980 view by default');
  assert.equal(views.flips, undefined, 'no flips view until the game holds a second election');
  const v = real['result-REAL1980'];
  assert.match(v.title, /Historical result \(real world\)/);
  assert.equal(v.real, true);
  assert.deepEqual(countSeats(allIds, v.data), { LIB: 147, PC: 103, NDP: 32 });
  // a game election record drives flips without real history
  const game = standardViews(ridings, crosswalk, { elections: { GE1980: { title: 'General election, 1980', results: { 'AB-005': { party: 'LIB', mp: 'X', marginPct: 2 } } } }, flips: { from: 'GE1979', to: 'GE1980' } });
  assert.equal(game.flips.real, false);
  assert.equal(game.flips.data('AB-005').changed, true);
});

test('current view applies by-elections; vacancies count as VACANT and are grey', () => {
  const v = standardViews(ridings, crosswalk, {
    byElections: [{ id: 'SK-006', date: '19 Nov 1979', winner: 'NDP', winnerName: 'Stan Hovdebo', prevParty: 'PC' }],
    seats: { 'AB-005': { vacant: true, party: null } },
  });
  const c = countSeats(allIds, v.current.data);
  assert.equal(c.NDP, 27);
  assert.equal(c.PC, 134);
  assert.equal(c.VACANT, 1);
  assert.equal(Object.values(c).reduce((a, b) => a + b, 0), 282);
  const grey = fillFor(v.current.data('AB-005'), v.current, DEFAULT_PARTIES);
  assert.notEqual(grey, DEFAULT_PARTIES.PC.colour);
});

test('flips view marks exactly the seats that changed hands between 1979 and 1980', () => {
  const by = new Map(ridings.map((r) => [r.name, r]));
  const expected = crosswalk.ridings.filter((m) => by.get(m.name).winner1979 !== by.get(m.name).result1980.winner).length;
  const changed = allIds.filter((id) => real.flips.data(id)?.changed).length;
  assert.equal(changed, expected);
  assert.ok(changed > 0);
});

test('margin bands and tints', () => {
  assert.equal(marginBand(25), 'safe');
  assert.equal(marginBand(12), 'likely');
  assert.equal(marginBand(7), 'lean');
  assert.equal(marginBand(1), 'tossup');
  assert.equal(marginBand(null), null);
  assert.equal(tintFor('#2a5caa', 'safe').toLowerCase(), '#2a5caa');
  // OKLab toward paper at 100 / 80 / 60 / 42 % strength (MAP-DESIGN §7.1)
  assert.equal(tintFor('#2a5caa', 'likely'), mixOklab('#2a5caa', PAPER, 0.2));
  assert.equal(tintFor('#2a5caa', 'lean'), mixOklab('#2a5caa', PAPER, 0.4));
  assert.equal(tintFor('#2a5caa', 'tossup'), mixOklab('#2a5caa', PAPER, 0.58));
  assert.equal(mixOklab('#2a5caa', PAPER, 1), PAPER);
  // unknown margin is not painted as safe
  const d = { party: 'NDP', marginPct: null };
  assert.notEqual(fillFor(d, views.result1979, DEFAULT_PARTIES), DEFAULT_PARTIES.NDP.colour);
  // labels: white on dark fills, ink on light ones
  assert.equal(labelColour(DEFAULT_PARTIES.PC.colour), '#ffffff');
  assert.notEqual(labelColour(PAPER), '#ffffff');
});

test('export file names follow allpol-<view>-<asof>-<inset|canada>.png', () => {
  assert.equal(exportFilename('current', '3 December 1979', 'sheet', topo.meta.frames), 'allpol-current-3-december-1979-canada.png');
  assert.equal(exportFilename('result1979', '3 December 1979', 'montreal', topo.meta.frames), 'allpol-result1979-3-december-1979-montreal.png');
});

test('size budget (gzip): national <= 220 KB, each inset <= 20 KB, whole file <= 600 KB', () => {
  const gz = (s) => zlib.gzipSync(s, { level: 9 }).length;
  const total = gz(topoText);
  assert.ok(total <= BUDGET.total, `total ${total}`);
  for (const [name, obj] of Object.entries(topo.objects)) {
    if (name.endsWith('_foreign') || name.endsWith('_prov')) continue;
    const used = new Set();
    const walk = (a) => (Array.isArray(a) ? a.forEach(walk) : used.add(a < 0 ? ~a : a));
    obj.geometries.forEach((g) => walk(g.arcs || []));
    const size = gz(JSON.stringify({ o: obj, a: [...used].map((i) => topo.arcs[i]) }));
    const lim = name === 'national' ? BUDGET.national : BUDGET.inset;
    assert.ok(size <= lim, `${name} ${size} > ${lim}`);
  }
});

test('meta records source and licence', () => {
  assert.match(topo.meta.source, /MCR 4020/);
  assert.match(topo.meta.licence, /Open Government Licence - Canada/);
  assert.equal(Object.keys(topo.meta.frames).length, 21);
});
