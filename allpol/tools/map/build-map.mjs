// Stage 2 of the AllPol riding-map pipeline: traced GeoJSON (trace_atlas.py) -> allpol/map/ridings-1976ro.topo.json.
//
//   node allpol/tools/map/build-map.mjs TRACE_DIR [--out allpol/map/ridings-1976ro.topo.json]
//
// Per frame (national map + 20 urban insets) mapshaper builds topology from the pixel-edge polygons (neighbours
// share edges exactly, so shared borders stay shared), simplifies with weighted Visvalingam (keep-shapes, so no
// riding disappears), drops specks of islands, and computes an inner label point per riding. The frames are then
// merged into one TopoJSON with one global quantisation. Coordinates stay in MCR 4020 sheet pixels (x right,
// y down): the renderer draws the Atlas sheet layout directly, insets in their printed places.
//
// Each frame also gets a `<frame>_prov` object: the borders between ridings of different provinces (heavier lines).
//
// The build fails when a riding is missing, an id is duplicated inside a frame, a size budget is exceeded, or the
// trace fails a geographic check (tools/map/trace-checks.mjs against checks-1976ro.json: wrong colour for the 1979
// winner, unlabelled land, parts far from their riding, a required riding missing from the national map). It writes
// the compact check file tools/map/trace-check.json, which map.test.mjs validates again.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import mapshaper from 'mapshaper';
import { compactReport, validateTrace, winners1979 } from './trace-checks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ALLPOL = path.resolve(HERE, '../..');
const args = process.argv.slice(2);
const traceDir = args[0];
if (!traceDir) {
  console.error('usage: node build-map.mjs TRACE_DIR [--out FILE]');
  process.exit(2);
}
const outFile = args.includes('--out') ? args[args.indexOf('--out') + 1] : path.join(ALLPOL, 'map/ridings-1976ro.topo.json');
const framesDoc = JSON.parse(fs.readFileSync(path.join(HERE, 'frames-mcr4020.json'), 'utf8'));
const crosswalk = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'data/riding-ids-1976ro.json'), 'utf8'));
const allIds = crosswalk.ridings.map((r) => r.id);
const provinceOf = new Map(crosswalk.ridings.map((r) => [r.id, r.province]));
const checks = JSON.parse(fs.readFileSync(path.join(HERE, 'checks-1976ro.json'), 'utf8'));
const ridings1979 = JSON.parse(fs.readFileSync(path.join(ALLPOL, 'data/ridings-1979.json'), 'utf8'));

// geographic checks first: a bad trace must not reach the map file
const traceReport = JSON.parse(fs.readFileSync(path.join(traceDir, 'report.json'), 'utf8'));
const compact = compactReport(traceReport);
const traceErrors = validateTrace(compact, checks, winners1979(crosswalk, ridings1979));
if (traceErrors.length) {
  console.error('TRACE CHECKS FAILED:\n  ' + traceErrors.join('\n  '));
  process.exit(1);
}

// Simplification settings, in sheet pixels (the scan is 150 dpi: 1 px is 1.27 km on the national map,
// 42 m in a 1:250 000 inset and 85 m in a 1:500 000 inset).
const SETTINGS = {
  national: { interval: 2.4, islands: 45, foreign: 6 },
  inset: { interval: 1.1, islands: 14, foreign: 3 },
};
// gzip budgets (bytes), from MAP-DESIGN: national 220 KB, each inset 20 KB, whole file 600 KB
export const BUDGET = { national: 220_000, inset: 20_000, total: 600_000 };

async function simplify(name, file, opts, isRidings) {
  const gj = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!gj.features.length) return null;
  if (isRidings) for (const f of gj.features) f.properties.province = provinceOf.get(f.properties.id);
  const src = JSON.stringify(gj);
  const cmd = [
    `-i in.json name=${name}`,
    `-simplify interval=${isRidings ? opts.interval : opts.foreign} keep-shapes planar`,
    `-filter-islands min-area=${isRidings ? opts.islands : opts.islands * 4} remove-empty`,
    isRidings ? `-each "lx=Math.round(this.innerX), ly=Math.round(this.innerY)"` : '',
    isRidings ? `-innerlines where="A.province != B.province" + name=${name}_prov` : '',
    `-o out.json format=topojson precision=0.01 target=*`,
  ].join(' ');
  const out = await mapshaper.applyCommands(cmd, { 'in.json': src });
  return JSON.parse(out['out.json']);
}

// absolute coordinates of a TopoJSON file's arcs (precision output is unquantised, but be safe)
function absArcs(topo) {
  if (!topo.transform) return topo.arcs.map((a) => a.map((p) => [p[0], p[1]]));
  const { scale, translate } = topo.transform;
  return topo.arcs.map((a) => {
    let x = 0, y = 0;
    return a.map((p) => [(x += p[0]) * scale[0] + translate[0], (y += p[1]) * scale[1] + translate[1]]);
  });
}

function shiftArcs(geom, off) {
  const m = (i) => (i >= 0 ? i + off : ~(~i + off));
  if (geom.type === 'Polygon') geom.arcs = geom.arcs.map((r) => r.map(m));
  else if (geom.type === 'MultiPolygon') geom.arcs = geom.arcs.map((p) => p.map((r) => r.map(m)));
  return geom;
}

