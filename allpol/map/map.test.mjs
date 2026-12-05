// node --test allpol/map/map.test.mjs
// Checks the derived riding map (ridings-1976ro.topo.json), the id crosswalk and the pure parts of map.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decodeTopology, standardViews, countSeats, fillFor, marginBand, tintFor, DEFAULT_PARTIES } from './map.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ALLPOL = path.resolve(HERE, '..');
const TOPO_FILE = path.join(HERE, 'ridings-1976ro.topo.json');
const topoText = fs.readFileSync(TOPO_FILE, 'utf8');
const topo = JSON.parse(topoText);
const crosswalk = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'data/riding-ids-1976ro.json'), 'utf8'));
const ridings = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'data/ridings-1979.json'), 'utf8'));
const geo = decodeTopology(topo);
const allIds = crosswalk.ridings.map((r) => r.id);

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

test('every feature has a path and an inner label point inside its frame', () => {
  for (const [frame, feats] of Object.entries(geo.features)) {
    const [x0, y0, x1, y1] = geo.frames[frame].rect;
    for (const f of feats) {
      assert.ok(f.d && f.d.startsWith('M'), `${frame}/${f.id} has no path`);
      assert.ok(f.lx >= x0 && f.lx <= x1 && f.ly >= y0 && f.ly <= y1, `${frame}/${f.id} label point outside the frame`);
    }
  }
});

const views = standardViews(ridings, crosswalk, {});
const seats = (key) => countSeats(allIds, views[key].data);

test('seat counts, 1979: PC 136, LIB 114, NDP 26, SC 6', () => {
  assert.deepEqual(seats('result1979'), { PC: 136, LIB: 114, NDP: 26, SC: 6 });
});

test('seat counts, 1980: LIB 147, PC 103, NDP 32', () => {
  assert.deepEqual(seats('result1980'), { LIB: 147, PC: 103, NDP: 32 });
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
  const changed = allIds.filter((id) => views.flips.data(id)?.changed).length;
  assert.equal(changed, expected);
  assert.ok(changed > 0);
});

test('margin bands and tints', () => {
  assert.equal(marginBand(25), 'safe');
  assert.equal(marginBand(12), 'likely');
  assert.equal(marginBand(7), 'lean');
  assert.equal(marginBand(1), 'tossup');
  assert.equal(tintFor('#2a5caa', 'safe').toLowerCase(), '#2a5caa');
  assert.notEqual(tintFor('#2a5caa', 'tossup').toLowerCase(), '#2a5caa');
});

test('size budget (gzip): national <= 220 KB, each inset <= 20 KB, whole file <= 600 KB', () => {
  const gz = (s) => zlib.gzipSync(s, { level: 9 }).length;
  const total = gz(topoText);
  assert.ok(total <= BUDGET.total, `total ${total}`);
  for (const [name, obj] of Object.entries(topo.objects)) {
    if (name.endsWith('_foreign')) continue;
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