const merged = { type: 'Topology', arcs: [], objects: {} };
const report = {};
const seen = new Set();
for (const [name, F] of Object.entries(framesDoc.frames)) {
  const opts = name === 'national' ? SETTINGS.national : SETTINGS.inset;
  for (const [suffix, isRidings] of [['', true], ['-foreign', false]]) {
    const file = path.join(traceDir, `${name}${suffix}.geojson`);
    if (!fs.existsSync(file)) continue;
    const topo = await simplify(name + suffix, file, opts, isRidings);
    if (!topo) continue;
    const arcs = absArcs(topo);
    const off = merged.arcs.length;
    merged.arcs.push(...arcs);
    const obj = topo.objects[name + suffix];
    const ids = new Set();
    for (const g of obj.geometries) {
      shiftArcs(g, off);
      if (isRidings) {
        const id = g.properties.id;
        if (ids.has(id)) throw new Error(`duplicate id ${id} in frame ${name}`);
        ids.add(id);
        seen.add(id);
        g.id = id;
        g.properties = { lx: g.properties.lx, ly: g.properties.ly };
      } else {
        delete g.properties;
      }
    }
    merged.objects[isRidings ? name : `${name}_foreign`] = obj;
    if (isRidings) report[name] = ids.size;
    const prov = topo.objects[`${name}_prov`];
    if (isRidings && prov && prov.geometries.some((g) => g.type)) {
      for (const g of prov.geometries) {
        if (g.type === 'LineString') g.arcs = g.arcs.map((i) => (i >= 0 ? i + off : ~(~i + off)));
        else if (g.type === 'MultiLineString') g.arcs = g.arcs.map((l) => l.map((i) => (i >= 0 ? i + off : ~(~i + off))));
        delete g.properties;
      }
      prov.geometries = prov.geometries.filter((g) => g.type);
      merged.objects[`${name}_prov`] = prov;
    }
  }
}
const missing = allIds.filter((id) => !seen.has(id));
const unknown = [...seen].filter((id) => !allIds.includes(id));
if (missing.length || unknown.length) throw new Error(`missing ${missing} unknown ${unknown}`);

// global quantisation: 0.5 px over the whole sheet
const xs = [], ys = [];
let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
for (const a of merged.arcs) for (const [x, y] of a) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
const k = 0.5;
merged.transform = { scale: [k, k], translate: [Math.floor(x0), Math.floor(y0)] };
merged.arcs = merged.arcs.map((a) => {
  let px = 0, py = 0;
  const out = [];
  for (const [x, y] of a) {
    const qx = Math.round((x - merged.transform.translate[0]) / k), qy = Math.round((y - merged.transform.translate[1]) / k);
    if (out.length && qx === px && qy === py) continue;
    out.push([qx - px, qy - py]);
    px = qx; py = qy;
  }
  if (out.length < 2) out.push([0, 0]);
  return out;
});
merged.bbox = [x0, y0, x1, y1];
merged.meta = {
  representationOrder: '1976',
  units: 'MCR 4020 sheet pixels (150 dpi scan, 6935 x 5360), x right, y down',
  source: 'Traced from Natural Resources Canada, Atlas of Canada 5th ed., MCR 4020 "Canada - The 31st Parliament" (1980)',
  licence: 'Open Government Licence - Canada',
  frames: Object.fromEntries(Object.entries(framesDoc.frames).map(([k2, v]) => [k2, { rect: v.rect, title: v.title, scale: v.scale, ...(v.locator ? { locator: v.locator } : {}) }])),
};
const json = JSON.stringify(merged);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, json);

// the compact stage-1 check file (committed; map.test.mjs validates it again)
const checkFile = path.join(HERE, 'trace-check.json');
const ctext = '{\n "about": "Compact stage-1 trace report (trace_atlas.py report.json) written by build-map.mjs: per frame and riding [dominant fill, % solid fill of other parties, area px]; unlabelled land blobs [x, y, px, colour]; parts far from their riding [x, y, px, distance]. Validated by trace-checks.mjs.",\n' +
  Object.entries(compact).map(([k, v]) => ` ${JSON.stringify(k)}: {` + Object.entries(v).map(([f, o]) => `\n  ${JSON.stringify(f)}: ${JSON.stringify(o)}`).join(',') + (Object.keys(v).length ? '\n ' : '') + '}').join(',\n') + '\n}\n';
JSON.parse(ctext);
if (!args.includes('--out')) fs.writeFileSync(checkFile, ctext);

// budgets: per object (its arcs + geometry) and total, gzipped
const gz = (s) => zlib.gzipSync(s, { level: 9 }).length;
const total = gz(json);
const sizes = {};
for (const [name, obj] of Object.entries(merged.objects)) {
  const used = new Set();
  const walk = (a) => (Array.isArray(a) ? a.forEach(walk) : used.add(a < 0 ? ~a : a));
  obj.geometries.forEach((g) => walk(g.arcs || []));
  sizes[name] = gz(JSON.stringify({ o: obj, a: [...used].map((i) => merged.arcs[i]) }));
}
const over = [];
for (const [name, s] of Object.entries(sizes)) {
  const base = name.replace(/_(foreign|prov)$/, '');
  const lim = base === 'national' ? BUDGET.national : BUDGET.inset;
  if (!/_(foreign|prov)$/.test(name) && s > lim) over.push(`${name} ${s} > ${lim}`);
}
if (total > BUDGET.total) over.push(`total ${total} > ${BUDGET.total}`);
console.log(`wrote ${outFile}: ${json.length} bytes, ${total} gzipped; ${seen.size} ridings`);
console.log('ridings per frame', JSON.stringify(report));
console.log('gzip per object', JSON.stringify(sizes));
if (over.length) {
  console.error('OVER BUDGET: ' + over.join('; '));
  process.exit(1);
}
